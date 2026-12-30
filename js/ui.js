/* Menus, HUD and notices. Talks to the game only through F3.game's methods. */
{
  const $ = id => document.getElementById(id);
  const coin = '<svg><use href="#i-coin"/></svg>';
  const num = n => Math.floor(n).toLocaleString('en');
  const flag = (el, on) => el.setAttribute('aria-pressed', String(on));
  let stack = [], browsing = '';

  const ui = F3.ui = {
    portraits: {},
    get top() { return stack[stack.length - 1]; },
    get openedAt() { return ui._at || 0; },

    /* Replace everything on screen, or stack one more sheet on top. */
    show(name) { for (const s of stack) $(s).hidden = true; stack = []; ui._at = performance.now(); if (name) ui.open(name); else document.activeElement?.blur(); },
    open(name) {
      if (ui.top) $(ui.top).hidden = true;
      stack.push(name); ui.reveal();
    },
    back() {
      if (stack.length < 2) return false;
      $(stack.pop()).hidden = true; ui.reveal(); return true;
    },
    reveal() {
      const el = $(ui.top);
      FILL[ui.top]?.(); ui.wallet(); el.hidden = false;
      el.querySelector('[data-focus]:not(:disabled)')?.focus({ preventScroll: true });
      F3.game.screenChanged(ui.top);
    },
    wallet() { for (const e of document.querySelectorAll('[data-coins]')) e.textContent = num(F3.store.data.coins); },

    hud(on) { $('hud').hidden = !on; },
    ready(on, zen, hold) {
      $('hud-ready').hidden = !on;
      $('ready-how').textContent = matchMedia('(pointer:coarse)').matches ? 'Tap anywhere to flap' : 'Press Space or click to flap'; if (hold) $('ready-how').textContent += `, hold to ${hold}`;
      if (on) { $('hud-note').textContent = ''; $('hud-powers').textContent = ''; ui.score(0); $('hud-coins').textContent = '0'; $('hud').classList.toggle('zen', !!zen); }
    },
    score(n, pop) { const e = $('hud-score'); e.textContent = n; if (pop) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } },
    coins(n) { $('hud-coins').textContent = n; },
    note(text) { const s = document.createElement('span'); s.textContent = text; $('hud-note').replaceChildren(s); },
    count(n) { const b = document.createElement('b'); b.textContent = n; $('hud-count').replaceChildren(...(n ? [b] : [])); },
    powers(fx) {
      const box = $('hud-powers');
      for (const k in fx) {
        let e = box.querySelector(`[data-k=${k}]`);
        if (!fx[k]) { e?.remove(); continue; }
        if (!e) { e = document.createElement('div'); e.dataset.k = k; e.textContent = F3.POWERS[k].name; e.style.setProperty('--c', F3.POWERS[k].color); e.append(document.createElement('i')); box.append(e); }
        e.lastChild.style.transform = `scaleX(${k === 'shield' ? 1 : fx[k] / F3.POWERS[k].time})`;
      }
    },
    flash() { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); },
    toast(text, icon = 'i-trophy') {
      const d = document.createElement('div'); d.innerHTML = `<svg><use href="#${icon}"/></svg>`; d.append(text);
      d.addEventListener('animationend', () => d.remove()); setTimeout(() => d.remove(), 4000);
      $('toasts').append(d); if ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    },
    muted(on) { document.body.classList.toggle('muted', on); },
    fps(n) { $('fps').textContent = `${n} fps`; },
    showFps(on) { $('fps').hidden = !on; },
    error(title, text) { $('boot').hidden = true; ui.hud(false); $('error-title').textContent = title; $('error-text').textContent = text; ui.show('error'); },

    results(r) {
      $('over-title').textContent = r.isBest ? 'New best!' : 'Game over';
      $('over-score').textContent = r.score; $('over-best').textContent = r.best;
      const m = F3.MEDALS.find(x => r.score >= x.min), el = $('over-medal');
      el.className = 'medal' + (m ? ` ${m.id} won` : ''); el.textContent = m ? m.name : 'No medal';
      const next = [...F3.MEDALS].reverse().find(x => r.score < x.min);
      $('over-info').textContent = `${F3.MODES[r.mode].name}. ${r.coins} ${r.coins === 1 ? 'coin' : 'coins'} collected.` + (next ? ` ${next.min - r.score} more for ${next.name.toLowerCase()}.` : '');
      ui.show('over');
    },

    init() {
      const s = () => F3.store.data;
      document.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        F3.audio.unlock();
        if (b.dataset.open) { F3.audio.play('open'); ui.open(b.dataset.open); }
        else if (b.dataset.act) { if (F3.game.act(b.dataset.act) !== false) { const say = { play: 'start', restart: 'start', menu: 'back', reload: '', back: '', resume: '', sound: '' }[b.dataset.act] ?? 'pick'; if (say) F3.audio.play(say); } }
      });
      $('hud-pause').onclick = () => F3.game.pause();
      $('hud-sound').onclick = e => { F3.game.act('sound'); e.currentTarget.blur(); };
      $('hud-camera').onclick = e => { F3.game.nextCamera(); e.currentTarget.blur(); };

      $('mode-list').innerHTML = Object.entries(F3.MODES).map(([id, m]) => `<button value="${id}">${m.name}<small></small><p>${m.blurb}</p></button>`).join('');
      $('world-list').innerHTML = `<button value="journey"><i class="all">${F3.THEME_ORDER.map(k => `<b data-thumb="${k}"></b>`).join('')}</i>Journey</button>` + F3.THEME_ORDER.map(k => `<button value="${k}"><i data-thumb="${k}"></i>${F3.THEMES[k].name}</button>`).join('');
      for (const e of document.querySelectorAll('[data-thumb]')) F3.assets.image('thumb_' + e.dataset.thumb).then(i => { e.style.backgroundImage = `url(${i.src})`; }).catch(() => {});
      const choose = (id, key, after) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; s()[key] = b.value; F3.store.save(); F3.audio.play('pick'); FILL.modes(); after?.(b.value); });
      choose('mode-list', 'mode'); choose('world-list', 'world', () => F3.game.previewWorld());

      $('bird-list').innerHTML = F3.BIRDS.map(b => `<button value="${b.id}"><img alt="" src="${ui.portraits[b.id] || ''}">${b.name}<small></small></button>`).join('');
      $('bird-list').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; browsing = b.value; F3.audio.play('flap', F3.BIRDS.find(x => x.id === browsing).flight.pitch); F3.game.previewBird(browsing); birds(); });
      $('bird-pick').onclick = () => {
        const d = s(), b = F3.BIRDS.find(x => x.id === browsing);
        if (!d.owned.includes(b.id)) {
          if (d.coins < b.cost) { F3.audio.play('deny'); return; }
          d.coins -= b.cost; d.owned.push(b.id); d.bird = b.id; F3.audio.play('unlock'); ui.toast(`${b.name} joined your flock`, 'i-coin'); F3.game.celebrate(); F3.game.trophies();
        } else if (d.bird === b.id) { F3.game.back(); return; } else { d.bird = b.id; F3.audio.play('pick'); }
        F3.store.save(); ui.wallet(); birds();
      };

      for (const k of ['music', 'sfx']) $('set-' + k).oninput = e => {
        const v = e.target.value / 100; s().settings[k] = v; e.target.style.setProperty('--v', e.target.value + '%'); F3.audio.volume(k, v); F3.store.save();
      };
      $('set-sfx').onchange = () => F3.audio.play('coin');
      for (const k of ['camera', 'quality']) $('set-' + k).onclick = e => { if (e.target.value) { s().settings[k] = e.target.value; F3.store.save(); F3.audio.play('pick'); F3.game.applySettings(true); FILL.settings(); } };
      for (const k of ['shake', 'fps']) $('set-' + k).onchange = e => { s().settings[k] = e.target.checked; F3.audio.play('pick'); F3.store.save(); F3.game.applySettings(); };
      $('set-reset').onclick = () => { F3.audio.play('open'); ui.open('erase'); };

      $('help-powers').innerHTML = Object.values(F3.POWERS).map(p => `<div><dt>${p.name}</dt><dd><i style="background:${p.color}"></i>${p.hint}${p.time ? `, ${p.time} s` : ''}</dd></div>`).join('');
      $('help-medals').innerHTML = [...F3.MEDALS].reverse().map(m => `<div><div class="medal ${m.id}">${m.min}</div>${m.name}</div>`).join('');
    },

    /* Arrow keys and gamepads walk through the visible buttons. */
    moveFocus(dir) {
      const el = ui.top && $(ui.top); if (!el) return;
      const list = [...el.querySelectorAll('button:not(:disabled),input')].filter(e => e.offsetParent), i = list.indexOf(document.activeElement);
      list[(i + dir + list.length) % list.length]?.focus(); F3.audio.play('move');
    },
    trapTab(e) {
      const el = ui.top && $(ui.top); if (!el) return;
      const list = [...el.querySelectorAll('button:not(:disabled),input')].filter(x => x.offsetParent), i = list.indexOf(document.activeElement);
      if (i < 0 || (e.shiftKey ? i === 0 : i === list.length - 1)) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0]?.focus(); }
    },
  };

  const birds = () => {
    const d = F3.store.data, b = F3.BIRDS.find(x => x.id === browsing), own = d.owned.includes(b.id), pick = $('bird-pick');
    for (const el of $('bird-list').children) {
      const x = F3.BIRDS.find(y => y.id === el.value); flag(el, x.id === browsing);
      el.querySelector('small').innerHTML = d.bird === x.id ? 'Flying now' : d.owned.includes(x.id) ? 'Owned' : coin + x.cost;
    }
    const style = document.createElement('b'); style.textContent = b.flight.style; $('bird-info').replaceChildren(style, b.flight.text);
    pick.disabled = !own && d.coins < b.cost;
    pick.textContent = d.bird === b.id ? 'Done' : own ? 'Select' : d.coins < b.cost ? `Need ${b.cost - d.coins} more` : `Buy for ${b.cost}`;
  };

  /* Refresh a screen from saved data each time it appears. */
  const FILL = {
    menu() {
      const d = F3.store.data, world = d.world === 'journey' ? 'Journey' : F3.THEMES[d.world].name;
      $('menu-mode').textContent = `${F3.MODES[d.mode].name}, ${world}`;
      $('menu-best').textContent = d.best[d.mode] ? `${d.mode === 'zen' ? 'Best streak' : 'Best score'} ${d.best[d.mode]}` : 'No flights yet';
    },
    modes() {
      const d = F3.store.data;
      for (const b of $('mode-list').children) { flag(b, b.value === d.mode); b.querySelector('small').textContent = `Best ${d.best[b.value]}`; }
      for (const b of $('world-list').children) flag(b, b.value === d.world);
    },
    birds() { browsing = F3.store.data.bird; birds(); },
    trophies() {
      const d = F3.store.data, st = d.stats, m = Math.floor(st.seconds / 60);
      $('trophy-list').innerHTML = F3.TROPHIES.map(t => {
        const got = d.trophies.includes(t.id);
        return `<div class="${got ? 'got' : ''}"><i><svg><use href="#${got ? 'i-trophy' : 'i-lock'}"/></svg></i><b>${t.name}</b><span>${t.text}</span><em>${got ? 'Won' : coin + t.pay}</em></div>`;
      }).join('');
      $('stats').innerHTML = [['Flights', num(st.flights)], ['Pipes passed', num(st.pipes)], ['Flaps', num(st.flaps)], ['Coins found', num(st.coins)], ['Time in the air', m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    },
    settings() {
      const a = F3.store.data.settings;
      for (const k of ['music', 'sfx']) { const e = $('set-' + k); e.value = Math.round(a[k] * 100); e.style.setProperty('--v', e.value + '%'); }
      for (const k of ['camera', 'quality']) for (const b of $('set-' + k).children) flag(b, b.value === a[k]);
      $('set-shake').checked = a.shake; $('set-fps').checked = a.fps;
    },
  };
}
