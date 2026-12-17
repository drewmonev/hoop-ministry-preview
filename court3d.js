// The Hoop Ministry: "Step onto the court" section, an interactive 3D model of the home court.
// three.js (cdnjs) + a few examples/js add-ons (jsDelivr) + gym3d.js load only when the section comes near the screen
// (or after a tap, for people on data saver). If WebGL isn't available, the still picture stays.
(function () {
  const stage = document.getElementById("court3d");
  if (!stage) return;
  const THREE_URL = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
  const EX = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/";
  // phones / touch / low-memory devices skip the glow effect files (the court still looks right without them)
  const lite = Math.min(innerWidth, innerHeight) < 600 || !!(window.matchMedia && matchMedia("(pointer: coarse)").matches) || (navigator.deviceMemory || 8) <= 4;
  const ADDONS = lite ? ["environments/RoomEnvironment.js"] : ["environments/RoomEnvironment.js", "shaders/CopyShader.js", "shaders/LuminosityHighPassShader.js",
    "postprocessing/EffectComposer.js", "postprocessing/RenderPass.js", "postprocessing/ShaderPass.js", "postprocessing/UnrealBloomPass.js"];
  const load = src => new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  const $ = s => document.querySelector(s);
  let api = null, started = false, arriving = false;

  async function start() {
    if (started) return; started = true;
    stage.classList.add("loading");
    try {
      if (!window.THREE) {
        await load(THREE_URL);
        await Promise.all(ADDONS.slice(0, 3).map(f => load(EX + f)));       // independent add-ons
        for (const f of ADDONS.slice(3)) await load(EX + f);                  // the glow chain, in order
      }
    } catch (e) { /* add-ons are optional */ }
    try { if (window.THREE && !window.HMGym) await load("gym3d.js?v=46"); } catch (e) {}
    stage.classList.remove("loading");
    api = window.HMGym ? window.HMGym.mount(stage, { interactive: true, lite, onInteract: () => { if (!arriving) stage.classList.add("touched"); } }) : null;
    if (!api) { stage.classList.add("failed"); return; }
    stage.classList.add("live");
    stage.hmCourt = api;
    document.querySelectorAll("[data-court]").forEach(b => (b.disabled = false));
    arrive();
  }

  // the first look: you're at the free-throw line, then the camera pulls back to the whole court (once, when the section is on screen)
  function arrive() {
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    api.snap("freethrow");
    const io = new IntersectionObserver(es => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      setTimeout(() => {
        if (stage.classList.contains("touched")) return;          // already exploring: leave them be
        arriving = true; api.setView("full"); arriving = false;
      }, 700);
    }, { threshold: 0.5 });
    io.observe(stage);
  }

  document.querySelectorAll("[data-court]").forEach(b => (b.disabled = true));
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const startBtn = $("#courtStart");
  if (saveData || !("IntersectionObserver" in window)) {
    startBtn.hidden = false;
    startBtn.addEventListener("click", () => { startBtn.hidden = true; start(); });
  } else {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: "300px 0px" });
    io.observe(stage);
  }

  // view buttons, zoom
  const views = [...document.querySelectorAll("[data-court-view]")];
  views.forEach(b => b.addEventListener("click", () => {
    if (!api) return;
    api.setView(b.dataset.courtView);
    views.forEach(x => x.setAttribute("aria-pressed", x === b));
  }));
  const free = () => views.forEach(x => x.setAttribute("aria-pressed", "false"));
  document.querySelectorAll("[data-court-zoom]").forEach(b => b.addEventListener("click", () => api && api.zoom(+b.dataset.courtZoom)));
  stage.addEventListener("pointermove", e => { if (e.buttons && stage.classList.contains("dragging")) free(); });
  // keyboard: arrows turn and tilt, + and - zoom
  stage.addEventListener("keydown", e => {
    if (!api) return;
    const k = e.key, step = 0.18;
    if (k === "ArrowLeft") api.turn(step, 0); else if (k === "ArrowRight") api.turn(-step, 0);
    else if (k === "ArrowUp") api.turn(0, -0.08); else if (k === "ArrowDown") api.turn(0, 0.08);
    else if (k === "+" || k === "=") api.zoom(-1); else if (k === "-") api.zoom(1);
    else return;
    if (k.startsWith("Arrow")) free();
    e.preventDefault();
  });
})();
