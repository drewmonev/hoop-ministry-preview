// The Hoop Ministry: the moving parts of the home page. Every photo is a still from real footage, so the photos can come to life.
//  1) [data-clip] photos play their few seconds of video: once when first seen, again on hover or tap
//     ([data-clip-loop] keeps playing while it's on screen and has a pause button; cards in [data-clip-row] take turns, in order, so the night plays out)
//  2) the verse photo brightens as the words light up (the words themselves: ui.js)
// With reduced motion or data saver on, nothing here runs and the photos stay as they are.
(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const saver = !!(navigator.connection && navigator.connection.saveData);

  /* ---- 1) photos that come to life ---- */
  if (!saver && "IntersectionObserver" in window) {
    const hover = matchMedia("(hover: hover) and (pointer: fine)");
    const items = [...document.querySelectorAll("[data-clip]")].map(box => {
      const v = document.createElement("video");
      v.muted = true; v.playsInline = true; v.preload = "none"; v.tabIndex = -1;
      v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
      box.querySelector("img").after(v);
      v.loop = box.hasAttribute("data-clip-loop");
      const it = { box, v, rate: +box.dataset.rate || 1, done: null };
      const end = () => { box.classList.remove("playing"); const d = it.done; it.done = null; if (d) d(); };
      v.addEventListener("ended", end);
      v.addEventListener("error", end);
      v.addEventListener("playing", () => box.classList.add("playing"));
      it.load = () => { if (!v.src) { v.src = box.dataset.clip; v.preload = "auto"; v.load(); } };
      it.play = () => new Promise(ok => {
        it.load(); it.done = ok; v.currentTime = 0; v.playbackRate = it.rate;
        const p = v.play(); if (p) p.catch(() => { it.done = null; ok(); });
      });
      it.stop = () => { v.pause(); box.classList.remove("playing"); const d = it.done; it.done = null; if (d) d(); };
      return it;
    });
    const of = el => items.find(i => i.box === el);

    // get the files only when the photo is near the screen
    const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { near.unobserve(e.target); of(e.target).load(); } }), { rootMargin: "500px 0px" });
    items.forEach(i => near.observe(i.box));

    // a row of cards: each takes its turn once; touching any card ends the turns
    document.querySelectorAll("[data-clip-row]").forEach(row => {
      const cards = [...row.querySelectorAll("[data-clip]")].map(of);
      cards.forEach(c => (c.row = row));
      let touched = false;
      const only = c => { touched = true; cards.forEach(o => { if (o !== c) o.stop(); }); c.play(); };
      cards.forEach(c => {
        c.box.addEventListener("pointerenter", () => { if (hover.matches) only(c); });
        c.box.addEventListener("click", () => only(c));
      });
      const io = new IntersectionObserver(async es => {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        if (row.scrollWidth - row.clientWidth > 4) {              // phones: the card you swipe to plays
          const inView = new IntersectionObserver(xs => xs.forEach(x => {
            const c = of(x.target);
            if (x.isIntersecting && !c.on) { c.on = true; only(c); } else if (!x.isIntersecting) { c.on = false; c.stop(); }
          }), { root: row, threshold: 0.8 });
          cards.forEach(c => inView.observe(c.box));
          return;
        }
        for (const c of cards) { if (touched) break; await c.play(); }
      }, { threshold: 0.6 });
      io.observe(row);
    });

    // the loop: plays while it's on screen, unless someone paused it
    items.filter(i => i.v.loop).forEach(i => {
      const btn = i.box.querySelector(".clip-toggle");
      let off = false, inView = false;
      const go = () => {
        if (inView && !off) { i.load(); i.v.playbackRate = i.rate; const p = i.v.play(); if (p) p.catch(() => {}); } else i.v.pause();
      };
      const label = () => { i.box.classList.toggle("paused", i.v.paused); btn.setAttribute("aria-label", i.v.paused ? "Play video" : "Pause video"); };
      i.v.addEventListener("play", label); i.v.addEventListener("pause", label);
      i.v.addEventListener("loadeddata", () => { btn.hidden = false; label(); });
      btn.addEventListener("click", () => { off = !i.v.paused; inView = true; go(); });
      new IntersectionObserver(es => { inView = es[es.length - 1].isIntersecting; go(); }, { threshold: 0.35 }).observe(i.box);
    });

    // photos on their own
    const alone = items.filter(i => !i.row && !i.v.loop);
    const once = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { once.unobserve(e.target); of(e.target).play(); } }), { threshold: 0.6 });
    alone.forEach(i => {
      once.observe(i.box);
      const again = () => { if (i.v.paused) i.play(); };
      i.box.addEventListener("pointerenter", () => { if (hover.matches) again(); });
      i.box.addEventListener("click", again);
    });
  }

  /* ---- 2) the verse photo brightens with the words ---- */
  const p = document.querySelector("[data-light]"), pic = document.querySelector(".verse img");
  if (p && pic) {
    let raf = 0;
    const set = () => {
      raf = 0;
      const all = p.querySelectorAll("span").length, lit = p.querySelectorAll("span.lit").length;
      pic.style.setProperty("--lit", all ? (lit / all).toFixed(3) : 1);
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(() => requestAnimationFrame(set)); };
    addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); set();
  }
})();
