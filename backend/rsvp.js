(function () {
  const card = document.getElementById("card");
  const p = new URLSearchParams(location.search);
  const run = p.get("r") || "", tok = p.get("t") || "", want = p.get("a") || "", leave = p.get("leave") === "1";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function fail(title, msg) {
    card.innerHTML = '<p class="big">🤔</p><h1>' + esc(title) + '</h1><p>' + esc(msg) + '</p><a class="btn btn-ghost dark" href="emails.html">Back to the emails</a>';
  }
  if (!tok) return fail("Link is missing a piece", "Open the button straight from your email. If it keeps happening, reply to the email and a leader will help.");
  if (window.HM.isDemo()) return fail("Demo mode", "This page saves answers once the site is connected to the ministry's Google Sheet.");

  if (leave) {
    window.HM.post({ action: "leave", t: tok }).then(r => {
      if (!r.ok) return fail("Hmm, that didn't work", r.error);
      if (r.status === "Inactive") return fail("You're already off the list", "You won't get any more emails from us. Changed your mind? Sign up again on the website.");
      card.innerHTML = '<h1>Leave the list?</h1><p>Hey ' + esc(r.first) + ', you will stop getting run emails from The Hoop Ministry and give up your spot.</p>' +
        '<div class="r-choices"><button class="btn btn-danger" id="yes">Yes, take me off</button><a class="btn btn-ghost dark" href="emails.html">Never mind</a></div><p class="r-status" id="st"></p>';
      document.getElementById("yes").onclick = async e => {
        e.target.disabled = true; document.getElementById("st").textContent = "Saving…";
        try {
          const x = await window.HM.post({ action: "leave", t: tok, confirm: true });
          if (!x.ok) throw new Error(x.error);
          card.innerHTML = '<p class="big">👋</p><h1>You\'re off the list</h1><p>Thanks for hooping with us, ' + esc(x.first) + '. You\'re always welcome back: just sign up again on the website.</p><a class="btn btn-ghost dark" href="emails.html">Back to the emails</a>';
        } catch (err) { e.target.disabled = false; document.getElementById("st").textContent = err.message; }
      };
    }).catch(err => fail("Couldn't connect", err.message));
    return;
  }

  if (!run) return fail("Link is missing a piece", "Open the button straight from your email.");
  let current = null;

  function calUrl(r) {
    if (!r.date || !r.start) return "";
    const d = r.date.replace(/-/g, ""), s = r.start.replace(":", "") + "00", e = (r.end || "").replace(":", "") + "00";
    const end = r.end ? d + "T" + e : d + "T" + String(Math.min(23, Number(r.start.slice(0, 2)) + 2)).padStart(2, "0") + r.start.slice(3) + "00";
    const q = new URLSearchParams({ action: "TEMPLATE", text: "Hoop Ministry run", dates: d + "T" + s + "/" + end, ctz: "America/Los_Angeles", location: [r.place, r.address].filter(Boolean).join(", "), details: r.details || "" });
    return "https://calendar.google.com/calendar/render?" + q.toString();
  }
  function runBox(r) {
    const map = r.address ? '<br><a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(r.address) + '" target="_blank" rel="noopener">' + esc(r.address) + "</a>" : "";
    const row = (k, v) => "<div><b>" + k + "</b><span>" + v + "</span></div>";
    return '<div class="r-run">' + row("When", esc(r.when)) + (r.place ? row("Where", esc(r.place) + map) : "") + (r.court ? row("Game", esc(r.court)) : "") + (r.details ? row("Details", esc(r.details)) : "") + "</div>";
  }
  function headline(ans, first) {
    if (ans === "In") return ["🏀", "You're in, " + first + "!", "See you on the court."];
    if (ans === "Standby") return ["⏳", "You're on standby", "This run is full. If someone drops out, you get their spot and we'll email you."];
    if (ans === "Out") return ["🙏", "Got it, " + first, "Thanks for letting us know. We'll catch you at the next one."];
    return ["🏀", "Can you make it, " + first + "?", "Tap one. You can change it any time before the run."];
  }
  function render(r) {
    current = r.answer;
    const [icon, title, sub] = headline(r.answer, r.first);
    const count = r.inCount ? '<p class="r-status">' + r.inCount + (r.max ? " of " + r.max : "") + " in so far.</p>" : "";
    const cal = r.answer === "In" ? '<a class="r-cal" target="_blank" rel="noopener" href="' + esc(calUrl(r.run)) + '">+ Add to Google Calendar</a>' : "";
    card.innerHTML = '<p class="big">' + icon + "</p><h1>" + esc(title) + "</h1><p>" + esc(sub) + "</p>" + runBox(r.run) +
      '<div class="r-choices"><button class="r-choice in" data-a="in" aria-pressed="' + (r.answer === "In" || r.answer === "Standby") + '">I\'m in</button>' +
      '<button class="r-choice out" data-a="out" aria-pressed="' + (r.answer === "Out") + '">Can\'t make it</button></div>' + cal + count + '<p class="r-status" id="st"></p>';
    card.querySelectorAll(".r-choice").forEach(b => (b.onclick = () => answer(b.dataset.a)));
  }
  async function answer(a) {
    card.querySelectorAll(".r-choice").forEach(b => (b.disabled = true));
    const st = document.getElementById("st"); if (st) st.textContent = "Saving…";
    try {
      const r = await window.HM.post({ action: "rsvp", run, t: tok, a });
      if (!r.ok) return closed(r);
      render(r);
    } catch (err) {
      card.querySelectorAll(".r-choice").forEach(b => (b.disabled = false));
      if (st) st.textContent = err.message;
    }
  }
  function closed(r) {
    if (r.run) card.innerHTML = '<p class="big">' + (r.cancelled ? "❌" : "⏱️") + "</p><h1>" + esc(r.cancelled ? "This run was cancelled" : "Answers are closed") + "</h1><p>" + esc(r.cancelled ? "Sorry about that. We'll email you about the next one." : r.error) + "</p>" + runBox(r.run);
    else fail("Hmm, that didn't work", r.error);
  }
  window.HM.post(want === "in" || want === "out" ? { action: "rsvp", run, t: tok, a: want } : { action: "rsvp", run, t: tok })
    .then(r => (r.ok ? render(r) : closed(r)))
    .catch(err => fail("Couldn't connect", err.message));
})();
