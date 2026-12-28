/* Landing page: a desk at night, in 3D.
   - Foreground: out-of-focus leaves and drifting specks close to the camera.
   - Middle: the desk (monitor showing the name, keyboard, lamp, mug, books, a to-do note).
   - Background: a rainy window with a city, clouds and stars at different distances.
   Moving the cursor shifts the camera, so the layers slide against each other. Scrolling pushes the camera into the
   monitor until its screen becomes the page. The light/dark switch turns night into day.
   - No WebGL, or this file fails to load: the page keeps its plain landing page (the big name).
   - Reduced motion: a still picture. Off screen or hidden tab: nothing is drawn. */
import { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Points, LineSegments, BufferGeometry, BufferAttribute,
  PlaneGeometry, BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, LatheGeometry, ConeGeometry, RoundedBoxGeometry,
  CanvasTexture, MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, HemisphereLight, SpotLight, PointLight, DirectionalLight,
  Color, Vector2, Vector3, InstancedMesh, Object3D, WebGLRenderTarget, HalfFloatType, SRGBColorSpace, ACESFilmicToneMapping, PCFShadowMap, AdditiveBlending, DoubleSide, TubeGeometry, CatmullRomCurve3 } from "./three.custom.min.js?v=6";

const root = document.documentElement, $ = s => document.querySelector(s);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const mixN = (a, b, k) => a + (b - a) * k, clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = k => { k = clamp01(k); return k * k * (3 - 2 * k); };

function start() {
  const cv = document.createElement("canvas"); cv.id = "desk"; cv.setAttribute("aria-hidden", "true");
  const gl = cv.getContext("webgl2", { alpha: false, antialias: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return;
  const R = new WebGLRenderer({ canvas: cv, context: gl });
  R.toneMapping = ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = PCFShadowMap; R.shadowMap.autoUpdate = false;
  const scene = new Scene(), cam = new PerspectiveCamera(34, 1, .05, 80);

  /* ---------- colours: each material has a night and a day colour, blended by `day` (0 to 1) ---------- */
  let day = root.dataset.theme === "light" ? 1 : 0;
  const palette = [], touch = matchMedia("(hover: none)").matches;
  let mx = 0, my = 0;                                                // where the visitor's pointer is (or how the phone leans), -1 to 1
  const std = (night, light, extra = {}) => { const m = new MeshStandardMaterial({ roughness: .8, ...extra }); palette.push([m.color, new Color(night), new Color(light)]); return m; };
  const add = (geo, m, x = 0, y = 0, z = 0, parent = scene, shadow = true) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shadow; parent.add(o); return o; };
  const T = { value: 0 }, DAY = { value: day }, MOON = { value: new Vector2(35.6, 20.4) }, SUN = { value: new Vector2(35.6, 20.4) };
  let arc = day, lit = 1 - day;                                      // arc: 0 moon up, 1 sun up. lit: the lamp
  const shader = (vertexShader, fragmentShader, uniforms = {}, extra = {}) => new ShaderMaterial({ uniforms: { uT: T, uDay: DAY, ...uniforms }, vertexShader, fragmentShader, transparent: true, depthWrite: false, ...extra });
  const UV = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
  const HASH = `float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
    float fbm(vec2 p) { return ns(p) * .5 + ns(p * 2.1 + 7.) * .28 + ns(p * 4.3 + 3.) * .15 + ns(p * 8.7) * .07; }`;

  /* ---------- background: sky, city, rain ---------- */
  const outside = new Group(); scene.add(outside);
  // the moon's face, worked out once: grey seas (x, y, size, depth; -1 to 1 across the disc) with ragged edges, bright highlands, craters and rays
  const moonMap = (() => { const N = 512, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"), im = g.createImageData(N, N), hs = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
    const nz = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, h = y - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); return mixN(mixN(hs(i, j), hs(i + 1, j), f), mixN(hs(i, j + 1), hs(i + 1, j + 1), f), h); }, fb = (x, y) => nz(x, y) * .5 + nz(x * 2.1 + 7, y * 2.1) * .27 + nz(x * 4.3, y * 4.3 + 3) * .15 + nz(x * 8.9, y * 8.9) * .08;
    const SEAS = [[.1, .55, .24, 1], [.42, .42, .25, 1], [.62, .66, .12, .9], [.68, .14, .17, .9], [.5, .16, .15, .7], [-.5, .5, .3, .85], [-.24, .3, .2, .7], [-.68, -.05, .3, .85], [-.4, .06, .24, .75], [-.12, -.36, .21, .95], [-.32, -.56, .15, .8], [-.6, -.36, .16, .6]], RAY = [.34, -.56], seen = [];
    let q = 11; const rn = () => { q = q * 16807 % 2147483647; return q / 2147483647; };                                    // its own dice, so the rest of the scene stays as it is
    for (let i = 0; i < 150; i++) { const a = rn() * 6.283, d = Math.sqrt(rn()) * .97; seen.push([Math.cos(a) * d, Math.sin(a) * d, .008 + rn() ** 4 * .05, .3 + rn() * .7]); }
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const x = (a + .5) / N * 2 - 1, y = 1 - (b + .5) / N * 2, rr = x * x + y * y, i = (b * N + a) * 4; if (rr > 1.06) { im.data.set([200, 200, 196, 255], i); continue; }
      const z = Math.sqrt(Math.max(0, 1 - rr)), wx = x + (fb(x * 3.4 + 3, y * 3.4) - .5) * .5 + (fb(x * 13, y * 13 + 2) - .5) * .16, wy = y + (fb(x * 3.4, y * 3.4 + 9) - .5) * .5 + (fb(x * 13 + 6, y * 13) - .5) * .16; let sea = 0; for (const [sx, sy, sr, k] of SEAS) sea = 1 - (1 - sea) * (1 - k * .9 * smooth((sr * 1.3 - Math.hypot(wx - sx, wy - sy)) / (sr * .85)));
      let v = .97 + (fb(x * 9 + 20, y * 9) - .5) * .3 + (fb(x * 26, y * 26 + 5) - .5) * .16; v = mixN(v, .56 + (fb(x * 8, y * 8 + 40) - .5) * .42, sea * .92);
      const ex = x - RAY[0], ey = y - RAY[1], ed = Math.hypot(ex, ey), an = Math.atan2(ey, ex); v += .34 * Math.exp(-ed * 5) + .2 * Math.pow(nz(an * 5 + 30, 1), 3) * Math.exp(-ed * 1.5) * smooth(ed / .08); if (ed < .045) v -= .22 * smooth((.045 - ed) / .02);
      v *= .84 + .16 * Math.pow(z, .5); const t = Math.max(0, Math.min(255, v * 246)); im.data.set([t, t * .995, t * .965, 255], i); }
    g.putImageData(im, 0, 0);
    for (const [x, y, k, w] of seen) { const X = (x + 1) / 2 * N, Y = (1 - y) / 2 * N, R = k * N / 2, sq = Math.max(.35, Math.sqrt(1 - x * x - y * y)); g.save(); g.translate(X, Y); g.rotate(Math.atan2(-y, x)); g.scale(sq, 1);      // craters flatten towards the edge
      g.fillStyle = `rgba(70,70,68,${.22 * w})`; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.strokeStyle = `rgba(255,255,250,${.5 * w})`; g.lineWidth = Math.max(1, R * .3); g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.restore(); }
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; })();
  const sky = add(new PlaneGeometry(60, 30), shader(UV, `varying vec2 vUv; uniform float uT, uDay; uniform vec2 uMoonAt, uSunAt; uniform sampler2D uMoon; ${HASH}
    void main() { vec2 p = vUv * vec2(60., 30.); float y = smoothstep(.36, .78, vUv.y);
      vec3 night = mix(vec3(.045, .15, .125), vec3(.008, .02, .04), y), light = mix(vec3(.80, .90, .92), vec3(.30, .56, .80), y);
      vec2 c = floor(p * 4.), f = fract(p * 4.) - .5; float s = h1(c);
      night += step(.965, s) * smoothstep(.16, .0, length(f)) * (.45 + .4 * sin(uT * (1. + s * 2.) + s * 90.)) * y;
      float m = length(p - uMoonAt), sm = length(p - uSunAt); float disc = smoothstep(.84, .81, m);
      night += vec3(.10, .22, .18) * exp(-m * .55) + vec3(.42, .50, .47) * exp(-max(m - .82, 0.) * 3.2) * .5;                          // wide glow, and a bright halo close in
      night = mix(night, texture2D(uMoon, (p - uMoonAt) / 1.66 + .5).rgb * vec3(1.03, 1.05, 1.02), disc);
      light += vec3(1., .85, .55) * exp(-sm * .45) * .7 + vec3(1., .9, .66) * exp(-max(sm - .8, 0.) * 2.2) * .35; light = mix(light, vec3(1.25, 1.18, .98), smoothstep(.9, .74, sm));
      float dawn = 4. * uDay * (1. - uDay); vec3 warm = vec3(1., .46, .20) * exp(-max(p.y - 11., 0.) * .17) * dawn; night += warm * .55; light = mix(light, light * vec3(1.05, .74, .58) + warm * .25, dawn * .8);   // sunrise and sunset colours
      float cl = smoothstep(.46, .82, fbm(vec2(p.x * .16 - uT * .035, p.y * .36)));
      night = mix(night, vec3(.045, .095, .095), cl * .75); light = mix(light, vec3(1.), cl * .85);
      vec2 a = p - vec2(mod(uT * .5, 80.) - 10., 21.2); float blink = step(.82, fract(uT * .8));   // a passing plane
      night += vec3(1., .25, .2) * smoothstep(.09, .0, length(a)) * (.25 + blink);
      gl_FragColor = vec4(mix(night, light, uDay), 1.);
      #include <colorspace_fragment>
    }`, { uMoon: { value: moonMap }, uMoonAt: MOON, uSunAt: SUN }, { transparent: false }), 0, 1, -30, outside, false);
  sky.renderOrder = 2;
  const cityMat = (o) => shader(UV, `varying vec2 vUv; uniform float uT, uDay, uSeed, uCell, uBase, uVar, uFar; uniform vec2 uSize; ${HASH}
    void main() { vec2 p = vUv * uSize; float c = floor(p.x / uCell), fx = fract(p.x / uCell), r = h1(vec2(c, uSeed));
      float h = uBase + r * r * uVar, step2 = step(.24, fx) * step(fx, .76) * step(.5, h1(vec2(c, uSeed + 3.))) * .55;
      float top = h + step2, px = fwidth(p.y), a = smoothstep(top + px, top - px, p.y);
      float mast = step(.6, r) * smoothstep(.022, .012, abs(fx - .5) * uCell) * step(p.y, top + .7); a = max(a, mast);
      vec2 q = p / vec2(.17, .24), id = floor(q), f = fract(q);
      float k = h1(id + uSeed * 17.), lit = step(.66, h1(id + uSeed + floor(uT * .05 + k * 9.))), win = step(.2, f.x) * step(f.x, .75) * step(.25, f.y) * step(f.y, .72) * step(p.y, h - .12) * step(.05, fx) * step(fx, .95);
      vec3 lamp = k < .55 ? vec3(1., .66, .30) : k < .85 ? vec3(.24, .95, .52) : vec3(.62, .85, 1.);
      vec3 body = mix(mix(vec3(.010, .026, .026), vec3(.032, .10, .088), uFar), mix(vec3(.30, .42, .46), vec3(.62, .75, .79), uFar), uDay);
      vec3 col = body * (.86 + .14 * h1(vec2(c, 9.))) + win * mix(lit * lamp * mix(.85, .32, uFar), vec3(.09), uDay);
      col += vec3(1., .12, .1) * smoothstep(.10, .0, length(vec2((fx - .5) * uCell, p.y - top - .7))) * step(.6, r) * (.5 + .5 * sin(uT * 2.4 + c)) * (1. - uDay);
      col += mix(vec3(.05, .15, .11), vec3(.25), uDay) * (1. - smoothstep(0., uBase, p.y)) * .8;   // haze rising from the streets
      gl_FragColor = vec4(col, max(a, smoothstep(.10, .0, length(vec2((fx - .5) * uCell, p.y - top - .7))) * step(.6, r)));
      #include <colorspace_fragment>
    }`, { uSeed: { value: o.seed }, uCell: { value: o.cell }, uBase: { value: o.base }, uVar: { value: o.vary }, uFar: { value: o.far }, uSize: { value: new Vector2(o.w, o.h) } });
  // the farthest skyline is still a flat, hazy silhouette; everything nearer is solid
  { const o = { z: -29, w: 54, h: 16, cell: 1.3, base: 4.2, vary: 2.6, far: 1, seed: 1 }; add(new PlaneGeometry(o.w, o.h), cityMat(o), 0, o.h / 2 - 3.4, o.z, outside, false).renderOrder = -9; }
  /* the city: solid buildings on a street grid, seen from a high floor. One shader draws every wall: it works out windows
     from the building's own size, so each keeps real proportions. Four styles: concrete, glass, ribbon windows, brick */
  const GROUND = -9, blocks = [], drums = [], beacons = [];
  const cityLook = pick => shader(`varying vec3 vL, vS, vN, vO; varying float vD, vR, vY; ${HASH}
    void main() { vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vL = (position + .5) * vS; vO = normal; vN = normalize(mat3(instanceMatrix) * (normal / vS)); vec4 w = instanceMatrix * vec4(position, 1.);
      vY = w.y - (${GROUND}.); vR = h1(floor(instanceMatrix[3].xz * 53.) * .37); vec4 m = modelViewMatrix * w; vD = -m.z; gl_Position = projectionMatrix * m; }`,
    `varying vec3 vL, vS, vN, vO; varying float vD, vR, vY; uniform float uT, uDay; uniform vec4 uPick; ${HASH}
    float box(vec2 f, vec2 lo, vec2 hi, vec2 w) { vec2 a = smoothstep(lo - w, lo + w, f) * smoothstep(hi + w, hi - w, f); return a.x * a.y; }
    void main() { vec3 n = normalize(vN); float r2 = fract(vR * 17.3), r3 = fract(vR * 41.7), kind = uPick.a > .5 ? uPick.a - 1. : floor(vR * 3.999); bool roof = vO.y > .5, kit = vS.x < .62;
      vec3 stone = kind < .5 ? mix(vec3(.36, .36, .35), vec3(.52, .48, .42), r2) : kind < 1.5 ? mix(vec3(.16, .21, .24), vec3(.22, .27, .28), r2) : kind < 2.5 ? mix(vec3(.46, .46, .45), vec3(.60, .57, .52), r2) : mix(vec3(.30, .13, .09), vec3(.38, .22, .15), r2);
      if (uPick.a > .5) stone = uPick.rgb;
      if (kit) stone = mix(vec3(.24, .25, .25), vec3(.34, .24, .17), step(.5, r2)); if (roof) stone = mix(vec3(.17), vec3(.27, .26, .25), r3);
      float side = abs(vO.x) > .5 ? 1. : 0., wide = side > .5 ? vS.z : vS.x, u = side > .5 ? vL.z : vL.x;
      stone *= .84 + .22 * fbm(vec2(u * 2.6 + vR * 30., vY * 1.3)) + .1 * (ns(vec2(u * 26., vY * 5.)) - .5);                                                       // weathering
      // light: sun or moon from behind on the right, open sky from above, street glow from below
      vec3 L = normalize(vec3(.78, .52, -.12)); float d = max(dot(n, L), 0.), up = .5 + .5 * n.y, low = exp(-vY * .16);
      vec3 noon = stone * (vec3(2.1, 1.8, 1.4) * d + vec3(.56, .64, .74) * (.42 + .5 * up)) * mix(1., .62, low);
      vec3 dark = stone * (vec3(.20, .31, .31) * d + vec3(.013, .026, .030) + vec3(.012, .024, .027) * up + vec3(.24, .13, .055) * low * (1. - .6 * up));
      vec3 glow = vec3(0.);
      if (roof) { vec2 e = min(vL.xz, vS.xz - vL.xz); float rim = 1. - smoothstep(.05, .065, min(e.x, e.y)); if (!kit) { noon *= mix(.8, 1.35, rim); dark *= mix(.75, 1.7, rim); } }   // a lighter parapet around the edge
      else if (!kit) {
        vec2 cell = kind < .5 ? vec2(.21, .27) : kind < 1.5 ? vec2(.17, .25) : kind < 2.5 ? vec2(.30, .27) : vec2(.23, .25), g = vec2(u / wide * max(1., floor(wide / cell.x)), vY / cell.y), id = floor(g), f = fract(g), w = fwidth(g) * .75 + .005;
        vec2 lo = kind < .5 ? vec2(.22, .24) : kind < 1.5 ? vec2(.05, .13) : kind < 2.5 ? vec2(.03, .34) : vec2(.29, .22), hi = kind < .5 ? vec2(.78, .80) : kind < 1.5 ? vec2(.95, .97) : kind < 2.5 ? vec2(.97, .86) : vec2(.71, .74);
        float edge = step(.07, u) * step(u, wide - .07) * step(vL.y, vS.y - .10), win = box(f, lo, hi, w) * edge, frame = box(f, lo - .05, hi + .05, w) * edge - win;
        vec2 q = clamp((f - lo) / (hi - lo), 0., 1.); float key = h1(id + vec2(side * 31. + vR * 97., vR * 57.)), key2 = h1(id * 1.7 + vR * 13.);
        // glass: a dim mirror of the sky, a little different in every pane
        float sheen = .55 + .3 * ns(vec2(id.x * .35 + vR * 9., vY * .55)) + .15 * key2; vec3 pane = mix(vec3(.10, .15, .19), vec3(.50, .66, .78), sheen * (.42 + .4 * side)); if (uPick.a > 1.5) pane = uPick.rgb * (.7 + 1.5 * sheen * (.6 + .5 * side)) + .015; noon = mix(noon, pane * mix(1., .7, low), win); noon *= 1. - .35 * frame - .3 * win * smoothstep(.82, 1., q.y);
        dark = mix(dark, vec3(.010, .021, .025) + vec3(.02, .042, .045) * sheen, win); if (uPick.a > 1.5) dark = uPick.rgb * (.05 + .09 * sheen) + vec3(.003, .006, .007); dark *= 1. - .3 * frame;
        // rooms: some lit, offices by the whole floor; brighter by the ceiling, half behind blinds
        float busy = kind > 2.5 ? .42 : kind < .5 ? .30 : .20, office = kind > .5 && kind < 2.5 ? step(.86, h1(vec2(id.y, vR * 71. + side))) * .55 : 0., on = step(1. - busy - office, h1(id + vR * 23. + floor(uT * .02 + key * 11.)));
        vec3 lamp = key2 < .5 ? vec3(1., .66, .34) : key2 < .84 ? vec3(1., .83, .60) : vec3(.70, .86, 1.); float blind = step(q.y, 1. - key * .75), room = (.30 + .75 * key) * mix(.5, 1.1, q.y) * mix(.45, 1., blind) * (.82 + .18 * step(.06, abs(q.x - .5)));
        glow = lamp * room * win * on * 1.5; noon = mix(noon, noon * 1.15 + lamp * .05, win * on);
        float slab = kind < .5 || kind > 2.5 ? smoothstep(.035 + w.y, .035, abs(f.y - .02)) * .35 : 0.; noon *= 1. + slab * .5; dark *= 1. + slab; }                                 // ledges between floors
      else { float rib = .85 + .15 * step(.5, fract(vL.y * 14.)); noon *= rib; dark *= rib; }
      float haze = 1. - exp(-max(vD - 13., 0.) * .042); noon = mix(noon, vec3(.60, .74, .83), haze * .92); dark = mix(dark, vec3(.030, .078, .076), haze * .9) + glow * (1. - haze * .55);
      dark += vec3(.055, .034, .016) * low * .5;
      gl_FragColor = vec4(mix(dark, noon, uDay), 1.);
      #include <colorspace_fragment>
    }`, { uPick: { value: { x: pick[0], y: pick[1], z: pick[2], w: pick[3] } } }, { transparent: false, depthWrite: true }), cityM = cityLook([0, 0, 0, 0]);
  /* Toronto. Landmarks: [colour and window style], then boxes [x, top, z, width, height (0 = to the ground), depth].
     Shapes are simplified from First Canadian Place, Scotia Plaza, TD Centre and Royal Bank Plaza */
  const LAND = [
    { pick: [.80, .80, .77, 1], boxes: [[-3.3, 5.75, -22, 1.75, 0, 1.6], [-3.3, 5.95, -22, 1.3, .2, 1.2]] },
    { pick: [.42, .13, .09, 1], boxes: [[-.95, 4.55, -22, 1.5, 0, 1.5], [-1.1, 5.1, -22, 1.2, .55, 1.3], [-1.25, 5.6, -22, .85, .5, 1.1]] },
    { pick: [.028, .030, .032, 2], boxes: [[1.65, 4.75, -22, 1.3, 0, 1.7], [-5.5, 4.35, -22.5, 1.5, 0, 1.3], [8.9, 2.5, -20.5, 1.3, 0, 1.3]] },
    { pick: [.66, .47, .17, 2], boxes: [[-7.4, 3.6, -20.5, 1.3, 0, 1.3], [3.05, 3.55, -20.5, 1.1, 0, 1.2]] }];
  const TOWER = { x: 6.75, z: -17, tallX: .35 };
  // sight lines kept open: [camera x, y, z, city offset, landmark x, z, half width, highest allowed in front / behind, seen at the landmark's distance]
  const views = [[.1, 2.2, 6, 0, TOWER.x, TOWER.z, .75, -.2, 1.5], [0, 3.1, 12.2, 1.1, TOWER.tallX, TOWER.z, .7, 1.2, 1.5], [.1, 2.2, 6, 0, 7.6, -14.4, 1.3, -1.9, .6]];
  LAND.forEach(l => l.boxes.forEach(b => { if (!b[4]) views.push([.1, 2.2, 6, 0, b[0], b[2], b[3] / 2, 2.5, 9]); }));
  const clearView = (cx, z, w, top) => { for (const [ex, ey, ez, off, lx, lz, half, front, behind] of views) { const k = (ez - z) / (ez - lz), x = ex + (lx - ex) * k; if (Math.abs(cx - x) < w / 2 + half * k) top = Math.min(top, ey - off + ((z > lz ? front : behind) - ey + off) * k); } return top; };
  const taken = (cx, z, w, d) => LAND.some(l => l.boxes.some(b => Math.abs(cx - b[0]) < (w + b[3]) / 2 + .12 && Math.abs(z - b[2]) < (d + b[5]) / 2 + .12)) || (Math.abs(cx - TOWER.x) < w / 2 + .8 && Math.abs(z - TOWER.z) < d / 2 + .8) || (Math.abs(cx - TOWER.tallX) < w / 2 + .5 && Math.abs(z - TOWER.z) < d / 2 + .5) || Math.hypot(cx - 7.6, z + 14.4) < 1.5 + Math.max(w, d) / 2;
  const put3 = (list, x, top, z, w, h, d, yaw = 0) => list.push([x, top - h / 2, z, w, h, d, yaw]);
  [[-9.6, -.5, 1.9], [-13.2, .4, 2.9], [-17.2, 1.2, 3.6], [-21.4, 1.7, 4.4], [-25.6, 2, 5]].forEach(([z0, low, more], row) => { const reach = 4.4 + (6 - z0) * .46;
    for (let x = -reach + rnd(); x < reach;) { const w = 1.25 + rnd() * 1.05, d = 1.3 + rnd() * 1, z = z0 - rnd() * .9, cx = x + w / 2, yaw = rnd() < .22 ? (rnd() - .5) * .6 : 0; x += w + (rnd() < .28 ? 1 : .24 + rnd() * .3);
      let top = low + rnd() ** 1.7 * more; const moonX = .1 + 5.5 * (6 - z) / 36, moonY = 2.2 + 4.2 * (6 - z) / 36; if (Math.abs(cx - moonX) < 1.7) top = Math.min(top, moonY - 1.5 - rnd());      // keep the moon in view
      if (taken(cx, z, w, d)) continue; const freeTop = clearView(cx, z, w, top), held = freeTop < top; top = freeTop;
      let W = w, D = d, y = top; put3(blocks, cx, top, z, W, top - GROUND, D, yaw);
      const steps = !held && top > low + more * .38 ? 1 + Math.floor(rnd() * 2.4) : 0; for (let i = 0; i < steps && Math.abs(cx - moonX) > 1.7; i++) { W *= .66 + rnd() * .16; D *= .66 + rnd() * .16; const h = .45 + rnd() * 1.1; y += h; put3(blocks, cx, y, z, Math.max(W, .64), h, Math.max(D, .64), yaw); }   // towers step in towards the top
      const roomy = Math.min(W, D) * .32; for (let i = 0; i < (row < 3 ? 3 + Math.floor(rnd() * 4) : 1); i++) { const h = .09 + rnd() * .2; put3(blocks, cx + (rnd() - .5) * 2 * roomy, y + h, z + (rnd() - .5) * 2 * roomy, .14 + rnd() * .3, h, .14 + rnd() * .26, yaw); }                            // roof plant: vents, lift housings
      if (row < 3 && rnd() < .3) { const X = cx + (rnd() - .5) * roomy, Z = z + roomy * .6; put3(drums, X, y + .52, Z, .3, .34, .3); [-.09, .09].forEach(a => put3(blocks, X + a, y + .19, Z, .025, .19, .2)); }                                                                                           // water tank
      if (!held && (y > low + more * .62 || rnd() < .1)) { const h = .6 + rnd() * .9; put3(blocks, cx, y + h, z, .035, h, .035); beacons.push(cx, y + h + .03, z); } } });
  { const d = new Object3D(), build = (geo, list, m = cityM) => { const o = new InstancedMesh(geo, m, list.length); list.forEach(([x, y, z, w, h, q, yaw], i) => { d.position.set(x, y, z); d.rotation.set(0, yaw, 0); d.scale.set(w, h, q); d.updateMatrix(); o.setMatrixAt(i, d.matrix); }); o.frustumCulled = false; o.renderOrder = 1; outside.add(o); };   // after the room, so nothing hidden behind it gets drawn
    build(new BoxGeometry(1, 1, 1), blocks); build(new CylinderGeometry(.5, .5, 1, 14), drums);
    LAND.forEach(l => { const list = []; l.boxes.forEach(([x, top, z, w, h, q]) => { put3(list, x, top, z, w, h || top - GROUND, q); if (!h) beacons.push(x + w * .3, top + .06, z); }); build(new BoxGeometry(1, 1, 1), list, cityLook(l.pick)); });
    const p = new Points(new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(beacons), 3)), shader(`uniform float uT; varying float vA; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); vA = .35 + .65 * smoothstep(.2, .9, sin(uT * 2.2 + position.x * 5.)); gl_PointSize = 150. / -m.z; gl_Position = projectionMatrix * m; }`,
      `uniform float uDay; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(1., .16, .12, (smoothstep(.35, .15, d) + .35 * pow(max(1. - d, 0.), 2.)) * vA * (1. - uDay)); }`)); p.frustumCulled = false; p.renderOrder = -7; outside.add(p); }
  /* the CN Tower: a tapering three-legged concrete shaft, the main pod with its white ring and lit decks, the small upper
     pod and the stepped antenna. At night its lights drift slowly through colours, as the real ones do */
  const cn = new Group(); outside.add(cn);
  { const look = part => shader(`varying vec3 vN, vW; varying vec2 vUv; varying float vD, vY; void main() { vUv = uv; vY = position.y; vN = normalize(mat3(modelMatrix) * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`,
      `varying vec3 vN; varying vec2 vUv; varying float vD, vY; uniform float uT, uDay; ${HASH}
      void main() { vec3 n = normalize(vN), L = normalize(vec3(.78, .52, -.12)); float d = max(dot(n, L), 0.), up = .5 + .5 * n.y, part = ${part}.; vec3 led = .5 + .5 * cos(6.283 * (uT * .012 + vec3(.02, .36, .69))); led = led * led * 1.25 + .04;
        vec3 stone = part < .5 ? vec3(.60, .58, .54) * (.86 + .2 * ns(vec2(vUv.x * 60., vY * 2.)) + .06 * step(.94, fract(vY * 5.))) : part < 1.5 ? vec3(.74) : vec3(.70, .70, .68), glow = vec3(0.);
        if (part < .5) { float slot = pow(.5 - .5 * cos(vUv.x * 6.28318 * 3.), 6.); stone = mix(stone, vec3(.20, .25, .28), slot * .75); glow = led * slot * (.55 + .45 * step(.25, fract(vY * 9.))) * .95 + led * .035; }                 // glass lift shafts between the legs
        else if (part < 1.5) { float v = vUv.y, a = vUv.x * 90.; float deck = step(.40, v) * step(v, .46) + step(.50, v) * step(v, .56) + step(.60, v) * step(v, .65), pane = smoothstep(.0, .12, abs(fract(a) - .5) - .02);
          stone = mix(stone, vec3(.10, .14, .17), deck); glow = vec3(1., .80, .52) * deck * pane * (.45 + .55 * h1(vec2(floor(a), floor(v * 18.)))) * .95 + led * (smoothstep(.03, .0, abs(v - .34)) + smoothstep(.02, .0, abs(v - .69))) * 1.1; }   // decks and light rings
        else glow = led * .30 + vec3(.05);
        vec3 noon = stone * (vec3(1.9, 1.68, 1.36) * d + vec3(.56, .64, .74) * (.45 + .5 * up)), dark = stone * (vec3(.22, .33, .33) * d + vec3(.028, .046, .05) + vec3(.02, .03, .03) * up);
        float haze = 1. - exp(-max(vD - 13., 0.) * .030); noon = mix(noon, vec3(.60, .74, .83), haze * .85); dark = mix(dark, vec3(.030, .078, .076), haze * .75) + glow * (1. - haze * .4);
        gl_FragColor = vec4(mix(dark, noon, uDay), 1.);
        #include <colorspace_fragment>
      }`, {}, { transparent: false, depthWrite: true });
    const piece = (g, k) => { const o = add(g, look(k), 0, 0, 0, cn, false); o.frustumCulled = false; o.renderOrder = 1; return o; };
    const A = 72, B = 60, P = [], V = [], I = []; for (let b = 0; b <= B; b++) { const t = b / B, y = mixN(-9, 3.9, t), k = clamp01((3.9 - y) / 8.4), leg = .105 + .42 * k ** 2.1, hub = .062 + .075 * k; for (let a = 0; a <= A; a++) { const q = a / A * Math.PI * 2, peak = (.5 + .5 * Math.cos(q * 3)) ** 2.6, rad = hub + (leg - hub) * peak; P.push(Math.sin(q + .35) * rad, y, Math.cos(q + .35) * rad); V.push(a / A, t); } }
    for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) { const o = b * (A + 1) + a; I.push(o, o + 1, o + A + 1, o + 1, o + A + 2, o + A + 1); }
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(P), 3)).setAttribute("uv", new BufferAttribute(new Float32Array(V), 2)); g.setIndex(I); g.computeVertexNormals(); piece(g, 0);
    const spun = (pts, k) => piece(new LatheGeometry(pts.map(q => new Vector2(...q)), 56), k);
    spun([[.13, 2.18], [.2, 2.24], [.33, 2.30], [.385, 2.35], [.40, 2.40], [.385, 2.45], [.36, 2.47], [.375, 2.50], [.39, 2.56], [.39, 2.62], [.375, 2.68], [.35, 2.73], [.28, 2.77], [.24, 2.80], [.23, 2.87], [.12, 2.90]], 1);
    spun([[.09, 3.70], [.13, 3.73], [.15, 3.77], [.15, 3.84], [.13, 3.88], [.08, 3.91]], 1);
    [[.062, 3.9, 4.35], [.042, 4.35, 4.75], [.026, 4.75, 5.12], [.013, 5.12, 5.42]].forEach(([w, a, b]) => { const o = piece(new CylinderGeometry(w * .86, w, b - a, 10), 2); o.position.y = (a + b) / 2; });
    // Rogers Centre: the white ribbed dome beside the tower's foot (wide screens only, where that spot is in view)
    const dome = piece(new SphereGeometry(1, 48, 20, 0, 6.2832, 0, Math.PI / 2), 2); dome.scale.set(1.3, .95, 1.3); dome.position.set(.85, -1.5, 2.6); dome.material = shader(`varying vec3 vP, vN; varying float vD; void main() { vP = position; vN = normalize(normal); vec4 m = modelViewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`,
      `varying vec3 vP, vN; varying float vD; uniform float uDay; void main() { float d = max(dot(normalize(vN), normalize(vec3(.78, .52, -.12))), 0.), rib = smoothstep(.07, .02, abs(fract(vP.x * 7.) - .5)), seam = smoothstep(.018, .0, abs(vP.x - .28)) + smoothstep(.018, .0, abs(vP.x + .30)); vec3 c = vec3(.86) * (1. - .12 * rib - .45 * seam);
        vec3 noon = c * (vec3(1.2, 1.1, .95) * d + vec3(.50, .55, .62)), dark = c * (vec3(.20, .30, .31) * d + vec3(.085, .105, .115)) + vec3(.30, .19, .09) * smoothstep(.22, .0, vP.y); float haze = 1. - exp(-max(vD - 13., 0.) * .03); gl_FragColor = vec4(mix(mix(dark, vec3(.03, .078, .076), haze * .7), mix(noon, vec3(.6, .74, .83), haze * .8), uDay), 1.);
        #include <colorspace_fragment>
      }`, {}, { transparent: false, depthWrite: true }); const drum = piece(new CylinderGeometry(1.33, 1.33, 6, 48), 2); drum.position.set(.85, -4.5, 2.6); cn.userData.dome = [dome, drum];
    const tip = new Points(new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([0, 5.44, 0, .4, 2.44, .05, -.4, 2.44, .05]), 3)), shader(`uniform float uT; varying float vA; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); vA = .3 + .7 * smoothstep(.1, .9, sin(uT * 2.6)); gl_PointSize = 210. / -m.z; gl_Position = projectionMatrix * m; }`,
      `uniform float uDay; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(1., .16, .12, (smoothstep(.35, .15, d) + .4 * pow(max(1. - d, 0.), 2.)) * vA * (1. - uDay)); }`)); tip.frustumCulled = false; tip.renderOrder = -7; cn.add(tip); }
  { // rain, night only: fine motion-blurred streaks at many depths. Near ones are longer, faster and fainter; gusts lean them all together
    for (let i = 0; i < 1260; i++) rnd();                           // (keeps the scene's dice where they were)
    let q = 77; const dr = () => { q = q * 16807 % 2147483647; return q / 2147483647; };
    const n = 1500, p = new Float32Array(n * 6), e = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const z = -4 - dr() ** 1.5 * 17, x = (dr() - .5) * (13 + -z * .75), y = dr() * 18, w = dr(); p.set([x, y, z, x, y, z], i * 6); e.set([0, w, 1, w], i * 4); }
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(p, 3)).setAttribute("tip", new BufferAttribute(e, 2));
    const rain = new LineSegments(g, shader(`attribute vec2 tip; uniform float uT; varying float vA; void main() { vec3 q = position; float w = tip.y, v = 15. + w * 6., len = .34 + w * .42;
      float gust = .055 + .035 * sin(uT * .37) + .03 * sin(uT * .91 + 1.7), y = mod(q.y - uT * v, 18.) - 6.; q.y = y + tip.x * len; q.x += (q.y + 6.) * gust + sin(uT * .6 + q.z) * .05;
      vec4 m = modelViewMatrix * vec4(q, 1.); float d = -m.z; vA = (1. - tip.x) * mix(.17, .36, smoothstep(9., 17., d)) * (1. - smoothstep(22., 29., d)) * (.35 + .65 * w); gl_Position = projectionMatrix * m; }`,
      `uniform float uDay; varying float vA; void main() { gl_FragColor = vec4(.70, .84, .84, vA * (1. - uDay)); }`));
    rain.frustumCulled = false; rain.renderOrder = 4; outside.add(rain);
    // sheets of rain too fine to see as drops: a pale veil drifting over the city, thicker lower down
    [[-9, .6, 1.], [-15.5, .35, 1.5]].forEach(([z, k, sp]) => { const o = add(new PlaneGeometry(44, 20), shader(UV, `varying vec2 vUv; uniform float uT, uDay; ${HASH}
      void main() { vec2 p = vUv * vec2(44., 20.); p.x -= p.y * .07; float t = uT * ${sp.toFixed(1)}, sheet = fbm(vec2(p.x * .28 - t * .22, p.y * .07 + t * .5)), fine = ns(vec2(p.x * 7., p.y * .55 + t * 9.)) * ns(vec2(p.x * 2.6 + 4., p.y * .3 + t * 6.));
        gl_FragColor = vec4(.34, .47, .47, (smoothstep(.38, .8, sheet) * .20 + fine * .13) * ${k} * (1.1 - vUv.y * .7) * (1. - uDay)); }`), 0, 3, z, outside, false); o.renderOrder = 3; });
  }

  /* ---------- the room: wall, window, shelf ---------- */
  const wallM = std("#2c4a3c", "#f1f5ef", { roughness: 1 }), WZ = -3.2;
  const WIN = { l: -3.5, r: 3.7, b: .55, t: 3.75 }, room = new Group(); scene.add(room);
  { const w = WIN.r - WIN.l, cx = (WIN.l + WIN.r) / 2, D = .16;
    const box = (l, r, b, t, m, z = WZ, d = D) => add(new BoxGeometry(r - l, t - b, d), m, (l + r) / 2, (b + t) / 2, z, room);
    box(-16, WIN.l, -5, 14, wallM); box(WIN.r, 16, -5, 14, wallM); box(WIN.l, WIN.r, -5, WIN.b, wallM); box(WIN.l, WIN.r, WIN.t, 14, wallM);
    /* water on the glass. Every bead is a tiny lens: it shows the city behind it upside down (`behind` is a small picture of the
       view outside, redrawn as you move). Still beads swell and dry; heavier drops run down in fits and starts, wipe the
       beads in their way and leave a wet track with droplets in it */
    const glass = add(new PlaneGeometry(w, WIN.t - WIN.b), shader(UV, `varying vec2 vUv; uniform float uT, uDay; uniform vec2 uSize, uRes; uniform sampler2D uBack; ${HASH}
      vec2 N; float M, E, thin;                                                   // the winning bead: which way its surface leans, how solid, how near its rim
      void bead(vec2 d, float r, float k) { if (r < .002) return; float l = length(d) / r, m = smoothstep(1., .72, l) * k; if (m > M) { M = m; N = d / r; E = l; } }
      void beads(vec2 q, float s, float seed, float keep) { vec2 g = q / s, id = floor(g); float a = h1(id + seed), b = h1(id * 1.7 + seed + 3.), c = h1(id + seed * 2.3 + 9.), life = fract(c * 7. + uT * (.010 + .022 * a));
        float r = s * (.09 + .27 * a * a) * smoothstep(0., .3, life) * smoothstep(1., .9, life) * step(thin, b) * keep; vec2 d = (fract(g) - .3 - .4 * vec2(fract(b * 31.), fract(a * 47.))) * s; d *= 1. + .16 * sin(atan(d.y, d.x) * 2. + c * 20.); d.y *= .88; bead(d, r, 1.); }
      void main() { vec2 q = vUv * uSize; N = vec2(0.); M = 0.; E = 0.; thin = .97 - .42 * smoothstep(.35, .75, ns(q * 1.3 + 5.)); float keep = 1., wet = 0.; vec2 wn = vec2(0.);
        for (int i = 0; i < 2; i++) { float k = float(i), cw = .46 + k * .17, x = q.x / cw + k * .37, c = floor(x), a = h1(vec2(c, k * 5. + 1.)), b = h1(vec2(c + 7., k * 3. + 2.)), P = 8. + 11. * a, tt = uT / P + b * 9., u = fract(tt), cy = floor(tt), j = h1(vec2(c * 3. + cy, k + 4.));
          if (j < .22) continue; float H = uSize.y, go = u + .034 * sin(u * 26. + a * 6.) - .034 * sin(a * 6.), y0 = H * 1.08 - go * H * 1.3, R = .026 + .024 * fract(j * 13.);
          float lane = (fract(j * 29.) - .5) * cw * .5 + .028 * sin(q.y * 5.5 + j * 40.) + .011 * sin(q.y * 15. + a * 30.), dx = (fract(x) - .5) * cw - lane, dy = q.y - y0;
          float past = step(0., dy) * exp(-dy * .95), track = smoothstep(R * .62, R * .3, abs(dx)) * past; keep *= 1. - past * smoothstep(R * 1.7, R, abs(dx)); if (track > wet) { wet = track; wn = vec2(dx / (R * .62), 0.); }
          float yc = floor(q.y / .085), jj = h1(vec2(yc, c + cy * 3.)); vec2 bd = vec2(dx + (jj - .5) * R * .6, q.y - (yc + .3 + .4 * jj) * .085); if (dy > R * 1.6) bead(bd, R * .52 * jj * exp(-dy * .7), 1.);
          float up = max(dy, 0.); bead(vec2(dx * (1. + up * 7.), dy > 0. ? dy * .5 : dy), R, 1.); }
        beads(q, .15, 1., keep); beads(q + 3.7, .085, 17., keep); beads(q + 9.1, .048, 31., keep);
        vec2 at = gl_FragCoord.xy / uRes; float a = M; vec3 c;
        if (M > .01) { c = texture2D(uBack, at - N * vec2(.05, .10)).rgb * mix(1.45, .5, smoothstep(.45, 1., E)); c += vec3(.62, .80, .78) * smoothstep(.34, .0, length(N - vec2(.30, .46))) * .55 + vec3(.05, .09, .09) * smoothstep(.1, -.9, N.y); }   // darker rim, a glint of moonlight, pale lower edge
        else { c = texture2D(uBack, at - wn * vec2(.012, 0.)).rgb * 1.12 + .006; a = wet * .75; }
        gl_FragColor = vec4(c, a * (1. - uDay));
        #include <colorspace_fragment>
      }`, { uBack: { value: null }, uSize: { value: new Vector2(w, WIN.t - WIN.b) }, uRes: { value: new Vector2(1, 1) } }), cx, (WIN.b + WIN.t) / 2, WZ + .02, room, false); glass.renderOrder = 5; room.userData.glass = glass;
  }
  const bookCols = [["#1f6b43", "#2f9a63"], ["#7a4a22", "#c98546"], ["#22384a", "#3f6f92"], ["#8a8468", "#ddd5b4"], ["#5a2630", "#b04d5d"], ["#17412b", "#1f7a4b"]].map(c => std(...c));
  const paint = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
  /* hardback books. A case (two boards, hinge grooves, rounded spine) made by sweeping one outline along the book's length, and a
     block of pages set back inside it with a hollowed fore-edge. Lying flat: length along x, thickness up, spine towards +z */
  let bookSeed = 5; const br = () => { bookSeed = bookSeed * 16807 % 2147483647; return bookSeed / 2147483647; };                  // its own dice, so the rest of the room stays as it is
  const mesh3 = quads => { const P = [], V = [], I = []; quads.forEach(rows => { const o = P.length / 3, n = rows[0].length; rows.forEach(q => q.forEach(([x, y, z, u, v]) => { P.push(x, y, z); V.push(u, v); })); for (let a = 0; a < rows.length - 1; a++) for (let b = 0; b < n - 1; b++) { const k = o + a * n + b; I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } });
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(P), 3)).setAttribute("uv", new BufferAttribute(new Float32Array(V), 2)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const bookCase = (w, h, d, t = .013) => { const e = Math.min(.045, h * .4), z0 = d / 2 - e, out = [[-d / 2, h], [z0 - .034, h], [z0 - .018, h - .006], [z0 - .006, h]], inn = [[-d / 2, h - t], [z0 - .034, h - t], [z0 - .018, h - t - .004], [z0 - .006, h - t]];
    for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; out.push([z0 + e * Math.sin(a), h / 2 + h / 2 * Math.cos(a)]); inn.push([z0 + (e - t) * Math.sin(a), h / 2 + (h / 2 - t) * Math.cos(a)]); }
    [[z0 - .006, 0, t], [z0 - .018, .006, t + .004], [z0 - .034, 0, t], [-d / 2, 0, t]].forEach(([z, a, b]) => { out.push([z, a]); inn.push([z, b]); });
    const S = [0]; for (let i = 1; i < out.length; i++) S.push(S[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1])); const L = S[S.length - 1], X = w / 2, last = out.length - 1, pt = (x, q, u, v) => [x, q[1], q[0], u, v];
    return mesh3([out.map((q, i) => [pt(-X, q, 0, 1 - S[i] / L), pt(X, q, 1, 1 - S[i] / L)]), inn.map(q => [pt(-X, q, .03, .97), pt(X, q, .04, .97)]), ...[-X, X].map(x => out.map((q, i) => [pt(x, q, x < 0 ? .004 : .996, 1 - S[i] / L), pt(x, inn[i], x < 0 ? .012 : .988, 1 - S[i] / L)])), ...[0, last].map(i => [[pt(-X, out[i], 0, .996), pt(X, out[i], 1, .996)], [pt(-X, inn[i], 0, .99), pt(X, inn[i], 1, .99)]])]); };
  const bookPages = (w, h, d, t = .013) => { const X = w / 2 - .02, z1 = d / 2 - .03, y0 = t - .001, y1 = h - t + .001, edge = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return [mixN(y0, y1, k), -d / 2 + .022 + Math.min(.02, h * .13) * Math.sin(k * Math.PI), k]; });
    return mesh3([edge.map(([y, z, k]) => [[-X, y, z, 0, k], [X, y, z, 1, k]]), ...[-X, X].map(x => edge.map(([y, z, k]) => [[x, y, z, .1, k], [x, y, z1, .75, k]]))]); };
  // the paper's edge: hundreds of thin sheets, a few standing proud, yellowed towards the outside
  const pageMap = paint(512, 256, (g, w, h) => { g.fillStyle = "#e9dfc6"; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 1 + br() * 2.4) { const k = br(); g.fillStyle = k < .55 ? `rgba(96,74,44,${.08 + br() * .3})` : `rgba(255,252,240,${.2 + br() * .5})`; g.fillRect(0, y, w, .6 + br() * 1.3); }
    for (let i = 0; i < 16; i++) { const y = br() * h, x = br() * w; g.fillStyle = "rgba(58,42,24,.5)"; g.fillRect(x, y, 60 + br() * 320, 1.4); }                                        // gaps where sheets part
    for (let i = 0; i < 26; i++) { const x = br() * w, y = br() * h, q = 20 + br() * 70, e = g.createRadialGradient(x, y, 0, x, y, q); e.addColorStop(0, "rgba(150,112,60,.13)"); e.addColorStop(1, "rgba(150,112,60,0)"); g.fillStyle = e; g.fillRect(x - q, y - q, q * 2, q * 2); }
    const e = g.createLinearGradient(0, 0, 0, h); [[0, .5], [.12, 0], [.88, 0], [1, .5]].forEach(([k, a]) => e.addColorStop(k, `rgba(74,52,28,${a})`)); g.fillStyle = e; g.fillRect(0, 0, w, h); });
  const pageM = std("#f2ece0", "#ffffff", { map: pageMap, bumpMap: pageMap, bumpScale: 1.4, roughness: .95, side: DoubleSide });
  // woven book cloth with rubbed, paler edges
  const cloth = (g, w, h, base) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(${br() < .5 ? "0,0,0" : "255,255,255"},${.03 + br() * .07})`; g.fillRect(0, y, w, 1); } for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(${br() < .5 ? "0,0,0" : "255,255,255"},${.03 + br() * .07})`; g.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 40; i++) { const x = br() * w, y = br() * h, q = w * (.04 + br() * .16), e = g.createRadialGradient(x, y, 0, x, y, q), c = br() < .6 ? "0,0,0" : "255,255,255"; e.addColorStop(0, `rgba(${c},.07)`); e.addColorStop(1, `rgba(${c},0)`); g.fillStyle = e; g.fillRect(x - q, y - q, q * 2, q * 2); }
    for (let i = 0; i < 420; i++) { const a = br() < .5, m = br() < .5; g.fillStyle = `rgba(255,246,224,${.08 + br() * .3})`; const q = br() ** 3 * w * .022; a ? g.fillRect(m ? q : w - q, br() * h, 1 + br() * 3, 2 + br() * 12) : g.fillRect(br() * w, m ? q : h - q, 2 + br() * 14, 1 + br() * 3); } };
  // a cover laid out flat: front board, spine, back board, printed in foil
  const coverMap = (w, h, d, base, foil, title, author) => { const L = 2 * (d - .045) + Math.PI * .5 * (h / 2 + .045) * 1.02, k = 1024 / w, W = 1024, H = Math.round(L * k), sp = H / 2, sh = h * k; return paint(W, H, g => { cloth(g, W, H, base);
      for (const m of [-1, 1]) { const y = sp + m * (sh * .5 + 26), e = g.createLinearGradient(0, y - 16, 0, y + 16); e.addColorStop(0, "rgba(0,0,0,0)"); e.addColorStop(.5, "rgba(0,0,0,.42)"); e.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = e; g.fillRect(0, y - 16, W, 32); g.fillStyle = "rgba(255,246,224,.13)"; g.fillRect(0, sp + m * sh * .5 - 2, W, 4); }   // hinges and rubbed ridges
      g.fillStyle = g.strokeStyle = foil; [.045, .06, .8, .815, .955].forEach((x, i) => g.fillRect(W * x, sp - sh * .62, i % 2 ? 3 : 7, sh * 1.24)); g.textBaseline = "middle"; g.textAlign = "center"; let f = sh * .5; g.font = `700 ${f}px Georgia, "Times New Roman", serif`; const max = W * .68; if (g.measureText(title).width > max) f *= max / g.measureText(title).width; g.font = `700 ${f}px Georgia, "Times New Roman", serif`; g.fillText(title, W * .43, sp + f * .04);
      g.font = `600 ${sh * .24}px Georgia, "Times New Roman", serif`; g.fillText(author, W * .885, sp);
      const F = sp - sh * .5 - 60; g.lineWidth = 5; g.strokeRect(46, 46, W - 92, F - 70); g.lineWidth = 2; g.strokeRect(60, 60, W - 120, F - 98);
      g.globalCompositeOperation = "destination-over"; g.globalCompositeOperation = "source-over"; for (let i = 0; i < 260; i++) { g.fillStyle = base; g.globalAlpha = .5; g.fillRect(br() * W, sp + (br() - .5) * sh, 1 + br() * 5, 1 + br() * 2); } g.globalAlpha = 1; }); };   // foil worn away in specks
  const spineMaps = ["DATABASES", "STATISTICS", "ALGORITHMS", "DISCRETE MATH", "CALCULUS", "NETWORKS"].map((name, i) => paint(512, 512, (g, w, h) => { cloth(g, w, h, "#d2d2d2"); g.fillStyle = "#ffffff"; [[.06, 9], [.09, 4], [.9, 4], [.93, 9]].forEach(([x, t]) => g.fillRect(w * x, 0, t, h)); if (i % 2) { g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(w * .16, 0, w * .62, h); }
    g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle"; g.save(); g.translate(w * .47, h / 2); g.scale(1, 1.5); g.font = "700 46px Georgia, serif"; g.fillText(name, 0, 2, w * .56); g.restore(); }));
  const shelfBooks = bookCols.map((m, i) => { const [, a, b] = palette.find(q => q[0] === m.color), M = std("#fff", "#fff", { map: spineMaps[i], bumpMap: spineMaps[i], bumpScale: .8, roughness: .85, side: DoubleSide }), q = palette[palette.length - 1]; q[1] = a.clone().multiplyScalar(1.25); q[2] = b.clone().multiplyScalar(1.2); return M; });
  const shelfM = std("#3a2616", "#b98d5f");
  [[-5, 2.0], [-5, 3.15], [5.25, 2.5]].forEach(([x, y]) => { add(new BoxGeometry(2, .07, .5), shelfM, x, y, WZ + .35, room);
    for (let bx = x - .85; bx < x + .75;) { const w = .09 + rnd() * .09, h = .5 + rnd() * .28; if (rnd() < .86) { const m = shelfBooks[Math.floor(rnd() * 6)], o = add(bookCase(h, w * .94, .34), m, bx, y + .035 + h / 2, WZ + .35, room), g = add(bookPages(h, w * .94, .34), pageM, 0, 0, 0, o); o.rotation.z = -Math.PI / 2; g.castShadow = false; } bx += w; } });

  /* ---------- middle: the desk and what's on it ---------- */
  /* the desk top: solid boards joined side by side. Each board is "sawn" from its own log: rings measured from the heart of the tree, so where the cut
     runs close to it they open into long arches. Knots push the rings aside; fibres and open pores run along the board.
     Two pictures: colour, and relief (red = height, green = how matt). Both repeat without a seam, lengthways and across */
  for (let i = 0; i < 1820; i++) rnd();                                                                                        // keeps the room's dice as they were
  const [woodMap, woodRelief] = (() => {
    let ws = 77; const wr = () => { ws = ws * 16807 % 2147483647; return ws / 2147483647; };
    const Q = Math.min(innerWidth, innerHeight) < 600 ? .5 : 1, N = 2048 * Q, M = 1024 * Q, TAU = Math.PI * 2, cv2 = () => { const c = document.createElement("canvas"); c.width = N; c.height = M; return c; }, a = cv2(), b = cv2(), ga = a.getContext("2d"), gb = b.getContext("2d"), ia = ga.createImageData(N, M), ib = gb.createImageData(N, M);
    const wave = (amps) => { const o = new Float32Array(N), q = amps.map(([k, m]) => [k, m * (.6 + wr() * .8), wr() * TAU]); for (let x = 0; x < N; x++) for (const [k, m, f] of q) o[x] += Math.sin(x / N * TAU * k + f) * m; return o; };
    const streak = cells => { const t = new Float32Array(cells * M); for (let i = 0; i < t.length; i++) t[i] = wr(); return (x, y) => { const f = x / N * cells, i = f | 0, k = f - i, o = y * cells; return t[o + i] * (1 - k) + t[o + (i + 1) % cells] * k; }; };
    const long = streak(14), fine = streak(90), late = Float32Array.from({ length: 256 }, wr), edges = [0, 188, 402, 590, 816, 1024].map(e => e * Q);
    for (let n = 0; n < edges.length - 1; n++) {
      const y0 = edges[n], h = edges[n + 1] - y0, mid = .3 + wr() * .4, cut = wave([[1, .16], [2, .12], [3, .05]]), bend = wave([[1, .07], [2, .04], [5, .012]]), shake = wave([[9, .006], [17, .004], [31, .002]]), off = .16 + wr() * .3, rings = 15 + wr() * 7, tone = .88 + wr() * .2, warm = (wr() - .5) * .07, first = Math.floor(wr() * 200);
      const knot = n % 2 ? { x: (n === 1 ? .2 : .73) * N, y: y0 + h * (.35 + wr() * .3), r: (15 + wr() * 7) * Q } : null;
      for (let y = y0; y < y0 + h; y++) { const t = (y - y0) / h, gap = Math.min(y - y0, y0 + h - 1 - y);
        for (let x = 0; x < N; x++) {
          const L = long(x, y), F = fine(x, y), dy = t - mid + bend[x], dz = off + cut[x]; let d = Math.sqrt(dy * dy * 1.3 + dz * dz) + shake[x] * (1 + t) + (L - .5) * .012, heart = 0;
          if (knot) { const kx = (x - knot.x) / 2.6, ky = y - knot.y, q = (kx * kx + ky * ky) / (knot.r * knot.r); if (q < 24) { d += .42 * Math.exp(-q * .42); heart = Math.exp(-q * q * 1.5); } }
          const v = d * rings, w = Math.floor(v), f = v - w, dark = f * f * (f < .9 ? 1 : (1 - f) * 10) * (.45 + .55 * late[(w + first) & 255]);     // pale spring wood darkens slowly into summer wood, then stops short
          let k = .08 + dark * .8 + (L - .5) * .2 + (F - .5) * .1 + heart * .75; k = k < 0 ? 0 : k > 1 ? 1 : k;
          const seam = gap < 1 ? .34 : gap < 3 ? .8 : 1, lum = tone * seam * 255, i = (y * N + x) * 4;
          ia.data[i] = lum * (1.02 - k * .5 + warm); ia.data[i + 1] = lum * (.96 - k * .6); ia.data[i + 2] = lum * (.88 - k * .66 - warm); ia.data[i + 3] = 255;
          ib.data[i] = 150 + dark * 36 + (F - .5) * 16 + (L - .5) * 14 - (gap < 1 ? 130 : gap < 3 ? 45 : 0); ib.data[i + 1] = 138 + (F - .5) * 22 + (L - .5) * 44 - dark * 26 + (gap < 2 ? 80 : 0); ib.data[i + 3] = 255;
        } }
    }
    ga.putImageData(ia, 0, 0); gb.putImageData(ib, 0, 0);
    // open pores: thousands of short dark nicks along the grain, sunk into the surface
    for (let i = 0; i < 9000; i++) { const x = wr() * N, y = wr() * M, l = (5 + wr() * wr() * 46) * Q, t = .7 + wr() * .9; ga.fillStyle = `rgba(48,24,10,${.14 + wr() * .34})`; ga.fillRect(x, y, l, t); gb.fillStyle = `rgba(90,190,0,${.15 + wr() * .3})`; gb.fillRect(x, y, l, t); }
    return [a, b].map((c, i) => { const t = new CanvasTexture(c); if (!i) t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = 1000; t.anisotropy = 16; return t; });                 // 1000 = RepeatWrapping
  })();
  const WOOD = 6.5, deskGeo = new RoundedBoxGeometry(13, .16, 1, 3, .03);
  const desk = add(deskGeo, std("#83552f", "#e6b48f", { map: woodMap, bumpMap: woodRelief, bumpScale: 1.2, roughnessMap: woodRelief, roughness: 1 }), 0, -.08, 0);
  // the picture keeps its true size whatever the desk's depth, and runs on over the front edge
  const fitWood = depth => { const p = deskGeo.attributes.position, uv = deskGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / WOOD + .5, -(p.getZ(i) * depth + (.08 - p.getY(i))) / (WOOD / 2) + .5); uv.needsUpdate = true; };
  /* the window itself: stained timber, joined at the corners like a real one. Every part is an outline ([distance in from the edge, height off the
     wall, how much light reaches it]) carried round a rectangle; the darker values sit in the creases, where dust and shadow would */
  { const lerpAt = (a, b, k) => a.map((v, i) => mixN(v, b[i], k)), boards = [.908, .712, .516, .313, .101]; let piece = 0;
    const around = (l, r, b, t, runs) => runs.flatMap(run => [0, 1, 2, 3].map(side => { const grain = boards[(piece + side * 2) % 5], start = side * .37 + piece * .23; let across = 0;
      const at = (q, k) => { const c = [[l + q[0], b + q[0]], [r - q[0], b + q[0]], [r - q[0], t - q[0]], [l + q[0], t - q[0]]]; return lerpAt(c[side], c[(side + 1) % 4], k); };
      return run.map((q, n) => { if (n) across += Math.hypot(q[0] - run[n - 1][0], q[1] - run[n - 1][1]); return [0, 1].map(k => { const [x, y] = at(q, k); return [x, y, WZ + q[1], (side % 2 ? y : x) / 7 + start, grain + q[0] * .2 + across * .05, q[2], q[3] ?? 1]; }); }); }));
    const build = (quads, m, size = 3) => { const g = mesh3(quads), C = quads.flat(2).flatMap(p => size === 4 ? [p[5], p[5], p[5], p[6]] : [p[5], p[5], p[5]]); g.setAttribute("color", new BufferAttribute(new Float32Array(C), size)); return add(g, m, 0, 0, 0, room); };
    const timber = std("#6f4a30", "#a07c62", { map: woodMap, bumpMap: woodRelief, bumpScale: .6, roughnessMap: woodRelief, roughness: .95, vertexColors: true, side: DoubleSide }), rubber = std("#0b0f0d", "#23282a", { roughness: .9 }), core = std("#2a1a10", "#5d3f28");
    // trim around the opening: outer edge, rounded shoulder, flat face, a small hollow, inner lip, and the depth of the opening behind it
    const parts = around(WIN.l, WIN.r, WIN.b, WIN.t, [[[-.18, .08, .45], [-.18, .135, .85]], [[-.18, .135, .85], [-.176, .15, 1], [-.166, .16, 1.08], [-.15, .164, 1.05]], [[-.15, .164, 1.05], [-.062, .164, 1]], [[-.062, .164, .95], [-.058, .148, .5], [-.046, .139, .6], [-.032, .143, .85], [-.026, .15, 1]], [[-.026, .15, 1.05], [-.004, .15, 1]], [[-.004, .15, .95], [.003, .14, .8], [.003, .05, .5], [.003, 0, .28]]]);
    // three panes, each in its own frame with a bevel down to the glass, and a dark rubber seal
    const w = (WIN.r - WIN.l) / 3, seal = [];
    for (let i = 0; i < 3; i++) { piece = i + 1; const l = WIN.l + w * i, r = l + w, e = .006;
      parts.push(...around(l, r, WIN.b, WIN.t, [[[e, 0, .3], [e, .052, .7]], [[e, .052, .8], [e + .004, .059, 1.05], [e + .01, .061, 1.05]], [[e + .01, .061, 1.05], [.041, .061, 1]], [[.041, .061, .95], [.05, .046, .72], [.052, .03, .5]]]));
      seal.push(...around(l, r, WIN.b, WIN.t, [[[.052, .03, 1], [.059, .023, 1]]])); }
    build(parts, timber); build(seal, rubber).castShadow = false;
    // the outer half of the frame, seen through the glass, and what is behind the gaps between the panes
    const bar = (l, r, b, t) => add(new BoxGeometry(r - l, t - b, .1), core, (l + r) / 2, (b + t) / 2, WZ - .045, room);
    [0, 1, 2, 3].forEach(i => { const x = WIN.l + w * i; bar(Math.max(WIN.l, x - .05), Math.min(WIN.r, x + .05), WIN.b, WIN.t); }); bar(WIN.l, WIN.r, WIN.b, WIN.b + .05); [1, 2].forEach(i => add(new BoxGeometry(.03, WIN.t - WIN.b, .05), rubber, WIN.l + w * i, (WIN.b + WIN.t) / 2, WZ + .015, room)); bar(WIN.l, WIN.r, WIN.t - .05, WIN.t);
    // the sill: one thick board with a rounded nose, on a plain strip fixed to the wall
    const plank = (l, r, b, t, z0, z1, round, row, k) => { const g = new RoundedBoxGeometry(r - l, t - b, z1 - z0, 4, round), p = g.attributes.position, n = g.attributes.normal, C = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { g.attributes.uv.setXY(i, p.getX(i) / 7, boards[row] + (p.getZ(i) - p.getY(i)) * .24); C.fill(k * (.72 + .33 * clamp01(n.getY(i) + .45 * n.getZ(i))), i * 3, i * 3 + 3); } g.setAttribute("color", new BufferAttribute(C, 3)); return add(g, timber, (l + r) / 2, (b + t) / 2, WZ + (z0 + z1) / 2, room); };
    plank(WIN.l - .28, WIN.r + .28, WIN.b - .075, WIN.b + .02, .0, .4, .03, 1, 1); plank(WIN.l - .2, WIN.r + .2, WIN.b - .23, WIN.b - .07, .06, .125, .012, 3, .82);
    // soft shade the woodwork leaves on the wall
    const shade = new MeshBasicMaterial({ color: "#0c1410", transparent: true, depthWrite: false, vertexColors: true, side: DoubleSide }), soft = (l, r, b, t, run) => { const o = build(around(l, r, b, t, [run.map(([d, a]) => [-d, .083, 1, a])]), shade, 4); o.castShadow = o.receiveShadow = false; };
    soft(WIN.l - .17, WIN.r + .17, WIN.b - .1, WIN.t + .17, [[0, .42], [.03, .27], [.08, .12], [.16, .035], [.26, 0]]); soft(WIN.l - .2, WIN.r + .2, WIN.b - .22, WIN.b, [[0, .4], [.04, .24], [.1, .1], [.2, .03], [.32, 0]]);
    // a brass handle on each side pane
    const brass = std("#d0a55c", "#e2bd78", { roughness: .3, metalness: .55 });
    [1, 2].forEach(i => { const x = WIN.l + w * i + (i === 1 ? -1 : 1) * .026, h = (y, sx, sy, sz, z, e) => add(new RoundedBoxGeometry(sx, sy, sz, 3, e), brass, x, y, WZ + z, room); h(2.72, .032, .16, .014, .067, .006); h(2.75, .022, .022, .05, .09, .008); h(2.685, .026, .17, .018, .118, .008); });
  }
  const black = std("#141a17", "#2c3430", { roughness: .45, metalness: .3 }), metal = std("#87938c", "#c3ccc6", { roughness: .3, metalness: .75 });

  // monitor
  const SCR = { w: 3.04, h: 1.72, y: 1.38 }, mon = new Group(); scene.add(mon);
  add(new RoundedBoxGeometry(SCR.w + .14, SCR.h + .16, .12, 4, .05), black, 0, SCR.y - .01, -.065, mon);
  add(new BoxGeometry(.24, .7, .08), black, 0, .4, -.2, mon); add(new RoundedBoxGeometry(1, .045, .56, 3, .02), black, 0, .023, -.12, mon);
  const sc = document.createElement("canvas"), sx = sc.getContext("2d"); sc.width = 2048; sc.height = 1159;
  const scrTex = new CanvasTexture(sc); scrTex.colorSpace = SRGBColorSpace; scrTex.anisotropy = 8;
  const screen = add(new PlaneGeometry(SCR.w, SCR.h), new MeshBasicMaterial({ map: scrTex, toneMapped: false }), 0, SCR.y, .002, mon, false);

  /* keyboard: a compact 60% board. Metal frame, sculpted two-tone keycaps with printed legends, orange Esc. All the caps
     are one mesh, coloured by one picture laid over the whole board; `press` (0 to 1 per key) sinks them in the shader */
  const kb = new Group(); scene.add(kb);
  const U = .13, KEYS = [], ROWS = [
    "Esc:1:e 1:1:a:! 2:1:a:@ 3:1:a:# 4:1:a:$ 5:1:a:% 6:1:a:^ 7:1:a:& 8:1:a:* 9:1:a:( 0:1:a:) -:1:a:_ =:1:a:+ backspace:2:m",
    "tab:1.5:m Q W E R T Y U I O P [:1:a:{ ]:1:a:} \\:1.5:m:|",
    "caps_lock:1.75:m A S D F G H J K L ;:1:a::: ':1:a:\" enter:2.25:m",
    "shift:2.25:m Z X C V B N M ,:1:a:< .:1:a:> /:1:a:? shift:2.75:m",
    "control:1.25:m option:1.25:m command:1.25:m _:6.25:s command:1.25:m fn1:1.25:m fn2:1.25:m control:1.25:m"];
  ROWS.forEach((row, r) => { let x = 0; for (const k of row.split(" ")) { const m = k.match(/^(.[^:]*):([\d.]+):(\w)(?::(.+))?$/) || [0, k, "1", "a"], w = +m[2]; KEYS.push({ t: m[1].replace("_", " "), w, kind: m[3], up: m[4], x, r }); x += w; } });
  const capTex = (() => { const c = document.createElement("canvas"), q = 136; c.width = 15 * q; c.height = 5 * q; const g = c.getContext("2d");
    for (const k of KEYS) { const x = k.x * q, y = k.r * q; g.fillStyle = { a: "#3a3d43", m: "#6d727a", s: "#3a3d43", e: "#f4551d" }[k.kind]; g.fillRect(x, y, k.w * q, q);
      g.textAlign = "center"; g.fillStyle = k.kind === "e" ? "#ffe3d6" : "#e4e7ea"; const cx = x + k.w * q / 2;
      if (k.kind === "a") { g.font = "600 38px Helvetica, Arial, sans-serif"; if (k.up) { g.font = "600 29px Helvetica, Arial, sans-serif"; g.fillText(k.up, cx - 15, y + 52); g.fillText(k.t, cx - 15, y + 86); if (k.r === 0) { g.fillStyle = "#58a6e8"; g.font = "600 21px Helvetica, Arial, sans-serif"; g.fillText("F" + Math.round(k.x), cx + 20, y + 84); } } else g.fillText(k.t, cx, y + 70); }
      else if (k.kind !== "s") { g.font = "500 25px Helvetica, Arial, sans-serif"; g.fillText(k.t, cx, y + 68); } }
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 16; return t; })();
  const PRESS = { value: new Float32Array(KEYS.length) }, press = PRESS.value;
  const capM = std("#ffffff", "#ffffff", { map: capTex, roughness: .52 });
  capM.onBeforeCompile = sh => { sh.uniforms.uPress = PRESS; sh.vertexShader = `attribute float key; uniform float uPress[${KEYS.length}];\n` + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed.y -= uPress[int(key + .5)] * .03;"); };
  { // each cap: rounded outline rising in rings, leaning in towards a smaller, softly dished top
    const P = [], UVs = [], K = [], I = [], C = 6, n = C * 4, high = [.124, .112, .105, .103, .103], lean = [-.24, -.19, -.13, -.09, -.09];
    KEYS.forEach((k, id) => { const at = P.length / 3, cx = (k.x + k.w / 2 - 7.5) * U, cz = (k.r - 2) * U, hw = k.w * U / 2 - .0035, hd = U / 2 - .0035, H = high[k.r], space = k.kind === "s";
      // [height, how far in from the base, corner radius, share of the way to the middle]
      const rings = [[0, 0, .012, 0], [.45, .006, .014, 0], [.88, .0135, .018, 0], [.965, .0165, .019, 0], [1, .022, .02, 0], [1, .022, .02, .3], [1, .022, .02, .62], [1, .022, .02, .999]];
      for (const [h, inset, rad, mid] of rings) { const w = hw - inset, d = hd - inset * .85, back = -.006 * h;
        for (let i = 0; i < n; i++) { const q = Math.floor(i / C), a = (q + (i % C) / (C - 1)) * Math.PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sz = q < 2 ? 1 : -1;
          const x = (sx * (w - rad) + Math.cos(a) * rad) * (1 - mid), z = (sz * (d - rad) + Math.sin(a) * rad) * (1 - mid);
          const top = h > .9 ? 1 : 0, dish = top * (space ? .006 * (1 - (z / d) ** 2) : -.0085 * (1 - Math.min(1, (x / w) ** 2)));
          P.push(cx + x, H * h + h * z * lean[k.r] + dish, cz + z + back); UVs.push((cx + x) / U / 15 + .5, .5 - (cz + z) / U / 5); K.push(id); } }
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = at + j * n + i, b = at + j * n + (i + 1) % n; I.push(a, a + n, b, b, a + n, b + n); } });
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(P), 3)).setAttribute("uv", new BufferAttribute(new Float32Array(UVs), 2)).setAttribute("key", new BufferAttribute(new Float32Array(K), 1)); g.setIndex(I); g.computeVertexNormals();
    const caps = add(g, capM, 0, .088, 0, kb); caps.frustumCulled = false; }
  const alu = std("#5a6678", "#465062", { roughness: .42, metalness: .3 }), FW = 15 * U + .05, FD = 5 * U + .05;
  add(new RoundedBoxGeometry(FW, .07, FD, 3, .012), alu, 0, .045, 0, kb);
  [-1, 1].forEach(k => { add(new RoundedBoxGeometry(FW + .024, .125, .02, 3, .007), alu, 0, .075, k * (FD / 2 + .002), kb); add(new RoundedBoxGeometry(.02, .125, FD, 3, .007), alu, k * (FW / 2 + .002), .075, 0, kb);
    [-.27, .27].forEach(z => add(new CylinderGeometry(.009, .009, .024, 12), black, k * (FW / 2 + .003), .075, z, kb).rotation.z = Math.PI / 2); });
  const plateM = new MeshBasicMaterial(); palette.push([plateM.color, new Color("#0f5a30"), new Color("#15181c")]); add(new BoxGeometry(15 * U + .02, .004, 5 * U + .02), plateM, 0, .084, 0, kb, false);   // light leaking out between the keys at night
  [-.3, .3].forEach(x => add(new BoxGeometry(.3, .05, .03), black, x * 2.4, .012, -FD / 2 + .06, kb)); kb.rotation.order = "YXZ"; kb.rotation.x = .11;
  // press the key for a character, as if someone typed it
  const tap = ch => { if (!ch) return; const c = ch === " " ? " " : ch.toUpperCase(), i = KEYS.findIndex(k => k.kind === "s" ? c === " " : k.t.toUpperCase() === c || k.up === c); if (i >= 0) press[i] = 1; };
/* mouse: an ergonomic gaming mouse, lofted from cross-sections along its length (t: 0 = front, 1 = back). Seams, side
     grips and the glowing initials are painted on; the wheel, side buttons and braided cable are separate pieces */
  const mouse = new Group(), ML = .8, MW = .225; scene.add(mouse);
  const curve = pts => t => { let i = 0; while (i < pts.length - 2 && t > pts[i + 1][0]) i++; const [t0, a] = pts[Math.max(0, i - 1)], [t1, b] = pts[i], [t2, c] = pts[i + 1], [t3, d] = pts[Math.min(pts.length - 1, i + 2)], w = t2 - t1, k = (t - t1) / w, m1 = (c - a) / (t2 - t0) * w, m2 = (d - b) / (t3 - t1) * w;
    return (2 * k ** 3 - 3 * k * k + 1) * b + (k ** 3 - 2 * k * k + k) * m1 + (3 * k * k - 2 * k ** 3) * c + (k ** 3 - k * k) * m2; };
  const wide = curve([[0, .84], [.07, .97], [.2, .92], [.36, .81], [.5, .82], [.66, .93], [.78, .95], [.88, .82], [.95, .58], [.985, .33], [1, .02]]), tallness = curve([[0, .085], [.08, .125], [.22, .155], [.4, .176], [.58, .182], [.72, .165], [.85, .122], [.94, .072], [.985, .034], [1, .004]]);
  const shellY = (x, t) => { const c = Math.min(1, Math.abs(x) / (MW * wide(t))) ** (1 / .72); return .012 + tallness(t) * Math.sqrt(Math.max(0, 1 - c * c)) ** .8; };
  const seam = t => MW * wide(t) * (.8 + .06 * Math.sin(t * 3.1)), mc = document.createElement("canvas"), me2 = document.createElement("canvas"); mc.width = me2.width = 512; mc.height = me2.height = 880;
  const mTex = new CanvasTexture(mc), mGlow = new CanvasTexture(me2); mTex.colorSpace = mGlow.colorSpace = SRGBColorSpace; mTex.anisotropy = mGlow.anisotropy = 16;
  const paintMouse = () => { const g = mc.getContext("2d"), e = me2.getContext("2d"), X = x => 256 + x / MW * 250, Y = t => t * 880;
    g.fillStyle = "#17191a"; g.fillRect(0, 0, 512, 880); g.fillStyle = "#2b2e30"; g.beginPath(); for (let i = 0; i <= 60; i++) g.lineTo(X(-seam(i / 60)), Y(i / 60)); for (let i = 60; i >= 0; i--) g.lineTo(X(seam(i / 60)), Y(i / 60)); g.fill();
    for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < .5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.09)"; g.fillRect(rnd() * 512, rnd() * 880, 2, 2); }   // fine matt grain
    g.strokeStyle = "#050606"; g.lineWidth = 5; [-1, 1].forEach(k => { g.beginPath(); for (let i = 0; i <= 60; i++) g.lineTo(X(k * seam(i / 60)), Y(i / 60)); g.stroke(); }); g.lineWidth = 4; g.beginPath(); g.moveTo(256, Y(.28)); g.lineTo(256, Y(.55)); g.stroke();
    g.fillStyle = "#040505"; g.beginPath(); g.roundRect ? g.roundRect(X(-.025), -20, X(.025) - X(-.025), Y(.27) + 20, 26) : g.rect(X(-.025), -20, X(.025) - X(-.025), Y(.27) + 20); g.fill();
    e.fillStyle = "#000"; e.fillRect(0, 0, 512, 880); e.textAlign = "center"; e.font = '700 132px "Chakra Petch", "Segoe UI", sans-serif'; e.shadowColor = "#2bff3c"; e.shadowBlur = 26; e.fillStyle = "#4dff45"; e.fillText("BY", 256, Y(.79)); e.shadowBlur = 0; e.fillText("BY", 256, Y(.79)); mTex.needsUpdate = mGlow.needsUpdate = true; };
  paintMouse();
  const bodyM = std("#ffffff", "#ffffff", { map: mTex, emissiveMap: mGlow, emissive: "#ffffff", roughness: .5, metalness: .12 });
  { const M = 56, Q = 44, P = [], V = [], I = []; for (let a = 0; a <= M; a++) { const t = 1 - Math.pow(1 - a / M, 1.35), w = MW * wide(t); for (let b = 0; b <= Q; b++) { const f = b / Q * Math.PI, c = Math.cos(f), x = -w * Math.sign(c) * Math.abs(c) ** .72, y = .012 + tallness(t) * Math.sin(f) ** .8;
        const nose = (1 - t) ** 5 * (.075 * (x / MW) ** 2 + .05 * Math.exp(-((x / .034) ** 4))); P.push(x, y, (t - .5) * ML + nose); V.push(.5 + x / MW * 250 / 512, 1 - t); } }
    for (let a = 0; a < M; a++) for (let b = 0; b < Q; b++) { const o = a * (Q + 1) + b; I.push(o, o + Q + 1, o + 1, o + 1, o + Q + 1, o + Q + 2); }
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(P), 3)).setAttribute("uv", new BufferAttribute(new Float32Array(V), 2)); g.setIndex(I); g.computeVertexNormals(); add(g, bodyM, 0, 0, 0, mouse); }
  const rubber = std("#1b1e1f", "#25292b", { roughness: .75, flatShading: true }), limeM = new MeshBasicMaterial({ color: "#2fb83a", toneMapped: false }), WT = .19, wheel = new Group(); wheel.position.set(0, shellY(0, WT) - .026, (WT - .5) * ML); mouse.add(wheel);
  add(new CylinderGeometry(.042, .042, .026, 22), rubber, 0, 0, 0, wheel).rotation.z = Math.PI / 2; [-1, 1].forEach(k => { add(new TorusGeometry(.0405, .0026, 8, 36), limeM, k * .0155, 0, 0, wheel, false).rotation.y = Math.PI / 2; });
  [[.37, .1], [.51, .115]].forEach(([t, l]) => { const b = add(new RoundedBoxGeometry(.018, .03, l, 3, .008), black, -MW * wide(t) * .985, tallness(t) * .6, (t - .5) * ML, mouse); b.rotation.y = t < .45 ? .13 : -.06; b.rotation.z = -.25; });
  const cordM = std("#141617", "#1e2224", { roughness: .95 });
  add(new CylinderGeometry(.014, .02, .07, 12), black, 0, .05, -ML / 2 - .01, mouse).rotation.x = -Math.PI / 2;
  add(new TubeGeometry(new CatmullRomCurve3([[0, .05, -.4], [-.01, .03, -.5], [-.09, .013, -.66], [-.23, .012, -.88], [-.25, .012, -1.2], [-.12, .012, -1.9]].map(a => new Vector3(...a))), 70, .0115, 8), cordM, 0, 0, 0, mouse);

  // mouse pad: dark woven cloth with rounded corners and a green stitched edge. A quarter of the keyboard rests on it
  const PAD = { w: 1.46, d: 1.1, h: .012 }, KBW = 15 * U + .09;
  const padTex = (() => { const c = document.createElement("canvas"); c.width = 1168; c.height = 880; const g = c.getContext("2d"); g.fillStyle = "#24292c"; g.fillRect(0, 0, 1168, 880);
    for (let y = 0; y < 880; y += 4) for (let x = (y / 4) % 2 * 4; x < 1168; x += 8) { g.fillStyle = `rgba(${rnd() < .5 ? "255,255,255" : "0,0,0"},${.03 + rnd() * .06})`; g.fillRect(x, y, 4, 4); }
    g.strokeStyle = "rgba(61,252,132,.10)"; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); for (let x = 0; x <= 1168; x += 16) g.lineTo(x, 560 + i * 34 + Math.sin(x * .006 + i * .22) * 70 + Math.sin(x * .013 + i * .5) * 20); g.stroke(); }   // faint contour lines
    g.lineWidth = 7; g.strokeStyle = "#1f8f4d"; g.setLineDash([11, 5]); g.beginPath(); g.roundRect ? g.roundRect(9, 9, 1150, 862, 48) : g.rect(9, 9, 1150, 862); g.stroke();
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 16; return t; })();
  const pad = (() => { const P = [0, PAD.h, 0], V = [.5, .5], I = [], n = 48, rad = .07; for (const y of [PAD.h, PAD.h, 0]) for (let i = 0; i < n; i++) { const q = Math.floor(i / 12), a = (q + (i % 12) / 11) * Math.PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sz = q < 2 ? 1 : -1, x = sx * (PAD.w / 2 - rad) + Math.cos(a) * rad, z = sz * (PAD.d / 2 - rad) + Math.sin(a) * rad; P.push(x, y, z); V.push(x / PAD.w + .5, .5 - z / PAD.d); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(0, 1 + j, 1 + i); const a = 1 + n + i, b = 1 + n + j; I.push(a, b, a + n, b, b + n, a + n); }
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(P), 3)).setAttribute("uv", new BufferAttribute(new Float32Array(V), 2)); g.setIndex(I); g.computeVertexNormals(); return add(g, std("#ffffff", "#ffffff", { map: padTex, roughness: .95 }), 0, 0, 0); })();

  // mug with steam
  const mug = new Group(); scene.add(mug);
  /* glazed stoneware. What makes it read as ceramic is the reflections, so it gets its own little surroundings to mirror:
     the city window behind it, a soft warm light to the left and a tall window to the right (one set for night, one for day) */
  const mirror = light => { const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d"), box = (u, v, w, h, col, blur) => { g.shadowColor = col; g.shadowBlur = blur; g.shadowOffsetX = 3000; g.fillStyle = col; g.fillRect((u - w / 2) * 1024 - 3000, (v - h / 2) * 512, w * 1024, h * 512); g.shadowOffsetX = 0; g.shadowBlur = 0; };
    const sky = g.createLinearGradient(0, 0, 0, 512); (light ? [[0, "#6f7a75"], [.5, "#39413d"], [.58, "#2b2a22"], [1, "#1c1a14"]] : [[0, "#141d19"], [.5, "#0a110e"], [.58, "#17110b"], [1, "#0c0805"]]).forEach(([k, col]) => sky.addColorStop(k, col)); g.fillStyle = sky; g.fillRect(0, 0, 1024, 512);
    box(.25, .36, .3, .2, light ? "#ffffff" : "#5b8c86", 10);
    [0, 1].forEach(a => [0, 1, 2].forEach(b => box(.888 + a * .043, .34 + b * .125, .036, .11, light ? "#ffffff" : "#ffe6c4", 9)));   // window, front left
    box(.6, .47, .022, .36, light ? "#e6efec" : "#93b5ae", 12); box(.75, .7, .5, .06, light ? "#4a463a" : "#2c1e13", 40); box(.5, .4, .05, .3, light ? "#cfd8d4" : "#38524c", 30);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.generateMipmaps = false; t.minFilter = 1006; return t; };
  // the glaze: a clear glossy layer over the colour. It mirrors those surroundings, more strongly towards the edges, as real glaze does
  const glossM = gain => shader(`varying vec3 vN, vP, vO; void main() { vO = position; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    `varying vec3 vN, vP, vO; uniform float uDay; uniform sampler2D uNight, uLight; ${HASH}
    vec3 room(vec3 r) { vec2 uv = vec2(atan(r.z, r.x) / 6.28318 + .5, asin(clamp(r.y, -1., 1.)) / 3.14159 + .5); return mix(texture2D(uNight, uv).rgb, texture2D(uLight, uv).rgb, uDay); }
    void main() { vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.) n = -n;
      vec2 q = vec2(atan(vO.z, vO.x) * 2.4, vO.y * 13.); n = normalize(n + .055 * vec3(ns(q + 3.) - .5, (ns(q * 1.3 + 9.) - .5) * .8, ns(q + 21.) - .5));   // hand-dipped glaze is never perfectly flat
      float f = .05 + .95 * pow(1. - clamp(dot(-v, n), 0., 1.), 5.); vec3 r = reflect(v, n), sheen = vec3(0.);
      for (int i = -3; i <= 3; i++) { float a = float(i) * .13; sheen += room(normalize(r + vec3(a, a * .35, -a * .6))) + room(normalize(r + vec3(a * .5, -a, a * .3))); }
      vec3 c = (room(r) * .72 + sheen / 14. * .75) * min(f * ${gain.toFixed(2)}, .75); gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`, { uNight: { value: mirrors[0] }, uLight: { value: mirrors[1] } }, { blending: AdditiveBlending, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const mirrors = [mirror(false), mirror(true)], shiny = (o, gain) => { const m = add(o.geometry, glossM(gain), o.position.x, o.position.y, o.position.z, mug, false); m.rotation.copy(o.rotation); m.renderOrder = 2; return o; };
  // green glaze: slightly uneven, darker where it pools at the foot, thin and pale along the rim
  const greenMap = paint(512, 512, (g, w, h) => { g.fillStyle = "#133d29"; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const x0 = rnd() * w, y = rnd() * h, r = 14 + rnd() * 60, c = rnd() < .5 ? "10,36,24" : "34,84,58"; for (const x of [x0 - w, x0, x0 + w]) { const a = g.createRadialGradient(x, y, 0, x, y, r); a.addColorStop(0, `rgba(${c},.08)`); a.addColorStop(1, `rgba(${c},0)`); g.fillStyle = a; g.fillRect(x - r, y - r, r * 2, r * 2); } }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rnd() < .6 ? "8,30,20" : "120,170,140"},${.08 + rnd() * .2})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd(), 1 + rnd()); }
    const e = g.createLinearGradient(0, 0, 0, h); [[0, "rgba(176,205,184,.95)"], [.018, "rgba(150,188,162,.85)"], [.045, "rgba(70,130,94,.35)"], [.09, "rgba(0,0,0,0)"], [.8, "rgba(0,0,0,0)"], [.912, "rgba(4,20,13,.75)"], [.918, "#8d7658"], [1, "#a68c69"]].forEach(([k, c]) => e.addColorStop(k, c)); g.fillStyle = e; g.fillRect(0, 0, w, h); });
  const creamMap = paint(256, 256, (g, w, h) => { const e = g.createLinearGradient(0, 0, 0, h); e.addColorStop(0, "#cfdccd"); e.addColorStop(.05, "#efe9da"); e.addColorStop(1, "#d8cdb6"); g.fillStyle = e; g.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(120,95,60,${rnd() * .16})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); } });
  // milky tea: darker towards the wall, with a broken ring of small bubbles
  const teaMap = paint(512, 512, g => { const e = g.createRadialGradient(256, 256, 0, 256, 256, 256); [[0, "#b98a66"], [.75, "#b08059"], [.93, "#966642"], [1, "#7d5232"]].forEach(([k, c]) => e.addColorStop(k, c)); g.fillStyle = e; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 430; i++) { const a = rnd() * 6.283, clump = .5 + .5 * Math.sin(a * 3 + 1) * Math.sin(a * 5), d = 250 - rnd() * rnd() * (12 + 46 * clump), r = 1.5 + rnd() * rnd() * 8, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d; g.fillStyle = "rgba(226,196,160,.35)"; g.strokeStyle = "rgba(240,218,188,.8)"; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = "rgba(255,250,240,.9)"; g.beginPath(); g.arc(x - r * .35, y - r * .35, r * .22, 0, 7); g.fill(); } });
  // an outline as evenly spaced points, so the glaze pictures aren't stretched
  const even = (pts, n) => { const c = new CatmullRomCurve3(pts.map(([x, y]) => new Vector3(x, y, 0)), false, "centripetal"); return Array.from({ length: n }, (_, i) => { const q = c.getPointAt(i / (n - 1)); return new Vector2(Math.max(0, q.x), q.y); }); };
  const greenM = std("#ffffff", "#ffffff", { map: greenMap, roughness: .42 }), creamM = std("#ffffff", "#f4efe4", { map: creamMap, roughness: .4 });
  const cup = add(new LatheGeometry(even([[.158, 0], [.172, .003], [.183, .014], [.189, .035], [.192, .1], [.193, .22], [.193, .34], [.193, .42], [.194, .436], [.191, .446], [.186, .449]], 48), 72), greenM, 0, 0, 0, mug); cup.rotation.y = Math.PI / 2; shiny(cup, 4.6);   // turned so the seam hides behind the handle
  const inside = add(new LatheGeometry(even([[.1, .03], [.16, .045], [.174, .09], [.177, .2], [.177, .34], [.178, .42], [.1805, .441], [.186, .449]], 32), 72), creamM, 0, 0, 0, mug); creamM.side = DoubleSide; inside.castShadow = false; inside.rotation.y = Math.PI / 2; shiny(inside, 1.6);
  { const c = new CatmullRomCurve3([[.18, .362], [.225, .374], [.29, .366], [.333, .318], [.343, .245], [.327, .168], [.28, .112], [.222, .094], [.18, .098]].map(([x, y]) => new Vector3(x, y, 0))), seg = 72, g = new TubeGeometry(c, seg, .0235, 20), a = g.attributes.position;
    for (let i = 0; i <= seg; i++) { const q = c.getPointAt(i / seg), t = i / seg, f = 1 + .75 * (Math.exp(-((t / .075) ** 2)) + Math.exp(-(((1 - t) / .075) ** 2))); for (let k = 0; k <= 20; k++) { const o = i * 21 + k; a.setXYZ(o, q.x + (a.getX(o) - q.x) * f * .86, q.y + (a.getY(o) - q.y) * f * .86, a.getZ(o) * f * 1.4); } } g.computeVertexNormals();
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .8, .25 + uv.getY(i) * .4); shiny(add(g, greenM, 0, 0, 0, mug), 4.6); }
  { const tea = add(new CylinderGeometry(.1775, .1775, .004, 64), std("#b98a6c", "#96694c", { map: teaMap, roughness: .85 }), 0, .398, 0, mug, false); tea.receiveShadow = true; shiny(tea, .14); }
  const steam = add(new PlaneGeometry(.5, .95), shader(UV, `varying vec2 vUv; uniform float uT, uDay; ${HASH}
    void main() { vec2 p = vUv; float x = p.x - .5 + (ns(vec2(p.y * 2.6 - uT * .45, 2.)) - .5) * .5 * p.y; float n = fbm(vec2(x * 7., p.y * 3. - uT * .55));
      float a = smoothstep(.34, .0, abs(x)) * smoothstep(.0, .12, p.y) * smoothstep(1., .3, p.y) * smoothstep(.32, .75, n); gl_FragColor = vec4(vec3(1., .96, .9), a * mix(.34, .3, uDay)); }`), 0, .86, 0, mug, false);
  steam.renderOrder = 5;

  // lamp
  const lamp = new Group(); scene.add(lamp);
  /* metal: a dark base with a coloured mirror layer over it, showing a studio-like room (bright strips, dark horizon, warm
     desk below). `brush` adds the fine turned lines of brushed metal, which smear the reflections sideways */
  const studio = light => { const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d"), l = g.createLinearGradient(0, 0, 0, 512);
    (light ? [[0, "#a9b3ae"], [.3, "#6d7772"], [.47, "#39413d"], [.52, "#141816"], [.6, "#7a6546"], [1, "#3d3020"]] : [[0, "#5d6f69"], [.3, "#2c3a35"], [.47, "#16201c"], [.52, "#070a08"], [.6, "#7a4a26"], [1, "#2c1a0e"]]).forEach(([k, col]) => l.addColorStop(k, col)); g.fillStyle = l; g.fillRect(0, 0, 1024, 512);
    const strip = (u, w, y0, y1, col, blur) => [0, 1024, -1024].forEach(d => { g.shadowColor = col; g.shadowBlur = blur; g.shadowOffsetX = 4000; g.fillStyle = col; g.fillRect((u - w / 2) * 1024 - 4000 + d, y0 * 512, w * 1024, (y1 - y0) * 512); }); 
    strip(.93, .05, .1, .85, light ? "#ffffff" : "#fff0d6", 20); strip(.64, .07, .14, .8, light ? "#ffffff" : "#bcd9d2", 16); strip(.25, .3, .2, .46, light ? "#ffffff" : "#7fb3ab", 14); strip(.45, .03, .2, .8, light ? "#ffffff" : "#e9a866", 14);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.generateMipmaps = false; t.minFilter = 1006; return t; }, studios = [studio(false), studio(true)];
  const metallic = (o, tint, gain, brush = 0) => { const m = add(o.geometry, shader(`varying vec3 vN, vP, vO; void main() { vO = position; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    `varying vec3 vN, vP, vO; uniform float uDay, uGain, uBrush; uniform vec3 uTint; uniform sampler2D uNight, uLight; ${HASH}
    vec3 room(vec3 r) { vec2 uv = vec2(atan(r.z, r.x) / 6.28318 + .5, asin(clamp(r.y, -1., 1.)) / 3.14159 + .5); return mix(texture2D(uNight, uv).rgb, texture2D(uLight, uv).rgb, uDay); }
    void main() { vec3 v = normalize(vP - cameraPosition), n = normalize(vN); float f = pow(1. - clamp(dot(-v, n), 0., 1.), 5.), line = ns(vec2(vO.y * 520., atan(vO.z, vO.x) * 2.5)) - .5; n = normalize(n + vec3(0., line * uBrush, 0.)); vec3 r = reflect(v, n), c = vec3(0.);
      for (int i = -2; i <= 2; i++) c += room(normalize(r + vec3(0., float(i) * uBrush * .55, 0.))); c = c / 5. * mix(uTint, vec3(1.), f * .8) * uGain * mix(1., .62, uDay) * (1. + line * uBrush * 2.2);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`, { uNight: { value: studios[0] }, uLight: { value: studios[1] }, uTint: { value: new Color(tint) }, uGain: { value: gain }, uBrush: { value: brush } }, { blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 0, 0, 0, o, false); m.renderOrder = 2; return o; };
  const GREENM = "#2fbf74", STEEL = "#dfe6e2", lampM = std("#0b3320", "#06301b", { roughness: .5 }), steelM = std("#2a302d", "#2b302e", { roughness: .4 }), green = o => metallic(o, GREENM, .95, .16), chrome = o => metallic(o, STEEL, .95);
  const rod = (a, b, r) => { const d = new Vector3().subVectors(b, a), o = add(new CylinderGeometry(r, r, d.length(), 20), steelM, 0, 0, 0, lamp); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()); chrome(o); };
  const J = [new Vector3(0, .05, 0), new Vector3(-.42, 1.2, 0), new Vector3(.3, 2.12, .1)];
  green(add(new LatheGeometry(even([[.335, 0], [.34, .014], [.334, .034], [.31, .048], [.2, .057], [.075, .066], [.05, .085], [.042, .12], [.0, .124]], 48), 72), lampM, 0, 0, 0, lamp)); rod(J[0], J[1], .021); rod(J[1], J[2], .021);
  chrome(add(new SphereGeometry(.046, 24, 18), steelM, -.42, 1.2, 0, lamp)); { const k = add(new CylinderGeometry(.034, .034, .13, 24), steelM, -.42, 1.2, 0, lamp); k.rotation.x = Math.PI / 2; chrome(k); }   // elbow and its thumbscrew
  const stand = [...lamp.children].filter(o => o.position.x < .3 && o.position.y < .7);       // base and lower arm: out of the way on phones
  const head = new Group(); head.position.copy(J[2]); head.rotation.z = .42; lamp.add(head);
  const innerM = new MeshBasicMaterial({ toneMapped: false });
  // the shade: a spun metal bell with a rolled rim, pale inside
  const bell = [[.316, -.282], [.319, -.274], [.313, -.262], [.297, -.225], [.262, -.155], [.212, -.085], [.158, -.025], [.118, .02], [.1, .06], [.094, .115], [.078, .15], [.04, .168], [0, .172]];
  green(add(new LatheGeometry(even(bell, 72), 80), lampM, 0, 0, 0, head, false));
  add(new LatheGeometry(even(bell.slice(0, 10).map(([x, y]) => [x - .006, y - .002]).reverse(), 40), 64), innerM, 0, 0, 0, head, false);
  chrome(add(new CylinderGeometry(.022, .026, .05, 20), steelM, 0, .185, 0, head, false));
  const bulbM = new MeshBasicMaterial({ color: "#ffdf9e", toneMapped: false }); add(new SphereGeometry(.12, 16, 12), bulbM, 0, -.17, 0, head, false);
  const beam = add(new ConeGeometry(1.15, 2.1, 40, 1, true), shader(UV, `varying vec2 vUv; uniform float uDay, uShow; void main() { gl_FragColor = vec4(1., .78, .42, pow(vUv.y, 2.6) * .045 * uShow * (1. - uDay)); }`, { uShow: { value: 1 } }, { blending: AdditiveBlending, side: DoubleSide }), 0, -1.25, 0, head, false);
  beam.renderOrder = 4;

  /* the pull chain: brass beads on a rope of linked points (Verlet integration), with a heavy ball at the end. It hangs, swings
     and can be held and dragged. Pulling it down draws out a little spring-loaded slack in the switch; far enough, and the switch clicks */
  const HOOK = new Vector3(-.03, -.225, .245), brass = std("#b98838", "#a37a36", { roughness: .32 });
  { const c = add(new CylinderGeometry(.02, .026, .05, 16), brass, HOOK.x, HOOK.y, HOOK.z, head, false); c.rotation.z = -.42; }
  const LINKS = 16, BEADS = 30, rope = { x: 0, y: 0, z: 0, L: .74, S: 1, feed: 0, px: new Float32Array(LINKS + 1), py: new Float32Array(LINKS + 1), ox: new Float32Array(LINKS + 1), oy: new Float32Array(LINKS + 1), held: null, down: false, tug: -1, from: [0, 0], armed: true };
  const beads = new InstancedMesh(new SphereGeometry(.0125, 10, 8), brass, BEADS), beadAt = new Object3D(), knob = new Group(); beads.frustumCulled = false; scene.add(beads, knob);
  { const pts = even([[0, .05], [.012, .048], [.014, .036], [.03, .026], [.04, .006], [.041, -.012], [.034, -.03], [.018, -.041], [0, -.044]], 30), o = add(new LatheGeometry(pts, 28), brass, 0, 0, 0, knob, false); metallic(o, "#c78f42", .42); }
  const hang = () => { for (let i = 0; i <= LINKS; i++) { rope.px[i] = rope.ox[i] = rope.x; rope.py[i] = rope.oy[i] = rope.y - rope.L * i / LINKS; } rope.feed = 0; };
  const swing = (dt, t) => {
    const R = rope, FEED = .13 * R.S, H = 1 / 240, n = Math.min(12, Math.max(1, Math.round(dt / H))), { px, py, ox, oy } = R, G = 34;
    for (let q = 0; q < n; q++) {
      let to = R.held;
      if (R.tug >= 0) { R.tug += H; const k = smooth(R.tug / .16); to = [mixN(R.from[0], R.x + .08 * R.S, k), mixN(R.from[1], R.y - R.L - FEED, k)]; if (R.tug > .21) { R.tug = -1; to = null; } }   // the keyboard: one quick tug
      if (to) { let dx = to[0] - R.x, dy = Math.min(to[1] - R.y, -.02), d = Math.hypot(dx, dy); const max = R.L + FEED; if (d > max) { dx *= max / d; dy *= max / d; d = max; } to = [R.x + dx, R.y + dy]; R.feed = Math.max(0, d - R.L); }
      else R.feed *= Math.exp(-H * 38);                                                                                   // the switch's spring pulls the slack back in
      if (R.feed > FEED * .8 && R.armed && (R.tug >= 0 || R.held && R.down)) { R.armed = false; window.__toggleTheme(); }            // once per pull
      const wind = Math.sin(t * 1.3) * .35 + Math.sin(t * .47 + 1) * .3 + (touch ? mx * 9 : 0);                            // a breath of air; phones: the way the phone leans
      for (let i = 1; i <= LINKS; i++) { const vx = (px[i] - ox[i]) * .9978, vy = (py[i] - oy[i]) * .9978; ox[i] = px[i]; oy[i] = py[i]; px[i] += vx + wind * H * H; py[i] += vy - G * H * H; }
      px[0] = R.x; py[0] = R.y; const len = (R.L + R.feed) / LINKS;
      for (let k = 0; k < 18; k++) { if (to) { px[LINKS] = to[0]; py[LINKS] = to[1]; }
        for (let i = 0; i < LINKS; i++) { const dx = px[i + 1] - px[i], dy = py[i + 1] - py[i], d = Math.hypot(dx, dy) || 1e-6, a = i ? 1 : 0, b = i + 1 === LINKS ? (to ? 0 : .12) : 1; if (d < len && to) continue; const f = (d - len) / d / (a + b || 1); px[i] += dx * f * a; py[i] += dy * f * a; px[i + 1] -= dx * f * b; py[i + 1] -= dy * f * b; } }
    }
  };
  const showRope = () => { const { px, py, S, z } = rope;
    for (let i = 0; i < BEADS; i++) { const u = (i + .4) / BEADS * LINKS, a = Math.min(LINKS - 1, Math.floor(u)), f = u - a; beadAt.position.set(mixN(px[a], px[a + 1], f), mixN(py[a], py[a + 1], f), z); beadAt.scale.setScalar(S); beadAt.updateMatrix(); beads.setMatrixAt(i, beadAt.matrix); } beads.instanceMatrix.needsUpdate = true;
    knob.position.set(px[LINKS], py[LINKS] - .045 * S, z); knob.rotation.z = Math.atan2(px[LINKS] - px[LINKS - 2], py[LINKS - 2] - py[LINKS]); knob.scale.setScalar(S); };

  // books and a plant
  const pile = new Group(); scene.add(pile);
  // three hardbacks, the middle one turned round so its pages face the room, with a ribbon marking a place
  [[1.1, .13, .76, "#2a7a4d", "#e0bb68", "OPERATING SYSTEMS", "VOL. II", .05], [1, .11, .7, "#2d4c69", "#d8dde0", "MACHINE LEARNING", "3RD ED.", Math.PI - .07], [.92, .14, .66, "#c3b88f", "#1f4a35", "COMPUTER NETWORKS", "5TH ED.", .1]].reduce((y, [w, h, d, base, foil, title, by, turn], i) => {
    const map = coverMap(w, h, d, base, foil, title, by), o = add(bookCase(w, h, d), std("#d4d4d0", "#ffffff", { map, bumpMap: map, bumpScale: 1.1, roughness: .82, side: DoubleSide }), 0, y, 0, pile); o.rotation.y = turn; add(bookPages(w, h, d), pageM, 0, 0, 0, o);
    if (i === 1) { const red = std("#8c2433", "#b8374a", { roughness: .6, side: DoubleSide }), z = -d / 2; add(mesh3([[[.02, h * .52, z + .06], [.018, h * .51, z + .012], [.01, h * .4, z - .008], [.004, h * .16, z - .014], [.012, -.03, z - .02], [.02, -.1, z - .03]].map(([x, yy, zz], k) => [[x + .3, yy, zz, 0, k / 5], [x + .325, yy, zz, 1, k / 5]])]), red, 0, 0, 0, o); }
    return y + h; }, 0);
  /* the plant. Pot: hand-thrown terracotta (turning lines, pale mineral bloom, damp darker foot) on a saucer, with soil.
     Leaves: thin blades that arch over, fold along the middle rib and ripple at the edges, painted with veins */
  const clayMap = paint(1024, 512, (g, w, h) => { g.fillStyle = "#b0603f"; g.fillRect(0, 0, w, h);
    const blot = (n, r0, r1, cols, a) => { for (let i = 0; i < n; i++) { const x0 = rnd() * w, y = rnd() * h, q = r0 + rnd() * r1, c = cols[Math.floor(rnd() * cols.length)]; for (const x of [x0 - w, x0, x0 + w]) { const e = g.createRadialGradient(x, y, 0, x, y, q); e.addColorStop(0, `rgba(${c},${a})`); e.addColorStop(1, `rgba(${c},0)`); g.fillStyle = e; g.fillRect(x - q, y - q, q * 2, q * 2); } } };
    blot(150, 20, 90, ["138,66,40", "196,116,80", "160,84,56"], .22); blot(46, 14, 60, ["226,204,184"], .3);                              // uneven firing, then mineral bloom
    for (let y = 0; y < h; y += 3 + rnd() * 6) { g.fillStyle = `rgba(${rnd() < .5 ? "80,34,18" : "232,170,136"},${.05 + rnd() * .13})`; g.fillRect(0, y, w, 1 + rnd() * 1.6); }   // turning lines
    for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${rnd() < .55 ? "66,28,16" : "238,190,160"},${rnd() * .3})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.6, 1 + rnd() * 1.6); }
    for (let i = 0; i < 16; i++) { const x = rnd() * w, y = h * (.2 + rnd() * .3), l = 40 + rnd() * 170, e = g.createLinearGradient(0, y, 0, y + l); e.addColorStop(0, "rgba(232,214,196,.34)"); e.addColorStop(1, "rgba(232,214,196,0)"); g.fillStyle = e; g.fillRect(x, y, 3 + rnd() * 9, l); }   // old water runs
    const e = g.createLinearGradient(0, 0, 0, h); [[0, "rgba(240,205,180,.4)"], [.05, "rgba(0,0,0,0)"], [.7, "rgba(0,0,0,0)"], [1, "rgba(52,20,10,.55)"]].forEach(([k, c]) => e.addColorStop(k, c)); g.fillStyle = e; g.fillRect(0, 0, w, h); });
  const clayM = std("#ffffff", "#e6ddd6", { map: clayMap, bumpMap: clayMap, bumpScale: 2.2, roughness: .95 }), PY = .381;
  const turned = (pts, x, y, z) => { const o = add(new LatheGeometry(even(pts, 60), 64), clayM, x, y, z, pile); o.rotation.y = 2.4; return o; };
  turned([[0, .0], [.15, .001], [.196, .006], [.212, .022], [.216, .04], [.21, .044], [.203, .038], [.19, .018], [0, .014]], 0, PY, 0);
  turned([[.0, .014], [.128, .015], [.138, .024], [.152, .1], [.17, .19], [.176, .222], [.18, .228], [.203, .232], [.208, .242], [.212, .285], [.21, .3], [.2, .305], [.19, .299], [.186, .27], [.18, .24]], 0, PY, 0);
  const soilMap = paint(256, 256, g => { g.fillStyle = "#2b1c13"; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { g.fillStyle = ["#3d2a1c", "#1a100a", "#4d3826", "#241710"][Math.floor(rnd() * 4)]; g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 4, 1 + rnd() * 4); } });
  const soilM = std("#ffffff", "#c9bcae", { map: soilMap, bumpMap: soilMap, bumpScale: 4, roughness: 1 }); add(new CylinderGeometry(.186, .186, .02, 32), soilM, 0, PY + .262, 0, pile);
  { const n = 70, o = new InstancedMesh(new SphereGeometry(1, 6, 5), soilM, n), d = new Object3D(); for (let i = 0; i < n; i++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * .172, k = .006 + rnd() * .012; d.position.set(Math.cos(a) * q, PY + .273, Math.sin(a) * q); d.rotation.set(i, i * 2, 0); d.scale.set(k * (1 + rnd()), k * .8, k); d.updateMatrix(); o.setMatrixAt(i, d.matrix); } o.castShadow = o.receiveShadow = true; pile.add(o); }
  // one blade, painted flat: root at the bottom, tip at the top
  const blade = (seedling, base, dark, pale) => paint(256, 1024, (g, w, h) => { const e = g.createLinearGradient(0, h, 0, 0); e.addColorStop(0, pale); e.addColorStop(.16, base); e.addColorStop(.8, dark); e.addColorStop(1, base); g.fillStyle = e; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { const x = rnd() * w, y = rnd() * h, q = 8 + rnd() * 44, c = g.createRadialGradient(x, y, 0, x, y, q), k = rnd() < .55 ? "8,40,20" : "120,170,84"; c.addColorStop(0, `rgba(${k},.13)`); c.addColorStop(1, `rgba(${k},0)`); g.fillStyle = c; g.fillRect(x - q, y - q, q * 2, q * 2); }
    for (const m of [-1, 1]) for (let y = h * .97; y > -60; y -= 30) { const j = rnd() * 8; [["rgba(10,44,22,.5)", 5, 3], ["rgba(168,206,128,.5)", 2.2, 0]].forEach(([c, lw, dy]) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(w / 2, y + dy + j); g.quadraticCurveTo(w / 2 + m * w * .24, y - 26 + dy + j, w / 2 + m * w * .52, y - 96 + dy + j); g.stroke(); }); }   // side veins sweeping towards the tip
    const rib = g.createLinearGradient(w / 2 - 11, 0, w / 2 + 11, 0); [[0, "rgba(10,44,22,.0)"], [.25, "rgba(10,44,22,.65)"], [.42, "rgba(196,222,150,.95)"], [.6, "rgba(196,222,150,.95)"], [.78, "rgba(10,44,22,.6)"], [1, "rgba(10,44,22,0)"]].forEach(([k, c]) => rib.addColorStop(k, c)); g.fillStyle = rib; g.fillRect(w / 2 - 11, 0, 22, h);
    [0, 1].forEach(m => { const q = g.createLinearGradient(m ? w : 0, 0, m ? w - 22 : 22, 0); q.addColorStop(0, "rgba(186,204,120,.55)"); q.addColorStop(1, "rgba(186,204,120,0)"); g.fillStyle = q; g.fillRect(m ? w - 22 : 0, 0, 22, h); });
    for (let i = 0; i < 26 * seedling; i++) { g.fillStyle = `rgba(${rnd() < .5 ? "120,92,44" : "196,190,110"},${.2 + rnd() * .35})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 5, 0, 0, 7); g.fill(); } });
  const leafMs = [blade(1, "#2f7440", "#1d5630", "#7fa565"), blade(.3, "#4a934b", "#357c40", "#9dbf77"), blade(1.6, "#286638", "#174827", "#6f9459")].map(m => std("#ffffff", "#d3dccb", { map: m, bumpMap: m, bumpScale: 1.6, roughness: .42, side: DoubleSide, emissive: "#ffffff", emissiveMap: m, emissiveIntensity: .13 })   /* a little light passes through the blades */), leaves = [];
  const leaf = (L, half, lean, arch, k) => { const A = 22, B = 8, P = [], V = [], I = []; let x = 0, y = 0; for (let a = 0; a <= A; a++) { const t = a / A, ang = lean + arch * t ** 1.5, tx = Math.sin(ang), ty = Math.cos(ang); if (a) { x += tx * L / A; y += ty * L / A; }
      const u = clamp01((t - .1) / .9), wide = .006 + half * Math.sin(Math.PI * u ** .72) ** .85 * (1 - .12 * u); for (let b = 0; b <= B; b++) { const c = b / B * 2 - 1, lift = Math.abs(c) * wide * (.55 - .25 * t) + Math.sin(t * 15 + k * 2 + (c > 0 ? 1.4 : 0)) * .007 * c * c * u; P.push(x - ty * lift, y + tx * lift, c * wide); V.push(b / B, t); } }
    for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) { const o = a * (B + 1) + b; I.push(o, o + 1, o + B + 1, o + 1, o + B + 2, o + B + 1); }
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(P), 3)).setAttribute("uv", new BufferAttribute(new Float32Array(V), 2)); g.setIndex(I); g.computeVertexNormals(); return g; };
  for (let i = 0; i < 24; i++) { const o = i / 23, turn = new Group(), tilt = new Group(); turn.position.set(0, PY + .265, 0); turn.rotation.y = i * 2.39996 + rnd() * .3; turn.add(tilt); pile.add(turn);       // young upright leaves in the middle, older ones arching outwards
    add(leaf(.36 + .24 * Math.sin(o * 2.4) + rnd() * .07, .036 + .03 * o + rnd() * .008, .08 + o * .62, .35 + o * 1.25 + rnd() * .25, i), leafMs[i < 7 ? 1 : i % 3 === 0 ? 2 : 0], .012 + o * .022, 0, 0, tilt); leaves.push([tilt, 0, i]); }

  /* ---------- foreground: blurred leaves and specks close to the camera ---------- */
  // blur by drawing only the shadow of a shape that is itself off the canvas (works in every browser)
  const leafTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"); g.shadowColor = "#fff"; g.shadowBlur = 26; g.shadowOffsetX = 2000; g.fillStyle = "#fff";
    [[-1.35, 330], [-1.0, 390], [-.68, 400], [-.36, 370], [-.08, 300]].forEach(([a, L]) => { g.save(); g.translate(40 - 2000, 470); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * .5, -62, L, 0); g.quadraticCurveTo(L * .5, 62, 0, 0); g.fill(); g.restore(); });
    return new CanvasTexture(c); })();
  const fgM = new MeshBasicMaterial({ map: leafTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }); palette.push([fgM.color, new Color("#04100a"), new Color("#2f6b48")]);
  const pivot = new PlaneGeometry(1, 1).translate(.42, .42, 0), fg = [add(pivot, fgM, 0, 0, 0, cam, false), add(pivot, fgM, 0, 0, 0, cam, false)]; fg.forEach(o => { o.renderOrder = 20; }); scene.add(cam);
  { const n = 46, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(rnd() - .5) * 7, rnd() * 3.6, -1 + rnd() * 5.6], i * 3);
    const o = new Points(new BufferGeometry().setAttribute("position", new BufferAttribute(p, 3)), shader(`uniform float uT; varying float vA; void main() { vec3 q = position; q.x += sin(uT * .22 + q.y * 5.) * .3; q.y = mod(q.y + uT * .035, 3.6);
      vec4 m = modelViewMatrix * vec4(q, 1.); vA = .5 + .5 * sin(uT * .7 + position.x * 12.); gl_PointSize = clamp(34. / -m.z, 2., 26.); gl_Position = projectionMatrix * m; }`,
      `uniform float uDay; varying float vA; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(mix(vec3(1., .86, .56), vec3(1.), uDay), smoothstep(.5, .1, d) * vA * .26); }`));
    o.frustumCulled = false; o.renderOrder = 19; scene.add(o); }

  /* ---------- light ---------- */
  const sun = new DirectionalLight("#bfe8d8", 1), hemi = new HemisphereLight("#a9d8c4", "#2b1d12", 1), bulb = new SpotLight("#ffb765", 1, 11, .98, .85, 1.3), glow = new PointLight("#dfe9e6", 1, 5, 1.6), fill = new DirectionalLight("#fff0dc", 1);
  sun.position.set(3, 5, -5); fill.position.set(-2, 4, 6); scene.add(sun, hemi, bulb, bulb.target, glow, fill);
  bulb.castShadow = true; bulb.shadow.mapSize.set(1024, 1024); bulb.shadow.bias = -.0006; bulb.shadow.normalBias = .02; bulb.shadow.radius = 4; bulb.shadow.camera.near = .3;
  const css = {}, white = new Color("#ffffff");
  const OFF = [new Color("#2b2721"), new Color("#ddd7c9")], ON = new Color("#e8a552"), GLASS = [new Color("#8f8a7c"), new Color("#ffdf9e")];
  const relight = () => { DAY.value = day;
    const down = smooth(arc / .62), up = smooth((arc - .38) / .62); MOON.value.set(35.6 + 2.6 * down, 20.4 - 6.6 * down); SUN.value.set(35.6 - 3.4 * (1 - up), 20.4 - 6.6 * (1 - up));
    innerM.color.copy(OFF[0]).lerp(OFF[1], day).lerp(ON, lit); bulbM.color.copy(GLASS[0]).lerp(GLASS[1], lit);
    for (const [c, a, b] of palette) c.copy(a).lerp(b, day);
    sun.intensity = mixN(1, 1.6, day); hemi.intensity = mixN(1.5, 2.6, day); hemi.groundColor.set("#3a2a1c").lerp(white, day * .75); bulb.intensity = 34 * lit; glow.intensity = mixN(1.1, .2, day); fill.intensity = mixN(.45, 1.7, day);
    R.toneMappingExposure = mixN(1.15, 1.2, day);
  };
  const readCss = () => { const s = getComputedStyle(root); for (const k of ["bg", "green", "text", "muted", "line"]) css[k] = s.getPropertyValue("--" + k).trim(); };

  /* ---------- the monitor's picture: a plain terminal window. One font, one size, one colour, like the real thing ---------- */
  const tagline = $("#typed"), MONO = 'Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace', NAME = "Bashar Yousef", PROMPT = "bashar@yousef ~ % ";
  const now0 = new Date().toString(), login = `Last login: ${now0.slice(0, 11)}${now0.slice(16, 24)} on ttys000`, BAR = 44, PADX = 12;
  // sizes are for a screen 1216 wide: about 13px text on a laptop, as in a real terminal. Phones get larger text to stay readable
  const type = () => { const size = tall ? 38 : 23; sx.font = `${size}px ${MONO}`; return { size, step: Math.round(size * 1.18), cw: sx.measureText("M").width, top: BAR + 8 + size * .95 }; };
  let typed = still ? 99 : 0, screenKey = "";
  /* "Deploy agents?" is a notification on the monitor: Enter (or a click / tap on it) runs its loading bar, then the camera flies into the monitor. The
     next section is already showing on it, so the page is entered rather than scrolled to, and the agents build it. Scrolling past instead works too: that also starts them.
     Reduced motion has no agents, so there it never asks */
  const LOAD = 2.6, HOLD = .9, FLY = 2700;                          // seconds loading, seconds on "Agents deployed...", ms of zoom
  const go = $("#deploy"), UI = '"Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
  let note = 0, hot = false;                                       // how far the notification has slid in, and whether the pointer is on it
  // a desktop toast in the bottom right corner of the 1216-wide screen, larger on phones
  const NW = 380, NH = 138, card = () => { const s = tall ? 2 : 1, w = NW * s, h = NH * s, SH = 1216 * SCR.h / SCR.w; return { s, w, h, x: 1216 - w - 18 * s, y: SH - h - 18 * s }; };
  let phase = still ? "" : "ask", ran = 0;                          // ask, load, fly, done
  const asking = () => phase === "ask" && typed >= 12, atTop = () => scrollY < innerHeight * .3;
  // the bar moves in uneven steps, like a real download
  const percent = () => { const k = clamp01(ran / LOAD); return Math.floor(100 * clamp01(k + .045 * Math.sin(k * 19) * Math.sin(k * Math.PI))); };
  const deploy = () => { if (!asking() || !atTop()) return; phase = "load"; tick("deploy"); ran = -.15; go.hidden = true; tap("enter"); };
  /* the flight: the page jumps to the next section straight away, unseen, because the desk still covers it. The monitor shows
     that section's live background (copied from scene.js), lined up so that at the end picture and page are the same */
  let flight = -1; const peek = document.createElement("canvas"), pk = peek.getContext("2d");
  addEventListener("scene:drawn", e => { if (flight < .26) return; const c = e.detail, k = Math.min(1, 1300 / Math.max(c.width, c.height)), w = Math.round(c.width * k), h = Math.round(c.height * k); if (peek.width !== w || peek.height !== h) { peek.width = w; peek.height = h; } pk.globalCompositeOperation = "copy"; pk.drawImage(c, 0, 0, w, h); });
  const fly = () => {
    const t0 = performance.now(), ev = ["wheel", "touchstart", "pointerdown", "keydown"];
    const arrive = () => { if (flight < 0) return; flight = -1; phase = "done"; ev.forEach(e => removeEventListener(e, arrive)); root.classList.remove("entering"); dispatchEvent(new Event("scroll")); };   // now the agents may start
    flight = 0; root.classList.add("entering"); ev.forEach(e => addEventListener(e, arrive, { passive: true }));                      // any input skips to the end
    window.__jumpTo($("#about").getBoundingClientRect().top + scrollY); setTimeout(arrive, FLY + 1500);
    const step = () => { if (flight < 0) return; flight = clamp01((performance.now() - t0) / FLY); flight < 1 ? requestAnimationFrame(step) : arrive(); };
    requestAnimationFrame(step);
  };
  const deploying = dt => {
    if (phase === "ask" && root.classList.contains("agents-on")) phase = "done";      // scrolled past the question: they are already at work
    if (phase === "load") { ran += dt; if (ran > LOAD + HOLD) { phase = "fly"; if (atTop()) fly(); else phase = "done"; } }
    const up = asking() || phase === "load" || phase === "fly" ? 1 : 0; note = up ? Math.min(1, note + dt * 3.4) : 0;
    if (go.hidden === asking()) go.hidden = !asking();
    root.classList.toggle("deploying", phase === "load" || phase === "fly");           // hides the buttons that would slide across the monitor
  };
  if (!still) {
    go.addEventListener("click", deploy); go.addEventListener("pointerenter", () => { hot = true; }); go.addEventListener("pointerleave", () => { hot = false; });
    addEventListener("keydown", e => { if (e.key !== "Enter" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("a, button, input, textarea, select")) return; if (asking() && atTop()) { e.preventDefault(); deploy(); } });
  }
  const drawScreen = (t, p) => {
    const g = sx, k = sc.width / 1216, W = 1216, H = sc.height / k, n = Math.floor(typed), light = day > .5, blink = still || t % 1.1 < .6, tag = n >= 12 && tagline ? tagline.textContent : "", ink = 1 - smooth((p - .3) / .4);
    const key = [n, blink, tag, ink.toFixed(2), light, tall, phase, phase === "load" ? percent() : "", note.toFixed(2), hot, ran < 0, ink < 1 ? flight : ""].join("|"); if (key === screenKey) return; screenKey = key;
    g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.fillStyle = css.bg; g.fillRect(0, 0, W, H);                       // the page colour, which the window fades into while scrolling
    if (flight >= 0 && ink < 1 && peek.width) {                                                                              // flying in: the next section, exactly as large as it will be on arrival
      const h = .9 * Math.min(1, SCR.w / SCR.h / cam.aspect) * H, w = h * cam.aspect, x = (W - w) / 2, y = (H - h) / 2, clear = css.bg;
      g.drawImage(peek, x, y, w, h);
      // soft edges, so the picture has no visible border on the monitor
      g.save(); g.globalCompositeOperation = "source-over"; for (const [ax, ay, bx, by, rx, ry, rw, rh] of [[x, 0, x + w * .07, 0, x - 1, y, w * .07 + 1, h], [x + w, 0, x + w * .93, 0, x + w * .93, y, w * .07 + 1, h], [0, y, 0, y + h * .07, x, y - 1, w, h * .07 + 1], [0, y + h, 0, y + h * .93, x, y + h * .93, w, h * .07 + 1]]) { const e = g.createLinearGradient(ax, ay, bx, by), n = new Color(clear), rgb = n.getStyle().replace("rgb(", "rgba(").replace(")", ""); e.addColorStop(0, rgb + ",1)"); e.addColorStop(1, rgb + ",0)"); g.fillStyle = e; g.fillRect(rx, ry, rw, rh); } g.restore();
    }
    g.globalAlpha = ink; g.fillStyle = light ? "#ffffff" : "#1e1e1e"; g.fillRect(0, 0, W, H); g.fillStyle = light ? "#e7e7e7" : "#373737"; g.fillRect(0, 0, W, BAR); g.fillStyle = light ? "#cfcfcf" : "#101010"; g.fillRect(0, BAR - 1, W, 1);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(25 + i * 25, BAR / 2, 7.5, 0, 7); g.fill(); });
    const { size, step, cw, top } = type(), cols = Math.floor((W - PADX * 2) / cw), rows = [login, PROMPT + "whoami".slice(0, n)];
    g.textBaseline = "alphabetic"; g.textAlign = "center"; g.font = `${Math.min(size, 24) - 2}px ${MONO}`; g.fillStyle = light ? "#4d4d4d" : "#b4b4b4"; g.fillText("bashar — -zsh — " + cols + "×" + Math.floor((H - BAR - 8) / step), W / 2, BAR / 2 + 8);
    if (n >= 8) rows.push(NAME);
    if (n >= 10) rows.push(PROMPT + tag); else if (n >= 7) rows.push("");
    g.textAlign = "left"; g.font = `${size}px ${MONO}`; g.fillStyle = light ? "#000000" : "#e8e8e8"; let y = top - step, last = "";
    for (const row of rows) { let rest = row; do { const cut = rest.length > cols ? rest.lastIndexOf(" ", cols) + 1 || cols : rest.length; last = rest.slice(0, cut); rest = rest.slice(cut); y += step; g.fillText(last, PADX, y); } while (rest); }   // long lines wrap between words
    if (blink) { g.fillStyle = light ? "#8e8e8e" : "#9d9d9d"; g.fillRect(PADX + last.length * cw, y - size * .93, cw, step); }
    if (note > 0) drawNote(g, light, ink);
    g.globalAlpha = 1; scrTex.needsUpdate = true;
  };
  // the notification: a plain white toast that slides in from the right. After "Yes" the button makes way for a loading bar
  const drawNote = (g, light, ink) => {
    const c = card(), slide = (1 - note) ** 3, press = phase === "load" && ran < 0, busy = phase !== "ask" && !press;
    g.save(); g.globalAlpha = ink; g.translate(c.x + slide * (c.w + 40 * c.s), c.y); g.scale(c.s, c.s);
    g.save(); g.shadowColor = light ? "rgba(0,0,0,.3)" : "rgba(0,0,0,.55)"; g.shadowBlur = 22; g.shadowOffsetY = 5; g.fillStyle = "#ffffff"; g.fillRect(0, 0, NW, NH); g.restore();
    g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 1; g.strokeRect(.5, .5, NW - 1, NH - 1);
    g.textBaseline = "alphabetic"; g.textAlign = "left"; g.fillStyle = "#111111"; g.font = `600 26px ${UI}`;
    if (!busy) {
      g.fillText("Deploy Agents?", 22, 46);
      g.fillStyle = press ? "#b5b5b5" : hot ? "#d2d2d2" : "#e4e4e4"; g.fillRect(22, 72, NW - 44, 46); g.fillStyle = "#111111"; g.font = `400 23px ${UI}`; g.textAlign = "center"; g.fillText("Yes", NW / 2, 103);
    } else {
      const q = phase === "load" ? percent() : 100; g.fillText(q < 100 ? "Loading agents..." : "Agents deployed...", 22, 46);
      g.fillStyle = "#dcdcdc"; g.fillRect(22, 80, NW - 44, 7); g.fillStyle = "#128a45"; g.fillRect(22, 80, (NW - 44) * q / 100, 7);
      g.fillStyle = "#5c5c5c"; g.font = `400 20px ${UI}`; g.fillText(q + "%", 22, 117);
    }
    g.restore();
  };
  let fontsIn = 0; if (document.fonts) Promise.all([document.fonts.load(`700 100px "Chakra Petch"`), Promise.resolve()]).then(() => { fontsIn = 1; paintMouse(); dirty = true; }, () => {});

  const put = (o, x, y, z, r = 0) => { o.position.set(x, y, z); o.rotation.y = r; };
  const v = new Vector3(); let W = 1, H = 1, tall = false, dirty = true;
  /* ---------- the sticky note on the desk: things to try here ----------
     Drawn by hand on a canvas and propped up on a small wooden stand. Clicking it (a real button lies over it) lifts it off and holds it up to be read;
     another click, Escape or scrolling puts it back. Each line gets ticked and crossed out once the visitor has done it */
  const NOTE = .8, todo = [["lamp", "pull the lamp cord"], ...(still ? [] : [["deploy", touch ? "tap Yes: deploy agents" : "deploy the agents"], ...(touch ? [["look", "tilt your phone"]] : [])]), ["scroll", "scroll down to explore"]].map(([id, text]) => ({ id, text, done: false }));
  const nc = document.createElement("canvas"); nc.width = nc.height = 1024; const nTex = new CanvasTexture(nc); nTex.colorSpace = SRGBColorSpace; nTex.anisotropy = 16;
  const HAND = 'Caveat, "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive';
  const drawTodo = () => {
    const g = nc.getContext("2d"), S = 1024; let s = 7; const j = () => { s = s * 16807 % 2147483647; return s / 2147483647 - .5; };         // its own dice: the hand wobbles the same way every time
    const pen = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = "round"; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); };
    const sheet = g.createLinearGradient(0, 0, S * .25, S); sheet.addColorStop(0, "#f0c81e"); sheet.addColorStop(.22, "#fad733"); sheet.addColorStop(1, "#ffe043"); g.fillStyle = sheet; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${i % 2 ? "120,90,0" : "255,255,255"},${.025 + (j() + .5) * .045})`; g.fillRect((j() + .5) * S, (j() + .5) * S, 3 + (j() + .5) * 16, 1.5); }     // paper fibres
    g.textBaseline = "alphabetic"; g.fillStyle = "#14161c"; g.save(); g.translate(76, 176); g.rotate(-.025); g.font = `700 172px ${HAND}`; g.fillText("To do:", 0, 0); g.restore(); pen([[78, 212], [200, 205], [330, 209], [424, 199]], 9, "#14161c");
    const step = todo.length > 3 ? 186 : 228, top = 372, fits = 1024 - 176 - 72; let size = 124; g.font = `700 ${size}px ${HAND}`; const wide = Math.max(...todo.map(o => g.measureText(o.text).width)); if (wide > fits) size *= fits / wide;
    todo.forEach((o, i) => {
      const y = top + i * step, a = 64, b = 66; g.save(); g.translate(0, y); g.rotate(j() * .018);
      pen([[a + j() * 6, -b + j() * 6], [a + b + j() * 6, -b - 3], [a + b - 2, 2 + j() * 6], [a + j() * 6, 1], [a + 1, -b + 3]], 8, "#14161c");
      g.font = `700 ${size}px ${HAND}`; g.fillStyle = o.done ? "rgba(20,22,28,.5)" : "#14161c"; g.fillText(o.text, 176, 0);
      if (o.done) { const w = g.measureText(o.text).width; pen([[a + 10, -36], [a + 30, -10], [a + 84, -92]], 13, "#12803f"); pen([[166, -32], [176 + w * .35, -38], [176 + w * .7, -31], [186 + w, -37]], 8, "#12803f"); }
      g.restore(); });
    nTex.needsUpdate = true;
  };
  // one sheet, stuck to its stand along the top edge, the free corners curling up a little
  const noteM = std("#b9b3a8", "#ffffff", { map: nTex, roughness: 1, emissive: "#ffffff", emissiveMap: nTex, emissiveIntensity: 0, side: DoubleSide });
  const sheet = add((() => { const N = 18, rows = []; for (let a = 0; a <= N; a++) rows.push(Array.from({ length: N + 1 }, (_, b) => { const u = b / N, w = a / N; return [(u - .5) * NOTE, .004 + .05 * w ** 2.6 * (.35 + .65 * Math.abs(u * 2 - 1) ** 2) + .012 * u * w, (w - .5) * NOTE, u, 1 - w]; })); return mesh3([rows]); })(), noteM);
  // the little wooden stand it is stuck to: a leaning board with a lip along the bottom and a leg behind
  const LEAN = .52, noteAt = new Object3D(), easel = new Group(); scene.add(easel); noteAt.rotation.order = "YXZ";
  { const m = std("#5d3b22", "#a8774a", { map: woodMap, roughness: .62 }), slab = (w, h, t, x, y, z, parent, du) => { const g = new RoundedBoxGeometry(w, h, t, 3, Math.min(w, h, t) * .3), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, du + uv.getX(i) * w * .22, .035 + uv.getY(i) * Math.min(h, .6) * .12); return add(g, m, x, y, z, parent); };
    const lean = new Group(); lean.rotation.x = -LEAN; lean.position.y = .03; easel.add(lean);
    slab(NOTE + .1, NOTE + .09, .032, 0, NOTE / 2 + .045, -.02, lean, .1); slab(NOTE + .1, .03, .085, 0, .015, .022, lean, .45);
    const leg = slab(.13, .74, .026, 0, .345, -.56, easel, .7); leg.rotation.x = .3; }
  const prop = (x, z, turn, s) => { put(easel, x, 0, z, turn); easel.scale.setScalar(s); easel.updateMatrixWorld(true); noteAt.scale.setScalar(s); noteAt.rotation.set(Math.PI / 2 - LEAN, turn, 0); easel.children[0].localToWorld(noteAt.position.set(0, NOTE / 2 + .045, -.002)); };
  const held = new Object3D(), noteBtn = $("#deskNote"); let lift = 0, lifted = false, noteKey = "";
  const tick = id => { const o = todo.find(o => o.id === id); if (!o || o.done) return; o.done = true; drawTodo(); dirty = true; noteBtn.setAttribute("aria-label", noteText()); };
  const noteText = () => "To-do note: " + todo.map(o => o.text + (o.done ? " (done)" : "")).join(", ") + (lifted ? ". Put the note back" : ". Pick up the note");
  const hold = up => { if (up === lifted) return; lifted = up; dirty = true; noteBtn.setAttribute("aria-expanded", up); noteBtn.setAttribute("aria-label", noteText()); };
  // where the sheet is now: on the desk, in front of the camera, or on its way between the two
  const moveNote = dt => {
    const tan = Math.tan(cam.fov * Math.PI / 360), was = lift; if (lifted && (scrollY > innerHeight * .04 || phase === "load" || phase === "fly")) hold(false);
    lift = still ? +lifted : lifted ? Math.min(1, lift + dt / .55) : Math.max(0, lift - dt / .45); const k = smooth(lift);
    const far = Math.max(NOTE / (.62 * 2 * tan), NOTE / (.8 * 2 * tan * cam.aspect)); held.position.set(0, 0, -far).applyMatrix4(cam.matrixWorld); held.quaternion.copy(cam.quaternion); held.rotateX(Math.PI / 2); held.rotateY(.035);
    sheet.position.lerpVectors(noteAt.position, held.position, k); sheet.position.y += Math.sin(k * Math.PI) * .25; sheet.quaternion.slerpQuaternions(noteAt.quaternion, held.quaternion, k); sheet.scale.lerpVectors(noteAt.scale, held.scale, k);
    noteM.emissiveIntensity = mixN(.62, .12, day) * k + (tall ? mixN(.4, .1, day) : .05) * (1 - k);   // on phones it stands with its back to the lamp
    if (lift !== was) { sheet.castShadow = lift < .4; R.shadowMap.needsUpdate = true; }
    // the button follows it
    const show = atTop() && phase !== "load" && phase !== "fly" && root.classList.contains("has-desk"); if (noteBtn.hidden === show) noteBtn.hidden = !show; if (!show) return;
    sheet.updateMatrixWorld(true); const xs = [], ys = []; for (const a of [-.5, .5]) for (const b of [-.5, .5]) { sheet.localToWorld(v.set(a * NOTE, 0, b * NOTE)).project(cam); xs.push((v.x + 1) * W / 2); ys.push((1 - v.y) * H / 2); }
    const hero = noteBtn.offsetParent.getBoundingClientRect(), box = [Math.min(...xs) - hero.left, Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].map(n => Math.round(n)), key = box.join(); if (key !== noteKey) { noteKey = key; noteBtn.style.cssText = `left:0;top:0;transform:translate(${box[0]}px,${box[1]}px);width:${box[2]}px;height:${box[3]}px`; }
  };
  { drawTodo(); noteBtn.setAttribute("aria-label", noteText());
    let tries = 0; const getFont = () => document.fonts && document.fonts.load('700 100px Caveat').then(f => { if (f.length) { drawTodo(); dirty = true; } else if (tries++ < 14) setTimeout(getFont, 600); }, () => {}); getFont();
    noteBtn.addEventListener("click", () => hold(!lifted));
    addEventListener("keydown", e => { if (e.key === "Escape") hold(false); }); addEventListener("pointerdown", e => { if (lifted && !noteBtn.contains(e.target)) hold(false); }, { passive: true });
    let theme = root.dataset.theme; new MutationObserver(() => { if (root.dataset.theme !== theme) { theme = root.dataset.theme; tick("lamp"); } }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    addEventListener("scroll", () => { if (scrollY > innerHeight * .5) tick("scroll"); }, { passive: true }); }

  /* ---------- layout: wide and upright screens ---------- */
  let quality = Math.min(devicePixelRatio || 1, 1.5);
  const base = new Vector3(), look = new Vector3(), mouseAt = new Vector3();
  let fgAt = [0, 0, 0, 0];
  const layout = () => {
    W = innerWidth; H = cv.clientHeight || innerHeight; const asp = W / H; tall = asp < 1;
    R.setPixelRatio(quality); R.setSize(W, H, false); cam.aspect = asp; cam.updateProjectionMatrix();
    const tan = Math.tan(cam.fov * Math.PI / 360), front = tall ? 4.6 : 2.1, back = -1.15;
    desk.scale.z = front - back; fitWood(front - back); desk.position.z = (front + back) / 2;
    cn.position.set(tall ? TOWER.tallX : TOWER.x, 0, TOWER.z); cn.scale.setScalar(tall ? 1.12 : 1); cn.userData.dome.forEach(o => { o.visible = !tall; });
    room.scale.y = tall ? 1.55 : 1; outside.position.y = tall ? 1.1 : 0;
    if (tall) {
      const d = Math.max(7.5, 1.72 / (tan * asp)); base.set(0, 3.1, d); look.set(0, 1.62, 0);
      put(mon, 0, 0, 0); put(kb, -.18, .044, 1.72, .03); put(pad, -.18 + KBW / 4 + PAD.w / 2, 0, 1.79); put(mouse, 1.17, 0, 1.78, .2); mouseAt.copy(mouse.position); put(mug, 1.2, 0, .45, -.5); put(lamp, -2.5, 0, .5); put(pile, 2.4, 0, -.3); prop(-.72, 3.62, .14, .78);
    } else {
      base.set(.1, 2.2, 6.05 * Math.max(1, 1.62 / asp)); look.set(.1, 1.3, 0);
      put(mon, 0, 0, 0); put(kb, -.08, .044, .7, .03); put(pad, -.08 + KBW / 4 + PAD.w / 2, 0, .8); put(mouse, 1.33, 0, .78, .3); mouseAt.copy(mouse.position); put(mug, 1.84, 0, .02, -.3); put(lamp, -2.12, 0, .3); put(pile, 2.78, 0, -.6, -.1); prop(-1.56, .92, .2, .9);
    }
    lamp.updateMatrixWorld(true); head.localToWorld(bulb.position.set(0, -.2, 0)); bulb.target.position.set(tall ? -.2 : -.35, 0, .9);
    // phones: the light stays where it was, but the lamp itself stands behind the monitor, so its chain is in view
    lamp.scale.setScalar(tall ? 1.62 : 1); stand.forEach(o => { o.visible = !tall; }); if (tall) { put(lamp, -1.3, 0, -.6); lamp.updateMatrixWorld(true); }
    rope.S = tall ? 1.5 : 1; rope.L = tall ? .5 : .74; head.localToWorld(v.copy(HOOK)); rope.x = v.x; rope.y = v.y; rope.z = v.z; hang(); showRope();
    glow.position.set(mon.position.x, 1.2, 1);
    // leaves hang in two corners, whatever the screen's shape
    const z = 1.6, hh = z * tan, hw = hh * asp, s = tall ? .62 : .72;
    fg[0].position.set(-hw - .05, -hh - .1, -z); fg[0].scale.set(s * .74, s * .74, 1); fg[1].position.set(hw + .05, hh + .08, -z); fg[1].scale.set(-s * .85, -s * .85, 1); fgAt = [-hw - .05, -hh - .1, hw + .05, hh + .08];
    R.shadowMap.needsUpdate = true; dirty = true;
  };

  /* ---------- camera ---------- */
  let ax = 0, ay = 0, intro = still ? 1 : 0, live = false;
  const end = new Vector3(), endLook = new Vector3(), la = new Vector3(), h1 = $(".hero h1");
  const progress = () => clamp01(scrollY / Math.max(1, innerHeight));
  const aim = p => {
    const tan = Math.tan(cam.fov * Math.PI / 360), k = smooth(p / .85), far = 1 + (1 - smooth(intro)) * .14;
    mon.updateMatrixWorld(true);
    mon.localToWorld(endLook.set(0, SCR.y, 0)); mon.localToWorld(end.set(0, SCR.y, .9 * Math.min(SCR.h / 2 / tan, SCR.w / 2 / (tan * cam.aspect))));
    cam.position.set(base.x + ax * .5, base.y - ay * .26, base.z * far).lerp(end, k); la.copy(look).lerp(endLook, k); cam.lookAt(la); cam.updateMatrixWorld(true);
  };
  // the real <h1> stays in the page, invisible, exactly over the monitor
  // (for screen readers and the build animation's boxes)
  const place = () => {
    const hero = $(".hero").getBoundingClientRect(), set = (el, [l, t, w, h]) => { el.style.left = l - hero.left + "px"; el.style.top = t + "px"; el.style.width = w + "px"; el.style.height = h + "px"; };
    // the name is the third line in the window
    const { size, step, cw, top } = type(), u = SCR.w / 1216, lx = -SCR.w / 2 + PADX * u, by = SCR.h / 2 - (top + step * 2) * u, b = [[lx, by + size * .95 * u], [lx + NAME.length * cw * u, by - size * .25 * u]].map(([x, y]) => { screen.localToWorld(v.set(x, y, 0)).project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2]; });
    // the real button for the notification sits over its picture, with a little room as the view sways
    const q = card(), c = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => { screen.localToWorld(v.set(-SCR.w / 2 + (q.x + q.w * x) * u, SCR.h / 2 - (q.y + q.h * y) * u, 0)).project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2]; }), xs = c.map(e => e[0]), ys = c.map(e => e[1]), room = 8;
    set(go, [Math.min(...xs) - room, Math.min(...ys) - room, Math.max(...xs) - Math.min(...xs) + room * 2, Math.max(...ys) - Math.min(...ys) + room * 2]);
    set(h1, [b[0][0], b[0][1], b[1][0] - b[0][0], b[1][1] - b[0][1]]); h1.style.fontSize = (b[1][0] - b[0][0]) / NAME.length / .6 + "px";
  };

  /* the light / dark switch itself is a real button (for keyboards and screen readers) kept over the end of the chain */
  const pull = $("#themeToggle"), PW = 48; let pullKey = "", grab = null;
  const onPage = (x, y) => { v.set(x, y, rope.z).project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2]; };
  const inRoom = e => { v.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2, .5).unproject(cam).sub(cam.position); const k = (rope.z - cam.position.z) / v.z; return [cam.position.x + v.x * k, cam.position.y + v.y * k]; };
  const holdPull = () => { const [x, y] = onPage(rope.px[LINKS], rope.py[LINKS] - .045 * rope.S), key = Math.round(x) + "," + Math.round(y); if (key !== pullKey) { pullKey = key; pull.style.transform = `translate(${Math.round(x - PW / 2)}px, ${Math.round(y - PW * .62)}px)`; } };
  if (!still) {
    // it only switches when held and dragged down: hovering, clicking and sideways swings never do
    const drop = () => { grab = null; rope.held = null; rope.down = false; };
    pull.addEventListener("pointerdown", e => { if (e.button || !e.isPrimary) return; const [x, y] = inRoom(e); grab = { id: e.pointerId, dx: rope.px[LINKS] - x, dy: rope.py[LINKS] - y, x: e.clientX, y: e.clientY }; rope.tug = -1; rope.armed = true; pull.setPointerCapture(e.pointerId); });
    pull.addEventListener("pointermove", e => { if (!grab || e.pointerId !== grab.id) return; if (!(e.buttons & 1)) return drop();
      const mx = e.clientX - grab.x, my = e.clientY - grab.y; if (!rope.held && Math.hypot(mx, my) < 4) return; const [x, y] = inRoom(e); rope.held = [x + grab.dx, y + grab.dy]; rope.down = my > 12 && my > Math.abs(mx) * .7; });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(k => pull.addEventListener(k, () => { drop(); pull.blur(); })); addEventListener("blur", drop);
    pull.addEventListener("click", e => { if (e.detail || rope.tug >= 0) return; rope.from = [rope.px[LINKS], rope.py[LINKS]]; rope.armed = true; rope.tug = 0; });       // keyboard only (Enter or Space): one tug
  }

  let wrote = 0, said = "";
  const update = (dt, t, p) => {
    T.value = t; const k = 1 - Math.exp(-dt * 3.2), goal = root.dataset.theme === "light" ? 1 : 0;
    if (arc !== goal || lit !== 1 - goal) {                                                                                  // the lamp switches at once; the sky follows in 1.4 s
      arc = still ? goal : arc < goal ? Math.min(goal, arc + dt / 1.4) : Math.max(goal, arc - dt / 1.4); lit = still || Math.abs(1 - goal - lit) < .01 ? 1 - goal : lit + (1 - goal - lit) * (1 - Math.exp(-dt * 18)); day = smooth((arc - .05) / .9); relight(); }
    const sway = still ? 0 : 1; ax += ((mx + Math.sin(t * .32) * .16 * sway) - ax) * k; ay += ((my + Math.sin(t * .41) * .14 * sway) - ay) * k;
    if (live) { intro = Math.min(1, intro + dt / 2.2); if (typed < 12.5 && intro > .3) typed += dt * 9; }
    if (!still && dt) { swing(dt, t); showRope(); }
    // the keyboard types whatever the monitor is writing
    if (!still) { const n = Math.min(12, Math.floor(typed)), tag = tagline ? tagline.textContent : "";
      if (n > wrote) tap(n < 7 ? "whoami"[n - 1] : n === 7 ? "enter" : ""); else if (n >= 12 && tag !== said) tap(tag.length > said.length ? tag[tag.length - 1] : "backspace"); wrote = n; said = tag; }
    for (let i = 0; i < press.length; i++) if (press[i] > 0) press[i] = Math.max(0, press[i] - dt * 6);
    // the desk mouse nudges along with the visitor's own, and its lights breathe
    mouse.position.set(mouseAt.x + ax * .035, PAD.h, mouseAt.z + ay * .03); wheel.rotation.x = Math.sin(t * .7) * 1.2 * sway; bodyM.emissiveIntensity = mixN(1.5, 1.2, day) * (.86 + .14 * Math.sin(t * 1.8) * sway);
    leaves.forEach(([g, r, i]) => { g.rotation.z = r + Math.sin(t * .9 + i) * .025 * sway; });
    // moving in, the leaves sweep out past the edges of the view
    const past = 1 + 1.5 * smooth(p / .6); fg[0].position.x = fgAt[0] * past; fg[0].position.y = fgAt[1] * past; fg[1].position.x = fgAt[2] * past; fg[1].position.y = fgAt[3] * past;
    fg[0].rotation.z = Math.sin(t * .6) * .035 * sway; fg[1].rotation.z = Math.sin(t * .5 + 2) * .03 * sway;
    steam.quaternion.copy(cam.quaternion); if (mug.rotation.y) steam.rotation.y -= mug.rotation.y;
    beam.material.uniforms.uShow.value = lit * (1 - smooth(p / .4));   // gone before the camera reaches the screen
    deploying(dt); drawScreen(t, p); aim(p); moveNote(dt); if (p < .05) holdPull();
  };
  // the picture behind the glass, for the water to bend: only the outdoors, small, every other frame, and only at night
  const behind = new WebGLRenderTarget(16, 16, { type: HalfFloatType }), glass = room.userData.glass; glass.material.uniforms.uBack.value = behind.texture; let beat = 0;
  const render = () => {
    glass.visible = day < .99;
    if (glass.visible && beat++ % 2 === 0) { const size = R.getDrawingBufferSize(glass.material.uniforms.uRes.value), bw = Math.round(size.x * .36), bh = Math.round(size.y * .36); if (behind.width !== bw || behind.height !== bh) behind.setSize(bw, bh);
      const shown = scene.children.filter(o => o.visible && o !== outside && !o.isLight), due = R.shadowMap.needsUpdate; shown.forEach(o => { o.visible = false; }); R.shadowMap.needsUpdate = false;
      R.setRenderTarget(behind); R.render(scene, cam); R.setRenderTarget(null); shown.forEach(o => { o.visible = true; }); R.shadowMap.needsUpdate = due; }
    R.render(scene, cam);
  };

  readCss(); $("#dots").after(cv); layout(); relight(); aim(0);
  root.classList.add("has-desk"); h1.style.transform = ""; place();
  addEventListener("resize", () => { layout(); keep(); });
  const keep = () => { const [a, b, c] = [ax, ay, intro]; ax = ay = 0; intro = 1; aim(0); place(); ax = a; ay = b; intro = c; };
  keep();
  new MutationObserver(() => { readCss(); dirty = true; }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  let lost = false;
  cv.addEventListener("webglcontextlost", () => { lost = true; go.hidden = noteBtn.hidden = true; pull.style.transform = ""; if (flight >= 0) { flight = -1; root.classList.remove("entering"); dispatchEvent(new Event("scroll")); } root.classList.remove("has-desk"); cv.remove(); h1.style.left = h1.style.top = h1.style.width = h1.style.height = h1.style.fontSize = ""; });

  // a cover hides the page while this loads: the name starts typing when it lifts
  if (root.classList.contains("agents-intro")) { addEventListener("agents:pasted", () => { live = true; }, { once: true }); setTimeout(() => { live = true; }, 7000); } else live = true;

  if (matchMedia("(hover: hover) and (pointer: fine)").matches && !still) {
    addEventListener("pointermove", e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
    document.addEventListener("pointerleave", () => { mx = my = 0; });
  } else if (!still) addEventListener("deviceorientation", e => { if (e.gamma == null) return; if (Math.abs(e.gamma) > 14) tick("look"); mx = Math.max(-1, Math.min(1, e.gamma / 28)); });
  // iPhones only share motion after a tap allows it, so a small button asks. If it was already allowed this visit, the button never shows
  const DO = window.DeviceOrientationEvent, ask = $("#tiltAsk");
  if (!still && ask && DO && !matchMedia("(hover: hover) and (pointer: fine)").matches && typeof DO.requestPermission === "function") {
    DO.requestPermission().then(a => { ask.hidden = a === "granted"; }, () => { ask.hidden = false; });
    ask.addEventListener("click", () => DO.requestPermission().then(() => { ask.hidden = true; }, () => { ask.hidden = true; }));
  }

  let last = performance.now(), clock = 4, slow = 0, faded = -1, shownAt = -1;
  const loop = now => {
    if (lost) return; requestAnimationFrame(loop);
    const ms = Math.max(0, now - last); last = now;                                       // a slow start can stamp the first frame before "last"
    const p = flight >= 0 ? flight : progress(), o = still ? (p > .5 ? 0 : 1) : flight >= 0 ? 1 - smooth((p - .86) / .14) : 1 - smooth((p - .62) / .34);
    if (o !== faded) { faded = o; cv.style.opacity = o; cv.style.visibility = o ? "visible" : "hidden"; }
    if (!o || document.hidden || root.classList.contains("lb-open")) return;
    if (still) { if (dirty || now - shownAt > 900) { shownAt = now; update(0, 4, 0); render(); dirty = false; } return; }
    // struggling device: draw at a lower resolution
    if (ms < 250) { slow = Math.max(0, slow + (ms > 24 ? 1 : -1)); if (slow > 50 && quality > .8) { quality = Math.max(.75, quality * .75); slow = 0; layout(); } }
    const dt = Math.min(ms, 50) / 1000; clock += dt; update(dt, clock, p); render(); dirty = false;
  };
  requestAnimationFrame(loop);
}
// tell the page the first picture is up (or that there will not be one), so it can lift its cover
try { start(); } finally { requestAnimationFrame(() => requestAnimationFrame(() => dispatchEvent(new Event("desk:ready")))); }
