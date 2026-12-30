/* Draws the world. Reads the simulation, never changes it. */
{
  const T = THREE;
  const lerp = (a, b, k) => a + (b - a) * k, ease = (rate, dt) => 1 - Math.exp(-rate * dt), rand = (a, b) => a + Math.random() * (b - a);
  /* Pipe paint, frost on ledges, and what drifts through the air: [colour, fall speed, size, how many, opacity]. */
  const DRESS = {
    meadow: { paint: '#c4521a', frost: 0, air: ['#fff6d8', 0.12, 0.05, 150, 0.55] },
    canyon: { paint: '#246b67', frost: 0, air: ['#ffd9ae', 0.2, 0.05, 170, 0.5] },
    snow: { paint: '#98221a', frost: 1, air: ['#ffffff', 1.5, 0.1, 620, 0.95] },
    city: { paint: '#34709f', frost: 0, air: ['#ffc98a', -0.12, 0.04, 90, 0.4] },
  };
  /* pixels: most to draw per frame. screen: most to sharpen them up to. taps: smoothness of the lens blur. fine: full lens effects. detail: share of the grass. */
  const LEVELS = {
    high: { ratio: 2, pixels: 3.7e6, screen: 4.6e6, samples: 4, taps: 30, fine: true, shadow: 2048, detail: 1 },
    mid: { ratio: 2, pixels: 2.0e6, screen: 3.6e6, samples: 4, taps: 16, fine: true, shadow: 1024, detail: 0.55 },
    low: { ratio: 1.5, pixels: 1.0e6, screen: 1.7e6, samples: 4, taps: 0, fine: false, shadow: 1024, detail: 0.45 },
    bare: { ratio: 1, pixels: 0.8e6, screen: 1.1e6, samples: 0, taps: 0, fine: false, shadow: 0, detail: 0.35 }, // only Auto goes here, on phones that cannot keep up
  };
  F3.QUALITY = Object.keys(LEVELS);

  F3.Stage = class {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      this.gl.toneMapping = T.CustomToneMapping;
      this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFSoftShadowMap;
      this.scene = new T.Scene();
      this.cam = new T.PerspectiveCamera(38, 1, 0.1, 700);
      this.lens = new F3.Lens(this.gl);
      this.time = 0; this.view = 'menu'; this.shakeAmp = 0; this.shakeOn = true;
      this.pos = new T.Vector3(); this.look = new T.Vector3(); this.shift = { x: 0, y: 0 }; this.snap = true;
      this.pipes = new Map(); this.items = new Map(); this.freePipes = []; this.freeItems = {};
      this.power = 0; this.tilt = 0; this.death = 0; this.birdSize = 1; this.birdY = 7;
      this.theme = null; this.wanted = null; this.fog = 0;
      this.world = new F3.World(this.scene, this.gl);
    }

    /* The rest needs the shared textures and one landscape in memory. */
    build(theme, bird) {
      this.buildPipes(); this.buildFx(); this.setBird(bird); this.wear(theme);
    }

    buildPipes() {
      this.paint = { uPaint: { value: new T.Color() }, uLip: { value: new T.Color() }, uFrost: { value: 0 }, uScroll: this.world.u.uScroll, uTime: this.world.u.uTime, uCloud: this.world.u.uCloud };
      this.pipeMat = F3.pipeMaterial(this.paint); this.pipeGeo = { 1: F3.pipeGeometry(1), '-1': F3.pipeGeometry(-1), foot: F3.footGeometry() };
    }
    newPipe() {
      const g = new T.Group(), part = k => { const m = new T.Mesh(this.pipeGeo[k], this.pipeMat); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
      const v = { group: g, top: part(1), bottom: part(-1), foot: part('foot'), grow: 0 }; this.scene.add(g); return v;
    }

    buildFx() {
      const N = this.bitMax = 420, soft = `float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;`;
      this.bits = Array.from({ length: N }, () => ({ life: 0 })); this.bitNext = 0; this.dummy = new T.Object3D();
      /* Loose feathers, flakes of paint, and soft points for dust and sparks. */
      const card = new T.PlaneGeometry(1, 1, 2, 4), p = card.attributes.position, uv = card.attributes.uv;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * 0.42, y, -0.35 * y * y - 0.35 * x * x); uv.setXY(i, 0.225 + x * 0.4, 0.03 + (y + 0.5) * 0.96); } card.computeVertexNormals();
      const fm = new T.MeshStandardMaterial({ roughness: 0.8, side: T.DoubleSide, alphaTest: 0.4, ...F3.CUT }); fm.defines = { USE_UV: '' };
      fm.onBeforeCompile = s => { s.uniforms.uF = { value: F3.maps.feather }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uF;').replace('#include <map_fragment>', 'vec3 b = texture2D(uF, vUv).rgb; diffuseColor.rgb *= b.r * 1.2; diffuseColor.a = b.g;'); };
      const pool = (geo, mat, n) => { const m = new T.InstancedMesh(geo, mat, n), c = new T.Color('#fff'); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, c); m.count = 0; this.scene.add(m); return m; };
      this.fluff = pool(card, fm, N); this.chips = pool(new T.IcosahedronGeometry(1, 0).scale(1, 0.35, 0.8), new T.MeshStandardMaterial({ roughness: 0.6 }), N);
      const points = (n, attrs, vert, frag, uniforms) => {
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); for (const k in attrs) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * attrs[k]), attrs[k]).setUsage(T.DynamicDrawUsage));
        const m = new T.Points(g, new T.ShaderMaterial({ uniforms: { uTall: { value: 800 }, ...uniforms }, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, premultipliedAlpha: true })); m.frustumCulled = false; m.renderOrder = 4; this.scene.add(m); return m;
      };
      this.puffs = points(N, { aC: 4, aS: 2 }, 'attribute vec4 aC; attribute vec2 aS; uniform float uTall; varying vec4 vC; varying float vK; void main(){ vC = aC; vK = aS.y; vec4 q = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = min(400.0, aS.x * uTall / -q.z); }',
        `varying vec4 vC; varying float vK; void main(){ ${soft} float a = vC.a * (vK > 0.5 ? exp(-r * r * 5.0) * (1.0 - r) : pow(1.0 - r, 1.5)); gl_FragColor = vec4(vC.rgb * a, vK > 0.5 ? 0.0 : a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`);
      const M = 620, m = this.motes = points(M, { aR: 1 }, `attribute float aR; uniform float uTall, uScroll, uTime, uFall, uSize; varying float vF; void main(){
          vec3 p = position; p.x = mod(p.x - uScroll - uTime * (0.6 + aR), 74.0) - 26.0; p.y = mod(p.y - uFall * uTime * (0.7 + 0.6 * aR), 22.0); p.x += sin(uTime * 0.9 + aR * 40.0) * 0.4; p.z += cos(uTime * 0.7 + aR * 70.0) * 0.5;
          vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; vF = smoothstep(0.6, 3.0, -q.z); gl_PointSize = clamp(uSize * (0.6 + 0.9 * aR) * uTall / -q.z, 1.2, 46.0); }`,
        `uniform vec3 uColour; uniform float uDim; varying float vF; void main(){ ${soft} float a = uDim * vF * smoothstep(1.0, 0.25, r); gl_FragColor = vec4(uColour * a, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`, { uScroll: this.world.u.uScroll, uTime: this.world.u.uTime, uFall: { value: 0 }, uSize: { value: 0.1 }, uDim: { value: 1 }, uColour: { value: new T.Color() } });
      for (let i = 0; i < M; i++) { m.geometry.attributes.position.setXYZ(i, rand(0, 74), rand(0, 22), rand(-26, 14)); m.geometry.attributes.aR.setX(i, Math.random()); }

      const spot = document.createElement('canvas'); spot.width = spot.height = 64; const c = spot.getContext('2d'), g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      this.blob = new T.Mesh(new T.PlaneGeometry(1.7, 1.7), new T.MeshBasicMaterial({ map: new T.CanvasTexture(spot), transparent: true, depthWrite: false }));
      this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.05; this.scene.add(this.blob);
      this.bubble = new T.Mesh(new T.SphereGeometry(1.12, 56, 36), F3.glass('#58b4e8', 0.9)); this.bubble.visible = false; this.scene.add(this.bubble);
      this.halo = new T.Mesh(new T.TorusGeometry(1.25, 0.012, 8, 72), new T.MeshBasicMaterial({ color: new T.Color(6, 1.1, 0.7), transparent: true, opacity: 0.75 })); this.halo.visible = false; this.scene.add(this.halo);
    }

    /* ---- Settings ---- */
    setBird(id) {
      if (this.bird?.userData.def.id === id) return;
      if (this.bird) this.scene.remove(this.bird);
      const kept = this.flock ??= new Map(); // the last few birds stay built, so going back to one costs nothing
      this.bird = kept.get(id) || F3.makeBird(F3.BIRDS.find(b => b.id === id)); kept.delete(id); kept.set(id, this.bird); this.scene.add(this.bird);
      if (kept.size > 3) { const [old, b] = kept.entries().next().value; kept.delete(old); b.userData.dispose(); }
    }

    /* Asks for a world. It is swapped behind a bank of mist as soon as it has been downloaded. */
    setTheme(id) {
      this.wanted = id; if (this.world.ready(id)) return;
      this.world.load(id).catch(e => { console.warn(e.message); if (this.wanted === id) this.wanted = this.theme; });
    }
    preload(id) { this.world.load(id).catch(() => {}); } // a failure here is retried when the world is really needed
    wear(id) {
      const d = DRESS[id]; this.theme = id; this.wanted ??= id; this.world.use(id);
      this.paint.uPaint.value.set(d.paint); this.paint.uFrost.value = d.frost;
      const u = this.motes.material.uniforms, [c, fall, size, n, dim] = d.air, L = F3.LIGHT[id].white, k = (L[0] + L[1] + L[2]) / 3 * 0.62; u.uColour.value.set(c).multiplyScalar(k); u.uFall.value = fall; u.uSize.value = size; u.uDim.value = dim; this.motes.geometry.setDrawRange(0, this.level?.fine ? n : n >> 1);
      this.dustLight = k; this.lens.grade(id, F3.LIGHT[id]);
    }

    /* share: how much of the level's picture to draw, by area. The lens scales it up and sharpens it. */
    setQuality(level, share = 1) {
      this.share = share; if (level === this.quality) { this.resize(true); return; }
      const q = LEVELS[level]; this.quality = level; this.level = q;
      this.world.setDetail(q.detail, q.shadow, q.fine); if (this.theme) this.wear(this.theme);
      this.resize(true);
      if (this.theme) { this.gl.setRenderTarget(this.lens.main); this.gl.compile(this.scene, this.cam); this.gl.setRenderTarget(null); } // no hitch later, when the city or a power-up first appears
    }
    setView(view, snap) { this.view = view; if (snap) this.snap = true; }
    restore() { this.lens.free(); this.world.pmrem = new T.PMREMGenerator(this.gl); this.world.restore(); const q = this.quality; this.quality = null; this.setQuality(q, this.share); }

    resize(force) {
      const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, q = this.level, own = devicePixelRatio || 1, full = Math.min(own, 3, Math.sqrt(q.screen / (w * h))), r = Math.min(full, q.ratio, Math.sqrt(q.pixels / (w * h))) * Math.sqrt(this.share);
      if (!force && w === this.w && h === this.h && r === this.r && full === this.full) return false;
      Object.assign(this, { w, h, r, full });
      this.gl.setPixelRatio(full); this.gl.setSize(w, h, false); this.cam.aspect = w / h;
      this.lens.size(Math.round(w * r), Math.round(h * r), q);
      return true;
    }

    /* ---- Effects ---- */
    /* kind: 'spark' glows, 'dust' hangs in the air, 'chip' is a solid flake, 'feather' tumbles down slowly. */
    burst(x, y, n, colours, o = {}) {
      const { kind = 'spark', speed = 5, size = 0.14, life = 0.7, gravity = 9, z = 0, spread = 0.3, up = 0 } = o;
      for (let i = 0; i < n; i++) {
        const k = this.bitNext = (this.bitNext + 1) % this.bits.length, a = rand(0, 6.283), v = rand(0.3, 1) * speed, t = rand(-1, 1), q = Math.sqrt(1 - t * t), b = this.bits[k];
        Object.assign(b, { kind, x: x + rand(-spread, spread), y: y + rand(-spread, spread), z: z + rand(-spread, spread), vx: Math.cos(a) * q * v, vy: t * v + up, vz: Math.sin(a) * q * v, g: gravity, size: size * rand(0.6, 1.35), life: life * rand(0.6, 1), full: life, spin: rand(-8, 8), turn: rand(0, 6) });
        (b.c ??= new T.Color()).set(colours[i % colours.length]);
      }
    }
    shake(a) { if (this.shakeOn) this.shakeAmp = Math.max(this.shakeAmp, a); }
    flapped() {
      this.power = 1;
      if (Math.random() < 0.3) this.burst(-0.4, this.birdY - 0.3, 1, [this.bird.userData.def.body], { kind: 'feather', speed: 0.8, size: 0.13, life: 1.8, gravity: 1.2 });
    }
    crashPipe(x) {
      const p = '#' + this.paint.uPaint.value.getHexString(), near = this.view === 'chase'; // keep the view clear when debris flies past the camera
      for (let y = 0.5; y < 14; y += 1.2) {
        this.burst(x, y, near ? 3 : 6, [p, '#5a2a14', p, '#4b4b4d'], { kind: 'chip', speed: 7, size: near ? 0.07 : 0.15, life: 1.3, gravity: 16, spread: 0.7, up: 2 });
        this.burst(x, y, near ? 1 : 3, ['#8d7a68', '#6d5c4e'], { kind: 'dust', speed: 1.6, size: 1.6, life: 1.3, gravity: -0.3, spread: 0.8 });
      }
    }
    puff(x, z) { this.burst(x, 0.15, 9, this.theme === 'snow' ? ['#ffffff'] : this.theme === 'city' ? ['#77787c'] : ['#a58a68', '#8a7355'], { kind: 'dust', speed: 2.2, size: 0.8, life: 0.9, gravity: -0.4, z, up: 0.8 }); }
    resetFlight() {
      for (const v of this.pipes.values()) { v.group.visible = false; this.freePipes.push(v); }
      this.pipes.clear();
      for (const v of this.items.values()) this.freeItem(v);
      this.items.clear();
      this.death = 0; this.tilt = 0; this.lastDist = null; this.birdSize = 1;
    }
    freeItem(v) { v.mesh.visible = false; (this.freeItems[v.type] ??= []).push(v); }

    get changing() { return this.wanted !== this.theme || this.fog > 0; }
    /* Draws a frame and waits for the graphics chip to finish it. Returns milliseconds. */
    timeFrame(sim) {
      const t = performance.now(), g = this.gl.getContext(); this.update(0.001, sim, 1, false); this.render();
      g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, this.probe ??= new Uint8Array(4)); return performance.now() - t;
    }

    /* ---- Frame ---- */
    update(dt, sim, alpha, moving) {
      this.time += dt;
      const d = lerp(sim.prevDist, sim.dist, alpha), y = lerp(sim.prevY, sim.y, alpha);
      const dx = this.lastDist == null ? 0 : d - this.lastDist; this.lastDist = d;
      this.speed = dt > 0 ? lerp(this.speed || 0, Math.max(0, dx) / dt, ease(6, dt)) : 0;
      this.changeWorld(dt); this.world.update(dt, dx, this.view === 'chase');
      this.syncPipes(dt, sim, d); this.syncItems(sim, d);
      this.poseBird(dt, sim, y, moving); this.moveBits(dt, dx); this.poseCamera(dt);
    }

    changeWorld(dt) {
      const swap = this.wanted !== this.theme && this.world.ready(this.wanted);
      if (swap && (this.fog += dt * 1.5) >= 1) { this.fog = 1; this.wear(this.wanted); } else if (!swap && this.fog > 0) this.fog = Math.max(0, this.fog - dt * 0.9);
      this.world.u.uVeil.value = this.fog;
    }

    syncPipes(dt, sim, d) {
      const live = this.livePipes ??= new Set(); live.clear();
      for (const p of sim.pipes) {
        live.add(p.id);
        let v = this.pipes.get(p.id);
        if (!v) { v = this.freePipes.pop() || this.newPipe(); v.grow = 0; v.group.visible = true; this.pipes.set(p.id, v); }
        v.grow = Math.min(1, v.grow + dt * 1.1);
        const off = (1 - v.grow) ** 3 * 14;
        v.group.visible = !p.broken && (this.view !== 'chase' || p.x - d > -2.2); // the chase camera flies inside older pipes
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
        u.animate(dt, this.power, sim.started ? sim.vy : 0, false, sim.move);
        if (u.def.trail && moving && Math.random() < dt * 34) this.burst(-0.7, y, 1, [u.def.trail[Math.floor(Math.random() * 3)]], { kind: 'spark', speed: 0.7, size: 0.05, life: 0.8, gravity: -0.6, spread: 0.2 });
      } else { // tumble towards the camera so the fall is never hidden inside a pipe
        const was = this.death; this.death += dt;
        u.animate(dt, 0, sim.vy, true);
        const k = Math.min(1, this.death * 2.2), out = 1 - (1 - k) ** 2;
        if (sim.cause === 'pipe') b.position.set(-1 * out, y, 1.9 * out);
        if (!sim.landed || was === 0) { u.body.rotation.z = sim.cause === 'pipe' ? lerp(this.tilt, -2.4, k) : -1.2; u.body.rotation.x = 0.4 * k; }
        else u.body.rotation.z = lerp(u.body.rotation.z, -2.9, ease(12, dt));
      }
      this.birdSize = lerp(this.birdSize, sim.fx.tiny > 0 ? 0.62 : 1, ease(10, dt));
      b.scale.setScalar(this.birdSize * 1.32); // drawn larger than its hit circle, so grazes forgive
      b.visible = !(sim.safe > 0 && sim.alive && Math.floor(this.time * 14) % 2);
      this.blob.position.x = b.position.x; this.blob.position.z = b.position.z;
      this.blob.scale.setScalar(this.birdSize * (1.25 - Math.min(0.75, y * 0.055))); this.blob.material.opacity = (0.7 - Math.min(0.5, y * 0.06)) * 0.6;
      this.bubble.visible = sim.alive && !!sim.fx.shield; this.bubble.position.copy(b.position); this.bubble.scale.setScalar(this.birdSize * (1 + Math.sin(this.time * 5) * 0.04));
      this.halo.visible = sim.alive && sim.fx.magnet > 0; this.halo.position.copy(b.position); this.halo.scale.setScalar(1.5 - (this.time * 1.4 % 1) * 0.9); this.halo.quaternion.copy(this.cam.quaternion);
    }

    moveBits(dt, dx) {
      const o = this.dummy, P = this.puffs.geometry.attributes, tall = this.r * this.h / (2 * Math.tan(this.cam.fov * Math.PI / 360)); let nf = 0, nc = 0, np = 0;
      this.puffs.material.uniforms.uTall.value = this.motes.material.uniforms.uTall.value = tall;
      for (const b of this.bits) {
        if (b.life <= 0) continue;
        b.life -= dt; const light = b.kind === 'feather' || b.kind === 'dust';
        if (light) { const k = Math.exp(-(b.kind === 'dust' ? 1.8 : 2.6) * dt); b.vx *= k; b.vy *= k; b.vz *= k; }
        b.vy -= b.g * dt; b.x += b.vx * dt - dx; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.kind === 'feather') { b.x += Math.sin(b.life * 4 + b.turn) * 0.5 * dt; b.z += Math.cos(b.life * 3 + b.turn) * 0.4 * dt; }
        if (b.y < 0.06 && b.vy < 0 && b.kind !== 'dust') { b.y = 0.06; b.vy *= b.kind === 'feather' ? 0 : -0.35; b.vx *= 0.6; b.vz *= 0.6; b.spin *= 0.4; }
        const age = Math.max(0, b.life / b.full);
        if (b.kind === 'feather' || b.kind === 'chip') {
          b.turn += b.spin * dt * (b.kind === 'chip' ? 1 : 0.25); o.position.set(b.x, b.y, b.z); o.rotation.set(b.turn, b.turn * 0.7 + b.spin, b.kind === 'chip' ? b.turn : Math.sin(b.turn) + b.spin); o.scale.setScalar(b.size * Math.min(1, age * 4)); o.updateMatrix();
          const m = b.kind === 'chip' ? this.chips : this.fluff, i = b.kind === 'chip' ? nc++ : nf++; m.setMatrixAt(i, o.matrix); m.setColorAt(i, b.c);
        } else {
          const hot = b.kind === 'spark', k = hot ? 5 : this.dustLight; P.position.setXYZ(np, b.x, b.y, b.z); P.aC.setXYZW(np, b.c.r * k, b.c.g * k, b.c.b * k, hot ? Math.min(1, age * 1.6) : 0.42 * age * Math.min(1, (1 - age) * 8 + 0.2)); P.aS.setXY(np, hot ? b.size * 2.2 : b.size * (1.6 - age * 0.9), hot ? 1 : 0); np++;
        }
      }
      for (const [m, n] of [[this.fluff, nf], [this.chips, nc]]) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
      this.puffs.visible = np > 0; this.puffs.geometry.setDrawRange(0, np); if (np) P.position.needsUpdate = P.aC.needsUpdate = P.aS.needsUpdate = true;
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
        if (this.shakeOn) { // rise and dip a little with the bird, and breathe like a camera held by hand
          const t = this.time, up = (y - 6.6) * 0.05; l.y += up; p.y += up * 2.6; p.x += (Math.sin(t * 0.43) * 0.9 + Math.sin(t * 1.13 + 1) * 0.25) * D * 0.016; p.y += Math.sin(t * 0.61 + 2) * D * 0.006;
        }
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
      const still = !this.shakeOn; c.up.set(still ? 0 : (Math.sin(this.time * 0.37) * 0.6 + Math.sin(this.time * 0.83 + 2) * 0.4) * (this.view === 'chase' ? 0.012 : 0.005) + s * Math.sin(t * 0.7) * 0.06, 1, 0); c.lookAt(this.look);
      c.setViewOffset(this.w, this.h, this.shift.x * this.w, this.shift.y * this.h, this.w, this.h);
      this.world.follow(c, this.view === 'cine' || this.view === 'side');
      const near = this.view === 'menu' || this.view === 'shop'; // a long lens for portraits, a sharp one for flying
      this.lens.focus = near ? this.pos.distanceTo(this.bird.position) : this.view === 'chase' ? 14 : Math.abs(this.pos.z); this.lens.deep = near ? 1.2 : this.view === 'chase' ? 15 : 3.5; this.lens.blur = near ? 0.85 : this.view === 'chase' ? 0.2 : 0.3;
      this.lens.rush = lerp(this.lens.rush, this.view === 'chase' && this.shakeOn ? Math.min(1, this.speed / 7) : 0, ease(4, dt)); this.lens.aim(c, this.world.sun);
    }

    render() { this.lens.render(this.scene, this.cam, this.time); }

    /* Studio portraits for the bird menu, drawn once with the real models. Calls back after each so the page stays alive. */
    async portraits(each, size = 176) {
      const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.1, 30), out = {}, big = size * 2, p = this.world.packs[this.theme];
      scene.environment = scene.background = p.env; scene.backgroundBlurriness = 0.35; scene.environmentIntensity = 1.1;
      const l = new T.DirectionalLight('#fff3e2', 4.2); l.position.set(3, 5, 4); scene.add(l); cam.position.set(2.0, 0.45, 3.15); cam.lookAt(-0.04, 0.09, 0);
      for (const def of F3.BIRDS) {
        const b = F3.makeBird(def); b.userData.body.rotation.z = 0.1; b.userData.pose(0.5); scene.add(b);
        this.gl.setRenderTarget(null); this.gl.setPixelRatio(1); this.gl.setSize(big, big, false); this.gl.render(scene, cam); scene.remove(b); b.userData.dispose();
        const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(this.canvas, 0, 0, size, size); out[def.id] = c.toDataURL('image/jpeg', 0.9);
        await each?.();
      }
      this.resize(true); return out;
    }
  };
}
