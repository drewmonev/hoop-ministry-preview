// The Hoop Ministry: animated "quick facts" cards next to "A run with a purpose".
//  1) players: counts up and fills one dot per player spot
//  2) quarter: the month new spots open next, with a ring that counts down the days
//  3) next run: a calendar tile with the run's date, the time, and a live countdown
// Data comes from the public status (app.js fires "hm:status"); the next run falls back to
// HM_CONFIG.RUN_DAY / RUN_TIME until organizers add a run in the Sheet.
(function () {
  const root = document.getElementById("facts");
  if (!root) return;
  const C = window.HM_CONFIG || {};
  const $ = id => document.getElementById(id);
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const nice12 = hm => { const [h, m] = hm.split(":").map(Number); return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM"); };

  let status = null, shown = false, timer = 0;

  /* ---- 1) players ---- */
  const dotsBox = $("dots");
  function people(s) {
    const cap = s.cap || 100, active = Math.min(s.active == null ? cap : s.active, cap);
    const n = Math.min(cap, 100), filled = Math.round((active / cap) * n);
    dotsBox.innerHTML = "";
    for (let i = 0; i < n; i++) { const d = document.createElement("i"); const dl = (reduce ? 0 : 0.25 + i * 0.008) + "s"; d.style.transitionDelay = dl + ", " + dl + ", 0s"; /* entrance staggers, color change is instant */ dotsBox.appendChild(d); }
    $("statCap").textContent = cap;
    const tag = $("statTag"), joining = s.mode === "auto" && s.open > 0;
    tag.textContent = joining ? s.open + (s.open === 1 ? " spot open" : " spots open") : s.open > 0 ? "Waitlist open" : "Full · waitlist open";
    tag.classList.toggle("open", joining);
    $("statPeopleLabel").textContent = "players in the community";
    // the count and the filled figures climb together (same animation frame): one figure per player
    const kids = [...dotsBox.children];
    const light = v => { const k = Math.round((v / Math.max(1, active)) * filled); for (let i = 0; i < kids.length; i++) kids[i].classList.toggle("on", i < k); };
    $("statCount").textContent = 0;
    setTimeout(() => countUp($("statCount"), active, 1600, light), reduce ? 0 : 450);
  }
  function countUp(el, to, ms, each) {
    if (reduce) { el.textContent = to; if (each) each(to); return; }
    const t0 = performance.now();
    (function step(t) { const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3); const v = Math.round(to * e); el.textContent = v; if (each) each(v); if (p < 1) requestAnimationFrame(step); })(t0);
  }

  /* ---- 2) quarter ---- */
  function quarter() {
    const now = new Date(), q0 = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
    const q1 = new Date(q0.getFullYear(), q0.getMonth() + 3, 1);
    const days = Math.max(0, Math.ceil((q1 - now) / 864e5)), done = (now - q0) / (q1 - q0);
    $("qWhen").textContent = MONTHS[q1.getMonth()] + (q1.getFullYear() !== now.getFullYear() ? " " + q1.getFullYear() : "");
    countUp($("qDays"), days, 1200);
    $("qRing").style.strokeDashoffset = (169.6 * (1 - done)).toFixed(1); // ring = how far through this quarter we are
  }

  /* ---- 3) next run ---- */
  function nextRun(s) {
    const r = s && s.nextRun;
    let when, place = (r && r.place) || C.RUN_PLACE || "The Grove, San Jose", hasTime = true;
    if (r && r.date) {
      const [y, m, d] = r.date.split("-").map(Number), [h, mi] = (r.start || "00:00").split(":").map(Number);
      when = new Date(y, m - 1, d, h, mi); hasTime = !!r.start;
    } else {
      const day = C.RUN_DAY == null ? 5 : C.RUN_DAY, [h, mi] = String(C.RUN_TIME || "19:00").split(":").map(Number), now = new Date();
      when = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, mi);
      const ahead = (day - now.getDay() + 7) % 7;
      when.setDate(when.getDate() + ahead);
      if (when.getTime() + 3 * 3600e3 < now.getTime()) when.setDate(when.getDate() + 7); // this week's run is over
    }
    $("calMon").textContent = MONTHS[when.getMonth()].slice(0, 3).toUpperCase();
    $("calDay").textContent = when.getDate();
    $("nextWhen").textContent = DAYS[when.getDay()] + (hasTime ? " · " + nice12(String(when.getHours()).padStart(2, "0") + ":" + String(when.getMinutes()).padStart(2, "0")) : "");
    $("nextPlace").textContent = (r && r.court ? r.court + " · " : "") + "at " + place;
    const cd = $("countdown"), kicker = $("nextKicker");
    function tick() {
      const left = when - Date.now();
      if (left <= 0 && left > -3 * 3600e3) { kicker.textContent = "Happening now"; cd.hidden = true; return; }
      if (left <= 0) { cd.hidden = true; return; }
      const dd = Math.floor(left / 864e5), hh = Math.floor(left / 36e5) % 24, mm = Math.floor(left / 6e4) % 60, ss = Math.floor(left / 1e3) % 60;
      const part = (v, u) => "<span>" + (u === "d" ? v : String(v).padStart(2, "0")) + "<em>" + u + "</em></span>";
      cd.innerHTML = (dd ? part(dd, "d") : "") + part(hh, "h") + part(mm, "m") + part(ss, "s");
      cd.hidden = false;
    }
    clearInterval(timer); tick(); timer = setInterval(tick, 1000);
  }

  /* ---- start when the cards scroll into view ---- */
  function go() {
    if (shown) return; shown = true;
    const s = status || window.HM_STATUS || { cap: Number($("statCap").textContent) || 100, active: Number($("statCap").textContent) || 100, open: 0, mode: "waitlist" };
    root.classList.add("facts-in");
    people(s); quarter(); nextRun(s);
  }
  document.addEventListener("hm:status", e => { status = e.detail; if (shown && status.nextRun) nextRun(status); });
  if (!("IntersectionObserver" in window)) return go();
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); setTimeout(go, status || window.HM_STATUS ? 0 : 400); } }, { threshold: 0.25 });
  io.observe(root);
})();
