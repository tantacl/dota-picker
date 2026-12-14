(() => {
  'use strict';

  const CDN = 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/';
  const imgCrop = k => `${CDN}crops/${k}.png`;   // 844x532, used for results
  const imgWide = k => `${CDN}${k}.png`;         // 256x144 fallback
  const imgIcon = k => `${CDN}icons/${k}.png`;   // small icon

  const ROLES = ['Carry', 'Support', 'Nuker', 'Disabler', 'Durable', 'Escape', 'Pusher', 'Initiator'];
  const POSITIONS = [
    { name: 'Safe Lane', n: 1 },
    { name: 'Mid', n: 2 },
    { name: 'Off Lane', n: 3 },
    { name: 'Roaming Support', n: 4 },
    { name: 'Hard Support', n: 5 },
  ];
  const ATTR = { str: 'Strength', agi: 'Agility', int: 'Intelligence', all: 'Universal' };
  const MAX_COUNT = 30;
  const MAX_WEIGHT = 100;
  const STORE = 'dotaPicker.v1';

  const HEROES = window.HEROES;
  const byKey = Object.fromEntries(HEROES.map(h => [h.key, h]));

  // ---------- State ----------
  const state = {
    count: 3,
    roleMins: ROLES.map(() => 0),
    positions: [],          // indices into POSITIONS
    posThreshold: 3,
    weights: {},            // key -> weight (missing = 1)
    suspense: true,
    myPickCount: 2,         // 1-5 slots for heroes you choose yourself
    myPicks: [null, null, null, null, null],
  };

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || '{}');
      if (Number.isInteger(s.count)) state.count = clamp(s.count, 1, MAX_COUNT);
      if (Array.isArray(s.roleMins) && s.roleMins.length === ROLES.length) state.roleMins = s.roleMins.map(v => clamp(+v || 0, 0, 5));
      if (Array.isArray(s.positions)) state.positions = s.positions.filter(i => POSITIONS[i]);
      if (s.posThreshold) state.posThreshold = clamp(+s.posThreshold, 1, 5);
      if (s.weights && typeof s.weights === 'object') {
        for (const [k, v] of Object.entries(s.weights)) if (byKey[k] && Number.isFinite(+v)) state.weights[k] = clamp(+v, 0, MAX_WEIGHT);
      }
      if (typeof s.suspense === 'boolean') state.suspense = s.suspense;
      if (Number.isInteger(s.myPickCount)) state.myPickCount = clamp(s.myPickCount, 1, 5);
      if (Array.isArray(s.myPicks)) state.myPicks = [0, 1, 2, 3, 4].map(i => (byKey[s.myPicks[i]] ? s.myPicks[i] : null));
    } catch { /* ignore bad storage */ }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* ignore */ }
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const weightOf = h => (h.key in state.weights ? state.weights[h.key] : 1);
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Filtering ----------
  function activeRoleFilters() {
    return state.roleMins.map((m, i) => ({ i, m })).filter(f => f.m > 0);
  }

  // Returns { ok, misses: [text], shortfall: number }
  function evaluate(h) {
    const misses = [];
    let shortfall = 0;
    for (const { i, m } of activeRoleFilters()) {
      if (h.roles[i] < m) {
        misses.push(`${ROLES[i]} ${h.roles[i]} (needs ${m})`);
        shortfall += m - h.roles[i];
      }
    }
    if (state.positions.length) {
      const best = Math.max(...state.positions.map(p => h.pos[p]));
      if (best < state.posThreshold) {
        misses.push(`No selected position at ${state.posThreshold}+`);
        shortfall += state.posThreshold - best;
      }
    }
    return { ok: misses.length === 0, misses, shortfall };
  }

  function pools() {
    const weighted = HEROES.filter(h => weightOf(h) > 0);
    const eligible = weighted.filter(h => evaluate(h).ok);
    return { weighted, eligible };
  }

  // ---------- Rolling ----------
  // Rolls use a seeded generator (mulberry32). Shuffle Heroes reseeds it.
  const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
  let seed = freshSeed();
  function rand() {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function weightedPick(list) {
    const total = list.reduce((s, h) => s + weightOf(h), 0);
    let r = rand() * total;
    for (const h of list) {
      r -= weightOf(h);
      if (r < 0) return h;
    }
    return list[list.length - 1];
  }

  function roll(n) {
    const { weighted, eligible } = pools();
    const picks = [];
    const left = eligible.slice();
    while (picks.length < n && left.length) {
      const h = weightedPick(left);
      left.splice(left.indexOf(h), 1);
      picks.push({ hero: h, ok: true, misses: [] });
    }
    const matched = picks.length;
    // Not enough heroes match: fill with the closest non-matching heroes (smallest shortfall first).
    if (picks.length < n) {
      const rest = weighted.filter(h => !eligible.includes(h)).map(h => ({ h, ev: evaluate(h) }));
      while (picks.length < n && rest.length) {
        const minShort = Math.min(...rest.map(r => r.ev.shortfall));
        const group = rest.filter(r => r.ev.shortfall === minShort);
        const h = weightedPick(group.map(r => r.h));
        const idx = rest.findIndex(r => r.h === h);
        picks.push({ hero: h, ok: false, misses: rest[idx].ev.misses });
        rest.splice(idx, 1);
      }
    }
    return { picks, matched, eligible: eligible.length, weighted: weighted.length };
  }

  // ---------- Sidebar UI ----------
  function renderRoleFilters() {
    const wrap = $('roleFilters');
    wrap.innerHTML = ROLES.map((r, i) => `
      <div class="role-row" data-i="${i}">
        <span class="rname">${r}</span>
        <span class="stars" role="radiogroup" aria-label="${r} minimum">
          ${[1, 2, 3, 4, 5].map(s => `<button class="star" data-s="${s}" aria-label="${r} at least ${s}" title="${r} ${s}+">★</button>`).join('')}
        </span>
        <span class="rval"></span>
      </div>`).join('');
    wrap.addEventListener('click', e => {
      const b = e.target.closest('.star');
      if (!b) return;
      const i = +b.closest('.role-row').dataset.i;
      const s = +b.dataset.s;
      state.roleMins[i] = state.roleMins[i] === s ? 0 : s;
      changed();
    });
  }
  function syncRoleFilters() {
    document.querySelectorAll('.role-row').forEach(row => {
      const m = state.roleMins[+row.dataset.i];
      row.classList.toggle('active', m > 0);
      row.querySelector('.rval').textContent = m ? `${m}+` : 'Any';
      row.querySelectorAll('.star').forEach(st => {
        st.classList.toggle('on', +st.dataset.s <= m);
        st.setAttribute('aria-pressed', String(+st.dataset.s === m));
      });
    });
  }

  function renderPosFilters() {
    const wrap = $('posFilters');
    wrap.innerHTML = POSITIONS.map((p, i) =>
      `<button class="chip" data-i="${i}" aria-pressed="false"><span class="pn">${p.n}</span>${p.name}</button>`).join('');
    wrap.addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (!b) return;
      const i = +b.dataset.i;
      state.positions = state.positions.includes(i) ? state.positions.filter(x => x !== i) : [...state.positions, i].sort();
      changed();
    });
  }
  function syncPosFilters() {
    document.querySelectorAll('#posFilters .chip').forEach(c => {
      const on = state.positions.includes(+c.dataset.i);
      c.classList.toggle('on', on);
      c.setAttribute('aria-pressed', String(on));
    });
    $('posThreshold').value = String(state.posThreshold);
  }

  function syncPool() {
    const { eligible, weighted } = pools();
    const el = $('poolInfo');
    const short = eligible.length < state.count;
    el.classList.toggle('warn', short);
    const filtering = activeRoleFilters().length || state.positions.length;
    el.innerHTML = filtering
      ? `<strong>${eligible.length}</strong> of ${weighted.length} heroes match your filters${short ? ' — extras will be shown in orange' : ''}`
      : `<strong>${weighted.length}</strong> heroes in the pool`;

    const nFilters = activeRoleFilters().length + (state.positions.length ? 1 : 0);
    $('filterBadge').hidden = !nFilters;
    $('filterBadge').textContent = nFilters;

    const changedW = HEROES.filter(h => weightOf(h) !== 1);
    const zero = changedW.filter(h => weightOf(h) === 0).length;
    $('weightSummary').textContent = changedW.length
      ? `${changedW.length} changed${zero ? `, ${zero} excluded` : ''}`
      : 'All equal';
  }

  function changed() {
    save();
    syncRoleFilters();
    syncPosFilters();
    syncPool();
    $('count').value = state.count;
    renderMySlots();
    if ($('weightsDialog').open) renderWeights();
  }

  // ---------- Results ----------
  const pips = v => `<span class="pips">${[1, 2, 3, 4, 5].map(i => `<b class="${i <= v ? 'f' : ''}"></b>`).join('')}</span>`;

  function cardHTML(pick, ctx) {
    const h = pick.hero;
    const roleRows = ROLES.map((r, i) => {
      const min = ctx.roleMins[i];
      const cls = min ? (h.roles[i] >= min ? 'hl' : 'miss') : '';
      return `<div class="stat ${cls}" title="${r}: ${h.roles[i]}/5${min ? ` (filter ${min}+)` : ''}"><span>${r}</span>${pips(h.roles[i])}</div>`;
    }).join('');
    const posIdx = ctx.positions.length ? ctx.positions : POSITIONS.map((_, i) => i);
    // "Either" logic: a hero passes if any selected position meets the threshold.
    const posPass = ctx.positions.some(i => h.pos[i] >= ctx.posThreshold);
    const posRows = posIdx.map(i => {
      const p = POSITIONS[i];
      const sel = ctx.positions.length > 0;
      const cls = !sel ? '' : !posPass ? 'miss' : h.pos[i] >= ctx.posThreshold ? 'hl' : '';
      return `<div class="stat ${cls}" title="${p.name}: ${h.pos[i]}/5"><span>${p.n} · ${p.name}</span>${pips(h.pos[i])}</div>`;
    }).join('');
    return `
      <div class="portrait">
        <img class="hero-img" src="${imgCrop(h.key)}" alt="${esc(h.name)}" onerror="this.onerror=null;this.src='${imgWide(h.key)}'">
        ${pick.mine ? '<span class="minetag">Your Pick</span>' : pick.ok ? '' : '<span class="offtag">Doesn\'t match filters</span>'}
        <div class="nameplate">
          <span class="hname">${esc(h.name)}</span>
          <span class="attr ${h.attr}"><i></i>${ATTR[h.attr]} · ${h.attack === 'melee' ? 'Melee' : 'Ranged'}</span>
        </div>
      </div>
      <div class="stats">
        ${pick.ok || pick.mine ? '' : `<div class="misses">Missed: ${pick.misses.map(esc).join(', ')}</div>`}
        <div>
          <div class="stat-title">Hero Roles</div>
          <div class="stat-grid">${roleRows}</div>
        </div>
        <div>
          <div class="stat-title">${ctx.positions.length ? 'Selected Positions' : 'Ranked Positions'}</div>
          <div class="stat-grid pos">${posRows}</div>
        </div>
      </div>`;
  }

  function showNotice(res, n) {
    const el = $('notice');
    let msg = '';
    if (res.picks.length < n) {
      msg = res.weighted === 1
        ? 'Only 1 hero has a weight above 0, so only 1 could be rolled.'
        : `Only ${res.weighted} heroes have a weight above 0, so only ${res.picks.length} could be rolled.`;
      if (res.matched < res.picks.length) msg += ` ${res.matched} of them match your filters; the rest are highlighted in orange.`;
    } else if (res.matched < n) {
      msg = res.matched === 0
        ? `No heroes match all of your filters. Showing the ${n} closest heroes, highlighted in orange.`
        : `Only ${res.matched} hero${res.matched === 1 ? '' : 'es'} match${res.matched === 1 ? 'es' : ''} all of your filters. The other ${n - res.matched} are the closest matches, highlighted in orange.`;
    }
    el.hidden = !msg;
    el.textContent = msg;
  }

  let rolling = false;

  function preload(src) {
    return new Promise(resolve => {
      const im = new Image();
      im.onload = im.onerror = () => resolve();
      im.src = src;
    });
  }

  async function doRoll() {
    if (rolling) return;
    const n = clamp(parseInt($('count').value, 10) || 1, 1, MAX_COUNT);
    state.count = n; save(); $('count').value = n;

    const res = roll(n);
    const ctx = { roleMins: state.roleMins.slice(), positions: state.positions.slice(), posThreshold: state.posThreshold };
    // Your own picks: added after the rolls, never removed from the roll pool, so repeats are possible.
    const mine = state.myPicks.slice(0, state.myPickCount).filter(Boolean)
      .map(k => ({ hero: byKey[k], ok: true, mine: true, misses: [] }));
    const results = $('results');
    const np = res.picks.length + mine.length;
    results.className = 'results' + (np === 1 ? ' n1' : np <= 3 ? ' few' : '');
    results.style.setProperty('--cols', np);
    $('notice').hidden = true;

    const mineCard = p => {
      const c = document.createElement('article');
      c.className = 'card mine revealed';
      c.innerHTML = cardHTML(p, ctx);
      return c;
    };

    if (!res.picks.length) {
      results.innerHTML = '';
      if (mine.length) mine.forEach(p => results.appendChild(mineCard(p)));
      const note = $('notice');
      note.hidden = false;
      note.textContent = 'No heroes can be rolled: every hero has a weight of 0. Open Customize the Weights to add some back.';
      return;
    }

    // Start loading the result images right away so they are ready at reveal.
    res.picks.forEach(p => preload(imgCrop(p.hero.key)));

    if (!state.suspense) {
      results.innerHTML = '';
      res.picks.forEach(p => {
        const c = document.createElement('article');
        c.className = 'card' + (p.ok ? '' : ' off');
        c.innerHTML = cardHTML(p, ctx);
        results.appendChild(c);
      });
      mine.forEach(p => results.appendChild(mineCard(p)));
      showNotice(res, n);
      return;
    }

    rolling = true;
    const btn = $('rollBtn');
    btn.disabled = true;
    btn.classList.add('rolling');
    btn.querySelector('span').textContent = 'Rolling…';

    // Build spinning slots.
    results.innerHTML = '<div class="progress"><i></i></div>';
    const cards = res.picks.map(() => {
      const c = document.createElement('article');
      c.className = 'card spinning';
      c.innerHTML = `<div class="portrait"><div class="slot"><img alt=""><span></span></div></div>
        <div class="stats"><div class="skeleton" style="width:60%"></div><div class="skeleton"></div><div class="skeleton" style="width:80%"></div></div>`;
      results.appendChild(c);
      return c;
    });
    mine.forEach(p => results.appendChild(mineCard(p)));
    const bar = results.querySelector('.progress i');

    // Timing: all slots spin, then lock one after another. Last lock at ~2.6s (under 3s total).
    const START = performance.now();
    const TOTAL = 2600;
    const FIRST = res.picks.length === 1 ? TOTAL : 1300;
    const lockAt = res.picks.map((_, i) => res.picks.length === 1 ? TOTAL : FIRST + (TOTAL - FIRST) * (i / (res.picks.length - 1)));
    const locked = res.picks.map(() => false);
    const nextSwap = res.picks.map(() => 0);
    const pool = HEROES;

    await new Promise(resolve => {
      function frame(now) {
        const t = now - START;
        bar.style.width = Math.min(100, (t / TOTAL) * 100) + '%';
        cards.forEach((c, i) => {
          if (locked[i]) return;
          if (t >= lockAt[i]) {
            locked[i] = true;
            const p = res.picks[i];
            c.className = 'card revealed' + (p.ok ? '' : ' off');
            c.innerHTML = cardHTML(p, ctx);
            return;
          }
          // Slow down as the lock approaches.
          const remain = lockAt[i] - t;
          const interval = remain > 900 ? 55 : remain > 450 ? 100 : remain > 200 ? 170 : 240;
          if (t >= nextSwap[i]) {
            nextSwap[i] = t + interval;
            const h = pool[(Math.random() * pool.length) | 0];
            const im = c.querySelector('.slot img');
            im.src = imgIcon(h.key);
            c.querySelector('.slot span').textContent = h.name;
          }
        });
        if (locked.every(Boolean)) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });

    results.querySelector('.progress')?.remove();
    showNotice(res, n);
    btn.disabled = false;
    btn.classList.remove('rolling');
    btn.querySelector('span').textContent = 'Roll the Heroes';
    rolling = false;
  }

  // ---------- Your Picks ----------
  let chooseSlot = 0;
  function renderMySlots() {
    $('myCount').textContent = state.myPickCount;
    $('mySlots').innerHTML = state.myPicks.slice(0, state.myPickCount).map((k, i) => {
      const h = k && byKey[k];
      return `<div class="myslot${h ? ' filled' : ''}" data-i="${i}">
        <button class="pickbtn" aria-label="${h ? `Change ${esc(h.name)}` : 'Choose a hero'}">
          ${h ? `<img src="${imgIcon(h.key)}" alt=""><span>${esc(h.name)}</span>` : '<span class="ph">+ Choose a Hero</span>'}
        </button>
        ${h ? `<button class="clear" aria-label="Remove ${esc(h.name)}" title="Remove">✕</button>` : ''}
      </div>`;
    }).join('');
  }
  function renderChoose() {
    const q = $('chooseSearch').value.trim().toLowerCase();
    $('chooseList').innerHTML = HEROES.filter(h => !q || h.name.toLowerCase().includes(q))
      .map(h => `<button data-k="${h.key}"><img src="${imgIcon(h.key)}" alt="" loading="lazy">${esc(h.name)}</button>`).join('')
      || '<p class="muted">No heroes found.</p>';
  }

  // ---------- Weights dialog ----------
  function renderWeights() {
    const q = $('weightSearch').value.trim().toLowerCase();
    const onlyMatching = $('weightOnlyMatching').checked;
    const onlyChanged = $('weightOnlyChanged').checked;
    const { eligible } = pools();
    const eligibleSet = new Set(eligible);
    const total = eligible.reduce((s, h) => s + weightOf(h), 0);
    const shown = HEROES.filter(h =>
      (!q || h.name.toLowerCase().includes(q)) &&
      (!onlyMatching || evaluate(h).ok) &&
      (!onlyChanged || weightOf(h) !== 1));
    $('weightList').innerHTML = shown.map(h => {
      const w = weightOf(h);
      const chance = eligibleSet.has(h) && total ? (w / total) * 100 : 0;
      const chanceText = evaluate(h).ok ? `${chance < 0.1 && chance > 0 ? '<0.1' : chance.toFixed(1)}% chance` : 'Filtered out';
      return `<div class="wrow${w !== 1 ? ' changed' : ''}${w === 0 ? ' zero' : ''}" data-k="${h.key}">
        <img src="${imgIcon(h.key)}" alt="" loading="lazy">
        <div><div class="wname">${esc(h.name)}</div><div class="wchance">${chanceText}</div></div>
        <div class="wctl">
          <button data-d="-1" aria-label="Lower ${esc(h.name)} weight">−</button>
          <input type="number" min="0" max="${MAX_WEIGHT}" step="0.5" value="${w}" aria-label="${esc(h.name)} weight">
          <button data-d="1" aria-label="Raise ${esc(h.name)} weight">+</button>
        </div>
      </div>`;
    }).join('') || '<p class="muted">No heroes to show.</p>';
    $('weightList').dataset.shown = shown.map(h => h.key).join(',');
  }
  function setWeight(k, v) {
    v = clamp(Math.round((+v || 0) * 2) / 2, 0, MAX_WEIGHT);
    if (v === 1) delete state.weights[k]; else state.weights[k] = v;
  }
  function shownKeys() { return ($('weightList').dataset.shown || '').split(',').filter(Boolean); }

  // ---------- Wire up ----------
  function init() {
    load();
    renderRoleFilters();
    renderPosFilters();
    $('suspense').checked = state.suspense;
    changed();

    $('posThreshold').addEventListener('change', e => { state.posThreshold = +e.target.value; changed(); });
    $('clearFilters').addEventListener('click', () => {
      state.roleMins = ROLES.map(() => 0); state.positions = []; changed();
    });
    $('suspense').addEventListener('change', e => { state.suspense = e.target.checked; save(); });

    const setCount = v => { state.count = clamp(v, 1, MAX_COUNT); changed(); };
    $('countMinus').addEventListener('click', () => setCount(state.count - 1));
    $('countPlus').addEventListener('click', () => setCount(state.count + 1));
    $('count').addEventListener('change', e => setCount(parseInt(e.target.value, 10) || 1));

    $('rollBtn').addEventListener('click', doRoll);
    let shufTimer = 0;
    $('shuffleBtn').addEventListener('click', () => {
      seed = freshSeed();
      const b = $('shuffleBtn');
      b.classList.remove('done'); void b.offsetWidth; b.classList.add('done');
      b.querySelector('span').textContent = 'Shuffled!';
      // Burst of random hero icons flying out of the button.
      for (let i = 0; i < 6; i++) {
        const h = HEROES[(Math.random() * HEROES.length) | 0];
        const im = document.createElement('img');
        im.className = 'burst'; im.src = imgIcon(h.key); im.alt = '';
        const a = (i / 6) * Math.PI * 2 + Math.random() * 0.6;
        im.style.setProperty('--dx', Math.cos(a) * 70 + 'px');
        im.style.setProperty('--dy', Math.sin(a) * 45 + 'px');
        b.appendChild(im);
        setTimeout(() => im.remove(), 750);
      }
      clearTimeout(shufTimer);
      shufTimer = setTimeout(() => { b.classList.remove('done'); b.querySelector('span').textContent = 'Shuffle Heroes'; }, 1200);
    });
    document.addEventListener('keydown', e => {
      if ($('weightsDialog').open || $('chooseDialog').open) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (['input', 'select', 'textarea', 'button'].includes(tag)) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); doRoll(); }
    });

    $('filtersToggle').addEventListener('click', () => {
      const open = $('sidebar').classList.toggle('open');
      $('filtersToggle').setAttribute('aria-expanded', String(open));
    });

    // Your Picks
    const setMyCount = v => { state.myPickCount = clamp(v, 1, 5); changed(); };
    $('myMinus').addEventListener('click', () => setMyCount(state.myPickCount - 1));
    $('myPlus').addEventListener('click', () => setMyCount(state.myPickCount + 1));
    const choose = $('chooseDialog');
    $('mySlots').addEventListener('click', e => {
      const slot = e.target.closest('.myslot');
      if (!slot) return;
      const i = +slot.dataset.i;
      if (e.target.closest('.clear')) { state.myPicks[i] = null; changed(); return; }
      chooseSlot = i;
      $('chooseSearch').value = '';
      renderChoose();
      choose.showModal();
      $('chooseSearch').focus();
    });
    $('chooseSearch').addEventListener('input', renderChoose);
    $('chooseSearch').addEventListener('keydown', e => {
      if (e.key === 'Enter') { const b = $('chooseList').querySelector('button'); if (b) b.click(); }
    });
    $('chooseList').addEventListener('click', e => {
      const b = e.target.closest('button[data-k]');
      if (!b) return;
      state.myPicks[chooseSlot] = b.dataset.k;
      choose.close();
      changed();
    });
    $('closeChoose').addEventListener('click', () => choose.close());
    choose.addEventListener('click', e => { if (e.target === choose) choose.close(); });

    // Weights dialog
    const dlg = $('weightsDialog');
    $('openWeights').addEventListener('click', () => { renderWeights(); dlg.showModal(); });
    $('closeWeights').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    ['weightSearch', 'weightOnlyMatching', 'weightOnlyChanged'].forEach(id => $(id).addEventListener('input', renderWeights));
    $('weightList').addEventListener('click', e => {
      const b = e.target.closest('button[data-d]');
      if (!b) return;
      const k = b.closest('.wrow').dataset.k;
      const cur = weightOf(byKey[k]);
      const d = +b.dataset.d;
      setWeight(k, cur + (cur < 1 || (cur === 1 && d < 0) ? 0.5 * d : d));
      changed();
    });
    $('weightList').addEventListener('change', e => {
      if (e.target.matches('input')) { setWeight(e.target.closest('.wrow').dataset.k, e.target.value); changed(); }
    });
    $('weightsReset').addEventListener('click', () => { state.weights = {}; changed(); });
    $('weightsZero').addEventListener('click', () => { HEROES.forEach(h => setWeight(h.key, 0)); changed(); });
    $('weightsShownOne').addEventListener('click', () => { shownKeys().forEach(k => setWeight(k, 1)); changed(); });
    $('weightsShownZero').addEventListener('click', () => { shownKeys().forEach(k => setWeight(k, 0)); changed(); });

    // Preload the small icons used by the spin animation once the page is idle.
    const warm = () => HEROES.forEach(h => { const im = new Image(); im.src = imgIcon(h.key); });
    ('requestIdleCallback' in window) ? requestIdleCallback(warm) : setTimeout(warm, 1500);

    // Installable app
    let deferred = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
    $('installBtn').addEventListener('click', async () => {
      if (!deferred) return;
      deferred.prompt();
      await deferred.userChoice;
      deferred = null; $('installBtn').hidden = true;
    });
    window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  init();
})();
