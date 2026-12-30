/* Draws the store pictures and app icons from the real game. Usage: node store/art.js icon|feature|phone|tablet  (needs Playwright) */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), RES = ROOT + '/android/app/src/main/res/', OUT = __dirname + '/', [, , job, only] = process.argv;
const SAVE = { coins: 486, world: 'meadow', mode: 'classic', bird: 'sunny', owned: ['sunny', 'ruby', 'azure', 'captain', 'waddles', 'merlin', 'bolt', 'blaze', 'midas'], trophies: ['first', 'ten'], best: { classic: 37, adventure: 24, expert: 9, zen: 31 }, settings: { quality: 'high' } };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const open = async (w, h, dpr, save = {}) => {
    const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true }); p.setDefaultTimeout(110000);
    p.on('pageerror', e => { console.error(e); process.exit(1); });
    await p.addInitScript(s => localStorage.setItem('flappy3d.v1', s), JSON.stringify({ ...SAVE, ...save }));
    await p.goto('file://' + ROOT + '/index.html'); await p.waitForFunction(() => window.F3?.game?.state === 'menu');
    await p.evaluate(() => { window.requestAnimationFrame = () => 0; }); await p.waitForTimeout(150); return p; // from here every frame is drawn by hand
  };
  /* Fly a real course by autopilot until the given number of pipes, then draw one frame. */
  const fly = (p, o) => p.evaluate(async o => {
    const g = F3.game, s = g.stage; let a = 7; const rng = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; for (let i = 0; i < (o.seed || 1) * 5; i++) rng();
    g.ready(); const m = new F3.Sim(o.mode || 'classic', rng, F3.BIRDS.find(b => b.id === F3.store.data.bird).flight); s.setView(o.view || 'cine', true); m.flap();
    let coins = 0; const until = o.pipes + (o.part ?? 0.5);
    for (let i = 0; i < 40000 && m.alive; i++) {
      const q = m.pipes.find(x => !x.broken && x.x + 1.4 > m.dist); if (i % 4 === 0 && q && m.y < q.c - q.gap / 2 + 0.87 && m.vy < 2) { m.flap(); s.power = 1; }
      m.step(1 / 120); for (const e of m.drain()) if (e.type === 'coin') coins += e.n;
      if (i % 2) s.update(1 / 60, m, 1, true);
      if (m.passed >= Math.floor(until) && q && q.x - m.dist > (o.min ?? 1.5) && q.x - m.dist < (o.near ?? 5.5) && m.vy > (o.rise ?? 1)) break;
    }
    if (o.fx) Object.assign(m.fx, o.fx);
    s.update(1 / 60, m, 1, true); s.render(); F3.ui.ready(false); F3.ui.score(m.score); F3.ui.coins(coins); if (o.fx) F3.ui.powers(m.fx); if (o.note) { F3.ui.note(o.note); }
    document.querySelectorAll('#hud-note span').forEach(e => { e.style.animation = 'none'; });
    return [m.alive, m.passed];
  }, o);
  const still = p => p.evaluate(() => { const s = F3.game.stage; for (let i = 0; i < 50; i++) s.update(1 / 30, F3.game.sim, 1, false); s.power = 0.8; s.update(1 / 60, F3.game.sim, 1, false); s.render(); });
  const save = (file, url) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); };

  if (job === 'icon') {
    const p = await open(400, 300, 1);
    /* The bird over black, then over white: the difference gives a clean cut-out with soft edges. */
    const bird = await p.evaluate(() => {
      const T = THREE, s = F3.game.stage, S = 1024, scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.1, 30), l = new T.DirectionalLight('#fff3e2', 4.6);
      scene.environment = s.world.packs.meadow.env; scene.environmentIntensity = 1.25; l.position.set(3, 5, 4); scene.add(l); cam.position.set(2.5, 0.35, 2.75); cam.lookAt(-0.02, 0.12, 0);
      const b = F3.makeBird(F3.BIRDS[0]); b.userData.body.rotation.z = 0.2; b.userData.pose(1.15); scene.add(b);
      const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
      const shot = col => { scene.background = new T.Color(col); s.gl.setRenderTarget(null); s.gl.setPixelRatio(1); s.gl.setSize(S, S, false); s.gl.toneMapping = T.NoToneMapping; s.gl.toneMapping = T.CustomToneMapping; s.gl.render(scene, cam); x.drawImage(s.canvas, 0, 0); return x.getImageData(0, 0, S, S); };
      const k = shot('#000000'), w = shot('#ffffff'), d = k.data, e = w.data, top = Math.max(1, e[1] - d[1]);
      for (let i = 0; i < d.length; i += 4) { const al = Math.min(1, Math.max(0, 1 - (e[i + 1] - d[i + 1]) / top)); for (let j = 0; j < 3; j++) d[i + j] = al ? Math.min(255, d[i + j] / al) : 0; d[i + 3] = al * 255; }
      x.putImageData(k, 0, 0); let x0 = S, x1 = 0, y0 = S, y1 = 0; for (let i = 0; i < S * S; i++) if (d[i * 4 + 3] > 40) { const X = i % S, Y = i / S | 0; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0); return o.toDataURL('image/png');
    });
    const q = await browser.newPage({ viewport: { width: 600, height: 600 } });
    const draw = async (size, back, width, file) => save(file, await q.evaluate(async ([bird, size, back, width]) => {
      const i = new Image(); i.src = bird; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      if (back) { const u = size / 16; [['#1c2560', 0], ['#2c3a8c', 1], ['#4058c8', 2.6], ['#5570e6', 4.2]].forEach(([col, r], n) => { x.fillStyle = col; if (!n) return x.fillRect(0, 0, size, size); for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) if (Math.hypot(a - 7.5, b - 7.5) < 9.6 - r) x.fillRect(a * u, b * u, u + 0.5, u + 0.5); }); }
      const w = size * width, h = w * i.height / i.width; x.drawImage(i, (size - w) / 2, (size - h) / 2, w, h); return c.toDataURL('image/png');
    }, [bird, size, back, width]));
    await draw(512, true, 0.84, OUT + 'icon-512.png');
    for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) await draw(108 * k, false, 0.6, `${RES}mipmap-${d}/icon_front.png`); // the middle two thirds are always visible
  }
  if (job === 'feature') {
    const p = await open(1024, 500, 2); await fly(p, { pipes: 2, seed: 3, min: -9, near: 6 });
    await p.evaluate(() => {
      const s = F3.game.stage; F3.ui.hud(false); F3.ui.show(null);
      s.pose = () => ({ p: new THREE.Vector3(2.9, s.birdY + 0.25, 5), l: new THREE.Vector3(0, s.birdY + 0.05, 0), fov: 36, sx: -0.24, sy: 0 }); s.snap = true; s.poseCamera(0.01); s.lens.focus = s.pos.distanceTo(s.bird.position); s.lens.blur = 0.5; s.render();
      const h = document.createElement('h1'); h.innerHTML = 'Feather <span>&amp; Rust</span>'; h.style.cssText = 'position:fixed;left:56px;top:50%;transform:translateY(-54%);--s:60px;font-size:60px;z-index:9;text-align:left'; document.body.append(h);
    });
    const big = 'data:image/png;base64,' + (await p.screenshot()).toString('base64'), q = await browser.newPage({ viewport: { width: 1024, height: 500 } }); // drawn at twice the size, for smooth edges
    await q.setContent(`<body style="margin:0"><img src="${big}" style="width:1024px;height:500px;display:block">`); await q.waitForTimeout(300);
    await q.screenshot({ path: OUT + 'feature-1024x500.png' });
  }
  if (job === 'phone' || job === 'tablet') {
    const size = job === 'phone' ? [360, 640, 3] : [960, 540, 2];
    const SHOTS = {
      1: [{}, p => fly(p, { pipes: 11, seed: 2, note: 'Perfect x4' })],
      2: [{ bird: 'azure', world: 'canyon' }, p => fly(p, { pipes: 23, seed: 4 })],
      3: [{ bird: 'bolt', world: 'city', mode: 'adventure' }, p => fly(p, { pipes: 16, seed: 6, view: 'chase', mode: 'adventure', fx: { shield: 1, magnet: 6 } })],
      4: [{ bird: 'merlin' }, async p => { await p.evaluate(() => F3.ui.open('birds')); await still(p); }],
      5: [{ bird: 'ruby', world: 'snow' }, p => fly(p, { pipes: 7, seed: 5 })],
      6: [{ bird: 'blaze', world: 'canyon' }, still],
    };
    if (job === 'tablet') Object.assign(SHOTS, { 1: SHOTS[2], 2: SHOTS[3], 3: SHOTS[5], 4: SHOTS[6] }), delete SHOTS[5], delete SHOTS[6];
    for (const k of only ? only.split(',') : Object.keys(SHOTS)) {
      const [s, run] = SHOTS[k], p = await open(...size, s), r = await run(p); await p.waitForTimeout(300);
      await p.screenshot({ path: `${OUT}screenshots/${job}-${k}.png` }); console.log(job, k, r || ''); await p.close();
    }
  }
  await browser.close();
})();
