/* Game flow: menu -> ready -> play -> dying -> over, with pause and countdown. */
{
  const STEP = 1 / 120, CAMERAS = ['cine', 'side', 'chase'], CAMERA_NAMES = { cine: 'Angled camera', side: 'Side camera', chase: 'Chase camera' };
  const ui = F3.ui, audio = F3.audio, store = F3.store;
  let stage, sim, state = 'boot', save, run = null;
  const pressed = new Set(); // whatever is holding the flap button down: pointer, keys, pad
  let last = 0, bank = 0, wait = 0, count = 0, frozen = 0, frames = 0, frameTime = 0, awake = 0, lost = false, dirty = 0;

  /* Auto quality: a ladder of [level, share of the picture]. The first rung is chosen behind the loading screen by timing real frames. */
  const LADDER = [['high', 1], ['high', 0.7], ['mid', 1], ['mid', 0.65], ['low', 1], ['low', 0.6], ['bare', 1], ['bare', 0.6]], SMOOTH = 54;
  const auto = { rung: matchMedia('(pointer:coarse)').matches ? 2 : 0, n: 0, time: 0, slow: 0, skip: 0, before: 0, tries: 0, done: false, good: 0, limit: -1, trial: false };
  const climb = rung => { auto.rung = rung; auto.n = auto.time = auto.slow = 0; auto.skip = 1; stage.setQuality(...LADDER[rung]); };
  const measure = async () => {
    const stop = performance.now() + 3500;
    while (auto.rung < LADDER.length - 1 && performance.now() < stop) {
      let ms = Infinity; stage.timeFrame(sim); // the first frame also compiles and uploads
      for (let i = 0; i < 5 && ms > 11; i++) { await new Promise(r => setTimeout(r, 0)); ms = Math.min(ms, stage.timeFrame(sim)); if (ms > 250) break; } // a phone needs a few frames to reach full speed
      if (ms <= 11) break;
      climb(Math.min(LADDER.length - 1, auto.rung + (ms > 60 ? 3 : ms > 24 ? 2 : 1)));
    }
  };
  /* On the menu, one rung up after a few smooth seconds. A rung that turns out too slow is not tried again. */
  /* One rung down whenever it stops being smooth. If that does not help, the limit is elsewhere (a 30 Hz power saver, say): go back up. */
  const watch = real => {
    if (auto.done || real > 0.3) return;
    auto.n++; auto.time += real; if (auto.time < 0.5) return;
    const fps = auto.n / auto.time; auto.n = auto.time = 0;
    if (auto.skip) { auto.skip--; return; }
    if (auto.before && fps > auto.before * 1.08) auto.before = auto.tries = 0;
    if (fps >= SMOOTH) {
      auto.slow = 0; if (fps > 57 && state === 'menu') auto.good++; if (auto.good > 5) auto.trial = false;
      if (auto.good > 5 && auto.rung - 1 > auto.limit) { auto.good = auto.tries = auto.before = 0; auto.trial = true; climb(auto.rung - 1); }
      return;
    }
    auto.good = 0; if (++auto.slow < 2) return;
    if (auto.trial) { auto.trial = false; auto.limit = auto.rung; climb(auto.rung + 1); return; }
    if (auto.tries === 2) { auto.done = true; climb(auto.from); return; }
    const next = auto.rung + 1; if (next === LADDER.length) { auto.done = true; return; }
    if (state === 'play' && LADDER[next][0] !== LADDER[auto.rung][0]) return; // a new level takes a moment to prepare, so not in mid-flight
    if (!auto.tries++) { auto.from = auto.rung; auto.before = fps; }
    climb(next);
  };
  /* Behind a full window the scene settles, then rests: nothing is drawn until something changes. */
  const RESTS = { modes: 0.7, trophies: 0.7, settings: 0.7, help: 0.7, about: 0.7, erase: 0.7, pause: 0.3, over: 4 };
  const wake = () => { awake = 0; };
  const worldNow = () => (save.world === 'journey' ? F3.THEME_ORDER[Math.floor((sim?.passed || 0) / F3.JOURNEY_STEP) % 4] : save.world);

  const flightOf = id => F3.BIRDS.find(b => b.id === id).flight;
  const press = by => { pressed.add(by); game.flap(); };

  const game = F3.game = {
    get state() { return state; }, get sim() { return sim; }, get stage() { return stage; },

    act(name) {
      switch (name) {
        case 'play': game.ready(); break;
        case 'restart': if (ui.top === 'over' && performance.now() - ui.openedAt < 350) return false; game.ready(); break;
        case 'menu': game.menu(); break;
        case 'resume': game.resume(); break;
        case 'back': game.back(); break;
        case 'sound': game.mute(); break;
        case 'fullscreen': game.fullscreen(); break;
        case 'reload': location.reload(); break;
        case 'erase': run = null; save = store.reset(); stage.setBird(save.bird); stage.setTheme(worldNow()); ui.back(); if (state === 'pause' || state === 'over') game.menu(); ui.toast('Progress erased', 'i-lock'); break;
      }
    },

    menu() {
      game.bankRun(); state = 'menu'; sim = new F3.Sim('zen'); bank = 0;
      stage.resetFlight(); stage.setBird(save.bird); stage.setTheme(worldNow()); ui.hud(false); ui.show('menu');
    },
    ready() {
      game.bankRun(); state = 'ready'; sim = new F3.Sim(save.mode, Math.random, flightOf(save.bird)); pressed.clear(); bank = 0; frozen = 0;
      run = { mode: save.mode, zen: save.mode === 'zen', score: 0, coins: 0, startBest: save.best[save.mode], bestCombo: 0, shieldUsed: false, worlds: 1, time: 0, pipes: 0, flaps: 0 };
      stage.resetFlight(); stage.setBird(save.bird); stage.setTheme(worldNow()); stage.setView(save.settings.camera);
      ui.show(null); ui.hud(true); ui.count(0); ui.ready(true, run.zen, flightOf(save.bird).hold);
    },
    flap() {
      if (state !== 'ready' && state !== 'play') return;
      if (state === 'ready') { state = 'play'; ui.ready(false); save.stats.flights++; }
      sim.flap();
    },
    pause() {
      if (state === 'countdown') ui.count(0);
      else if (state !== 'play' && state !== 'ready') return;
      game.resumeTo = state === 'ready' ? 'ready' : 'play'; audio.play('pause');
      state = 'pause'; pressed.clear(); store.save(); ui.show('pause');
    },
    resume() {
      if (state !== 'pause') return;
      ui.show(null);
      if (game.resumeTo === 'ready') { state = 'ready'; audio.play('pick'); return; }
      state = 'countdown'; count = 3; wait = 0.6; ui.count(3); audio.play('tick');
    },
    back() { if (ui.back()) audio.play('back'); else if (state === 'pause') game.resume(); },

    /* The phone's Back button. Returns false on the main menu, where it leaves the game. */
    systemBack() {
      if (state === 'play' || state === 'ready' || state === 'countdown') game.pause();
      else if (ui.top === 'over') { audio.play('back'); game.menu(); }
      else if (state === 'boot' || ui.top === 'menu' || ui.top === 'error') return false;
      else game.back();
      return true;
    },

    /* Fold a flight into the lifetime totals exactly once. Best score and coins are saved live. */
    bankRun() {
      if (!run) return;
      save.stats.seconds += run.time; run = null; game.trophies(); store.save();
    },
    finish() {
      const r = { mode: run.mode, score: run.score, coins: run.coins, best: save.best[run.mode], isBest: run.score > run.startBest };
      state = 'over'; ui.hud(false); ui.results(r); if (r.isBest) { audio.play('best'); game.celebrate(); } else audio.play('over');
      game.bankRun();
    },

    trophies() {
      for (const t of F3.TROPHIES) {
        if (save.trophies.includes(t.id) || !t.test(save, run)) continue;
        save.trophies.push(t.id); save.coins += t.pay; store.save(); ui.wallet(); audio.play('unlock'); ui.toast(`${t.name}: +${t.pay} coins`);
      }
    },
    celebrate() { stage.burst(0.4, stage.birdY + 0.5, 46, ['#ffb52e', '#ffd98a', '#fff1cf'], { speed: 5, size: 0.06, life: 1.8, gravity: 4, up: 2.5 }); },

    screenChanged(name) {
      if (!stage) return; wake();
      if (name === 'birds') stage.setView('shop');
      else if (state === 'menu') { stage.setView('menu'); stage.setBird(save.bird); }
      else if (state === 'over' && name === 'over') { stage.setView(save.settings.camera); stage.setBird(save.bird); }
    },
    previewBird(id) { stage.setBird(id); stage.power = 1; },
    previewWorld() { stage.setTheme(save.world === 'journey' ? 'meadow' : save.world); },
    nextCamera() {
      const a = save.settings; a.camera = CAMERAS[(CAMERAS.indexOf(a.camera) + 1) % 3]; store.save(); game.applySettings(); ui.note(CAMERA_NAMES[a.camera]); audio.play('pick');
    },
    mute() { const a = save.settings; a.muted = audio.muted = !a.muted; ui.muted(a.muted); store.save(); audio.play('pick'); },
    fullscreen() {
      const d = document, el = d.documentElement;
      try {
        if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
        else if (el.requestFullscreen) el.requestFullscreen().catch(() => ui.toast('Full screen is not allowed here', 'i-lock'));
        else ui.toast('Full screen is not available on this device', 'i-lock');
      } catch { ui.toast('Full screen is not allowed here', 'i-lock'); }
    },
    applySettings(fromMenu) {
      const a = save.settings; wake();
      audio.volume('music', a.music); audio.volume('sfx', a.sfx); audio.muted = a.muted; ui.muted(a.muted);
      stage.shakeOn = a.shake; ui.showFps(a.fps);
      if (a.quality !== game.quality) { game.quality = a.quality; if (a.quality === 'auto') { auto.done = auto.trial = false; auto.tries = auto.before = auto.good = 0; auto.limit = -1; climb(auto.rung); } else stage.setQuality(a.quality); }
      if (state !== 'menu' && state !== 'boot' && ui.top !== 'birds') stage.setView(a.camera, fromMenu && state === 'pause');
    },
  };

  /* ---- Simulation events become sound, sparkle and saved progress ---- */
  const ON = {
    flap() { audio.play('flap', sim.fly.pitch); stage.flapped(); save.stats.flaps++; },
    score(e) {
      run.score = Math.max(run.score, sim.bestScore); run.bestCombo = sim.bestCombo;
      save.stats.pipes++; if (run.score > save.best[run.mode]) save.best[run.mode] = run.score;
      ui.score(sim.score, true);
      if (e.centred && e.combo > 1) {
        audio.play('perfect', e.combo); ui.note(`Perfect x${e.combo}`); stage.burst(0.2, stage.birdY, 10, ['#fff1cf', '#ffb52e'], { speed: 4, size: 0.05, gravity: 2 });
        if (!run.zen && e.combo % 3 === 0) { sim.coins++; earn(1); }
      } else audio.play('score');
      if (save.world === 'journey' && sim.passed % F3.JOURNEY_STEP === 0) {
        const id = worldNow(); run.worlds = Math.min(4, 1 + Math.floor(sim.passed / F3.JOURNEY_STEP)); stage.setTheme(id); stage.preload(F3.THEME_ORDER[(F3.THEME_ORDER.indexOf(id) + 1) % 4]); ui.note(F3.THEMES[id].name);
      }
      game.trophies(); dirty = 1;
    },
    coin(e) { audio.play('coin'); earn(e.n); stage.burst(e.x, e.y, 9, ['#ffa92e', '#ffe0a0'], { speed: 3.2, size: 0.05, life: 0.5, gravity: 3 }); game.trophies(); },
    power(e) { audio.play('power'); const p = F3.POWERS[e.kind]; ui.note(p.name); stage.burst(e.x, e.y, 18, [p.color, '#ffffff'], { speed: 4.5, size: 0.06, gravity: 2 }); },
    powerEnd() { audio.play('powerEnd'); },
    smash(e) { audio.play('smash'); stage.crashPipe(e.x); stage.shake(0.3); ui.note('Shield broken'); run.shieldUsed = true; game.trophies(); },
    bump(e) { audio.play('smash'); stage.crashPipe(e.x); stage.shake(0.18); ui.note('Streak reset'); ui.score(0); },
    bounce() {
      audio.play('bounce'); stage.shake(0.12); stage.power = 1; stage.puff(0, 0);
      if (run.zen) { ui.score(0); if (+sim.score === 0) ui.note('Boing'); } else if (sim.shieldUsed && !run.shieldUsed) { run.shieldUsed = true; ui.note('Shield broken'); game.trophies(); }
    },
    hit(e) {
      audio.play('hit'); state = 'dying'; wait = 0; frozen = 0.07; stage.shake(0.45); if (save.settings.shake) ui.flash();
      const d = stage.bird.userData.def; stage.burst(0, stage.birdY, 24, [d.body, d.wing, d.belly], { kind: 'feather', speed: 6, size: 0.24, life: 3, gravity: 2.6, z: 0.6 });
      if (e.cause === 'pipe') audio.play('fall'); store.save();
    },
    land() { if (sim.cause === 'pipe') audio.play('land'); stage.shake(0.2); stage.puff(-0.6, 1); wait = 0.55; },
  };
  const earn = n => { save.coins += n; save.stats.coins += n; run.coins = sim.coins; ui.coins(sim.coins); dirty = 1; };

  const tick = dt => {
    if (frozen > 0) { frozen -= dt; return; }
    bank += dt; sim.held = pressed.size > 0;
    while (bank >= STEP) {
      bank -= STEP; sim.step(STEP);
      if (sim.events.length) for (const e of sim.drain()) ON[e.type]?.(e);
      if (frozen > 0) { bank = 0; break; }
    }
  };

  const frame = now => {
    requestAnimationFrame(frame);
    if (lost) return;
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, real); last = now;
    pads(); if (stage.resize() || stage.changing) wake();
    if (state === 'countdown' && (wait -= dt) <= 0) {
      if (--count) { wait = 0.6; ui.count(count); audio.play('tick'); } else { audio.play('tick', true); ui.count(0); state = 'play'; bank = 0; }
    }
    const still = state === 'pause' || state === 'countdown';
    if (!still) tick(dt);
    if (state === 'play') { run.time += dt; ui.powers(sim.fx); }
    if (state === 'dying' && sim.landed && (wait -= dt) <= 0) game.finish();
    const shop = ui.top === 'birds' && !sim.alive; // let a crashed bird stand up while you browse
    awake += dt; const resting = awake > (RESTS[ui.top] ?? Infinity);
    if (!resting) {
      stage.update(still ? 0 : dt, shop ? Object.assign(game.rest ??= new F3.Sim('zen'), { y: 3, prevY: 3, dist: sim.dist, prevDist: sim.dist }) : sim, Math.min(1, bank / STEP), state === 'play');
      stage.render();
    }
    audio.world(stage.theme);

    frames++; frameTime += real;
    if (frameTime >= 1) {
      const fps = Math.round(frames / frameTime); ui.fps(fps); frames = frameTime = 0;
      if (dirty) { dirty = 0; store.save(); }
    }
    if (resting || still) auto.n = auto.time = 0; else if (save.settings.quality === 'auto') watch(real);
  };

  /* ---- Input ---- */
  const FLAP = ['Space', 'ArrowUp', 'KeyW'];
  const inputs = () => {
    const canvas = document.getElementById('game');
    addEventListener('pointerdown', () => { audio.unlock(); document.body.classList.remove('keyboard'); }, true);
    canvas.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); press('pointer'); });
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => pressed.delete('pointer'));
    addEventListener('keyup', e => pressed.delete(e.code));
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      audio.unlock(); document.body.classList.add('keyboard');
      const flying = state === 'ready' || state === 'play', k = e.code;
      if (flying && FLAP.includes(k)) { e.preventDefault(); if (!e.repeat) press(k); return; }
      if (e.repeat && !k.startsWith('Arrow')) { if (k === 'Space' || k === 'Enter') e.preventDefault(); return; }
      if (k === 'Tab') return ui.trapTab(e);
      if (k === 'Escape' || k === 'KeyP') { if (flying || state === 'countdown') game.pause(); else if (k === 'Escape' || ui.top === 'pause') game.back(); }
      else if (k === 'KeyM') game.mute();
      else if (k === 'KeyC' && flying) game.nextCamera();
      else if (k === 'KeyR' && (flying || ui.top === 'pause' || ui.top === 'over')) game.act('restart');
      else if (ui.top && k.startsWith('Arrow')) {
        if (e.target.type === 'range' && (k === 'ArrowLeft' || k === 'ArrowRight')) return;
        e.preventDefault(); ui.moveFocus(k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1);
      } else if ((k === 'Space' || k === 'Enter') && ui.top && !e.target.closest?.('button,input')) { e.preventDefault(); ui.moveFocus(1); }
    });
    addEventListener('blur', () => { pressed.clear(); if (state === 'play' || state === 'countdown') game.pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && (state === 'play' || state === 'countdown')) game.pause(); audio.sleep(document.hidden); if (document.hidden) store.save(); });
    addEventListener('pagehide', () => store.save());
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; if (state === 'play' || state === 'countdown') game.pause(); });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; stage.restore(); wake(); });
    addEventListener('click', wake, true);
  };

  let held = {};
  const pads = () => {
    let list; try { list = navigator.getGamepads?.() || []; } catch { return; }
    const pad = [...list].find(p => p?.connected); if (!pad) return;
    const hit = i => { const on = !!pad.buttons[i]?.pressed, was = held[i]; held[i] = on; return on && !was; };
    const a = hit(0), b = hit(1), start = hit(9), up = hit(12), down = hit(13), left = hit(14), right = hit(15);
    if (a) { if (ui.top) document.activeElement?.click?.(); else press('pad'); }
    if (!held[0]) pressed.delete('pad');
    if (start) { if (state === 'pause') game.resume(); else game.pause(); }
    if (b && ui.top) game.back();
    if (ui.top && (up || left)) ui.moveFocus(-1);
    if (ui.top && (down || right)) ui.moveFocus(1);
  };

  /* ---- Start ---- */
  const boot = async () => {
    save = store.load(); document.body.classList.toggle('app', location.hostname === 'appassets.androidplatform.net');
    const says = document.getElementById('boot-text'), bar = document.getElementById('boot-bar'), breathe = () => new Promise(r => setTimeout(r, 0)), first = worldNow();
    try { stage = new F3.Stage(document.getElementById('game')); }
    catch (e) { console.warn(e); ui.error('3D is switched off', 'This game needs WebGL. Turn on hardware acceleration in your browser settings, or try another browser.'); return; }
    const files = ['steel', 'steel_n', 'feather', 'coin_n', ...F3.worldFiles(first)]; let got = 0;
    const tick = () => { bar.style.transform = `scaleX(${++got / (files.length + F3.BIRDS.length)})`; };
    try { await Promise.all([F3.assets.all(files.slice(0, 4), tick), stage.world.load(first, tick)]); }
    catch (e) { console.warn(e.message); ui.error('The landscape did not arrive', 'Some of the pictures could not be downloaded. Check your connection and try again.'); return; }
    says.textContent = 'Preening feathers'; await breathe();
    F3.useMaps(); stage.build(first, save.bird); game.applySettings(); ui.portraits = await stage.portraits(() => { tick(); return breathe(); });
    ui.init(); inputs();
    sim = new F3.Sim('zen'); stage.setView('menu', true); game.applySettings();
    await Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1200))]);
    if (save.settings.quality === 'auto') await measure();
    document.getElementById('boot').hidden = true;
    audio.music(true); game.menu();
    last = performance.now(); requestAnimationFrame(frame);
  };
  requestAnimationFrame(() => setTimeout(boot, 0));
}
