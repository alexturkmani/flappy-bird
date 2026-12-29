/* The birds. A smooth blend of ellipsoids gives the body, and two to three thousand separate feathers,
   each with its own barbs, are laid over it the way they grow: small on the face, long on the back.
   The bird faces +x and is about one unit long, matching the hit circle in sim.js. */
{
  const T = THREE, PI = Math.PI;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;
  const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rgb = c => { if (Array.isArray(c)) return c; const k = new T.Color(c); return [k.r, k.g, k.b]; };
  const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, jit = k => (rnd() * 2 - 1) * k; // the same bird every time

  class Shape {
    constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.hot = []; this.idx = []; }
    vertex(p, n, c, u, v, h) { this.pos.push(...p); this.nor.push(...n); this.col.push(...c); this.uv.push(u, v); this.hot.push(h); return this.pos.length / 3 - 1; }
    build(material) {
      const g = new T.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n));
      f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('uv', this.uv, 2); f('aHot', this.hot, 1); g.setIndex(this.idx);
      const m = new T.Mesh(g, material); m.castShadow = true; return m;
    }

    /* A closed skin. at(u, v) gives a point: u runs along the shape, v goes round it. */
    loft(nu, nv, at, paint, hot = 0) {
      const P = [], o = this.pos.length / 3, g = (i, j) => P[clamp(i, 0, nu) * nv + (j + nv) % nv], N = []; let sign = 0;
      for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) P.push(at(i / nu, j / nv * 2 * PI));
      for (let i = 0; i <= nu; i++) {
        const mid = [0, 0, 0]; for (let j = 0; j < nv; j++) for (let k = 0; k < 3; k++) mid[k] += g(i, j)[k] / nv;
        for (let j = 0; j < nv; j++) {
          const r = clamp(i, 1, nu - 1), a = g(i - 1, j), b = g(i + 1, j), c = g(r, j - 1), d = g(r, j + 1), p = g(i, j), n = unit(cross(add(b, a, -1), add(d, c, -1)));
          if (i && i < nu) sign += dotp(n, add(p, mid, -1)); N.push(n);
        }
      }
      const s = sign < 0 ? -1 : 1;
      for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) { const p = g(i, j); this.vertex(p, dim(N[i * nv + j], s), typeof paint === 'function' ? paint(i / nu, j / nv * 2 * PI, p) : paint, 0.98, 0.5, hot); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * nv + j, b = o + i * nv + (j + 1) % nv, c = a + nv, d = b + nv; s > 0 ? this.idx.push(a, c, b, b, c, d) : this.idx.push(a, b, c, b, d, c); }
      return this;
    }

    /* One feather. p: root, f: towards the tip, n: outward. ink(t): colour along it. */
    feather({ p, f, n, len, w, ink, kind = 'down', lead = 1, bend = 0, camber = 0.3, hot = 0, rows = kind === 'down' ? 2 : 5, flat = 0 }) {
      f = unit(f); const s = unit(cross(f, n)), up = cross(s, f), o = this.pos.length / 3, plate = kind === 'plate';
      for (let i = 0; i <= rows; i++) {
        const t = i / rows, c = ink(t), sag = bend * len * t * t;
        for (let j = -1; j <= 1; j++) {
          const taper = plate ? Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.35) / 0.65) ** 2.4)) * (0.55 + 0.45 * Math.min(1, t * 4)) : 1, side = j * w * taper * (kind === 'vane' ? (j * lead > 0 ? 0.86 : 1.14) : 1);
          const q = add(add(add(p, f, len * t), s, side), up, -sag - camber * w * j * j * (0.4 + 0.6 * t));
          const u = plate ? 0.98 : kind === 'vane' ? 0.66 + (j * lead > 0 ? -0.122 : j ? 0.162 : 0) : 0.225 + j * 0.2;
          this.vertex(q, unit(add(add(up, s, j * (flat || 0.38)), f, bend * t)), c, u, plate ? 0.5 : 0.03 + 0.96 * t, hot * t);
        }
      }
      for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) { const a = o + i * 3 + j, b = a + 1, c = a + 3, d = c + 1; this.idx.push(a, b, c, b, d, c); }
      return this;
    }
    ball(c, p, r, nu = 14, nv = 18) { const q = Array.isArray(r) ? r : [r, r, r]; return this.loft(nu, nv, (u, v) => [p[0] + q[0] * Math.sin(u * PI) * Math.cos(v), p[1] + q[1] * Math.cos(u * PI), p[2] + q[2] * Math.sin(u * PI) * Math.sin(v)], rgb(c)); }
  }

  /* ---- Bodies: [centre, radii] of the ellipsoids that melt together --------- */
  const SHAPES = {
    finch: [[[-0.12, -0.04, 0], [0.36, 0.245, 0.25]], [[0.28, 0.125, 0], [0.2, 0.19, 0.182]], [[0.07, -0.065, 0], [0.29, 0.25, 0.25]], [[-0.44, 0.015, 0], [0.24, 0.072, 0.1]]],
    jay: [[[-0.13, -0.03, 0], [0.38, 0.225, 0.235]], [[0.28, 0.12, 0], [0.205, 0.19, 0.18]], [[0.08, -0.07, 0], [0.29, 0.228, 0.232]], [[-0.48, 0.015, 0], [0.24, 0.07, 0.1]]],
    gull: [[[-0.1, -0.03, 0], [0.45, 0.225, 0.24]], [[0.35, 0.09, 0], [0.195, 0.165, 0.155]], [[0.13, -0.045, 0], [0.31, 0.21, 0.22]], [[-0.5, 0.02, 0], [0.24, 0.068, 0.115]]],
    penguin: [[[-0.12, -0.05, 0], [0.45, 0.27, 0.275]], [[0.33, 0.09, 0], [0.2, 0.17, 0.165]], [[0.08, -0.06, 0], [0.33, 0.25, 0.26]], [[-0.46, -0.02, 0], [0.22, 0.13, 0.15]]],
    owl: [[[-0.1, -0.05, 0], [0.38, 0.275, 0.29]], [[0.22, 0.1, 0], [0.225, 0.235, 0.255]], [[0.07, -0.07, 0], [0.28, 0.265, 0.28]], [[-0.43, 0.01, 0], [0.22, 0.08, 0.12]]],
  };
  const skin = parts => (x, y, z) => {
    let d = 9;
    for (const [c, r] of parts) {
      const a = x - c[0], b = y - c[1], e = z - c[2], k = Math.hypot(a / r[0], b / r[1], e / r[2]), g = Math.hypot(a / r[0] ** 2, b / r[1] ** 2, e / r[2] ** 2);
      const v = g ? k * (k - 1) / g : -1, h = clamp(0.5 + 0.5 * (d - v) / 0.1); d = lerp(d, v, h) - 0.1 * h * (1 - h);
    }
    return d;
  };
  const surface = parts => {
    const f = skin(parts), at = (x, y, z, lift = 0) => { // the point where a ray from the middle leaves the body
      const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
      let a = 0, b = 1.2; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; f(x * m, y * m, z * m) < 0 ? a = m : b = m; }
      return [x * (a + lift), y * (a + lift), z * (a + lift)];
    };
    const e = 0.004, normal = p => unit([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]);
    return { at, normal };
  };

  /* ---- What makes each species itself ---------------------------------------- */
  const spot = (p, c, r0, r1) => 1 - step(r0, r1, Math.hypot(p[0] - c[0], p[1] - c[1], Math.abs(p[2]) - c[2]));
  const under = (p, line = -0.08, soft = 0.07) => 1 - step(line - soft, line + soft, p[1] - 0.2 * p[0]); // 1 on the belly
  const plain = (a, b = a, from = 0.6) => { a = rgb(a); b = rgb(b); return t => mix(dim(a, 0.62 + 0.38 * step(0, 0.35, t)), b, step(from, Math.min(1, from + 0.3), t)); };
  const barred = (a, b, n, tip) => { a = rgb(a); b = rgb(b); tip = tip && rgb(tip); return t => (tip && t > 0.84 ? tip : mix(a, b, step(0.25, 0.6, Math.sin(t * n * PI) * 0.5 + 0.5 - 0.1))); };
  const LOOKS = {
    sunny: { // American goldfinch
      shape: 'finch', eye: '#2a170c', legs: '#a8745a', beak: { len: 0.17, w: 0.068, h: 0.066, d: 0.052, hook: 0.1, c: '#e58a44', tip: '#c56a30' },
      paint: p => mix(mix(mix(rgb('#f7c608'), rgb('#e0a004'), step(0.04, 0.26, p[1] - p[0] * 0.35) * 0.7), rgb('#f6efd8'), under(p, -0.02) * step(-0.2, -0.42, p[0])), rgb('#0d0c0b'), step(0.235, 0.262, p[1]) * step(0.25, 0.29, p[0])),
      wing: { pri: plain('#141210', '#3a362f', 0.9), sec: plain('#15130f', '#efe9dc', 0.82), great: plain('#171410', '#f4efe2', 0.68), small: ['#e9b70a', '#191611'], under: plain('#8d8778') },
      tail: { n: 10, len: 0.36, fan: 0.5, w: 0.05, ink: plain('#14120f', '#e9e4d8', 0.86), cover: '#efe6c6' },
    },
    ruby: { // northern cardinal
      shape: 'finch', eye: '#1d0f0a', legs: '#6b3a32', beak: { len: 0.17, w: 0.082, h: 0.082, d: 0.07, hook: 0.2, c: '#e4512a', tip: '#c43d1c' },
      paint: p => mix(mix(rgb('#c3110f'), rgb('#8a1412'), step(0.02, 0.24, p[1] - p[0] * 0.4) * 0.65), rgb('#0c0807'), spot(p, [0.45, 0.085, 0.03], 0.1, 0.15)),
      crest: [[0.36, 0.17, 0.75], [0.31, 0.21, 0.8], [0.26, 0.23, 0.72], [0.2, 0.2, 0.55], [0.14, 0.16, 0.38]], crestInk: ['#c3110f', '#d62a1e'],
      wing: { pri: plain('#7b1513', '#3b1412', 0.55), sec: plain('#8d1614', '#5a1613', 0.7), great: plain('#a01715', '#7d1614'), small: ['#b51512', '#9a1613'], under: plain('#c65a4a') },
      tail: { n: 10, len: 0.52, fan: 0.42, w: 0.055, ink: plain('#9a1512', '#6d1411', 0.7), cover: '#a51513' },
    },
    azure: { // blue jay
      shape: 'jay', eye: '#140d09', legs: '#23242a', beak: { len: 0.22, w: 0.045, h: 0.045, d: 0.036, hook: 0.1, c: '#1b1c20', tip: '#101114' },
      paint: p => {
        const face = step(0.16, 0.28, p[0]) * (1 - step(0.13, 0.2, p[1] - Math.max(0, p[0] - 0.34) * 0.9)), collar = 1 - step(0.016, 0.034, Math.abs(p[0] - 0.13 - p[1] * 0.42 + 0.12 * Math.abs(p[2])));
        const k = mix(mix(rgb('#5a86c6'), rgb('#3d66ae'), step(0.1, 0.24, p[1])), rgb('#e9ebee'), Math.max(under(p, -0.05, 0.06), face));
        return mix(k, rgb('#0b0d14'), Math.max(collar * step(-0.3, -0.12, p[1]), spot(p, [0.42, 0.17, 0.11], 0.03, 0.05) * 0.85));
      },
      crest: [[0.36, 0.15, 0.6], [0.31, 0.2, 0.62], [0.25, 0.22, 0.52], [0.19, 0.19, 0.36], [0.13, 0.15, 0.25]], crestInk: ['#5480c4', '#6f98d4'],
      wing: { pri: barred('#2f66b8', '#2a5aa6', 3), sec: barred('#2c6cc4', '#0b1020', 13, '#f3f5f7'), great: barred('#2f77d0', '#0b1020', 9, '#f3f5f7'), small: ['#5a83c4', '#3c70bd'], under: plain('#9aa5b5') },
      tail: { n: 10, len: 0.56, fan: 0.5, w: 0.06, ink: barred('#2f6cc2', '#0c1224', 17, '#f3f5f7'), cover: '#4c7cc4' },
    },
    captain: { // herring gull
      shape: 'gull', eye: '#e6c75a', ring: '#d9741f', legs: '#d99a94', beak: { len: 0.25, w: 0.045, h: 0.046, d: 0.044, hook: 0.26, c: '#eab42c', tip: '#e8b83a', spot: '#c9251a' },
      paint: p => mix(rgb('#eff0ef'), rgb('#9aa4ad'), step(0.05, 0.12, p[1]) * (1 - step(0.0, 0.16, p[0])) * step(-0.52, -0.42, p[0])),
      wing: { long: 1.16, pri: t => (t > 0.94 ? rgb('#e9ebec') : mix(rgb('#8d98a2'), rgb('#101114'), step(0.42, 0.55, t))), sec: plain('#929da7', '#f1f2f2', 0.8), great: plain('#97a2ab', '#a3adb5'), small: ['#9aa4ad', '#98a3ac'], under: plain('#dfe3e6') },
      tail: { n: 11, len: 0.36, fan: 0.85, w: 0.068, ink: plain('#eceeee'), cover: '#eceeee' },
    },
    waddles: { // king penguin
      shape: 'penguin', fine: 0.62, sleek: true, eye: '#2b160c', legs: '#24262b', beak: { len: 0.27, w: 0.036, h: 0.034, d: 0.032, hook: 0.2, c: '#17191e', tip: '#101216', low: '#e2762a' },
      paint: p => {
        const front = step(-0.05, 0.03, -p[1] - 0.005 + Math.max(0, p[0] - 0.22) * -1.1 + (Math.abs(p[2]) < 0.2 ? 0.04 : 0)), k = mix(mix(rgb('#4b5a6e'), rgb('#22303f'), step(0.0, 0.2, p[1])), rgb('#f2f1ec'), front);
        const head = step(0.17, 0.23, p[0] + p[1] * 0.2), ear = spot(p, [0.26, 0.07, 0.17], 0.045, 0.075), bib = spot(p, [0.27, -0.14, 0.02], 0.08, 0.2);
        return mix(mix(mix(k, rgb('#0d0f13'), head * (1 - bib)), rgb('#f7a51c'), bib * 0.85 * step(0.1, -0.02, p[1])), rgb('#f28c14'), ear);
      },
      flipper: true, tail: { n: 7, len: 0.17, fan: 0.5, w: 0.03, ink: plain('#1a212b'), cover: '#27323f' },
    },
    merlin: { // tawny owl
      shape: 'owl', eye: '#e8860f', owl: true, legs: '#c4b08a', beak: { len: 0.1, w: 0.036, h: 0.04, d: 0.02, hook: 0.85, c: '#c9b47a', tip: '#8c7a46', at: [1, 0.36] },
      paint: p => {
        const r = Math.hypot(p[1] - 0.125, Math.abs(p[2]) - 0.105), front = step(0.24, 0.31, p[0]), disc = (1 - step(0.12, 0.14, r)) * front, rim = (1 - step(0.012, 0.03, Math.abs(r - 0.15))) * front;
        const fleck = step(0.62, 0.8, Math.sin(p[0] * 61 + Math.sin(p[2] * 31) * 2) * Math.sin(Math.atan2(p[2], p[1]) * 13) * 0.5 + 0.5);
        const k = mix(mix(rgb('#7d5430'), rgb('#54361d'), step(0.05, 0.25, p[1] + jit(0.05))), rgb('#dcc39a'), under(p, -0.06));
        return mix(mix(mix(k, rgb('#3a2412'), fleck * 0.85), mix(rgb('#cdb08a'), rgb('#8d6a45'), step(0.03, 0.12, r)), disc), rgb('#2f1d10'), rim * 0.9);
      },
      wing: { long: 1.08, wide: 1.18, pri: barred('#7b5532', '#c9a877', 9), sec: barred('#6b4526', '#b89465', 7), great: barred('#64401f', '#d9c096', 4), small: ['#6b4727', '#523317'], under: barred('#c2a57c', '#8a6a44', 7) },
      tail: { n: 10, len: 0.32, fan: 0.7, w: 0.065, ink: barred('#6f4a29', '#b8945f', 7), cover: '#5e3d20' },
    },
    bolt: { // a clockwork falcon in brushed steel
      shape: 'jay', metal: { roughness: 0.27, metalness: 1 }, plates: true, eye: '#35e6ff', lit: true, legs: '#4c545c', beak: { len: 0.16, w: 0.05, h: 0.055, d: 0.035, hook: 0.5, c: '#d9a441', tip: '#a87420', metal: true },
      paint: p => mix(mix(rgb('#a9b3bb'), rgb('#59646e'), step(0.0, 0.22, p[1])), rgb('#c98a3a'), spot(p, [0.45, 0.1, 0.05], 0.1, 0.13) * 0.8),
      wing: { pri: plain('#8b969f', '#c4ccd2', 0.8), sec: plain('#7d8892', '#b9c2c9', 0.8), great: plain('#5e6973', '#8f9aa3'), small: ['#4d5760', '#56616b'], under: plain('#6c7781') },
      tail: { n: 7, len: 0.4, fan: 0.6, w: 0.06, ink: plain('#7d8892', '#c98a3a', 0.8), cover: '#59646e' },
    },
    blaze: { // firebird
      shape: 'jay', eye: '#ffb01a', lit: true, legs: '#2a1210', hot: 1, beak: { len: 0.17, w: 0.05, h: 0.056, d: 0.034, hook: 0.55, c: '#2a1613', tip: '#140a09' },
      paint: p => mix(mix(rgb('#c8260a'), rgb('#5e0f08'), step(0.02, 0.22, p[1] - p[0] * 0.3)), rgb('#f7961a'), under(p, -0.04, 0.12)),
      crest: [[0.38, 0.2, 0.95], [0.34, 0.27, 0.9], [0.29, 0.32, 0.78], [0.23, 0.3, 0.6], [0.17, 0.24, 0.45], [0.11, 0.18, 0.3]], crestInk: ['#c8260a', '#ffb629'],
      wing: { long: 1.1, pri: plain('#7a1408', '#ff8a14', 0.35), sec: plain('#a01c08', '#ffa41c', 0.45), great: plain('#b3230a', '#f0660f', 0.4), small: ['#a81e0a', '#8a1808'], under: plain('#f08a1c', '#ffc23a', 0.4) },
      tail: { n: 11, len: 0.74, fan: 0.62, w: 0.06, ink: plain('#a01c08', '#ffb01f', 0.35), cover: '#b3230a' },
    },
    midas: { // every feather cast in gold
      shape: 'finch', metal: { roughness: 0.3, metalness: 1 }, eye: '#20120a', legs: '#d9a03a', beak: { len: 0.17, w: 0.066, h: 0.066, d: 0.05, hook: 0.35, c: '#ffc45a', tip: '#e09a30', metal: true },
      paint: p => mix(rgb('#ffc863'), rgb('#e8993a'), step(0.0, 0.25, p[1])),
      crest: [[0.34, 0.12, 0.7], [0.28, 0.15, 0.62], [0.22, 0.14, 0.45], [0.16, 0.12, 0.3]], crestInk: ['#ffc863', '#ffdc93'],
      wing: { pri: plain('#e0963a', '#ffd488', 0.6), sec: plain('#e59c40', '#ffd488', 0.7), great: plain('#f0ab4c', '#ffdc93', 0.7), small: ['#ffc863', '#e8a048'], under: plain('#e8a94e') },
      tail: { n: 11, len: 0.56, fan: 0.75, w: 0.058, ink: plain('#e0963a', '#ffdc93', 0.7), cover: '#f0b04e' },
    },
  };

  /* ---- Surfaces ---------------------------------------------------------------- */
  const plumage = (look, solid) => {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: look.metal ? look.metal.roughness : look.sleek ? 0.48 : 0.74, metalness: look.metal ? look.metal.metalness : 0, side: solid ? T.FrontSide : T.DoubleSide, alphaTest: solid ? 0 : 0.4, alphaToCoverage: !solid });
    m.defines = { USE_UV: '' };
    m.onBeforeCompile = s => {
      s.uniforms.uFeather = { value: F3.maps.feather };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHot; varying float vHot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHot = aHot;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFeather; varying float vHot;')
        .replace('#include <map_fragment>', `vec3 barb = texture2D(uFeather, vUv).rgb; float close = 1.0 - smoothstep(0.004, 0.022, fwidth(vUv.y)); ${solid ? '' : 'diffuseColor.a = min(1.0, barb.g * mix(1.7, 1.0, close));'} float ridge = mix(0.94, mix(0.55, 1.2, barb.b), 0.35 + 0.65 * close); diffuseColor.rgb *= barb.r * 1.24 * ridge;`)
        
        .replace('#include <normal_fragment_maps>', `{ // each barb is a tiny ridge that catches the light
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), e1 = cross(py, normal), e2 = cross(normal, px); float det = dot(px, e1), hx = dFdx(barb.b), hy = dFdy(barb.b);
          vec3 g = close * sign(det) * (hx * e1 + hy * e2) * ${solid ? '0.0' : look.metal ? '0.0014' : '0.0065'}; vec3 bent = abs(det) * normal - g; if (abs(det) > 1e-14 && dot(bent, bent) > 1e-28) normal = normalize(bent); }`)
        .replace('#include <opaque_fragment>', `${look.metal ? '' : `float fuzz = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0); outgoingLight += diffuseColor.rgb * outgoingLight * min(fuzz, 0.5) * 0.9;`}
          
          #if NUM_DIR_LIGHTS > 0
          ${look.metal || solid ? '' : 'outgoingLight += diffuseColor.rgb * directionalLights[0].color * 0.13 * max(0.0, dot(-normal, directionalLights[0].direction)) * step(0.5, vUv.x) * step(vUv.x, 0.9); // sunlight through a thin wing'}
          #endif
          outgoingLight += diffuseColor.rgb * vHot * vHot * 3.6;\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'plume' + !!look.metal + !!solid; return m;
  };
  const smooth = (roughness, metalness = 0, glow) => {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
    if (glow) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * diffuseColor.rgb * 5.0;\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'lit'; }
    return m;
  };

  /* ---- Laying the body feathers: row by row, from the beak back ------------------- */
  const cache = new Map();
  const coat = (def, look) => {
    if (cache.has(def.id)) return cache.get(def.id);
    seed = 4242;
    const S = surface(SHAPES[look.shape]), base = new Shape(), down = new Shape(), fine = look.fine || 1, eye = eyeAt(look, S), nose = beakAt(look, S);
    base.loft(56, 48, (u, v) => { const t = u * PI, s = Math.sin(t) || 1e-4; return dim(S.at(Math.cos(t), s * Math.cos(v), s * Math.sin(v)), 0.965); }, (u, v, p) => dim(look.paint(p), look.metal ? 0.35 : 0.5));
    const size = p => { const back = 1 - step(-0.3, 0.36, p[0]), face = step(0.3, 0.44, p[0]); return lerp(lerp(0.075, 0.135, back), look.owl ? 0.05 : 0.04, face) * fine; };
    let th = 0.05, row = 0;
    while (th < PI - 0.1) {
      const at = (th, a) => S.at(Math.cos(th), Math.sin(th) * Math.cos(a), Math.sin(th) * Math.sin(a)), ring = Array.from({ length: 24 }, (_, i) => at(th, i / 24 * 2 * PI));
      const mid = ring[6], len = size(mid), wide = len * (look.plates ? 0.36 : 0.25); let round = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % 24]; round += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); });
      const n = Math.max(5, Math.round(round / (wide * 0.92)));
      for (let i = 0; i < n; i++) {
        const p = at(th + jit(0.012), (i + (row % 2) / 2 + jit(0.22)) / n * 2 * PI);
        if (Math.hypot(p[0] - eye[0], p[1] - eye[1], Math.abs(p[2]) - eye[2]) < eye[3] * 1.02 || Math.hypot(p[0] - nose[0], (p[1] - nose[1]) * 1.1, p[2]) < look.beak.h * 0.72) continue;
        const n3 = S.normal(p), away = add(p, nose, -1), k = step(0.06, 0.34, nose[0] - p[0]); let f = add(dim(unit(away), 1 - k), [-1, -0.12 * step(0.02, -0.12, p[1]), 0], k + 0.15);
        f = unit(add(add(f, n3, -dotp(f, n3)), unit(cross(n3, f)), jit(0.1)));
        const lift = (look.sleek ? 0.035 : look.metal ? 0.06 : 0.085) + rnd() * 0.05 * (look.sleek ? 0.3 : 1), l = size(p) * (0.88 + rnd() * 0.3), c = dim(look.paint(p), (0.9 + rnd() * 0.2) * (look.metal ? 1 : 0.94));
        down.feather({ p: add(p, n3, -0.004), f: add(f, n3, lift), n: n3, len: l, w: l * (look.plates ? 0.4 : 0.34), ink: t => dim(c, 0.55 + 0.45 * step(0, 0.55, t)), kind: look.plates ? 'plate' : 'down', camber: 0.22, bend: 0.1, hot: look.hot ? 0.22 : 0, flat: 0.22, rows: look.plates ? 4 : 2 });
      }
      let d = 0.002; const a0 = at(th, PI / 2); while (d < 0.2) { const b = at(th + d, PI / 2); if (Math.hypot(b[0] - a0[0], b[1] - a0[1], b[2] - a0[2]) > len * (look.plates ? 0.3 : 0.25)) break; d += 0.004; } th += d; row++;
    }
    const out = { S, base, down, eye, nose }; cache.set(def.id, out); return out;
  };
  const beakAt = (look, S) => S.at(...(look.beak.at || [1, look.shape === 'gull' ? 0.2 : 0.3]), 0, -0.03);
  const eyeAt = (look, S) => { const r = look.owl ? 0.058 : look.shape === 'gull' || look.sleek ? 0.036 : 0.042, p = look.owl ? S.at(0.36, 0.15, 0.115, -0.034) : S.at(look.shape === 'gull' ? 0.4 : 0.345, look.shape === 'gull' ? 0.13 : 0.165, 0.15, -r * 0.45); return [...p, r]; };

  /* ---- Assembly ------------------------------------------------------------------- */
  F3.makeBird = def => {
    const look = LOOKS[def.id], root = new T.Group(), body = new T.Group(); root.add(body);
    const { S, base, down, eye, nose } = coat(def, look); seed = 99;
    const plume = plumage(look), hide = plumage(look, true), horn = look.beak.metal ? smooth(0.22, 1) : smooth(0.34), wet = smooth(0.04), lit = look.lit && smooth(0.2, 0, true), scaly = look.metal ? smooth(0.3, 1) : smooth(0.6);
    const group = (p, parent = body) => { const g = new T.Group(); g.position.set(...p); parent.add(g); return g; };
    body.add(base.build(hide), down.build(plume));
    const vane = look.plates ? 'plate' : 'vane', trim = new Shape();

    /* Beak */
    const B = look.beak, horned = rgb(B.c), tipped = rgb(B.tip), sideways = (len, w, h, drop, up, tone) => new Shape().loft(22, 24, (u, v) => {
      const k = Math.pow(Math.max(0, 1 - Math.pow(u, 1.55)), 0.8), s = Math.sin(v);
      return [len * u - (1 - k) * 0, -drop * len * u * u * u * 0.55 + (s * up > 0 ? h : 0.004) * s * k, w * k * Math.cos(v) * (1 - 0.18 * Math.abs(s))];
    }, (u, v, p) => { let c = mix(tone || horned, tipped, step(0.45, 0.95, u)); if (B.spot && up < 0 && u > 0.55 && u < 0.8) c = rgb(B.spot); return dim(c, 0.8 + 0.2 * step(0, 0.3, u) - (up > 0 && Math.hypot((u - 0.3) * 1.2, Math.sin(v) - 0.5) < 0.09 ? 0.6 : 0)); });
    const upper = group(nose), jaw = group([nose[0] - 0.01, nose[1] - 0.006, 0]);
    upper.add(sideways(B.len, B.w, B.h, B.hook, 1).build(horn)); jaw.add(sideways(B.len * 0.86, B.w * 0.9, B.d, B.hook * 0.35, -1, B.low && rgb(B.low)).build(horn));

    /* Eyes: a wet dark ball that catches the sky, a thin rim of skin and a lid */
    const R = eye[3], eyes = [1, -1].map(s => {
      const g = group([eye[0], eye[1], eye[2] * s]), z = new T.Vector3(...(look.owl ? [0.9, 0.05, 0.42 * s] : [0.42, 0.14, 0.9 * s])).normalize(), x = new T.Vector3(0, 1, 0).cross(z).normalize(), y = new T.Vector3().copy(z).cross(x);
      g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
      const iris = rgb(look.eye), pupil = look.owl ? 0.62 : look.shape === 'gull' ? 0.5 : 0.72;
      g.add(new Shape().loft(28, 28, (u, v) => { const t = u * PI; return [R * Math.sin(t) * Math.cos(v), R * Math.sin(t) * Math.sin(v), R * Math.cos(t)]; }, (u, v) => { const t = u * PI; return look.lit ? dim(iris, t < 0.42 ? 0.02 : t < 1.0 ? 0.55 + 0.45 * Math.cos(v * 12) ** 2 : 0.06) : t < pupil ? [0.003, 0.003, 0.004] : t < 1.12 ? dim(iris, (0.5 + 0.7 * step(pupil, 1.05, t)) * (0.85 + 0.15 * Math.sin(v * 40))) : [0.01, 0.008, 0.007]; }).build(lit || wet));
      const near = rgb(look.ring || mix(dim(look.paint([eye[0], eye[1] + 0.03, eye[2] * s]), 0.35), [0.02, 0.016, 0.014], 0.5));
      g.add(new Shape().loft(36, 10, (u, v) => { const a = u * 2 * PI, q = R * (1.0 + 0.10 * Math.cos(v)); return [q * Math.cos(a) * 0.93, q * Math.sin(a) * 0.9, R * 0.34 + R * 0.12 * Math.sin(v)]; }, near).build(scaly));
      const lid = new T.Group(); g.add(lid); const cover = dim(look.paint([eye[0], eye[1] + 0.06, eye[2] * s]), 0.6);
      lid.add(new Shape().loft(12, 24, (u, v) => { const inside = u > 0.92, t = Math.min(1, u / 0.92) * PI * 0.5, r = R * (inside ? 1.01 : 1.05); return [r * Math.sin(t) * Math.cos(v), r * Math.cos(t), r * Math.sin(t) * Math.sin(v)]; }, cover).build(scaly));
      return { lid, side: s };
    });

    /* Wings. Feathers fan from an arm and a hand; a runs from straight back (0) to straight out (half a turn). */
    const wings = [1, -1].map(s => {
      const arm = group([0.09, 0.095, (look.shape === 'gull' ? 0.185 : look.shape === 'owl' ? 0.225 : 0.2) * s]), hand = group([0.03, 0, (look.wing?.long || 1) * 0.25 * s], arm), A = new Shape(), H = new Shape(), Ab = new Shape(), Hb = new Shape(), W = look.wing;
      if (look.flipper) {
        Ab.loft(30, 26, (u, v) => { const k = Math.pow(Math.sin(PI * Math.pow(clamp(u * 0.97 + 0.015), 0.6)), 0.55); return [-0.03 - 0.26 * u * u + 0.095 * k * Math.cos(v), 0.024 * k * Math.sin(v) - 0.03 * u * u, s * 0.6 * u]; }, (u, v) => (Math.sin(v) < -0.2 && Math.cos(v) < 0.75 ? rgb('#e6e7e6') : dim(rgb('#26323f'), 0.7 + rnd() * 0.5)));
        for (let i = 0; i < 260; i++) { const u = 0.04 + rnd() * 0.86, q = jit(0.8), k = Math.pow(Math.sin(PI * Math.pow(u, 0.6)), 0.55); A.feather({ p: [-0.03 - 0.26 * u * u + 0.09 * k * q, 0.024 * k * Math.sqrt(1 - q * q) - 0.03 * u * u, s * 0.6 * u], f: [-1, 0.05, s * (0.5 + u)], n: [q * 0.4, 1, 0], len: 0.045, w: 0.016, ink: plain(dim(rgb('#2a3644'), 0.7 + rnd() * 0.6)), camber: 0.1, bend: 0.1 }); }
      } else {
        const wide = W.wide || 1, long = W.long || 1, reach = 0.25 * long;
        const put = (G, x, y, z, a, len, w, ink, o = {}) => G.feather({ p: [x, y, s * z], f: [-Math.cos(a), o.rise || 0, s * Math.sin(a)], n: [0, o.low ? -1 : 1, 0], len, w: w * wide, ink, kind: vane, lead: (o.low ? -1 : 1) * s, bend: o.low ? -0.06 : 0.085, camber: o.low ? 0.1 : 0.2, hot: look.hot ? o.hot || 0 : 0, ...o.more });
        const bone = (G, len, r0, r1, c0) => G.loft(16, 14, (u, v) => { const k = Math.pow(Math.sin(PI * clamp(0.1 + u * 0.82)), 0.5) * (u === 0 || u === 1 ? 0 : 1) * lerp(r0, r1, u); return [0.045 + k * Math.cos(v) * 1.3 - 0.07 * u * u * (len < 0.3 * long && r1 < 0.03 ? 1 : 0), k * Math.sin(v) * 0.7, s * (len * u - 0.02)]; }, dim(rgb(c0), look.metal ? 0.5 : 0.6));
        bone(Ab, reach + 0.03, 0.034, 0.028, W.small[0]); bone(Hb, 0.18 * long, 0.026, 0.01, W.small[1]);
        for (let i = 0; i < 10; i++) { const k = i / 9; put(A, 0.015, -0.004 - i * 0.0012, 0.0 + k * reach, 0.1 + k * 0.24, 0.34 + 0.03 * k, 0.042, W.sec, { hot: 0.6, rise: 0.05 * (1 - k) }); }
        for (let i = 0; i < 11; i++) { const k = i / 9; put(A, 0.03, 0.01 - i * 0.0008, -0.01 + k * reach, 0.1 + k * 0.24, 0.215, 0.034, W.great, { hot: 0.3, rise: 0.05 * (1 - k) }); }
        for (let i = 0; i < 10; i++) { const k = i / 9; put(H, 0.018 + 0.02 * k, -0.018 + i * 0.0014, 0.005 + k * 0.19 * long, 0.34 + 1.0 * k ** 1.15, (0.4 + 0.15 * Math.sin(k * 2.3)) * long, 0.04 - k * 0.012, W.pri, { hot: 1 }); }
        for (let i = 0; i < 10; i++) { const k = i / 9; put(H, 0.03 + 0.016 * k, 0.002 + i * 0.0008, 0.005 + k * 0.17 * long, 0.33 + 0.9 * k, 0.2 - 0.05 * k, 0.03, W.great, { hot: 0.3 }); }
        for (let i = 0; i < 9; i++) { const k = i / 8; put(A, 0.02, -0.012 - i * 0.0005, 0.02 + k * reach, 0.14 + k * 0.22, 0.25, 0.04, W.under, { low: true, rise: 0.06 * (1 - k) }); put(H, 0.024, -0.024, k * 0.17 * long, 0.34 + 0.95 * k, 0.24, 0.036, W.under, { low: true }); }
        const [c0, c1] = W.small.map(rgb), soft = (G, z0, z1, turn, c, taper) => { // little feathers over the leading edge, top and bottom
          for (let r = 0; r < 5; r++) for (let i = 0; i < 13; i++) { const u = (i + (r % 2) / 2) / 13, z = lerp(z0, z1, u) + jit(0.006), thin = 1 - taper * u, x = 0.108 * thin - r * 0.026 * thin - 0.07 * u * u * taper, a = turn * u + 0.05, col = dim(mix(c, r > 2 ? c1 : c, 0.7), 0.85 + rnd() * 0.3);
            G.feather({ p: [x, 0.022 * thin + 0.012 - Math.abs(r - 1.5) * 0.004, s * z], f: [-Math.cos(a), r < 1 ? 0.16 : -0.1, s * Math.sin(a)], n: [r < 1 ? 0.7 : 0.05, 1, 0], len: 0.085, w: 0.03, ink: plain(col), camber: 0.25, bend: 0.12, kind: look.plates ? 'plate' : 'down' });
            if (r < 4) G.feather({ p: [x, -0.02 * thin - 0.006, s * z], f: [-Math.cos(a), r < 1 ? -0.16 : 0.05, s * Math.sin(a)], n: [r < 1 ? 0.7 : 0.05, -1, 0], len: 0.085, w: 0.03, ink: plain(dim(W.under(0.5), 0.85 + rnd() * 0.25)), camber: 0.2, bend: 0.1, kind: look.plates ? 'plate' : 'down' }); }
        };
        soft(A, 0.0, reach + 0.02, 0.3, c0, 0.12); soft(H, 0.0, 0.18 * long, 0.95, mix(c0, c1, 0.5), 0.6);
      }
      if (A.idx.length) arm.add(A.build(plume)); if (H.idx.length) hand.add(H.build(plume)); if (Ab.idx.length) arm.add(Ab.build(hide)); if (Hb.idx.length) hand.add(Hb.build(hide));
      return { arm, hand, side: s };
    });

    /* Tail: a fan of long feathers under a layer of short ones */
    const tail = group([-0.56, 0.0, 0]), tc = look.tail, Q = new Shape();
    for (let i = 0; i < tc.n; i++) {
      const k = i / (tc.n - 1) * 2 - 1, m = Math.abs(k), a = k * tc.fan * 0.5;
      Q.feather({ p: [0.12, 0.014 * (1 - m) + 0.004, k * 0.035], f: [-Math.cos(a), 0.02 + (look.hot ? 0.08 : 0), Math.sin(a)], n: [0, 1, 0], len: tc.len * (1 - m * 0.14) + 0.12, w: tc.w * 0.9, ink: tc.ink, kind: vane, lead: k < 0 ? -1 : 1, bend: 0.05, camber: 0.16, hot: look.hot ? 1 : 0 });
    }
    for (const y of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) { const k = (i + (r % 2) / 2) / 3 - 1, a = k * (0.2 + tc.fan * 0.3); Q.feather({ p: [0.17 - r * 0.05, y > 0 ? 0.045 - Math.abs(k) * 0.012 - r * 0.006 : -0.03 + Math.abs(k) * 0.01, k * 0.06], f: [-Math.cos(a), y > 0 ? -0.06 : 0.09, Math.sin(a)], n: [0, y, 0], len: 0.17, w: 0.045, ink: plain(dim(rgb(tc.cover), 0.85 + rnd() * 0.25)), kind: look.plates ? 'plate' : 'down', bend: 0.04 }); }
    tail.add(Q.build(plume));

    /* Crest */
    if (look.crest) for (const [x, len, up] of look.crest) for (const z of [-0.055, -0.028, 0, 0.028, 0.055]) {
      const p = S.at(x, Math.sqrt(Math.max(0.01, 0.13 - x * x * 0.35)), z * 1.4, -0.02), l = len * (1 - Math.abs(z) * 5) * (0.92 + rnd() * 0.16);
      trim.feather({ p, f: [-1, up + jit(0.06), z * 3], n: [0.6, 1, z * 6], len: l, w: 0.03 + l * 0.1, ink: plain(...look.crestInk, 0.3), bend: look.hot ? -0.2 : 0.18, camber: 0.5, hot: look.hot ? 0.8 : 0, rows: 4 });
    }
    if (trim.idx.length) body.add(trim.build(plume));

    /* Feet, tucked back against the belly in flight */
    const legC = rgb(look.legs), legs = [1, -1].map(s => {
      const hip = S.at(-0.24, -0.26, 0.09 * s, -0.02), g = group(hip), L = new Shape(), bones = look.owl ? 1.5 : look.sleek ? 1.4 : 1;
      const tube = (a, b, r0, r1) => L.loft(10, 9, (u, v) => { const d = add(b, a, -1), n = unit(cross(d, [0, 0.3, 1])), m = unit(cross(d, n)), k = (u === 0 || u === 1 ? 0 : 1) * lerp(r0, r1, u) * (1 + 0.1 * Math.cos(u * 60)); return add(add(add(a, d, u), n, k * Math.cos(v)), m, k * Math.sin(v)); }, u => dim(legC, 0.75 + 0.25 * Math.cos(u * 60)));
      tube([0, 0.02, 0], [0, -0.15, 0], 0.013 * bones, 0.010 * bones);
      for (const [x, z] of [[0.1, -0.045], [0.12, 0], [0.1, 0.045], [-0.06, 0]]) { tube([0, -0.145, 0], [x * 0.55, -0.155 - Math.abs(x) * 0.15, z * 0.8], 0.011 * bones, 0.009 * bones); tube([x * 0.53, -0.155 - Math.abs(x) * 0.15, z * 0.8], [x * 0.9, -0.21, z], 0.0095 * bones, 0.004); }
      g.add(L.build(scaly)); return g;
    });

    /* ---- Animation ---- */
    let beat = 0, clock = 0, blink = 3.5, dive = 0, lag = 0, shut = 0, squash = 0;
    const flapTo = (phase, power) => {
      const amp = look.flipper ? 0.4 + power * 0.6 : 0.42 + power * 0.62;
      for (const { arm, hand, side } of wings) {
        const up = Math.sin(phase) * amp + 0.2 + dive * 0.5, fold = Math.sin(phase - 1.05) * (0.28 + power * 0.42) - 0.08 - dive * 0.35;
        arm.rotation.set(-up * side, -dive * 0.55 * side, Math.cos(phase) * 0.2 * (0.4 + power)); // the leading edge twists into each stroke
        hand.rotation.set(-fold * side, -(dive * 0.65 + Math.max(0, Math.cos(phase)) * 0.3) * side, 0);
      }
    };
    root.userData = {
      def, body,
      /* power is 1 straight after a flap and fades to 0; vy is the bird's climb speed */
      animate(dt, power, vy = 0, dead = false) {
        const ease = r => 1 - Math.exp(-r * dt);
        clock += dt; beat += dt * (dead ? 0 : 9 + power * 24);
        dive = lerp(dive, dead ? 0.9 : clamp((-vy - 3) / 9), ease(9)); lag = lerp(lag, clamp(vy / 12, -1, 1), ease(10));
        flapTo(beat, dead ? 0 : power);
        squash = lerp(squash, power, ease(22)); body.scale.set(1 + squash * 0.02, 1 - squash * 0.03, 1 + squash * 0.015);
        tail.rotation.set(Math.sin(clock * 2.1) * 0.05, 0, -lag * 0.3 + Math.sin(beat) * 0.04); tail.scale.z = 1 + power * 0.45;
        legs.forEach((l, i) => { l.rotation.z = -1.32 + lag * 0.25 + Math.sin(clock * 5 + i * 1.3) * 0.04 + (dead ? 0.9 : 0); });
        jaw.rotation.z = -0.3 * power * (look.owl ? 0.4 : 1) - (dead ? 0.25 : 0);
        blink -= dt; if (blink < 0) blink = 1.6 + Math.random() * 3.2;
        shut = lerp(shut, dead || blink < 0.1 ? 1 : 0, ease(38));
        for (const e of eyes) e.lid.rotation.x = lerp(look.owl ? -0.85 : -1.15, 0.95, shut);
      },
      /* A still for portraits: wings raised, eyes open. */
      pose(up = 0.5) { this.animate(0, 0); flapTo(0.75, up); },
      dispose() { root.traverse(o => o.geometry?.dispose()); for (const m of [plume, hide, horn, wet, scaly, lit]) m && m.dispose(); },
    };
    root.userData.animate(0, 0);
    return root;
  };
}
