// Talks to the Apps Script web app. text/plain avoids a CORS preflight (Apps Script can't answer one).
(function () {
  const url = () => (window.HM_CONFIG && window.HM_CONFIG.WEB_APP_URL) || "";
  async function post(body, timeoutMs) {
    if (!url()) throw Object.assign(new Error("demo"), { demo: true });
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs || 60000);
    try {
      const res = await fetch(url(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), signal: ctl.signal });
      const data = await res.json();
      return data;
    } catch (e) {
      if (e.name === "AbortError") throw new Error("That took too long. Check your connection and try again.");
      throw new Error("Couldn't reach the server. Check your connection and try again.");
    } finally { clearTimeout(timer); }
  }
  async function get(params) {
    if (!url()) throw Object.assign(new Error("demo"), { demo: true });
    const q = new URLSearchParams(params).toString();
    const res = await fetch(url() + (url().includes("?") ? "&" : "?") + q);
    return res.json();
  }
  window.HM = { post, get, isDemo: () => !url() };
})();
