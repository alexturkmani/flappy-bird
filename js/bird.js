/* The birds. Each species has its own measured outline, drawn as a row of cross-sections from tail to beak.
   Three to four thousand soft feathers, coloured along their length, are laid over it the way they grow.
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
    constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.hot = []; this.lay = []; this.idx = []; }
    vertex(p, n, c, u, v, h, lay) { this.pos.push(...p); this.nor.push(...n); this.col.push(...c); this.uv.push(u, v); this.hot.push(h); this.lay.push(lay ? lay[0] : p[0], lay ? lay[1] : p[2]); return this.pos.length / 3 - 1; }
    build(material) {
      const g = new T.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n));
      f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('uv', this.uv, 2); f('aHot', this.hot, 1); f('aLay', this.lay, 2); g.setIndex(this.idx);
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
      for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) { const p = g(i, j); this.vertex(p, dim(N[i * nv + j], s), typeof paint === 'function' ? paint(i / nu, j / nv * 2 * PI, p) : paint, 0.97, 0.5, hot); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * nv + j, b = o + i * nv + (j + 1) % nv, c = a + nv, d = b + nv; s > 0 ? this.idx.push(a, c, b, b, c, d) : this.idx.push(a, b, c, b, d, c); }
      return this;
    }

    /* One feather. p: root, f: towards the tip, n: outward. ink(t, q): colour along it, at the point q. */
    feather({ p, f, n, len, w, ink, kind = 'down', lead = 1, bend = 0, camber = 0.2, hot = 0, rows = kind === 'down' ? 2 : 5, flat = 0.2, around, spine }) {
      f = unit(f); const s = unit(cross(f, n)), up = cross(s, f), o = this.pos.length / 3, plate = kind === 'plate', mid = rnd() < 0.5 ? 0.13 : 0.38, flip = rnd() < 0.5 ? -1 : 1;
      for (let i = 0; i <= rows; i++) {
        const t = i / rows, sag = bend * len * t * t, c = ink(t, add(p, f, len * t));
        for (let j = -1; j <= 1; j++) {
          const taper = plate ? Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.35) / 0.65) ** 2.4)) * (0.55 + 0.45 * Math.min(1, t * 4)) : 1, side = j * w * taper * (kind === 'vane' ? (j * lead > 0 ? 0.68 : 1.32) : 1);
          const q = add(add(add(p, f, len * t), s, side), up, -sag - camber * w * j * j * (0.4 + 0.6 * t));
          const u = plate ? 0.97 : kind === 'vane' ? 0.7 + (j * lead > 0 ? -0.079 : j ? 0.145 : 0) : mid + j * flip * 0.12;
          this.vertex(q, unit(add(add(up, s, j * flat), f, bend * t)), j || !spine ? c : spine(t, c), u, plate ? 0.5 : 0.02 + 0.965 * t, hot * t, around === undefined ? null : [q[0], around - side]);
        }
      }
      for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) { const a = o + i * 3 + j, b = a + 1, c = a + 3, d = c + 1; this.idx.push(a, b, c, b, d, c); }
      return this;
    }
    ball(c, p, r, nu = 14, nv = 18) { const q = Array.isArray(r) ? r : [r, r, r]; return this.loft(nu, nv, (u, v) => [p[0] + q[0] * Math.sin(u * PI) * Math.cos(v), p[1] + q[1] * Math.cos(u * PI), p[2] + q[2] * Math.sin(u * PI) * Math.sin(v)], rgb(c)); }
  }

  /* ---- Outlines: [x, top, bottom, half width] from the root of the tail to the root of the beak ---- */
  const SHAPES = {
    finch: [[-0.54, 0.05, -0.005, 0.045], [-0.42, 0.085, -0.055, 0.09], [-0.26, 0.135, -0.14, 0.155], [-0.08, 0.172, -0.198, 0.2], [0.08, 0.19, -0.205, 0.208], [0.2, 0.212, -0.168, 0.19], [0.29, 0.245, -0.105, 0.168], [0.37, 0.255, -0.04, 0.154], [0.44, 0.235, 0.005, 0.128], [0.5, 0.19, 0.035, 0.09], [0.535, 0.148, 0.055, 0.055]],
    cardinal: [[-0.54, 0.05, -0.005, 0.045], [-0.42, 0.085, -0.055, 0.09], [-0.26, 0.135, -0.145, 0.155], [-0.08, 0.172, -0.205, 0.198], [0.08, 0.195, -0.205, 0.205], [0.2, 0.222, -0.165, 0.186], [0.29, 0.262, -0.1, 0.166], [0.37, 0.27, -0.042, 0.152], [0.44, 0.235, -0.01, 0.13], [0.49, 0.19, 0.015, 0.1], [0.52, 0.16, 0.035, 0.072]],
    jay: [[-0.56, 0.05, -0.005, 0.045], [-0.44, 0.08, -0.05, 0.085], [-0.28, 0.125, -0.12, 0.145], [-0.1, 0.16, -0.175, 0.188], [0.07, 0.182, -0.185, 0.196], [0.19, 0.208, -0.152, 0.178], [0.28, 0.24, -0.095, 0.158], [0.36, 0.247, -0.035, 0.145], [0.44, 0.222, 0.005, 0.12], [0.51, 0.175, 0.04, 0.08], [0.55, 0.14, 0.065, 0.045]],
    gull: [[-0.6, 0.045, -0.01, 0.05], [-0.48, 0.08, -0.045, 0.1], [-0.3, 0.125, -0.11, 0.158], [-0.1, 0.155, -0.165, 0.198], [0.08, 0.165, -0.175, 0.2], [0.22, 0.17, -0.14, 0.172], [0.32, 0.185, -0.08, 0.138], [0.41, 0.2, -0.03, 0.122], [0.49, 0.19, 0.0, 0.108], [0.56, 0.155, 0.02, 0.078], [0.61, 0.12, 0.035, 0.044]],
    penguin: [[-0.6, 0.02, -0.05, 0.05], [-0.5, 0.07, -0.115, 0.115], [-0.34, 0.115, -0.185, 0.185], [-0.14, 0.145, -0.225, 0.222], [0.06, 0.15, -0.215, 0.215], [0.2, 0.15, -0.165, 0.18], [0.31, 0.155, -0.09, 0.135], [0.4, 0.165, -0.04, 0.112], [0.48, 0.16, -0.01, 0.1], [0.55, 0.125, 0.015, 0.07], [0.595, 0.09, 0.03, 0.036]],
    owl: [[-0.52, 0.055, -0.01, 0.06], [-0.4, 0.105, -0.075, 0.125], [-0.24, 0.165, -0.165, 0.2], [-0.06, 0.205, -0.215, 0.238], [0.1, 0.235, -0.205, 0.245], [0.21, 0.268, -0.165, 0.248], [0.3, 0.28, -0.12, 0.246], [0.37, 0.27, -0.09, 0.232], [0.415, 0.24, -0.06, 0.2], [0.44, 0.195, -0.015, 0.145], [0.455, 0.145, 0.03, 0.085], [0.462, 0.1, 0.07, 0.025]],
    raptor: [[-0.56, 0.05, -0.01, 0.055], [-0.44, 0.09, -0.06, 0.105], [-0.28, 0.14, -0.135, 0.17], [-0.1, 0.18, -0.19, 0.215], [0.08, 0.2, -0.19, 0.218], [0.2, 0.208, -0.145, 0.186], [0.29, 0.225, -0.085, 0.155], [0.37, 0.235, -0.035, 0.142], [0.45, 0.22, 0.0, 0.118], [0.51, 0.185, 0.025, 0.084], [0.54, 0.158, 0.045, 0.056]],
  };
  const surface = rows => {
    const n = rows.length, slope = rows.map((r, i) => { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(n - 1, i + 1)]; return r.map((_, k) => (b[k] - a[k]) / (b[0] - a[0])); });
    const cut = x => { // the cross-section at x: middle, half height, half width
      x = clamp(x, rows[0][0], rows[n - 1][0]); let i = 0; while (i < n - 2 && x > rows[i + 1][0]) i++;
      const a = rows[i], b = rows[i + 1], d = b[0] - a[0], t = (x - a[0]) / d, t2 = t * t, t3 = t2 * t, at = k => (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * d * slope[i][k] + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * d * slope[i + 1][k];
      const top = at(1), low = at(2); return [(top + low) / 2, (top - low) / 2, at(3)];
    };
    /* a runs from 0 on the back to pi under the belly; past it, up the other side */
    const at = (x, a, lift = 0) => { const [m, h, w] = cut(x); return [x, m + (h + lift) * Math.cos(a), (w + lift) * Math.sin(a)]; }, e = 0.006, x0 = rows[0][0], x1 = rows[n - 1][0];
    const back = (x, a) => add(at(Math.max(x0, x - e), a), at(Math.min(x1, x + e), a), -1), normal = (x, a) => { const c = unit(cross(back(x, a), add(at(x, a + 0.05), at(x, a - 0.05), -1))); return c; };
    return { at, normal, back, x0, x1, high: p => { const [m, h] = cut(p[0]); return clamp((p[1] - m) / h, -1, 1); } };
  };

  /* ---- What makes each species itself ---------------------------------------- */
  /* paint(p, h, e): p is the place on the body, h its height there from -1 (belly) to 1 (back), e its place seen from the eye. */
  const far = (e, x, y, rx, ry = rx) => Math.hypot((e[0] - x) / rx, (e[1] - y) / ry), blot = (e, x, y, rx, ry, soft = 0.25) => 1 - step(1 - soft, 1 + soft, far(e, x, y, rx, ry));
  const plain = (a, b = a, from = 0.6) => { a = rgb(a); b = rgb(b); return t => mix(dim(a, 0.72 + 0.28 * step(0, 0.35, t)), b, step(from, Math.min(1, from + 0.22), t)); };
  const barred = (a, b, n, tip) => { a = rgb(a); b = rgb(b); tip = tip && rgb(tip); return Object.assign(t => (tip && t > 0.87 ? tip : mix(a, b, step(0.35, 0.65, Math.sin(t * n * PI) * 0.5 + 0.4))), { rows: n * 3 }); };
  const C = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rgb(v)]));
  const look = (colours, paint) => { const c = C(colours); return (p, h, e) => paint(c, p, h, e); };
  const LOOKS = {
    sunny: { // American goldfinch, male in summer
      shape: 'finch', eye: '#1c0f08', eyeAt: [0.425, 1.12, 0.026], legs: '#b07f68', beak: { len: 0.15, w: 0.056, h: 0.052, d: 0.046, p: 1.15, q: 0.92, hook: 0.08, c: '#e39a62', tip: '#b9683c' },
      paint: look({ y: '#f2bb0c', o: '#c98f08', pale: '#f7d75a', w: '#f3ecd6', k: '#0b0a09' }, (c, p, h, e) => {
        let k = mix(mix(c.y, c.pale, step(0.0, -0.9, h) * 0.35), c.o, step(0.35, 0.95, h) * step(0.3, 0.1, p[0]) * 0.55); k = mix(k, c.w, step(-0.3, -0.46, p[0]) * 0.92);
        return mix(k, c.k, step(0.022, 0.034, e[1] - Math.max(0, -0.02 - e[0]) * 0.55) * step(-0.115, -0.085, e[0]));
      }),
      wing: { pri: plain('#12100e', '#3d3830', 0.93), sec: plain('#12100e', '#ebe4d4', 0.86), great: plain('#12100e', '#f2ecdc', 0.74), small: ['#d9a30b', '#12100e'], under: plain('#a9a497') },
      tail: { n: 12, len: 0.34, fan: 0.34, w: 0.036, notch: 0.1, ink: plain('#100e0c', '#dcd6c8', 0.86), cover: '#f1ead4' },
    },
    ruby: { // northern cardinal
      shape: 'cardinal', eye: '#170b07', eyeAt: [0.415, 1.1, 0.027], legs: '#7a4a40', beak: { len: 0.145, w: 0.076, h: 0.066, d: 0.062, p: 1.25, q: 0.8, hook: 0.22, c: '#e2582e', tip: '#cf4a26' },
      paint: look({ r: '#c01412', d: '#7c1a17', b: '#cf2a1e', k: '#0a0706' }, (c, p, h, e) => {
        const k = mix(mix(c.r, c.b, step(0.1, -0.8, h) * 0.6), c.d, step(0.3, 0.9, h) * step(0.32, 0.12, p[0]) * 0.75);
        return mix(k, c.k, Math.max(blot(e, 0.085, -0.03, 0.07, 0.07), blot(e, 0.06, -0.1, 0.085, 0.045)));
      }),
      crest: { from: 0.45, to: 0.24, len: 0.17, up: 0.95, wide: 0.24 }, crestInk: ['#c01412', '#cf2a1e'],
      wing: { pri: plain('#8a1a17', '#4a1c19', 0.6), sec: plain('#8f1b18', '#6a1c19', 0.8), great: plain('#98201c', '#a62a24', 0.8), small: ['#b01a17', '#981c19'], under: plain('#c9705f') },
      tail: { n: 12, len: 0.52, fan: 0.3, w: 0.04, ink: plain('#8f1a17', '#741a17', 0.7), cover: '#8a1c19' },
    },
    azure: { // blue jay
      shape: 'jay', eye: '#120a06', eyeAt: [0.43, 1.12, 0.026], legs: '#26262b', beak: { len: 0.2, w: 0.04, h: 0.037, d: 0.03, p: 1.9, q: 0.8, hook: 0.1, c: '#1d1e22', tip: '#0f1013' },
      paint: look({ b: '#5b80b4', d: '#46689c', w: '#e4e6e8', g: '#b9bdc3', k: '#0b0c11' }, (c, p, h, e) => {
        const face = step(-0.12, -0.06, e[0]) * step(0.04, 0.01, e[1] - Math.max(0, e[0]) * 0.1), low = step(0.12, -0.2, h);
        let k = mix(mix(c.b, c.d, step(0.4, 0.9, h)), mix(c.g, c.w, step(-0.4, -0.9, h) * 0.8 + step(-0.3, -0.5, p[0])), low); k = mix(k, c.w, Math.max(face, blot(e, -0.03, -0.1, 0.12, 0.1)));
        const line = -0.135 + step(0.6, -1, h) * 0.10, collar = 1 - step(0.011, 0.026, Math.abs(e[0] - line)); return mix(k, c.k, Math.max(collar * step(1, 0.75, h), blot(e, 0.06, 0.004, 0.05, 0.013, 0.5)));
      }),
      crest: { from: 0.45, to: 0.24, len: 0.13, up: 0.6, wide: 0.32 }, crestInk: ['#5f84ba', '#7c9cca'],
      wing: { pri: barred('#3f6fb0', '#365f98', 3), sec: barred('#2f68b4', '#0e1320', 13, '#eef0f2'), great: barred('#3a78c4', '#0e1320', 9, '#eef0f2'), small: ['#5b80b4', '#4673b2'], under: plain('#a7adb6') },
      tail: { n: 12, len: 0.54, fan: 0.36, w: 0.042, ink: barred('#356cb4', '#10172a', 17, '#eef0f2'), cover: '#5478ac' },
    },
    captain: { // herring gull
      shape: 'gull', eye: '#dcc66a', ring: '#d98a2a', pupil: 0.62, eyeAt: [0.495, 1.05, 0.024], legs: '#d9a39c', beak: { len: 0.21, w: 0.036, h: 0.034, d: 0.034, p: 3.2, q: 0.62, hook: 0.3, c: '#e6b53a', tip: '#e2bd58', spot: '#c42a1c' },
      paint: look({ w: '#eceeee', g: '#7f8c97' }, (c, p, h) => mix(c.w, c.g, step(0.3, 0.55, h) * step(0.26, 0.14, p[0]) * step(-0.46, -0.38, p[0]))),
      wing: { long: 1.42, wide: 1.02, pri: t => (t > 0.955 ? rgb('#e9ebec') : mix(rgb('#808d98'), rgb('#111214'), step(0.5, 0.6, t))), sec: plain('#7f8c97', '#f1f2f2', 0.84), great: plain('#828f9a', '#8d99a3'), small: ['#7f8c97', '#7d8a95'], under: plain('#e3e6e8') },
      tail: { n: 12, len: 0.34, fan: 0.62, w: 0.05, ink: plain('#eceeee'), cover: '#eceeee' },
    },
    waddles: { // king penguin, as it flies under water
      shape: 'penguin', fine: 0.55, sleek: true, eye: '#2a140a', eyeAt: [0.475, 1.12, 0.022], legs: '#202226', beak: { len: 0.27, w: 0.03, h: 0.026, d: 0.022, p: 2, q: 0.8, hook: 0.26, c: '#17181c', tip: '#0f1013', low: '#d9713a' },
      paint: look({ g: '#5a6878', d: '#39475a', w: '#f1efe8', k: '#0c0d10', o: '#f39a1c', y: '#f7cf6a' }, (c, p, h, e) => {
        const edge = -0.12 + 0.1 * step(0.1, 0.3, p[0]); let k = mix(c.w, mix(c.g, c.d, step(0.2, 0.9, h)), step(edge - 0.04, edge + 0.04, h)); k = mix(k, c.k, (1 - step(0.05, 0.12, Math.abs(h - edge - 0.05))) * step(0.36, 0.2, p[0]) * 0.9);
        k = mix(k, mix(c.o, c.y, step(0.34, 0.16, p[0])), step(-0.35, -0.62, h) * step(0.1, 0.22, p[0]) * step(0.44, 0.36, p[0]) * step(0.08, 0.24, p[0])); k = mix(k, c.k, step(0.335, 0.375, p[0] + h * 0.03));
        return mix(k, c.o, Math.max(blot(e, -0.1, -0.022, 0.045, 0.036), blot(e, -0.155, -0.055, 0.055, 0.022, 0.4)));
      }),
      flipper: true, tail: { n: 9, len: 0.14, fan: 0.4, w: 0.02, ink: plain('#1c2128'), cover: '#3a4656' },
    },
    merlin: { // tawny owl
      shape: 'owl', eye: '#120a07', ring: '#b98f86', eyeAt: [0.4475, 1.02, 0.042], owl: true, legs: '#c9b48e', beak: { len: 0.085, w: 0.03, h: 0.034, d: 0.016, p: 1.8, q: 0.7, hook: 1.1, c: '#d2c08a', tip: '#a8935a', droop: -0.75 },
      paint: look({ b: '#7a5433', d: '#4a301b', l: '#cdb28a', w: '#e6d6b8', k: '#2a190e', f: '#a98862', g: '#cbb391' }, (c, p, h, e) => {
        const a = Math.atan2(p[2], h), belly = step(0.05, -0.3, h), mottle = 0.5 + 0.5 * Math.sin(p[0] * 31 + a * 6) * Math.sin(a * 11 - p[0] * 17);
        let k = mix(mix(c.b, c.d, mottle * 0.85), mix(c.w, c.l, mottle * 0.7), belly); k = mix(k, c.w, blot([Math.abs(p[2]) - 0.17, p[0] - 0.02, 0], 0, 0, 0.02, 0.16) * step(0.4, 0.7, h) * 0.5);
        const r = Math.hypot(e[1] * 0.9 - 0.004, e[2] * 1.05), front = step(0.33, 0.39, p[0]), ring = 0.5 + 0.5 * Math.sin(r * 150), disc = mix(mix(c.f, c.g, ring * 0.5), c.w, Math.max(blot([Math.abs(p[2]), e[1], 0], 0.036, 0.055, 0.02, 0.075, 0.6), blot([Math.abs(p[2]), e[1], 0], 0.03, -0.075, 0.045, 0.03, 0.6)) * 0.85);
        return mix(mix(k, disc, front * step(0.150, 0.132, r)), c.k, front * (1 - step(0.008, 0.02, Math.abs(r - 0.146))) * 0.85 * step(-0.02, 0.05, Math.abs(p[2])));
      }),
      streak(p, h, tone) { // a dark line down the middle of each feather, broken by bars on the belly
        const face = step(0.30, 0.36, p[0]), dark = rgb('#25150b'), k = Math.min(1, tone * (1 - face) * (0.8 + rnd() * 0.5)); return (t, c) => mix(c, dark, k * step(0.1, 0.4, t) * (h < -0.1 ? 0.65 + 0.35 * Math.cos(t * 12) : 0.8));
      },
      wing: { long: 1.1, wide: 1.25, pri: barred('#74502f', '#c4a478', 9), sec: barred('#694628', '#ad8b60', 7), great: barred('#5f3f23', '#cbb087', 4), small: ['#6b482a', '#4d321c'], under: barred('#cbb28c', '#957750', 7) },
      tail: { n: 12, len: 0.32, fan: 0.55, w: 0.05, ink: barred('#6c492a', '#a98559', 8), cover: '#62422a' },
    },
    bolt: { // a clockwork falcon in brushed steel
      shape: 'raptor', metal: { roughness: 0.3, metalness: 1 }, plates: true, eye: '#35e6ff', lit: true, brow: true, eyeAt: [0.435, 1.08, 0.03], legs: '#4c545c', beak: { len: 0.105, w: 0.05, h: 0.056, d: 0.03, p: 1.9, q: 0.62, hook: 1.0, c: '#b98f4a', tip: '#8a6a38', metal: true },
      paint: look({ s: '#a7b0b7', d: '#4c565f', b: '#b98a4a' }, (c, p, h, e) => mix(mix(c.s, c.d, step(0.0, 0.8, h)), c.d, Math.max(blot(e, 0.0, 0.05, 0.12, 0.05), blot(e, 0.0, -0.06, 0.022, 0.06)))),
      wing: { long: 1.2, pri: plain('#7d8892', '#aab3ba', 0.85), sec: plain('#7a858f', '#a7b0b8', 0.85), great: plain('#5e6973', '#86919a'), small: ['#4d5760', '#56616b'], under: plain('#8a959e') },
      tail: { n: 9, len: 0.4, fan: 0.42, w: 0.048, ink: plain('#76818b', '#b98a4a', 0.88), cover: '#59646e' },
    },
    blaze: { // firebird: an eagle in the colours of a live coal
      shape: 'raptor', eye: '#f0a020', pupil: 0.62, brow: true, eyeAt: [0.435, 1.08, 0.031], legs: '#c98a3a', hot: 1, beak: { len: 0.115, w: 0.05, h: 0.056, d: 0.03, p: 1.9, q: 0.62, hook: 1.0, c: '#2c2220', tip: '#120d0c', cere: '#d9992e' },
      paint: look({ r: '#a82410', d: '#43100a', o: '#e07a18', y: '#f2a62c' }, (c, p, h) => mix(mix(mix(c.o, c.r, step(-0.75, 0.05, h)), c.d, step(0.15, 0.85, h) * step(0.42, 0.1, p[0]) * 0.85), c.y, step(0.3, 0.42, p[0]) * step(-0.5, 0.7, h) * 0.55)),
      crest: { from: 0.43, to: 0.2, len: 0.17, up: 0.32, wide: 0.45 }, crestInk: ['#c2490f', '#f2a62c'],
      wing: { long: 1.2, wide: 1.1, pri: plain('#5a130a', '#f07c14', 0.55), sec: plain('#7c1b0b', '#ee8a1a', 0.68), great: plain('#8c220d', '#d9600f', 0.66), small: ['#8a200e', '#641409'], under: plain('#d9741a', '#f2a62c', 0.5) },
      tail: { n: 12, len: 0.66, fan: 0.5, w: 0.05, notch: -0.35, ink: plain('#7c1b0b', '#f59a20', 0.6), cover: '#a82c10' },
    },
    midas: { // an eagle with every feather cast in gold
      shape: 'raptor', metal: { roughness: 0.34, metalness: 1 }, plates: true, eye: '#1a0f08', brow: true, eyeAt: [0.435, 1.08, 0.031], legs: '#d9a03a', beak: { len: 0.12, w: 0.052, h: 0.058, d: 0.032, p: 1.9, q: 0.62, hook: 1.0, c: '#f2b850', tip: '#d99a3a', metal: true },
      paint: look({ a: '#f7bf5a', b: '#d98f34' }, (c, p, h) => mix(c.a, c.b, step(-0.1, 0.9, h))),
      wing: { long: 1.2, wide: 1.1, pri: plain('#d68f36', '#f5c777', 0.8), sec: plain('#db9640', '#f5c777', 0.8), great: plain('#e6a349', '#f7cf86', 0.8), small: ['#f2b75a', '#dd9844'], under: plain('#e0a24a') },
      tail: { n: 12, len: 0.44, fan: 0.55, w: 0.05, ink: plain('#d68f36', '#f5c777', 0.85), cover: '#e6a84a' },
    },
  };

  /* ---- Surfaces ---------------------------------------------------------------- */
  /* Hair-fine strands and the locks they gather into, running the way the feathers grow. Each fades out before it is too small to draw. */
  const GRAIN = `
    float speck(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float cloud(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y); }
    float strands() {
      vec2 q = vLay + 7.0; q.y += (cloud(q * vec2(9.0, 26.0)) - 0.5) * 0.02; float px = fwidth(vLay.y);
      return (cloud(q * vec2(14.0, 330.0)) - 0.5) * (1.0 - smoothstep(0.0012, 0.0032, px)) + (cloud(q * vec2(11.0, 135.0) + 40.0) - 0.5) * 0.9 * (1.0 - smoothstep(0.0025, 0.008, px)) + (cloud(q * vec2(7.0, 40.0) + 90.0) - 0.5) * 0.4;
    }`;
  const plumage = (look, solid, wing) => {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: look.metal ? look.metal.roughness : look.sleek ? 0.48 : 0.74, metalness: look.metal ? look.metal.metalness : 0, side: solid ? T.FrontSide : T.DoubleSide, alphaTest: solid ? 0 : 0.4, ...(solid ? {} : F3.CUT) });
    m.defines = { USE_UV: '' };
    m.onBeforeCompile = s => {
      s.uniforms.uFeather = { value: F3.maps.feather };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHot; attribute vec2 aLay; varying float vHot; varying vec2 vLay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHot = aHot; vLay = aLay;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFeather; varying float vHot; varying vec2 vLay;' + GRAIN)
        .replace('#include <map_fragment>', `vec3 barb = texture2D(uFeather, vUv).rgb; float close = 1.0 - smoothstep(0.004, 0.022, fwidth(vUv.y)); ${solid ? '' : 'diffuseColor.a = min(1.0, barb.g * mix(1.9, 1.05, close));'} float ridge = mix(1.0, mix(0.72, 1.28, barb.b), 0.25 + 0.75 * close); diffuseColor.rgb *= barb.r * 1.13 * ridge;
          bool vane = vUv.x > 0.56 && vUv.x < 0.92; float grain = vane ? 0.0 : strands(); diffuseColor.rgb *= 1.0 + grain * ${look.metal ? '0.25' : look.sleek ? '0.3' : '0.5'};
          if (vane) { float across = clamp((vUv.x - 0.621) / 0.224, 0.0, 1.0); diffuseColor.rgb *= mix(1.12, 0.74, smoothstep(0.1, 0.95, across)) * (1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.004, abs(vUv.x - 0.7)))); } // each quill is shaded by the one lying over it`)
        
        .replace('#include <normal_fragment_maps>', `{ // each barb is a tiny ridge that catches the light
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), e1 = cross(py, normal), e2 = cross(normal, px); float det = dot(px, e1), relief = barb.b * ${look.metal ? '0.4' : '0.35'} + grain * ${look.sleek ? '0.25' : '0.55'}, hx = dFdx(relief), hy = dFdy(relief);
          vec3 g = sign(det) * (hx * e1 + hy * e2) * ${solid ? '0.0' : look.metal ? '0.0014' : '0.0034'}; vec3 bent = abs(det) * normal - g; if (abs(det) > 1e-14 && dot(bent, bent) > 1e-28) normal = normalize(bent); }`)
        .replace('#include <lights_fragment_end>', `
          #if defined( RE_IndirectDiffuse )
          iblIrradiance = mix(vec3(dot(iblIrradiance, vec3(0.3, 0.6, 0.1))), iblIrradiance, 0.4); // deep plumage scatters the light, so grass tints it only a little
          #endif
          #include <lights_fragment_end>`)
        .replace('#include <opaque_fragment>', `${look.metal ? '' : `float fuzz = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0); outgoingLight += diffuseColor.rgb * outgoingLight * min(fuzz, 0.5) * 0.9;`}
          
          #if NUM_DIR_LIGHTS > 0
          ${look.metal || solid ? '' : `outgoingLight += diffuseColor.rgb * directionalLights[0].color * ${wing ? '0.12' : '0.03'} * max(0.0, dot(-normal, directionalLights[0].direction)); // sunlight through a thin wing`}
          #endif
          outgoingLight += diffuseColor.rgb * vHot * vHot * 3.6;\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'plume' + !!look.metal + !!solid + !!wing; return m;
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
    const S = surface(SHAPES[look.shape]), base = new Shape(), down = new Shape(), fine = look.fine || 1, [ex, ea, R] = look.eyeAt, eye = [...add(S.at(ex, ea), S.normal(ex, ea), look.owl ? -R * 0.72 : -R * 0.5), R], end = S.at(S.x1, PI / 2), nose = [S.x1 - 0.012, end[1], 0];
    const seen = p => look.paint([p[0], p[1], Math.abs(p[2])], S.high(p), [p[0] - eye[0], p[1] - eye[1], Math.abs(p[2]) - eye[2]]);
    base.loft(64, 40, (u, v) => { const k = u < 0.06 ? 0 : u > 0.985 ? 1 : (u - 0.06) / 0.925, q = S.at(lerp(S.x0, S.x1, k), v, -0.004); return u < 0.001 || u > 0.999 ? [q[0], S.at(q[0], PI / 2)[1], 0] : q; }, (u, v, p) => dim(seen(p), look.metal ? 0.35 : 0.84));
    const plates = look.plates, len = x => { const back = 1 - step(-0.3, 0.3, x), face = step(0.24, 0.42, x); return lerp(lerp(0.092, 0.14, back), look.owl ? 0.05 : 0.038, face) * fine * (plates ? 0.9 : 1); };
    const lay = (x, a, l, o = {}) => {
      const n = S.normal(x, a), p = S.at(x, a), tone = (0.965 + rnd() * 0.07) * (1 + 0.04 * Math.sin(x * 23 + a * 5) * Math.sin(a * 11)); let f = unit(S.back(x, a)); f = unit(add(f, unit(cross(n, f)), jit(plates ? 0.03 : 0.13)));
      const lift = (o.lift || 0) + (look.sleek ? 0.02 : look.metal ? 0.05 : 0.045) + rnd() * (look.sleek ? 0.01 : 0.05);
      down.feather({ p: add(p, n, -0.003), f: add(f, n, lift), n, len: l, w: l * (plates ? 0.36 : 0.3), ink: (t, q) => dim(o.ink ? o.ink(t) : seen(q), tone * (plates ? 1 : 0.8 + 0.2 * step(0, 0.5, t))), kind: plates ? 'plate' : 'down', camber: 0.12, bend: 0.1, hot: look.hot ? 0.12 : 0, flat: plates ? 0.2 : 0.09, rows: plates ? 4 : look.streak ? 3 : 2, around: a * 0.2, spine: look.streak && !o.ink ? look.streak(p, S.high(p), tone) : undefined });
    };
    let x = S.x1 - 0.004, row = 0;
    while (x > S.x0 + 0.02) {
      const l = len(x), p = S.at(x, 0), q = S.at(x, PI / 2), h = Math.abs(p[1] - q[1]), w = q[2], round = PI * (3 * (h + w) - Math.sqrt((3 * h + w) * (h + 3 * w))), n = Math.max(12, Math.round(round / (l * (plates ? 0.4 : 0.26))));
      for (let i = 0; i < n; i++) {
        const a = (i + (row % 2) / 2 + jit(plates ? 0.04 : 0.35)) / n * 2 * PI - PI, xx = clamp(x + jit(plates ? 0 : l * 0.1), S.x0, S.x1), k = S.at(xx, a);
        if (Math.hypot(k[0] - eye[0], k[1] - eye[1], Math.abs(k[2]) - eye[2]) < R * (look.owl ? 1.02 : 0.98)) continue;
        lay(xx, a, l * (0.85 + rnd() * 0.35));
      }
      let d = 0.0005; for (; d < 0.1; d += 0.0008) { const a = S.at(x - d, 0), b = S.at(x - d, PI / 2), c = S.at(x - d, PI); if ((Math.hypot(a[0] - p[0], a[1] - p[1]) + Math.hypot(b[0] - q[0], b[2] - q[2]) * 2 + Math.hypot(d, c[1] - S.at(x, PI)[1])) / 4 > l * (plates ? 0.3 : 0.2)) break; }
      x -= d; row++;
    }
    if (look.wing) { // long shoulder feathers close the gap between back and wing
      const [c0, c1] = look.wing.small.map(rgb);
      for (const s of [1, -1]) for (let k = 0; k < 5; k++) for (let i = 0; i < 9; i++) { const own = S.at(0.12 - k * 0.055, 0.7 + i * 0.06), c = mix(seen(own), mix(c0, c1, look.shape === 'finch' ? 0 : 0.3), clamp(i / 5 - 0.2)); lay(0.14 - k * 0.055 + jit(0.01), s * (0.72 + i * 0.075), 0.15, { ink: () => c, lift: 0.03 }); }
    }
    if (look.brow) for (const s of [1, -1]) for (let i = 0; i < 16; i++) { // the heavy brow of a hunter
      const k = i / 15, q = [eye[0] + R * lerp(1.25, -1.1, k), eye[1] + R * (0.72 + 0.35 * Math.sin(k * 2.4)), s * (eye[2] + R * (0.35 + 0.35 * Math.sin(k * PI)))], c = seen(add(q, [0, 0.03, 0]));
      down.feather({ p: q, f: [-1, 0.12, s * 0.25], n: [0.1, 1, s * 0.5], len: 0.06, w: 0.02, ink: () => dim(c, 0.8), kind: plates ? 'plate' : 'down', camber: 0.2, rows: plates ? 4 : 2 });
    }
    for (const s of plates || look.sleek || look.owl ? [] : [1, -1]) for (let i = 0; i < 34; i++) { // tiny feathers round the eye
      const n = S.normal(ex, ea * s), side = unit(cross(n, [0, 1, 0])), up = cross(side, n), t = i / 34 * 2 * PI, o = add(dim(side, Math.cos(t)), up, Math.sin(t)), q = add(add([eye[0], eye[1], eye[2] * s], o, R * 0.93), n, R * 0.2);
      const c = dim(seen(add(q, o, 0.012)), 0.86 + rnd() * 0.14); down.feather({ p: q, f: add(add(o, [-0.7, 0, 0]), n, -0.08), n, len: 0.03, w: 0.0085, ink: () => c, camber: 0.1, flat: 0.08 });
    }
    const out = { S, base, down, eye, nose, seen }; cache.set(def.id, out); return out;
  };

  /* ---- Assembly ------------------------------------------------------------------- */
  F3.makeBird = def => {
    const look = LOOKS[def.id], root = new T.Group(), body = new T.Group(); root.add(body);
    const { S, base, down, eye, nose, seen } = coat(def, look); seed = 99;
    const plume = plumage(look), sail = plumage(look, false, true), hide = plumage(look, true), horn = look.beak.metal ? smooth(0.22, 1) : smooth(0.34), wet = smooth(0.04), lit = look.lit && smooth(0.2, 0, true), scaly = look.metal ? smooth(0.3, 1) : smooth(0.6);
    const group = (p, parent = body) => { const g = new T.Group(); g.position.set(...p); parent.add(g); return g; };
    const coatMesh = down.build(plume); coatMesh.castShadow = false; body.add(base.build(hide), coatMesh); // the skin throws the shadow, so feathers do not speckle each other
    const vane = look.plates ? 'plate' : 'vane', trim = new Shape();

    /* Beak: each half narrows along its own curve; the upper one may hook over the lower */
    const B = look.beak, horned = rgb(B.c), tipped = rgb(B.tip), cere = B.cere && rgb(B.cere), half = (len, w, h, drop, up, tone) => new Shape().loft(34, 26, (u, v) => {
      const k = Math.pow(Math.max(0, 1 - Math.pow(u, B.p)), B.q), s = Math.sin(v), own = s * up > 0, ridge = own ? Math.pow(Math.abs(s), 0.86) * Math.sign(s) : s;
      return [len * u * (1 - 0.10 * drop * u * u), -drop * len * 0.5 * u ** 3.2 + (own ? h : 0.005) * ridge * k, w * k * Math.cos(v) * (1 - 0.22 * Math.abs(s)) * (1 - 0.25 * u)];
    }, (u, v, p) => {
      let c = mix(tone || horned, tipped, step(0.4, 0.95, u)); if (cere && up > 0) c = mix(c, cere, step(0.36, 0.16, u) * 0.85); if (B.spot && up < 0) c = mix(c, rgb(B.spot), 1 - step(0.07, 0.12, Math.abs(u - 0.8)));
      const nostril = up > 0 && Math.sin(v) > 0 ? 1 - step(0.012, 0.035, Math.hypot((u - 0.17) * 0.45, (Math.sin(v) - 0.55) * 0.3)) : 0, lip = 1 - step(0.0, 0.2, Math.abs(Math.sin(v))); return dim(c, (0.93 + 0.07 * Math.sin(u * 60 + Math.sin(v * 3))) * (1 - 0.85 * nostril) * (1 - 0.35 * lip));
    });
    const upper = group(nose), jaw = group([nose[0] - 0.006, nose[1] - 0.003, 0]), droop = B.droop || 0; upper.rotation.z = droop;
    upper.add(half(B.len, B.w, B.h, B.hook, 1).build(horn)); jaw.add(half(B.len * (B.hook > 0.35 ? 0.86 : 0.95), B.w * 0.9, B.d, B.hook * 0.3, -1, B.low && rgb(B.low)).build(horn));

    /* Eyes: a wet dark ball set into the head, a thin rim of skin and a lid */
    const R = eye[3], eyes = [1, -1].map(s => {
      const out = look.owl ? [0.94, 0.02, 0.3] : S.normal(look.eyeAt[0], look.eyeAt[1]), g = group([eye[0], eye[1], eye[2] * s]), z = new T.Vector3(out[0] + (look.owl ? 0 : 0.12), out[1] * 0.5, out[2] * s).normalize(), x = new T.Vector3(0, 1, 0).cross(z).normalize(), y = new T.Vector3().copy(z).cross(x);
      g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
      const iris = rgb(look.eye), pupil = look.pupil || 0.78;
      g.add(new Shape().loft(28, 28, (u, v) => { const t = u * PI; return [R * Math.sin(t) * Math.cos(v), R * Math.sin(t) * Math.sin(v), R * Math.cos(t) * 0.92]; }, (u, v) => { const t = u * PI; return look.lit ? dim(iris, t < 0.42 ? 0.02 : t < 1.0 ? 0.4 + 0.35 * Math.cos(v * 12) ** 2 : 0.04) : t < pupil ? [0.003, 0.003, 0.004] : t < 1.2 ? dim(iris, (0.45 + 0.55 * step(pupil, 1.0, t)) * (0.85 + 0.15 * Math.sin(v * 34)) * (1 - 0.6 * step(1.05, 1.2, t))) : [0.01, 0.008, 0.007]; }).build(lit || wet));
      const skin = look.ring ? rgb(look.ring) : mix(dim(seen([eye[0] - R * 1.3, eye[1], eye[2] * s]), 0.22), [0.018, 0.015, 0.013], 0.55);
      g.add(new Shape().loft(40, 10, (u, v) => { const a = u * 2 * PI, q = R * (0.95 + 0.10 * Math.cos(v)); return [q * Math.cos(a) * 1.02, q * Math.sin(a) * 0.93, R * 0.42 + R * 0.09 * Math.sin(v)]; }, skin).build(scaly));
      const lid = new T.Group(); g.add(lid); const cover = mix(dim(seen([eye[0] - R, eye[1] + R * 1.4, eye[2] * s]), 0.55), skin, 0.4);
      lid.add(new Shape().loft(12, 24, (u, v) => { const inside = u > 0.92, t = Math.min(1, u / 0.92) * PI * 0.5, r = R * (inside ? 1.0 : 1.035); return [r * Math.sin(t) * Math.cos(v), r * Math.cos(t), r * Math.sin(t) * Math.sin(v) * 0.95]; }, cover).build(scaly));
      return { lid, side: s };
    });

    /* Wings. Feathers fan from an arm and a hand; a runs from straight back (0) to straight out (half a turn). */
    const wings = [1, -1].map(s => {
      const root = S.at(0.1, 0.98), arm = group([0.1, root[1] - 0.012, (root[2] - 0.05) * s]), hand = group([0.03, 0, (look.wing?.long || 1) * 0.27 * s], arm), A = new Shape(), H = new Shape(), Ab = new Shape(), Hb = new Shape(), W = look.wing;
      if (look.flipper) {
        Ab.loft(30, 26, (u, v) => { const k = Math.pow(Math.sin(PI * Math.pow(clamp(u * 0.97 + 0.015), 0.6)), 0.55); return [-0.03 - 0.26 * u * u + 0.095 * k * Math.cos(v), 0.024 * k * Math.sin(v) - 0.03 * u * u, s * 0.6 * u]; }, (u, v) => (Math.sin(v) < -0.2 && Math.cos(v) < 0.75 ? rgb('#e6e7e6') : dim(rgb('#26323f'), 0.7 + rnd() * 0.5)));
        for (let i = 0; i < 260; i++) { const u = 0.04 + rnd() * 0.86, q = jit(0.8), k = Math.pow(Math.sin(PI * Math.pow(u, 0.6)), 0.55); A.feather({ p: [-0.03 - 0.26 * u * u + 0.09 * k * q, 0.024 * k * Math.sqrt(1 - q * q) - 0.03 * u * u, s * 0.6 * u], f: [-1, 0.05, s * (0.5 + u)], n: [q * 0.4, 1, 0], len: 0.045, w: 0.016, ink: plain(dim(rgb('#2a3644'), 0.7 + rnd() * 0.6)), camber: 0.1, bend: 0.1 }); }
      } else {
        const wide = W.wide || 1, long = W.long || 1, reach = 0.27 * long, tip = 0.19 * long, small = look.plates ? 'plate' : 'down';
        const put = (G, x, y, z, a, len, w, ink, o = {}) => { const k = 0.95 + rnd() * 0.1; G.feather({ p: [x, y, s * z], f: [-Math.cos(a + jit(0.012)), o.rise || 0, s * Math.sin(a)], n: [0, o.low ? -1 : 1, 0], len: len * wide, w: w * wide, ink: t => dim(ink(t), k), kind: vane, lead: (o.low ? -1 : 1) * s, bend: o.low ? -0.05 : 0.09, camber: o.low ? 0.06 : 0.1, flat: 0.07, hot: look.hot ? o.hot || 0 : 0, rows: ink.rows || 6 }); };
        const [c0, c1] = W.small.map(rgb), low = W.under, shade = t => mix(W.sec(t), low(t), 0.5);
        const slope = (G, z) => (G === A || G === Ab ? 0.07 * (1 - clamp(z / reach)) ** 1.6 : 0); // the front edge runs back into the shoulder
        /* flesh and bone: a thin aerofoil the small feathers lie on */
        const foil = (G, l, r0, r1, back0, back1) => G.loft(18, 16, (u, v) => { const e = u === 0 || u === 1 ? 0.02 : 1, c = Math.cos(v), th = lerp(r0, r1, u) * e, x = c > 0 ? 0.072 - (1 - c) * 0.045 - slope(G, l * u) * c : 0.03 + c * lerp(back0, back1, u) * wide; return [lerp(x, 0.02, 1 - e) - (G === Hb ? 0.05 * u * u : 0), th * Math.sin(v) * (c < 0 ? 1 + c * 0.85 : 1), s * (l * u - 0.012)]; }, (u, v) => dim(Math.sin(v) < 0 ? low(0.5) : mix(c0, c1, 0.5), look.metal ? 0.5 : 0.7));
        foil(Ab, reach + 0.03, 0.019, 0.016, 0.15, 0.12); foil(Hb, tip, 0.016, 0.005, 0.12, 0.04);
        /* flight feathers, inner to outer; each lies over the edge of the next one out */
        for (let i = 0; i < 13; i++) { const k = i / 12; put(A, 0.0, -0.006 - i * 0.001, -0.045 + k * (reach + 0.045), 0.04 + k * 0.24, 0.29 + 0.025 * k, 0.036, W.sec, { hot: 0.45, rise: 0.03 * (1 - k) }); }
        for (let i = 0; i < 10; i++) { const k = i / 9; put(H, 0.012 + 0.02 * k, -0.02 - i * 0.001, 0.004 + k * tip, 0.3 + 1.02 * k ** 1.1, (0.35 + 0.17 * Math.sin(k * 2.2)) * long / wide, 0.037 - k * 0.012, W.pri, { hot: 0.8 }); }
        /* greater coverts */
        for (let i = 0; i < 14; i++) { const k = i / 13; put(A, 0.022, 0.006 - i * 0.0006, -0.045 + k * (reach + 0.05), 0.04 + k * 0.24, 0.165, 0.026, W.great, { hot: 0.2, rise: 0.02 }); }
        for (let i = 0; i < 11; i++) { const k = i / 10; put(H, 0.028 + 0.014 * k, -0.001 - i * 0.0006, 0.002 + k * tip * 0.94, 0.3 + 0.95 * k, 0.17 - 0.05 * k, 0.024 - 0.006 * k, W.great, { hot: 0.2 }); }
        for (let i = 0; i < 3; i++) put(H, 0.062, 0.006 + i * 0.002, 0.012 + i * 0.008, 0.62 - i * 0.05, 0.12 - i * 0.02, 0.016, W.pri, { hot: 0.2 }); // the thumb
        /* underneath: pale linings hide the roots of the quills */
        for (let i = 0; i < 13; i++) { const k = i / 12; put(A, 0.012, -0.022, -0.04 + k * (reach + 0.05), 0.06 + k * 0.24, 0.17, 0.028, low, { low: true, rise: 0.05 }); put(H, 0.02, -0.027, k * tip * 0.95, 0.32 + 0.95 * k, 0.16 - 0.04 * k, 0.024, low, { low: true }); }
        /* and the many small feathers that round off the leading edge, above and below */
        const soft = (G, z0, z1, turn, taper) => {
          for (const y of [1, -1]) for (let r = 0; r < 8; r++) { const n = Math.round(Math.abs(z1 - z0) / 0.0125); for (let i = 0; i < n; i++) {
            const u = clamp((i + (r % 2) / 2 + jit(0.25)) / n), z = lerp(z0, z1, u), thin = 1 - taper * u, q = r / 7, sweep = G === H ? 0.05 * u * u : 0, x = 0.078 - (0.128 * wide * q + 0.004) * thin - sweep - slope(G, z) * (1 - q), a = turn * u + 0.04 + jit(0.08), curl = Math.max(0, 1 - q * 3.2), l = lerp(0.045, 0.085, q) * (0.85 + rnd() * 0.3);
            const c = dim(y > 0 ? mix(c0, c1, clamp(step(0.45, 0.8, q) + (G === H ? 0.35 : 0))) : low(0.5), 0.88 + rnd() * 0.2), top = lerp(0.036, G === H ? 0.02 : 0.03, u) * thin;
            G.feather({ p: [x, y * (top * Math.sqrt(Math.max(0.02, 1 - curl * curl)) * (1 - q * 0.55) + 0.001), s * z], f: [-Math.cos(a), y * (curl * 0.55 - 0.1), s * Math.sin(a)], n: [curl * 1.1, y, 0], len: l, w: l * (look.plates ? 0.36 : 0.3), ink: t => dim(c, 0.8 + 0.2 * step(0, 0.5, t)), camber: 0.12, bend: 0.1, flat: 0.09, kind: small, rows: look.plates ? 4 : 2, hot: look.hot ? 0.1 : 0 });
          } }
        };
        soft(A, -0.05, reach + 0.015, 0.26, 0.1); soft(H, 0.0, tip, 0.95, 0.6);
      }
      if (A.idx.length) arm.add(A.build(sail)); if (H.idx.length) hand.add(H.build(sail)); if (Ab.idx.length) arm.add(Ab.build(hide)); if (Hb.idx.length) hand.add(Hb.build(hide));
      return { arm, hand, side: s };
    });

    /* Tail: a fan of long feathers under a layer of short ones */
    const root0 = S.at(S.x0, PI / 2), tail = group([S.x0 + 0.03, root0[1], 0]), tc = look.tail, Q = new Shape();
    for (let i = 0; i < tc.n; i++) {
      const k = i / (tc.n - 1) * 2 - 1, m = Math.abs(k), a = k * tc.fan * 0.5, tone = 0.95 + rnd() * 0.1;
      Q.feather({ p: [0.1, 0.012 * (1 - m) + 0.002, k * 0.03], f: [-Math.cos(a), look.hot ? 0.05 : 0.01, Math.sin(a)], n: [0, 1, 0], len: tc.len * (1 + (tc.notch ?? -0.1) * m * m) + 0.1, w: tc.w, ink: t => dim(tc.ink(t), tone), kind: vane, lead: k < 0 ? -1 : 1, bend: 0.05, camber: 0.1, flat: 0.07, hot: look.hot ? 0.7 : 0, rows: tc.ink.rows || 6 });
    }
    for (const y of [1, -1]) for (let r = 0; r < 6; r++) for (let i = 0; i < 13; i++) { const k = ((i + (r % 2) / 2) / 12 - 0.5) * 2 + jit(0.06), a = k * (0.12 + tc.fan * 0.3), c = dim(rgb(tc.cover), 0.88 + rnd() * 0.18); Q.feather({ p: [0.15 - r * 0.035, y * (0.04 - k * k * 0.014 - r * 0.0045), k * 0.052], f: [-Math.cos(a), -0.08 * y, Math.sin(a)], n: [0, y, k * 0.5], len: tc.len < 0.2 ? 0.08 : 0.125, w: 0.032, ink: t => dim(c, 0.82 + 0.18 * step(0, 0.5, t)), kind: look.plates ? 'plate' : 'down', bend: 0.05, camber: 0.12, flat: 0.09 }); }
    tail.add(Q.build(sail));

    /* Crest */
    if (look.crest) { const K = look.crest; for (let i = 0; i < 90; i++) {
      const u = i / 89, x = lerp(K.from, K.to, u), a = jit(K.wide) * (0.5 + 0.5 * u), p = S.at(x, a, -0.004), l = K.len * (0.35 + 0.65 * Math.sin(Math.min(1, u * 1.5 + 0.12) * PI * 0.62)) * (1 - 0.5 * Math.abs(a) / K.wide) * (0.8 + rnd() * 0.35), tone = 0.85 + rnd() * 0.25, ink = plain(...look.crestInk, 0.4);
      trim.feather({ p, f: [-1, K.up * (1 - 0.45 * u) + jit(0.07), -a * 0.35], n: [K.up, 1, a], len: l, w: 0.012 + l * 0.1, ink: t => dim(ink(t), tone), bend: 0.12, camber: 0.25, flat: 0.12, hot: look.hot ? 0.35 : 0, rows: 4 });
    } }
    if (trim.idx.length) body.add(trim.build(plume));

    /* Feet, tucked back against the belly in flight */
    const legC = rgb(look.legs), legs = [1, -1].map(s => {
      const hip = S.at(-0.22, (PI - 0.5) * s, -0.012), g = group(hip), L = new Shape(), bones = look.owl ? 1.5 : look.sleek ? 1.4 : 1; g.scale.setScalar(look.owl || look.brow ? 1 : 0.78);
      const tube = (a, b, r0, r1) => L.loft(10, 9, (u, v) => { const d = add(b, a, -1), n = unit(cross(d, [0, 0.3, 1])), m = unit(cross(d, n)), k = (u === 0 || u === 1 ? 0 : 1) * lerp(r0, r1, u) * (1 + 0.1 * Math.cos(u * 60)); return add(add(add(a, d, u), n, k * Math.cos(v)), m, k * Math.sin(v)); }, u => dim(legC, 0.75 + 0.25 * Math.cos(u * 60)));
      tube([0, 0.02, 0], [0, -0.115, 0], 0.011 * bones, 0.008 * bones);
      for (const [x, z] of [[0.05, -0.02], [0.06, 0], [0.05, 0.02], [-0.035, 0]]) { const c = Math.sign(x); tube([0, -0.112, 0], [x * 0.75, -0.122, z * 0.8], 0.0085 * bones, 0.0075 * bones); tube([x * 0.73, -0.121, z * 0.8], [x * 0.9, -0.150, z], 0.008 * bones, 0.0065 * bones); tube([x * 0.9, -0.148, z], [x * 0.9 - c * 0.02, -0.170, z], 0.006 * bones, 0.0015); } // toes curled shut
      g.add(L.build(scaly)); return g;
    });

    /* ---- Animation ---- */
    let beat = 0, clock = 0, blink = 3.5, dive = 0, still = 0, lag = 0, shut = 0, squash = 0;
    const flapTo = (phase, power) => {
      const amp = (1 - still * 0.94) * (look.flipper ? 0.4 + power * 0.6 : 0.42 + power * 0.62);
      for (const { arm, hand, side } of wings) {
        const up = Math.sin(phase) * amp + 0.2 + dive * 0.5, fold = Math.sin(phase - 1.05) * (1 - still * 0.9) * (0.28 + power * 0.42) - 0.08 - dive * 0.35;
        arm.rotation.set(-up * side, -dive * 0.55 * side, Math.cos(phase) * (1 - still) * 0.2 * (0.4 + power)); // the leading edge twists into each stroke
        hand.rotation.set(-fold * side, -(dive * 0.65 + Math.max(0, Math.cos(phase)) * (1 - still) * 0.3) * side, 0);
      }
    };
    root.userData = {
      def, body,
      /* power is 1 straight after a flap and fades to 0; vy is the bird's climb speed */
      animate(dt, power, vy = 0, dead = false, move = '') {
        const ease = r => 1 - Math.exp(-r * dt);
        clock += dt; beat += dt * (dead ? 0 : (9 + power * 24) * (def.flight.beat || 1));
        still = lerp(still, dead || move === 'dive' ? 0 : move === 'glide' ? 1 : (def.flight.soar || 0) * (1 - power), ease(10)); // wings held out
        dive = lerp(dive, dead ? 0.9 : move === 'dive' ? 1.25 : move === 'glide' ? 0 : clamp((-vy - 3) / 9) * (1 - still * 0.8), ease(9)); lag = lerp(lag, clamp(vy / 12, -1, 1), ease(10));
        flapTo(beat, dead ? 0 : power);
        squash = lerp(squash, power, ease(22)); body.scale.set(1 + squash * 0.02, 1 - squash * 0.03, 1 + squash * 0.015);
        tail.rotation.set(Math.sin(clock * 2.1) * 0.05, 0, -lag * 0.3 + Math.sin(beat) * 0.04); tail.scale.z = 1 + power * 0.45;
        legs.forEach((l, i) => { l.rotation.z = -1.5 + lag * 0.25 + Math.sin(clock * 5 + i * 1.3) * 0.04 + (dead ? 0.9 : 0); });
        jaw.rotation.z = droop - 0.16 * power * (look.owl ? 0.4 : 1) - (dead ? 0.25 : 0);
        blink -= dt; if (blink < 0) blink = 1.6 + Math.random() * 3.2;
        shut = lerp(shut, dead || blink < 0.1 ? 1 : 0, ease(38));
        for (const e of eyes) e.lid.rotation.x = lerp(look.owl ? -0.95 : -1.2, 0.95, shut);
      },
      /* A still for portraits: wings raised, eyes open. */
      pose(up = 0.5) { this.animate(0, 0); flapTo(0.75, up); },
      dispose() { root.traverse(o => o.geometry?.dispose()); for (const m of [plume, sail, hide, horn, wet, scaly, lit]) m && m.dispose(); },
    };
    root.userData.animate(0, 0);
    return root;
  };
}
