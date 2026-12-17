const Api = {
  get token() { return localStorage.getItem("sokoban_token"); },
  set token(v) { v ? localStorage.setItem("sokoban_token", v) : localStorage.removeItem("sokoban_token"); },

  async request(method, url, body) {
    const headers = { "Content-Type": "application/json" };
    if (this.token) headers.Authorization = "Bearer " + this.token;
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "Request failed (" + res.status + ")");
      err.status = res.status;
      throw err;
    }
    return data;
  },
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function loadLeaderboard(tbody) {
  try {
    const { leaderboard } = await Api.request("GET", "/api/leaderboard");
    tbody.innerHTML = leaderboard.length
      ? leaderboard.map((r, i) =>
          `<tr><td>${i + 1}</td><td>${escapeHtml(r.username)}</td><td>${r.levels}</td><td>${r.total_moves}</td></tr>`
        ).join("")
      : '<tr><td colspan="4">No scores yet</td></tr>';
  } catch {
    tbody.innerHTML = '<tr><td colspan="4">Could not load leaderboard</td></tr>';
  }
}
