// The Hoop Ministry: public page (spots meter + sign-up form)
(function () {
  const C = window.HM_CONFIG || {};
  const $ = s => document.querySelector(s);
  const openedAt = Date.now();
  document.getElementById("yr").textContent = new Date().getFullYear();
  if (C.INSTAGRAM) document.querySelectorAll("[data-ig]").forEach(a => (a.href = C.INSTAGRAM));
  if (C.GROVE_INSTAGRAM) document.querySelectorAll("[data-grove]").forEach(a => (a.href = C.GROVE_INSTAGRAM));

  /* ---- spots ---- */
  function showStatus(s) {
    if (!s || !s.ok) return;
    window.HM_STATUS = s; document.dispatchEvent(new CustomEvent("hm:status", { detail: s })); // facts.js animates the quick-facts cards
    document.querySelectorAll(".capText").forEach(el => (el.textContent = s.cap));
    $("#statCap").textContent = s.cap;
    if (!s.accepting) closeForm();
    if (!s.showSpots) return;
    const pill = $("#heroSpots");
    const joining = s.mode === "auto" && s.open > 0;
    pill.hidden = false;
    pill.classList.toggle("full", !joining);
    pill.textContent = joining ? s.open + (s.open === 1 ? " spot" : " spots") + " open right now"
      : s.open > 0 ? "Waitlist open · " + s.active + " of " + s.cap + " spots filled"
      : "Currently waitlist only · all " + s.cap + " spots filled";
    $("#fullNote").hidden = s.open > 0;
    $("#meter").hidden = false;
    $("#meterText").textContent = s.active + " of " + s.cap + " spots filled" + (s.open > 0 ? "" : " · waitlist only");
    requestAnimationFrame(() => ($("#meterFill").style.width = Math.min(100, (100 * s.active) / Math.max(1, s.cap)) + "%"));
    const label = joining ? "Join the community" : "Join the waitlist";
    $("#formTitle").textContent = joining ? "Sign up" : "Join the waitlist";
    $("#submitBtn").textContent = label; $("#heroCta").textContent = label;
  }
  function closeForm() {
    const f = $("#signupForm");
    f.querySelectorAll("input, button").forEach(el => (el.disabled = true));
    $("#formTitle").textContent = "Sign-ups are closed";
    showError("Sign-ups are closed right now. Follow us on Instagram to hear when they open.");
  }
  if (window.HM.isDemo()) showStatus({ ok: true, accepting: true, showSpots: true, cap: 100, active: 100, open: 0, mode: "waitlist" });
  else window.HM.get({ action: "status" }).then(showStatus).catch(() => {});

  /* ---- form ---- */
  const form = $("#signupForm");
  function showError(msg) { const e = $("#formError"); e.textContent = msg; e.hidden = !msg; }
  function digits(v) { let d = String(v).replace(/\D/g, ""); if (d.length === 11 && d[0] === "1") d = d.slice(1); return d; }
  form.phone.addEventListener("blur", () => {
    const d = digits(form.phone.value);
    if (d.length === 10) form.phone.value = "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6);
  });
  form.addEventListener("input", e => { e.target.removeAttribute("aria-invalid"); });

  function check() {
    const bad = [];
    if (form.name.value.trim().length < 2) bad.push([form.name, "Please fill in your name."]);
    if (digits(form.phone.value).length !== 10) bad.push([form.phone, "Please enter a 10-digit phone number."]);
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(form.email.value.trim())) bad.push([form.email, "Please enter a valid email address."]);
    bad.forEach(([el]) => el.setAttribute("aria-invalid", "true"));
    if (bad.length) { showError(bad[0][1]); bad[0][0].focus(); return false; }
    return true;
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    showError("");
    if (!check()) return;
    const btn = $("#submitBtn"), label = btn.textContent;
    btn.disabled = true; btn.textContent = "Sending…";
    const body = { action: "signup", name: form.name.value.trim(), phone: form.phone.value.trim(), email: form.email.value.trim(), hm_hp_note: form.hm_hp_note.value, t: Date.now() - openedAt };
    try {
      let r;
      try { r = await window.HM.post(body); }
      catch (err) { if (err.demo) r = { ok: true, status: "Waitlist", demo: true }; else throw err; }
      if (!r.ok) throw new Error(r.error || "Something went wrong. Please try again.");
      done(r, body.name);
    } catch (err) {
      showError(err.message);
      btn.disabled = false; btn.textContent = label;
    }
  });

  function done(r, name) {
    const first = name.split(/\s+/)[0];
    form.hidden = true;
    const card = $("#doneCard");
    if (r.already) { $("#doneTitle").textContent = "You’re already on the list"; $("#doneText").textContent = "Good news, " + first + ": we already have you. Watch your email for updates from us."; }
    else if (r.status === "Active") { $("#doneTitle").textContent = "You’re in, " + first + "!"; $("#doneText").textContent = "Welcome to the community. We’ll email you before each run with the time, place and a button to say you’re coming."; }
    else { $("#doneTitle").textContent = "You’re on the waitlist!"; $("#doneText").textContent = "Thanks, " + first + ". Leaders open spots every quarter and we’ll email you as soon as one opens up." + (r.demo ? " (Demo mode: nothing was saved.)" : ""); }
    card.hidden = false; card.focus();
  }
})();
