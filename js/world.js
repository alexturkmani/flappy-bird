/* The landscape: a path-traced panorama far away, real ground with grass near by, and trees or buildings between.
   Everything here is instanced and scrolled on the graphics card. Scale: one unit is about 0.6 m. */
{
  const T = THREE, G = F3.GLSL, rand = (a, b) => a + Math.random() * (b - a);

  /* sun: direction to the light. key: extra light colour where there is no sun. trees: [tile, size, count, z from, z to]. */
  const LANDS = {
    meadow: {
      sun: [-0.72, 0.62, 0.3], env: 1, tile: 3.4, pathTile: 3, path: 2.1, rough: [0.95, 0.95], wind: 1, grass: [0.92, 1, 3], tint: [1, 1, 1],
      trees: [[0, 0.62, 9, -24, -60], [1, 0.62, 8, -21, -56], [2, 0.72, 9, -17, -48], [3, 0.8, 7, -34, -66]],
    },
    canyon: {
      sun: [-0.8, 0.4, 0.34], env: 1, tile: 5, pathTile: 3.6, path: 2.3, rough: [1, 1], wind: 0.6, grass: [0.95, 0.55, 1], tint: [1, 1, 1],
      trees: [[0, 1, 34, -6.5, -40], [1, 1, 9, -16, -46], [2, 1, 7, -14, -44], [3, 1, 5, -30, -62]],
    },
    snow: {
      sun: [-0.66, 0.44, -0.22], env: 0.62, tile: 5, pathTile: 3.6, path: 1.7, rough: [0.7, 0.75], wind: 0.5, grass: [1.05, 0.2, 1], tint: [1, 1, 1],
      trees: [[0, 0.7, 14, -16, -58], [1, 0.7, 14, -13, -52], [2, 0.7, 12, -18, -62]],
    },
    city: {
      sun: [-0.35, 0.72, 0.6], env: 1.75, key: [0.62, 0.42, 0.27], tile: 3.4, pathTile: 4, path: 4.3, rough: [0.75, 0.42], wind: 0.4, grass: [0, 0, 1], tint: [1, 1, 1],
      trees: [[0, 0.62, 10, -7.6, -8.2]],
    },
  };
  const SIZES = F3.TREE_SIZES;
  const files = id => ['pano_' + id, 'env_' + id, 'ground_' + id, 'ground_' + id + '_n', 'path_' + id, 'path_' + id + '_n', 'trees_' + id, ...(id === 'city' ? ['wall_brick', 'wall_office', 'wall_stone', 'wall_shop'] : ['grass_' + id])];
  F3.worldFiles = files;

  const SPAN = 168, BACK = 66; // scenery repeats after this many units, starting this far behind the bird

  F3.World = class {
    constructor(scene, gl) {
      this.scene = scene; this.gl = gl; this.packs = {}; this.coming = {}; this.id = null; this.scroll = 0;
      const blank = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, T.RGBAFormat); blank.needsUpdate = true; this.blank = blank;
      this.u = { uPano: { value: blank }, uScroll: { value: 0 }, uTime: { value: 0 }, uVeil: { value: 0 }, uVeilColour: { value: new T.Color() }, uWind: { value: 1 }, uCloud: { value: 0 }, uFine: { value: 1 }, uLine: { value: blank }, uSkyFit: { value: new T.Vector3(0, 1, 1) }, uAmb: { value: new T.Color() } };
      this.pmrem = new T.PMREMGenerator(gl);
      this.sun = new T.DirectionalLight('#fff', 1); this.sun.target.position.set(9, 2, 0); this.sun.castShadow = true;
      Object.assign(this.sun.shadow.camera, { left: -30, right: 30, top: 24, bottom: -20, near: 1, far: 110 });
      this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 2.2;
      scene.add(this.sun, this.sun.target);
      this.buildSky(); this.buildGround(); this.buildTrees(); this.buildGrass(); this.buildCity(); this.buildFront(); this.buildFlock();
    }

    /* ---- Loading ---- */
    load(id, tick) {
      if (this.packs[id]) return Promise.resolve(this.packs[id]);
      return this.coming[id] ??= this.fetch(id, tick).finally(() => { delete this.coming[id]; });
    }
    async fetch(id, tick) {
      const A = F3.assets, p = { id, sky: F3.LIGHT[id] }; await A.all(files(id), tick);
      p.pano = A.texture('pano_' + id, { repeat: false, aniso: 1 }); p.trees = await A.cutout('trees_' + id);
      for (const k of ['ground', 'path']) { p[k] = A.texture(`${k}_${id}`, { colour: true }); p[k + 'N'] = A.texture(`${k}_${id}_n`); }
      if (id === 'city') p.walls = ['brick', 'office', 'stone', 'shop'].map(k => A.texture('wall_' + k)); else p.grass = await A.cutout('grass_' + id);
      p.envSource = await A.radiance('env_' + id); p.env = this.pmrem.fromEquirectangular(p.envSource).texture;
      for (const t of [p.pano, p.trees, p.ground, p.groundN, p.path, p.pathN, p.grass, ...(p.walls || [])]) if (t) { this.gl.initTexture(t); await new Promise(r => setTimeout(r, 12)); } // one upload per frame
      for (const f of files(id)) A.forget(f);
      return this.packs[id] = p;
    }
    ready(id) { return !!this.packs[id]; }
    /* A lost graphics context takes the filtered reflections with it. */
    restore() { for (const p of Object.values(this.packs)) p.env = this.pmrem.fromEquirectangular(p.envSource).texture; if (this.id) this.use(this.id); }

    /* ---- Construction ---- */
    buildSky() {
      this.dome = new T.Mesh(new T.SphereGeometry(500, 48, 32), new T.ShaderMaterial({
        side: T.BackSide, depthWrite: false, depthTest: false, uniforms: this.u,
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: G.hdr + G.pano + G.noise + G.veil + `varying vec3 d; uniform sampler2D uLine; uniform vec3 uSkyFit; uniform float uTime, uFine;
          vec3 heavens(){ // the land stays put while the clouds above it drift by
            vec3 e = normalize(d); float az = degrees(atan(e.z, e.x)), u = az > 60.0 ? (300.0 - az) / 240.0 : (az + 180.0) / 240.0, v = (degrees(asin(clamp(e.y, -1.0, 1.0))) + 6.0) / 56.0;
            float over = smoothstep(0.012, 0.075, v - texture2D(uLine, vec2(u, 0.5)).r * 1.02); vec3 c = over < 1.0 ? hdr(textureLod(uPano, vec2(u, clamp(v, 0.002, 0.998)), 0.0).rgb) : vec3(0.0); if (over <= 0.0) return c;
            float s = mod(u * uSkyFit.y + uTime * 0.0011, 2.0); s = 1.0 - abs(s - 1.0); // turns back at either end, so there is never a seam
            vec2 at = vec2(s * 4.3, uSkyFit.x + v * uSkyFit.y), n = at * 26.0; if (uFine < 0.5) return mix(c, hdr(textureLod(uPano, vec2(s, clamp(at.y, 0.002, 0.998)), 0.0).rgb), over);
            // the photograph is soft this close, so fray the clouds with finer wisps
            float w1 = noise(n) - 0.5, w2 = noise(n * 2.3 + 7.0) - 0.5, w3 = noise(n * 5.1 + 3.0) - 0.5, w4 = noise(n * 11.0) - 0.5; vec2 fray = vec2(w1 + w2 * 0.8 + w3 * 0.6 + w4 * 0.35, w2 - w1 * 0.8 + w4 * 0.5 - w3 * 0.6) * vec2(0.0016, 0.0062);
            vec3 k = hdr(textureLod(uPano, vec2(s + fray.x, clamp(at.y + fray.y, 0.002, 0.998)), 0.0).rgb); float cloud = smoothstep(0.55, 0.85, k.r / max(k.b, 0.001)); k *= 1.0 + (w2 * 0.35 + w3 * 0.4 + w4 * 0.35) * 0.42 * cloud;
            return mix(c, k, over); }
          void main(){ gl_FragColor = vec4(mix(heavens(), uVeilColour, smoothstep(0.0, 1.0, uVeil) * mix(1.0, 0.55, smoothstep(0.1, 0.6, normalize(d).y))), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      this.dome.renderOrder = -5; this.dome.frustumCulled = false; this.scene.add(this.dome);
    }

    buildGround() {
      const u = this.gu = { ...this.u, uA: { value: this.blank }, uAn: { value: this.blank }, uB: { value: this.blank }, uBn: { value: this.blank }, uTile: { value: new T.Vector2(3, 3) }, uPath: { value: 2 }, uRough: { value: new T.Vector2(1, 1) }, uCity: { value: 0 }, uTint: { value: new T.Vector3(1, 1, 1) } };
      const m = new T.MeshStandardMaterial({ roughness: 1 });
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, u);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vAt; uniform sampler2D uA, uAn, uB, uBn; uniform vec2 uTile, uRough; uniform float uPath, uScroll, uCity; uniform vec3 uTint; float gMix, gWet;
          ${G.hdr}${G.pano}${G.noise}${G.shade}${G.veil}
          vec2 turn(vec2 p){ return vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8); }`)
          .replace('#include <map_fragment>', `
            vec2 at = vec2(vAt.x + uScroll, -vAt.z);
            float big = noise(at * 0.09) * 0.6 + noise(at * 0.31) * 0.4, far = distance(vAt, cameraPosition);
            float wob = uCity > 0.5 ? 0.0 : (noise(at * 0.8) - 0.5) * 0.9 + (noise(at * 3.1) - 0.5) * 0.5;
            gMix = uCity > 0.5 ? step(abs(vAt.z), uPath) : 1.0 - smoothstep(uPath - 0.45, uPath + 0.45, abs(vAt.z) + wob);
            vec2 ua = at / uTile.x, ub = at / uTile.y;
            vec3 a = mix(texture2D(uA, ua).rgb, texture2D(uA, turn(ua) * 0.43 + 0.37).rgb, 0.45) * mix(0.72, 1.24, big);
            vec3 b = texture2D(uB, ub).rgb * mix(0.85, 1.12, noise(at * 0.22 + 9.0));
            gWet = 0.0;
            if (uCity > 0.5) { // painted lines, a kerb and puddles left by the rain
              float dash = step(fract(at.x / 7.0), 0.45) * (1.0 - smoothstep(0.075, 0.095, abs(vAt.z))) + (1.0 - smoothstep(0.05, 0.07, abs(abs(vAt.z) - uPath + 0.55)));
              b = mix(b, vec3(0.42, 0.40, 0.35), clamp(dash, 0.0, 1.0) * (0.5 + 0.5 * noise(at * 5.0)));
              float kerb = step(uPath, abs(vAt.z)) * (1.0 - step(uPath + 0.28, abs(vAt.z))); a = mix(a, vec3(0.24, 0.235, 0.225) * (0.75 + 0.4 * noise(at * 4.0)) * (0.55 + 0.45 * smoothstep(0.0, 0.03, fract(at.x / 2.4))), kerb);
              a *= 1.0 - 0.45 * smoothstep(0.25, 0.0, uPath - abs(vAt.z)) * step(abs(vAt.z), uPath);
              gWet = smoothstep(0.42, 0.66, noise(at * vec2(0.16, 0.34) + 3.0) * 0.65 + noise(at * 0.9) * 0.35) * gMix; b *= mix(0.8, 0.45, gWet);
            }
            diffuseColor.rgb = mix(a, b, gMix) * uTint * shade(at);`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(uRough.x, uRough.y, gMix), 0.06, gWet);')
          .replace('#include <normal_fragment_maps>', `
            vec3 na = texture2D(uAn, ua).xyz * 2.0 - 1.0, nb = texture2D(uBn, ub).xyz * 2.0 - 1.0, nt = mix(na, nb, gMix);
            nt.xy *= (1.0 - smoothstep(18.0, 70.0, far)) * (1.0 - gWet * 0.93);
            normal = normalize((viewMatrix * vec4(nt.x, max(nt.z, 0.2), -nt.y, 0.0)).xyz);`)
          .replace('#include <opaque_fragment>', `
            if (uCity > 0.5) { // pools of light under the street lamps, and their long reflections on wet tarmac
              vec3 lamp = vec3(1.0, 0.56, 0.24) * 1.5, look = normalize(cameraPosition - vAt), up = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
              for (int k = -1; k < 2; k++) for (int j = 0; j < 2; j++) {
                vec3 L = vec3((floor(at.x / 24.0) + float(k) + 0.5) * 24.0 - uScroll, 9.2, j == 0 ? -4.1 : 4.1) - vAt; float d2 = dot(L, L); vec3 l = L / sqrt(d2);
                outgoingLight += lamp * diffuseColor.rgb * 46.0 * l.y * l.y / d2;
                float h = max(dot(up, normalize(l + look)), 0.0); outgoingLight += lamp * (pow(h, mix(60.0, 900.0, gWet)) * mix(0.10, 2.6, gWet)) * gMix;
              }
            }
            float edge = smoothstep(55.0, 150.0, far); if (edge > 0.0) outgoingLight = mix(outgoingLight, panoAt(vAt - cameraPosition), edge);
            outgoingLight = veil(outgoingLight, far - 14.0);
            #include <opaque_fragment>`);
      };
      this.ground = new T.Mesh(new T.PlaneGeometry(460, 420), m); this.ground.rotation.x = -Math.PI / 2; this.ground.position.set(60, 0, 0); this.ground.receiveShadow = true; this.scene.add(this.ground);
    }

    instanced(base, n, attrs) {
      const g = new T.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
      for (const k in attrs) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(n * attrs[k]), attrs[k]));
      g.instanceCount = n; return g;
    }

    buildTrees() {
      const N = this.treeMax = 150, card = new T.PlaneGeometry(1, 1); card.translate(0, 0.5, 0);
      const g = this.treeGeo = this.instanced(card, N, { aAt: 4, aLook: 4 });
      const tu = this.tu = { ...this.u, uMap: { value: this.blank }, uTiles: { value: 4 }, uChase: { value: 0 }, uShade: { value: 1 } };
      const place = `attribute vec4 aAt, aLook; uniform float uScroll, uTime, uWind, uTiles, uChase;
        vec3 spot(){ return vec3(mod(aAt.x - uScroll, ${SPAN}.0) - ${BACK}.0, 0.0, aAt.y); }`;
      const trees = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: tu, ...F3.CUT, side: T.DoubleSide,
        vertexShader: place.replace(', uTime', '') + G.noise + G.shade + `varying vec2 vUv; varying vec3 vAt; varying float vTone;
          void main(){ vec3 b = spot(); vec2 c = normalize(cameraPosition.xz - b.xz); float s = aAt.z;
            vec3 p = b + vec3(c.y, 0.0, -c.x) * position.x * s; p.y += (position.y - 0.012) * s;
            p.x += (sin(uTime * 1.1 + aAt.x) * 0.5 + sin(uTime * 2.3 + aAt.x * 1.7) * 0.25) * uWind * 0.013 * s * position.y * position.y;
            if (aAt.y > 0.0 && uChase < 0.5) p.y = -900.0;
            vUv = vec2((aLook.x + (aLook.y > 0.5 ? 1.0 - uv.x : uv.x)) / uTiles, uv.y); vAt = p; vTone = aLook.z * mix(1.0, shade(vec2(b.x + uScroll, -b.z)), 0.8);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: G.hdr + G.pano + G.veil + `uniform sampler2D uMap; uniform float uShade; varying vec2 vUv; varying vec3 vAt; varying float vTone;
          void main(){ vec4 t = texture2D(uMap, vUv); float a = clamp((t.a - 0.42) / max(fwidth(t.a), 0.04) + 0.5, 0.0, 1.0); if (a < 0.02) discard;
            vec3 c = hdr(t.rgb) * vTone * uShade, v = vAt - cameraPosition; float d = length(v);
            c = mix(c, panoAt(vec3(v.x, max(v.y, 0.0) * 0.2 + 1.5, v.z)), 0.42 * smoothstep(30.0, 170.0, d));
            gl_FragColor = vec4(veil(c, d - 16.0), a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      trees.frustumCulled = false; trees.renderOrder = 1; this.trees = trees; this.scene.add(trees);

      const flat = new T.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
      const sg = this.shadeGeo = this.instanced(flat, N, {}); sg.setAttribute('aAt', g.attributes.aAt); sg.setAttribute('aLook', g.attributes.aLook);
      this.shades = new T.Mesh(sg, new T.ShaderMaterial({
        uniforms: { ...tu, uLean: { value: new T.Vector2() } }, transparent: true, depthWrite: false,
        vertexShader: place + `uniform vec2 uLean; varying vec2 q; void main(){ q = position.xz * 2.0; vec3 b = spot(); float s = aAt.z * aLook.w; vec3 p = b + vec3(position.x * s * 1.5, 0.03, position.z * s * 0.8); p.xz += uLean * s * 0.35; if (aAt.y > 0.0 && uChase < 0.5) p.y = -900.0; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: `uniform float uVeil; varying vec2 q; void main(){ float r = length(q); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * (1.0 - uVeil) * pow(max(0.0, 1.0 - r), 0.8) * smoothstep(1.0, 0.5, r)); }`,
      }));
      this.shades.frustumCulled = false; this.shades.renderOrder = -2; this.scene.add(this.shades);
    }

    buildGrass() {
      const N = this.grassMax = 11000, card = new T.PlaneGeometry(1, 1, 1, 3); card.translate(0, 0.5, 0);
      const g = this.grassGeo = this.instanced(card, N, { aAt: 4, aTone: 3 }), a = g.attributes.aAt.array, tone = g.attributes.aTone.array;
      for (let i = 0; i < N; i++) { // near the path first, thinning out with distance
        const side = i % 5 < 3 ? -1 : 1, z = side * (2.3 + 27 * Math.random() ** 1.7);
        a.set([Math.random() * 132, z, rand(0.5, 1.15) * (1 + Math.abs(z) * 0.012), rand(-1, 1)], i * 4);
        tone.set([Math.random(), rand(0.78, 1.16), Math.random()], i * 3);
      }
      const gu = this.vu = { ...this.u, uMap: { value: this.blank }, uTiles: { value: 3 }, uChase: { value: 0 }, uGrow: { value: new T.Vector2(1, 1) }, uPatchy: { value: 0 } };
      const m = new T.MeshLambertMaterial({ side: T.DoubleSide, alphaTest: 0.4, ...F3.CUT });
      m.defines = { USE_UV: '' };
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, gu);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
            attribute vec4 aAt; attribute vec3 aTone; uniform float uScroll, uTime, uWind, uTiles, uChase; uniform vec2 uGrow; varying vec2 vPic; varying vec3 vAt, vTone; uniform float uPatchy; ${G.noise}${G.shade.replace(', uTime', '')}`)
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
          .replace('#include <begin_vertex>', `
            vec3 b = vec3(mod(aAt.x - uScroll, 132.0) - 48.0, 0.0, aAt.y); vec2 c = normalize(cameraPosition.xz - b.xz); float k = aAt.w * 0.6;
            vec2 r = vec2(c.y * cos(k) - c.x * sin(k), -c.x * cos(k) - c.y * sin(k));
            vec2 w = vec2(b.x + uScroll, b.z); float patchy = noise(w * 0.21) * 0.62 + noise(w * 0.63 + 7.0) * 0.38;
            float show = step(aTone.z, uGrow.y) * mix(1.0, smoothstep(0.5, 0.68, patchy), uPatchy) * smoothstep(-48.0, -40.0, b.x) * (1.0 - smoothstep(72.0, 84.0, b.x)) * ((aAt.y > 9.0 && uChase < 0.5) ? 0.0 : 1.0), s = aAt.z * 1.75 * show * uGrow.x;
            vec3 transformed = b + vec3(r.x, 0.0, r.y) * position.x * s; transformed.y = (position.y - 0.10) * s;
            float gust = sin(uTime * 1.7 + b.x * 0.35 + uScroll * 0.35 + b.z * 0.2) * 0.6 + sin(uTime * 4.1 + aAt.x * 3.0) * 0.25 + 0.35;
            transformed.xz += vec2(gust, gust * 0.3) * uWind * 0.16 * position.y * position.y * s;
            float pick = floor(fract(aAt.x * 7.31) * (uTiles + 1.2)); pick = pick > uTiles - 0.5 ? 0.0 : pick; vPic = vec2((pick + (aAt.w > 0.0 ? uv.x : 1.0 - uv.x)) / uTiles, uv.y); vAt = transformed; vTone = vec3(aTone.y * shade(vec2(w.x, -w.y)), uv.y, aTone.x);`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
            uniform sampler2D uMap; uniform vec3 uAmb; varying vec2 vPic; varying vec3 vAt, vTone; ${G.hdr}${G.veil}`)
          .replace('#include <map_fragment>', `vec4 t = texture2D(uMap, vPic); diffuseColor = vec4(pow(t.rgb, vec3(2.2)) * vTone.x * mix(0.66, 1.08, smoothstep(0.0, 0.35, vTone.y)) * mix(vec3(1.0), vec3(1.10, 1.0, 0.72), vTone.z * 0.5), t.a);`)
          .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nirradiance += uAmb * PI;')
          .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
          .replace('#include <opaque_fragment>', 'outgoingLight = veil(outgoingLight, distance(vAt, cameraPosition) - 14.0);\n#include <opaque_fragment>');
      };
      this.grass = new T.Mesh(g, m); this.grass.frustumCulled = false; this.grass.receiveShadow = true; this.scene.add(this.grass);
    }

    buildCity() {
      const city = this.city = new T.Group(); this.scene.add(city); city.visible = false;
      const N = 34, box = new T.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
      const g = this.instanced(box, N, { aAt: 4, aSize: 4 }), a = g.attributes.aAt.array, q = g.attributes.aSize.array;
      let i = 0;
      for (const side of [-1, 1]) for (let x = 0; i < (side < 0 ? N / 2 : N); i++) { // an unbroken street front, with an alley now and then
        const w = SPAN / 17, wide = w * (i % 4 === 3 ? 0.72 : rand(0.97, 1)), deep = rand(9, 13);
        a.set([x + w / 2, side * (11.4 + deep / 2 + (i % 3 === 1 ? 0.5 : 0)), i % 3, rand(0, 1)], i * 4); q.set([wide, [15, 25, 20, 32, 17, 22, 40][i * 5 % 7], deep, rand(0.8, 1.15)], i * 4); x += w;
      }
      const wu = this.wu = { ...this.u, uChase: { value: 0 }, w0: { value: this.blank }, w1: { value: this.blank }, w2: { value: this.blank }, w3: { value: this.blank } };
      const walls = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: wu,
        vertexShader: `attribute vec4 aAt, aSize; uniform float uScroll, uChase; varying vec3 vL, vN, vAt; varying vec4 vI; varying float vH;
          void main(){ vec3 b = vec3(mod(aAt.x - uScroll, ${SPAN}.0) - ${BACK}.0, 0.0, aAt.y), p = b + position * aSize.xyz; if (aAt.y > 0.0 && uChase < 0.5) p.y = -900.0;
            vL = position * aSize.xyz; vN = normal; vAt = p; vI = vec4(aAt.zw, aSize.w, 0.0); vH = aSize.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: G.hdr + G.pano + G.noise + G.veil + `uniform sampler2D w0, w1, w2, w3; uniform float uTime; varying vec3 vL, vN, vAt; varying vec4 vI; varying float vH;
          vec3 wall(vec2 uv, float k){ return hdr((k < 0.5 ? texture2D(w0, uv) : k < 1.5 ? texture2D(w1, uv) : texture2D(w2, uv)).rgb); }
          void main(){ float side = step(0.5, abs(vN.x)); vec2 m = vec2(side > 0.5 ? vL.z : vL.x, vL.y); vec3 c;
            vec2 uv = vec2(m.x / 20.0 + floor(vI.y * 5.0) / 5.0, (m.y - 5.0) / 20.0 + floor(vI.y * 13.0) * 0.25);
            if (vN.y > 0.5) c = vec3(0.03, 0.035, 0.05);
            else if (m.y < 5.0) { c = hdr(texture2D(w3, vec2(m.x / 25.0 + floor(vI.y * 3.0) / 3.0 + vI.y * 0.02, m.y / 5.0)).rgb) * mix(0.75, 1.25, fract(vI.y * 7.7));
            } else c = wall(uv, vI.x) * vI.z;
            c *= mix(1.0, 0.7, side); c += vec3(1.0, 0.56, 0.24) * 0.045 * exp(-abs(m.y - 7.0) * 0.32) * (1.0 - step(0.5, vN.y));
            float top = vH - m.y; c = mix(c, vec3(0.06, 0.058, 0.065), step(top, 0.7) * step(vN.y, 0.5)); c *= 1.0 - 0.5 * smoothstep(0.35, 0.0, abs(top - 0.85)) * step(vN.y, 0.5);
            vec3 v = vAt - cameraPosition; float d = length(v); c = mix(c, panoAt(vec3(v.x, 6.0, v.z)) * 0.8, 0.5 * smoothstep(35.0, 170.0, d));
            gl_FragColor = vec4(veil(c, d - 14.0), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      walls.frustumCulled = false; city.add(walls);

      /* Street lamps, one every 24 units, in step with the light pools painted by the ground. */
      const L = 7, parts = [new T.CylinderGeometry(0.09, 0.15, 9, 12).translate(0, 4.5, -1.1), new T.CylinderGeometry(0.2, 0.26, 0.9, 12).translate(0, 0.45, -1.1), new T.CylinderGeometry(0.05, 0.06, 1.5, 8).rotateX(Math.PI / 2 - 0.12).translate(0, 9.05, -0.4), new T.BoxGeometry(0.5, 0.13, 1).translate(0, 9.2, 0.25)];
      this.lamps = [];
      const iron = new T.MeshStandardMaterial({ color: '#23262b', roughness: 0.5, metalness: 0.6 }), glow = new T.MeshBasicMaterial({ color: new T.Color(9, 5.2, 2.3) }), bulb = new T.PlaneGeometry(0.4, 0.85).rotateX(Math.PI / 2);
      for (let s = 0; s < 2; s++) for (let k = 0; k < L; k++) {
        const o = new T.Group(); for (const p of parts) { const m = new T.Mesh(p, iron); m.castShadow = false; o.add(m); }
        const b = new T.Mesh(bulb, glow); b.position.set(0, 9.12, 0.28); o.add(b);
        o.position.z = s ? 4.4 : -4.4; o.rotation.y = s ? Math.PI : 0; o.userData.k = k; o.userData.near = !!s; city.add(o); this.lamps.push(o);
      }
    }

    /* Tall plants right in front of the lens, too close to be sharp. They rush past, which gives the flight its speed. */
    buildFront() {
      const N = 12, card = new T.PlaneGeometry(1, 1, 1, 3); card.translate(0, 0.5, 0);
      const g = this.instanced(card, N, { aAt: 4 }), a = g.attributes.aAt.array;
      for (let i = 0; i < N; i++) a.set([(i + rand(0, 0.8)) * 44 / N, rand(5.5, 9), rand(0.75, 1.3), Math.random()], i * 4);
      const fu = this.fu = { ...this.u, uMap: { value: this.blank }, uTiles: { value: 3 }, uTan: { value: 0.34 }, uLight: { value: new T.Color() } };
      this.front = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: fu, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, side: T.DoubleSide,
        vertexShader: `attribute vec4 aAt; uniform float uScroll, uTime, uWind, uTiles, uTan; varying vec3 vPic;
          void main(){ float q = aAt.y, tall = q * uTan * 0.62 * aAt.z; vec3 p = vec3(mod(aAt.x - uScroll, 44.0) - 22.0, -q * uTan, -q); // hung on the lower edge of the picture
            p.x += position.x * tall * 1.5 + (sin(uTime * 1.9 + aAt.w * 9.0) * 0.6 + sin(uTime * 4.3 + aAt.w * 20.0) * 0.2) * uWind * 0.10 * position.y * tall; p.y += (position.y - 0.25) * tall;
            vPic = vec3(floor(aAt.w * uTiles) + uv.x, uv.y, uTiles); gl_Position = projectionMatrix * vec4(p, 1.0); }`,
        fragmentShader: G.hdr + G.veil + `uniform sampler2D uMap; uniform vec3 uLight; varying vec3 vPic;
          void main(){ vec4 t = vec4(0.0); float left = floor(vPic.x);
            for (int i = 0; i < 5; i++) { float r = sqrt(float(i) / 4.0) * 0.04, a = float(i) * 2.4; vec2 u = vec2(clamp(vPic.x - left + cos(a) * r, 0.01, 0.99) + left, clamp(vPic.y + sin(a) * r, 0.01, 0.99)); vec4 s = texture2D(uMap, vec2(u.x / vPic.z, u.y), 2.5); t += vec4(pow(s.rgb, vec3(2.2)) * s.a, s.a); }
            t /= 5.0; float a = smoothstep(0.0, 0.85, t.a) * smoothstep(0.0, 0.1, 1.0 - vPic.y); if (a < 0.004) discard;
            vec3 c = t.rgb / max(t.a, 0.01) * uLight * mix(0.55, 1.0, vPic.y); gl_FragColor = vec4(mix(c, uVeilColour, uVeil) * a, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      this.front.frustumCulled = false; this.front.renderOrder = 6; this.scene.add(this.front);
    }

    /* A loose flock crossing the sky far away. */
    buildFlock() {
      const N = 13, wing = new T.BufferGeometry(); wing.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, -0.4, 0, 0, 0.34, 1, 0, 0.2, 0, 0, -0.4, 0, 0, 0.34, -1, 0, 0.2]), 3));
      const g = this.instanced(wing, N, { aAt: 4 }), a = g.attributes.aAt.array;
      for (let i = 0; i < N; i++) { const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1); a.set([Math.abs(k) * 2.5 + rand(-0.6, 0.6), k * 0.55 + rand(-0.5, 0.5), k * 1.9, Math.random()], i * 4); }
      this.flock = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: this.u, side: T.DoubleSide,
        vertexShader: `attribute vec4 aAt; uniform float uTime, uScroll; varying float vD;
          void main(){ float t = uTime + aAt.w * 5.0, beat = sin(t * 8.5) * smoothstep(-0.5, 0.4, sin(t * 0.7)), s = 1.6;
            vec3 p = vec3(position.z, abs(position.x) * beat * 0.75 - beat * 0.12 - position.z * 0.55, position.x * (1.0 - 0.25 * abs(beat))) * s; p.xz = vec2(p.x * 0.62 + p.z * 0.78, p.z * 0.62 - p.x * 0.78); // turned a little towards us, so the wings show
            p += vec3(68.0 - mod(uTime * 2.6 + uScroll * 0.12, 190.0) + aAt.x + sin(t * 0.5) * 0.5, 23.0 + aAt.y + sin(uTime * 0.23) * 2.5 + sin(t * 0.9) * 0.3, -78.0 + aAt.z);
            vD = distance(p, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: G.veil + `varying float vD; void main(){ gl_FragColor = vec4(veil(vec3(0.05, 0.05, 0.06), vD), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      this.flock.frustumCulled = false; this.scene.add(this.flock);
    }

    /* ---- Swapping worlds ---- */
    use(id) {
      const p = this.packs[id], L = LANDS[id], sky = p.sky; this.id = id; this.land = L;
      this.u.uPano.value = p.pano; this.u.uWind.value = L.wind; this.u.uCloud.value = id === 'city' ? 0 : id === 'snow' ? 0.3 : 0.5;
      const line = F3.SKYLINE[id], top = Math.max(...line) / 250 + 0.02, low = Math.min(...line) / 250, fit = (1 - top) / (1 - low); this.u.uSkyFit.value.set(1 - fit, fit, 0); // the drifting part is cut from above the highest peak
      p.line ??= Object.assign(new T.DataTexture(new Uint8Array(line.flatMap(v => [Math.round(v * 1.02), 0, 0, 255])), line.length, 1, T.RGBAFormat), { magFilter: T.LinearFilter, minFilter: T.LinearFilter, needsUpdate: true }); this.u.uLine.value = p.line;
      this.fu.uMap.value = p.grass || this.blank; this.fu.uTiles.value = L.grass[2]; this.fu.uLight.value.setRGB(...sky.white).multiplyScalar(0.85); this.flock.visible = id !== 'city';
      const gu = this.gu; gu.uA.value = p.ground; gu.uAn.value = p.groundN; gu.uB.value = p.path; gu.uBn.value = p.pathN; gu.uTile.value.set(L.tile, L.pathTile); gu.uPath.value = L.path; gu.uRough.value.set(...L.rough); gu.uCity.value = id === 'city' ? 1 : 0; gu.uTint.value.set(...L.tint);
      this.scene.environment = p.env; this.scene.environmentIntensity = L.env;
      const d = new T.Vector3(...L.sun).normalize(); this.sun.position.copy(d).multiplyScalar(52).add(this.sun.target.position);
      const c = L.key || sky.white.map((w, k) => Math.max(0, w - sky.sky[k]) * L.env / d.y); this.sun.color.setRGB(c[0], c[1], c[2]); this.sun.intensity = Math.PI;
      this.u.uAmb.value.setRGB(...sky.sky.map(v => v * L.env));
      this.u.uVeilColour.value.setRGB(...sky.haze);
      this.vu.uMap.value = p.grass || this.blank; this.vu.uTiles.value = L.grass[2]; this.grass.visible = !!p.grass && this.grassAmount > 0; this.vu.uGrow.value.set(L.grass[0], L.grass[1]); this.vu.uPatchy.value = id !== 'meadow' ? 1 : this.grassAmount < 0.5 ? 0.6 : 0;
      this.city.visible = id === 'city'; if (p.walls) [this.wu.w0.value, this.wu.w1.value, this.wu.w2.value, this.wu.w3.value] = p.walls;
      this.tu.uMap.value = p.trees; this.tu.uTiles.value = p.trees.userData.tiles;
      this.shades.material.uniforms.uLean.value.set(-d.x / d.y * 0.4, -d.z / d.y * 0.4); this.shades.visible = id !== 'city';
      this.plant(id, L);
    }

    plant(id, L) {
      const a = this.treeGeo.attributes.aAt, k = this.treeGeo.attributes.aLook; let n = 0;
      const list = [];
      for (const side of [1, -1]) for (const [tile, size, count, z0, z1] of L.trees) for (let i = 0; i < count; i++) {
        const x = (i + rand(0.1, 0.9)) * SPAN / count, z = side * (z0 + (z1 - z0) * Math.random() ** 1.25), s = SIZES[id][tile] * size * rand(0.78, 1.18);
        list.push([id === 'city' ? (Math.floor(i * 7 / count) + 0.5) * 24 + (i % 2 ? 7 : -7) : x, z, s, tile]);
      }
      list.sort((p, q) => q[1] - p[1]);
      for (const [x, z, s, tile] of list.slice(0, this.treeMax)) { a.setXYZW(n, x, z, s, 0); k.setXYZW(n, tile, Math.random() > 0.5 && id === 'city' ? 1 : 0, rand(0.86, 1.1), 0.62); n++; }
      this.treeGeo.instanceCount = this.shadeGeo.instanceCount = n; a.needsUpdate = k.needsUpdate = true;
    }

    setDetail(grass, shadows, fine) {
      this.u.uFine.value = fine ? 1 : 0;
      this.grassAmount = grass; this.grassGeo.instanceCount = Math.round(this.grassMax * grass); this.grass.visible = grass > 0 && !!this.packs[this.id]?.grass;
      this.sun.castShadow = shadows > 0; if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } if (shadows) this.sun.shadow.mapSize.set(shadows, shadows);
    }

    update(dt, dx, chase) {
      this.scroll += dx; this.u.uTime.value = (this.u.uTime.value + dt) % 3600;
      this.u.uScroll.value = this.scroll;
      for (const u of [this.tu, this.vu, this.wu]) u.uChase.value = chase ? 1 : 0;
      if (this.city.visible) for (const o of this.lamps) { const s = this.scroll; o.position.x = ((o.userData.k + 0.5) * 24 - s % 168 + 168) % 168 - 48; o.visible = chase || !o.userData.near; }
    }
    follow(cam, side) { this.dome.position.copy(cam.position); this.front.visible = side && this.sun.castShadow && this.id !== 'city' && !!this.packs[this.id]?.grass; this.fu.uTan.value = Math.tan(cam.fov * Math.PI / 360); }
  };
}
