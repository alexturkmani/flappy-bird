/* All geometry is built in code. Scenery is merged into one vertex-coloured mesh per
   prop so a whole windmill or tower costs a single draw call. */
{
  const T = THREE;
  const G = {
    box: (x, y, z) => new T.BoxGeometry(x, y, z),
    cyl: (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n),
    cone: (r, h, n = 8) => new T.ConeGeometry(r, h, n),
    ball: (r, d = 1) => new T.IcosahedronGeometry(r, d),
    orb: (r, w = 20, h = 14) => new T.SphereGeometry(r, w, h),
  };

  /* parts: [geometry, colour, [x,y,z], [rx,ry,rz]?, scale?, brightness?] */
  const merge = (parts, flat = true) => {
    const pos = [], nor = [], col = [], c = new T.Color(), m = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3();
    for (const [geo, colour, p, r = [0, 0, 0], k = 1, glow = 1] of parts) {
      let g = geo.index ? geo.toNonIndexed() : geo;
      Array.isArray(k) ? s.set(...k) : s.setScalar(k);
      g.applyMatrix4(m.compose(new T.Vector3(...p), q.setFromEuler(new T.Euler(...r)), s));
      if (flat) g.computeVertexNormals();
      c.set(colour).multiplyScalar(glow);
      const P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
      for (let i = 0; i < P.length / 3; i++) col.push(c.r, c.g, c.b);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  };

  const roundTree = (a, b) => merge([
    [G.cyl(0.22, 0.32, 2, 7), '#8a5a35', [0, 1, 0]],
    [G.ball(1.35), a, [0, 2.9, 0]], [G.ball(0.95), b, [0.85, 2.4, 0.3]], [G.ball(0.9), b, [-0.8, 2.5, -0.3]], [G.ball(0.8), b, [0.1, 3.9, 0.2]],
  ]);
  const poplar = (a, b) => merge([
    [G.cyl(0.16, 0.24, 1.4, 7), '#7a4f2e', [0, 0.7, 0]], [G.ball(1), a, [0, 2.9, 0], [0, 0, 0], [0.95, 2.1, 0.95]], [G.ball(0.6), b, [0.35, 2.1, 0.35], [0, 0.4, 0], [1, 1.5, 1]],
  ]);
  const bush = (a, b) => merge([[G.ball(0.6), a, [0, 0.35, 0]], [G.ball(0.45), b, [0.55, 0.25, 0.15]], [G.ball(0.4), b, [-0.5, 0.25, 0.1]]]);
  const rock = (a, b) => merge([[G.ball(0.6, 0), a, [0, 0.25, 0], [0.4, 0.3, 0], [1.2, 0.8, 1]], [G.ball(0.35, 0), b, [0.7, 0.14, 0.2], [0, 1, 0.5]]]);
  const flowers = cols => merge(cols.flatMap((c, i) => {
    const x = Math.cos(i * 2.4) * 0.22 * (i + 0.6), z = Math.sin(i * 2.4) * 0.22 * (i + 0.6), h = 0.3 + (i % 3) * 0.07;
    return [[G.cyl(0.025, 0.03, h, 4), '#4f9a2c', [x, h / 2, z]], [G.ball(0.12, 0), c, [x, h, z], [0, 0, 0], [1, 0.7, 1]], [G.ball(0.06, 0), '#ffd23f', [x, h + 0.08, z]]];
  }));
  const tuft = c => merge([-0.5, -0.2, 0.15, 0.45].map((a, i) => [G.cone(0.07, 0.5, 4), c, [a * 0.35, 0.2, (i % 2) * 0.12], [0, 0, -a]]));
  const hill = (a, b) => merge([[G.orb(14, 22, 12), a, [0, -3.5, 0], [0, 0, 0], [1.3, 0.85, 0.8]], [G.orb(9, 18, 10), b, [13, -2.5, 3], [0, 0, 0], [1.2, 0.8, 0.8]]], false);
  const windmill = merge([
    [G.cyl(0.9, 1.4, 5, 8), '#f6efe0', [0, 2.5, 0]], [G.cone(1.2, 1.3, 8), '#d2452f', [0, 5.6, 0]],
    [G.box(0.7, 1.2, 0.1), '#7a4f2e', [0, 0.6, 1.33]], [G.box(0.45, 0.5, 0.1), '#4b7fa0', [0, 3.4, 1.12]],
    [G.cyl(0.15, 0.15, 0.7, 8), '#7a4f2e', [0, 4.7, 1.15], [1.57, 0, 0]],
    ...[0, 1, 2, 3].flatMap(i => {
      const a = i * Math.PI / 2 + 0.5, x = Math.cos(a), y = Math.sin(a);
      return [[G.box(2.9, 0.1, 0.06), '#7a4f2e', [x * 1.45, 4.7 + y * 1.45, 1.5], [0, 0, a]], [G.box(2.1, 0.55, 0.04), '#fffaf0', [x * 1.75 - y * 0.3, 4.7 + y * 1.75 + x * 0.3, 1.5], [0, 0, a]]];
    }),
  ]);

  const cactus = merge([
    [new T.CapsuleGeometry(0.38, 2.4, 4, 9), '#3f8f4f', [0, 1.5, 0]],
    [new T.CapsuleGeometry(0.22, 0.7, 4, 8), '#4ba05c', [0.65, 1.5, 0], [0, 0, 1.57]], [new T.CapsuleGeometry(0.22, 0.9, 4, 8), '#4ba05c', [1.05, 2, 0]],
    [new T.CapsuleGeometry(0.2, 0.5, 4, 8), '#4ba05c', [-0.6, 1, 0], [0, 0, 1.57]], [new T.CapsuleGeometry(0.2, 0.7, 4, 8), '#4ba05c', [-0.9, 1.4, 0]],
    [G.ball(0.17, 0), '#ff6f91', [0, 3.15, 0]],
  ]);
  const mesa = (w, h) => {
    const bands = ['#a8462b', '#c65f35', '#dd7b45', '#c65f35', '#eb9a5c'];
    return merge(bands.map((c, i) => [G.cyl(w * (1 - i * 0.07) * 0.94, w * (1 - i * 0.07), h / 5 + 0.02, 11), c, [0, h / 5 * (i + 0.5), 0], [0, i * 0.13, 0], [1.25, 1, 0.85]]));
  };
  const arch = merge([
    [G.cyl(0.9, 1.3, 4.4, 7), '#c65f35', [-2.3, 2.2, 0]], [G.cyl(0.8, 1.2, 4.4, 7), '#b5522f', [2.3, 2.2, 0]],
    [G.cyl(0.95, 0.95, 6.4, 7), '#dd7b45', [0, 4.7, 0], [0, 0, 1.57]], [G.cyl(0.8, 0.95, 1.1, 7), '#eb9a5c', [-0.6, 5.8, 0]],
  ]);

  const pine = (snowy, k = 1) => merge([
    [G.cyl(0.18, 0.26, 1, 7), '#6d4a32', [0, 0.5, 0]],
    ...[[1.35, 1.7, 1.5], [1.05, 1.5, 2.5], [0.72, 1.3, 3.4]].flatMap(([r, h, y]) => [
      [G.cone(r, h, 9), '#2f7d6a', [0, y, 0]], ...(snowy ? [[G.cone(r * 0.72, h * 0.62, 9), '#ffffff', [0, y + h * 0.21, 0]]] : []),
    ]),
  ].map(p => { p[2] = p[2].map(v => v * k); p[4] = k; return p; }));
  const snowman = merge([
    [G.ball(0.62, 2), '#ffffff', [0, 0.5, 0]], [G.ball(0.45, 2), '#ffffff', [0, 1.35, 0]], [G.ball(0.32, 2), '#ffffff', [0, 1.98, 0]],
    [G.cone(0.07, 0.4, 6), '#f28a2e', [0, 1.98, 0.45], [1.57, 0, 0]], [G.ball(0.045, 0), '#222831', [0.12, 2.08, 0.29]], [G.ball(0.045, 0), '#222831', [-0.12, 2.08, 0.29]],
    [new T.TorusGeometry(0.33, 0.09, 6, 14), '#d63b3b', [0, 1.7, 0], [1.57, 0, 0]], [G.cyl(0.38, 0.38, 0.05, 12), '#2a3340', [0, 2.23, 0]], [G.cyl(0.24, 0.24, 0.4, 12), '#2a3340', [0, 2.43, 0]],
  ], false);
  const igloo = merge([
    [G.orb(1.7, 12, 10), '#f7fcff', [0, 0, 0]], [G.cyl(0.75, 0.75, 1.1, 10), '#d8ecf5', [0, 0.1, 1.7], [1.57, 0, 0]], [G.cyl(0.5, 0.5, 0.05, 10), '#3f6b85', [0, 0.1, 2.27], [1.57, 0, 0]],
  ]);
  const peak = (r, h) => merge([
    [G.cone(r, h, 7), '#8fb3c9', [0, h / 2 - 1, 0], [0, 0.3, 0]], [G.cone(r * 0.46, h * 0.46, 7), '#ffffff', [0, h * 0.77 - 0.95, 0], [0, 0.3, 0], 1.03],
    [G.cone(r * 0.7, h * 0.62, 6), '#7ea4bd', [r * 0.8, h * 0.31 - 1, 2]], [G.cone(r * 0.32, h * 0.285, 6), '#f4fbff', [r * 0.8, h * 0.4775 - 0.95, 2], [0, 0, 0], 1.04],
  ]);

  const tower = (w, h, wall, lit, seed, roof) => {
    let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const parts = [[G.box(w, h, w), wall, [0, h / 2, 0]], [G.box(w + 0.25, 0.25, w + 0.25), '#55709c', [0, h, 0]]];
    const n = Math.max(2, Math.round(w / 1.15)), rows = Math.floor(h / 1.4), win = (x, y, z, ry) => {
      const on = rnd() < 0.62;
      parts.push([new T.PlaneGeometry(0.6, 0.75), on ? lit[Math.floor(rnd() * lit.length)] : '#1b2c4c', [x, y, z], [0, ry, 0], 1, on ? 2.2 : 1]);
    };
    for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) {
      const o = (j - (n - 1) / 2) * (w / n), y = 0.95 + i * 1.4;
      win(o, y, w / 2 + 0.02, 0); win(-w / 2 - 0.02, y, o, -Math.PI / 2);
    }
    if (roof === 'mast') parts.push([G.cyl(0.05, 0.09, 2.4, 5), '#8aa0c0', [0, h + 1.2, 0]], [G.ball(0.16), '#ff3d4d', [0, h + 2.45, 0], [0, 0, 0], 1, 3]);
    if (roof === 'tank') parts.push([G.cyl(0.6, 0.6, 1, 9), '#9a6b52', [0.2, h + 0.95, 0]], [G.cone(0.72, 0.5, 9), '#6d4a3c', [0.2, h + 1.7, 0]]);
    if (roof === 'step') parts.push([G.box(w * 0.6, 1.5, w * 0.6), wall, [0, h + 0.75, 0]]);
    return merge(parts);
  };
  const lamp = merge([
    [G.cyl(0.06, 0.1, 3, 6), '#7288aa', [0, 1.5, 0]], [G.box(0.9, 0.08, 0.1), '#7288aa', [0.35, 3, 0]], [G.ball(0.2), '#ffe9a0', [0.75, 2.88, 0], [0, 0, 0], 1, 2.6],
  ]);
  const skyline = seed => {
    let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, parts = [];
    for (let i = 0; i < 7; i++) {
      const w = 3 + rnd() * 3, h = 8 + rnd() * 13, x = (i - 3) * 4.6;
      parts.push([G.box(w, h, 3), i % 2 ? '#30497a' : '#3a5588', [x, h / 2, rnd() * 3]]);
      for (let k = 0; k < 9; k++) if (rnd() < 0.8) parts.push([new T.PlaneGeometry(0.55, 0.7), '#ffd98a', [x + (rnd() - 0.5) * (w - 1), 1.5 + rnd() * (h - 2.5), 4.6], [0, 0, 0], 1, 1.7]);
    }
    return merge(parts);
  };

  const cloud = merge([[G.ball(1.5, 2), '#ffffff', [0, 0, 0], [0, 0, 0], [1.2, 0.8, 1]], [G.ball(1.15, 2), '#ffffff', [1.7, -0.2, 0.2], [0, 0, 0], [1.1, 0.75, 1]], [G.ball(1.05, 2), '#ffffff', [-1.7, -0.25, 0], [0, 0, 0], [1.1, 0.7, 1]], [G.ball(0.9, 2), '#ffffff', [0.7, 0.65, -0.2]]], false);

  const LIT = ['#ffd98a', '#ffeec0', '#8fe0ff'];
  F3.PROPS = {
    meadow: {
      tuft: [flowers(['#ffffff', '#ff7fa8', '#ffffff', '#ff7fa8']), flowers(['#ffe066', '#ffffff', '#ff9d4d']), tuft('#5fae35'), tuft('#6fbf3e')],
      small: [bush('#5daf38', '#74c548'), rock('#a9b3ab', '#c0c9c0'), bush('#4c9c3d', '#5daf38')],
      mid: [roundTree('#56a836', '#6fbf45'), poplar('#3f9140', '#56a836'), roundTree('#78b93c', '#93cf4e'), poplar('#4c9c3d', '#5daf38'), roundTree('#4f9f3a', '#63b544'), roundTree('#63ad35', '#7fc048'), windmill],
      far: [hill('#6fb948', '#82c955'), hill('#5fab49', '#74bd50')],
    },
    canyon: {
      tuft: [tuft('#b98a3a'), rock('#c97a45', '#e39a62'), tuft('#a8a04a')],
      small: [rock('#b5522f', '#d9713f'), rock('#c9632f', '#eb9a5c'), bush('#a8a04a', '#bdb35a')],
      mid: [cactus, cactus, arch, mesa(2.2, 5)],
      far: [mesa(9, 13), mesa(6, 17), mesa(12, 9)],
    },
    snow: {
      tuft: [rock('#dcecf4', '#ffffff'), tuft('#9fc4cf'), rock('#b8d2de', '#eef7fb')],
      small: [snowman, rock('#9fb9c8', '#ffffff'), pine(true, 0.5)],
      mid: [pine(true), pine(true, 1.3), pine(false, 0.9), igloo],
      far: [peak(12, 19), peak(9, 14), peak(14, 23)],
    },
    city: {
      tuft: [rock('#4a6690', '#5d7aa5'), bush('#2f6f6a', '#3a857c')],
      small: [lamp, bush('#2a6663', '#35807a'), lamp],
      mid: [tower(3.2, 8, '#4a5f92', LIT, 7, 'mast'), tower(3.8, 6, '#6a4f7c', LIT, 77, 'tank'), tower(3, 10, '#3a6a8c', LIT, 777, 'step'), tower(4.2, 4.6, '#7d5563', LIT, 31, '')],
      far: [skyline(11), skyline(222), skyline(3333)],
    },
  };
  F3.CLOUD = cloud;

  /* ---- Bird ------------------------------------------------------------ */
  F3.makeBird = def => {
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const mats = {}, mat = (c, opt = {}) => (mats[c + JSON.stringify(opt)] ??= new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0 }, opt)));
    const add = (parent, geo, m, p, s, r) => {
      const o = new T.Mesh(geo, m); o.position.set(...p);
      if (s) Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s);
      if (r) o.rotation.set(...r);
      o.castShadow = true; parent.add(o); return o;
    };
    const skin = def.metal ? { metalness: def.metal, roughness: 0.35 } : {};
    const main = mat(def.body, skin), belly = mat(def.belly), wingM = mat(def.wing, skin), beakM = mat(def.beak), white = mat('#ffffff', { roughness: 0.3 }), dark = mat('#1d1a22', { roughness: 0.15 });
    const orb = G.orb(1, 24, 18), smooth = G.orb(1, 72, 48);

    add(body, smooth, main, [0, 0, 0], [0.56, 0.49, 0.5]);
    add(body, smooth, belly, [0.075, -0.135, 0], [0.475, 0.385, 0.45]);
    const lids = [];
    for (const z of [1, -1]) {
      add(body, orb, white, [0.27, 0.17, 0.29 * z], [0.185, 0.2, 0.17]);
      add(body, orb, dark, [0.385, 0.165, 0.375 * z], [0.075, 0.095, 0.07]);
      add(body, orb, white, [0.44, 0.2, 0.4 * z], 0.026);
      const lid = add(body, orb, main, [0.27, 0.17, 0.29 * z], [0.2, 0.215, 0.185]);
      lid.visible = false; lids.push(lid);
      add(body, orb, mat('#ff9c8f'), [0.3, -0.07, 0.385 * z], [0.075, 0.05, 0.04]);
      add(body, G.cyl(0.03, 0.03, 0.16, 6), beakM, [-0.05, -0.5, 0.14 * z]);
      add(body, orb, beakM, [0, -0.58, 0.14 * z], [0.12, 0.04, 0.075]);
    }
    const beak = new T.Group(); beak.position.set(0.5, -0.04, 0); body.add(beak);
    add(beak, orb, beakM, [0.09, 0.03, 0], [0.25, 0.085, 0.2]);
    const jaw = add(beak, orb, beakM, [0.05, -0.075, 0], [0.2, 0.065, 0.165]);
    for (const [y, r, l] of [[0.1, 0.5, 0.25], [0.02, 0.2, 0.3], [-0.06, -0.1, 0.24]]) add(body, orb, wingM, [-0.56, y, 0], [l, 0.055, 0.13], [0, 0, -r]);
    const wings = [1, -1].map(z => {
      const w = new T.Group(); w.position.set(-0.06, 0.06, 0.44 * z); body.add(w);
      add(w, orb, wingM, [-0.05, 0, 0.27 * z], [0.27, 0.065, 0.33]);
      add(w, orb, wingM, [-0.2, 0, 0.36 * z], [0.22, 0.05, 0.22]);
      return w;
    });

    const top = new T.Group(); top.position.set(0.02, 0.44, 0); body.add(top);
    const spin = [];
    const extras = {
      crest() { [[-0.12, 0.5], [0, 0.15], [0.12, -0.2]].forEach(([x, r], i) => add(top, orb, main, [x, 0.1 + (i === 1 ? 0.05 : 0), 0], [0.07, 0.2, 0.06], [0, 0, r])); },
      plume() { [0.55, 0.85, 1.15].forEach((r, i) => add(top, orb, i === 1 ? belly : wingM, [-0.2 - i * 0.05, 0.12 - i * 0.05, 0], [0.05, 0.24, 0.05], [0, 0, r])); },
      cap() {
        add(top, G.cyl(0.3, 0.26, 0.15, 20), mat('#f7f7f7'), [0, 0.12, 0]); add(top, G.cyl(0.265, 0.27, 0.09, 20), mat('#1f3d6b'), [0, 0.03, 0]);
        add(top, orb, dark, [0.24, 0, 0], [0.16, 0.025, 0.2]); add(top, orb, mat('#f7c433'), [0.26, 0.09, 0], 0.045);
      },
      beanie() {
        add(top, orb, mat('#e0453c'), [0, 0, 0], [0.33, 0.24, 0.33]); add(top, new T.TorusGeometry(0.31, 0.06, 8, 22), white, [0, 0, 0], 1, [1.57, 0, 0]); add(top, orb, white, [0, 0.27, 0], 0.09);
      },
      wizard() {
        const h = mat('#3b4cb8'); add(top, G.cyl(0.44, 0.44, 0.035, 24), h, [0, 0.01, 0]); add(top, G.cone(0.27, 0.62, 18), h, [-0.04, 0.31, 0], 1, [0, 0, 0.14]);
        add(top, G.cyl(0.262, 0.272, 0.07, 20), mat('#f7c433'), [0, 0.06, 0]); add(top, new T.OctahedronGeometry(0.07), mat('#ffe27a', { emissive: '#ffb300', emissiveIntensity: 0.6 }), [0.17, 0.27, 0.06]);
      },
      robot() {
        add(top, G.cyl(0.025, 0.025, 0.3, 8), wingM, [0, 0.14, 0]); add(top, orb, mat('#ff5040', { emissive: '#ff2010', emissiveIntensity: 0.8 }), [0, 0.32, 0], 0.075);
        const p = new T.Group(); p.position.set(0, 0.2, 0); top.add(p); spin.push(p); add(p, G.box(0.62, 0.02, 0.08), beakM, [0, 0, 0]);
        add(body, new T.TorusGeometry(0.5, 0.025, 8, 32), wingM, [-0.16, 0, 0], 1, [0, 1.57, 0]);
      },
      flame() {
        const a = mat('#ff8a1f', { emissive: '#ff5a00', emissiveIntensity: 0.6 }), b = mat('#ffd94a', { emissive: '#ffb000', emissiveIntensity: 0.7 });
        [[-0.2, 0.32, 0.6], [0, 0.42, 0.25], [0.17, 0.26, -0.1]].forEach(([x, h, r]) => { add(top, G.cone(0.12, h, 9), a, [x, h / 2 - 0.02, 0], 1, [0, 0, r]); add(top, G.cone(0.07, h * 0.6, 8), b, [x + 0.03, h * 0.27, 0.07], 1, [0, 0, r]); });
      },
      crown() {
        const g = mat('#ffd034', { metalness: 0.4, roughness: 0.25 }); add(top, G.cyl(0.27, 0.23, 0.14, 20), g, [0, 0.05, 0]);
        for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; add(top, G.cone(0.065, 0.18, 6), g, [Math.cos(a) * 0.23, 0.2, Math.sin(a) * 0.23]); add(top, orb, mat(i % 2 ? '#e0315a' : '#2fa8e0'), [Math.cos(a) * 0.26, 0.05, Math.sin(a) * 0.26], 0.035); }
      },
    };
    if (def.extra) extras[def.extra]();
    let blink = 2;
    root.userData = {
      def, body,
      animate(dt, t, power) { // power: 1 straight after a flap, fading to 0
        const beat = Math.sin(t * (14 + power * 22)) * (0.28 + power * 0.75) + 0.1;
        wings[0].rotation.x = -beat; wings[1].rotation.x = beat;
        jaw.rotation.z = -0.35 * power;
        for (const p of spin) p.rotation.y += dt * 18;
        blink -= dt; if (blink < 0) blink = 1.8 + Math.random() * 3;
        lids[0].visible = lids[1].visible = blink < 0.11;
      },
      dispose() { root.traverse(o => o.geometry?.dispose()); Object.values(mats).forEach(m => m.dispose()); },
    };
    return root;
  };

  /* ---- Coins and power-ups ---------------------------------------------- */
  const gold = new T.MeshStandardMaterial({ color: '#ffcb2e', roughness: 0.3, metalness: 0.25, emissive: '#b86a00', emissiveIntensity: 0.35 });
  const coinGeo = merge([[G.cyl(0.42, 0.42, 0.1, 26), '#ffffff', [0, 0, 0], [1.57, 0, 0]], [new T.TorusGeometry(0.39, 0.06, 8, 28), '#ffe9b0', [0, 0, 0]], [G.box(0.13, 0.4, 0.15), '#ffe9b0', [0, 0, 0]]], false);
  gold.vertexColors = true;
  F3.makeCoin = () => { const m = new T.Mesh(coinGeo, gold); m.castShadow = true; return m; };

  const M = c => new T.MeshStandardMaterial({ color: c, roughness: 0.35, emissive: c, emissiveIntensity: 0.25 });
  const icons = {
    shield: [[new T.CylinderGeometry(0.34, 0.34, 0.12, 6), M('#2f8fe0'), [0, 0.03, 0], [1.57, 0, 0], [1, 1, 1.15]], [new T.CylinderGeometry(0.2, 0.2, 0.16, 6), M('#ffffff'), [0, 0.03, 0], [1.57, 0, 0], [1, 1, 1.15]]],
    magnet: [[new T.TorusGeometry(0.23, 0.095, 10, 20, Math.PI), M('#e8352c'), [0, 0.06, 0]], [G.box(0.19, 0.22, 0.19), M('#e8352c'), [-0.23, -0.04, 0]], [G.box(0.19, 0.22, 0.19), M('#e8352c'), [0.23, -0.04, 0]], [G.box(0.19, 0.13, 0.19), M('#ffffff'), [-0.23, -0.21, 0]], [G.box(0.19, 0.13, 0.19), M('#ffffff'), [0.23, -0.21, 0]]],
    slow: [[G.cone(0.23, 0.32, 14), M('#e9fff8'), [0, 0.13, 0], [Math.PI, 0, 0]], [G.cone(0.23, 0.32, 14), M('#e9fff8'), [0, -0.13, 0]], [G.cyl(0.29, 0.29, 0.08, 16), M('#1f8f72'), [0, 0.32, 0]], [G.cyl(0.29, 0.29, 0.08, 16), M('#1f8f72'), [0, -0.32, 0]]],
    tiny: [[G.cyl(0.13, 0.17, 0.32, 12), M('#fff3e0'), [0, -0.17, 0]], [new T.SphereGeometry(0.36, 20, 10, 0, 6.2832, 0, 1.6), M('#ef4f93'), [0, -0.03, 0]], [G.ball(0.08, 2), M('#ffffff'), [0.1, 0.24, 0.2]], [G.ball(0.07, 2), M('#ffffff'), [-0.18, 0.16, 0.22]], [G.ball(0.07, 2), M('#ffffff'), [0.05, 0.1, 0.32]]],
    double: [[coinGeo, gold, [-0.12, 0.1, -0.08], [0, 0, 0], 0.62], [coinGeo, gold, [0.14, -0.1, 0.1], [0, 0, 0], 0.62]],
  };
  const bubbleGeo = G.orb(0.66, 24, 16);
  F3.makePower = kind => {
    const g = new T.Group(), inner = new T.Group(); g.add(inner);
    for (const [geo, m, p, r, s] of icons[kind]) { const o = new T.Mesh(geo, m); o.position.set(...p); if (r) o.rotation.set(...r); if (s) Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); inner.add(o); }
    const c = F3.POWERS[kind].color;
    g.add(new T.Mesh(bubbleGeo, new T.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.32, roughness: 0.05, emissive: c, emissiveIntensity: 0.35, depthWrite: false })));
    g.userData.inner = inner;
    return g;
  };
}
