/* node --test tests/   Plays the real rules with a simple autopilot. */
const test = require('node:test'), assert = require('node:assert');
require('../js/config.js'); require('../js/sim.js'); require('../js/storage.js');
const { Sim, MODES, PHYS, BIRDS, store } = globalThis.F3;

const seeded = a => () => {
  a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const autopilot = (s, margin = 0.45, sink = 2) => {
  const p = s.pipes.find(q => !q.broken && q.x + PHYS.lipR + s.radius > s.dist);
  const aim = (p ? p.c - p.gap / 2 : 6) + s.radius + margin;
  if (s.y < aim && s.vy < sink) s.flap();
};
const fly = (mode, seed, goal, maxSeconds = 400, flight, habit = []) => {
  const s = new Sim(mode, seeded(seed), flight); s.flap();
  for (let i = 0; i < maxSeconds * 120 && s.alive && s.passed < goal; i++) {
    if (i % 4 === 0) autopilot(s, ...habit);
    s.step(1 / 120); s.drain();
    assert.ok(Number.isFinite(s.y) && s.y >= 0 && s.y <= PHYS.ceiling, 'bird left the world');
    assert.ok(s.pipes.length < 20 && s.items.length < 60, 'objects leak');
  }
  return s;
};

for (const mode in MODES) test(`${mode}: 20 random courses are all beatable to 120 pipes`, () => {
  const short = [];
  for (let seed = 1; seed <= 20; seed++) { const s = fly(mode, seed, 120); if (s.passed < 120) short.push([seed, s.passed]); }
  assert.deepEqual(short, []);
});

for (const b of BIRDS) test(`${b.id}: can fly every mode for 60 pipes, using taps alone`, () => {
  const short = [];
  for (const mode in MODES) for (let seed = 1; seed <= 12; seed++) {
    const got = []; for (const habit of [[0.45, 2], [0.3, 2], [0.3, 0], [0.2, 2]]) { got.push(fly(mode, seed, 60, 400, b.flight, habit).passed); if (got.at(-1) >= 60) break; } // a course counts if any way of flying gets through
    if (got.at(-1) < 60) short.push([mode, seed, got]);
  }
  assert.deepEqual(short, []);
});
test('every bird handles differently', () => {
  const path = b => { const s = new Sim('zen', seeded(1), b.flight), y = []; for (let i = 0; i < 100; i++) { if (i === 0 || i === 24) s.flap(); s.held = i >= 24; s.step(1 / 120); y.push(s.y); } return y; };
  const all = BIRDS.map(path);
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.max(...all[i].map((y, k) => Math.abs(y - all[j][k]))) > 0.12, `${BIRDS[i].id} flies like ${BIRDS[j].id}`);
});
test('holding makes the owl glide and the falcon dive, and nobody else', () => {
  const after = (id, held) => { const s = new Sim('zen', seeded(1), BIRDS.find(b => b.id === id).flight); s.y = 9; s.flap(); s.held = held; for (let i = 0; i < 80; i++) s.step(1 / 120); return s; };
  assert.ok(after('merlin', true).y > after('merlin', false).y + 0.3); assert.equal(after('merlin', true).move, 'glide');
  assert.ok(after('bolt', true).y < after('bolt', false).y - 1); assert.equal(after('bolt', true).move, 'dive');
  for (const b of BIRDS) if (!b.flight.hold) assert.equal(after(b.id, true).y, after(b.id, false).y);
});
test('a coin is worth two to the golden eagle', () => {
  const s = new Sim('classic', seeded(1), BIRDS.find(b => b.id === 'midas').flight); s.flap();
  s.items = [{ type: 'coin', x: s.dist, y: s.y, gone: false }]; s.step(1 / 120); assert.equal(s.coins, 2);
});

test('no input ends on the ground', () => {
  const s = new Sim('classic', seeded(1)); s.flap();
  for (let i = 0; i < 600; i++) s.step(1 / 120);
  assert.equal(s.alive, false); assert.equal(s.landed, true); assert.equal(s.flap(), false);
});
test('nothing happens before the first flap', () => {
  const s = new Sim('classic', seeded(1));
  for (let i = 0; i < 5000; i++) s.step(1 / 120);
  assert.ok(s.alive && !s.started && s.pipes.length === 0 && Math.abs(s.y - PHYS.startY) < 0.3);
});
test('hitting a pipe is fatal, and a shield takes exactly one hit', () => {
  const crash = shield => {
    const s = new Sim('classic', seeded(3)); s.flap(); s.fx.shield = shield; s.y = 1.2;
    s.dist = s.pipes[0].x - 1.7; s.vy = 0; s.step(1 / 120); s.vy = 0; s.y = 1.2;
    for (let i = 0; i < 20 && s.alive && !s.pipes[0].broken; i++) { s.vy = 0; s.step(1 / 120); }
    return s;
  };
  assert.equal(crash(0).alive, false);
  const s = crash(1);
  assert.ok(s.alive && s.pipes[0].broken && s.fx.shield === 0 && s.shieldUsed);
});
test('the ceiling cannot be used to skip pipes', () => {
  const s = new Sim('classic', seeded(5)); s.flap();
  for (let i = 0; i < 1200 && s.alive; i++) { s.flap(); s.step(1 / 120); }
  assert.ok(!s.alive && s.cause === 'pipe' && s.score === 0);
});
test('zen never dies and a bump resets the streak', () => {
  const s = new Sim('zen', seeded(7)); s.flap(); s.score = 9;
  for (let i = 0; i < 6000; i++) s.step(1 / 120);
  assert.ok(s.alive); assert.ok(s.score < 9);
});
test('double, magnet and tiny do what they say', () => {
  const s = fly('adventure', 2, 5); s.fx.double = 99; const was = s.score;
  for (let i = 0; i < 1200 && s.score === was; i++) { autopilot(s); s.step(1 / 120); }
  assert.equal(s.score, was + 2);
  const r = s.radius; s.fx.tiny = 1; assert.ok(s.radius < r);
  s.fx.magnet = 5; const c = { type: 'coin', x: s.dist + 3, y: s.y, gone: false }; s.items = [c]; const x = c.x; s.step(1 / 120);
  assert.ok(c.x < x);
});
test('damaged saves are repaired', () => {
  const d = store.clean({ coins: -5, owned: ['nope', 'ruby'], bird: 'midas', mode: 'x', best: null, stats: { pipes: 'a' }, settings: { music: 9, camera: 1 } });
  assert.deepEqual([d.coins, d.owned, d.bird, d.mode, d.best.classic, d.stats.pipes, d.settings.music, d.settings.camera],
    [0, ['sunny', 'ruby'], 'sunny', 'classic', 0, 0, 1, 'cine']);
  assert.ok(store.clean(null) && store.clean('x') && store.clean([]));
});
