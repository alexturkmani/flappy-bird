/* The rules of the game. Knows nothing about rendering, sound or the DOM,
   so it runs unchanged in Node (see tests/sim.test.js).
   Units: 1 = roughly one bird. The bird stays at x = `dist`; the ground is y = 0. */
F3.PHYS = {
  gravity: 28, flap: 9, maxFall: 15, radius: 0.42, ceiling: 13.2, startY: 7,
  pipeR: 0.8, lipR: 1, lipH: 0.7, firstPipe: 15, horizon: 95, behind: 26,
  holdAfter: 0.15, // seconds before a press counts as a hold
};

F3.Sim = class {
  constructor(modeId, rng = Math.random, flight = {}) {
    this.modeId = modeId;
    this.mode = F3.MODES[modeId];
    this.rng = rng;
    const P = F3.PHYS;
    this.fly = Object.assign({ gravity: P.gravity, flap: P.flap, maxFall: P.maxFall, reach: 4.3, coins: 1 }, flight);
    this.held = false;    // is the button down? set by the caller
    this.heldFor = 0;
    this.loft = 0;        // seconds of lift left from the last flap
    this.move = '';       // 'glide' or 'dive' while it happens
    this.time = 0;
    this.dist = this.prevDist = 0;
    this.y = this.prevY = P.startY;
    this.vy = 0;
    this.started = false;
    this.alive = true;
    this.landed = false;
    this.passed = 0;      // pipes cleared, drives difficulty
    this.score = 0;
    this.bestScore = 0;   // equals score except in Zen, where score is a streak
    this.coins = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.shieldUsed = false;
    this.safe = 0;        // seconds of invulnerability after losing a shield
    this.fx = { shield: 0, magnet: 0, slow: 0, tiny: 0, double: 0 };
    this.pipes = [];
    this.items = [];
    this.events = [];
    this.count = 0;       // pipes created
    this.nextX = 0;
    this.nextPower = 4;
    this.lastPower = '';
  }

  get radius() { return F3.PHYS.radius * (this.fx.tiny > 0 ? 0.62 : 1); }
  get speed() {
    const m = this.mode;
    return Math.min(m.speedMax, m.speed + this.passed * m.speedRamp);
  }
  emit(type, data) { this.events.push(Object.assign({ type }, data)); }
  drain() { const e = this.events; this.events = []; return e; }

  flap() {
    if (!this.alive) return false;
    if (!this.started) {
      this.started = true;
      this.nextX = this.dist + F3.PHYS.firstPipe;
      this.spawn();
    }
    const f = this.fly;
    this.vy = f.stroke ? Math.min(f.stroke, Math.max(this.vy, -1) + f.flap) : f.flap;
    this.loft = f.loft || 0; this.heldFor = 0; this.move = '';
    this.emit('flap');
    return true;
  }

  spawn() {
    while (this.nextX < this.dist + F3.PHYS.horizon) this.addPipe();
  }

  addPipe() {
    const m = this.mode, n = this.count++, r = this.rng;
    const gap = Math.max(m.gapMin, m.gap - n * m.gapRamp);
    const amp = n >= m.moveFrom && r() < 0.55 ? m.moveAmp * (0.6 + 0.4 * r()) : 0;
    const lo = gap / 2 + 1.5 + amp, hi = 12.1 - gap / 2 - amp;
    const prev = this.pipes[this.pipes.length - 1];
    let base = lo + r() * (hi - lo);
    if (prev) { // never ask for a climb or dive the bird cannot make
      const reach = this.fly.reach;
      base = Math.max(prev.base - reach, Math.min(prev.base + reach, base));
    } else base = Math.max(5.5, Math.min(8.5, base));
    base = Math.max(lo, Math.min(hi, base));
    const pipe = {
      id: n, x: this.nextX, base, c: base, gap, amp,
      freq: 1.1 + r() * 0.5, phase: r() * 6.283, passed: false, broken: false,
    };
    this.pipes.push(pipe);
    if (prev) this.addItems(prev, pipe);
    const spacing = m.spacing + Math.min(1.6, n * m.speedRamp * 0.8);
    this.nextX += spacing;
  }

  addItems(a, b) {
    const m = this.mode, r = this.rng;
    const at = f => ({ x: a.x + (b.x - a.x) * f, y: a.base + (b.base - a.base) * f * f * (3 - 2 * f) });
    if (m.powers && b.id >= this.nextPower) {
      const kinds = Object.keys(F3.POWERS).filter(k => k !== this.lastPower);
      const kind = kinds[Math.floor(r() * kinds.length)];
      this.lastPower = kind;
      this.nextPower = b.id + 6 + Math.floor(r() * 4);
      this.items.push(Object.assign(at(0.5), { type: kind, pipe: null, gone: false }));
      return;
    }
    if (!m.coins) return;
    const roll = r();
    if (roll < 0.4) {
      for (const f of [0.32, 0.5, 0.68]) this.items.push(Object.assign(at(f), { type: 'coin', pipe: null, gone: false }));
    } else if (roll < 0.75) {
      this.items.push({ type: 'coin', x: b.x, y: b.c, pipe: b, gone: false });
    }
  }

  /* How this bird rises and falls. */
  fall(w) {
    const f = this.fly, on = this.held && this.heldFor >= F3.PHYS.holdAfter;
    this.heldFor = this.held ? this.heldFor + w : 0;
    this.move = '';
    if (this.loft > 0) { this.loft -= w; return; }
    if (on && f.dive) { this.move = 'dive'; this.vy = Math.max(-f.maxFall * 1.2, this.vy - f.gravity * f.dive * w); return; }
    if (on && f.glide && this.vy < 0) {
      this.move = 'glide';
      this.vy = this.vy < -f.glide ? Math.min(-f.glide, this.vy + 45 * w) : Math.max(-f.glide, this.vy - f.gravity * 0.3 * w);
      return;
    }
    this.vy = Math.max(-f.maxFall, this.vy - f.gravity * w);
  }

  /* Advance by real seconds. Slow-mo stretches the world but not its own timer. */
  step(dt) {
    const P = F3.PHYS;
    this.prevY = this.y;
    this.prevDist = this.dist;
    if (!this.started) {
      this.time += dt;
      this.dist += this.speed * dt;
      this.y = P.startY + Math.sin(this.time * 4) * 0.22;
      return;
    }
    const w = this.alive && this.fx.slow > 0 ? dt * 0.62 : dt;
    this.time += w;
    if (this.alive) this.fall(w); else this.vy = Math.max(-P.maxFall, this.vy - P.gravity * w);
    this.y += this.vy * w;

    if (!this.alive) {
      if (this.y <= P.radius) {
        this.y = P.radius;
        this.vy = 0;
        if (!this.landed) { this.landed = true; this.emit('land'); }
      }
      return;
    }

    this.dist += this.speed * w;
    if (this.y > P.ceiling) { this.y = P.ceiling; this.vy = Math.min(0, this.vy); }
    for (const k in this.fx) {
      if (k !== 'shield' && this.fx[k] > 0) {
        this.fx[k] = Math.max(0, this.fx[k] - dt);
        if (!this.fx[k]) this.emit('powerEnd', { kind: k });
      }
    }
    this.safe = Math.max(0, this.safe - dt);

    for (const p of this.pipes) if (p.amp) p.c = p.base + Math.sin(this.time * p.freq + p.phase) * p.amp;
    this.collect(w);
    this.checkPipes();
    if (this.alive && this.y < this.radius) this.hitGround();

    const cut = this.dist - P.behind;
    if (this.pipes.length && this.pipes[0].x < cut) this.pipes.shift();
    if (this.items.length && (this.items[0].gone || this.items[0].x < cut)) this.items = this.items.filter(i => !i.gone && i.x >= cut);
    this.spawn();
  }

  collect(w) {
    for (const it of this.items) {
      if (it.gone) continue;
      if (it.pipe) it.y = it.pipe.c;
      const dx = it.x - this.dist, dy = it.y - this.y, d = Math.hypot(dx, dy);
      if (it.type === 'coin' && this.fx.magnet > 0 && d < 6.5 && d > 0.01) {
        it.pipe = null;
        const pull = Math.min(d, 15 * w);
        it.x -= dx / d * pull;
        it.y -= dy / d * pull;
      }
      if (d > this.radius + (it.type === 'coin' ? 0.5 : 0.7)) continue;
      it.gone = true;
      if (it.type === 'coin') {
        this.coins += this.fly.coins;
        this.emit('coin', { n: this.fly.coins, x: it.x - this.dist, y: it.y });
      } else {
        this.fx[it.type] = F3.POWERS[it.type].time || 1;
        this.emit('power', { kind: it.type, x: it.x - this.dist, y: it.y });
      }
    }
  }

  touches(p) {
    const P = F3.PHYS, r = this.radius, top = p.c + p.gap / 2, bot = p.c - p.gap / 2;
    const hit = (half, y0, y1) => {
      const dx = Math.max(0, Math.abs(p.x - this.dist) - half);
      const dy = Math.max(0, y0 - this.y, this.y - y1);
      return dx * dx + dy * dy < r * r;
    };
    return hit(P.lipR, top, top + P.lipH) || hit(P.lipR, bot - P.lipH, bot)
      || hit(P.pipeR, top, Infinity) || hit(P.pipeR, -Infinity, bot);
  }

  checkPipes() {
    for (const p of this.pipes) {
      if (!p.broken && this.safe <= 0 && Math.abs(p.x - this.dist) < 1.6 && this.touches(p)) {
        if (this.mode.immortal) this.smash(p, 'bump');
        else if (this.fx.shield) { this.useShield(); this.smash(p, 'smash'); }
        else { this.die('pipe'); return; }
      }
      if (!p.passed && p.x <= this.dist) {
        p.passed = true;
        this.passed++;
        if (p.broken && this.mode.immortal) continue;
        const centred = !p.broken && Math.abs(this.y - p.c) < 0.5;
        this.combo = centred ? this.combo + 1 : 0;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        this.score += this.fx.double > 0 ? 2 : 1;
        this.bestScore = Math.max(this.bestScore, this.score);
        this.emit('score', { centred, combo: this.combo });
      }
    }
  }

  useShield() { this.fx.shield = 0; this.safe = 1; this.shieldUsed = true; }

  smash(p, type) {
    p.broken = true;
    if (type === 'bump') { this.score = 0; this.combo = 0; }
    this.emit(type, { x: p.x - this.dist, y: this.y });
  }

  hitGround() {
    if (this.mode.immortal || this.fx.shield || this.safe > 0) {
      if (this.mode.immortal) { this.score = 0; this.combo = 0; }
      else if (this.fx.shield) this.useShield();
      this.y = this.radius;
      this.vy = F3.PHYS.flap * 1.25;
      this.emit('bounce');
    } else this.die('ground');
  }

  die(cause) {
    this.alive = false;
    this.move = '';
    this.cause = cause;
    this.vy = cause === 'pipe' ? 5 : 0;
    this.emit('hit', { cause });
    if (cause === 'ground') { this.y = this.radius; this.landed = true; this.emit('land'); }
  }
};
