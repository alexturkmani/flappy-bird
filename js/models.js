/* Things in the bird's way: weathered steel pipes, gold coins and power-ups. */
{
  const T = THREE, PI = Math.PI;
  const maps = F3.maps = {};
  /* Textures every world shares. Called once they have been downloaded. */
  F3.useMaps = () => {
    const A = F3.assets;
    maps.steel = A.texture('steel'); maps.steelN = A.texture('steel_n'); maps.feather = A.texture('feather', { repeat: false }); maps.coinN = A.texture('coin_n', { repeat: false });
  };

  /* Merge simple parts. Each part: [geometry, tone, paint] where paint 1 is coloured paint, 0 bare grey metal. */
  const merge = parts => {
    const P = [], N = [], U = [], M = [], I = [];
    for (const [g, tone = 1, paint = 1] of parts) {
      const o = P.length / 3, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(u.getX(i), u.getY(i)); const k = typeof tone === 'function' ? tone(p.getX(i), p.getY(i), p.getZ(i)) : tone; M.push(k, paint); }
      for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('aSkin', new T.Float32BufferAttribute(M, 2)); g.setIndex(I); return g;
  };

  /* A turned profile with crisp edges: every straight run gets its own normals. */
  const turned = (pts, seg = 48) => {
    const P = [], N = [], U = [], I = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [r0, y0] = pts[i], [r1, y1] = pts[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l, o = P.length / 3;
      for (let j = 0; j <= seg; j++) { const a = j / seg * 2 * PI, c = Math.cos(a), s = Math.sin(a), v = Math.abs(nr) > 0.5 ? 0 : 1; for (const [r, y] of [[r0, y0], [r1, y1]]) { P.push(r * c, y, r * s); N.push(nr * c, ny, nr * s); U.push(j / seg, (y + v * r) / 5.03); } }
      for (let j = 0; j < seg; j++) { const a = o + j * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  };

  /* One half of a gate. The mouth is at y = 0 and the pipe runs away from it: up for dir 1, down for -1. */
  const LONG = 34;
  F3.pipeGeometry = dir => {
    const R = F3.PHYS.pipeR, L = F3.PHYS.lipR, H = F3.PHYS.lipH, f = pts => turned(dir > 0 ? pts : pts.map(([r, y]) => [r, -y]).reverse());
    const parts = [
      [f([[0.66, 3.2], [0.66, 0.05], [0.71, 0], [L - 0.045, 0], [L, 0.045], [L, 0.235], [L - 0.03, 0.265], [R + 0.075, 0.265], [R + 0.075, 0.435], [L - 0.03, 0.435], [L, 0.465], [L, H - 0.045], [L - 0.045, H], [R + 0.05, H], [R, H + 0.09], [R, 5.9], [R + 0.022, 5.94], [R + 0.022, 6.02], [R, 6.06], [R, 12.4], [R + 0.022, 12.44], [R + 0.022, 12.52], [R, 12.56], [R, LONG]]),
        (x, y, z) => { const r = Math.hypot(x, z), a = Math.abs(y); return r < 0.7 ? Math.max(0.03, 0.55 - a * 0.42) : a > 0.25 && a < 0.45 && r < 0.9 ? 0.5 : a > H - 0.001 && a < H + 0.12 && r < R + 0.06 ? 0.6 : 1; }],
    ];
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) / 12 * 2 * PI, x = Math.cos(a) * 0.935, z = Math.sin(a) * 0.935;
      const add = (g, y) => { g.rotateY(a); g.translate(x, y * dir, z); parts.push([g, 0.9, 0]); };
      add(new T.CylinderGeometry(0.026, 0.026, 0.26, 8), 0.35); add(new T.CylinderGeometry(0.056, 0.056, 0.05, 6), H + 0.022); add(new T.CylinderGeometry(0.052, 0.052, 0.035, 6), 0.285); add(new T.CylinderGeometry(0.052, 0.052, 0.035, 6), 0.415);
    }
    return merge(parts);
  };
  F3.footGeometry = () => merge([[turned([[1.36, 0], [1.36, 0.2], [1.3, 0.26], [0.79, 0.28]]), (x, y, z) => (Math.hypot(x, z) < 1 ? 0.45 : 0.9), 2]]);

  /* Paint, chips, rust and the brown tears running down from them. */
  F3.pipeMaterial = u => {
    const m = new T.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u, { uSteel: { value: maps.steel }, uSteelN: { value: maps.steelN } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSkin; varying vec2 vPos, vSkin; varying vec3 vAt, vSide; uniform float uScroll;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 mid = modelMatrix[3].xyz; vPos = uv + vec2((mid.x + uScroll) * 0.137, (mid.x + uScroll) * 0.211 - (position.y > 0.0 ? 0.0 : 0.37)); vSkin = aSkin; vAt = (modelMatrix * vec4(position, 1.0)).xyz; vSide = vec3(-sin(uv.x * 6.28318), 0.0, cos(uv.x * 6.28318));`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vPos, vSkin; varying vec3 vAt, vSide; uniform sampler2D uSteel, uSteelN; uniform vec3 uPaint, uLip; uniform float uFrost; ${G()}${F3.GLSL.shade} uniform float uScroll;`)
        .replace('#include <map_fragment>', `vec3 st = texture2D(uSteel, vPos).rgb; float wear = st.r, bare = 1.0 - min(vSkin.y, 1.0), stone = step(1.5, vSkin.y);
          vec3 rust = mix(vec3(0.040, 0.017, 0.010), vec3(0.17, 0.066, 0.026), clamp(st.b * 1.5 - 0.55 + noise(vPos * 90.0) * 0.5, 0.0, 1.0));
          float grime = noise(vPos * vec2(9.0, 1.6)) * 0.6 + noise(vPos * vec2(31.0, 4.0)) * 0.4; vec3 paint = mix(uPaint * (0.3 + 0.85 * st.b), vec3(0.075, 0.07, 0.055), smoothstep(0.42, 0.95, grime) * 0.6);
          diffuseColor.rgb = mix(paint, rust, smoothstep(0.08, 0.85, wear)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.16, 0.16, 0.165), rust, 0.45), bare);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.325, 0.30) * (0.6 + 0.5 * noise(vAt.xz * 7.0 + vPos * 9.0)) * (0.7 + 0.4 * st.b), stone);
          float mud = smoothstep(1.5, 0.0, vAt.y + (noise(vPos * vec2(26.0, 9.0)) - 0.5) * 1.1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.095, 0.06), mud * 0.55 * (1.0 - stone));
          float ice = uFrost * smoothstep(0.55, 0.9, normalize((vec4(vNormal, 0.0) * viewMatrix).xyz).y + (noise(vPos * 40.0) - 0.5) * 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95), ice);
          diffuseColor.rgb *= vSkin.x;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(st.g, 0.85, max(mud * 0.6, max(ice, stone))) + 0.02, 0.1, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bare * 0.55;')
        .replace('#include <normal_fragment_maps>', 'if (vSkin.y > 0.5 && vSkin.y < 1.5) { vec3 k = texture2D(uSteelN, vPos).xyz * 2.0 - 1.0; vec3 side = normalize((viewMatrix * vec4(vSide, 0.0)).xyz), up = normalize(cross(side, normal)); up *= sign((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).y * up.y + 1e-5); normal = normalize(normal + (side * k.x + up * k.y) * 0.9); }')
        .replace('#include <opaque_fragment>', 'outgoingLight *= mix(1.0, shade(vec2(vAt.x + uScroll, -vAt.z)), 0.7) * mix(0.12, 1.0, smoothstep(0.0, 0.55, vSkin.x));\n#include <opaque_fragment>');
    };
    return m;
  };
  const G = () => F3.GLSL.noise;

  /* ---- Coins -------------------------------------------------------------- */
  let coinGeo, gold;
  const coinParts = () => {
    if (coinGeo) return;
    const edge = turned([[0.415, -0.035], [0.43, -0.022], [0.43, 0.022], [0.415, 0.035]], 96), n = edge.attributes.normal, p = edge.attributes.position, uv = edge.attributes.uv;
    for (let i = 0; i < n.count; i++) { uv.setXY(i, 0.5, 0.5); if (Math.floor(i / 2) % 2) { const a = Math.atan2(p.getZ(i), p.getX(i)); n.setXYZ(i, Math.cos(a + 0.55), n.getY(i), Math.sin(a + 0.55)); } }

    const top = new T.CircleGeometry(0.417, 64).translate(0, 0, 0.035), back = new T.CircleGeometry(0.417, 64).rotateY(PI).translate(0, 0, -0.035); edge.rotateX(PI / 2);
    coinGeo = merge([[edge], [top], [back]]);
    gold = new T.MeshStandardMaterial({ color: new T.Color(1.0, 0.64, 0.2), metalness: 1, roughness: 0.24, normalMap: maps.coinN, normalScale: new T.Vector2(0.9, 0.9), envMapIntensity: 1.25 });

  };
  F3.makeCoin = () => { coinParts(); const m = new T.Mesh(coinGeo, gold); m.castShadow = true; return m; };

  /* ---- Power-ups: a small metal object floating in a glass ball ------------- */
  const cyl = (a, b, h, n = 32) => new T.CylinderGeometry(a, b, h, n), box = (x, y, z) => new T.BoxGeometry(x, y, z), orb = (r, w = 32, h = 20) => new T.SphereGeometry(r, w, h);
  const metal = (c, roughness = 0.28, metalness = 1) => new T.MeshStandardMaterial({ color: c, roughness, metalness });
  const ICONS = {
    shield: () => {
      const s = new T.LatheGeometry([[0, 0.12], [0.1, 0.115], [0.2, 0.09], [0.3, 0.045], [0.345, 0.02], [0.36, 0.035], [0.385, 0.03], [0.39, 0], [0.36, -0.02], [0, 0.05]].map(p => new T.Vector2(...p)), 56);
      return [[s, metal('#8fa6b8', 0.3), [0, 0, 0], [PI / 2, 0, 0]], [orb(0.1), metal('#d8b25a', 0.25), [0, 0, 0.09]], [new T.TorusGeometry(0.24, 0.014, 10, 56), metal('#d8b25a', 0.25), [0, 0, 0.082]]];
    },
    magnet: () => {
      const red = metal('#a3120c', 0.3, 0.1), steel = metal('#c9ced3', 0.22);
      return [[new T.TorusGeometry(0.23, 0.088, 20, 40, PI), red, [0, 0.05, 0]], ...[-1, 1].flatMap(s => [[cyl(0.088, 0.088, 0.16), red, [0.23 * s, -0.03, 0]], [cyl(0.088, 0.088, 0.13), steel, [0.23 * s, -0.175, 0]]])];
    },
    slow: () => {
      const brass = metal('#c99a3f', 0.25), dial = metal('#f1ede2', 0.5, 0), ink = metal('#14161a', 0.4, 0);
      return [[cyl(0.36, 0.36, 0.1, 48), brass, [0, -0.02, 0], [PI / 2, 0, 0]], [new T.TorusGeometry(0.34, 0.032, 14, 56), brass, [0, -0.02, 0.05]], [cyl(0.32, 0.32, 0.01, 48), dial, [0, -0.02, 0.052], [PI / 2, 0, 0]],
        ...Array.from({ length: 12 }, (_, i) => [box(0.014, i % 3 ? 0.035 : 0.06, 0.006), ink, [Math.sin(i * PI / 6) * 0.27, -0.02 + Math.cos(i * PI / 6) * 0.27, 0.06], [0, 0, -i * PI / 6]]),
        [box(0.02, 0.17, 0.008), ink, [0.045, 0.045, 0.064], [0, 0, -0.6]], [box(0.014, 0.23, 0.008), ink, [-0.05, 0.07, 0.07], [0, 0, 0.5]], [cyl(0.05, 0.05, 0.09), brass, [0, 0.4, 0]], [new T.TorusGeometry(0.06, 0.014, 10, 24), brass, [0, 0.47, 0]]];
    },
    tiny: () => {
      const cap = metal('#8f1710', 0.35, 0), stem = metal('#e9dcc0', 0.7, 0), spot = metal('#f4ecdc', 0.8, 0), top = new T.LatheGeometry([[0, 0.24], [0.1, 0.235], [0.2, 0.2], [0.29, 0.13], [0.34, 0.03], [0.345, -0.02], [0.32, -0.035], [0.2, 0], [0.06, 0.02]].map(p => new T.Vector2(...p)), 48);
      return [[top, cap, [0, 0.03, 0]], [cyl(0.075, 0.115, 0.36), stem, [0, -0.16, 0]], ...[[0.12, 0.225, 0.16, 0.05], [-0.14, 0.22, 0.13, 0.042], [0.02, 0.265, -0.04, 0.05], [0.25, 0.12, 0.13, 0.035], [-0.05, 0.13, 0.28, 0.05], [-0.27, 0.1, 0.12, 0.04]].map(([x, y, z, r]) => [orb(r, 12, 8), spot, [x, y + 0.02, z], [0, 0, 0], [1, 0.55, 1]])];
    },
    double: () => { coinParts(); return [[coinGeo, gold, [-0.13, 0.08, -0.07], [0, 0.2, 0], 0.74], [coinGeo, gold, [0.13, -0.09, 0.09], [0, -0.15, 0], 0.74]]; },
  };
  let ball;
  F3.makePower = kind => {
    const g = new T.Group(), inner = new T.Group(); g.add(inner);
    for (const [geo, m, p, r, s] of ICONS[kind]()) { const o = new T.Mesh(geo, m); o.position.set(...p); if (r) o.rotation.set(...r); if (s) Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.castShadow = true; inner.add(o); }
    ball ??= orb(0.64, 48, 32); g.add(new T.Mesh(ball, F3.glass(F3.POWERS[kind].color))); g.userData.inner = inner; return g;
  };
  /* Thin glass: clear in the middle, tinted and mirror-like towards the rim. */
  F3.glass = (tint, strength = 1) => {
    const m = new T.MeshStandardMaterial({ color: '#000000', roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.1 }), c = new T.Color(tint);
    m.onBeforeCompile = s => {
      s.uniforms.uTint = { value: c };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;').replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4), shine = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        outgoingLight = outgoingLight * (0.7 + rim * 1.5) + uTint * (0.05 + rim * 0.85) * ${strength.toFixed(2)}; diffuseColor.a = clamp(0.05 + rim * 0.75 + shine * 0.5, 0.0, 1.0);
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'glass' + strength; return m;
  };
}
