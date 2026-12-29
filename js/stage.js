/* Draws the world. Reads the simulation, never changes it. */
{
  const T = THREE, SPAN = 210, BACK = 75, UP = new T.Vector3(0, 1, 0);
  const lerp = (a, b, k) => a + (b - a) * k, ease = (rate, dt) => 1 - Math.exp(-rate * dt), rand = (a, b) => a + Math.random() * (b - a);
  const COLOURS = ['skyTop', 'skyLow', 'sun', 'ground', 'path', 'edge', 'pipe', 'lip', 'cloud', 'hemi', 'hemiLow', 'light', 'mote'];
  const NUMBERS = ['hemiPower', 'lightPower', 'stars', 'moteFall', 'moteSize', 'glow'];

  const canvasTexture = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
  };

  F3.Stage = class {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.gl.toneMapping = T.NoToneMapping;
      this.gl.shadowMap.enabled = true;
      this.gl.shadowMap.type = T.PCFSoftShadowMap;
      this.scene = new T.Scene();
      this.cam = new T.PerspectiveCamera(38, 1, 0.1, 700);
      this.time = 0; this.scroll = 0; this.view = 'menu'; this.shakeAmp = 0; this.shakeOn = true;
      this.pos = new T.Vector3(); this.look = new T.Vector3(); this.shift = { x: 0, y: 0 }; this.snap = true;
      this.pipes = new Map(); this.items = new Map(); this.freePipes = []; this.freeItems = {};
      this.mix = {}; for (const k of COLOURS) this.mix[k] = new T.Color(F3.THEMES.meadow[k]);
      for (const k of NUMBERS) this.mix[k] = F3.THEMES.meadow[k];
      this.theme = 'meadow';
      this.power = 0; this.tilt = 0; this.death = 0; this.birdSize = 1; this.birdY = 7;
      this.buildSky(); this.buildGround(); this.buildScenery(); this.buildPipes(); this.buildFx();
      this.setBird('sunny');
      this.setQuality('high');
      this.applyColours();
    }

    /* ---- Construction ---- */
    buildSky() {
      const u = this.sky = { top: { value: this.mix.skyTop }, low: { value: this.mix.skyLow }, sun: { value: this.mix.sun }, haze: { value: 0.24 }, dir: { value: new T.Vector3(0.42, 0.3, -1).normalize() } };
      this.dome = new T.Mesh(new T.SphereGeometry(400, 32, 20), new T.ShaderMaterial({
        side: T.BackSide, depthWrite: false, fog: false, uniforms: u,
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 top, low, sun, dir; uniform float haze; varying vec3 d;
          void main(){ vec3 n = normalize(d); float a = dot(n, dir);
            vec3 c = mix(low, top, smoothstep(0.0, 0.62, n.y));
            c = mix(c, sun, haze * smoothstep(0.9, 1.0, a));
            c = mix(c, sun, smoothstep(0.9982, 0.9985, a));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }));
      this.dome.renderOrder = -2; this.dome.frustumCulled = false; this.scene.add(this.dome);
      const p = []; for (let i = 0; i < 420; i++) { const a = rand(0, 6.283), y = rand(0.06, 0.95), r = Math.sqrt(1 - y * y); p.push(Math.cos(a) * r * 380, y * 380, Math.sin(a) * r * 380); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      this.stars = new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
      this.stars.renderOrder = -1; this.stars.frustumCulled = false; this.scene.add(this.stars);

      this.scene.fog = new T.Fog('#ffffff', 45, 135); this.scene.fog.color = this.mix.skyLow;
      this.hemi = new T.HemisphereLight('#fff', '#fff', 1); this.scene.add(this.hemi);
      this.sun = new T.DirectionalLight('#fff', 1); this.sun.position.set(-3, 24, 13); this.sun.target.position.set(8, 3, 0);
      this.sun.castShadow = true;
      Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -18, near: 1, far: 70 });
      this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
      this.scene.add(this.sun, this.sun.target);
    }

    buildGround() {
      const flat = (w, h, y, map) => {
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map }));
        m.rotation.x = -Math.PI / 2; m.position.set(40, y, 0); m.receiveShadow = true; this.scene.add(m); return m;
      };
      const grass = canvasTexture(256, 256, (c, w) => {
        c.fillStyle = '#fff'; c.fillRect(0, 0, w, w); c.fillStyle = '#ececec'; c.fillRect(0, 0, w / 2, w);
        for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? '#e2e2e2' : '#ffffff'; c.fillRect(Math.random() * w, Math.random() * w, 3, 5); }
      });
      const stripe = canvasTexture(64, 64, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#c4c4c4'; c.beginPath(); c.moveTo(0, 64); c.lineTo(32, 64); c.lineTo(64, 0); c.lineTo(32, 0); c.fill(); });
      const dirt = canvasTexture(256, 256, (c, w) => {
        c.fillStyle = '#fff'; c.fillRect(0, 0, w, w);
        for (let i = 0; i < 70; i++) { c.fillStyle = i % 2 ? '#e9e9e9' : '#dcdcdc'; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * w, 3 + Math.random() * 7, 2 + Math.random() * 4, 0, 0, 7); c.fill(); }
      });
      grass.repeat.set(340 / 14, 260 / 14); dirt.repeat.set(340 / 9, 0.6); stripe.repeat.set(340 / 1.2, 1);
      this.grass = flat(340, 260, 0, grass); this.path = flat(340, 5.4, 0.02, dirt);
      this.edges = [2.7, -2.7].map(z => { const m = flat(340, 0.7, 0.04, stripe); m.position.z = z; return m; });
      this.edges[1].material.dispose(); this.edges[1].material = this.edges[0].material;
      this.tiles = [[grass, 14], [dirt, 9], [stripe, 1.2]];
      const spot = canvasTexture(64, 64, c => { const g = c.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
      this.blob = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), new T.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false }));
      this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.07; this.scene.add(this.blob);
    }

    buildScenery() {
      this.propMat = new T.MeshLambertMaterial({ vertexColors: true });
      this.slots = [];
      const put = (kind, n, near, z0, z1) => {
        for (let i = 0; i < n; i++) {
          const m = new T.Mesh(F3.PROPS.meadow[kind][0], this.propMat);
          m.castShadow = kind === 'tuft' || kind === 'small' || (kind === 'mid' && !near); m.receiveShadow = false;
          const s = { mesh: m, kind, near, z0, z1, x: (i + rand(0.15, 0.85)) * SPAN / n - BACK + 5, base: 1, wait: 0, phase: 1 };
          this.dress(s); this.scene.add(m); this.slots.push(s);
        }
      };
      put('tuft', 26, false, -4, -8); put('tuft', 22, false, 4, 8);
      put('small', 16, false, -6, -12); put('mid', 20, false, -12, -24); put('mid', 16, false, -26, -40); put('far', 9, false, -58, -78);
      put('small', 12, true, 7, 12); put('mid', 16, true, 12, 26); put('far', 8, true, 55, 75);
      this.cloudMat = new T.MeshLambertMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.32, fog: false });
      this.clouds = Array.from({ length: 16 }, (_, i) => {
        const m = new T.Mesh(F3.CLOUD, this.cloudMat), far = i % 4 !== 3;
        m.position.set(0, rand(15, 34), far ? -rand(46, 88) : rand(46, 80)); m.scale.setScalar(rand(1.6, 3.4)); m.rotation.y = rand(-0.4, 0.4);
        m.userData.x = i * SPAN / 16 + rand(0, 6) - BACK; m.userData.v = rand(0.3, 0.9); this.scene.add(m); return m;
      });
    }

    dress(s) {
      const list = F3.PROPS[this.theme][s.kind], m = s.mesh;
      m.geometry = list[Math.floor(Math.random() * list.length)];
      s.base = s.kind === 'far' ? rand(0.8, 1.2) : s.kind === 'mid' ? rand(0.85, 1.3) : rand(0.8, 1.25);
      m.position.z = rand(s.z0, s.z1);
      m.rotation.y = this.theme === 'city' && (s.kind === 'mid' || s.kind === 'far') ? (s.z0 > 0 ? Math.PI / 2 * (s.kind === 'mid') + Math.PI * (s.kind === 'far') : 0)
        : s.kind === 'far' ? (s.z0 > 0 ? Math.PI : 0) : m.geometry.boundingSphere.radius > 3 ? rand(-0.5, 0.5) : rand(-0.9, 0.9);
    }

    buildPipes() {
      const P = F3.PHYS;
      this.pipeMat = new T.MeshStandardMaterial({ roughness: 0.45 });
      this.lipMat = new T.MeshStandardMaterial({ roughness: 0.4 });
      this.holeMat = new T.MeshLambertMaterial({ color: '#243018' });
      this.tube = new T.CylinderGeometry(P.pipeR, P.pipeR, 34, 32, 1, true);
      this.lip = new T.CylinderGeometry(P.lipR, P.lipR, P.lipH, 32);
      this.ring = new T.CylinderGeometry(P.pipeR * 1.03, P.pipeR * 1.03, 0.16, 32, 1, true);
      this.hole = new T.CircleGeometry(P.pipeR * 0.88, 28);
    }

    newPipe() {
      const P = F3.PHYS, g = new T.Group(), half = dir => {
        const h = new T.Group(), add = (geo, mat, y) => { const m = new T.Mesh(geo, mat); m.position.y = y * dir; m.castShadow = m.receiveShadow = true; h.add(m); return m; };
        add(this.tube, this.pipeMat, 17 + P.lipH / 2); add(this.lip, this.lipMat, P.lipH / 2); add(this.ring, this.lipMat, P.lipH + 0.4);
        const o = add(this.hole, this.holeMat, -0.012); o.rotation.x = dir * Math.PI / 2; o.castShadow = false;
        g.add(h); return h;
      };
      const v = { group: g, top: half(1), bottom: half(-1), grow: 0, id: -1 };
      this.scene.add(g); return v;
    }

    buildFx() {
      const N = 320;
      this.bits = Array.from({ length: N }, () => ({ life: 0 }));
      this.bitMesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.12 }), N);
      this.bitMesh.instanceMatrix.setUsage(T.DynamicDrawUsage); this.bitMesh.frustumCulled = false;
      const c = new T.Color('#fff'); for (let i = 0; i < N; i++) this.bitMesh.setColorAt(i, c);
      this.scene.add(this.bitMesh); this.bitNext = 0; this.dummy = new T.Object3D();

      this.moteN = 240; const p = new Float32Array(this.moteN * 3);
      for (let i = 0; i < this.moteN; i++) { p[i * 3] = rand(-22, 38); p[i * 3 + 1] = rand(0, 20); p[i * 3 + 2] = rand(-22, 9); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3).setUsage(T.DynamicDrawUsage));
      const dot = canvasTexture(32, 32, x => { x.fillStyle = '#fff'; x.beginPath(); x.arc(16, 16, 13, 0, 7); x.fill(); });
      this.moteMat = new T.PointsMaterial({ map: dot, size: 0.15, transparent: true, opacity: 0.85, depthWrite: false });
      this.motes = new T.Points(g, this.moteMat); this.motes.frustumCulled = false; this.scene.add(this.motes);

      this.bubble = new T.Mesh(new T.SphereGeometry(0.95, 28, 20), new T.MeshStandardMaterial({ color: '#4cc3ff', emissive: '#4cc3ff', emissiveIntensity: 0.5, transparent: true, opacity: 0.3, roughness: 0, depthWrite: false }));
      this.bubble.visible = false; this.scene.add(this.bubble);
      this.halo = new T.Mesh(new T.TorusGeometry(1.15, 0.035, 8, 48), new T.MeshBasicMaterial({ color: '#ff5a4d', transparent: true, opacity: 0.8 }));
      this.halo.visible = false; this.scene.add(this.halo);
    }

    /* ---- Settings ---- */
    setBird(id) {
      if (this.bird?.userData.def.id === id) return;
      if (this.bird) { this.scene.remove(this.bird); this.bird.userData.dispose(); }
      this.bird = F3.makeBird(F3.BIRDS.find(b => b.id === id)); this.scene.add(this.bird);
    }

    setTheme(id, instant) {
      if (id === this.theme && !instant) return;
      this.theme = id;
      for (const s of this.slots) { if (instant) { this.dress(s); s.phase = 1; s.wait = 0; } else { s.wait = rand(0.05, 1.1); s.phase = -1; } }
      if (instant) { for (const k of COLOURS) this.mix[k].set(F3.THEMES[id][k]); for (const k of NUMBERS) this.mix[k] = F3.THEMES[id][k]; this.applyColours(); }
    }

    setQuality(level) {
      this.quality = level;
      const high = level === 'high';
      this.maxRatio = high ? 2 : 1;
      this.sun.castShadow = high;
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      this.sun.shadow.mapSize.set(2048, 2048);
      this.motes.geometry.setDrawRange(0, high ? this.moteN : 90);
      this.resize(true);
    }

    setView(view, snap) { this.view = view; if (snap) this.snap = true; }

    resize(force) {
      const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, r = Math.min(devicePixelRatio || 1, this.maxRatio);
      if (!force && w === this.w && h === this.h && r === this.r) return;
      Object.assign(this, { w, h, r });
      this.gl.setPixelRatio(r); this.gl.setSize(w, h, false);
      this.cam.aspect = w / h;
    }

    applyColours() {
      const m = this.mix;
      this.grass.material.color.copy(m.ground); this.path.material.color.copy(m.path); this.edges[0].material.color.copy(m.edge);
      this.pipeMat.color.copy(m.pipe); this.lipMat.color.copy(m.lip);
      this.pipeMat.emissive.copy(m.pipe); this.pipeMat.emissiveIntensity = m.glow * 0.45 + 0.04;
      this.lipMat.emissive.copy(m.lip); this.lipMat.emissiveIntensity = m.glow + 0.04;
      this.cloudMat.color.copy(m.cloud); this.cloudMat.emissive.copy(m.cloud);
      this.hemi.color.copy(m.hemi); this.hemi.groundColor.copy(m.hemiLow); this.hemi.intensity = m.hemiPower;
      this.sun.color.copy(m.light); this.sun.intensity = m.lightPower;
      this.stars.material.opacity = m.stars * 0.9; this.stars.visible = m.stars > 0.02; this.sky.haze.value = 0.24 - m.stars * 0.18;
      this.moteMat.color.copy(m.mote); this.moteMat.size = m.moteSize;
    }

    /* ---- Effects ---- */
    burst(x, y, n, colours, o = {}) {
      const { speed = 5, size = 0.14, life = 0.7, gravity = 9, z = 0, spread = 0.3, up = 0 } = o, c = this.tmpColour ??= new T.Color();
      for (let i = 0; i < n; i++) {
        const k = this.bitNext = (this.bitNext + 1) % this.bits.length, a = rand(0, 6.283), v = rand(0.3, 1) * speed, t = rand(-1, 1), q = Math.sqrt(1 - t * t);
        Object.assign(this.bits[k], { x: x + rand(-spread, spread), y: y + rand(-spread, spread), z: z + rand(-spread, spread), vx: Math.cos(a) * q * v, vy: t * v + up, vz: Math.sin(a) * q * v, g: gravity, size: size * rand(0.6, 1.3), life: life * rand(0.6, 1), full: life, spin: rand(-8, 8) });
        this.bitMesh.setColorAt(k, c.set(colours[i % colours.length]));
      }
      this.bitMesh.instanceColor.needsUpdate = true;
    }
    shake(a) { if (this.shakeOn) this.shakeAmp = Math.max(this.shakeAmp, a); }
    flapped() {
      this.power = 1;
      this.burst(-0.4, this.birdY - 0.35, 5, ['#ffffff', this.bird.userData.def.wing], { speed: 2, size: 0.09, life: 0.45, gravity: 3, up: -1.5 });
    }
    crashPipe(x) {
      const m = this.mix, a = '#' + m.pipe.getHexString(), b = '#' + m.lip.getHexString();
      const near = this.view === 'chase'; // keep the view clear when debris flies past the camera
      for (let y = 0.5; y < 14; y += 1.2) this.burst(x, y, near ? 4 : 7, [a, b, a], { speed: 7, size: near ? 0.13 : 0.32, life: 1.1, gravity: 14, spread: 0.7, up: 2 });
    }
    resetFlight() {
      for (const v of this.pipes.values()) { v.group.visible = false; this.freePipes.push(v); }
      this.pipes.clear();
      for (const v of this.items.values()) this.freeItem(v);
      this.items.clear();
      this.death = 0; this.tilt = 0; this.lastDist = null; this.birdSize = 1;
    }
    freeItem(v) { v.mesh.visible = false; (this.freeItems[v.type] ??= []).push(v); }

    /* ---- Frame ---- */
    update(dt, sim, alpha, moving) {
      this.time += dt;
      const d = lerp(sim.prevDist, sim.dist, alpha), y = lerp(sim.prevY, sim.y, alpha);
      const dx = this.lastDist == null ? 0 : d - this.lastDist; this.lastDist = d; this.scroll += dx;
      this.fadeTheme(dt); this.moveWorld(dt, dx);
      this.syncPipes(dt, sim, d); this.syncItems(sim, d);
      this.poseBird(dt, sim, y, moving); this.moveBits(dt, dx); this.poseCamera(dt);
    }

    fadeTheme(dt) {
      const k = ease(1.8, dt), t = F3.THEMES[this.theme], c = this.tmp2 ??= new T.Color();
      for (const n of COLOURS) this.mix[n].lerp(c.set(t[n]), k);
      for (const n of NUMBERS) this.mix[n] = lerp(this.mix[n], t[n], k);
      this.applyColours();
    }

    moveWorld(dt, dx) {
      for (const [tex, size] of this.tiles) tex.offset.x = (this.scroll / size) % 1;
      const chase = this.view === 'chase';
      for (const s of this.slots) {
        s.x -= dx;
        if (s.x < -BACK + 5) { s.x += SPAN; if (s.phase >= 1) this.dress(s); }
        if (s.phase < 1) { // shrink, change costume, spring back up
          if ((s.wait -= dt) < 0) { const was = s.phase; s.phase = Math.min(1, s.phase + dt * 3.2); if (was < 0 && s.phase >= 0) this.dress(s); }
        }
        const p = Math.abs(s.phase), k = s.phase >= 1 ? 1 : s.phase < 0 ? p : 1 + Math.sin(p * Math.PI) * 0.18 - (1 - p) ** 2;
        s.mesh.position.x = s.x; s.mesh.scale.setScalar(Math.max(0.001, s.base * k));
        s.mesh.visible = !s.near || chase;
      }
      for (const c of this.clouds) { let x = c.userData.x -= dx * 0.6 + c.userData.v * dt; if (x < -BACK) c.userData.x = x += SPAN; c.position.x = x; }
      const a = this.motes.geometry.attributes.position, p = a.array, f = this.mix.moteFall;
      for (let i = 0; i < p.length; i += 3) {
        p[i] -= dx + dt * 0.5; p[i + 1] -= f * dt; p[i + 2] += Math.sin(this.time + i) * 0.35 * dt;
        if (p[i] < -22) p[i] += 60; if (p[i + 1] < 0) p[i + 1] += 20; else if (p[i + 1] > 20) p[i + 1] -= 20;
      }
      a.needsUpdate = true;
    }

    syncPipes(dt, sim, d) {
      const live = this.livePipes ??= new Set(); live.clear();
      for (const p of sim.pipes) {
        live.add(p.id);
        let v = this.pipes.get(p.id);
        if (!v) { v = this.freePipes.pop() || this.newPipe(); v.grow = 0; v.group.visible = true; this.pipes.set(p.id, v); }
        v.grow = Math.min(1, v.grow + dt * 1.7);
        const off = (1 - v.grow) ** 3 * 14;
        v.group.visible = !p.broken && (this.view !== 'chase' || p.x - d > -3.2); // the chase camera flies inside older pipes
        v.group.position.x = p.x - d;
        v.top.position.y = p.c + p.gap / 2 + off; v.bottom.position.y = p.c - p.gap / 2 - off;
      }
      for (const [id, v] of this.pipes) if (!live.has(id)) { v.group.visible = false; this.pipes.delete(id); this.freePipes.push(v); }
    }

    syncItems(sim, d) {
      const live = this.liveItems ??= new Set(); live.clear();
      for (const it of sim.items) {
        if (it.gone) continue;
        live.add(it);
        let v = this.items.get(it);
        if (!v) {
          v = this.freeItems[it.type]?.pop();
          if (!v) { const mesh = it.type === 'coin' ? F3.makeCoin() : F3.makePower(it.type); this.scene.add(mesh); v = { mesh, type: it.type }; }
          v.mesh.visible = true; this.items.set(it, v);
        }
        const spin = this.time * 3 + it.x * 0.25;
        v.mesh.position.set(it.x - d, it.y + Math.sin(this.time * 3 + it.x) * 0.08, 0);
        if (it.type === 'coin') v.mesh.rotation.y = spin; else v.mesh.userData.inner.rotation.y = Math.sin(spin * 0.6) * 0.7 - 0.2;
      }
      for (const [it, v] of this.items) if (!live.has(it)) { this.freeItem(v); this.items.delete(it); }
    }

    poseBird(dt, sim, y, moving) {
      const b = this.bird, u = b.userData;
      this.power = Math.max(0, this.power - dt * 3.4);
      this.birdY = y;
      b.position.set(0, y, 0);
      if (sim.alive) {
        this.death = 0;
        const goal = !sim.started ? 0 : sim.vy > 0 ? 0.42 : Math.max(-1.25, (sim.vy + 1.5) * 0.115);
        this.tilt = lerp(this.tilt, goal, ease(sim.vy > 0 ? 18 : 9, dt));
        u.body.rotation.set(0, 0, this.tilt);
        u.animate(dt, this.power, sim.started ? sim.vy : 0);
        if (u.def.trail && moving && Math.random() < dt * 34) this.burst(-0.5, y, 1, [u.def.trail[Math.floor(Math.random() * 3)]], { speed: 0.6, size: 0.11, life: 0.7, gravity: -0.6, spread: 0.18 });
      } else { // tumble towards the camera so the fall is never hidden inside a pipe
        const was = this.death; this.death += dt;
        u.animate(dt, 0, sim.vy, true);
        const k = Math.min(1, this.death * 2.2), out = 1 - (1 - k) ** 2;
        if (sim.cause === 'pipe') b.position.set(-1 * out, y, 1.9 * out);
        if (!sim.landed || was === 0) { u.body.rotation.z = sim.cause === 'pipe' ? lerp(this.tilt, -2.4, k) : -1.2; u.body.rotation.x = 0.4 * k; }
        else u.body.rotation.z = lerp(u.body.rotation.z, -2.9, ease(12, dt));
      }
      this.birdSize = lerp(this.birdSize, sim.fx.tiny > 0 ? 0.62 : 1, ease(10, dt));
      b.scale.setScalar(this.birdSize * 1.15); // drawn larger than its hit circle, so grazes forgive
      b.visible = !(sim.safe > 0 && sim.alive && Math.floor(this.time * 14) % 2);
      this.blob.position.x = b.position.x; this.blob.position.z = b.position.z;
      this.blob.scale.setScalar(this.birdSize * (1.25 - Math.min(0.75, y * 0.055))); this.blob.material.opacity = 0.85 - Math.min(0.55, y * 0.045);
      this.bubble.visible = sim.alive && !!sim.fx.shield; this.bubble.position.copy(b.position); this.bubble.scale.setScalar(this.birdSize * (1 + Math.sin(this.time * 5) * 0.04));
      this.halo.visible = sim.alive && sim.fx.magnet > 0; this.halo.position.copy(b.position); this.halo.scale.setScalar(1.5 - (this.time * 1.4 % 1) * 0.9); this.halo.quaternion.copy(this.cam.quaternion);
    }

    moveBits(dt, dx) {
      const o = this.dummy; let any = false;
      this.bits.forEach((b, i) => {
        if (b.life <= 0) { if (b.shown) { o.scale.setScalar(0); o.updateMatrix(); this.bitMesh.setMatrixAt(i, o.matrix); b.shown = false; any = true; } else if (b.shown === undefined) { o.scale.setScalar(0); o.updateMatrix(); this.bitMesh.setMatrixAt(i, o.matrix); b.shown = false; any = true; } return; }
        b.life -= dt; b.vy -= b.g * dt; b.x += b.vx * dt - dx; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.y < 0.08 && b.vy < 0) { b.y = 0.08; b.vy *= -0.4; b.vx *= 0.6; b.vz *= 0.6; }
        o.position.set(b.x, b.y, b.z); o.rotation.set(b.life * b.spin, b.life * b.spin * 0.7, 0); o.scale.setScalar(b.size * Math.min(1, Math.max(0, b.life / b.full * 2.5))); o.updateMatrix();
        this.bitMesh.setMatrixAt(i, o.matrix); b.shown = true; any = true;
      });
      if (any) this.bitMesh.instanceMatrix.needsUpdate = true;
    }

    /* Where the camera wants to be. shift moves the picture so menus never cover the bird. */
    pose() {
      const a = this.w / this.h, tall = a < 0.9, y = this.birdY, p = this.goal ??= new T.Vector3(), l = this.goalLook ??= new T.Vector3();
      let fov = 38, sx = 0, sy = 0;
      if (this.view === 'menu') {
        const t = Math.sin(this.time * 0.25) * 0.5, k = tall ? 1.55 : 1;
        p.set((3.1 + t) * k, y + 0.35, 5.2 * k); l.set(0, y + 0.1, 0); fov = 36; tall ? sy = 0.03 : sx = -0.2;
      } else if (this.view === 'shop') {
        const t = this.time * 0.35, k = tall ? 1.9 : 1.15;
        p.set((1.9 + Math.sin(t) * 1.3) * k, y + 0.6, 3.6 * k); l.set(0, y + 0.05, 0); fov = 36; tall ? sy = 0.3 : sx = -0.25;
      } else if (this.view === 'chase') {
        p.set(-7.4, lerp(6.6, y, 0.72) + 2, tall ? 0.9 : 1.7); l.set(9, lerp(6.6, y, 0.6) - 0.1, 0); fov = tall ? 74 : 58;
      } else {
        const tan = Math.tan(fov * Math.PI / 360), H = Math.max(15.6, 10.4 / a), D = H / (2 * tan), W = H * a, cine = this.view === 'cine';
        l.set(Math.min(W * 0.22, 8), Math.max(5.9, 6.5 - (H - 15.6) * 0.08), 0);
        p.set(cine ? -0.42 : 0, cine ? -0.1 : -0.06, 1).normalize().multiplyScalar(D).add(l); p.y = Math.max(1.4, p.y);
      }
      return { p, l, fov, sx, sy };
    }

    poseCamera(dt) {
      const g = this.pose(), c = this.cam, slow = this.snap ? 1 : ease(this.view === 'chase' ? 7 : 3.6, dt);
      this.pos.lerp(g.p, slow); this.look.lerp(g.l, slow);
      c.fov = this.snap ? g.fov : lerp(c.fov, g.fov, slow);
      this.shift.x = lerp(this.shift.x, g.sx, slow); this.shift.y = lerp(this.shift.y, g.sy, slow); this.snap = false;
      this.shakeAmp *= Math.exp(-7 * dt);
      const s = this.shakeAmp, t = this.time * 45;
      c.position.set(this.pos.x + Math.sin(t) * s, this.pos.y + Math.sin(t * 1.3 + 1) * s, this.pos.z);
      c.up.copy(UP); c.lookAt(this.look);
      c.setViewOffset(this.w, this.h, this.shift.x * this.w, this.shift.y * this.h, this.w, this.h);
      this.dome.position.copy(c.position); this.stars.position.copy(c.position);
    }

    render() { this.gl.render(this.scene, this.cam); }

    /* Small portraits for the bird menu, drawn once with the real models. */
    portraits(size = 176) {
      const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 0.1, 30), out = {};
      scene.add(new T.HemisphereLight('#ffffff', '#c9b98a', 2)); const l = new T.DirectionalLight('#fff', 2.2); l.position.set(3, 5, 5); scene.add(l);
      cam.position.set(2.3, 0.6, 3.7); cam.lookAt(0, 0.1, 0);
      const a = this.gl.getClearAlpha(); this.gl.setPixelRatio(1); this.gl.setSize(size, size, false); this.gl.setClearColor('#ffffff', 1);
      for (const def of F3.BIRDS) {
        this.gl.setClearColor('#bfe9ee', 1);
        const b = F3.makeBird(def); b.userData.body.rotation.z = 0.12; b.userData.pose(0.5); scene.add(b); this.gl.render(scene, cam); scene.remove(b); b.userData.dispose();
        const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(this.canvas, 0, 0); out[def.id] = c.toDataURL('image/png');
      }
      this.gl.setClearColor('#000000', a); this.resize(true); return out;
    }
  };
}
