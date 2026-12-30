/* Every sound is synthesised, so there is nothing to download or fail to load.
   Each world has its own air: wind, birds, insects or traffic. Over it, a slow piano. */
{
  let ctx, sfxBus, musicBus, airBus, room, noise, timer = 0, next = 0, bar = 0, wanted = false, world = 'meadow', beds = null, nextCall = 0;
  const vol = { music: 0.5, sfx: 0.8 };
  let muted = false;
  const midi = n => 440 * 2 ** ((n - 69) / 12), rand = (a, b) => a + Math.random() * (b - a);

  const init = () => {
    if (ctx) return;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch { return; }
    const limit = ctx.createDynamicsCompressor(), rate = ctx.sampleRate; limit.connect(ctx.destination);
    const bus = () => { const g = ctx.createGain(); g.connect(limit); return g; };
    sfxBus = bus(); musicBus = bus(); airBus = bus();
    noise = ctx.createBuffer(1, rate * 4, rate); const d = noise.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; // pink noise
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.03; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.05) * 2.2; }
    for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[d.length - 2000 + i] * (1 - k); } // so the loop has no click
    const hall = ctx.createBuffer(2, rate * 2.8, rate);
    for (let c = 0; c < 2; c++) { const h = hall.getChannelData(c); let s = 0; for (let i = 0; i < h.length; i++) { const t = i / rate; s += ((Math.random() * 2 - 1) - s) * (0.5 * Math.exp(-t * 1.5) + 0.06); h[i] = s * Math.exp(-t * 2.3) * Math.min(1, t * 90); } }
    room = ctx.createConvolver(); room.buffer = hall; const wet = ctx.createGain(); wet.gain.value = 0.55; room.connect(wet); wet.connect(limit);
    levels(); air();
  };
  const levels = () => {
    if (!ctx) return;
    sfxBus.gain.value = muted ? 0 : vol.sfx * 0.8; musicBus.gain.value = muted ? 0 : vol.music * 0.5; airBus.gain.value = muted ? 0 : vol.sfx * 0.55;
  };

  /* A pure partial with a struck or bowed envelope. */
  const tone = (f0, f1, len, gain, { delay = 0, attack = 0.004, bus = sfxBus, at = ctx.currentTime, type = 'sine', wet = 0 } = {}) => {
    const t = at + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(bus); if (wet) send(g, wet, bus); o.start(t); o.stop(t + len + 0.02);
  };
  const send = (node, amount, bus) => { const s = ctx.createGain(); s.gain.value = amount * bus.gain.value; node.connect(s); s.connect(room); };
  const puff = (kind, f0, f1, q, len, gain, { delay = 0, attack = 0.004, bus = sfxBus, at = ctx.currentTime, wet = 0 } = {}) => {
    const t = at + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = kind; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(bus); if (wet) send(g, wet, bus); s.start(t, rand(0, 3)); s.stop(t + len + 0.02);
  };
  /* Struck metal rings at uneven intervals, which is what tells it from a musical note. */
  const metal = (f, len, gain, o) => [1, 1.506, 2.42, 3.17, 4.61, 6.03].forEach((k, i) => tone(f * k * rand(0.995, 1.005), f * k, len / (1 + i * 0.55), gain / (1 + i * 0.6), o));
  const bell = (n, len, gain, o) => { const f = midi(n); tone(f, f, len, gain, o); tone(f * 2.756, f * 2.756, len * 0.4, gain * 0.35, o); tone(f * 5.404, f * 5.404, len * 0.16, gain * 0.2, o); };

  const SOUNDS = {
    flap(k = 1) { puff('lowpass', 1500 * k * rand(0.9, 1.1), 260 * k, 0.6, 0.17 / k, 1.5, { attack: 0.03 }); puff('bandpass', 700 * k, 240 * k, 0.8, 0.13 / k, 0.6, { delay: 0.09, attack: 0.02 }); },
    score() { bell(79, 0.7, 0.14, { wet: 0.5 }); },
    perfect(n = 1) { const k = [79, 81, 84, 86, 88, 91, 93, 96][Math.min(n, 8) - 1]; bell(k, 0.9, 0.16, { wet: 0.6 }); bell(k + 7, 0.9, 0.09, { delay: 0.07, wet: 0.6 }); },
    coin() { metal(2350, 0.7, 0.075, { wet: 0.3 }); metal(3120, 0.6, 0.05, { delay: 0.05, wet: 0.3 }); },
    power() { [72, 79, 84, 88].forEach((n, i) => bell(n, 1.3, 0.09, { delay: i * 0.06, wet: 0.9 })); puff('highpass', 3000, 9000, 0.5, 0.6, 0.12, { attack: 0.3 }); },
    powerEnd() { bell(74, 0.6, 0.09, { wet: 0.5 }); bell(67, 0.8, 0.09, { delay: 0.12, wet: 0.5 }); },
    hit() { metal(132, 1.5, 0.3, { wet: 0.5 }); metal(311, 0.8, 0.12, { wet: 0.3 }); puff('lowpass', 900, 90, 0.7, 0.2, 2.6); tone(85, 40, 0.25, 0.7); },
    fall() { puff('bandpass', 500, 1300, 0.9, 0.55, 0.35, { attack: 0.35 }); },
    land() { puff('lowpass', 380, 70, 0.8, 0.24, 3); tone(92, 42, 0.2, 0.7); puff('highpass', 2600, 1800, 0.4, 0.3, 0.22, { attack: 0.02 }); },
    smash() { metal(96, 2.2, 0.34, { wet: 0.7 }); metal(223, 1.2, 0.16, { delay: 0.03, wet: 0.5 }); puff('lowpass', 3200, 160, 0.5, 0.6, 1.8); for (let i = 0; i < 6; i++) metal(rand(700, 2300), 0.25, 0.035, { delay: rand(0.1, 0.7) }); },
    bounce() { tone(120, 62, 0.22, 0.6); puff('lowpass', 600, 140, 0.7, 0.2, 1.4); },
    click() { puff('bandpass', 2400, 1500, 2.2, 0.035, 0.7); tone(420, 330, 0.05, 0.1); },
    deny() { tone(196, 175, 0.16, 0.2); tone(147, 131, 0.22, 0.2, { delay: 0.1 }); },
    tick() { puff('bandpass', 1900, 1500, 4, 0.05, 1); tone(880, 880, 0.12, 0.09, { wet: 0.4 }); },
    unlock() { [67, 74, 79, 83, 86].forEach((n, i) => bell(n, 1.6, 0.1, { delay: i * 0.09, wet: 0.9 })); },
    best() { [67, 71, 74, 79, 83, 86].forEach((n, i) => bell(n, 2, 0.11, { delay: i * 0.11, wet: 1 })); },
  };

  /* ---- Air: two endless beds of filtered noise per world, plus calls now and then ---- */
  const BEDS = { // [filter, frequency, Q, level, slow swell depth, swells per second]
    meadow: [['lowpass', 480, 0.5, 0.3, 0.5, 0.09], ['bandpass', 3400, 0.6, 0.035, 0.5, 0.17]],
    canyon: [['lowpass', 330, 0.6, 0.42, 0.55, 0.07], ['bandpass', 5600, 7, 0.05, 0.75, 9]],
    snow: [['lowpass', 420, 0.8, 0.5, 0.6, 0.11], ['bandpass', 760, 9, 0.13, 0.8, 0.19]],
    city: [['lowpass', 150, 0.7, 1.0, 0.25, 0.06], ['bandpass', 640, 0.5, 0.07, 0.5, 0.13]],
  };
  const air = () => {
    const t = ctx.currentTime;
    if (beds) { const old = beds; old.gain.gain.setTargetAtTime(0, t, 0.6); setTimeout(() => { for (const n of old.nodes) n.stop(); old.gain.disconnect(); }, 4000); }
    const gain = ctx.createGain(), nodes = []; gain.gain.setValueAtTime(0, t); gain.gain.setTargetAtTime(1, t, 1.2); gain.connect(airBus);
    for (const [kind, f, q, level, depth, speed] of BEDS[world]) {
      const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), o = ctx.createOscillator(), k = ctx.createGain();
      s.buffer = noise; s.loop = true; b.type = kind; b.frequency.value = f; b.Q.value = q; g.gain.value = level; o.frequency.value = speed; k.gain.value = level * depth;
      o.connect(k); k.connect(g.gain); s.connect(b); b.connect(g); g.connect(gain); s.start(t, rand(0, 3)); o.start(t); nodes.push(s, o);
    }
    beds = { gain, nodes }; nextCall = t + 1.5;
  };
  const CALLS = {
    meadow() { // a songbird somewhere behind you
      const f = rand(2600, 4300), n = 2 + Math.floor(rand(0, 5)), trill = Math.random() < 0.4; let t = 0;
      for (let i = 0; i < n * (trill ? 3 : 1); i++) { const len = trill ? 0.05 : rand(0.07, 0.16), a = f * rand(0.85, 1.2); tone(a, a * (Math.random() < 0.5 ? 1.35 : 0.72), len, 0.05, { delay: t, attack: 0.015, bus: airBus, wet: 0.9 }); t += len + (trill ? 0.025 : rand(0.03, 0.11)); }
      return rand(1.6, 5);
    },
    canyon() { const f = rand(1900, 2300); tone(f * 0.9, f * 0.62, rand(0.9, 1.4), 0.035, { attack: 0.12, bus: airBus, wet: 1.6 }); return rand(9, 20); }, // a hawk, far off
    snow() { puff('bandpass', rand(420, 560), rand(620, 900), 6, 3.2, 0.5, { attack: 1.4, bus: airBus }); return rand(4, 9); },
    city() { if (Math.random() < 0.75) puff('lowpass', rand(260, 420), 170, 0.6, 5, 1.3, { attack: 2.2, bus: airBus }); else { const f = rand(330, 390); for (const k of [1, 1.26]) tone(f * k, f * k, 0.4, 0.014, { attack: 0.03, bus: airBus, wet: 1.4, type: 'triangle' }); } return rand(3, 8); },
  };

  /* ---- Music: soft held chords, with a felt piano wandering over them ---- */
  const CHORDS = [[43, 59, 62, 66, 69], [40, 55, 62, 64, 71], [48, 55, 59, 64, 67], [38, 57, 62, 64, 69]], SCALE = [67, 69, 71, 74, 76, 79, 81, 83], BAR = 5.2;
  const piano = (n, at, gain) => { const f = midi(n); [[1, 1], [2.001, 0.42], [3.004, 0.16], [4.01, 0.07]].forEach(([k, a], i) => tone(f * k, f * k, 3.4 / (1 + i * 0.7), gain * a, { at, bus: musicBus, attack: 0.012, wet: 0.7 })); puff('lowpass', 420, 200, 0.5, 0.05, gain * 0.7, { at, bus: musicBus }); };
  const schedule = () => {
    if (!ctx || ctx.state !== 'running') return;
    if (ctx.currentTime > nextCall && !muted && vol.sfx > 0) nextCall = ctx.currentTime + CALLS[world]();
    if (!wanted || muted || vol.music <= 0) return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.1;
    while (next < ctx.currentTime + 0.5) {
      const c = CHORDS[Math.floor(bar / 2) % 4], step = (bar * 5) % 8;
      if (bar % 2 === 0) for (const n of c) { const f = midi(n); for (const d of [0.9985, 1.0015]) tone(f * d, f * d, BAR * 2.5, 0.035, { at: next, attack: BAR * 0.8, bus: musicBus, type: 'triangle', wet: 0.5 }); }
      piano(c[0] + 12, next, 0.13);
      for (const [beat, k] of [[1, 0], [1.5, 2], [2.5, 4], [3.25, 1]]) if (Math.random() < 0.72) piano(SCALE[(step + k) % 8], next + beat * BAR / 4 + rand(-0.02, 0.02), rand(0.07, 0.13));
      next += BAR; bar++;
    }
  };

  F3.audio = {
    unlock() { init(); if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); },
    play(name, arg) { if (ctx && ctx.state === 'running' && !muted && vol.sfx > 0) SOUNDS[name](arg); },
    music(on) { wanted = on; if (!timer) timer = setInterval(schedule, 120); },
    world(id) { if (id === world) return; world = id; if (ctx) air(); },
    volume(kind, v) { vol[kind] = v; levels(); },
    get muted() { return muted; },
    set muted(v) { muted = v; levels(); },
    sleep(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },
  };
}
