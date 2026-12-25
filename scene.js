/* 3D background: a network of points floating behind the page. It rearranges itself into a different
   structure for each section (see SECTIONS), with small "data packets" travelling along its links, dust drifting
   at many depths and a faint grid floor running to the horizon.
   - Subtle by design: turn STRENGTH up or down to taste.
   - No WebGL, or this file fails to load: the page simply keeps its original drifting dots.
   - Reduce-motion: one still picture. Hidden tab or open photo viewer: drawing pauses. */
import { WebGLRenderer, Scene, PerspectiveCamera, Group, Points, LineSegments, Mesh, PlaneGeometry, BufferGeometry,
  BufferAttribute, ShaderMaterial, Color, Vector2, Vector3 } from "./three.custom.min.js?v=6";

const STRENGTH = 1;          // overall visibility of the 3D layer
const N = 900;               // points in the network
const MORPH = 1.5;           // seconds to rearrange between sections

/* where each section's structure sits. x, y = position (0, 0 is the middle of the screen, x is a share of the half
   width), z = depth, s = size, a = visibility, tilt = lean towards the viewer, spin = turning speed */
const SECTIONS = {
  home:         { shape: "globe",   x: 0,    y: .25,  z: -1.5, s: 2.75, a: .8,  tilt: .25, spin: .07 },
  about:        { shape: "neural",  x: .5,   y: .1,   z: -3.5, s: 2.7,  a: .5,  tilt: .15, spin: .05 },
  education:    { shape: "lattice", x: .62,  y: -.5,  z: -2,   s: 1.7,  a: .75, tilt: .45, spin: .08 },
  certificates: { shape: "torus",   x: 0,    y: .1,   z: -2,   s: 2.9,  a: .7,  tilt: 1.1, spin: .06 },
  projects:     { shape: "layers",  x: .75,  y: 0,    z: -2.5, s: 2.3,  a: .8,  tilt: .42, spin: .07 },
  experience:   { shape: "surface", x: -.5,  y: -2.1, z: -3,   s: 3,    a: .6,  tilt: .3,  spin: .05 },
  leadership:   { shape: "tree",    x: .92,  y: .1,   z: -2.5, s: 2.3,  a: .65, tilt: .2,  spin: .07 },
  photos:       { shape: "cloud",   x: 0,    y: 0,    z: -3,   s: 4,    a: .5,  tilt: .2,  spin: .03 },
  contact:      { shape: "globe",   x: 0,    y: 0,    z: -2,   s: 3.1,  a: .7,  tilt: .3,  spin: .08 }
};

/* repeatable random numbers, so the structures look the same on every visit */
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const ball = r => { const t = rnd() * 6.283, c = rnd() * 2 - 1, q = Math.sqrt(1 - c * c), m = r * Math.cbrt(rnd()); return [q * Math.cos(t) * m, c * m, q * Math.sin(t) * m]; };

/* each builder returns N points (p) and the links between them (e: pairs of point numbers) */
const gridLinks = (cols, rows, wrap, off = 0) => { const e = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = off + r * cols + c;
    if (c + 1 < cols) e.push(i, i + 1); else if (wrap) e.push(i, off + r * cols);
    if (r + 1 < rows) e.push(i, i + cols); else if (wrap) e.push(i, off + c); }
  return e; };
const BUILD = {
  globe() {                                             // evenly spread points, each linked to its nearest neighbours
    const p = [], e = [], g = Math.PI * (3 - Math.sqrt(5)), M = 420;
    for (let i = 0; i < N; i++) {
      if (i < M) { const y = 1 - 2 * (i + .5) / M, r = Math.sqrt(1 - y * y); p.push([Math.cos(g * i) * r, y, Math.sin(g * i) * r]); }
      else { const t = rnd() * 6.283, r = 1.32 + rnd() * .1; p.push([Math.cos(t) * r, Math.sin(t) * r * .34 + (rnd() - .5) * .03, Math.sin(t) * r]); }   // the orbiting ring
    }
    for (let i = 0; i < M; i++) {
      const near = [];
      for (let j = 0; j < M; j++) if (j !== i) near.push([(p[i][0] - p[j][0]) ** 2 + (p[i][1] - p[j][1]) ** 2 + (p[i][2] - p[j][2]) ** 2, j]);
      near.sort((a, b) => a[0] - b[0]).slice(0, 4).forEach(([, j]) => { if (i < j) e.push(i, j); });
    }
    return { p, e };
  },
  neural() {                                            // six layers of nodes, linked layer to layer
    const p = [], e = [], L = 6, per = 25;
    for (let l = 0; l < L; l++) for (let k = 0; k < per; k++) p.push([(l / (L - 1) - .5) * 2.4, (Math.floor(k / 5) / 4 - .5) * 1.7, (k % 5 / 4 - .5) * 1.7]);
    for (let l = 0; l < L - 1; l++) for (let k = 0; k < per; k++) for (let n = 0; n < 2; n++) e.push(l * per + k, (l + 1) * per + Math.floor(rnd() * per));
    while (p.length < N) { const b = p[Math.floor(rnd() * L * per)], o = ball(.12); p.push([b[0] + o[0], b[1] + o[1], b[2] + o[2]]); }
    return { p, e };
  },
  lattice() {                                           // a cube of cells
    const p = [], e = [], A = 9, B = 10, C = 10;
    for (let x = 0; x < A; x++) for (let y = 0; y < B; y++) for (let z = 0; z < C; z++) {
      const i = p.length; p.push([(x / (A - 1) - .5) * 1.9, (y / (B - 1) - .5) * 1.9, (z / (C - 1) - .5) * 1.9]);
      const fx = x % (A - 1) === 0, fy = y % (B - 1) === 0, fz = z % (C - 1) === 0;      // links on the outside faces only
      if (x + 1 < A && (fy || fz)) e.push(i, i + B * C);
      if (y + 1 < B && (fx || fz)) e.push(i, i + C);
      if (z + 1 < C && (fx || fy)) e.push(i, i + 1);
    }
    return { p, e };
  },
  torus() {
    const p = [], U = 60, V = 15;
    for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) { const a = u / U * 6.283, b = v / V * 6.283, r = 1 + .26 * Math.cos(b); p.push([Math.cos(a) * r, .26 * Math.sin(b), Math.sin(a) * r]); }
    return { p, e: gridLinks(U, V, true) };
  },
  layers() {                                            // four stacked plates (app, API, logic, database) with links between
    const p = [], e = [], K = 15;
    for (let l = 0; l < 4; l++) { for (let r = 0; r < K; r++) for (let c = 0; c < K; c++) p.push([(c / (K - 1) - .5) * 1.9, (l / 3 - .5) * 1.7, (r / (K - 1) - .5) * 1.9]); e.push(...gridLinks(K, K, false, l * K * K)); }
    for (let n = 0; n < 34; n++) { const i = Math.floor(rnd() * K * K), l = Math.floor(rnd() * 3); e.push(l * K * K + i, (l + 1) * K * K + i); }
    return { p, e };
  },
  surface() {                                           // a data surface with peaks and valleys
    const p = [], K = 30;
    for (let r = 0; r < K; r++) for (let c = 0; c < K; c++) { const x = c / (K - 1) - .5, z = r / (K - 1) - .5;
      p.push([x * 2.8, .34 * Math.sin(x * 9 + 1) * Math.cos(z * 7) + .5 * Math.exp(-((x - .15) ** 2 + (z + .1) ** 2) * 26), z * 2.8]); }
    return { p, e: gridLinks(K, K, false) };
  },
  tree() {                                              // an org chart in 3D: one lead, five teams, their people
    const p = [[0, 1, 0]], e = [];
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; p.push([Math.cos(a) * .55, .3, Math.sin(a) * .55]); e.push(0, i + 1); }
    for (let i = 0; i < 25; i++) { const a = (i + .5) / 25 * 6.283 - .5; p.push([Math.cos(a) * 1.1, -.35, Math.sin(a) * 1.1]); e.push(1 + Math.floor(i / 5), p.length - 1); }
    while (p.length < N) { const i = p.length, b = 6 + i % 25, o = ball(.2); p.push([p[b][0] * 1.08 + o[0], -.85 + o[1], p[b][2] * 1.08 + o[2]]); if (i < 206) e.push(b, i); }
    return { p, e };
  },
  cloud() {
    const p = [], e = [];
    for (let i = 0; i < N; i++) p.push(ball(1.3));
    for (let i = 0; i < 260; i++) for (let j = i + 1; j < 260; j++) if ((p[i][0] - p[j][0]) ** 2 + (p[i][1] - p[j][1]) ** 2 + (p[i][2] - p[j][2]) ** 2 < .035) e.push(i, j);
    return { p, e };
  }
};

const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

function start() {
  const cv = document.createElement("canvas"); cv.id = "scene"; cv.setAttribute("aria-hidden", "true");
  // no real graphics chip: keep the lightweight dots rather than make the page stutter
  const gl = cv.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
  if (!gl) return;
  const R = new WebGLRenderer({ canvas: cv, context: gl });
  R.setClearColor(0, 0);
  const scene = new Scene(), cam = new PerspectiveCamera(50, 1, .1, 60), net = new Group();
  scene.add(net);

  const shared = { uColor: { value: new Color() }, uInk: { value: 1 }, uPx: { value: 1 }, uTime: { value: 0 }, uMouse: { value: new Vector2(9, 9) }, uAspect: { value: 1 }, uCut: { value: 0 }, uMid: { value: 1 }, uDeep: { value: 1 } };
  // near things are brighter, far things sink into the page; points close to the cursor step aside
  const DEPTH = `uniform vec2 uMouse; uniform float uAspect, uCut, uMid, uDeep; varying float vA;
    // uCut = 1: only what is nearer than the middle of the structure (see "the name", below)
    float depthFade(float d) { return mix((1. - smoothstep(4., 17., d)) * smoothstep(.4, 2.2, d) * mix(1.75, .4, smoothstep(uMid - uDeep, uMid + uDeep, d)), 1. - smoothstep(uMid - .3, uMid, d), uCut); }
    vec4 dodge(vec4 c) { vec2 q = c.xy / c.w - uMouse; q.x *= uAspect; float l = length(q); vec2 o = q / max(l, .001) * .045 * (1. - smoothstep(0., .32, l)); o.x /= uAspect; c.xy += o * c.w; return c; }`;
  const mat = (vertex, fragment, own = {}) => new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false,
    uniforms: { ...shared, uAlpha: { value: 0 }, ...own }, vertexShader: DEPTH + vertex, fragmentShader: `uniform vec3 uColor; uniform float uAlpha, uInk; varying float vA;` + fragment });
  const DOT = `void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uColor, (1. - smoothstep(.15, .5, d)) * vA * uAlpha * uInk);
    #include <colorspace_fragment>
  }`;
  const LINE = `void main() { gl_FragColor = vec4(uColor, vA * uAlpha * uInk);
    #include <colorspace_fragment>
  }`;
  const pointMat = size => mat(`uniform float uPx; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); vA = depthFade(-m.z); gl_Position = dodge(projectionMatrix * m); gl_PointSize = max(1.5, ${size.toFixed(1)} * uPx / -m.z); }`, DOT);
  const lineMat = () => mat(`void main() { vec4 m = modelViewMatrix * vec4(position, 1.); vA = depthFade(-m.z); gl_Position = dodge(projectionMatrix * m); }`, LINE);

  /* the network: one set of points shared by every structure's links */
  const shapes = {}, pos = new BufferAttribute(new Float32Array(N * 3), 3), from = new Float32Array(N * 3);
  const add = (Kind, geo, m, parent = net) => { const o = new Kind(geo, m); o.frustumCulled = false; parent.add(o); return o; };
  const nodes = add(Points, new BufferGeometry().setAttribute("position", pos), pointMat(17));
  const shape = name => {
    if (shapes[name]) return shapes[name];
    const { p, e } = BUILD[name](), g = new BufferGeometry().setAttribute("position", pos);
    g.setIndex(e);
    return shapes[name] = { to: new Float32Array(p.flat()), e, lines: add(LineSegments, g, lineMat()), on: 0 };
  };

  /* data packets running along the links */
  const P = 26, packets = Array.from({ length: P }, () => ({ k: 0, t: 1, v: 1 }));
  const pPos = new BufferAttribute(new Float32Array(P * 3), 3), packs = add(Points, new BufferGeometry().setAttribute("position", pPos), pointMat(34));

  /* dust at many depths: scrolling moves the near specks more than the far ones */
  const D = 420, dp = new Float32Array(D * 3);
  for (let i = 0; i < D; i++) dp.set([(rnd() - .5) * 26, (rnd() - .5) * 16, -13 + rnd() * 16], i * 3);
  const dust = add(Points, new BufferGeometry().setAttribute("position", new BufferAttribute(dp, 3)), mat(`uniform float uPx, uTime, uScroll;
    void main() { vec3 q = position; q.x = mod(q.x + uTime * .06 + 13., 26.) - 13.; q.y = mod(q.y + uScroll + 8., 16.) - 8.;
      vec4 m = modelViewMatrix * vec4(q, 1.); vA = depthFade(-m.z) * (.7 + .3 * sin(uTime * .8 + position.x * 9.)); gl_Position = dodge(projectionMatrix * m); gl_PointSize = max(1.5, 15. * uPx / -m.z); }`, DOT, { uScroll: { value: 0 } }), scene);

  /* grid floor running to the horizon */
  const floor = add(Mesh, new PlaneGeometry(60, 26), mat(`varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xz; vec4 m = viewMatrix * w; vA = 1. - smoothstep(3., 17., -m.z); gl_Position = projectionMatrix * m; }`,
    `varying vec2 vP; uniform float uScroll; void main() { vec2 g = vP + vec2(0., -uScroll); vec2 f = abs(fract(g - .5) - .5) / fwidth(g); float l = 1. - min(min(f.x, f.y), 1.);
      gl_FragColor = vec4(uColor, l * vA * uAlpha * uInk);
      #include <colorspace_fragment>
    }`, { uScroll: { value: 0 } }), scene);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -2.9, -8);

  const theme = () => { const light = root.dataset.theme === "light"; shared.uColor.value.set(light ? "#0b7f40" : "#3dfc84"); shared.uInk.value = STRENGTH * (light ? 1.15 : 1); };

  /* size and quality */
  let quality = Math.min(devicePixelRatio || 1, 1.75), halfW = 1, small = false;
  const size = () => {
    const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
    R.setPixelRatio(quality); R.setSize(w, h, false);
    cam.aspect = shared.uAspect.value = w / h; cam.updateProjectionMatrix();
    small = w < 900; shared.uPx.value = h * quality / 800;
    halfW = Math.tan(cam.fov * Math.PI / 360) * cam.aspect;
  };

  /* which section is on screen */
  const secs = [...document.querySelectorAll("main > section")].filter(s => SECTIONS[s.id]);
  const here = () => { const mid = innerHeight / 2; let best = secs[0], d = 1e9;
    for (const s of secs) { const r = s.getBoundingClientRect(), x = r.top > mid ? r.top - mid : r.bottom < mid ? mid - r.bottom : 0; if (x < d) { d = x; best = s; } } return best.id; };
  let id = "", now = "", mix = 1, dirty = true;
  const cur = { x: 0, y: 0, z: 0, s: 1, a: 0, tilt: 0, spin: .05 };
  const goal = {};
  const place = () => {
    const c = SECTIONS[id], dist = 6 - c.z;
    // phones: the text fills the width, so the structure sits centred, smaller and fainter behind it
    Object.assign(goal, c, small ? { x: 0, s: Math.min(c.s, halfW * dist * .82), a: c.a * .6 } : { x: c.x * halfW * dist });
  };
  const go = next => {
    if (next === id) return;
    id = next; place();
    const name = SECTIONS[id].shape;
    if (name === now) return;
    from.set(pos.array); shape(name); now = name; mix = 0;
    packets.forEach(q => { q.t = 1 + rnd(); });
  };
  const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

  let mx = 0, my = 0, show = 0, turn = 0, scroll = scrollY;
  const update = dt => {
    const S = shapes[now], k3 = 1 - Math.exp(-dt * 2.6);
    for (const k in cur) cur[k] += (goal[k] - cur[k]) * k3;
    show = Math.min(1, show + dt / 1.6);
    if (mix < 1) {
      mix = Math.min(1, mix + dt / MORPH);
      // points leave one after another, so the structure flows into the next one
      for (let i = 0; i < N; i++) { const k = ease(Math.max(0, Math.min(1, mix * 1.4 - (i * 37 % N) / N * .4)));
        for (let j = i * 3; j < i * 3 + 3; j++) pos.array[j] = from[j] + (S.to[j] - from[j]) * k; }
      pos.needsUpdate = true;
    }
    for (const n in shapes) { const s = shapes[n]; s.on += ((n === now ? Math.max(0, mix * 2 - 1) : 0) - s.on) * (1 - Math.exp(-dt * 6));
      s.lines.visible = s.on > .01; s.lines.material.uniforms.uAlpha.value = s.on * cur.a * show * .3; }
    packets.forEach((q, i) => {
      q.t += dt * q.v;
      if (q.t >= 1) { q.k = Math.floor(rnd() * S.e.length / 2) * 2; q.t = 0; q.v = .5 + rnd() * .7; }
      const a = S.e[q.k] * 3, b = S.e[q.k + 1] * 3;
      for (let j = 0; j < 3; j++) pPos.array[i * 3 + j] = pos.array[a + j] + (pos.array[b + j] - pos.array[a + j]) * q.t;
    });
    pPos.needsUpdate = true;
    turn += dt * cur.spin; scroll += (scrollY - scroll) * (1 - Math.exp(-dt * 5));
    net.position.set(cur.x, cur.y, cur.z); net.scale.setScalar(cur.s); net.rotation.set(cur.tilt, turn, 0);
    nodes.material.uniforms.uAlpha.value = cur.a * show * .7;
    packs.material.uniforms.uAlpha.value = cur.a * show * S.on;
    dust.material.uniforms.uAlpha.value = show * .5; dust.material.uniforms.uScroll.value = scroll / innerHeight * 1.1;
    floor.material.uniforms.uAlpha.value = show * .2; floor.material.uniforms.uScroll.value = scroll / innerHeight * 1.6;
    shared.uMid.value = 6 - cur.z; shared.uDeep.value = cur.s * .8;      // the near side of each structure is brighter than its far side
    shared.uTime.value += dt;
    cam.position.x += (mx * .45 - cam.position.x) * k3; cam.position.y += (-my * .28 - cam.position.y) * k3; cam.position.z = 6;
    cam.lookAt(0, 0, -3);
  };

  /* the name sits inside the globe: far wires pass behind it, near ones in front. The near ones are drawn on a small
     canvas over the name, in the page's background colour and only where there are letters, so they cut across the
     text. The name itself stays ordinary text and shifts with the camera like something at the globe's centre */
  const h1 = document.querySelector(".hero h1"), cut = document.createElement("canvas"), pen = cut.getContext("2d");
  cut.className = "wires"; cut.setAttribute("aria-hidden", "true"); h1.append(cut);
  const words = [...h1.querySelectorAll(".bin")], core = new Vector3(), paper = new Color();
  const nameInside = () => {
    cam.updateMatrixWorld(); core.copy(net.position).project(cam);
    const w = cv.clientWidth, h = cv.clientHeight, far = 6 - net.position.z, tan = Math.tan(cam.fov * Math.PI / 360);
    const dx = (core.x - net.position.x / (far * tan * cam.aspect)) * w / 2, dy = -(core.y - net.position.y / (far * tan)) * h / 2;
    h1.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
    // 1. draw just the near half of the network
    const color = shared.uColor.value, ink = shared.uInk.value;
    paper.set(getComputedStyle(root).getPropertyValue("--bg").trim() || "#050a07");
    shared.uColor.value = paper; shared.uInk.value = 3; shared.uCut.value = 1; 
    dust.visible = floor.visible = false;
    R.render(scene, cam);
    dust.visible = floor.visible = true;
    shared.uColor.value = color; shared.uInk.value = ink; shared.uCut.value = 0;
    // 2. copy the part behind the name, then keep it only where the letters are
    const W = Math.round(h1.offsetWidth * quality), H = Math.round(h1.offsetHeight * quality), q = h1.getBoundingClientRect(), c = cv.getBoundingClientRect();
    if (cut.width !== W || cut.height !== H) { cut.width = W; cut.height = H; }
    pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalCompositeOperation = "copy";
    pen.drawImage(cv, (c.left - q.left) * quality, (c.top - q.top) * quality);
    pen.globalCompositeOperation = "destination-in";
    const st = getComputedStyle(h1), mask = nameMask(W, H, st);
    pen.drawImage(mask, 0, 0);
  };
  const maskCv = document.createElement("canvas"), mk = maskCv.getContext("2d");
  let maskKey = "";
  const nameMask = (W, H, st) => {
    const key = [W, H, st.fontSize, document.fonts ? document.fonts.status : "", ...words.map(b => b.textContent + b.style.transform)].join("|");
    if (key === maskKey) return maskCv;
    maskKey = key; maskCv.width = W; maskCv.height = H;
    for (const b of words) {
      const fit = parseFloat((b.style.transform.match(/scaleX\(([\d.]+)/) || [])[1]) || 1;      // binary digits get squeezed to the name's width
      mk.setTransform(quality * fit, 0, 0, quality, b.offsetLeft * quality, b.offsetTop * quality);
      mk.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; if ("letterSpacing" in mk) mk.letterSpacing = st.letterSpacing;
      const m = mk.measureText("B"), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
      mk.fillText(b.textContent, 0, (b.offsetHeight - up - down) / 2 + up);
    }
    return maskCv;
  };
  // the desk (desk.js) covers the landing page and draws the name itself
  const desk = () => root.classList.contains("has-desk");
  const render = () => { if (!desk() && h1.getBoundingClientRect().bottom > 0) nameInside(); R.render(scene, cam); if (root.classList.contains("entering")) dispatchEvent(new CustomEvent("scene:drawn", { detail: cv })); };   // desk.js shows this on its monitor while flying in

  theme(); size(); go(here());
  Object.assign(cur, goal); pos.array.set(shapes[now].to); mix = 1;
  document.getElementById("dots").after(cv);
  root.classList.add("has-3d");                          // hides and pauses the original dots
  addEventListener("resize", () => { size(); place(); dirty = true; });
  new MutationObserver(() => { theme(); dirty = true; }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  let lost = false;
  cv.addEventListener("webglcontextlost", () => { lost = true; root.classList.remove("has-3d"); cv.style.display = "none"; cut.remove(); h1.style.transform = ""; });   // back to the dots

  if (still) {
    shapes[now].on = show = 1; cur.a = goal.a = .45;   // one still picture sits behind every section, so keep it faint
    const once = () => { if (dirty && !lost) { dirty = false; update(0); render(); } requestAnimationFrame(once); };
    once(); return;
  }

  addEventListener("scroll", () => go(here()), { passive: true });
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    addEventListener("pointermove", e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; shared.uMouse.value.set(mx, -my); }, { passive: true });
    document.addEventListener("pointerleave", () => { mx = my = 0; shared.uMouse.value.set(9, 9); });
  }
  let last = performance.now(), slow = 0;
  const loop = t => {
    if (lost) return;
    requestAnimationFrame(loop);
    const ms = Math.max(0, t - last); last = t;
    if (document.hidden || root.classList.contains("lb-open") || (desk() && scrollY < innerHeight * .5)) return;
    // struggling device: draw at a lower resolution
    if (ms < 250) { slow = Math.max(0, slow + (ms > 24 ? 1 : -1)); if (slow > 50 && quality > .8) { quality = Math.max(.75, quality * .75); slow = 0; size(); } }
    update(Math.min(ms, 50) / 1000); render();
  };
  requestAnimationFrame(loop);
}

/* wait for the opening build animation to finish, so the two never compete */
if (root.classList.contains("agents-intro")) {
  let done = false; const once = () => { if (!done) { done = true; start(); } };
  addEventListener("agents:pasted", once, { once: true }); setTimeout(once, 7000);
} else start();
