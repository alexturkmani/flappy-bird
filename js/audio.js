/* Every sound is synthesised, so there is nothing to download or fail to load. */
{
  let ctx, sfxBus, musicBus, noise, timer = 0, next = 0, beat = 0, wanted = false;
  const vol = { music: 0.5, sfx: 0.8 };
  let muted = false;
  const midi = n => 440 * 2 ** ((n - 69) / 12);

  const init = () => {
    if (ctx) return;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch { return; }
    const limit = ctx.createDynamicsCompressor();
    limit.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(limit);
    musicBus = ctx.createGain(); musicBus.connect(limit);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    levels();
  };
  const levels = () => {
    if (!ctx) return;
    sfxBus.gain.value = muted ? 0 : vol.sfx * 0.7;
    musicBus.gain.value = muted ? 0 : vol.music * 0.32;
  };

  const tone = (type, f0, f1, len, gain, delay = 0, bus = sfxBus, at = ctx.currentTime) => {
    const t = at + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + len + 0.02);
  };
  const hiss = (freq, q, len, gain, delay = 0, bus = sfxBus, at = ctx.currentTime) => {
    const t = at + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t); s.stop(t + len);
  };

  const SOUNDS = {
    flap() { hiss(900, 0.8, 0.12, 0.5); tone('sine', 330, 620, 0.1, 0.25); },
    score() { tone('square', midi(83), midi(83), 0.08, 0.14); tone('square', midi(88), midi(88), 0.2, 0.14, 0.08); },
    perfect(n = 1) { const k = 84 + Math.min(n, 8) * 2; [0, 4, 7].forEach((s, i) => tone('triangle', midi(k + s), midi(k + s), 0.16, 0.22, i * 0.05)); },
    coin() { tone('triangle', midi(88), midi(88), 0.07, 0.3); tone('triangle', midi(93), midi(93), 0.25, 0.3, 0.06); },
    power() { [72, 76, 79, 84, 88].forEach((n, i) => tone('square', midi(n), midi(n), 0.12, 0.12, i * 0.055)); },
    powerEnd() { tone('triangle', 520, 260, 0.2, 0.2); },
    hit() { hiss(300, 0.6, 0.25, 1); tone('square', 190, 50, 0.25, 0.4); },
    fall() { tone('sine', 900, 160, 0.6, 0.25, 0.12); },
    land() { hiss(160, 0.8, 0.2, 1); tone('sine', 110, 45, 0.18, 0.6); },
    smash() { hiss(1400, 0.5, 0.35, 0.8); tone('sawtooth', 300, 70, 0.3, 0.25); },
    bounce() { tone('sine', 160, 420, 0.2, 0.4); },
    click() { tone('triangle', 520, 700, 0.06, 0.25); },
    deny() { tone('square', 180, 140, 0.16, 0.18); },
    tick() { tone('square', 660, 660, 0.08, 0.14); },
    unlock() { [67, 72, 76, 79, 84].forEach((n, i) => tone('triangle', midi(n), midi(n), 0.3, 0.26, i * 0.08)); },
    best() { [72, 72, 72, 76, 79, 84].forEach((n, i) => tone('square', midi(n), midi(n), i === 5 ? 0.5 : 0.12, 0.13, i * 0.11)); },
  };

  /* A sixteen-bar tune: bass, off-beat chords, a hummable lead and light percussion. */
  const CHORDS = [[48, 'M'], [45, 'm'], [53, 'M'], [55, 'M'], [48, 'M'], [52, 'm'], [53, 'M'], [55, 'M']];
  const LEAD = [
    [76, 0, 79, 0, 81, 79, 0, 76], [72, 0, 76, 0, 74, 72, 0, 69], [69, 0, 72, 74, 0, 72, 69, 0], [71, 0, 74, 0, 79, 0, 74, 0],
    [76, 0, 79, 0, 84, 83, 0, 79], [79, 0, 76, 0, 71, 0, 76, 0], [77, 76, 74, 72, 0, 74, 76, 0], [74, 0, 71, 0, 67, 0, 0, 0],
  ];
  const STEP = 60 / 126 / 2;
  const schedule = () => {
    if (!wanted || !ctx || ctx.state !== 'running') return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.35) {
      const s = beat % 8, bar = Math.floor(beat / 8) % 16, [root, kind] = CHORDS[bar % 8];
      const play = (type, n, len, g) => tone(type, midi(n), midi(n), len, g, 0, musicBus, next);
      if (s % 4 === 0) play('triangle', root, 0.32, 0.7);
      if (s === 3 || s === 6) play('triangle', root + 7, 0.18, 0.5);
      if (s % 2 === 1) for (const i of [12, kind === 'M' ? 16 : 15, 19]) play('triangle', root + i, 0.1, 0.16);
      const n = LEAD[bar % 8][s];
      if (n && bar % 16 !== 7) play('square', n + (bar >= 8 && s % 4 === 0 ? 12 : 0), 0.2, 0.13);
      hiss(7000, 1, 0.04, s % 2 ? 0.16 : 0.08, 0, musicBus, next);
      if (s === 4) hiss(1800, 0.7, 0.1, 0.22, 0, musicBus, next);
      next += STEP; beat++;
    }
  };

  F3.audio = {
    unlock() { init(); if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); },
    play(name, arg) { if (ctx && ctx.state === 'running' && !muted && vol.sfx > 0) SOUNDS[name](arg); },
    music(on) { wanted = on; if (!timer) timer = setInterval(schedule, 90); },
    volume(kind, v) { vol[kind] = v; levels(); },
    get muted() { return muted; },
    set muted(v) { muted = v; levels(); },
    sleep(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },
  };
}
