(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY = "hm_org_code";
  const store = {
    get() { try { return localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || ""; } catch (_) { return ""; } },
    set(code, remember) { try { (remember ? localStorage : sessionStorage).setItem(KEY, code); } catch (_) {} },
    clear() { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (_) {} },
  };
  const S = { code: "", data: null, tab: "runs", runId: null, detail: null, filter: "Active", search: "", selected: new Set(), poll: null, answerFilter: "all" };

  async function api(op, extra) {
    const r = await window.HM.post(Object.assign({ action: "org", code: S.code, op }, extra || {}));
    if (!r.ok && (r.code === "badcode" || r.code === "locked")) { signOut(r.error); throw new Error(r.error); }
    if (!r.ok) throw new Error(r.error || "Something went wrong.");
    return r;
  }
  let toastT;
  function toast(msg, err) { const t = $("#toast"); t.textContent = msg; t.className = "o-toast" + (err ? " err" : ""); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), err ? 7000 : 4200); }
  function showErr(el, msg) { el.textContent = msg || ""; el.hidden = !msg; }
  function busy(btn, on, label) { if (!btn) return; if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || "Working…"; btn.disabled = true; } else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; } }
  function sendResultText(r, verb) {
    const res = r.result || {}, sent = res.sent || 0, left = Math.max(0, res.left || 0);
    let s = (verb || "Sent") + " " + sent + (sent === 1 ? " email" : " emails");
    if (left) s += ". " + left + " more will go out automatically once Gmail's daily limit resets";
    if (res.failed) s += ". " + res.failed + " failed (see the Mail Queue tab)";
    if (r.skippedAlreadyInvited) s += ". Skipped " + r.skippedAlreadyInvited + " already invited";
    return s + ".";
  }

  function showSignin(msg) {
    $("#app").hidden = true; $("#me").hidden = true; $("#signin").hidden = false;
    showErr($("#codeError"), msg || (window.HM.isDemo() ? "This page isn't connected to the ministry's Google Sheet yet (WEB_APP_URL in config.js is empty)." : ""));
    setTimeout(() => $("#codeForm").code.focus(), 50);
  }
  function signOut(msg) { store.clear(); S.code = ""; S.data = null; stopPoll(); showSignin(msg); }
  $("#signOutBtn").onclick = () => signOut();
  $("#codeForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button");
    showErr($("#codeError"), "");
    S.code = f.code.value.trim();
    busy(btn, true, "Checking…");
    try {
      await api("hello");
      store.set(S.code, f.remember.checked);
      f.code.value = "";
      await loadAll();
    } catch (err) { if (!$("#signin").hidden) showErr($("#codeError"), err.message); }
    busy(btn, false);
  });

  async function loadAll(keepRun) {
    S.data = await api("overview");
    $("#signin").hidden = true; $("#app").hidden = false; $("#me").hidden = false;
    $("#meName").textContent = "Hi, " + S.data.me;
    renderStats(); renderRuns(); renderPlayers(); renderSettings();
    if (!keepRun) {
      const next = upcoming()[0];
      if (next && !S.runId) openRun(next.id);
    }
    if (S.runId) refreshRun();
  }
  $("#refreshBtn").onclick = async () => { const b = $("#refreshBtn"); busy(b, true, "↻ …"); try { await loadAll(true); toast("Up to date."); } catch (e) { toast(e.message, true); } busy(b, false); };

  $$(".o-tabs button").forEach(b => (b.onclick = () => {
    S.tab = b.dataset.tab;
    $$(".o-tabs button").forEach(x => x.setAttribute("aria-selected", String(x === b)));
    $$(".o-pane").forEach(p => (p.hidden = p.id !== "pane-" + S.tab));
  }));

  const count = st => S.data.players.filter(p => p.status === st).length;
  const upcoming = () => S.data.runs.filter(r => !r.past && r.status !== "Cancelled");
  function renderStats() {
    const d = S.data, a = count("Active");
    $("#sActive").textContent = a; $("#sCap").textContent = "of " + d.settings.cap;
    $("#sCapBar").style.width = Math.min(100, (100 * a) / Math.max(1, d.settings.cap)) + "%";
    $("#sWait").textContent = count("Waitlist");
    const n = upcoming()[0];
    $("#sNext").textContent = n ? n.counts.In + " in" : "–";
    $("#sNextLabel").textContent = n ? "Next run · " + n.when.split(" · ")[0] : "No upcoming run";
    $("#sQuota").textContent = d.quota;
    $("#sQueued").textContent = d.queued ? "· " + d.queued + " waiting" : "";
    $("#siteWarn").hidden = d.settings.siteUrlSet;
  }

  function bar(c, max) {
    const total = Math.max(1, c.In + c.Standby + c.Out + c.Pending, max || 0);
    const w = n => (100 * n) / total + "%";
    return '<div class="o-bar"><i class="in" style="width:' + w(c.In) + '"></i><i class="sb" style="width:' + w(c.Standby) + '"></i><i class="out" style="width:' + w(c.Out) + '"></i><i class="pd" style="width:' + w(c.Pending) + '"></i></div>';
  }
  function legend(c, max) {
    return '<div class="o-legend"><span><i class="o-dot in"></i><b>' + c.In + "</b>" + (max ? "/" + max : "") + ' in</span>' + (c.Standby ? '<span><i class="o-dot sb"></i><b>' + c.Standby + "</b> standby</span>" : "") +
      '<span><i class="o-dot out"></i><b>' + c.Out + '</b> out</span><span><i class="o-dot pd"></i><b>' + c.Pending + "</b> no answer</span></div>";
  }
  function runCard(r) {
    return '<button class="o-runcard' + (r.status === "Cancelled" ? " cancelled" : "") + '" data-run="' + esc(r.id) + '" aria-current="' + (r.id === S.runId) + '">' +
      '<div class="when">' + esc(r.when) + (r.status === "Cancelled" ? ' <span class="o-tag red">Cancelled</span>' : "") + "</div>" +
      '<div class="where">' + (r.court ? '<span class="o-court-tag">' + esc(r.court) + '</span> ' : '') + esc(r.place) + (r.queued ? " · " + r.queued + " emails waiting" : "") + "</div>" + bar(r.counts, r.max) + legend(r.counts, r.max) + "</button>";
  }
  function renderRuns() {
    const up = upcoming(), past = S.data.runs.filter(r => r.past || r.status === "Cancelled").reverse();
    $("#runList").innerHTML = up.length ? up.map(runCard).join("") : '<div class="o-empty">No upcoming runs yet.<br>Tap “New run” to add one.</div>';
    $("#pastWrap").hidden = !past.length;
    $("#pastList").innerHTML = past.map(runCard).join("");
    $$(".o-runcard").forEach(b => (b.onclick = () => openRun(b.dataset.run)));
  }
  function runById(id) { return S.data.runs.find(r => r.id === id); }

  async function openRun(id) {
    S.runId = id; S.answerFilter = "all";
    $$(".o-runcard").forEach(b => b.setAttribute("aria-current", String(b.dataset.run === id)));
    $("#runDetail").innerHTML = '<div class="card"><div class="o-empty" style="border:0">Loading…</div></div>';
    await refreshRun();
    startPoll();
    if (window.innerWidth < 900) $("#runDetail").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function refreshRun() {
    if (!S.runId) return;
    try { S.detail = await api("run", { runId: S.runId }); renderRun(); }
    catch (e) { $("#runDetail").innerHTML = '<div class="o-empty">' + esc(e.message) + "</div>"; }
  }
  function startPoll() { stopPoll(); S.poll = setInterval(() => { if (document.visibilityState === "visible" && S.tab === "runs" && !document.querySelector("dialog[open]")) refreshRun(); }, 30000); }
  function stopPoll() { if (S.poll) clearInterval(S.poll); S.poll = null; }

  const ANS_ORDER = { In: 0, Standby: 1, Pending: 2, Out: 3 };
  function renderRun() {
    const d = S.detail, r = d.run, c = d.counts, closed = r.past || r.status === "Cancelled";
    const rows = d.rows.slice().sort((a, b) => ANS_ORDER[a.answer] - ANS_ORDER[b.answer] || a.name.localeCompare(b.name));
    const shown = S.answerFilter === "all" ? rows : S.answerFilter === "Here" ? rows.filter(x => x.here) : rows.filter(x => x.answer === S.answerFilter);
    const noShow = x => r.past && r.usedCheckIn && x.answer === "In" && !x.here, noShows = rows.filter(noShow).length;
    const tag = x => x.here && !r.checkInOpen ? ' <span class="o-here">✓ Here</span>' : noShow(x) ? ' <span class="o-noshow">No-show</span>' : "";
    const mail = x => !x.mail ? "" : x.mail.status === "Queued" ? "email waiting" : x.mail.status === "Sent" ? (x.mail.kind === "reminder" ? "reminded" : "emailed") : x.mail.status.toLowerCase();
    const sel = x => '<select data-p="' + esc(x.playerId) + '" aria-label="Answer for ' + esc(x.name) + '"' + (closed ? " disabled" : "") + ">" +
      ["In", "Standby", "Pending", "Out"].map(a => "<option" + (a === x.answer ? " selected" : "") + ">" + a + "</option>").join("") + "</select>";
    const chip = (f, label, n) => '<button data-af="' + f + '" aria-pressed="' + (S.answerFilter === f) + '">' + label + " <span>" + n + "</span></button>";
    $("#runDetail").innerHTML =
      '<div class="card">' +
      '<div class="o-rd-head"><div><h2>' + esc(r.when) + (r.status === "Cancelled" ? ' <span class="o-tag red">Cancelled</span>' : r.past ? ' <span class="o-tag">Done</span>' : "") + "</h2>" +
      "<p>" + (r.court ? '<span class="o-court-tag">' + esc(r.court) + "</span> " : "") + esc(r.place) + (r.address ? " · " + esc(r.address) : "") + (r.max ? " · max " + r.max + " players" : "") + "</p>" + (r.details ? '<p style="margin-top:6px">' + esc(r.details) + "</p>" : "") + "</div>" +
      (closed ? "" : '<span class="o-live">Live · updates every 30s</span>') + "</div>" +
      '<div class="o-big"><div class="in"><b>' + c.In + "</b><span>I’m in" + (r.max ? " / " + r.max : "") + "</span></div><div><b>" + c.Standby + "</b><span>Standby</span></div><div><b>" + c.Pending + "</b><span>No answer</span></div><div><b>" + c.Out + "</b><span>Can’t make it</span></div></div>" +
      (r.checkInOpen ? '<div class="o-checkbar"><div><b>' + c.Here + '</b> here <small>' + (c.In ? "of " + c.In + " who said they’re in" : "checked in") + (noShows ? " · " + noShows + " no-show" + (noShows === 1 ? "" : "s") : "") + '</small></div><span class="o-checkbar-btns">' + (closed ? '<button class="btn btn-light sm" data-print>🖨 Print</button>' : "") + '<button class="btn btn-go sm" id="checkInBtn">+ Walk-in · full list</button></span></div>' : "") +
      (closed ? "" : '<div class="o-actbar"><div class="o-actgrp"><button class="btn btn-ball sm" id="inviteBtn">✉ Send invites</button>' +
        '<button class="btn btn-light sm" id="remindBtn"' + (c.Pending ? "" : " disabled") + ">Remind " + c.Pending + " who haven’t answered</button></div>" +
        '<div class="o-actgrp o-quietgrp"><button class="o-quiet" data-print>🖨 Print sheet</button><button class="o-quiet" id="editRunBtn">✎ Edit</button><button class="o-quiet danger" id="cancelRunBtn">Cancel run</button></div></div>') +
      (rows.length ? '<div class="o-listhead"><h3>Players</h3><div class="o-seg" role="group" aria-label="Show">' + chip("all", "All", rows.length) + (c.Here ? chip("Here", "Here", c.Here) : "") + chip("In", "In", c.In) + chip("Standby", "Standby", c.Standby) + chip("Pending", "No answer", c.Pending) + chip("Out", "Out", c.Out) + "</div></div>" +
        '<div class="o-tablewrap"><table class="o-table"><thead><tr>' + (r.checkInOpen ? '<th class="c tick-h">Here</th>' : "") + '<th>Player</th><th>Answer</th><th class="hide-sm">When</th><th class="hide-sm">Email</th></tr></thead><tbody>' +
        shown.map(x => '<tr' + (x.here ? ' class="is-here"' : "") + '>' + (r.checkInOpen ? '<td class="c"><button class="o-tick" data-tick="' + esc(x.playerId) + '" aria-pressed="' + !!x.here + '" aria-label="' + esc(x.name) + ' is here">✓</button></td>' : "") + '<td class="name"><b>' + esc(x.name) + "</b>" + tag(x) + "<small>" + esc(x.phone || x.email) + (x.status && x.status !== "Active" ? " · " + esc(x.status) : "") + "</small></td><td>" + sel(x) + '</td><td class="hide-sm"><small>' + esc(x.answeredAt) + (x.by && x.by !== "Player" ? "<br>" + esc(x.by) : "") + '</small></td><td class="hide-sm o-mailstate">' + esc(mail(x)) + "</td></tr>").join("") +
        "</tbody></table></div>"
        : '<div class="o-empty">Nobody invited yet. Tap “Send invites” to email players with I’m in / Can’t make it buttons.</div>') +
      "</div>";
    $$("[data-af]").forEach(b => (b.onclick = () => { S.answerFilter = b.dataset.af; renderRun(); }));
    $$("#runDetail select[data-p]").forEach(s => (s.onchange = () => setAnswer(s)));
    $$("#runDetail [data-print]").forEach(b => (b.onclick = printSheet));
    if (r.checkInOpen) {
      $("#checkInBtn").onclick = openCheckIn;
      $$("#runDetail [data-tick]").forEach(b => (b.onclick = () => tick(b)));
    }
    if (!closed) {
      $("#inviteBtn").onclick = () => openSend("invite");
      $("#remindBtn").onclick = () => openSend("remind");
      $("#editRunBtn").onclick = () => openRunForm(r);
      $("#cancelRunBtn").onclick = openCancel;
    }
  }
  function printSheet() {
    const d = S.detail, r = d.run, rows = d.rows.slice().sort((a, b) => a.name.localeCompare(b.name));
    const saidIn = rows.filter(x => x.answer === "In"), standby = rows.filter(x => x.answer === "Standby");
    const line = (x, i) => '<tr><td class="box">' + (x.here ? "✓" : "") + '</td><td class="n">' + (i + 1) + "</td><td><b>" + esc(x.name) + "</b></td><td>" + esc(x.phone || "") + "</td></tr>";
    const blank = n => Array.from({ length: n }, (_, i) => '<tr class="blank"><td class="box"></td><td class="n">' + (i + 1) + "</td><td></td><td></td></tr>").join("");
    const table = (title, list, extra) => "<h2>" + title + " <span>" + (list ? list.length : "") + "</span></h2>" +
      '<table><thead><tr><th class="box">Here</th><th class="n">#</th><th>Name</th><th>Phone</th></tr></thead><tbody>' + (list ? list.map(line).join("") : "") + (extra || "") + "</tbody></table>";
    const html = '<!doctype html><html><head><meta charset="utf-8"><title>Check-in · ' + esc(r.when) + "</title><style>" +
      "@page{size:letter;margin:14mm 12mm}*{box-sizing:border-box}body{font:12px/1.35 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#14161c;margin:0}" +
      "header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #14161c;padding-bottom:8px;margin-bottom:6px}" +
      "h1{font:800 22px/1.1 -apple-system,Arial,sans-serif;margin:0;letter-spacing:.02em;text-transform:uppercase}h1 em{font-style:normal;color:#6e6e73}" +
      ".meta{font-size:12.5px;margin-top:4px}.tot{text-align:right;font-size:12px}.tot b{font-size:20px;display:block}" +
      "h2{font-size:12px;text-transform:uppercase;letter-spacing:.1em;margin:14px 0 4px}h2 span{color:#6b6f7a}" +
      "table{width:100%;border-collapse:collapse}th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#6b6f7a;border-bottom:1.5px solid #14161c;padding:3px 6px}" +
      "td{border-bottom:1px solid #cfc8bb;padding:5px 6px;height:26px}tr{break-inside:avoid}.box{width:44px;text-align:center}.n{width:26px;color:#6b6f7a;text-align:right}" +
      "td.box{font-weight:900;font-size:15px;color:#1f8a4c}td.box::before{content:'';display:inline-block}" +
      "td.box{background:linear-gradient(#fff,#fff) padding-box}tbody td.box{position:relative}tbody td.box::after{content:'';position:absolute;left:13px;top:5px;width:16px;height:16px;border:1.5px solid #14161c;border-radius:3px}" +
      "tr.blank td{height:30px}.foot{margin-top:12px;font-size:10.5px;color:#6b6f7a}.cols{columns:1}" +
      "@media screen{body{max-width:820px;margin:20px auto;padding:0 16px}.bar{display:flex;gap:8px;margin-bottom:14px}.bar button{font:700 14px inherit;padding:10px 16px;border-radius:10px;border:0;background:#111;color:#fff;cursor:pointer}.bar button+button{background:#eee;color:#14161c}}" +
      "@media print{.bar{display:none}}" +
      '</style></head><body><div class="bar"><button onclick="print()">Print / Save as PDF</button><button onclick="close()">Close</button></div>' +
      "<header><div><h1>The Hoop Ministry · <em>Check-in</em></h1><div class=\"meta\"><b>" + esc(r.when) + "</b> · " + esc(r.place) + (r.court ? " · " + esc(r.court) : "") + "</div></div>" +
      '<div class="tot"><b>' + saidIn.length + "</b>said they’re in" + (standby.length ? " · " + standby.length + " standby" : "") + "</div></header>" +
      table("Said they’re in", saidIn) + (standby.length ? table("Standby", standby) : "") + table("Walk-ins", null, blank(12)) +
      '<p class="foot">Tick the box when they arrive. Afterwards, tick the same people in the dashboard (or the Here column on the Responses tab) so attendance is saved. Printed ' + new Date().toLocaleString() + ".</p>" +
      "</body></html>";
    const w = window.open("", "_blank");
    if (!w) { toast("Allow pop-ups for this page to print the sheet.", true); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 300);
  }

  async function tick(btn) {
    const row = S.detail.rows.find(x => x.playerId === btn.dataset.tick), now = !row.here;
    btn.setAttribute("aria-pressed", String(now)); btn.closest("tr").classList.toggle("is-here", now); btn.disabled = true;
    const bar = $(".o-checkbar b"); if (bar) bar.textContent = Number(bar.textContent) + (now ? 1 : -1);
    try {
      await api("checkIn", { runId: S.runId, playerId: row.playerId, here: now });
      await refreshRun(); refreshOverviewQuiet();
    } catch (e) {
      toast(e.message, true); btn.setAttribute("aria-pressed", String(!now)); btn.closest("tr").classList.toggle("is-here", !now); btn.disabled = false;
      if (bar) bar.textContent = Number(bar.textContent) - (now ? 1 : -1);
    }
  }
  async function setAnswer(sel) {
    const row = S.detail.rows.find(x => x.playerId === sel.dataset.p), was = row.answer, ans = sel.value;
    let promote = false;
    if (was === "In" && ans !== "In" && S.detail.run.max && S.detail.counts.Standby) promote = confirm("Move the first person on standby into this spot and email them?");
    sel.disabled = true;
    try {
      const r = await api("setAnswer", { runId: S.runId, playerId: row.playerId, answer: ans, promote });
      toast(row.name + " marked " + ans + (r.promoted ? ". " + r.promoted + " moved up from standby." : "."));
      await refreshRun(); refreshOverviewQuiet();
    } catch (e) { toast(e.message, true); sel.value = was; sel.disabled = false; }
  }
  const ciDlg = $("#checkDialog");
  let ciSearch = "", ciPoll = null;
  function openCheckIn() {
    ciSearch = ""; $("#ciSearch").value = "";
    $("#ciRun").textContent = S.detail.run.when + " · " + S.detail.run.place;
    renderCheckIn(); ciDlg.showModal();
    clearInterval(ciPoll); // stay in sync with other leaders checking people in at the door
    ciPoll = setInterval(async () => { if (!ciDlg.open || ciBusy) return; try { S.detail = await api("run", { runId: S.runId }); if (!ciBusy) renderCheckIn(); } catch (_) {} }, 15000);
  }
  let ciBusy = 0;
  ciDlg.addEventListener("close", () => { clearInterval(ciPoll); refreshRun(); refreshOverviewQuiet(); });
  $("#ciClose").onclick = () => ciDlg.close();
  $("#ciSearch").oninput = e => { ciSearch = e.target.value; renderCheckIn(); };
  function renderCheckIn() {
    const rows = S.detail.rows, here = rows.filter(x => x.here).length, saidIn = rows.filter(x => x.answer === "In").length;
    $("#ciHere").textContent = here;
    $("#ciOf").textContent = "here" + (saidIn ? " · " + saidIn + " said they’re in" : "");
    $("#ciBar").style.width = Math.min(100, (100 * here) / Math.max(1, saidIn, here)) + "%";
    const q = ciSearch.toLowerCase().trim(), qd = q.replace(/\D/g, "");
    const match = x => !q || x.name.toLowerCase().includes(q) || (qd.length >= 3 && String(x.phone || "").replace(/\D/g, "").includes(qd));
    const item = (x, sub) => '<button class="ci-row' + (x.here ? " here" : "") + '" data-ci="' + esc(x.playerId) + '" aria-pressed="' + !!x.here + '">' +
      '<span class="ci-name"><b>' + esc(x.name) + "</b><small>" + esc(sub) + '</small></span><span class="ci-tick" aria-hidden="true">✓</span></button>';
    const byName = (a, b) => (a.here === b.here ? 0 : a.here ? 1 : -1) || a.name.localeCompare(b.name); // still to arrive first
    const sec = (title, list, sub) => list.length ? '<h3 class="ci-sec">' + title + " <span>" + list.length + "</span></h3>" + list.sort(byName).map(x => item(x, sub(x))).join("") : "";
    let html = sec("Said they’re in", rows.filter(x => x.answer === "In" && match(x)), x => x.here ? "Here" + (x.checkedInAt ? " · " + x.checkedInAt.slice(11) : "") : "Said I’m in") +
      sec("Standby", rows.filter(x => x.answer === "Standby" && match(x)), x => x.here ? "Here" : "On standby");
    if (q) { // walk-ins: anyone else in the community
      const inRun = new Set(rows.filter(x => x.answer === "In" || x.answer === "Standby").map(x => x.playerId));
      const others = S.data.players.filter(p => !inRun.has(p.id) && p.status !== "Inactive").map(p => {
        const r = rows.find(x => x.playerId === p.id);
        return { playerId: p.id, name: p.name, phone: p.phone, here: !!(r && r.here), answer: r ? r.answer : "", status: p.status };
      }).filter(match);
      html += sec("Everyone else", others, x => (x.answer === "Out" ? "Said can’t make it" : x.answer === "Pending" ? "Didn’t answer" : "Not invited") + (x.status !== "Active" ? " · " + x.status : "") + " · tap if they’re here");
    }
    $("#ciList").innerHTML = html || '<p class="o-empty">' + (q ? "No one by that name. Check the spelling, or add them on the Players tab." : "Nobody has said they’re in yet. Search a name to check someone in.") + "</p>";
    $$("#ciList [data-ci]").forEach(b => (b.onclick = () => toggleHere(b)));
  }
  async function toggleHere(btn) {
    const id = btn.dataset.ci, row = S.detail.rows.find(x => x.playerId === id), now = !(row && row.here);
    const p = S.data.players.find(x => x.id === id);
    btn.classList.toggle("here", now); btn.setAttribute("aria-pressed", String(now)); btn.disabled = true; ciBusy++;
    try {
      const r = await api("checkIn", { runId: S.runId, playerId: id, here: now });
      const t = new Date(), hm = String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0");
      if (!now) { S.detail = await api("run", { runId: S.runId }); } // undo can change their answer back: get the saved state
      else if (row) { row.here = true; row.answer = "In"; row.checkedInAt = "0000-00-00 " + hm; }
      else if (!row) S.detail.rows.push({ playerId: id, name: p.name, phone: p.phone, email: p.email, status: p.status, answer: "In", here: true, checkedInAt: "0000-00-00 " + hm });
      if (r.walkIn) toast((p ? p.name : "Walk-in") + " checked in as a walk-in.");
      if (now && ciSearch) { ciSearch = ""; $("#ciSearch").value = ""; }
      renderCheckIn();
    } catch (e) { toast(e.message, true); btn.classList.toggle("here", !now); btn.setAttribute("aria-pressed", String(!now)); btn.disabled = false; }
    finally { ciBusy--; }
  }

  async function refreshOverviewQuiet() { try { S.data = await api("overview"); renderStats(); renderRuns(); renderPlayers(); } catch (_) {} }

  const runDlg = $("#runDialog"), runForm = $("#runForm");
  $("#newRunBtn").onclick = () => openRunForm(null);
  function openRunForm(r) {
    runForm.reset(); showErr($("#runError"), "");
    runForm.dataset.id = r ? r.id : "";
    $("#runDialogTitle").textContent = r ? "Edit run" : "New run";
    if (r) { runForm.date.value = r.date; runForm.start.value = r.start; runForm.end.value = r.end; runForm.place.value = r.place; runForm.address.value = r.address; runForm.details.value = r.details; runForm.max.value = r.max || ""; runForm.court.value = r.court || "Full court"; }
    else {
      const last = S.data.runs.filter(x => x.status !== "Cancelled").slice(-1)[0]; // reuse the usual place/time
      if (last) { runForm.start.value = last.start; runForm.end.value = last.end; runForm.place.value = last.place; runForm.address.value = last.address; runForm.max.value = last.max || ""; runForm.court.value = last.court || "Full court"; }
    }
    runDlg.showModal();
  }
  runForm.addEventListener("submit", async e => {
    if (e.submitter && e.submitter.value === "cancel") return;
    e.preventDefault();
    const f = runForm, btn = $("#runSave");
    busy(btn, true, "Saving…"); showErr($("#runError"), "");
    try {
      const r = await api("saveRun", { run: { id: f.dataset.id || undefined, date: f.date.value, start: f.start.value, end: f.end.value, place: f.place.value, address: f.address.value, details: f.details.value, max: f.max.value, court: f.court.value } });
      runDlg.close(); toast(f.dataset.id ? "Run updated." : "Run added. Next: send invites.");
      S.runId = r.id; await loadAll(true);
    } catch (err) { showErr($("#runError"), err.message); }
    busy(btn, false);
  });

  const sendDlg = $("#sendDialog"), sendForm = $("#sendForm");
  let sendMode = "invite", picked = new Set();
  function openSend(mode) {
    sendMode = mode; sendForm.reset(); picked = new Set(); showErr($("#sendError"), "");
    const r = S.detail.run;
    $("#sendTitle").textContent = mode === "invite" ? "Send invites" : "Send a reminder";
    $("#sendRun").textContent = r.when + " · " + r.place;
    $("#audience").hidden = mode !== "invite";
    $("#pickBox").hidden = true;
    const ps = S.data.players.filter(p => p.status !== "Inactive");
    $('[data-n="active"]').textContent = "(" + ps.filter(p => p.status === "Active").length + ")";
    $('[data-n="waitlist"]').textContent = "(" + ps.filter(p => p.status === "Waitlist").length + ")";
    $('[data-n="everyone"]').textContent = "(" + ps.length + ")";
    $('[data-n="picked"]').textContent = "";
    $("#preview").innerHTML = ""; sendDlg.querySelector(".o-preview").open = false;
    renderPick(); updateSum();
    sendDlg.showModal();
  }
  function recipients() {
    if (sendMode === "remind") return S.detail.rows.filter(x => x.answer === "Pending" && x.status !== "Inactive" && !(x.mail && x.mail.status === "Queued")).length;
    const aud = sendForm.aud.value, ps = S.data.players.filter(p => p.status !== "Inactive");
    const list = aud === "active" ? ps.filter(p => p.status === "Active") : aud === "waitlist" ? ps.filter(p => p.status === "Waitlist") : aud === "everyone" ? ps : ps.filter(p => picked.has(p.id));
    const invited = new Set(S.detail.rows.filter(x => x.invitedAt || (x.mail && x.mail.status === "Queued")).map(x => x.playerId));
    return { total: list.length, fresh: list.filter(p => !invited.has(p.id)).length };
  }
  function updateSum() {
    const d = S.data, canNow = Math.max(0, d.quota - (d.reserve || 0));
    let n, extra = "";
    if (sendMode === "remind") n = recipients();
    else { const r = recipients(); n = r.fresh; if (r.total > r.fresh) extra = " (" + (r.total - r.fresh) + " already invited, skipped)"; }
    const now = Math.min(n, canNow), later = n - now;
    let html = "This sends <b>" + n + (n === 1 ? " email" : " emails") + "</b>, one per person" + extra + ".";
    if (n && later) html += '<span class="warn">Gmail allows ' + d.quota + " more today. " + now + " go now, the other " + later + " go out automatically when the limit resets (checked hourly). Free Gmail accounts can send about 100 a day, so invite a few days ahead.</span>";
    $("#sendSum").innerHTML = html;
    $("#sendGo").disabled = !n;
    $("#sendGo").textContent = n ? "Send " + n : "Send";
  }
  function renderPick() {
    const q = ($("#pickSearch").value || "").toLowerCase();
    const ps = S.data.players.filter(p => p.status !== "Inactive" && (!q || (p.name + " " + p.email).toLowerCase().includes(q)));
    $("#pickList").innerHTML = ps.map(p => '<label><input type="checkbox" value="' + esc(p.id) + '"' + (picked.has(p.id) ? " checked" : "") + "> " + esc(p.name) + "<small>" + esc(p.status) + "</small></label>").join("") || '<p class="o-hint" style="padding:8px 12px">No matches.</p>';
    $$("#pickList input").forEach(i => (i.onchange = () => { i.checked ? picked.add(i.value) : picked.delete(i.value); $('[data-n="picked"]').textContent = picked.size ? "(" + picked.size + ")" : ""; updateSum(); }));
  }
  $("#pickSearch").oninput = renderPick;
  sendForm.addEventListener("change", e => { if (e.target.name === "aud") { $("#pickBox").hidden = sendForm.aud.value !== "picked"; updateSum(); } });
  sendDlg.querySelector(".o-preview").addEventListener("toggle", async e => {
    if (!e.target.open) return;
    $("#preview").innerHTML = '<p class="o-hint">Loading preview…</p>';
    try {
      const r = await api("preview", { runId: S.runId, kind: sendMode === "invite" ? "invite" : "reminder", note: sendForm.note.value });
      const f = document.createElement("iframe"); f.setAttribute("sandbox", ""); f.title = "Email preview"; f.srcdoc = '<base target="_blank">' + r.html;
      $("#preview").innerHTML = '<p class="o-hint"><b>Subject:</b> ' + esc(r.subject) + "</p>"; $("#preview").appendChild(f);
    } catch (err) { $("#preview").innerHTML = '<p class="form-error">' + esc(err.message) + "</p>"; }
  });
  sendForm.note.addEventListener("change", () => { const p = sendDlg.querySelector(".o-preview"); if (p.open) { p.open = false; } });
  sendForm.addEventListener("submit", async e => {
    if (e.submitter && e.submitter.value === "cancel") return;
    e.preventDefault();
    const btn = $("#sendGo"); busy(btn, true, "Sending…"); showErr($("#sendError"), "");
    try {
      const r = sendMode === "invite"
        ? await api("invite", { runId: S.runId, audience: sendForm.aud.value, ids: [...picked], note: sendForm.note.value })
        : await api("remind", { runId: S.runId, note: sendForm.note.value });
      sendDlg.close(); toast(sendResultText(r));
      await loadAll(true);
    } catch (err) { showErr($("#sendError"), err.message); }
    busy(btn, false);
  });

  const cancelDlg = $("#cancelDialog"), cancelForm = $("#cancelForm");
  function openCancel() {
    cancelForm.reset(); showErr($("#cancelError"), "");
    const c = S.detail.counts;
    $("#cancelRunText").textContent = S.detail.run.when + " · " + S.detail.run.place + " · " + (c.In + c.Standby + c.Pending) + " people would get the email.";
    cancelDlg.showModal();
  }
  cancelForm.addEventListener("submit", async e => {
    if (e.submitter && e.submitter.value === "cancel") return;
    e.preventDefault();
    const btn = $("#cancelGo"); busy(btn, true, "Cancelling…");
    try {
      const r = await api("cancelRun", { runId: S.runId, notify: cancelForm.notify.checked, note: cancelForm.note.value });
      cancelDlg.close(); toast(cancelForm.notify.checked ? "Run cancelled. " + sendResultText(r) : "Run cancelled.");
      await loadAll(true);
    } catch (err) { showErr($("#cancelError"), err.message); }
    busy(btn, false);
  });

  function renderPlayers() {
    const ps = S.data.players;
    $$("#statusChips button").forEach(b => {
      const f = b.dataset.f; b.querySelector("span").textContent = f === "all" ? ps.length : ps.filter(p => p.status === f).length;
      b.setAttribute("aria-pressed", String(f === S.filter));
    });
    const q = S.search.toLowerCase().trim(), qd = q.replace(/\D/g, "");
    let list = ps.filter(p => (S.filter === "all" || p.status === S.filter) && (!q || (p.name + " " + p.email).toLowerCase().includes(q) || (qd.length >= 3 && p.phone.replace(/\D/g, "").includes(qd))));
    list = list.slice().sort((a, b) => (S.filter === "Waitlist" ? a.signedUp.localeCompare(b.signedUp) : a.name.localeCompare(b.name)));
    S.shown = list.map(p => p.id);
    $("#playersTable tbody").innerHTML = list.map(p =>
      '<tr class="' + (S.selected.has(p.id) ? "sel" : "") + '"><td class="c"><input type="checkbox" data-id="' + esc(p.id) + '"' + (S.selected.has(p.id) ? " checked" : "") + ' aria-label="Select ' + esc(p.name) + '"></td>' +
      '<td class="name"><b>' + esc(p.name) + "</b>" + (p.notes ? "<small>" + esc(p.notes) + "</small>" : "") + '</td><td><span class="o-pill ' + esc(p.status) + '">' + esc(p.status) + "</span></td>" +
      '<td class="hide-sm">' + esc(p.email) + '</td><td class="hide-sm">' + esc(p.phone) + '</td><td class="hide-sm"><small>' + esc(p.signedUp.slice(0, 10)) + "</small></td>" +
      '<td class="hide-sm">' + (p.attended ? "<b>" + p.attended + "</b>" : '<small class="o-muted">0</small>') + (p.noShows ? ' <small class="o-noshow-n">' + p.noShows + " no-show" + (p.noShows === 1 ? "" : "s") + "</small>" : "") + "</td></tr>").join("") ||
      '<tr><td colspan="7" class="o-hint" style="text-align:center;padding:24px">No players here.</td></tr>';
    $$("#playersTable tbody input").forEach(i => (i.onchange = () => { i.checked ? S.selected.add(i.dataset.id) : S.selected.delete(i.dataset.id); i.closest("tr").classList.toggle("sel", i.checked); bulkBar(); }));
    $("#checkAll").checked = list.length > 0 && list.every(p => S.selected.has(p.id));
    bulkBar();
  }
  function bulkBar() {
    const n = S.selected.size;
    $("#bulk").hidden = !n;
    $("#bulkCount").textContent = n + " selected";
  }
  $$("#statusChips button").forEach(b => (b.onclick = () => { S.filter = b.dataset.f; S.selected.clear(); renderPlayers(); }));
  $("#search").oninput = e => { S.search = e.target.value; renderPlayers(); };
  $("#checkAll").onchange = e => { (S.shown || []).forEach(id => (e.target.checked ? S.selected.add(id) : S.selected.delete(id))); renderPlayers(); };
  $("#bulkClear").onclick = () => { S.selected.clear(); renderPlayers(); };
  $$("#bulk [data-set]").forEach(b => (b.onclick = () => bulkSet(b.dataset.set, b)));

  const actDlg = $("#activateDialog"), actForm = $("#activateForm");
  async function bulkSet(status, btn) {
    const ids = [...S.selected], n = ids.length;
    if (status === "Active") {
      const room = S.data.settings.cap - count("Active");
      actForm.reset(); showErr($("#actError"), "");
      $("#actTitle").textContent = "Move " + n + " to Active";
      $("#actText").textContent = room >= n ? "That leaves " + (room - n) + " of " + S.data.settings.cap + " spots open." : "Only " + Math.max(0, room) + " spots are open (cap " + S.data.settings.cap + "). Pick fewer people or raise the cap in Settings.";
      $("#actGo").disabled = room < n;
      actDlg.showModal();
      return;
    }
    const msg = status === "Inactive" ? "Mark " + n + " as inactive? They won't get any more emails." : "Move " + n + " to the waitlist?";
    if (!confirm(msg)) return;
    busy(btn, true, "Saving…");
    try { const r = await api("setStatus", { ids, status }); toast(r.changed + " moved to " + status + "."); S.selected.clear(); await loadAll(true); }
    catch (e) { toast(e.message, true); }
    busy(btn, false);
  }
  actForm.addEventListener("submit", async e => {
    if (e.submitter && e.submitter.value === "cancel") return;
    e.preventDefault();
    const btn = $("#actGo"); busy(btn, true, "Saving…");
    try {
      const r = await api("setStatus", { ids: [...S.selected], status: "Active", notify: actForm.notify.checked, note: actForm.note.value });
      actDlg.close(); toast(r.changed + " moved to Active." + (r.result ? " " + sendResultText(r, "Sent") : ""));
      S.selected.clear(); await loadAll(true);
    } catch (err) { showErr($("#actError"), err.message); }
    busy(btn, false);
  });

  function renderSettings() {
    const f = $("#settingsForm"), s = S.data.settings;
    f.cap.value = s.cap; f.mode.value = s.mode; f.accepting.checked = s.accepting;
  }
  $("#settingsForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    busy(btn, true, "Saving…"); showErr($("#setError"), "");
    try { await api("saveSettings", { cap: f.cap.value, mode: f.mode.value, accepting: f.accepting.checked }); toast("Settings saved."); await loadAll(true); }
    catch (err) { showErr($("#setError"), err.message); }
    busy(btn, false);
  });

  S.code = store.get();
  if (S.code && !window.HM.isDemo()) loadAll().catch(err => showSignin(err.message));
  else showSignin();
})();
