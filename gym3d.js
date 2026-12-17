// The Hoop Ministry: real-time 3D render of the home court (modeled on The Grove's gym in San Jose:
// warehouse roof with rust-red steel trusses, white walls, glossy maple floor with black lines,
// wall-mounted hoops). Pure code, no downloaded models.
// Needs three.js r128 + examples/js: RoomEnvironment, Reflector, EffectComposer, RenderPass, ShaderPass,
// CopyShader, LuminosityHighPassShader, UnrealBloomPass (all optional: it degrades without them).
// window.HMGym.mount(host, { interactive: true }) builds the gym inside any element. Interactive mode adds:
// drag to look around, pinch / ctrl+scroll / buttons to zoom, tap to shoot at the hoop you're facing, preset views.
(function () {
  if (!window.THREE) return;
  const T = window.THREE;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function mount(host, opts) {
  opts = opts || {};
  const live = !!opts.interactive;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  // phones / touch devices / low-memory devices get a lighter version: lower resolution, no glow pass, no small ceiling lights
  const lite = !opts.full && (!!opts.lite || small || !!(window.matchMedia && matchMedia("(pointer: coarse)").matches) || (navigator.deviceMemory || 8) <= 4);
  let dirty = true;                               // something changed that needs a redraw (the 3D court only draws when needed)

  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); }
  catch (e) { host.classList.add("no-webgl"); return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.25 : 1.75));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.physicallyCorrectLights = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new T.Scene();
  scene.background = new T.Color(0x1a1512);
  scene.fog = new T.Fog(0x3a342c, 34, 80);
  const camera = new T.PerspectiveCamera(42, 1, 0.1, 120);

  // soft studio-style reflections on wood, metal and glass
  if (T.RoomEnvironment) {
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
  }

  const RX = 26.7, RZ = 14, RH = 9.8;                // the far end has ~24 ft of black mat before the office block
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  /* ---------- helpers ---------- */
  function canvasTex(w, h, draw, opts) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c);
    t.anisotropy = maxAniso;
    if (!(opts && opts.linear)) t.encoding = T.sRGBEncoding;
    if (opts && opts.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
    return t;
  }
  const add = (m, cast, recv) => { m.castShadow = !!cast; m.receiveShadow = !!recv; scene.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent, cast) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = cast !== false; m.receiveShadow = true; (parent || scene).add(m); return m; };
  function rand(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function drawMark(g, cx, cy, r, ink, lw) { // the ministry's line-drawn basketball (their Instagram picture)
    g.save(); g.strokeStyle = ink; g.lineWidth = lw; g.lineCap = "round";
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.moveTo(cx, cy - r); g.lineTo(cx, cy + r); g.stroke();
    g.beginPath(); g.arc(cx, cy, r - lw / 2, 0, Math.PI * 2); g.clip(); // keep the side seams inside the ball
    g.beginPath(); g.ellipse(cx - r * 1.02, cy, r * 0.55, r * 0.95, 0, -Math.PI / 2, Math.PI / 2); g.stroke();
    g.beginPath(); g.ellipse(cx + r * 1.02, cy, r * 0.55, r * 0.95, 0, Math.PI / 2, Math.PI * 1.5); g.stroke();
    g.restore();
  }
  function noise(g, W, H, n, alpha) { const r = rand(3); for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${r() * alpha})`; g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); } }

  /* =====================================================================
   * THE ROOM, modeled on The Grove (San Jose) from the ministry's photos:
   *  - main court along x, center circle at the origin
   *  - far end x=+RX: white two-story office block behind the portable hoop (doors, TV, long window,
   *    French doors, black folding chairs in front, open balcony on top)
   *  - side z=+RZ: black wall pads, tall storefront windows near the entrance end (x=-RX)
   *  - side z=-RZ: wall-mounted cross-court hoops on natural pine frames over wide black pads,
   *    tall black-framed glass storefront near the corner
   *  - ends x=±RX: plain white walls, black portable hoop stands
   *  - ceiling: orange glulam beams across the room, one down the middle, lighter wood purlins lengthwise, silver foil,
   *    round LED high-bays
   *  - floor: very pale glossy maple, black main-court lines, blue-grey cross-court lines,
   *    wide black border band
   * ===================================================================== */

  /* ---------- floor ---------- */
  const S = small ? 40 : 56; // texture px per meter
  const P = (x, z) => [(x + RX) * S, (z + RZ) * S];
  function arcKey(g, hx, hz, dir, color, lw, three) {   // one half-court's markings; dir = direction toward center
    g.strokeStyle = color; g.lineWidth = lw;
    const along = dir.x !== 0; // court runs along x?
    const pt = (a, b) => along ? P(hx + a * dir.x, hz + b) : P(hx + b, hz + a * dir.z);
    const base = -1.575;
    // key 4.9 wide, 5.8 from baseline
    g.beginPath(); [[base, -2.45], [base + 5.8, -2.45], [base + 5.8, 2.45], [base, 2.45]].forEach((q, i) => { const p = pt(q[0], q[1]); i ? g.lineTo(...p) : g.moveTo(...p); }); g.stroke();
    // free-throw circle: solid half outside the key, dashed half inside (regulation)
    const ftc = (t0, t1) => { g.beginPath(); for (let k = 0; k <= 24; k++) { const t = t0 + ((t1 - t0) * k) / 24; const p = pt(base + 5.8 + Math.cos(t) * 1.8, Math.sin(t) * 1.8); k ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); };
    ftc(-Math.PI / 2, Math.PI / 2);
    g.setLineDash([0.3 * S, 0.3 * S]); ftc(Math.PI / 2, Math.PI * 1.5); g.setLineDash([]);
    // lane-line hash marks (block + spaces)
    [1.75, 2.6, 3.45, 4.3].forEach(d => [-1, 1].forEach(sd => { g.beginPath(); g.moveTo(...pt(base + d, sd * 2.45)); g.lineTo(...pt(base + d, sd * 2.65)); g.stroke(); }));
    if (three) {
      const R = 6.75, side = 6.6, a = Math.asin(side / R), cx = Math.cos(a) * R;
      g.beginPath(); g.moveTo(...pt(base, -side)); g.lineTo(...pt(cx, -side)); g.stroke();
      g.beginPath(); g.moveTo(...pt(base, side)); g.lineTo(...pt(cx, side)); g.stroke();
      g.beginPath();
      for (let k = 0; k <= 40; k++) { const t = -a + (2 * a * k) / 40; const p = pt(Math.cos(t) * R, Math.sin(t) * R); k ? g.lineTo(...p) : g.moveTo(...p); }
      g.stroke();
    }
    g.beginPath(); for (let k = 0; k <= 20; k++) { const t = -Math.PI / 2 + (Math.PI * k) / 20; const p = pt(Math.cos(t) * 1.25, Math.sin(t) * 1.25); k ? g.lineTo(...p) : g.moveTo(...p); } g.stroke();
  }
  // The Grove's logo (drawn from their logo): two outlined roof halves, two triangles, a split post with feet, a base bar.
  // Shapes are in logo units: u = right (0 at the center line), v = down (0 at the top).
  function groveMark(shape) {
    [-1, 1].forEach(sd => {
      const m = pts => pts.map(([u, v]) => [u * sd, v]);
      shape(m([[0.235, 0.17], [0.03, 0.02], [0.03, 0.27], [0.235, 0.27]]), true);   // roof half
      shape(m([[0.235, 0.315], [0.06, 0.315], [0.235, 0.53]]), true);              // triangle
      shape(m([[0.035, 0.31], [0.035, 0.685], [0.17, 0.685]]), false);             // post with its foot
    });
    shape([[-0.24, 0.73], [0.24, 0.73], [0.24, 0.795], [-0.24, 0.795]], true);     // base bar
  }
  const GROVE_FONT = 'Impact, "Arial Black", "Arial Narrow", sans-serif';
  // painted in the center circle, upright for someone on the +z sideline looking across at the logo wall
  function groveLogo(g) {
    const ink = "#141414", K = 2.6, top = -1.4;              // logo units -> meters; the logo's top edge sits toward the logo wall (-z)
    const at = (u, v) => P(u * K, top + v * K);
    g.save(); g.strokeStyle = ink; g.fillStyle = ink; g.lineJoin = "miter"; g.lineWidth = 0.026 * K * S;
    groveMark((pts, closed) => { g.beginPath(); pts.forEach((q, i) => { const p = at(q[0], q[1]); i ? g.lineTo(...p) : g.moveTo(...p); }); if (closed) g.closePath(); g.stroke(); });
    // "THE GROVE" around the +z side of the circle, reading left to right
    g.font = `400 ${0.34 * S}px ${GROVE_FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
    const txt = "THE GROVE", R = 1.45 * S, [cx, cy] = P(0, 0), span = 1.15;
    [...txt].forEach((ch, i) => {
      if (ch === " ") return;
      const a = Math.PI / 2 + span / 2 - (span * i) / (txt.length - 1);
      g.save(); g.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.rotate(a - Math.PI / 2); g.fillText(ch, 0, 0); g.restore();
    });
    g.restore();
  }
  const floorTex = canvasTex(RX * 2 * S, RZ * 2 * S, (g, W, H) => {
    const r = rand(7);
    g.fillStyle = "#d49a5a"; g.fillRect(0, 0, W, H);
    const pw = 0.07 * S;                                       // narrow maple strips
    for (let y = 0; y < H; y += pw) {
      let x = -r() * 3 * S;
      while (x < W) {
        const len = (0.6 + r() * 1.8) * S, l = 0.9 + r() * 0.16, warm = r() * 14;
        g.fillStyle = `rgb(${Math.round(234 * l)},${Math.round((172 - warm) * l)},${Math.round((100 - warm) * l)})`;
        g.fillRect(x, y, len - 0.6, pw - 0.6);
        g.fillStyle = "rgba(150,100,50,.08)";
        for (let k = 0; k < 3; k++) g.fillRect(x, y + r() * pw, len, 0.5);
        if (r() < 0.05) { g.fillStyle = "rgba(120,80,40,.16)"; g.fillRect(x + r() * len, y, 2 + r() * 4, pw - 1); }
        x += len;
      }
    }
    // wide black border band around the main court + black strip along the walls
    g.fillStyle = "#111";
    const band = 0.9;
    [[-14 - band, -7.5 - band, 28 + 2 * band, band], [-14 - band, 7.5, 28 + 2 * band, band], [-14 - band, -7.5, band, 15], [14, -7.5, band, 15]]
      .forEach(([x, z, w, h]) => { const [px, pz] = P(x, z); g.fillRect(px, pz, w * S, h * S); });
    // cross courts (blue-grey), running across the room toward the hoop wall at z=-RZ
    [-7, 7].forEach(cx => arcKey(g, cx, -RZ + 1.31, { x: 0, z: 1 }, "#7d8ea3", 0.045 * S, true)); // rim positions of the wall hoops
    [-7, 7].forEach(cx => arcKey(g, cx, RZ - 1.31, { x: 0, z: -1 }, "#7d8ea3", 0.045 * S, true));  // and the ones on the other long wall
    // main court (black)
    g.strokeStyle = "#141414"; g.lineWidth = 0.05 * S;
    const [bx, by] = P(-14, -7.5); g.strokeRect(bx, by, 28 * S, 15 * S);
    g.beginPath(); g.moveTo(...P(0, -7.5)); g.lineTo(...P(0, 7.5)); g.stroke();
    g.beginPath(); g.arc(...P(0, 0), 1.8 * S, 0, Math.PI * 2); g.stroke();
    groveLogo(g);
    arcKey(g, 14 - 1.575, 0, { x: -1, z: 0 }, "#141414", 0.05 * S, true);
    arcKey(g, -14 + 1.575, 0, { x: 1, z: 0 }, "#141414", 0.05 * S, true);
    noise(g, W, H, 7000, 0.035);
  });
  const floorMat = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0, envMapIntensity: 0.2 }); // matte, no glare
  { const MAT0 = 14.9;                                                                       // outer edge of the court's black border band
    const matTex = canvasTex(256, 256, (g, W, H) => { g.fillStyle = "#2c2c2f"; g.fillRect(0, 0, W, H); g.strokeStyle = "#1a1a1c"; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * W / 4, 0); g.lineTo(i * W / 4, H); g.moveTo(0, i * H / 4); g.lineTo(W, i * H / 4); g.stroke(); } noise(g, W, H, 2500, 0.06); }, { repeat: [(RX - MAT0) / 2, RZ] });
    const mat = new T.Mesh(new T.PlaneGeometry(RX - MAT0, RZ * 2), new T.MeshStandardMaterial({ map: matTex, roughness: 0.95, metalness: 0, envMapIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mat.rotation.x = -Math.PI / 2; mat.position.set((MAT0 + RX) / 2, 0.03, 0); mat.renderOrder = 1; mat.receiveShadow = true; scene.add(mat); }
  const reflector = null;                                         // no mirror floor: matte wood, no glare
  const floor = new T.Mesh(new T.PlaneGeometry(RX * 2, RZ * 2), floorMat);
  floor.rotation.x = -Math.PI / 2; add(floor, false, true);

  /* ---------- walls (smooth white paint) ---------- */
  const wallTex = canvasTex(512, 512, (g, W, H) => { g.fillStyle = "#eeece8"; g.fillRect(0, 0, W, H); noise(g, W, H, 3000, 0.03); const grd = g.createLinearGradient(0, H, 0, H * 0.7); grd.addColorStop(0, "rgba(0,0,0,.05)"); grd.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = grd; g.fillRect(0, 0, W, H); }, { repeat: [6, 1] });
  const wallMat = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.93, envMapIntensity: 0.3 });
  const white = new T.MeshStandardMaterial({ color: 0xf0efec, roughness: 0.9, envMapIntensity: 0.3 });
  const black = new T.MeshStandardMaterial({ color: 0x151517, roughness: 0.6, envMapIntensity: 0.5 });
  const pad = new T.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.78, envMapIntensity: 0.4 });
  const pine = new T.MeshStandardMaterial({ color: 0xd9b27a, roughness: 0.7, envMapIntensity: 0.3 });
  const steelDark = new T.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.45, metalness: 0.6 });
  const glassDark = new T.MeshStandardMaterial({ color: 0x24313a, roughness: 0.12, metalness: 0.1, envMapIntensity: 0.6 });
  const glassLit = new T.MeshStandardMaterial({ color: 0xc3ccd0, roughness: 0.15, metalness: 0.1, emissive: 0x4a5257, emissiveIntensity: 0.7 });
  const wall = (w, h, x, y, z, ry) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), wallMat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); return m; };
  wall(RX * 2, RH, 0, RH / 2, -RZ, 0);
  wall(RX * 2, RH, 0, RH / 2, RZ, Math.PI);
  wall(RZ * 2, RH, -RX, RH / 2, 0, Math.PI / 2);
  wall(RZ * 2, RH, RX, RH / 2, 0, -Math.PI / 2);
  // conduit pipes and a couple of exposed columns
  [[-RX + 0.15, -RZ + 3], [-RX + 0.15, RZ - 3], [RX - 0.15, -RZ + 3], [RX - 0.15, RZ - 3]].forEach(([x, z]) => box(0.12, RH, 0.12, white, x, RH / 2, z, null, false));
  box(RX * 2, 0.06, 0.06, steelDark, 0, 6.6, -RZ + 0.08, null, false); box(RX * 2, 0.06, 0.06, steelDark, 0, 6.4, RZ - 0.08, null, false);

  /* ---------- far end (x=+RX): two-story office block behind the portable hoop, laid out from the photos ----------
   * left to right as seen from the court: metal shelf with balls, door, water fountain, door, whiteboard on a table,
   * a paper sign up high, a window behind the hoop, the long three-pane office window with a big TV above it;
   * then the white part that steps forward: French doors (one open), a stool, a desk with a monitor, a yellow fan,
   * a black cabinet. The balcony on top is kept empty. */
  // Layout from the floor sketch: the office block runs across the far end but stops short of the pads wall;
  // a diagonal wall with the French doors joins its front corner back to the end wall, leaving an open corner where
  // there's a second door in the side wall and the L-shaped check-in desk.
  const FX = RX - 4.5, MH = 4.4;                 // front face of the office block (x) and its height
  const WZ0 = 6.6, DZ0 = 7.6, DZ1 = 11.0;        // gray face up to WZ0, white face to DZ0, then the diagonal from (FX, DZ0) to (RX, DZ1)
  const gray = new T.MeshStandardMaterial({ color: 0x9fa1a3, roughness: 0.85 });
  const door = new T.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.6 });
  const frameW = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const steelGray = new T.MeshStandardMaterial({ color: 0x8c8f93, roughness: 0.45, metalness: 0.5 });
  const glossBlack = new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.15, metalness: 0.2 });
  // flat things on a face: w along z, h tall, centered at (z, y); sits just in front of face x = fx
  const onFace = (w, h, mat, z, y, fx, d) => { d = d || 0.06; return box(d, h, w, mat, (fx || FX) - d / 2 - 0.01, y, z, null, false); };
  box(RX - FX, MH, WZ0 + RZ, gray, (FX + RX) / 2, MH / 2, (WZ0 - RZ) / 2);                 // gray block
  box(RX - FX, MH, DZ0 - WZ0, white, (FX + RX) / 2, MH / 2, (WZ0 + DZ0) / 2);              // white end of the block
  { const sh = new T.Shape(); sh.moveTo(FX, -DZ0); sh.lineTo(RX, -DZ0); sh.lineTo(RX, -DZ1); sh.closePath();       // the wedge behind the diagonal
    const wedge = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: MH, bevelEnabled: false }), white); wedge.rotation.x = -Math.PI / 2; wedge.castShadow = wedge.receiveShadow = true; scene.add(wedge); }
  box(0.3, 0.1, DZ0 + RZ, white, FX + 0.1, MH + 0.05, (DZ0 - RZ) / 2, null, false);       // balcony edge
  box(RX - FX, 0.25, DZ0 + RZ, gray, (FX + RX) / 2, MH - 0.12, (DZ0 - RZ) / 2, null, false); // balcony floor
  box(0.1, RH - MH, DZ1 + RZ, new T.MeshStandardMaterial({ color: 0xa9aaab, roughness: 0.9 }), RX - 0.06, MH + (RH - MH) / 2, (DZ1 - RZ) / 2, null, false); // upper back wall
  // metal shelf (left corner)
  { const z0 = -12.4, w = 2.4, x = FX - 0.3;
    [-1, 1].forEach(a => [-1, 1].forEach(b => box(0.04, 1.9, 0.04, steelGray, x + a * 0.22, 0.95, z0 + b * (w / 2 - 0.03), null, false)));
    [0.15, 0.75, 1.3, 1.85].forEach(y => box(0.5, 0.03, w, steelGray, x, y, z0, null, false));
  }
  // two white doors, water fountain between them
  [-10.6, -7.7].forEach(z => { onFace(1.15, 2.3, frameW, z, 1.15, FX, 0.05); onFace(1.0, 2.2, door, z, 1.1, FX, 0.08); box(0.06, 0.05, 0.12, steelDark, FX - 0.12, 1.05, z + 0.38, null, false); });
  box(0.35, 0.45, 0.45, steelGray, FX - 0.2, 0.95, -9.15, null, false); box(0.2, 0.5, 0.2, steelGray, FX - 0.1, 0.45, -9.15, null, false);
  // whiteboard on a folding table, paper sign up high
  onFace(2.4, 1.3, frameW, -5.4, 1.65, FX - 0.5, 0.05); box(0.7, 0.04, 2.3, steelDark, FX - 0.5, 0.78, -5.4, null, false);
  [-1, 1].forEach(a => box(0.03, 0.78, 0.03, steelDark, FX - 0.5, 0.39, -5.4 + a * 1.05, null, false));
  const signTex = canvasTex(128, 160, (g, W, H) => { g.fillStyle = "#fbfbf8"; g.fillRect(0, 0, W, H); g.fillStyle = "#555"; for (let y = 14; y < H - 8; y += 9) g.fillRect(12, y, W - 24 - ((y * 7) % 30), 3); });
  onFace(1.1, 1.35, new T.MeshStandardMaterial({ map: signTex, roughness: 0.9 }), -5.15, 3.6, FX, 0.02);
  // window behind the hoop, switch plate, long three-pane office window, big TV above it
  onFace(3.0, 1.1, frameW, -1.2, 2.0, FX, 0.05); onFace(2.8, 0.95, glassDark, -1.2, 2.0, FX, 0.07);
  onFace(0.12, 0.2, frameW, 0.9, 1.4, FX, 0.03);
  onFace(4.4, 1.0, frameW, 4.15, 1.75, FX, 0.06);
  [-1, 0, 1].forEach(k => onFace(1.32, 0.82, glassLit, 4.15 + k * 1.4, 1.75, FX, 0.08));
  onFace(2.6, 1.35, black, 4.15, 3.55, FX, 0.08); onFace(2.5, 1.25, glossBlack, 4.15, 3.55, FX, 0.1);
  // THE ENTRANCE is a plain white door in the outer end wall of the open corner. The office block's diagonal wall has the
  // white French doors (left leaf shut, right leaf swung out) onto a dim lobby with stairs and a wooden podium.
  // frenchDoors(g): local z runs along the wall, local -x faces the gym, the wall face is at local x = -0.1
  function frenchDoors(g) {
    const lobbyTex = canvasTex(256, 320, (c, W, H) => {
      c.fillStyle = "#1b1c1e"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#2a2b2e"; for (let i = 0; i < 9; i++) c.fillRect(W * 0.45, H - 18 - i * 22, W * 0.55, 6);   // stairs
      c.fillStyle = "#6b4426"; c.fillRect(W * 0.08, H * 0.48, W * 0.26, H * 0.5);                                  // wooden podium
      c.fillStyle = "#7d5230"; c.fillRect(W * 0.05, H * 0.44, W * 0.32, H * 0.06);
      c.fillStyle = "#3d5a86"; c.fillRect(W * 0.02, H * 0.12, W * 0.22, H * 0.12);                                 // a lit screen
    });
    const lob = new T.Mesh(new T.PlaneGeometry(2.05, 2.6), new T.MeshBasicMaterial({ map: lobbyTex })); lob.position.set(-0.12, 1.3, 0); lob.rotation.y = -Math.PI / 2; g.add(lob);
    box(0.05, 0.1, 2.25, frameW, -0.16, 2.65, 0, g, false); [-1, 1].forEach(sd => box(0.05, 2.7, 0.1, frameW, -0.16, 1.35, sd * 1.07, g, false)); // frame
    box(0.07, 2.5, 0.95, frameW, -0.15, 1.25, -0.53, g, false);                                                     // left leaf, shut
    for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) box(0.09, 0.36, 0.34, glassLit, -0.16, 0.45 + r * 0.44, -0.71 + c * 0.38, g, false);
    const leaf = new T.Group(); leaf.position.set(-0.17, 0, 1.0); leaf.rotation.y = 1.15; g.add(leaf);               // right leaf, swung in
    box(0.06, 2.5, 0.95, frameW, 0, 1.25, -0.475, leaf, false);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) box(0.08, 0.36, 0.34, glassLit, 0, 0.45 + r * 0.44, -0.29 - c * 0.38, leaf, false);
  }
  const ENTZ = (DZ1 + RZ) / 2;                                                          // entrance, centered in the end wall of the open corner
  box(0.05, 2.35, 1.2, frameW, RX - 0.04, 1.17, ENTZ, null, false);                  // the entrance door in the outer wall
  box(0.06, 2.25, 1.05, door, RX - 0.08, 1.12, ENTZ, null, false);
  box(0.12, 0.05, 0.06, steelDark, RX - 0.16, 1.05, ENTZ - 0.38, null, false);
  { const dx = RX - FX, dz = DZ1 - DZ0, len = Math.hypot(dx, dz);
    const dg = new T.Group(); dg.position.set((FX + RX) / 2, 0, (DZ0 + DZ1) / 2); dg.rotation.y = Math.atan2(dx, dz); scene.add(dg);
    // in this group: local z runs along the wall, local -x faces the open corner
    box(0.3, MH, len, white, 0.05, MH / 2, 0, dg);                                       // the diagonal wall
    frenchDoors(dg);                                                                     // French doors into the office
  }
  // second door: in the side wall near the end wall (white double door, small windows, push bars)
  { const cx = RX - 2.2;
    box(2.3, 2.55, 0.06, frameW, cx, 1.27, RZ - 0.04, null, false);
    [-1, 1].forEach(sd => { box(1.05, 2.4, 0.06, door, cx + sd * 0.55, 1.2, RZ - 0.08, null, false); box(0.25, 0.6, 0.02, glassDark, cx + sd * 0.55, 1.7, RZ - 0.12, null, false); box(0.8, 0.05, 0.08, steelGray, cx + sd * 0.55, 1.05, RZ - 0.14, null, false); }); }
  // L-shaped check-in desk, real size: the short arm off the side wall is about as wide as the vending machine (~1 m),
  // the long arm reaches ~1.7 m toward the court; iMac on the long arm facing the person inside the L
  box(0.55, 0.95, 1.6, black, FX - 0.375, 0.475, RZ - 0.8);                          // short arm, from the side wall
  box(1.7, 0.95, 0.55, black, FX - 0.95, 0.475, RZ - 1.875);                         // long arm toward the court
  { const mac = new T.Group(); mac.position.set(FX - 1.4, 0.95, RZ - 1.95); scene.add(mac);
    const alu = new T.MeshStandardMaterial({ color: 0xcfd2d6, roughness: 0.3, metalness: 0.6 });
    box(0.6, 0.42, 0.04, alu, 0, 0.38, 0, mac, false); box(0.08, 0.18, 0.12, alu, 0, 0.09, -0.05, mac, false); }
  { const st = new T.Group(); st.position.set(FX - 1.2, 0, RZ - 0.9); scene.add(st);  // stool inside the L
    const seat = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.05, 16), black); seat.position.y = 0.76; st.add(seat);
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => box(0.03, 0.76, 0.03, black, a * 0.14, 0.38, b * 0.14, st, false)); }
  // vending machine against the side wall, on the court side of the desk, glass front lit with rows of drinks and snacks
  { const vTex = canvasTex(256, 420, (g, W, H) => {
      g.fillStyle = "#0e0f11"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#cfe3ff"; g.fillRect(12, 14, W * 0.68, H - 40);                                        // lit glass
      const cols = ["#d93a2b", "#f2b705", "#2f6fd6", "#2a9d5b", "#f07a1a", "#8a3fd0", "#e8e8e8"], r = rand(5);
      for (let row = 0; row < 6; row++) {
        g.fillStyle = "#9aa7b4"; g.fillRect(12, 14 + row * 60 + 50, W * 0.68, 4);                           // shelf
        for (let c = 0; c < 5; c++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(20 + c * 33, 14 + row * 60 + 14, 24, 36); }
      }
      g.fillStyle = "#26282c"; g.fillRect(W * 0.74, 14, W * 0.22, H * 0.5);                                 // button panel
      g.fillStyle = "#59d36b"; g.fillRect(W * 0.78, 30, W * 0.14, 16);                                       // little display
      g.fillStyle = "#8b9097"; for (let i = 0; i < 6; i++) g.fillRect(W * 0.78 + (i % 2) * 22, 70 + Math.floor(i / 2) * 22, 16, 14);
      g.fillStyle = "#050506"; g.fillRect(14, H - 22, W * 0.66, 14);                                         // pickup slot
    });
    const vx = FX - 2.4, vz = RZ - 0.45;                                              // just past the end of the desk, against the side wall
    box(1.0, 1.85, 0.85, black, vx, 0.925, vz);
    const face = new T.Mesh(new T.PlaneGeometry(0.96, 1.8), new T.MeshStandardMaterial({ map: vTex, roughness: 0.35, emissive: 0xffffff, emissiveMap: vTex, emissiveIntensity: 0.45 }));
    face.position.set(vx, 0.93, vz - 0.43); face.rotation.y = Math.PI; scene.add(face); }
  // small black floor fans along the front
  [[FX - 0.5, 1.3], [FX - 0.45, 7.2]].forEach(([x, z]) => { const f = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.16, 20), black); f.rotation.z = Math.PI / 2 - 0.3; f.position.set(x, 0.34, z); f.castShadow = true; scene.add(f); });
  // the balcony on top is left empty
  // a TV high on the side wall next to the block
  box(1.5, 0.85, 0.06, black, FX - 1.4, 3.7, -RZ + 0.05, null, false);

  /* ---------- hoop wall (z=-RZ): pine-frame wall-mounted hoops over black pads ---------- */
  const boardTex = canvasTex(512, 300, (g, W, H) => {
    g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#fafafa"; g.lineWidth = 12; g.strokeRect(6, 6, W - 12, H - 12);
    g.lineWidth = 9; g.strokeRect(W * 0.34, H * 0.42, W * 0.32, H * 0.4);
  });
  const boardMat = new T.MeshPhysicalMaterial({ map: boardTex, transparent: true, roughness: 0.02, clearcoat: 1, opacity: 0.85, envMapIntensity: 1.4 });
  const rimMat = new T.MeshStandardMaterial({ color: 0xe0561a, roughness: 0.35, metalness: 0.6 });
  const netMat = new T.LineBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.9 });
  function rimAndNet(parent, x, y, z) {
    const rim = new T.Mesh(new T.TorusGeometry(0.23, 0.011, 10, 48), rimMat); rim.rotation.x = Math.PI / 2; rim.position.set(x, y, z); rim.castShadow = true; parent.add(rim);
    const ring = (yy, r, tw) => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2 + tw; return new T.Vector3(x + Math.cos(a) * r, yy, z + Math.sin(a) * r); });
    const rings = [ring(y, 0.23, 0), ring(y - 0.17, 0.2, 0.26), ring(y - 0.33, 0.17, 0), ring(y - 0.45, 0.15, 0.26)], pts = [];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) pts.push(rings[k][i], rings[k + 1][i], rings[k][i], rings[k + 1][(i + 11) % 12]);
    parent.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), netMat));
  }
  const hoopTargets = [];
  // cross-court hoops on both long walls; [x on the -z wall, mirrored?] (a mirrored one is built at -x and turned 180 degrees)
  [[-7, false], [7, false], [7, true]].forEach(([cx, mirrored]) => {
    const g = new T.Group(); scene.add(g); if (mirrored) g.rotation.y = Math.PI;
    const wz = -RZ + 0.05;
    // pine mounting frame: two uprights + three cross boards
    [-0.55, 0.55].forEach(dx => box(0.14, 2.4, 0.09, pine, cx + dx, 3.75, wz + 0.05, g));
    [3.0, 3.7, 4.4].forEach(y => box(1.7, 0.16, 0.08, pine, cx, y, wz + 0.11, g));
    // steel brackets out to the board, chains up to the wall
    [-0.4, 0.4].forEach(dx => { box(0.06, 0.06, 0.75, steelDark, cx + dx, 3.0, wz + 0.5, g); box(0.06, 0.06, 0.75, steelDark, cx + dx, 3.85, wz + 0.5, g); });
    const bz = wz + 0.88;
    const board = new T.Mesh(new T.BoxGeometry(1.8, 1.05, 0.04), boardMat); board.position.set(cx, 3.4, bz); board.castShadow = true; g.add(board);
    box(1.86, 0.06, 0.06, steelDark, cx, 2.86, bz, g); box(1.86, 0.06, 0.06, steelDark, cx, 3.94, bz, g);
    box(0.06, 1.1, 0.06, steelDark, cx - 0.92, 3.4, bz, g); box(0.06, 1.1, 0.06, steelDark, cx + 0.92, 3.4, bz, g);
    box(1.8, 0.12, 0.12, pad, cx, 2.84, bz + 0.02, g);
    box(0.24, 0.06, 0.3, rimMat, cx, 3.03, bz + 0.17, g);
    rimAndNet(g, cx, 3.05, bz + 0.38);
    hoopTargets.push(mirrored ? new T.Vector3(-cx, 3.05, -(bz + 0.38)) : new T.Vector3(cx, 3.05, bz + 0.38));
    // wide black wall pad under it
    for (let i = 0; i < 6; i++) box(0.62, 1.9, 0.09, pad, cx - 1.6 + i * 0.64, 1.0, wz + 0.05, g);
  });
  // tall black-framed glass storefront near the corner
  const sfX = -0.5, sfW = 4.0, sfH = 5.4;
  box(sfW, sfH, 0.05, glassDark, sfX, sfH / 2, RZ - 0.05, null, false);
  for (let i = 0; i <= 4; i++) box(0.09, sfH, 0.1, black, sfX - sfW / 2 + (i * sfW) / 4, sfH / 2, RZ - 0.09, null, false);
  [0, 2.5, 3.7, sfH].forEach(y => box(sfW, 0.09, 0.1, black, sfX, y, RZ - 0.09, null, false));
  // the glass double door in the middle bays: thicker frames, push bars
  [-1, 1].forEach(sd => { box(0.95, 2.45, 0.04, black, sfX + sd * 0.5, 1.25, RZ - 0.11, null, false); box(0.8, 2.25, 0.03, glassDark, sfX + sd * 0.5, 1.25, RZ - 0.13, null, false); box(0.04, 0.5, 0.06, steelGray, sfX + sd * 0.12, 1.1, RZ - 0.16, null, false); });
  box(0.16, 0.04, 0.01, black, 3.0, 2.2, RZ - 0.04, null, false).rotation.z = 0.8; box(0.16, 0.04, 0.01, black, 3.0, 2.2, RZ - 0.04, null, false).rotation.z = -0.8; // the "X" tape mark
  // black wall pads along the +z wall
  // the same black wall pad under this wall's steel-frame hoop as under the pine-frame hoops (six panels)
  for (let i = 0; i < 6; i++) box(0.62, 1.9, 0.09, pad, 7 - 1.6 + i * 0.64, 1.0, RZ - 0.05);
  box(RX - 3.6, RH - 2.6, 0.02, new T.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.9 }), (RX + 3.6) / 2, 2.6 + (RH - 2.6) / 2, RZ - 0.03, null, false); // beige upper wall
  // wall-mounted hoop on the right wall near the far end: glass board on a steel frame
  { const hx = 7, bz = RZ - 1.0;
    const brd = new T.Mesh(new T.BoxGeometry(1.8, 1.05, 0.04), boardMat); brd.position.set(hx, 3.4, bz); brd.castShadow = true; scene.add(brd);
    box(1.86, 0.06, 0.06, steelDark, hx, 2.86, bz, null, false); box(1.86, 0.06, 0.06, steelDark, hx, 3.94, bz, null, false);
    [-0.5, 0.5].forEach(dx => { box(0.07, 0.07, 1.0, steelDark, hx + dx, 3.9, RZ - 0.5, null, false); box(0.07, 0.07, 1.0, steelDark, hx + dx, 2.9, RZ - 0.5, null, false); box(0.07, 3.0, 0.07, steelDark, hx + dx, 4.4, RZ - 0.06, null, false); });
    rimAndNet(scene, hx, 3.05, bz - 0.38); hoopTargets.push(new T.Vector3(hx, 3.05, bz - 0.38));
    box(2.2, 0.5, 0.5, black, -RX + 0.3, 0.25, -2.5); box(2.2, 0.06, 0.1, black, -RX + 0.08, 0.75, -2.5); } // black bench against the entrance wall
  // big silver drum fan near the windows
  { const g = new T.Group(); g.position.set(10.5, 0, RZ - 1.4); scene.add(g);
    const drum = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 0.42, 28, 1, true), new T.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.3, metalness: 0.8, side: T.DoubleSide }));
    drum.rotation.x = Math.PI / 2; drum.position.y = 0.78; drum.castShadow = true; g.add(drum);
    const grill = new T.Mesh(new T.CircleGeometry(0.6, 28), new T.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.75 }));
    grill.position.set(0, 0.78, -0.2); grill.rotation.y = Math.PI; g.add(grill);
    box(0.08, 0.5, 0.08, steelGray, -0.45, 0.25, 0, g); box(0.08, 0.5, 0.08, steelGray, 0.45, 0.25, 0, g); box(1.1, 0.05, 0.5, steelGray, 0, 0.05, 0, g); }
  // The Grove's logo painted big in the middle of the hoop wall, "THE GROVE" underneath
  const wallLogoTex = canvasTex(512, 840, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const K = 760, ox = W / 2, oy = 20;
    g.strokeStyle = "#141414"; g.fillStyle = "#141414"; g.lineJoin = "miter"; g.lineWidth = 0.034 * K;
    groveMark((pts, closed) => { g.beginPath(); pts.forEach(([u, v], i) => { const x = ox + u * K, y = oy + v * K; i ? g.lineTo(x, y) : g.moveTo(x, y); }); if (closed) g.closePath(); g.stroke(); });
    g.font = `400 ${0.16 * K}px ${GROVE_FONT}`; g.textAlign = "center"; g.textBaseline = "top";
    g.fillText("THE GROVE", ox, oy + 0.84 * K);
  });
  const wallLogo = new T.Mesh(new T.PlaneGeometry(2.6, 2.6 * 840 / 512), new T.MeshStandardMaterial({ map: wallLogoTex, transparent: true, alphaTest: 0.1, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  wallLogo.position.set(0, 3.1, -RZ + 0.12); wallLogo.renderOrder = 2; scene.add(wallLogo); // centered on the wall, between the two hoops
  // a gym "X" tape mark and a thermostat on the wall: tiny details
  box(0.12, 0.12, 0.02, black, -10.6, 2.2, -RZ + 0.06, null, false);

  /* ---------- portable hoop stands at both ends ---------- */
  function portable(sd) {
    const g = new T.Group(); scene.add(g);
    const baseX = sd * (14 + 1.6);
    box(1.1, 1.3, 1.6, black, baseX, 0.65, 0, g);                          // base
    const upright = new T.Mesh(new T.BoxGeometry(0.5, 2.4, 0.9), black); upright.position.set(baseX - sd * 0.1, 2.3, 0); upright.rotation.z = sd * 0.12; upright.castShadow = true; g.add(upright);
    const arm = new T.Mesh(new T.BoxGeometry(2.2, 0.28, 0.35), black); arm.position.set(baseX - sd * 1.35, 3.55, 0); arm.rotation.z = -sd * 0.18; arm.castShadow = true; g.add(arm);
    box(0.06, 0.5, 1.6, new T.MeshStandardMaterial({ color: 0x9a1f1f, roughness: 0.6 }), baseX + sd * 0.56, 0.55, 0, g, false); // red accent
    const bx = sd * (14 - 1.2);
    const board = new T.Mesh(new T.BoxGeometry(0.04, 1.05, 1.8), boardMat); board.position.set(bx, 3.4, 0); board.castShadow = true; g.add(board);
    box(0.06, 0.06, 1.86, black, bx, 2.86, 0, g); box(0.06, 0.06, 1.86, black, bx, 3.94, 0, g); box(0.06, 1.1, 0.06, black, bx, 3.4, 0.92, g); box(0.06, 1.1, 0.06, black, bx, 3.4, -0.92, g);
    box(0.12, 0.14, 1.8, pad, bx, 2.82, 0, g);
    const rimX = sd * (14 - 1.575);
    box(0.3, 0.06, 0.24, rimMat, bx - sd * 0.17, 3.03, 0, g);
    rimAndNet(g, rimX, 3.05, 0);
    return new T.Vector3(rimX, 3.05, 0);
  }
  const endHoops = [portable(-1), portable(1)];

  /* ---------- roof: silver foil insulation, brown glulam beams lengthwise, dark steel joists across ---------- */
  const foilTex = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = "#e4e6e8"; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 32) { const grd = g.createLinearGradient(x, 0, x + 32, 0); grd.addColorStop(0, "rgba(150,152,156,.45)"); grd.addColorStop(0.5, "rgba(255,255,255,.7)"); grd.addColorStop(1, "rgba(150,152,156,.45)"); g.fillStyle = grd; g.fillRect(x, 0, 32, H); }
    for (let y = 0; y < H; y += 64) { g.fillStyle = "rgba(120,120,125,.25)"; g.fillRect(0, y, W, 2); } // seams between foil rolls
    noise(g, W, H, 2500, 0.08);
  }, { repeat: [24, 4] });
  const roof = new T.Mesh(new T.PlaneGeometry(RX * 2, RZ * 2), new T.MeshStandardMaterial({ map: foilTex, roughness: 0.4, metalness: 0.35, envMapIntensity: 1.0, emissive: 0x3a3a3c, emissiveIntensity: 0.6 }));
  roof.rotation.x = Math.PI / 2; roof.position.y = RH; scene.add(roof);
  const glulam = new T.MeshStandardMaterial({ color: 0xa8582a, roughness: 0.55, envMapIntensity: 0.4 });
  const purlinWood = new T.MeshStandardMaterial({ color: 0xb8692f, roughness: 0.6, envMapIntensity: 0.3 });
  const beamY = RH - 0.75;
  for (let x = -RX + 3; x < RX; x += 6) box(0.3, 0.9, RZ * 2, glulam, x, beamY, 0);          // big glulam beams across the room
  box(RX * 2, 0.9, 0.3, glulam, 0, beamY, 0);                                                 // and one down the middle
  for (let z = -RZ + 1.2; z < RZ; z += 2.4) box(RX * 2, 0.3, 0.1, purlinWood, 0, RH - 0.32, z, null, false); // wood purlins lengthwise
  for (let x = -RX + 1.5; x < RX; x += 3) box(0.05, 0.05, RZ * 2, steelDark, x, RH - 0.5, 0, null, false);     // thin steel rods across
  [[-RZ + 2], [RZ - 2]].forEach(([z]) => { const pipe = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, RX * 2, 10), steelDark); pipe.rotation.z = Math.PI / 2; pipe.position.set(0, RH - 1.4, z); scene.add(pipe); });
  const lightMat = new T.MeshBasicMaterial({ color: new T.Color(3.4, 3.3, 3.0), toneMapped: false });
  const lampShell = new T.MeshStandardMaterial({ color: 0x8c8c8c, metalness: 0.8, roughness: 0.35 });
  for (let x = -14; x <= RX - 4; x += 7) [-4.5, 4.5].forEach(z => {
    const ly = RH - 1.6;
    const shell = new T.Mesh(new T.CylinderGeometry(0.58, 0.58, 0.14, 32), lampShell); shell.position.set(x, ly + 0.08, z); scene.add(shell);
    const disk = new T.Mesh(new T.CircleGeometry(0.54, 32), lightMat); disk.rotation.x = Math.PI / 2; disk.position.set(x, ly - 0.005, z); scene.add(disk);
    box(0.015, 1.2, 0.015, lampShell, x, ly + 0.7, z, null, false);
  });

  /* ---------- the ball (only used by the hero's backup animation) ---------- */
  const ballTex = canvasTex(1024, 512, (g, W, H) => {
    g.fillStyle = "#c95a1b"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,180,120"},${Math.random() * 0.08})`; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, 1.3, 0, 7); g.fill(); }
    g.strokeStyle = "#160a04"; g.lineWidth = 9;
    g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
    [0.25, 0.75].forEach(f => { g.beginPath(); g.moveTo(W * f, 0); g.lineTo(W * f, H); g.stroke(); });
    [0, 0.5].forEach(f => { g.beginPath(); for (let y = 0; y <= H; y += 4) { const x = W * f + W * 0.25 + Math.sin((y / H) * Math.PI) * W * 0.12; y ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
  });
  const ballMat = new T.MeshStandardMaterial({ map: ballTex, roughness: 0.62, envMapIntensity: 0.5 });
  const ballGeo = new T.SphereGeometry(0.12, 40, 24);

  /* ---------- lights ---------- */
  scene.add(new T.HemisphereLight(0xfff6ec, 0x7a6048, lite ? 0.82 : 0.7));            // a bit brighter when the small ceiling lights are skipped
  const key = new T.DirectionalLight(0xfff5e8, 0.85);
  key.position.set(-3, 16, 4); key.target.position.set(2, 0, -2); scene.add(key.target);
  key.castShadow = true; key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -21, right: 21, top: 16, bottom: -16, near: 1, far: 40 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  scene.add(key);
  if (!lite) for (let x = -14; x <= RX - 4; x += 7) [-4.5, 4.5].forEach(z => { const p = new T.PointLight(0xfff0dc, 0.3, 18, 1.7); p.position.set(x, RH - 2.2, z); scene.add(p); });
  const spot = new T.SpotLight(0xfff2e0, 0.7, 30, 0.5, 0.6, 1.2); spot.position.set(7, 8.4, -4); spot.target.position.set(7, 3, -RZ); spot.castShadow = !lite; spot.shadow.mapSize.set(1024, 1024); scene.add(spot); scene.add(spot.target);

  /* ---------- the shot: into the right-hand wall-mounted hoop ---------- */
  const ball = new T.Mesh(ballGeo, ballMat); ball.castShadow = true; ball.visible = !live; scene.add(ball); // no balls in the 3D court section
  const rimP = hoopTargets[1], from = new T.Vector3(4.6, 2.25, -5.2);
  const SHOT = 1.2, DROP = 0.32, CYCLE = 6.5;
  function ballAt(t) {
    if (t < SHOT) { const u = t / SHOT, p = from.clone().lerp(rimP, u); p.y = from.y + (rimP.y + 0.1 - from.y) * u + 3.6 * u * (1 - u); return p; }
    if (t < SHOT + DROP) { const u = (t - SHOT) / DROP; return new T.Vector3(rimP.x, rimP.y + 0.1 - 2.9 * u * u, rimP.z); }
    let s = t - SHOT - DROP, h = 0.9, z = rimP.z, vz = 0.9;
    for (let i = 0; i < 6; i++) {
      const d = Math.sqrt((2 * h) / 9.8) * 2;
      if (s < d) { const k = s / d; return new T.Vector3(rimP.x - 0.25 * (t - SHOT - DROP), 0.12 + 4 * h * k * (1 - k), z + vz * s); }
      s -= d; z += vz * d; h *= 0.3; vz *= 0.85;
    }
    return new T.Vector3(rimP.x - 0.25 * (t - SHOT - DROP), 0.12, z + vz * s * 0.6);
  }

  /* ---------- post: bloom on the lights + film look (vignette, grain, warm grade) ---------- */
  let composer = null, filmPass = null;
  if (!lite && T.EffectComposer && T.RenderPass && T.UnrealBloomPass && T.ShaderPass) {
    composer = new T.EffectComposer(renderer);
    composer.addPass(new T.RenderPass(scene, camera));
    composer.addPass(new T.UnrealBloomPass(new T.Vector2(512, 512), 0.55, 0.5, 0.92));
    filmPass = new T.ShaderPass({
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amount: { value: 0.035 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: [
        "uniform sampler2D tDiffuse; uniform float time; uniform float amount; varying vec2 vUv;",
        "float rnd(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233)) + time) * 43758.5453); }",
        "void main(){ vec4 c = texture2D(tDiffuse, vUv);",
        "  c.rgb = mix(c.rgb, c.rgb * vec3(1.04, 1.0, 0.94), 0.6);",          // warm grade
        "  float v = smoothstep(0.95, 0.35, length(vUv - 0.5) * 1.15); c.rgb *= mix(0.62, 1.0, v);", // vignette
        "  c.rgb += (rnd(vUv * 900.0) - 0.5) * amount;",                       // grain
        "  gl_FragColor = c; }",
      ].join("\n"),
    });
    composer.addPass(filmPass);
  }

  /* ---------- camera: slow cinematic drift ---------- */
  function cam(t) {
    if (window.__gymCam) return window.__gymCam(camera, t, T); // dev hook for test renders
    const a = t * 0.04;
    camera.position.set(-3.5 + Math.sin(a) * 3.2, 2.5 + Math.sin(a * 1.3) * 0.4, 6.5 + Math.cos(a * 0.8) * 1.6);
    camera.lookAt(6.5 + Math.sin(a * 0.7) * 1.5, 3.0 + Math.sin(a) * 0.25, -RZ + 1.5);
  }
  function resize() {
    const w = host.clientWidth || window.innerWidth, h = host.clientHeight || 600;
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h; camera.fov = w / h < 1 ? 64 : 50; camera.updateProjectionMatrix();
    dirty = true;
  }
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(host);
  resize();

  /* ---------- interactive mode: look around, zoom, shoot ---------- */
  // camera presets: t = the point looked at; the camera sits rad away in direction (az, pol) from it
  const VIEWS = {
    full:      { t: [2, 0, -1],       az: -1.138,       pol: 1.315, rad: 29.6 },  // up high at the entrance end, looking down the whole court
    balcony:   { t: [0, 0.5, 0],      az: 1.867,        pol: 1.342, rad: 24.7 },  // standing on the office balcony, looking over the court
    logo:      { t: [0, 3.2, -14],    az: 0,            pol: 1.619, rad: 25.0 },  // from the window side: the Grove wall, a hoop either side, logo on the floor
    entrance:  { t: [RX - 2.28, 1.62, ENTZ - 0.53], az: 1.115, pol: 1.555, rad: 1.2 }, // just inside the entrance door, looking out at the court
    desk:      { t: [FX - 0.4, 1.3, 11.4], az: -2.25,    pol: 1.36, rad: 5.8 },     // the check-in corner: desk, vending machine, French doors
    freethrow: { t: [12.43, 3.05, 0], az: -Math.PI / 2, pol: 1.82, rad: 4.8 },     // at the free-throw line, facing the hoop at the office end
  };
  const SPIN = {};                                         // views that slowly turn by themselves when nobody's touching (none: they hold still)
  const cur = { t: new T.Vector3(), az: 0, pol: 1, rad: 10 }, want = { t: new T.Vector3(), az: 0, pol: 1, rad: 10 };
  let viewName = "full", idleAt = -99, tNow = 0, shot = null;
  const restSpot = new T.Vector3(1.5, 0.12, 3), fwd = new T.Vector3(), camPos = new T.Vector3();
  function touch() { idleAt = tNow; if (opts.onInteract) opts.onInteract(); }
  // walking (W A S D): the camera becomes your eyes at standing height; dragging / arrows turn your head
  const fp = { on: false, eye: new T.Vector3() }, walk = { f: 0, r: 0, run: false };
  const lookDir = new T.Vector3(), stepV = new T.Vector3();
  function look(az, pol, out) { const sp = Math.sin(pol); return out.set(-sp * Math.sin(az), -Math.cos(pol), -sp * Math.cos(az)); }
  function keepInside(e) {
    e.x = clamp(e.x, -RX + 0.8, RX - 0.8); e.z = clamp(e.z, -RZ + 0.8, RZ - 0.8);
    if (e.z < DZ0 + 0.8) e.x = Math.min(e.x, FX - 0.8);           // not into the office block
  }
  function enterWalk() {
    fp.on = true; fp.eye.copy(camera.position); keepInside(fp.eye);
    cur.az = want.az; cur.pol = want.pol; viewName = "free";
  }
  function setView(name, instant) {
    if (fp.on) { fp.on = false; look(cur.az, cur.pol, lookDir); cur.t.copy(fp.eye).add(lookDir); cur.rad = 1; } // start from where you're standing
    const v = VIEWS[name] || VIEWS.full; viewName = name;
    want.t.set(v.t[0], v.t[1], v.t[2]);
    want.az = v.az + Math.PI * 2 * Math.round((cur.az - v.az) / (Math.PI * 2)); // shortest way round
    want.pol = v.pol; want.rad = v.rad;
    if (instant) { cur.t.copy(want.t); cur.az = want.az; cur.pol = want.pol; cur.rad = want.rad; }
  }
  function liveCam(dt) {
    const k = 1 - Math.exp(-dt * 5);
    if (walk.f || walk.r) { if (!fp.on) enterWalk(); idleAt = tNow; }
    if (fp.on) {
      cur.az += (want.az - cur.az) * Math.min(1, k * 2); cur.pol += (want.pol - cur.pol) * Math.min(1, k * 2);
      if (walk.f || walk.r) {
        look(cur.az, Math.PI / 2, lookDir);                                    // walk level, whatever the head tilt
        stepV.set(lookDir.x * walk.f - lookDir.z * walk.r, 0, lookDir.z * walk.f + lookDir.x * walk.r);
        if (stepV.lengthSq() > 0) stepV.normalize().multiplyScalar((walk.run ? 7 : 3.4) * dt);
        fp.eye.add(stepV); fp.eye.y += (1.7 - fp.eye.y) * k;                   // settle to eye height
        if (want.pol < 1.3 || want.pol > 1.85) want.pol += (1.57 - want.pol) * k; // level the head out if you were looking straight down
        keepInside(fp.eye);
      }
      camera.position.copy(fp.eye);
      camera.lookAt(look(cur.az, cur.pol, lookDir).add(fp.eye));
      return;
    }
    if (SPIN[viewName] && tNow - idleAt > 8 && !reduce) want.az += dt * 0.05;
    cur.t.lerp(want.t, k); cur.az += (want.az - cur.az) * k; cur.pol += (want.pol - cur.pol) * k; cur.rad += (want.rad - cur.rad) * k;
    const sp = Math.sin(cur.pol);
    camPos.set(cur.t.x + cur.rad * sp * Math.sin(cur.az), cur.t.y + cur.rad * Math.cos(cur.pol), cur.t.z + cur.rad * sp * Math.cos(cur.az));
    camPos.x = clamp(camPos.x, -RX + 0.6, RX - 0.6); camPos.z = clamp(camPos.z, -RZ + 0.6, RZ - 0.6); camPos.y = clamp(camPos.y, 0.5, RH - 0.7);
    camera.position.copy(camPos); camera.lookAt(cur.t);
  }
  // a shot at whichever hoop the camera faces most, from about the free-throw line
  function shoot() {
    const hoops = [...endHoops, ...hoopTargets];
    camera.getWorldDirection(fwd);
    let best = hoops[0], bs = -9;
    hoops.forEach(h => { const d = h.clone().sub(camera.position).normalize().dot(fwd); if (d > bs) { bs = d; best = h; } });
    const away = new T.Vector3(camera.position.x - best.x, 0, camera.position.z - best.z);
    if (away.lengthSq() < 0.01) away.set(-Math.sign(best.x) || 1, 0, 0);
    away.normalize();
    if (Math.abs(best.x) > 12) away.x = -Math.sign(best.x) * Math.max(0.5, Math.abs(away.x)); // end hoops: shoot from the court side
    if (best.z < -12) away.z = Math.max(0.5, away.z);                                         // wall hoops: shoot from the court side
    away.normalize();
    const hd = Math.hypot(camera.position.x - best.x, camera.position.z - best.z);
    const from = best.clone().addScaledVector(away, clamp(hd - 1.8, 2.6, 4.6)); from.y = 2.25; // a little in front of the camera, so you see the ball leave
    from.x = clamp(from.x, -RX + 1, RX - 1); from.z = clamp(from.z, -RZ + 1, RZ - 1);
    shot = { from, rim: best.clone(), away, t0: tNow };
    touch();
  }
  function shotAt(u, sh) {
    const from = sh.from, rim = sh.rim, away = sh.away;
    const pt = (d, y) => new T.Vector3(rim.x + away.x * d, y, rim.z + away.z * d);
    if (u < SHOT) { const k = u / SHOT, p = from.clone().lerp(rim, k); p.y = from.y + (rim.y + 0.1 - from.y) * k + 3.6 * k * (1 - k); return p; }
    if (u < SHOT + DROP) { const k = (u - SHOT) / DROP; return new T.Vector3(rim.x, rim.y + 0.1 - 2.9 * k * k, rim.z); }
    let r = u - SHOT - DROP, h = 0.9, dist = 0, v = 0.9;
    for (let i = 0; i < 6; i++) {
      const d = Math.sqrt((2 * h) / 9.8) * 2;
      if (r < d) { const k = r / d; return pt(dist + v * r, 0.12 + 4 * h * k * (1 - k)); }
      r -= d; dist += v * d; h *= 0.3; v *= 0.85;
    }
    return pt(dist + v * Math.min(r, 3) * 0.6, 0.12);
  }
  if (live) {
    setView(opts.view || "full", true);
    const el = renderer.domElement, pts = new Map();
    el.style.touchAction = "pan-y";               // up/down swipes still scroll the page; sideways drags turn the camera
    let downAt = 0, moved = 0, pinch0 = 0, rad0 = 0;
    const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
    el.addEventListener("pointerdown", e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { downAt = performance.now(); moved = 0; try { el.setPointerCapture(e.pointerId); } catch (x) {} }
      if (pts.size === 2) { pinch0 = spread(); rad0 = want.rad; }
      host.classList.add("dragging"); touch();
    });
    el.addEventListener("pointermove", e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) {
        moved += Math.abs(dx) + Math.abs(dy);
        want.az -= dx * 0.006;
        if (e.pointerType !== "touch") want.pol = clamp(want.pol - dy * 0.005, 0.25, 1.85);
        if (moved > 8) viewName = "free";
      } else if (pts.size === 2) { want.rad = clamp((rad0 * pinch0) / spread(), 3, 30); moved += 99; }
      touch();
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
      if (pts.size === 0) host.classList.remove("dragging");
    };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", e => { if (!e.ctrlKey) return; e.preventDefault(); want.rad = clamp(want.rad * (1 + e.deltaY * 0.01), 3, 30); touch(); }, { passive: false }); // trackpad pinch
  }

  // if the device struggles, drop the costliest extras instead of stuttering
  let slow = 0, lastT = 0, degraded = false;
  function degrade() {
    if (degraded) return; degraded = true;
    if (reflector) { scene.remove(reflector); floorMat.opacity = 1; floorMat.transparent = false; floorMat.roughness = 0.4; floorMat.needsUpdate = true; }
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(1); resize();
  }

  let visible = true, t0 = performance.now(), prevNow = 0, drawn = 0, manual = false;
  const lastPos = new T.Vector3(), lastQ = new T.Quaternion();
  if (live) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; } // nothing moves in the court section: draw shadows once
  const loops = live || !reduce;
  function frame(now) {
    if (manual) { if (loops && visible && !document.hidden) requestAnimationFrame(frame); return; } // an outside script is driving the camera
    const t = reduce && !live ? 32 : (now - t0) / 1000;
    const dt = prevNow ? Math.min(0.05, (now - prevNow) / 1000) : 0.016; prevNow = now; tNow = t;
    if (!reduce && lastT && document.visibilityState === "visible") { const dt = now - lastT; if (dt > 45 && dt < 250) slow++; else if (dt <= 45) slow = Math.max(0, slow - 1); if (slow > 90) degrade(); } // big gaps = throttled tab, not a slow device
    lastT = now;
    if (live) {
      liveCam(dt);
      if (shot) { const u = t - shot.t0; ball.position.copy(shotAt(u, shot)); if (u < 5) { ball.rotation.z -= 0.08; ball.rotation.x += 0.03; } }
      else ball.position.copy(restSpot);
    } else {
      cam(t);
      const p = ballAt(t % CYCLE); ball.position.copy(p); ball.rotation.z -= 0.08; ball.rotation.x += 0.03;
    }
    // the court section only redraws when the camera moved or the size changed (saves battery on phones)
    const still = live && !dirty && camera.position.distanceToSquared(lastPos) < 1e-8 && Math.abs(camera.quaternion.dot(lastQ)) > 0.9999999;
    if (!still) {
      if (filmPass) filmPass.uniforms.time.value = t % 10;
      composer ? composer.render() : renderer.render(scene, camera);
      drawn++; lastPos.copy(camera.position); lastQ.copy(camera.quaternion); dirty = false;
    }
    if (loops && visible && !document.hidden) requestAnimationFrame(frame);
  }
  new IntersectionObserver(es => { const v = es[0].isIntersecting; if (v && !visible && loops) { visible = true; lastT = 0; prevNow = 0; requestAnimationFrame(frame); } visible = v; }).observe(host);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && visible && loops) { lastT = 0; prevNow = 0; requestAnimationFrame(frame); } });
  if (reduce && !live) requestAnimationFrame(frame);
  host.classList.add("ready");
  requestAnimationFrame(frame);
  return {
    setView: name => { setView(name); touch(); },
    shoot,
    frames: () => drawn,
    // for rendering videos frame by frame: take over the camera, then draw one exact shot per call
    manual: on => { manual = !!on; },
    grain: v => { if (filmPass) filmPass.uniforms.amount.value = v; },              // film grain strength (renders turn it off)
    shotAt: (pos, look, fov, time) => {
      camera.position.set(pos[0], pos[1], pos[2]); camera.lookAt(look[0], look[1], look[2]);
      if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      if (filmPass) filmPass.uniforms.time.value = (time || 0) % 10;
      composer ? composer.render() : renderer.render(scene, camera);
    },
    snap: name => { setView(name, true); liveCam(0.016); composer ? composer.render() : renderer.render(scene, camera); }, // jump to a view and draw once (for checking views)
    zoom: dir => {
      if (fp.on) { look(cur.az, Math.PI / 2, lookDir); fp.eye.addScaledVector(lookDir, dir > 0 ? -1.5 : 1.5); keepInside(fp.eye); }  // walking: step forward / back
      else want.rad = clamp(want.rad * (dir > 0 ? 1.25 : 0.8), 3, 30);
      touch();
    },
    walk: (f, r, run) => { walk.f = f; walk.r = r; walk.run = !!run; if (f || r) touch(); },
    walking: () => fp.on,
    turn: (dAz, dPol) => { want.az += dAz; want.pol = clamp(want.pol + dPol, 0.25, 1.85); viewName = "free"; touch(); },
  };
  }
  window.HMGym = { mount };
  // the hero background asks for the gym by setting HM_GYM_HERO before loading this file
  if (window.HM_GYM_HERO) { const h = document.getElementById("gym3d"); if (h) mount(h, {}); }
})();
