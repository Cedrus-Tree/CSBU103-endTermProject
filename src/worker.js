const MAX_BODY = 10 * 1024;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const DEFAULT_PBKDF2_ITERATIONS = 100_000;

const enc = new TextEncoder();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => new Uint8Array(hex.match(/.{2}/g).map((h) => parseInt(h, 16)));
const randomHex = (bytes) => toHex(crypto.getRandomValues(new Uint8Array(bytes)));

async function sha256(s) {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}

async function hashPassword(password, env) {
  const n = Number(env.PBKDF2_ITERATIONS);
  const iterations = Number.isInteger(n) && n >= 10_000 && n <= 100_000 ? n : DEFAULT_PBKDF2_ITERATIONS;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, iterations);
  return `pbkdf2$${iterations}$${toHex(salt)}$${toHex(hash)}`;
}

async function verifyPassword(password, stored) {
  const [algo, iter, saltHex, hashHex] = stored.split("$");
  if (algo !== "pbkdf2" || !hashHex) return false;
  const expected = fromHex(hashHex);
  const actual = new Uint8Array(await pbkdf2(password, fromHex(saltHex), Number(iter)));
  return expected.length === actual.length && crypto.subtle.timingSafeEqual(expected, actual);
}

function json(status, data) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function readJson(request) {
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) throw new HttpError(413, "Request too large");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "Request too large");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
}

function getToken(request) {
  const h = request.headers.get("Authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}

const SQL = {
  insertUser: "INSERT INTO users (username, password_hash) VALUES (?, ?)",
  userByName: "SELECT id, username, password_hash FROM users WHERE username = ?",
  insertSession: "INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)",
  deleteSession: "DELETE FROM sessions WHERE token_hash = ?",
  userByToken:
    "SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
  progress:
    "SELECT level, best_moves, times_played, updated_at FROM level_progress WHERE user_id = ? ORDER BY level",
  getLevel: "SELECT best_moves FROM level_progress WHERE user_id = ? AND level = ?",
  upsertLevel: `
    INSERT INTO level_progress (user_id, level, best_moves) VALUES (?, ?, ?)
    ON CONFLICT (user_id, level) DO UPDATE SET
      best_moves   = MIN(best_moves, excluded.best_moves),
      times_played = times_played + 1,
      updated_at   = datetime('now')`,
  leaderboard: `
    SELECT u.username, COUNT(p.level) AS levels, SUM(p.best_moves) AS total_moves
    FROM users u JOIN level_progress p ON p.user_id = u.id
    GROUP BY u.id ORDER BY levels DESC, total_moves ASC LIMIT 10`,
};

async function createSession(db, userId) {
  const token = randomHex(32);
  await db.prepare(SQL.insertSession).bind(await sha256(token), userId).run();
  return token;
}

async function progressMap(db, userId) {
  const { results } = await db.prepare(SQL.progress).bind(userId).all();
  const levels = {};
  for (const r of results) levels[String(r.level)] = r.best_moves;
  return levels;
}

async function handleApi(request, env, pathname) {
  const db = env.DB;
  const route = `${request.method} ${pathname}`;

  if (route === "POST /api/register" || route === "POST /api/login") {
    const { username, password } = await readJson(request);
    if (typeof username !== "string" || !USERNAME_RE.test(username))
      return json(400, { error: "Username must be 3-20 letters, numbers or _" });
    if (typeof password !== "string" || password.length < 6 || password.length > 100)
      return json(400, { error: "Password must be 6-100 characters" });

    if (route === "POST /api/register") {
      if (await db.prepare(SQL.userByName).bind(username).first())
        return json(409, { error: "Username already taken" });
      let info;
      try {
        info = await db.prepare(SQL.insertUser).bind(username, await hashPassword(password, env)).run();
      } catch (err) {
        if (String(err.message).includes("UNIQUE")) return json(409, { error: "Username already taken" });
        throw err;
      }
      const userId = Number(info.meta.last_row_id);
      return json(201, { token: await createSession(db, userId), username });
    }

    const user = await db.prepare(SQL.userByName).bind(username).first();
    if (!user || !(await verifyPassword(password, user.password_hash)))
      return json(401, { error: "Wrong username or password" });
    return json(200, { token: await createSession(db, user.id), username: user.username });
  }

  if (route === "GET /api/leaderboard") {
    const { results } = await db.prepare(SQL.leaderboard).all();
    return json(200, { leaderboard: results });
  }

  const token = getToken(request);
  const user = token ? await db.prepare(SQL.userByToken).bind(await sha256(token)).first() : null;
  if (!user) return json(401, { error: "Please log in" });

  if (route === "POST /api/logout") {
    await db.prepare(SQL.deleteSession).bind(await sha256(token)).run();
    return json(200, { ok: true });
  }

  if (route === "GET /api/me") {
    return json(200, { username: user.username, levels: await progressMap(db, user.id) });
  }

  if (route === "POST /api/levels") {
    const body = await readJson(request);
    const level = Number(body.level);
    const moves = Number(body.moves);
    if (!Number.isInteger(level) || level < 1 || level > 999) return json(400, { error: "Invalid level" });
    if (!Number.isInteger(moves) || moves < 1 || moves > 100000) return json(400, { error: "Invalid moves" });

    const before = await db.prepare(SQL.getLevel).bind(user.id, level).first();
    await db.prepare(SQL.upsertLevel).bind(user.id, level, moves).run();
    const isBest = !before || moves < before.best_moves;
    return json(200, {
      level: String(level),
      moves,
      best: isBest ? moves : before.best_moves,
      isBest,
      levels: await progressMap(db, user.id),
    });
  }

  return json(404, { error: "Not found" });
}

async function serveWasm(request, env) {
  const url = new URL("/game/index.wasm.br", request.url);
  const asset = await env.ASSETS.fetch(new Request(url));
  if (!asset.ok) return new Response("Not found", { status: 404 });

  const headers = new Headers({
    "Content-Type": "application/wasm",
    "Content-Encoding": "br",
    "Cache-Control": "public, max-age=3600",
    Vary: "Accept-Encoding",
  });
  const etag = asset.headers.get("ETag");
  if (etag) headers.set("ETag", etag);
  if (etag && request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });

  return new Response(request.method === "HEAD" ? null : asset.body, { headers, encodeBody: "manual" });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname.startsWith("/api/")) return await handleApi(request, env, pathname);
      if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
      if (pathname === "/game/index.wasm") return await serveWasm(request, env);
      return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });
    } catch (err) {
      if (!err.status) console.error(err);
      return json(err.status || 500, { error: err.status ? err.message : "Server error" });
    }
  },
};
