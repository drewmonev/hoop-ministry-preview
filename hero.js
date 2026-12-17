// The Hoop Ministry: hero background.
// 1) If HM_CONFIG.HERO_VIDEO is set, play it silently on a loop with hard cuts (one long take cut into segments, or a list of clips).
// 2) Otherwise, or if the video can't play, load the real-time 3D gym (three.js + gym3d.js).
// People who ask for reduced motion, or are on data saver, get the still poster (or one 3D frame).
(function () {
  const host = document.getElementById("gym3d");
  if (!host) return;
  const C = window.HM_CONFIG || {}, V = C.HERO_VIDEO || null;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = !!(navigator.connection && navigator.connection.saveData);

  const THREE_URL = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
  const EX = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/";
  const ADDONS = ["environments/RoomEnvironment.js", "shaders/CopyShader.js", "shaders/LuminosityHighPassShader.js",
    "postprocessing/EffectComposer.js", "postprocessing/RenderPass.js", "postprocessing/ShaderPass.js", "postprocessing/UnrealBloomPass.js"];
  const load = src => new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  let started3d = false;
  async function start3d() {
    if (started3d) return; started3d = true;
    try {
      await load(THREE_URL);
      await Promise.all(ADDONS.slice(0, 3).map(f => load(EX + f)));          // independent add-ons
      for (const f of ADDONS.slice(3)) await load(EX + f);                    // composer chain, in order
    } catch (e) { /* add-ons are optional; gym3d.js degrades without them */ }
    if (!window.THREE) return;
    if (window.HMGym) window.HMGym.mount(host, {});            // already loaded by the 3D court section
    else { window.HM_GYM_HERO = true; load("gym3d.js?v=46").catch(() => {}); }
  }

  function poster(src) {
    const img = new Image(); img.src = src; img.alt = ""; img.className = "hero-poster";
    host.appendChild(img); host.classList.add("ready");
  }

  // HERO_VIDEO.wide / .tall + .cuts = one long take (wide for computers, tall for phones held upright),
  //   shown as hard-cut segments: cuts = [[start, end], ...] in seconds (cutsTall for the tall file, if different).
  // HERO_VIDEO.clips = a list of separate clips played in order with hard cuts ({wide, tall}; false skips a layout).
  const portrait = window.innerWidth < window.innerHeight;
  const still = V && ((portrait && V.posterTall) || V.poster);
  let segs = [];
  if (V && (V.wide || V.tall) && (V.cuts || V.cutsTall)) {
    const src = (portrait && V.tall) || V.wide || V.tall;
    const cuts = (portrait && V.tall && V.cutsTall) || V.cuts || V.cutsTall;
    segs = cuts.map(c => ({ src, start: c[0], end: c[1] }));
  } else if (V && V.clips && V.clips.length) {
    segs = V.clips.filter(c => !(c && (portrait ? c.tall === false : c.wide === false)))
      .map(c => (typeof c === "string" ? c : (portrait && c.tall) || c.wide || c.src)).filter(Boolean)
      .map(src => ({ src, start: 0, end: 0 }));
  } else if (V && (V.wide || V.tall)) segs = [{ src: (portrait && V.tall) || V.wide || V.tall, start: 0, end: 0 }];
  if (!segs.length) return start3d();
  if (reduce || saveData) return still ? poster(still) : start3d();

  const LEAD = 0.1; // start the next segment this many seconds early so the cut lands on a real frame (no black flash)
  const mk = () => {
    const v = document.createElement("video");
    Object.assign(v, { muted: true, playsInline: true, preload: "auto" });
    v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
    if (still) v.poster = still;
    v.className = "hero-video"; host.appendChild(v); return v;
  };
  const heroEl = host.closest(".hero"); if (heroEl) heroEl.classList.add("has-video");
  const a = mk(), b = mk();
  let cur = a, nxt = b, idx = 0, cutting = false, failed = false;
  const at = i => segs[(i + segs.length) % segs.length];
  // cue: point a (hidden) video at a segment's file and start time, ready to play instantly
  function cue(v, seg) {
    const abs = new URL(seg.src, location.href).href;
    const seek = () => { try { v.currentTime = seg.start; } catch (e) {} };
    if (v.src !== abs) { v.src = seg.src; v.addEventListener("loadedmetadata", seek, { once: true }); v.load(); }
    else seek();
  }
  cue(a, at(0)); if (segs.length > 1) cue(b, at(1));
  const fail = () => { if (failed) return; failed = true; a.remove(); b.remove(); if (heroEl) heroEl.classList.remove("has-video"); start3d(); };
  a.addEventListener("error", fail); b.addEventListener("error", () => { if (segs.length === 1) fail(); });
  a.addEventListener("playing", () => { a.classList.add("on"); host.classList.add("ready"); }, { once: true });
  a.play().catch(() => { if (still) { a.classList.add("on"); host.classList.add("ready"); } else fail(); });
  function tick() {
    const seg = at(idx), end = seg.end || cur.duration;
    if (!failed && end && !cutting && cur.currentTime > end - LEAD) {
      cutting = true;
      if (segs.length === 1) { cur.currentTime = seg.start; cutting = false; }
      else nxt.play().then(() => {
        nxt.classList.add("on"); cur.classList.remove("on");   // hard cut: swap instantly
        cur.pause();
        idx = (idx + 1) % segs.length;
        cue(cur, at(idx + 1));                                  // the hidden one gets ready for the segment after next
        [cur, nxt] = [nxt, cur]; cutting = false;
      }).catch(() => { cur.currentTime = seg.start; cur.play(); cutting = false; });
    }
    if (!failed) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  // pause while scrolled away or the tab is hidden
  new IntersectionObserver(es => { const v = es[0].isIntersecting; [a, b].forEach(x => { if (!v) x.pause(); }); if (v && !document.hidden) cur.play().catch(() => {}); }).observe(host);
  document.addEventListener("visibilitychange", () => { if (document.hidden) [a, b].forEach(x => x.pause()); else cur.play().catch(() => {}); });
})();
