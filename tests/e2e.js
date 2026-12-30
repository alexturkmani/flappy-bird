/* node tests/e2e.js [group]   Drives the real page in Chromium. Needs the playwright package. */
const { chromium } = require('playwright'), assert = require('node:assert'), path = require('node:path'), http = require('node:http'), fs = require('node:fs');
const ROOT = path.resolve(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => fs.readFile(path.join(ROOT, path.normalize(q.url === '/' ? '/index.html' : q.url)), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(q.url)] || 'text/html' }); r.end(d); }));
let URL;
const SAVE = o => `localStorage.getItem('flappy3d.v1')||localStorage.setItem('flappy3d.v1',${JSON.stringify(JSON.stringify(o))})`;
const LOW = { quality: 'low' };
let browser;
const open = async (w, h, init = SAVE({ settings: LOW }), errors = []) => {
  const p = await browser.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(45000); p.errors = errors;
  p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.addInitScript(init); await p.goto(URL); return p;
};
const state = (p, s) => p.waitForFunction(x => F3.game.state === x, s);
const bot = p => p.evaluate(() => { // steers every simulation step, so slow rendering cannot make it miss
  const s = F3.game.sim, step = s.step;
  s.step = dt => { const q = s.pipes.find(x => !x.broken && x.x + 1.4 > s.dist); if (q && s.y < q.c - q.gap / 2 + 0.87 && s.vy < 2) F3.game.flap(); step.call(s, dt); };
});

const GROUPS = {
  async holding() { // each way of holding the button glides the owl, letting go or pausing ends it, and every bird is described
    const p = await open(640, 400, SAVE({ bird: 'merlin', owned: ['merlin'], mode: 'zen', settings: LOW })); await state(p, 'menu');
    assert.equal(await p.title(), 'Feather & Rust');
    await p.click('#menu [data-open=birds]'); const said = new Set();
    for (const id of await p.evaluate(() => F3.BIRDS.map(b => b.id))) { await p.click(`#bird-list [value=${id}]`); said.add(await p.textContent('#bird-info')); }
    assert.equal(said.size, 9); await p.click('#birds [data-act=back]');
    await p.click('#menu [data-act=play]'); await state(p, 'ready'); assert.match(await p.textContent('#ready-how'), /hold to glide/);
    assert.equal(await p.evaluate(() => F3.game.systemBack()), true); await state(p, 'pause'); // the phone's Back button
    assert.equal(await p.evaluate(() => F3.game.systemBack()), true); await state(p, 'ready');
    const glides = () => p.waitForFunction(() => F3.game.sim.move === 'glide'), stops = () => p.waitForFunction(() => !F3.game.sim.held && F3.game.sim.move === '');
    await p.mouse.move(300, 250); await p.mouse.down(); await state(p, 'play'); await glides(); await p.mouse.up(); await stops();
    await p.keyboard.down('Space'); await glides(); await p.keyboard.up('Space'); await stops();
    await p.keyboard.down('Space'); await glides(); await p.keyboard.press('Escape'); await state(p, 'pause'); await p.click('[data-act=resume]'); await state(p, 'play'); await stops();
    await p.keyboard.up('Space'); return p;
  },
  async worlds() { // every landscape loads, is worn in flight, and a failed download does no harm
    const p = await open(480, 300, SAVE({ world: 'journey', settings: LOW })); await state(p, 'menu'); const ignore = [];
    for (const id of ['canyon', 'snow', 'city', 'meadow']) { await p.evaluate(id => F3.game.stage.setTheme(id), id); await p.waitForFunction(id => F3.game.stage.theme === id && F3.game.stage.fog === 0, id); }
    await p.close();
    const q = await open(480, 300, SAVE({ settings: LOW }), ignore); await state(q, 'menu');
    await q.route('**/assets/pano_snow.js', r => r.abort()); await q.evaluate(() => F3.game.stage.setTheme('snow')); await q.waitForFunction(() => F3.game.stage.wanted === F3.game.stage.theme);
    await q.unroute('**/assets/pano_snow.js'); await q.evaluate(() => F3.game.stage.setTheme('snow')); await q.waitForFunction(() => F3.game.stage.theme === 'snow'); await q.close();
    const z = await browser.newPage(); await z.addInitScript(SAVE({ settings: LOW })); await z.route('**/assets/steel.js', r => r.abort()); await z.goto(URL); await z.waitForSelector('#error:not([hidden])', { timeout: 45000 }); await z.close();
    return p;
  },
  async quality() { // each tier draws a frame that is neither black nor white
    const p = await open(320, 200); await state(p, 'menu');
    for (const q of ['high', 'mid', 'low', 'bare']) {
      const mean = await p.evaluate(q => { const g = F3.game, s = g.stage; s.setQuality(q); s.update(0.016, g.sim, 1, false); s.render(); const gl = s.gl.getContext(), a = new Uint8Array(4 * 64); let t = 0; for (let i = 0; i < 64; i++) { gl.readPixels(Math.floor((i % 8 + 0.5) / 8 * s.canvas.width), Math.floor((Math.floor(i / 8) + 0.5) / 8 * s.canvas.height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, a); t += a[0] + a[1] + a[2]; } return t / 192; }, q);
      assert.ok(mean > 30 && mean < 230, `${q} draws brightness ${mean}`);
    }
    return p;
  },
  async smooth() { // the scene rests behind windows, and Auto quality settles correctly on pretend devices
    const p = await open(640, 400, `${SAVE({})};addEventListener('DOMContentLoaded',()=>{F3.Stage.prototype.timeFrame=()=>5})`); await state(p, 'menu');
    await p.evaluate(() => { const said = [], play = F3.audio.play; F3.audio.play = (n, x) => { said.push(n); play(n, x); }; window.said = said; window.drawn = 0; F3.game.stage.render = () => { drawn++; }; });
    await p.click('#menu [data-open=settings]'); await p.waitForTimeout(1500); await p.evaluate(() => { drawn = 0; }); await p.waitForTimeout(400);
    assert.equal(await p.evaluate(() => drawn), 0, 'drawing behind an open window');
    await p.click('#settings [data-act=back]'); await p.waitForTimeout(400); assert.ok(await p.evaluate(() => drawn) > 0, 'the menu did not wake');
    assert.deepEqual(await p.evaluate(() => said), ['open', 'back']);
    /* Take over the clock. cost(quality, share) is how long the pretend device needs for one frame. */
    const settle = cost => p.evaluate(async cost => {
      const real = window.requestAnimationFrame, f = eval(cost), g = F3.game, a = F3.store.data.settings; let next; window.requestAnimationFrame = c => { next = c; return 0; };
      await new Promise(r => real(() => real(r)));
      a.quality = 'high'; g.applySettings(); a.quality = 'auto'; g.applySettings(); const first = [g.stage.quality, g.stage.share]; let now = performance.now() + 1000, ms = 0;
      for (let i = 0; i < 900; i++) { ms = f(g.stage.quality, g.stage.share); now += ms; next(now); }
      window.requestAnimationFrame = real; real(next); return { first, last: [g.stage.quality, g.stage.share], ms };
    }, cost);
    const capped = await settle('() => 33.3'); assert.deepEqual(capped.last, capped.first, 'a 30 Hz screen should keep its sharpness');
    const fast = await settle('() => 8'); assert.deepEqual(fast.last, fast.first);
    const weak = await settle('(q, s) => ({ high: 34, mid: 22, low: 14 })[q] * (0.3 + 0.7 * s)'); assert.ok(weak.ms < 18.5, `still slow: ${JSON.stringify(weak)}`);
    /* A phone that was busy while loading starts low, and must find its way back up on the menu. */
    const back = await p.evaluate(async () => {
      const real = window.requestAnimationFrame, g = F3.game, a = F3.store.data.settings; let next; window.requestAnimationFrame = c => { next = c; return 0; };
      await new Promise(r => real(() => real(r))); a.quality = 'high'; g.applySettings(); a.quality = 'auto'; g.applySettings(); const start = [g.stage.quality, g.stage.share]; let now = performance.now() + 1000;
      for (let i = 0; i < 9000; i++) { now += 8; next(now); } window.requestAnimationFrame = real; real(next); return { start, last: [g.stage.quality, g.stage.share] };
    });
    assert.notEqual(back.start[0], 'high'); assert.deepEqual(back.last, ['high', 1], 'Auto never climbed back');
    return p;
  },
  async flow() {
    const p = await open(640, 400); await state(p, 'menu');
    await p.keyboard.press('Enter'); await state(p, 'ready');            // Play has focus
    await p.keyboard.press('Space'); await state(p, 'play'); await bot(p);
    await p.waitForFunction(() => F3.game.sim.score >= 3, null, { timeout: 40000 });
    assert.equal(await p.textContent('#hud-score'), String(await p.evaluate(() => F3.game.sim.score)));
    await p.keyboard.press('Escape'); await state(p, 'pause');
    const d = await p.evaluate(() => F3.game.sim.dist); await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => F3.game.sim.dist), d, 'time passed while paused');
    await p.click('#pause [data-open=settings]'); await p.click('#set-camera [value=chase]'); await p.keyboard.press('Escape');
    assert.ok(await p.isVisible('#pause')); await p.click('[data-act=resume]'); await state(p, 'countdown'); await state(p, 'play');
    await p.evaluate(() => { delete F3.game.sim.step; }); await state(p, 'over');
    const best = await p.evaluate(() => F3.store.data.best.classic); assert.ok(best >= 3);
    assert.equal(await p.textContent('#over-best'), String(best)); assert.equal(await p.textContent('#over-title'), 'New best!');
    await p.click('#over [data-open=birds]'); await p.waitForTimeout(300); await p.click('#birds [data-act=back]'); assert.ok(await p.isVisible('#over'));
    await p.keyboard.press('KeyR'); await state(p, 'ready'); await p.mouse.click(300, 250); await state(p, 'play');
    await p.evaluate(() => dispatchEvent(new Event('blur'))); await state(p, 'pause');
    await p.click('#pause [data-act=menu]'); await state(p, 'menu');
    await p.reload(); await state(p, 'menu'); assert.equal(await p.evaluate(() => F3.store.data.best.classic), best, 'best score lost on reload');
    return p;
  },
  async shop() {
    const p = await open(640, 400, SAVE({ coins: 60, settings: LOW })); await state(p, 'menu');
    await p.click('#menu [data-open=birds]'); await p.click('#bird-list [value=midas]'); assert.ok(await p.isDisabled('#bird-pick'));
    await p.click('#bird-list [value=azure]'); await p.click('#bird-pick');
    assert.deepEqual(await p.evaluate(() => [F3.store.data.coins, F3.store.data.bird, F3.store.data.owned.length]), [10, 'azure', 2]);
    await p.click('#bird-list [value=ruby]'); await p.click('#birds [data-act=back]');
    assert.equal(await p.evaluate(() => F3.game.stage.bird.userData.def.id), 'azure', 'a preview must not stick');
    await p.click('#menu [data-act=sound]'); await p.reload(); await state(p, 'menu');
    assert.deepEqual(await p.evaluate(() => [F3.store.data.bird, F3.audio.muted]), ['azure', true]);
    await p.click('#menu [data-open=settings]'); await p.click('#set-reset'); await p.click('[data-act=erase]');
    assert.deepEqual(await p.evaluate(() => [F3.store.data.coins, F3.store.data.owned.length]), [0, 1]);
    return p;
  },
  async modes() {
    const p = await open(480, 300); await state(p, 'menu');
    for (const mode of ['adventure', 'expert', 'zen']) {
      await p.evaluate(() => F3.game.menu()); await p.click('#menu [data-open=modes]'); await p.click(`#mode-list [value=${mode}]`); await p.click('#modes [data-act=play]');
      await state(p, 'ready'); await p.keyboard.press('Space');
      if (mode === 'adventure') await p.evaluate(() => { const s = F3.game.sim; Object.keys(F3.POWERS).forEach((k, i) => s.items.push({ type: k, x: s.dist + 1.5 + i * 0.3, y: s.y, gone: false })); });
      if (mode === 'zen') { await p.waitForTimeout(2500); assert.equal(await p.evaluate(() => F3.game.state), 'play', 'zen ended'); }
      else { if (mode === 'adventure') await p.waitForFunction(() => document.querySelectorAll('#hud-powers div').length >= 3); await state(p, 'over'); }
    }
    return p;
  },
  async layouts() {
    const errors = [];
    for (const [w, h] of [[360, 640], [844, 390], [568, 320], [720, 900], [1920, 1080]]) {
      const p = await open(w, h, SAVE({ settings: LOW }), errors); await state(p, 'menu'); await p.evaluate(() => { F3.game.stage.render = () => {}; }); // only the page is checked here
      const check = async id => { await p.waitForTimeout(260); const bad = await p.evaluate(id => [...document.querySelectorAll(`#${id} button,#${id} h1,#${id} h2,#${id} .panel`)].filter(e => { if (!e.offsetParent || e.closest('.scroll')) return false; const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(e => id + ': ' + (e.textContent || '').trim().slice(0, 20)).concat([...document.querySelectorAll(`#${id} .scroll`)].filter(e => e.scrollWidth > e.clientWidth + 1).map(() => id + ' scrolls sideways')), id); assert.deepEqual(bad, [], `${w}x${h} ${bad}`); };
      await check('menu');
      await p.evaluate(() => { F3.game.act('play'); F3.ui.ready(false); F3.ui.score(128); F3.ui.note('Perfect x3'); F3.ui.powers({ shield: 1, magnet: 5, slow: 3 }); });
      const hit = await p.evaluate(() => { // nothing in flight may cover the score; compare the drawn digits, not the full-width box
        const r = document.createRange(); r.selectNodeContents(document.getElementById('hud-score')); const a = r.getBoundingClientRect();
        return [...document.querySelectorAll('#hud .bar>*,#hud-powers div,#hud-note span')].filter(e => { const b = e.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map(e => e.textContent.trim() || e.className); });
      assert.deepEqual(hit, [], `${w}x${h} covers the score`); await p.evaluate(() => { F3.ui.hud(false); F3.ui.show('menu'); });
      for (const s of ['modes', 'birds', 'trophies', 'settings', 'about', 'help', 'pause', 'over', 'erase']) { await p.evaluate(s => F3.ui.open(s), s); await check(s); await p.evaluate(() => F3.ui.back()); }
      await p.close();
    }
    return { errors };
  },
  async hostile() {
    const noStore = await open(480, 300, `Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})`); await state(noStore, 'menu'); await noStore.keyboard.press('Enter'); await state(noStore, 'ready');
    const noGl = await open(480, 300, `HTMLCanvasElement.prototype.getContext=()=>null`); await noGl.waitForSelector('#error:not([hidden])');
    const p = await open(480, 300); await state(p, 'menu');
    await p.evaluate(async () => { const x = F3.game.stage.gl.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise(r => setTimeout(r, 200)); x.restoreContext(); });
    await p.waitForTimeout(600); await p.keyboard.press('Enter'); await state(p, 'ready');
    return { errors: [...noStore.errors, ...p.errors] };
  },
};
(async () => {
  await new Promise(r => server.listen(0, r)); URL = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0;
  for (const [name, run] of Object.entries(GROUPS)) {
    if (process.argv[2] && process.argv[2] !== name) continue;
    try { const { errors } = await run(); assert.deepEqual(errors, []); console.log('ok  ', name); } catch (e) { failed = 1; console.log('FAIL', name, e.stack); }
  }
  await browser.close(); process.exit(failed);
})();
