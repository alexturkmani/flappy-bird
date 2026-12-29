/* The birds. Each one is sculpted in code: a smooth blend of ellipsoids gives the body,
   lofted shapes give feathers, beak and toes, and colour is painted onto the vertices.
   The bird faces +x and is about one unit long, matching the hit circle in sim.js. */
{
  const T = THREE, PI = Math.PI;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;
  const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rgb = c => { if (Array.isArray(c)) return c; const k = new T.Color(c); return [k.r, k.g, k.b]; };
  const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  /* ---- Clay: gathers painted shapes into one mesh ------------------------- */
  class Clay {
    constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }

    /* A closed skin. at(u, v) gives a point: u runs along the shape, v goes round it. */
    loft(nu, nv, at, paint) {
      const P = [], base = this.pos.length / 3, N = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) P.push(at(i / nu, j / nv * 2 * PI));
      const g = (i, j) => P[clamp(i, 0, nu) * nv + (j + nv) % nv];
      let sign = 0;
      for (let i = 0; i <= nu; i++) {
        const mid = [0, 0, 0]; for (let j = 0; j < nv; j++) for (let k = 0; k < 3; k++) mid[k] += g(i, j)[k] / nv;
        for (let j = 0; j < nv; j++) {
          // at a tip every point coincides, so borrow the direction from the next ring in
          const r = clamp(i, 1, nu - 1), a = g(i - 1, j), b = g(i + 1, j), c = g(r, j - 1), d = g(r, j + 1), p = g(i, j);
          const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
          const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
          n[0] /= l; n[1] /= l; n[2] /= l; N.push(n);
          sign += n[0] * (p[0] - mid[0]) + n[1] * (p[1] - mid[1]) + n[2] * (p[2] - mid[2]);
        }
      }
      sign = sign < 0 ? -1 : 1;
      P.forEach((p, i) => {
        const u = Math.floor(i / nv) / nu, v = i % nv / nv * 2 * PI;
        this.pos.push(...p); this.nor.push(N[i][0] * sign, N[i][1] * sign, N[i][2] * sign);
        this.col.push(...(typeof paint === 'function' ? paint(u, v, p) : paint));
      });
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = base + i * nv + j, b = base + i * nv + (j + 1) % nv, c = a + nv, d = b + nv;
        sign > 0 ? this.idx.push(a, c, b, b, c, d) : this.idx.push(a, b, c, b, d, c);
      }
      return this;
    }

    /* A ready-made Three.js geometry in one colour. */
    add(geo, colour, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
      const m = new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s));
      const base = this.pos.length / 3, c = rgb(colour); geo.applyMatrix4(m);
      const P = geo.attributes.position, N = geo.attributes.normal;
      for (let i = 0; i < P.count; i++) { this.pos.push(P.getX(i), P.getY(i), P.getZ(i)); this.nor.push(N.getX(i), N.getY(i), N.getZ(i)); this.col.push(...c); }
      if (geo.index) for (const i of geo.index.array) this.idx.push(base + i); else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
      return this;
    }
    ball(colour, p, s) { return this.add(new T.SphereGeometry(1, 20, 14), colour, p, [0, 0, 0], s); }

    /* One feather lying flat. a = 0 points backwards, a = PI/2 points out to `side`. */
    feather({ p, a = 0, rise = 0, len, w, c, tip = c, from = 0.68, side = 1, bend = 0.1, thick = 0.016, band, point = 2 }) {
      const F = [-Math.cos(a) * Math.cos(rise), Math.sin(rise), side * Math.sin(a) * Math.cos(rise)], S = [Math.sin(a), 0, side * Math.cos(a)];
      const U = [F[1] * S[2] - F[2] * S[1], F[2] * S[0] - F[0] * S[2], F[0] * S[1] - F[1] * S[0]], up = U[1] < 0 ? -1 : 1;
      c = rgb(c); tip = rgb(tip); band = band && rgb(band);
      return this.loft(12, 10, (u, v) => {
        const wide = w * Math.min(1, 0.45 + u * 2.2) * Math.pow(Math.max(0, 1 - Math.pow(u, point * 1.6)), 0.5) * (u === 0 ? 0 : 1), q = Math.cos(v);
        const h = (thick * Math.sin(v) * (1 - u * 0.6) * (u === 0 || u === 1 ? 0 : 1) - bend * len * u * u - q * q * wide * 0.22) * up;
        return [0, 1, 2].map(k => p[k] + F[k] * len * u + S[k] * wide * q + U[k] * h);
      }, (u, v) => {
        let k = mix(c, tip, step(from - 0.1, from + 0.12, u));
        if (band && u > 0.36 && u < 0.52) k = band;
        return dim(k, 0.8 + 0.2 * step(0, 0.5, u) - 0.12 * Math.abs(Math.cos(v)) ** 3);
      });
    }

    build(material) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
      g.setIndex(this.idx);
      const m = new T.Mesh(g, material); m.castShadow = true; return m;
    }
  }

  /* ---- Body --------------------------------------------------------------- */
  const HEAD = [0.17, 0.14, 0];
  const SHAPES = { // [centre, radii] of the ellipsoids that melt together
    plump: [[[-0.09, -0.07, 0], [0.45, 0.4, 0.41]], [HEAD, [0.355, 0.345, 0.35]], [[0.12, -0.16, 0], [0.33, 0.3, 0.34]], [[-0.47, 0.03, 0], [0.2, 0.13, 0.15]]],
    sleek: [[[-0.13, -0.07, 0], [0.47, 0.345, 0.36]], [HEAD, [0.335, 0.325, 0.33]], [[0.08, -0.14, 0], [0.32, 0.29, 0.31]], [[-0.53, 0.03, 0], [0.22, 0.11, 0.13]]],
    stout: [[[-0.06, -0.12, 0], [0.43, 0.42, 0.42]], [HEAD, [0.35, 0.335, 0.35]], [[0.1, -0.2, 0], [0.34, 0.33, 0.36]], [[-0.4, -0.06, 0], [0.19, 0.14, 0.15]]],
    owl: [[[-0.09, -0.09, 0], [0.43, 0.4, 0.4]], [HEAD, [0.36, 0.355, 0.405]], [[0.1, -0.17, 0], [0.32, 0.31, 0.35]], [[-0.44, 0, 0], [0.2, 0.13, 0.15]]],
  };
  const skin = parts => (x, y, z) => {
    let d = 9;
    for (const [c, r] of parts) {
      const a = x - c[0], b = y - c[1], e = z - c[2];
      const k = Math.hypot(a / r[0], b / r[1], e / r[2]), g = Math.hypot(a / r[0] ** 2, b / r[1] ** 2, e / r[2] ** 2);
      const v = g ? k * (k - 1) / g : -1, h = clamp(0.5 + 0.5 * (d - v) / 0.09);
      d = lerp(d, v, h) - 0.09 * h * (1 - h);
    }
    return d;
  };
  const surface = parts => {
    const f = skin(parts);
    return (x, y, z, lift = 0) => { // the point where a ray from the middle leaves the body
      const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
      let a = 0, b = 1.1; for (let i = 0; i < 15; i++) { const m = (a + b) / 2; f(x * m, y * m, z * m) < 0 ? a = m : b = m; }
      return [x * (a + lift), y * (a + lift), z * (a + lift)];
    };
  };
  /* Overlapping rows of small feathers: 0 in the middle of one, 1 on its edge. */
  const scales = (p, size) => {
    const r = p[0] / size, row = Math.floor(r), a = Math.atan2(p[2], p[1]) * 0.42 / size + (row & 1) * 0.5;
    const q = Math.abs(a - Math.floor(a) - 0.5) * 2, t = r - row;
    return step(0.72, 1, 1 - Math.abs(t - 0.42 * q * q) * 2.6) * (1 - 0.2 * q);
  };
  const dot = (p, c, r0, r1) => 1 - step(r0, r1, Math.hypot(p[0] - c[0], p[1] - c[1], Math.abs(p[2]) - c[2]));

  /* ---- What makes each bird itself ----------------------------------------- */
  /* paint(p, c): p is a point on the skin, c the bird's palette, already split into rgb. */
  const chest = (p, line = -0.12, slope = 0.3) => 1 - step(-0.045, 0.045, p[1] - line - slope * p[0] + 0.3 * Math.max(0, p[0] - 0.3));
  const LOOKS = {
    sunny: {
      shape: 'plump', iris: '#7a4a1e', tip: '#f08a1c', covert: '#fbd74a', beak: { len: 0.25, w: 0.155, h: 0.105, hook: 0.1 }, legs: '#f2662b',
      paint: (p, c) => mix(mix(c.body, rgb('#f59f14'), step(0.05, 0.5, p[1] - p[0] * 0.55) * 0.75), c.belly, chest(p)),
      blush: '#ff8a5c', tuft: [[0.12, 0.27, 0.75], [0.05, 0.33, 0.45], [-0.02, 0.26, 0.15]], tail: { n: 5, len: 0.34, fan: 0.9 },
    },
    ruby: {
      shape: 'sleek', iris: '#5b2a14', tip: '#5e1016', covert: '#d8342f', beak: { len: 0.23, w: 0.15, h: 0.135, hook: 0.16 }, legs: '#8a5148',
      paint: (p, c) => mix(mix(mix(c.body, rgb('#a31c22'), step(0.05, 0.45, p[1] - p[0] * 0.6)), rgb('#ff7a58'), chest(p, -0.16) * 0.75), rgb('#241318'), dot(p, [0.5, 0.02, 0.05], 0.15, 0.2)),
      tuft: [[0.16, 0.3, 1.25], [0.1, 0.4, 1], [0.03, 0.4, 0.75], [-0.05, 0.32, 0.5], [-0.12, 0.24, 0.3]], tail: { n: 5, len: 0.52, fan: 0.55 },
    },
    azure: {
      shape: 'sleek', iris: '#2b1c14', tip: '#ffffff', covert: '#4aa7f0', band: '#0f2c5c', beak: { len: 0.25, w: 0.115, h: 0.09, hook: 0.08 }, beakTint: '#2a3446', legs: '#3a4354',
      paint: (p, c) => {
        const face = step(0.08, 0.2, p[0]) * (1 - step(0.2, 0.29, p[1])), collar = 1 - step(0.018, 0.04, Math.abs(p[0] - 0.02 - p[1] * 0.35 - 0.1 * Math.abs(p[2])));
        let k = mix(mix(c.body, rgb('#1a5cae'), step(0.05, 0.42, p[1] - p[0] * 0.5)), c.belly, Math.max(chest(p, -0.13, 0.15), face));
        return mix(k, rgb('#12264a'), collar * step(-0.36, -0.2, p[1]));
      },
      tuft: [[0.14, 0.28, 1.05], [0.07, 0.38, 0.8], [-0.01, 0.36, 0.55], [-0.09, 0.27, 0.35]], tail: { n: 5, len: 0.6, fan: 0.5, band: '#0f2c5c' },
    },
    captain: {
      shape: 'sleek', iris: '#e8c23a', tip: '#23272e', covert: '#c3cfd8', beak: { len: 0.33, w: 0.105, h: 0.095, hook: 0.2 }, beakTint: '#d8402f', legs: '#f59a23',
      paint: (p, c) => mix(c.body, rgb('#9fb0bd'), step(0.02, 0.14, p[1] + 0.02) * (1 - step(-0.16, -0.02, p[0]))),
      hat: 'cap', tail: { n: 5, len: 0.36, fan: 0.7, c: '#ffffff', tip: '#ffffff' },
    },
    waddles: {
      shape: 'stout', iris: '#4a2f1c', flipper: true, beak: { len: 0.27, w: 0.085, h: 0.075, hook: 0.16 }, beakTint: '#2b3646', legs: '#ff9d2e',
      paint: (p, c) => {
        const front = step(-0.12, -0.02, p[0] - Math.max(0, p[1] + 0.05) * 1.9 + 0.12 - Math.max(0, Math.abs(p[2]) - 0.26) * 1.2);
        const ear = dot(p, [0.13, 0.1, 0.36], 0.05, 0.13), neck = dot(p, [0.36, -0.1, 0.1], 0.06, 0.24);
        return mix(mix(mix(c.body, c.belly, front), rgb('#ffcf4a'), neck * front * 0.85), rgb('#ff9d2e'), ear);
      },
      hat: 'beanie', tail: { n: 3, len: 0.2, fan: 0.6 },
    },
    merlin: {
      shape: 'owl', iris: '#ffb21f', bigEyes: true, tip: '#4a2b16', covert: '#a97a50', band: '#e2c398', beak: { len: 0.15, w: 0.07, h: 0.085, hook: 0.55 }, beakTint: '#5b3a1a', legs: '#d9a441',
      paint: (p, c) => {
        const r = Math.hypot(p[1] - 0.17, Math.abs(p[2]) - 0.17), front = step(0.2, 0.32, p[0]);
        const disc = (1 - step(0.2, 0.225, r)) * front, rim = (1 - step(0.018, 0.034, Math.abs(r - 0.225))) * front;
        const flecks = step(0.35, 0.75, scales(p, 0.11)) * chest(p, -0.06);
        return mix(mix(mix(mix(c.body, c.belly, Math.max(chest(p, -0.06), 0)), rgb('#7a4c2a'), flecks * 0.85), rgb('#f7e6c8'), disc), rgb('#4f2f18'), rim);
      },
      ears: true, hat: 'wizard', tail: { n: 5, len: 0.32, fan: 0.8, band: '#e2c398' },
    },
    bolt: {
      shape: 'plump', iris: '#46f0ff', robot: true, tip: '#ff6a3c', covert: '#d3dde4', beak: { len: 0.24, w: 0.13, h: 0.1, hook: 0.05 }, legs: '#55636f',
      paint: (p, c) => {
        const seam = Math.max(1 - step(0.004, 0.026, Math.abs(p[0] + 0.14)), 1 - step(0.004, 0.026, Math.abs(p[1] + 0.1 - p[0] * 0.2)), (1 - step(0.004, 0.026, Math.abs(p[0] + 0.4))));
        return mix(mix(c.body, rgb('#5f7686'), chest(p, -0.1, 0.2) * 0.75), rgb('#28323b'), seam * 0.9);
      },
      hat: 'robot', tail: { n: 3, len: 0.36, fan: 0.6 },
    },
    blaze: {
      shape: 'sleek', iris: '#ffdf3a', glow: 0.22, tip: '#ffe14a', covert: '#ff8a1f', from: 0.5, beak: { len: 0.24, w: 0.115, h: 0.105, hook: 0.38 }, legs: '#7a1f12',
      paint: (p, c) => {
        const lick = Math.sin(p[0] * 21 + Math.abs(p[2]) * 9) * 0.04, h = p[1] + lick - p[0] * 0.25;
        return mix(mix(rgb('#c2210f'), c.body, 1 - step(-0.02, 0.4, h)), c.belly, 1 - step(-0.3, -0.04, h));
      },
      flame: true, tuft: [[0.17, 0.3, 1.2], [0.1, 0.44, 0.95], [0.03, 0.36, 0.7], [-0.05, 0.42, 0.45], [-0.13, 0.28, 0.25]], tail: { n: 7, len: 0.74, fan: 0.95 },
    },
    midas: {
      shape: 'plump', iris: '#8a1f3a', glow: 0.1, tip: '#a85c06', covert: '#ffd45a', beak: { len: 0.25, w: 0.12, h: 0.115, hook: 0.36 }, legs: '#c8371f',
      paint: (p, c) => mix(mix(mix(c.body, rgb('#c67c08'), step(0, 0.45, p[1] - p[0] * 0.6)), c.belly, chest(p)), rgb('#fff6cf'), dot(p, [0.36, 0.16, 0.2], 0.14, 0.24) * 0.7),
      hat: 'crown', tail: { n: 7, len: 0.62, fan: 1.5, rise: 0.35, jewel: '#19a7a0' },
    },
  };

  const cache = new Map(); // the sculpted skin is the slow part, so keep one per species
  const bodyClay = (def, look, c) => {
    if (cache.has(def.id)) return cache.get(def.id);
    const at = surface(SHAPES[look.shape]), clay = new Clay(), soft = !look.robot;
    clay.loft(110, 104, (u, v) => { // the poles sit under the beak and the tail
      const t = u * PI, s = Math.sin(t) || 1e-4, x = -Math.cos(t);
      const p = at(x, s * Math.cos(v), s * Math.sin(v)); if (!soft) return p;
      const k = 1 - 0.011 * scales(p, 0.13) * (1 - step(0.12, 0.3, p[0])) * step(-0.5, -0.38, p[0]); return p.map(q => q * k);
    }, (u, v, p) => {
      let k = look.paint(p, c);
      if (soft) k = dim(k, 1 - 0.17 * scales(p, 0.13) * (1 - step(0.05, 0.3, p[0])) * step(-0.5, -0.38, p[0]));
      if (look.blush) k = mix(k, rgb(look.blush), dot(p, [0.36, -0.02, 0.27], 0.02, 0.12) * 0.7);
      return dim(k, 0.86 + 0.14 * step(-0.5, -0.1, p[1])); // a little shade underneath
    });
    if (look.robot) for (const s of [1, -1]) for (const [x, y] of [[-0.24, 0.16], [-0.24, -0.02], [-0.24, -0.24], [-0.05, 0.3], [-0.05, -0.22], [0.1, -0.3]]) clay.ball('#e9f1f5', at(x, y, 0.36 * s), 0.02);
    const out = { clay, at }; cache.set(def.id, out); return out;
  };

  /* ---- Assembly ------------------------------------------------------------- */
  F3.makeBird = def => {
    const look = LOOKS[def.id], c = { body: rgb(def.body), belly: rgb(def.belly), wing: rgb(def.wing), beak: rgb(def.beak) };
    const root = new T.Group(), body = new T.Group(); root.add(body);

    /* Soft light catching the edges, the way it does on down. */
    const edge = (m, amount) => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * vec3(0.2, 0.13, 0.13); // warm fill, so pale bellies stay clean over green grass
      outgoingLight += (diffuseColor.rgb * 0.75 + 0.25) * ${amount.toFixed(2)} * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'edge' + amount; return m; };
    const plume = edge(new T.MeshStandardMaterial({ vertexColors: true, roughness: def.metal ? 0.32 : 0.72, metalness: def.metal || 0, emissive: def.body, emissiveIntensity: look.glow || 0.03 }), 0.45);
    const gloss = edge(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.22 }), 0.15);
    const group = (p, parent = body) => { const g = new T.Group(); g.position.set(...p); parent.add(g); return g; };

    const { clay: skinClay, at } = bodyClay(def, look, c);
    body.add(skinClay.build(plume));
    const trim = new Clay(), hard = new Clay(); // still parts: soft feathers and shiny bits

    /* Beak */
    const B = look.beak, beakAt = at(1, look.shape === 'owl' ? 0.15 : 0.1, 0, -0.05), tint = look.beakTint ? rgb(look.beakTint) : dim(c.beak, 0.72);
    const bill = (clay, len, w, up, down, drop) => clay.loft(16, 20, (u, v) => {
      const k = u === 0 ? 0 : Math.pow(Math.max(0, 1 - Math.pow(u, 1.9)), 0.62), s = Math.sin(v);
      return [len * u, -drop * len * u * u + (s > 0 ? up : down) * s * k, w * k * Math.cos(v)];
    }, (u, v) => dim(mix(c.beak, tint, step(0.55, 0.95, u) * (look.beakTint ? 1 : 0.6)), 0.92 + 0.14 * Math.max(0, Math.sin(v))));
    const upper = group(beakAt), jaw = group([beakAt[0] - 0.005, beakAt[1] - 0.022, 0]);
    const top = new Clay(); bill(top, B.len + 0.05, B.w, B.h, 0.022, B.hook);
    if (!look.robot) for (const s of [1, -1]) top.ball(dim(tint, 0.4), [B.len * 0.42, B.h * 0.62, B.w * 0.5 * s], [0.02, 0.009, 0.008]);
    upper.add(top.build(gloss));
    const low = new Clay(); bill(low, (B.len + 0.05) * 0.84, B.w * 0.88, 0.006, B.h * 0.58, B.hook * 0.7);
    low.ball('#d8455a', [B.len * 0.36, 0.01, 0], [B.len * 0.36, 0.014, B.w * 0.5]);
    jaw.add(low.build(gloss));

    /* Eyes: a painted ball that can look around, a fixed glint, and a lid that hinges */
    const R = look.bigEyes ? 0.155 : 0.135, eyes = [1, -1].map(s => {
      const p = look.bigEyes ? [0.385, 0.18, 0.16 * s] : [0.325, 0.2, 0.235 * s], z = new T.Vector3(look.bigEyes ? 0.93 : 0.68, 0.06, (look.bigEyes ? 0.36 : 0.73) * s).normalize();
      const x = new T.Vector3(0, 1, 0).cross(z).normalize(), y = new T.Vector3().copy(z).cross(x), g = group(p);
      g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
      const white = rgb(look.robot ? '#17212a' : '#ffffff'), iris = rgb(look.iris), black = rgb(look.robot ? '#d9ffff' : '#0d0a10'), glow = look.robot ? 1.7 : 1;
      const ball = new Clay().loft(64, 36, (u, v) => { const t = PI * u ** 1.35; return [R * Math.sin(t) * Math.cos(v), R * Math.sin(t) * Math.sin(v), R * Math.cos(t)]; }, (u, v) => {
        const t = PI * u ** 1.35, a = look.robot ? 0.2 : 0.43; // pupil, iris lit from below, dark ring, white
        if (t < a) return dim(black, glow); if (t < 0.7) return dim(iris, glow * (0.75 + 0.5 * step(0.6, -1, Math.sin(v)) + 0.25 * step(0.6, -0.9, Math.sin(v)))); if (t < 0.79) return dim(iris, 0.28); return white;
      }).build(gloss);
      g.add(ball);
      const glint = new Clay().ball([1.6, 1.6, 1.6], [-0.035 * s, 0.05, R * 0.9], 0.026).ball([1.3, 1.3, 1.3], [0.035 * s, -0.035, R * 0.93], 0.013).build(gloss); glint.castShadow = false; g.add(glint);
      const near = at(p[0] + 0.05, p[1] + 0.12, p[2]), lidColour = look.robot ? c.body : dim(look.paint(near, c), 0.94), lid = new T.Group(); g.add(lid);
      lid.add(new Clay().loft(18, 30, (u, v) => { // half a shell, thin enough to slide over the ball
        const inside = u > 0.92, t = Math.min(1, u / 0.92) * PI * 0.5, r = R * (inside ? 1.0 : 1.075); return [r * Math.sin(t) * Math.cos(v), r * Math.cos(t), r * Math.sin(t) * Math.sin(v)];
      }, u => (u > 0.86 ? dim(lidColour, 0.35) : lidColour)).build(plume));
      return { ball, lid, side: s, glint };
    });
    if (look.robot) for (const s of [1, -1]) hard.add(new T.TorusGeometry(R * 1.04, 0.02, 10, 36), '#55636f', [0.345, 0.2, 0.25 * s], [0, s > 0 ? 0.75 : PI - 0.75, 0]);

    /* Wings: arm and hand, each with a leading edge, long feathers and two rows of coverts */
    const tipC = rgb(look.tip || def.wing), covert = rgb(look.covert || def.wing), stiff = look.robot ? 0 : 0.1;
    const wings = [1, -1].map(s => {
      const arm = group([-0.02, 0.07, 0.3 * s]), hand = group([0.03, 0, 0.27 * s], arm), A = new Clay(), H = new Clay();
      if (look.flipper) {
        A.loft(24, 18, (u, v) => { const k = Math.sin(PI * Math.pow(u, 0.62)) ** 0.7 || 0; return [-0.05 - 0.22 * u * u + 0.115 * k * Math.cos(v), 0.03 * k * Math.sin(v) - 0.05 * u * u, s * (0.56 * u)]; }, (u, v) => (Math.sin(v) < -0.25 ? rgb('#e9eef2') : mix(c.body, rgb('#5a6f88'), step(0.55, 1, -Math.cos(v)) * 0.8)));
      } else {
        const bone = (clay, len, r0, r1, col) => clay.loft(14, 14, (u, v) => { const k = Math.sin(PI * clamp(0.12 + u * 0.8)) ** 0.5 * (u === 0 || u === 1 ? 0 : 1) * lerp(r0, r1, u); return [0.05 + k * Math.cos(v) * 1.35 - 0.05 * u * u, k * Math.sin(v) * 0.8, s * len * u]; }, col);
        bone(A, 0.33, 0.06, 0.05, covert); bone(H, 0.25, 0.05, 0.026, covert);
        for (let i = 0; i < 6; i++) A.feather({ p: [0.02, -0.012 - i * 0.003, s * (0.02 + i * 0.05)], a: 0.04 + i * 0.06, len: 0.37 + i * 0.012, w: 0.056, c: c.wing, tip: tipC, from: look.from || 0.78, band: look.band, side: s, bend: stiff });
        for (let i = 0; i < 6; i++) A.feather({ p: [0.035, 0.014 - i * 0.002, s * (0.015 + i * 0.052)], a: 0.04 + i * 0.06, len: 0.25, w: 0.05, c: mix(c.wing, covert, 0.5), side: s, bend: stiff });
        for (let i = 0; i < 6; i++) A.feather({ p: [0.05, 0.036 - i * 0.002, s * (0.01 + i * 0.053)], a: 0.04 + i * 0.05, len: 0.15, w: 0.043, c: covert, side: s, bend: stiff });
        for (let i = 0; i < 7; i++) { const k = i / 6; H.feather({ p: [0.02 + 0.012 * k, -0.026 + i * 0.002, s * (0.01 + k * 0.17)], a: 0.36 + k * 0.92, len: 0.385 + 0.05 * Math.sin(k * 2.6), w: 0.05 - k * 0.008, c: c.wing, tip: tipC, from: look.from || 0.58, band: look.band, side: s, bend: stiff }); }
        for (let i = 0; i < 6; i++) { const k = i / 5; H.feather({ p: [0.035, 0.006, s * (0.01 + k * 0.16)], a: 0.34 + k * 0.85, len: 0.23 - k * 0.03, w: 0.044, c: mix(c.wing, covert, 0.5), side: s, bend: stiff }); }
        for (let i = 0; i < 5; i++) { const k = i / 4; H.feather({ p: [0.045, 0.024, s * (0.01 + k * 0.15)], a: 0.32 + k * 0.75, len: 0.13, w: 0.036, c: covert, side: s, bend: stiff }); }
      }
      if (A.idx.length) arm.add(A.build(plume)); if (H.idx.length) hand.add(H.build(plume));
      return { arm, hand, side: s };
    });

    /* Tail: a fan of long feathers under a layer of short ones */
    const tail = group([-0.55, 0.04, 0]), tc = look.tail, Q = new Clay(), feathers = tc.c ? rgb(tc.c) : c.wing, end = rgb(tc.tip || look.tip || def.wing);
    for (let i = 0; i < tc.n; i++) {
      const k = tc.n > 1 ? i / (tc.n - 1) * 2 - 1 : 0, m = Math.abs(k), rise = 0.1 + (tc.rise || 0) + (1 - m) * 0.07, len = tc.len * (1 - m * 0.16) * (look.flame && i % 2 ? 0.78 : 1);
      Q.feather({ p: [0.09, 0.016 * (1 - m), k * 0.035], a: k * tc.fan * 0.5, rise, len: len + 0.1, w: 0.062 + tc.len * 0.022, c: feathers, tip: end, from: look.from || 0.74, band: tc.band, bend: look.robot ? 0 : -0.1 });
      if (tc.jewel) { const a = k * tc.fan * 0.5, l = (len + 0.1) * 0.8, y = 0.016 * (1 - m) + Math.sin(rise) * l + 0.066 * l; const e = [0.09 - Math.cos(a) * Math.cos(rise) * l, y, k * 0.035 + Math.sin(a) * Math.cos(rise) * l]; Q.ball(tc.jewel, e, [0.048, 0.012, 0.034]); Q.ball('#7a1f4a', [e[0], e[1] + 0.008, e[2]], [0.024, 0.01, 0.018]); }
    }
    for (let i = 0; i < 5; i++) { const k = i / 2 - 1; Q.feather({ p: [0.14, 0.045 - Math.abs(k) * 0.012, k * 0.05], a: k * 0.32, rise: 0.1 + (tc.rise || 0) * 0.6, len: 0.24, w: 0.055, c: mix(c.wing, c.body, 0.55), bend: 0 }); }
    tail.add(Q.build(plume));

    /* Head feathers, ear tufts, brows of down over the beak */
    if (look.tuft) for (const [x, len, up] of look.tuft) for (const s of look.flame ? [-1, 0, 1] : [0]) {
      const p = at(x, 0.42, s * 0.09, -0.03);
      trim.feather({ p, a: s * 0.35, rise: up, len: len * (s ? 0.75 : 1), w: 0.05 + len * 0.055, c: look.flame ? c.body : mix(c.body, c.wing, 0.35), tip: look.flame ? tipC : c.body, from: 0.55, bend: look.flame ? -0.25 : 0.28, thick: 0.04, point: look.flame ? 1 : 1.4 });
    }
    if (look.ears) for (const s of [1, -1]) for (const [k, l] of [[0, 0.27], [0.03, 0.2]]) trim.feather({ p: at(0.14 + k, 0.3, 0.27 * s, -0.04), a: 0.9, side: s, rise: 0.85, len: l, w: 0.055, c: k ? '#e2c398' : dim(c.body, 0.75), bend: 0.05, thick: 0.04, point: 1.1 });

    /* Legs: folded back in flight, swinging with the bird */
    const legC = rgb(look.legs), legs = [1, -1].map(s => {
      const hip = at(-0.1, -0.4, 0.13 * s, -0.035), g = group(hip), L = new Clay();
      const tube = (a, b, r, sag = 0) => L.loft(8, 10, (u, v) => { const k = r * (1 - u * 0.35) * (u === 0 || u === 1 ? 0 : 1), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], steep = Math.abs(d[1]) > Math.abs(d[0]); return [a[0] + d[0] * u + (steep ? k * Math.cos(v) : 0), a[1] + d[1] * u + sag * Math.sin(u * PI) + (steep ? 0 : k * Math.cos(v)), a[2] + d[2] * u + k * Math.sin(v)]; }, u => dim(legC, 1 - 0.25 * step(0.6, 1, u)));
      L.ball(look.paint(hip, c), [0.01, 0.015, 0], [0.095, 0.075, 0.08]);
      tube([0, 0, 0], [0, -0.17, 0], 0.024);
      for (const z of [-0.075, 0, 0.075]) tube([-0.01, -0.158, 0], [0.13 - Math.abs(z) * 0.35, -0.165, z], 0.021, 0.018);
      tube([0.01, -0.158, 0], [-0.075, -0.165, 0], 0.019, 0.012);
      g.add(L.build(gloss)); return g;
    });

    /* Hats sit on the crown, tipped back a touch */
    const spin = [], hatAt = group([0.13, 0.42, 0]); hatAt.rotation.z = 0.12;
    const wear = new Clay(), cyl = (a, b, h, n = 32) => new T.CylinderGeometry(a, b, h, n);
    if (look.hat === 'cap') {
      wear.add(cyl(0.29, 0.235, 0.12), '#ffffff', [-0.01, 0.13, 0]).ball('#ffffff', [-0.01, 0.185, 0], [0.29, 0.05, 0.29]).add(cyl(0.24, 0.245, 0.09), '#1f3d6b', [0, 0.045, 0]).add(new T.TorusGeometry(0.243, 0.011, 8, 40), '#f7c433', [0, 0.085, 0], [PI / 2, 0, 0]);
      wear.loft(12, 20, (u, v) => { const k = u === 0 || u === 1 ? 0 : 1, w = 0.2 * Math.sqrt(Math.max(0, 1 - u * u)); return [0.18 + 0.2 * u, 0.02 - 0.07 * u + 0.01 * k * Math.sin(v) - 0.5 * (w * Math.cos(v)) ** 2, w * Math.cos(v)]; }, rgb('#14181f'));
      wear.add(new T.TorusGeometry(0.032, 0.01, 8, 18), '#f7c433', [0.285, 0.115, 0], [0, PI / 2, 0]).add(cyl(0.009, 0.009, 0.1, 8), '#f7c433', [0.29, 0.115, 0]);
    } else if (look.hat === 'beanie') {
      wear.loft(30, 60, (u, v) => { const t = u * PI / 2, r = 0.29 * (1 + 0.022 * Math.cos(v * 20)) * Math.sin(t); return [r * Math.cos(v), 0.03 + 0.27 * Math.cos(t), r * Math.sin(v)]; }, u => (u > 0.5 && u < 0.7 ? rgb('#ffffff') : rgb('#e0453c')));
      wear.loft(12, 72, (u, v) => { const t = u * 2 * PI, r = 0.285 + 0.045 * Math.cos(t) * (1 + 0.14 * Math.cos(v * 24)); return [r * Math.cos(v), 0.03 + 0.058 * Math.sin(t), r * Math.sin(v)]; }, rgb('#f7f3ec'));
      for (let i = 0; i < 26; i++) { const y = 1 - i / 12.5, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4; wear.ball('#ffffff', [Math.cos(a) * r * 0.06, 0.34 + y * 0.06, Math.sin(a) * r * 0.06], 0.036); }
    } else if (look.hat === 'wizard') {
      wear.loft(34, 40, (u, v) => { // brim, then a cone that slumps backwards
        const brim = u < 0.3, r = brim ? lerp(0.2, 0.43, 1 - Math.abs(u / 0.15 - 1)) : 0.255 * Math.pow(1 - (u - 0.3) / 0.7, 0.85) * (1 + 0.06 * Math.sin(u * 40)), h = brim ? (u < 0.15 ? -0.012 : 0.012) : (u - 0.3) / 0.7 * 0.62;
        return [r * Math.cos(v) - 0.42 * Math.max(0, h) ** 2 * 1.5, 0.07 + h - (h > 0.45 ? (h - 0.45) * 0.7 : 0) + (brim ? 0.03 * Math.cos(v * 2) * r * 2 : 0), r * Math.sin(v)];
      }, u => mix(rgb('#4356cf'), rgb('#27318c'), step(0.3, 1, u)));
      wear.add(cyl(0.243, 0.262, 0.065), '#f7c433', [-0.002, 0.115, 0]);
      const star = (p, s, r) => { for (let i = 0; i < 3; i++) wear.add(new T.OctahedronGeometry(s), [1.5, 1.15, 0.35], p, [r, 0, i * PI / 3], [0.34, 1, 0.34]); };
      star([0.18, 0.25, 0.08], 0.05, 0); star([0.03, 0.27, 0.2], 0.045, 0.3); star([-0.02, 0.43, 0.1], 0.036, 0.2); star([0.03, 0.27, -0.2], 0.045, 0);
    } else if (look.hat === 'robot') {
      wear.add(cyl(0.1, 0.13, 0.05), '#55636f', [0, 0.08, 0]).add(cyl(0.018, 0.022, 0.16, 12), '#8fa1ae', [0, 0.18, 0]);
      const p = group([0, 0.27, 0], hatAt), blades = new Clay().ball('#ff5040', [0, 0.02, 0], 0.045); spin.push(p);
      for (const s of [1, -1]) blades.loft(12, 12, (u, v) => { const k = Math.sin(PI * Math.sqrt(u)) || 0; return [s * 0.36 * u, 0.007 * k * Math.sin(v) + 0.018 * k * Math.cos(v) * s, 0.055 * k * Math.cos(v)]; }, rgb('#ff6a3c'));
      p.add(blades.build(gloss));
    } else if (look.hat === 'crown') {
      wear.loft(4, 60, (u, v) => { const o = u < 0.5, top = u > 0 && u < 1, r = (o ? 0.235 : 0.215) + (top ? 0.03 : 0); return [r * Math.cos(v), 0.04 + (top ? 0.09 + 0.15 * Math.pow(0.5 + 0.5 * Math.cos(v * 6), 1.6) : 0), r * Math.sin(v)]; }, rgb('#ffcf33'));
      wear.add(new T.TorusGeometry(0.233, 0.02, 10, 48), '#fff0a8', [0, 0.05, 0], [PI / 2, 0, 0]);
      for (let i = 0; i < 6; i++) { const a = i * PI / 3, q = a + PI / 6; wear.ball('#fff6cf', [Math.cos(a) * 0.268, 0.292, Math.sin(a) * 0.268], 0.026); wear.ball(i % 2 ? '#e0315a' : '#21b3dc', [Math.cos(q) * 0.253, 0.095, Math.sin(q) * 0.253], 0.026); }
    }
    if (wear.idx.length) hatAt.add(wear.build(look.hat === 'beanie' || look.hat === 'wizard' ? plume : gloss));
    if (trim.idx.length) body.add(trim.build(plume)); if (hard.idx.length) body.add(hard.build(gloss));

    /* ---- Animation ---- */
    let beat = 0, clock = 0, blink = 3.5, dive = 0, lag = 0, shut = 0, squash = 0;
    const flapTo = (phase, power) => {
      const amp = look.flipper ? 0.4 + power * 0.7 : 0.34 + power * 0.72;
      for (const { arm, hand, side } of wings) {
        const up = Math.sin(phase) * amp + 0.16 + dive * 0.55, bendUp = Math.sin(phase - 1.05) * (0.3 + power * 0.55) - 0.1 - dive * 0.35;
        arm.rotation.set(-up * side, -dive * 0.55 * side, Math.cos(phase) * 0.16 * (0.4 + power)); // the leading edge twists into each stroke
        hand.rotation.set(-bendUp * side, -(dive * 0.6 + Math.max(0, Math.cos(phase)) * 0.22) * side, 0);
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
        squash = lerp(squash, power, ease(22)); body.scale.set(1 + squash * 0.05, 1 - squash * 0.08 + dive * 0.03, 1 + squash * 0.03);
        tail.rotation.set(Math.sin(clock * 2.1) * 0.05, 0, -lag * 0.45 + Math.sin(beat) * 0.05); tail.scale.z = 1 + power * 0.35;
        legs.forEach((l, i) => { l.rotation.z = -1.05 + lag * 0.55 - dive * 0.3 + Math.sin(clock * 5 + i * 1.3) * 0.07 + (dead ? 0.9 : 0); });
        jaw.rotation.z = -0.42 * power - (dead ? 0.5 : 0); upper.rotation.z = 0.1 * power;
        for (const p of spin) p.rotation.y += dt * (dead ? 3 : 14 + power * 30);
        blink -= dt; if (blink < 0) blink = 1.6 + Math.random() * 3.2;
        shut = lerp(shut, dead || blink < 0.1 ? 1 : 0, ease(38));
        for (const e of eyes) {
          e.lid.rotation.x = lerp(look.bigEyes ? -0.7 : -0.95, 0.95, shut) - power * 0.18 * (1 - shut); e.lid.rotation.z = (look.bigEyes ? 0.2 : 0.1) * e.side * (1 - shut);
          e.ball.rotation.x = -lag * 0.3 * (1 - shut); e.ball.rotation.y = Math.sin(clock * 0.7) * 0.08 + 0.1 * e.side; e.glint.visible = shut < 0.5;
        }
      },
      /* A still for portraits: wings raised, eyes open. */
      pose(up = 0.5) { this.animate(0, 0); flapTo(0.75, up); },
      dispose() { root.traverse(o => o.geometry?.dispose()); plume.dispose(); gloss.dispose(); },
    };
    root.userData.animate(0, 0);
    return root;
  };
}
