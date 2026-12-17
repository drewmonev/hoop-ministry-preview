// The Hoop Ministry: small page helpers.
//  1) phone menu sheet (menu button in the top bar)
//  2) "How the waitlist works" folds shut on phones, stays open on computers
//  4) the verse ([data-light]) lights up word by word as it scrolls past
//  3) [data-swipe] rows get dots under them (and a "Swipe" hint with data-swipe-hint)
(function () {
  const phone = matchMedia("(max-width: 820px)");

  /* ---- 1) menu ---- */
  const btn = document.getElementById("menuBtn"), sheet = document.getElementById("menuSheet"), nav = document.querySelector(".nav");
  if (btn && sheet && nav) {
    const set = open => {
      btn.setAttribute("aria-expanded", open);
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      sheet.style.top = nav.getBoundingClientRect().bottom + "px";
      sheet.hidden = !open;
      document.documentElement.classList.toggle("menu-open", open);
    };
    btn.addEventListener("click", () => set(btn.getAttribute("aria-expanded") !== "true"));
    sheet.addEventListener("click", e => { if (e.target.closest("a")) set(false); });
    nav.addEventListener("click", e => { if (e.target.closest("a")) set(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !sheet.hidden) { set(false); btn.focus(); } });
    matchMedia("(min-width: 641px)").addEventListener("change", e => { if (e.matches) set(false); });
  }

  /* ---- 2) waitlist details ---- */
  const how = document.getElementById("how");
  if (how) {
    const fit = () => { how.open = !phone.matches; };
    fit(); phone.addEventListener("change", fit);
  }

  /* ---- 3) swipe dots ---- */
  document.querySelectorAll("[data-swipe]").forEach(row => {
    const items = [...row.children];
    if (items.length < 2) return;
    const bar = document.createElement("div");
    bar.className = "swipe-bar"; bar.setAttribute("aria-hidden", "true");
    const dots = items.map(it => {
      const d = document.createElement("button");
      d.type = "button"; d.tabIndex = -1;
      d.addEventListener("click", () => row.scrollTo({ left: it.offsetLeft - (row.clientWidth - it.offsetWidth) / 2, behavior: "smooth" }));
      bar.appendChild(d); return d;
    });
    let hint = null;
    if (row.hasAttribute("data-swipe-hint")) { hint = document.createElement("span"); hint.className = "swipe-hint"; hint.textContent = "Swipe →"; bar.appendChild(hint); }
    row.after(bar);
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = row.scrollWidth - row.clientWidth;
      bar.hidden = max < 4;                                     // nothing to swipe (e.g. the fact cards on a computer)
      const mid = row.scrollLeft + row.clientWidth / 2;
      let best = 0, gap = Infinity;
      items.forEach((it, i) => { const d = Math.abs(it.offsetLeft + it.offsetWidth / 2 - mid); if (d < gap) { gap = d; best = i; } });
      if (row.scrollLeft < 4) best = 0;
      if (row.scrollLeft > max - 4) best = items.length - 1;
      dots.forEach((d, i) => d.classList.toggle("on", i === best));
      if (hint && row.scrollLeft > 24) hint.classList.add("gone");
    };
    row.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    addEventListener("resize", update);
    update();
  });

  /* ---- 4) verse lights up ---- */
  const verse = document.querySelector("[data-light]");
  if (verse && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const words = verse.textContent.trim().split(/\s+/);
    verse.textContent = "";
    const spans = words.map((w, i) => {
      const s = document.createElement("span");
      s.textContent = w; if (i) verse.append(" "); verse.append(s); return s;
    });
    verse.classList.add("lighting");
    let raf = 0;
    const light = () => {
      raf = 0;
      const b = verse.getBoundingClientRect(), h = innerHeight;
      // starts as the verse comes up from the bottom, fully lit once its middle reaches the middle of the screen
      const t = Math.min(1, Math.max(0, (h * 0.92 - b.top) / (h * 0.42 + b.height / 2)));
      spans.forEach((s, i) => s.classList.toggle("lit", i < Math.ceil(t * spans.length)));
    };
    addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(light); }, { passive: true });
    addEventListener("resize", light);
    light();
  }
})();
