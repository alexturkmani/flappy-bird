/* Progress on this device. Anything missing or damaged falls back to a default. */
{
  const KEY = 'flappy3d.v1'; // from the game's first name; kept so nobody loses progress
  const fresh = () => ({
    coins: 0, bird: 'sunny', owned: ['sunny'], mode: 'classic', world: 'journey', trophies: [],
    best: { classic: 0, adventure: 0, expert: 0, zen: 0 },
    stats: { flights: 0, pipes: 0, coins: 0, flaps: 0, seconds: 0 },
    settings: { music: 0.5, sfx: 0.8, camera: 'cine', quality: 'auto', shake: true, fps: false, muted: false },
  });

  const clean = raw => {
    const s = fresh();
    if (!raw || typeof raw !== 'object') return s;
    const count = v => (Number.isFinite(v) && v > 0 ? v : 0);
    const oneOf = (v, list, d) => (list.includes(v) ? v : d);
    const ids = F3.BIRDS.map(b => b.id);
    s.coins = Math.floor(count(raw.coins));
    if (Array.isArray(raw.owned)) s.owned = ids.filter(id => id === 'sunny' || raw.owned.includes(id));
    s.bird = oneOf(raw.bird, s.owned, 'sunny');
    s.mode = oneOf(raw.mode, Object.keys(F3.MODES), 'classic');
    s.world = oneOf(raw.world, ['journey', ...F3.THEME_ORDER], 'journey');
    if (Array.isArray(raw.trophies)) s.trophies = F3.TROPHIES.map(t => t.id).filter(id => raw.trophies.includes(id));
    for (const k in s.best) s.best[k] = Math.floor(count(raw.best?.[k]));
    for (const k in s.stats) s.stats[k] = count(raw.stats?.[k]);
    const a = raw.settings || {}, b = s.settings;
    for (const k of ['music', 'sfx']) if (Number.isFinite(a[k])) b[k] = Math.min(1, Math.max(0, a[k]));
    b.camera = oneOf(a.camera, ['cine', 'side', 'chase'], b.camera);
    b.quality = oneOf(a.quality, ['auto', 'high', 'mid', 'low'], b.quality);
    for (const k of ['shake', 'fps', 'muted']) if (typeof a[k] === 'boolean') b[k] = a[k];
    return s;
  };

  F3.store = {
    data: fresh(),
    load() {
      let raw = null;
      try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or damaged */ }
      this.data = clean(raw);
      if (!raw && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) this.data.settings.shake = false;
      return this.data;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* play on without saving */ } },
    reset() { const keep = this.data.settings; this.data = fresh(); this.data.settings = keep; this.save(); return this.data; },
    clean,
  };
}
