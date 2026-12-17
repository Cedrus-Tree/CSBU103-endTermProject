const GUEST_KEY = "sokoban_guest_scores";
let currentUser = null;

const $ = (id) => document.getElementById(id);
const els = {
  loginBtn: $("login-btn"), userBox: $("user-box"), username: $("username"),
  progress: $("progress"), summary: $("summary"), guestNote: $("guest-note"),
  leaderboard: $("leaderboard"), saveStatus: $("save-status"), game: $("game"),
  overlay: $("auth-overlay"), form: $("auth-form"), authMessage: $("auth-message"),
  submitBtn: $("submit-btn"),
};

function loadGuestScores() {
  try { return JSON.parse(localStorage.getItem(GUEST_KEY)) || {}; } catch { return {}; }
}
function saveGuestScores(scores) { localStorage.setItem(GUEST_KEY, JSON.stringify(scores)); }

function applyScores(scores) {
  window.SOKOBAN_SCORES = scores;
  renderProgress(scores);
  if (typeof window.sokobanReloadScores === "function") {
    try { window.sokobanReloadScores(); } catch (e) { console.error(e); }
  }
}

function renderProgress(levels) {
  const entries = Object.entries(levels).sort((a, b) => Number(a[0]) - Number(b[0]));
  els.summary.textContent = `${entries.length} level${entries.length === 1 ? "" : "s"} completed`;
  els.progress.innerHTML = entries.length
    ? entries.map(([lvl, moves]) => `<tr><td>${escapeHtml(lvl)}</td><td>${moves}</td></tr>`).join("")
    : '<tr><td colspan="2">Finish a level to see it here</td></tr>';
}

function setStatus(text, kind) {
  els.saveStatus.textContent = text;
  els.saveStatus.className = "message " + (kind || "");
}

window.sokobanLevelCompleted = async function (level, moves) {
  level = String(level);
  if (!currentUser) {
    const scores = loadGuestScores();
    const isBest = !(level in scores) || moves < scores[level];
    if (isBest) scores[level] = moves;
    saveGuestScores(scores);
    window.SOKOBAN_SCORES = scores;
    renderProgress(scores);
    setStatus(`Level ${level} done in ${moves} moves. Saved in this browser only. Log in to keep it.`, "success");
    return;
  }
  setStatus(`Saving level ${level}...`);
  try {
    const data = await Api.request("POST", "/api/levels", { level, moves });
    window.SOKOBAN_SCORES = data.levels;
    renderProgress(data.levels);
    setStatus(
      data.isBest
        ? `Level ${level} saved: new best of ${moves} moves!`
        : `Level ${level} done in ${moves} moves (best is ${data.best}).`,
      "success"
    );
    loadLeaderboard(els.leaderboard);
  } catch (err) {
    if (err.status === 401) { setLoggedOut(); return window.sokobanLevelCompleted(level, moves); }
    setStatus("Could not save: " + err.message, "error");
  }
};

function setLoggedIn(username) {
  currentUser = username;
  els.username.textContent = username;
  els.userBox.hidden = false;
  els.loginBtn.hidden = true;
  els.guestNote.hidden = true;
}

function setLoggedOut() {
  currentUser = null;
  Api.token = null;
  els.userBox.hidden = true;
  els.loginBtn.hidden = false;
  els.guestNote.hidden = false;
}

let mode = "login";
function openOverlay() {
  els.overlay.hidden = false;
  els.authMessage.textContent = "";
  $("auth-username").focus();
}
function closeOverlay() {
  els.overlay.hidden = true;
  els.game.focus();
}

els.loginBtn.addEventListener("click", openOverlay);
$("guest-login-link").addEventListener("click", (e) => { e.preventDefault(); openOverlay(); });
$("close-overlay").addEventListener("click", closeOverlay);
els.overlay.addEventListener("click", (e) => { if (e.target === els.overlay) closeOverlay(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !els.overlay.hidden) closeOverlay(); });

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    mode = tab.dataset.mode;
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
    els.submitBtn.textContent = mode === "login" ? "Login" : "Create account";
    $("auth-password").autocomplete = mode === "login" ? "current-password" : "new-password";
    els.authMessage.textContent = "";
  });
});

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  els.authMessage.textContent = "";
  els.authMessage.className = "message";
  els.submitBtn.disabled = true;
  try {
    const data = await Api.request("POST", "/api/" + mode, {
      username: els.form.username.value.trim(),
      password: els.form.password.value,
    });
    Api.token = data.token;
    setLoggedIn(data.username);

    const guest = loadGuestScores();
    const guestLevels = Object.keys(guest);
    for (const level of guestLevels) {
      await Api.request("POST", "/api/levels", { level, moves: guest[level] });
    }
    localStorage.removeItem(GUEST_KEY);

    const me = await Api.request("GET", "/api/me");
    applyScores(me.levels);
    loadLeaderboard(els.leaderboard);
    els.form.reset();
    closeOverlay();
    setStatus(
      `Welcome, ${data.username}!` +
        (guestLevels.length ? ` ${guestLevels.length} guest level(s) were saved to your account.` : ""),
      "success"
    );
  } catch (err) {
    els.authMessage.textContent = err.message;
    els.authMessage.className = "message error";
  } finally {
    els.submitBtn.disabled = false;
  }
});

$("logout-btn").addEventListener("click", () => {
  Api.request("POST", "/api/logout").catch(() => {});
  setLoggedOut();
  applyScores(loadGuestScores());
  setStatus("Logged out. You can keep playing as a guest.");
});

async function start() {
  let scores = null;
  if (Api.token) {
    try {
      const me = await Api.request("GET", "/api/me");
      setLoggedIn(me.username);
      scores = me.levels;
    } catch {
      setLoggedOut();
    }
  } else {
    setLoggedOut();
  }
  window.SOKOBAN_SCORES = scores || loadGuestScores();
  renderProgress(window.SOKOBAN_SCORES);

  els.game.src = "game/index.html";
  els.game.addEventListener("load", () => els.game.focus());
  loadLeaderboard(els.leaderboard);
}

start();
