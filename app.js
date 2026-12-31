(() => {
  'use strict';

  const CDN = 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/';
  const imgCrop = k => `${CDN}crops/${k}.png`;   // 844x532, used for results
  const imgWide = k => `${CDN}${k}.png`;         // 256x144 fallback
  const imgIcon = k => `${CDN}icons/${k}.png`;   // small icon

  const ROLES = ['Carry', 'Support', 'Nuker', 'Disabler', 'Durable', 'Escape', 'Pusher', 'Initiator'];
  const POSITIONS = [
    { name: 'Safe Lane', short: 'Safe', n: 1 },
    { name: 'Mid', short: 'Mid', n: 2 },
    { name: 'Off Lane', short: 'Off', n: 3 },
    { name: 'Roaming Support', short: 'Roam', n: 4 },
    { name: 'Hard Support', short: 'Hard', n: 5 },
  ];
  const ATTR = { str: 'Strength', agi: 'Agility', int: 'Intelligence', all: 'Universal' };
  const MAX_COUNT = 30;
  const MAX_WEIGHT = 100;
  const STORE = 'dotaPicker.v1';

  const HEROES = window.HEROES;
  const byKey = Object.fromEntries(HEROES.map(h => [h.key, h]));

  // Common nicknames for hero search. Initials (e.g. "kotl", "pa", "am") are added automatically.
  const NICK = {
    abaddon: 'aba', alchemist: 'alch gg', ancient_apparition: 'aa', antimage: 'am magina', arc_warden: 'arc zet',
    axe: 'mogul', bane: 'atropos', batrider: 'bat', beastmaster: 'bm beast rexxar', bex: 'bex bogg', bloodseeker: 'bs blood seeker strygwyr',
    bounty_hunter: 'bh gondar', brewmaster: 'brew panda', bristleback: 'bb bristle', broodmother: 'brood spider',
    centaur: 'cent cw', chaos_knight: 'ck', clinkz: 'bone', rattletrap: 'clock cw rattletrap', crystal_maiden: 'cm rylai',
    dark_seer: 'ds', dark_willow: 'dw willow', dawnbreaker: 'db valora', death_prophet: 'dp krobelus', disruptor: 'disr thrall',
    doom_bringer: 'doom', dragon_knight: 'dk davion', drow_ranger: 'drow traxex', earth_spirit: 'es kaolin',
    earthshaker: 'es shaker raigor', elder_titan: 'et', ember_spirit: 'ember xin', enchantress: 'ench', enigma: 'nigma',
    faceless_void: 'fv void fvoid', grimstroke: 'grim', gyrocopter: 'gyro', hoodwink: 'hood squirrel', huskar: 'husk',
    invoker: 'voker kael carl', wisp: 'io wisp', jakiro: 'jak thd', juggernaut: 'jugg jug yurnero', keeper_of_the_light: 'kotl keeper ezalor',
    kunkka: 'kunk admiral', largo: 'frog', legion_commander: 'lc legion', leshrac: 'lesh', life_stealer: 'ls naix lifestealer',
    lone_druid: 'ld sylla', lycan: 'wolf', magnataur: 'mag magnus', medusa: 'dusa', mirana: 'potm mira', monkey_king: 'mk wukong',
    morphling: 'morph', naga_siren: 'naga', furion: 'np prophet furion', necrolyte: 'necro', night_stalker: 'ns balanar',
    nyx_assassin: 'nyx', ogre_magi: 'ogre om', omniknight: 'omni', obsidian_destroyer: 'od outworld harbinger',
    pangolier: 'pango', phantom_assassin: 'pa mortred', phantom_lancer: 'pl azwraith', phoenix: 'phoe', primal_beast: 'pb primal',
    pudge: 'butcher', queenofpain: 'qop akasha', ringmaster: 'ring clown', rubick: 'rubi', sand_king: 'sk sandking',
    shadow_demon: 'sd', nevermore: 'sf nevermore', shadow_shaman: 'shaman rhasta', silencer: 'sil nortrom',
    skywrath_mage: 'sky skywrath dragonus', slardar: 'slar', snapfire: 'snap beatrix', sniper: 'kardel', spectre: 'spec mercurial',
    spirit_breaker: 'sb bara barathrum', storm_spirit: 'storm ss raijin', templar_assassin: 'ta lanaya', terrorblade: 'tb',
    tidehunter: 'tide leviathan', shredder: 'timber timbersaw rizzrack', tinker: 'boush', treant: 'tree rooftrellen',
    troll_warlord: 'troll', tusk: 'ymir', abyssal_underlord: 'ul underlord pitlord', undying: 'dirge', vengefulspirit: 'venge vs',
    venomancer: 'veno', void_spirit: 'vs inai', warlock: 'wl demnok', weaver: 'skitskurr', windrunner: 'wr windranger windrunner lyralei',
    winter_wyvern: 'ww wyvern', witch_doctor: 'wd', skeleton_king: 'wk ostarion', zuus: 'zeus zuus',
  };
  const ALIASES = Object.fromEntries(HEROES.map(h => {
    const words = h.name.toLowerCase().replace(/&/g, ' ').split(/[\s-]+/).filter(Boolean);
    const list = (NICK[h.key] || '').split(' ').filter(Boolean);
    if (words.length > 1) list.push(words.map(w => w[0]).join(''));
    return [h.key, list];
  }));
  const norm = s => s.toLowerCase().replace(/[^a-z0-9& ]/g, '');
  // Search by name ("keeper"), nickname ("kotl") or initials ("pa"). Higher score = better match; 0 = no match.
  function heroScore(h, q) {
    q = norm(q).trim();
    if (!q) return 1;
    const name = norm(h.name);
    const al = ALIASES[h.key];
    if (al.includes(q)) return 5;
    if (name.startsWith(q)) return 4;
    if (name.split(/[ &]+/).some(w => w.startsWith(q))) return 3;
    if (q.length >= 2 && al.some(a => a.startsWith(q))) return 2;
    if (q.length >= 3 && (name.includes(q) || name.replace(/ /g, '').includes(q.replace(/ /g, '')))) return 1;
    return 0;
  }
  const searchHeroes = q => HEROES.map(h => ({ h, s: heroScore(h, q) })).filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || a.h.name.localeCompare(b.h.name)).map(x => x.h);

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
    team: [null, null, null, null],   // Draft Helper: your 4 teammates
    enemy: [null, null, null, null, null],   // Draft Helper: the other team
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
      // The Draft Helper itself starts empty; the latest roll keeps its own teammates and enemies (see lastRoll).
      const g = cleanGame(s.game); if (g) state.game = g;
      if (s.lastRoll) state.lastRoll = s.lastRoll;
      if (Array.isArray(s.gameUndo)) state.gameUndo = s.gameUndo.filter(u => u && u.game && Array.isArray(u.keys) && u.weights).slice(0, 5);
      if (Array.isArray(s.myPicks)) state.myPicks = [0, 1, 2, 3, 4].map(i => (byKey[s.myPicks[i]] ? s.myPicks[i] : null));
    } catch { /* ignore bad storage */ }
  }
  // A saved or synced mini-game state, checked; null if it's missing or from an older model.
  function cleanGame(g) {
    if (!g || !Array.isArray(g.theta) || g.theta.length !== NFEAT || !g.h || typeof g.h !== 'object') return null;
    return { theta: g.theta.map(v => +v || 0), h: Object.fromEntries(Object.entries(g.h).filter(([k, x]) => byKey[k] && x && Number.isFinite(x.b))),
      recent: (Array.isArray(g.recent) ? g.recent : []).filter(k => byKey[k]), rounds: +g.rounds || 0 };
  }
  function save() {
    if (history.length) state.lastRoll = packRoll(history[0]);
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* ignore */ }
    syncNoteChange();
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
    if ($('weightsDialog').open) updateWeightRows();
  }

  // ---------- Results ----------
  const pips = v => `<span class="pips">${[1, 2, 3, 4, 5].map(i => `<b class="${i <= v ? 'f' : ''}"></b>`).join('')}</span>`;

  function cardHTML(pick, ctx) {
    const h = pick.hero;
    const roleRows = ROLES.map((r, i) => {
      const min = ctx.roleMins[i];
      const cls = [min ? (h.roles[i] >= min ? 'hl' : 'miss') : '', h.roles[i] >= ctx.posThreshold ? 'play' : ''].join(' ');
      return `<div class="stat role ${cls}" data-r="${i}" title="${r}: ${h.roles[i]}/5${min ? ` (filter ${min}+)` : ''}"><span>${r}</span>${pips(h.roles[i])}</div>`;
    }).join('');
    const posIdx = ctx.positions.length ? ctx.positions : POSITIONS.map((_, i) => i);
    // "Either" logic: a hero passes if any selected position meets the threshold.
    const posPass = ctx.positions.some(i => h.pos[i] >= ctx.posThreshold);
    const twoCol = posIdx.length >= 3;   // compact 2-column layout keeps cards short
    const posRows = posIdx.map(i => {
      const p = POSITIONS[i];
      const sel = ctx.positions.length > 0;
      const play = h.pos[i] >= ctx.posThreshold ? ' play' : '';
      const cls = (!sel ? '' : !posPass ? 'miss' : h.pos[i] >= ctx.posThreshold ? 'hl' : '') + play;
      return `<div class="stat ${cls}" title="${p.name}: ${h.pos[i]}/5"><span>${p.n} · ${twoCol ? p.short : p.name}</span>${pips(h.pos[i])}</div>`;
    }).join('');
    return `
      <div class="portrait">
        <img class="hero-img" src="${imgCrop(h.key)}" alt="${esc(h.name)}" draggable="false" onerror="this.onerror=null;this.src='${imgWide(h.key)}'">
        <span class="picktag">Your Pick</span><span class="benchtag">Not Picking</span>
        ${pick.mine ? '<span class="addtag">QUEST</span>' : pick.ok ? '' : '<span class="offtag">Doesn\'t match filters</span>'}
        <div class="nameplate">
          <span class="hname">${esc(h.name)}</span>
          <span class="attr ${h.attr}"><i></i>${ATTR[h.attr]} · <em class="atk" data-atk="${h.attack}">${h.attack === 'melee' ? 'Melee' : 'Ranged'}</em></span>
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
          <div class="stat-grid${twoCol ? '' : ' pos'}">${posRows}</div>
        </div>
      </div>`;
  }

  function showNotice(res, n) {
    const el = $('notice');
    let msg = '';
    if (res.weighted === 0) {
      msg = 'No heroes can be rolled: every hero has a weight of 0. Open Customize the Weights to add some back.';
    } else if (res.picks.length < n) {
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
    const all = [...res.picks, ...mine];
    const prev = history[0];
    const spin = state.suspense && res.picks.length > 0;

    rolling = spin;
    // Roll Again keeps the teammates and enemies while the draft is still being filled in.
    // After a finished Game (every slot filled), the new roll starts with an empty Draft Helper.
    if (state.team.every(Boolean) && state.enemy.every(Boolean)) {
      captureDraft();
      state.team = [null, null, null, null];
      state.enemy = [null, null, null, null, null];
      save();
    }
    // A new history entry. A roll from the menu starts empty.
    const entry = { id: ++entrySeq, time: Date.now(), picks: all, ctx, notice: '',
      draft: { team: state.team.slice(), enemy: state.enemy.slice(), chosen: -1, benched: [] } };
    history.unshift(entry);
    history.length = Math.min(history.length, MAX_HISTORY);
    current = entry;
    const results = $('results');
    results.innerHTML = '';   // clear the old cards first so their Your Pick doesn't carry over
    results.dataset.entry = entry.id;
    setMode(true);
    setResultsGrid(all.length);

    // Notice text is set now (so the layout is final) but only shown after the reveal.
    showNotice(res, n);
    entry.notice = $('notice').hidden ? '' : $('notice').textContent;
    $('notice').style.visibility = spin ? 'hidden' : '';

    // Start loading the result images right away so they are ready at reveal.
    res.picks.forEach(p => preload(imgCrop(p.hero.key)));

    const cards = all.map(p => {
      const c = document.createElement('article');
      c.className = cardClass(p) + (spin && !p.mine ? ' spinning' : '');
      c.dataset.k = p.hero.key;
      c.innerHTML = cardHTML(p, ctx);
      if (spin && !p.mine) c.querySelector('.portrait').insertAdjacentHTML('beforeend', '<div class="slot"><img alt=""><span></span></div>');
      results.appendChild(c);
      return c;
    });

    // While the new heroes spin, keep the previous roll visible in compact form.
    if (spin && prev) { renderPrev(prev); $('prevRoll').hidden = false; }
    fitResults();
    markDraft();

    if (spin) {
      setRollButtons(true);
      const bar = $('rollProgress').querySelector('i');
      $('rollProgress').hidden = false;
      const rolled = cards.slice(0, res.picks.length);
      // Timing: all slots spin, then lock one after another. Last lock at ~2.6s (under 3s total).
      const START = performance.now();
      const TOTAL = 2600;
      const FIRST = rolled.length === 1 ? TOTAL : 1300;
      const GAP = 500;   // extra pause between each hero reveal
      const lockAt = rolled.map((_, i) => (rolled.length === 1 ? TOTAL : FIRST + (TOTAL - FIRST) * (i / (rolled.length - 1))) + GAP * i - 50 - 100 * i);   // trimmed: -0.05s on the first reveal, -0.1s on each later gap
      const END = lockAt[lockAt.length - 1];
      const locked = rolled.map(() => false);
      const nextSwap = rolled.map(() => 0);

      await new Promise(resolve => {
        function frame(now) {
          const t = now - START;
          bar.style.width = Math.min(100, (t / END) * 100) + '%';
          rolled.forEach((c, i) => {
            if (locked[i]) return;
            if (t >= lockAt[i]) {
              locked[i] = true;
              c.querySelector('.slot')?.remove();
              c.className = cardClass(res.picks[i]) + ' revealed' + (c.querySelector('.counter-note') ? ' counter' : '');
              return;
            }
            // Slow down as the lock approaches.
            const remain = lockAt[i] - t;
            const interval = remain > 900 ? 55 : remain > 450 ? 100 : remain > 200 ? 170 : 240;
            if (t >= nextSwap[i]) {
              nextSwap[i] = t + interval;
              const h = HEROES[(Math.random() * HEROES.length) | 0];
              c.querySelector('.slot img').src = imgIcon(h.key);
              c.querySelector('.slot span').textContent = h.name;
            }
          });
          if (locked.every(Boolean)) resolve();
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      $('rollProgress').hidden = true;
      setRollButtons(false);
    }

    $('notice').style.visibility = '';
    $('prevRoll').hidden = true;
    rolling = false;
    fitResults();
    markDraft();
  }

  const cardClass = p => 'card' + (p.mine ? ' mine' : p.ok ? '' : ' off');

  function setRollButtons(busy) {
    $('addResultBtn').disabled = busy;
    [['rollBtn', 'Roll the Heroes'], ['againBtn', 'Roll Again']].forEach(([id, label]) => {
      const b = $(id);
      b.disabled = busy;
      b.classList.toggle('rolling', busy);
      b.querySelector('span').textContent = busy ? 'Rolling…' : label;
    });
  }

  // ---------- Results view ----------
  // The last few rolls (newest first), each with its own Draft Helper data. Kept until the app closes.
  const MAX_HISTORY = 5;
  const history = [];
  let entrySeq = 0;
  let current = null;   // the history entry shown on the results screen
  // The latest roll, saved so it survives closing the app and syncs between devices.
  // It keeps its Your Pick / Not Picking marks and its Draft Helper teammates and enemies.
  const packRoll = e => ({ time: e.time, ctx: e.ctx, notice: e.notice || '', chosen: e.draft.chosen, benched: e.draft.benched.slice(),
    team: e.draft.team.slice(), enemy: e.draft.enemy.slice(),
    picks: e.picks.map(p => ({ k: p.hero.key, ok: !!p.ok, mine: !!p.mine, misses: p.misses || [] })) });
  function unpackRoll(r) {
    if (!r || !Array.isArray(r.picks)) return null;
    const picks = r.picks.filter(p => p && byKey[p.k]).map(p => ({ hero: byKey[p.k], ok: !!p.ok, mine: !!p.mine,
      misses: Array.isArray(p.misses) ? p.misses.map(String) : [] }));
    if (!picks.length) return null;
    const c = r.ctx || {};
    const ctx = { roleMins: Array.isArray(c.roleMins) && c.roleMins.length === ROLES.length ? c.roleMins.map(v => clamp(+v || 0, 0, 5)) : ROLES.map(() => 0),
      positions: Array.isArray(c.positions) ? c.positions.filter(i => POSITIONS[i]) : [], posThreshold: clamp(+c.posThreshold || 3, 1, 5) };
    const n = picks.length;
    return { id: ++entrySeq, time: +r.time || Date.now(), picks, ctx, notice: String(r.notice || ''),
      draft: { team: [0, 1, 2, 3].map(i => (Array.isArray(r.team) && byKey[r.team[i]] ? r.team[i] : null)),
        enemy: [0, 1, 2, 3, 4].map(i => (Array.isArray(r.enemy) && byKey[r.enemy[i]] ? r.enemy[i] : null)),
        chosen: Number.isInteger(r.chosen) && r.chosen < n ? r.chosen : -1,
        benched: Array.isArray(r.benched) ? r.benched.filter(i => Number.isInteger(i) && i >= 0 && i < n) : [] } };
  }
  // Put a saved or synced latest roll at the top of Recent Rolls (or update it if it's the same roll).
  function restoreRoll(r) {
    const e = unpackRoll(r);
    if (!e) return;
    const top = history[0];
    if (top && top.time === e.time) {
      if (current === top) return;   // it's open on the results screen: leave it alone
      history[0] = e;
    } else if (!top || e.time > top.time) {
      history.unshift(e);
      history.length = Math.min(history.length, MAX_HISTORY);
    } else return;
    if (!document.body.classList.contains('results-mode')) { renderHistory(); $('emptyState').hidden = true; }
  }

  function setResultsGrid(np) {
    const results = $('results');
    results.className = 'results' + (np === 1 ? ' n1' : np <= 3 ? ' few' : '');
    results.style.setProperty('--cols', np);
  }

  // Save the Draft Helper (teammates, enemies, your pick, Not Picking cards) into the roll on screen.
  function captureDraft() {
    if (!current) return;
    const d = current.draft;
    d.team = state.team.slice();
    d.enemy = state.enemy.slice();
    if ($('results').dataset.entry !== String(current.id)) return;   // its cards are not built yet
    const cards = [...document.querySelectorAll('#results .card')];
    d.chosen = cards.findIndex(c => c.classList.contains('chosen'));
    d.benched = cards.map((c, i) => (c.classList.contains('benched') ? i : -1)).filter(i => i >= 0);
    if (current === history[0]) save();   // the latest roll survives closing the app and syncs
  }

  // Reopen a previous roll's results with its Draft Helper data.
  function showEntry(entry) {
    if (rolling || !entry) return;
    current = entry;
    state.team = entry.draft.team.slice();
    state.enemy = entry.draft.enemy.slice();
    save();
    const results = $('results');
    results.innerHTML = '';
    results.dataset.entry = entry.id;
    setResultsGrid(entry.picks.length);
    entry.picks.forEach((p, i) => {
      const c = document.createElement('article');
      c.className = cardClass(p) + (entry.draft.chosen === i ? ' chosen' : '') + (entry.draft.benched.includes(i) ? ' benched' : '');
      c.dataset.k = p.hero.key;
      c.innerHTML = cardHTML(p, entry.ctx);
      results.appendChild(c);
    });
    $('notice').hidden = !entry.notice;
    $('notice').textContent = entry.notice;
    $('notice').style.visibility = '';
    setMode(true);
  }

  const ago = t => {
    const m = Math.floor((Date.now() - t) / 60000);
    return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`;
  };
  // A roll becomes a Game once all 4 teammates and all 5 enemies are filled in.
  const isGame = e => e.draft.team.every(Boolean) && e.draft.enemy.every(Boolean);
  function renderHistory() {
    $('history').hidden = !history.length;
    $('historyTitle').textContent = history.some(isGame) ? (history.every(isGame) ? 'Recent Games' : 'Recent Rolls and Games') : 'Recent Rolls';
    $('historyList').innerHTML = history.map((e, n) => {
      const d = e.draft, game = isGame(e), kind = game ? 'Game' : 'Roll';
      const team = d.team.filter(Boolean).length, enemy = d.enemy.filter(Boolean).length;
      const chosen = d.chosen >= 0 && e.picks[d.chosen];
      const info = [chosen ? `Your pick: <b>${esc(chosen.hero.name)}</b>` : '',
        team ? `${team} teammate${team === 1 ? '' : 's'}` : '', enemy ? `${enemy} enem${enemy === 1 ? 'y' : 'ies'}` : '']
        .filter(Boolean).join(' · ');
      const heroes = e.picks.map((p, i) => `<img class="${p.mine ? 'mine' : p.ok ? '' : 'off'}${d.chosen === i ? ' chosen' : ''}${d.benched.includes(i) ? ' benched' : ''}"
        src="${imgIcon(p.hero.key)}" alt="${esc(p.hero.name)}" title="${esc(p.hero.name)}${d.chosen === i ? ' (your pick)' : ''}">`).join('');
      return `<div class="hist-row">
        <div class="hist-meta"><b>${n === 0 ? `Latest ${kind}` : n === 1 ? `Previous ${kind}` : game ? `Game, ${n} Rolls Ago` : `${n} Rolls Ago`}</b><span>${ago(e.time)}</span></div>
        <div class="hist-heroes">${heroes}</div>
        <div class="hist-draft">${info || '<span class="muted">No Draft Helper data</span>'}</div>
        <button class="btn ghost" data-h="${e.id}">${game ? 'Show the Game' : 'Show the Results'}</button>
      </div>`;
    }).join('');
  }

  // The sticky results bar sits right under the header, whatever height the header has.
  const setTopbarH = () => document.documentElement.style.setProperty('--topbar-h', document.querySelector('.topbar').offsetHeight + 'px');
  function setMode(resultsMode) {
    document.body.classList.toggle('results-mode', resultsMode);
    setTopbarH();
    if (resultsMode) {
      $('prevRoll').hidden = true;
      $('history').hidden = true;
      window.scrollTo(0, 0);
      renderTeam();
    } else {
      captureDraft();
      current = null;   // the roll keeps its Draft Helper data; the menu starts with an empty one
      resetDraft();
      $('emptyState').hidden = history.length > 0;
      $('prevRoll').hidden = true;
      $('notice').hidden = true;
      renderHistory();
    }
    fitResults();
    $('legendPlay').textContent = state.posThreshold;
  }

  // Clear the Draft Helper: teammates, enemies and your pick.
  function resetDraft() {
    state.team = [null, null, null, null];
    state.enemy = [null, null, null, null, null];
    document.querySelectorAll('#results .card.chosen').forEach(c => c.classList.remove('chosen'));
    save();
    renderTeam();
  }

  // Add a hero you chose yourself to the end of the current results.
  function addResultCard(k) {
    const h = byKey[k];
    if (!h || !current) return;
    const p = { hero: h, ok: true, mine: true, misses: [] };
    const c = document.createElement('article');
    c.className = cardClass(p) + ' revealed';
    c.dataset.k = k;
    c.innerHTML = cardHTML(p, current.ctx);
    $('results').appendChild(c);
    current.picks.push(p);
    setResultsGrid(current.picks.length);
    fitResults();
    markDraft();
    c.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function renderPrev(r) {
    $('prevList').innerHTML = r.picks.map(p => {
      const h = p.hero;
      const top = ROLES.map((name, i) => ({ name, v: h.roles[i] })).sort((a, b) => b.v - a.v).slice(0, 3)
        .map(x => `${x.name} ${x.v}`).join(' · ');
      return `<div class="mini${p.mine ? ' mine' : p.ok ? '' : ' off'}" title="${esc(h.name)}">
        <img src="${imgWide(h.key)}" alt="">
        <div class="mini-body"><div class="mini-name">${esc(h.name)}</div><div class="mini-roles">${top}</div></div>
      </div>`;
    }).join('');
  }

  // Size the result cards so every card fits on screen at once, as large as possible (desktop only).
  function fitResults() {
    const grid = $('results');
    grid.style.gridTemplateColumns = '';
    const cards = [...grid.querySelectorAll('.card')];
    if (!document.body.classList.contains('results-mode') || window.innerWidth <= 860 || !cards.length) return;
    const n = cards.length;
    const ratio = 532 / 844;
    const g = parseFloat(getComputedStyle(grid).columnGap) || 16;
    const W = grid.clientWidth;
    // Ignore the compact previous roll: it disappears when the new heroes are revealed.
    const prev = $('prevRoll');
    const prevH = prev.hidden ? 0 : prev.getBoundingClientRect().height + parseFloat(getComputedStyle(prev).marginBottom);
    const top = grid.getBoundingClientRect().top + window.scrollY - prevH;
    const H = window.innerHeight - top - 14;
    const pick = statsH => {
      let best = { c: n, w: 0 };
      for (let c = 1; c <= n; c++) {
        const rows = Math.ceil(n / c);
        const w = Math.min((W - (c - 1) * g) / c, ((H - (rows - 1) * g) / rows - statsH) / ratio);
        if (w > best.w) best = { c, w };
      }
      if (best.w < 220) {   // Too many cards to fit: fall back to readable cards and scroll.
        const c = Math.max(1, Math.floor((W + g) / (260 + g)));
        best = { c, w: (W - (c - 1) * g) / c };
      }
      grid.style.gridTemplateColumns = `repeat(${best.c}, ${Math.floor(best.w)}px)`;
    };
    const measure = () => Math.max(...cards.map(c => c.offsetHeight - c.querySelector('.portrait').offsetHeight));
    pick(measure());
    pick(measure());   // second pass: stats height can change with card width
  }

  // ---------- Your Picks ----------
  let chooseTarget = { list: 'myPicks', i: 0 };
  function renderMySlots() {
    $('myCount').textContent = state.myPickCount;
    $('mySlots').innerHTML = state.myPicks.slice(0, state.myPickCount).map((k, i) => slotHTML(k, i)).join('');
  }
  // ---------- Draft Helper ----------
  // Dota's Radiant player colors. You are the blue player (Your Pick), so teammates take the other four.
  const TEAM_COLORS = ['#66ffbf', '#bf00bf', '#f3f00b', '#ff6b00'];
  const MY_COLOR = '#6ca0ff';   // your own hero (click a result card)
  const TOUCH = matchMedia('(pointer: coarse)').matches;   // phones: no T/E keys and narrow columns
  function slotHTML(k, i, color) {
    const h = k && byKey[k];
    return `<div class="myslot${h ? ' filled' : ''}" data-i="${i}"${color ? ` style="--tc:${color}"` : ''}>
      <button class="pickbtn" aria-label="${h ? `Change ${esc(h.name)}` : 'Choose a hero'}">
        ${h ? `<img src="${imgIcon(h.key)}" alt=""><span>${esc(h.name)}</span>` : '<span class="ph">+ Choose a Hero</span>'}
      </button>
      ${h ? `<button class="clear" aria-label="Remove ${esc(h.name)}" title="Remove">✕</button>` : ''}
    </div>`;
  }
  // A role is strong or weak for the team by its average score per hero.
  const STRONG_AVG = 3, WEAK_AVG = 1.5;
  let teamNeeds = { roles: [], attack: null };   // what the team is short on, shown on the hero cards

  const ENEMY_COLORS = ['#fe86c2', '#a1b447', '#65d9f7', '#008321', '#a46900'];
  function renderEnemy() {
    $('enemySlots').innerHTML = state.enemy.map((k, i) => slotHTML(k, i, ENEMY_COLORS[i])).join('');
    const enemies = state.enemy.map(k => k && byKey[k]).filter(Boolean);
    enemyDamage = enemies.length ? damageSplit(enemies) : null;
  }

  // ---------- Damage types ----------
  const DMG = window.DAMAGE_PROFILE || {}, DEF = window.DAMAGE_DEFENSE || { magic: {}, physical: {} };
  const DMG_LEAN = 55;   // % of a team's damage that makes a lineup lean magic or physical
  let enemyDamage = null;   // { magic, physical, pure, lean } in %, or null with no enemies
  // Expected split of a team's damage. Carries and nukers deal more of a team's damage, so they count more.
  function damageSplit(heroes) {
    let w = 0; const sum = [0, 0, 0];
    for (const e of heroes) {
      const p = DMG[e.key]; if (!p) continue;
      const wt = 1 + 0.25 * e.roles[0] + 0.15 * e.roles[2];
      p.forEach((v, i) => { sum[i] += v * wt; });
      w += wt;
    }
    if (!w) return null;
    const [magic, physical, pure] = sum.map(v => Math.round(v / w));
    return { magic, physical, pure, lean: magic >= DMG_LEAN ? 'magic' : physical >= DMG_LEAN ? 'physical' : null };
  }

  // ---------- Team comparison ----------
  // One side of a role row: the bar (one segment per hero, full width = average 5) and the average.
  function roleSide(team, colors, i, mirror) {
    const heroes = team.filter(Boolean);
    if (!heroes.length) return { cls: '', html: `<span class="cbar${mirror ? ' mir' : ''}"></span><span class="cavg none">–</span>` };
    const avg = heroes.reduce((s, h) => s + h.roles[i], 0) / heroes.length;
    const cls = avg >= STRONG_AVG ? 'strong' : avg <= WEAK_AVG ? 'weak' : '';
    const segs = team.map((h, j) => h && h.roles[i]
      ? `<i style="width:${(h.roles[i] / (heroes.length * 5)) * 100}%;background:${colors[j]}" title="${esc(h.name)}: ${ROLES[i]} ${h.roles[i]}"></i>` : '').join('');
    return { cls, avg, html: `<span class="cbar${mirror ? ' mir' : ''} ${cls}">${segs}</span><span class="cavg ${cls}">${avg.toFixed(1)}</span>` };
  }
  function damageSide(heroes) {
    const d = heroes.length && damageSplit(heroes);
    if (!d) return '<span class="cside empty"></span>';
    return `<span class="cside"><span class="dmg-bar" title="Expected share of the team's damage, weighted toward carries and nukers">
        <i class="m" style="width:${d.magic}%"></i><i class="p" style="width:${d.physical}%"></i><i class="u" style="width:${d.pure}%"></i></span>
      <span class="clabel"><b class="dmg-m${d.lean === 'magic' ? ' lean' : ''}">Mag ${d.magic}%</b><b class="dmg-p${d.lean === 'physical' ? ' lean' : ''}">Phys ${d.physical}%</b>${d.pure ? `<b class="dmg-u">Pure ${d.pure}%</b>` : ''}</span></span>`;
  }
  function attackSide(heroes, want) {
    if (!heroes.length) return '<span class="cside empty"></span>';
    const melee = heroes.filter(h => h.attack === 'melee').length, ranged = heroes.length - melee;
    return `<span class="cside"><span class="atk-bar"><i style="width:${(melee / heroes.length) * 100}%"></i></span>
      <span class="clabel"><b class="atk-m">Melee ${melee}</b><b class="atk-r">Ranged ${ranged}</b>${want ? `<b class="atk-need">Consider a ranged hero</b>` : ''}</span></span>`;
  }
  function renderTeam() {
    captureDraft();
    renderEnemy();
    const mineKey = document.querySelector('#results .card.chosen')?.dataset.k;
    const mine = mineKey && byKey[mineKey];
    $('teamSlots').innerHTML = state.team.map((k, i) => slotHTML(k, i, TEAM_COLORS[i])).join('') +
      `<div class="myslot yourhero${mine ? ' filled' : ''}" style="--tc:${MY_COLOR}">${mine
        ? `<span class="pickbtn"><img src="${imgIcon(mine.key)}" alt=""><span>${esc(mine.name)} <small>Your Pick</small></span></span><button class="clear" aria-label="Remove your pick" title="Remove">✕</button>`
        : `<span class="pickbtn"><span class="ph">${TOUCH ? 'Tap a card for your pick' : 'Click a card for your pick'}</span></span>`}</div>`;
    const team = [...state.team.map(k => k && byKey[k]), mine || null];
    const enemy = state.enemy.map(k => k && byKey[k]);
    const heroes = team.filter(Boolean), foes = enemy.filter(Boolean);
    teamNeeds = { roles: [], attack: null };
    // 3+ melee teammates suggests a ranged pick, only while you are still choosing.
    if (!mine && heroes.filter(h => h.attack === 'melee').length >= 3) teamNeeds.attack = 'ranged';

    if (!heroes.length && !foes.length) {
      $('compare').innerHTML = '<p class="muted small">Add heroes to either team to compare their roles, damage types and attack ranges.</p>';
      markDraft();
      return;
    }
    const colors = [...TEAM_COLORS, MY_COLOR];
    const rows = ROLES.map((r, i) => {
      const a = roleSide(team, colors, i, true), b = roleSide(enemy, ENEMY_COLORS, i, false);
      if (heroes.length && a.cls === 'weak') teamNeeds.roles.push(i);
      const tip = s => s.cls === 'strong' ? 'strong' : s.cls === 'weak' ? 'weak' : 'average';
      return `<div class="crow" title="${r} — your team: ${a.avg != null ? `${tip(a)}, average ${a.avg.toFixed(1)}` : 'no heroes'}; enemy: ${b.avg != null ? `${tip(b)}, average ${b.avg.toFixed(1)}` : 'no heroes'}">
        <span class="cside l ${a.cls}">${a.html}</span><span class="cname">${r}</span><span class="cside r ${b.cls}">${b.html}</span></div>`;
    }).join('');
    const ed = enemyDamage;
    const itemTip = !ed ? '' : ed.lean === 'magic' ? 'Their damage is mostly magic: spell immunity, magic resistance, dispels and Pipe of Insight help.'
      : ed.lean === 'physical' ? 'Their damage is mostly physical: armor, evasion, physical immunity and Ghost Scepter help.'
      : 'Their damage is mixed: no single defense covers it.';
    $('compare').innerHTML = `
      <div class="crow chead"><span class="cside l">Your Team <small>(${heroes.length})</small></span><span class="cname">Avg</span><span class="cside r">Enemy <small>(${foes.length})</small></span></div>
      ${rows}
      <div class="crow cmix"><span class="cside l">${damageSide(heroes)}</span><span class="cname">Damage</span><span class="cside r">${damageSide(foes)}</span></div>
      <div class="crow cmix"><span class="cside l">${attackSide(heroes, teamNeeds.attack)}</span><span class="cname">Attack</span><span class="cside r">${attackSide(foes, false)}</span></div>
      ${itemTip ? `<div class="items-tip${ed.lean ? ' lean' : ''}">${itemTip}</div>` : ''}`;
    markDraft();
  }

  // Highlight, on the result cards, the roles and attack type the team is short on.
  function markDraft() {
    document.querySelectorAll('#results .stat.role').forEach(el => {
      const need = teamNeeds.roles.includes(+el.dataset.r);
      el.classList.toggle('need', need);
      el.title = el.title.replace(/ — your team is weak here$/, '') + (need ? ' — your team is weak here' : '');
    });
    document.querySelectorAll('#results .atk').forEach(el => {
      el.classList.toggle('need', el.dataset.atk === teamNeeds.attack);
    });
    // Counterpicks against the enemy team (not while a card is still spinning).
    let changedLayout = false;
    document.querySelectorAll('#results .card').forEach(card => {
      const old = card.querySelector('.counter-note');
      const why = card.matches('.spinning, .benched') ? [] : counterReasons(byKey[card.dataset.k]);
      const html = why.length ? why.map(w => `<div>${w}</div>`).join('') : '';
      if ((old ? old.innerHTML : '') === html) return;
      changedLayout = true;
      old?.remove();
      card.classList.toggle('counter', why.length > 0);
      if (why.length) card.querySelector('.portrait').insertAdjacentHTML('afterbegin', `<div class="counter-note" title="${esc(why.map(w => w.replace(/<[^>]+>/g, '')).join('\n'))}">${html}</div>`);
    });
    if (changedLayout) placeTags();
  }
  // Keep the Your Pick / off-filter tags just below a counterpick note.
  function placeTags() {
    document.querySelectorAll('#results .card').forEach(card => {
      const note = card.querySelector('.counter-note');
      card.querySelectorAll('.picktag, .benchtag, .addtag, .offtag').forEach(t => { t.style.top = note ? note.offsetHeight + 8 + 'px' : ''; });
    });
  }

  // ---------- Counterpicks ----------
  const TOOLS = window.COUNTER_TOOLS || {}, WEAK = window.COUNTER_WEAK || {}, PAIRS = window.COUNTER_PAIRS || {};
  const toolsOf = Object.fromEntries(HEROES.map(h => [h.key, Object.keys(TOOLS).filter(t => TOOLS[t].includes(h.key))]));

  // Up to 2 short reasons why hero h is a strong pick into the enemy team; empty when it isn't.
  function counterReasons(h) {
    const enemies = state.enemy.map(k => k && byKey[k]).filter(Boolean);
    if (!h || !enemies.length) return [];
    const direct = [];
    for (const e of enemies) {
      if (e.key === h.key) continue;
      const pair = PAIRS[e.key]?.[h.key];
      if (pair) { direct.push({ e, why: pair, rank: 0 }); continue; }
      const tag = Object.keys(WEAK[e.key] || {}).find(t => toolsOf[h.key].includes(t));
      if (tag) direct.push({ e, why: WEAK[e.key][tag], rank: 1 });
    }
    direct.sort((a, b) => a.rank - b.rank);
    const comp = compositionFits(h, enemies);
    // A strong counter: beats at least one enemy hero, or fits two or more gaps in their lineup.
    // A clear answer to a heavily one-sided damage type also counts on its own.
    const dmgFit = enemyDamage?.lean && DEF[enemyDamage.lean][h.key] && enemyDamage[enemyDamage.lean] >= 60;
    if (!direct.length && comp.length < 2 && !dmgFit) return [];
    const lines = direct.map(d => `<b>Counters ${esc(d.e.name)}:</b> ${esc(d.why === 'STATS'
      ? `${d.e.name} wins less against ${h.name} than almost any other hero (high-MMR stats, 7.41–7.42)` : d.why)}`);
    if (lines.length > 2) lines.splice(1, lines.length - 1, `<b>Also counters</b> ${direct.slice(1).map(d => esc(d.e.name)).join(', ')}`);
    return [...lines, ...comp.map(c => `<b>Vs their lineup:</b> ${esc(c)}`)].slice(0, 2);
  }

  // What hero h could do against the enemy's overall role makeup.
  function compositionFits(h, enemies) {
    const n = enemies.length;
    if (n < 2) return [];
    const avg = i => enemies.reduce((s, e) => s + e.roles[i], 0) / n;
    const R = Object.fromEntries(ROLES.map((r, i) => [r, i]));
    const fits = [];
    const lean = enemyDamage?.lean;
    if (lean && DEF[lean][h.key]) fits.push(`${enemyDamage[lean]}% ${lean} damage — ${DEF[lean][h.key]}`);
    else if ((lean === 'magic' || avg(R.Nuker) >= 3) && h.roles[R.Durable] >= 4) fits.push('Tanky enough to survive their magic burst');
    if (avg(R.Escape) >= 2.5 && h.roles[R.Disabler] >= 4) fits.push('Strong lockdown for their elusive heroes');
    if (avg(R.Initiator) >= 3 && h.roles[R.Escape] >= 4) fits.push('Hard to catch for their initiators');
    if (enemies.filter(e => e.roles[R.Carry] >= 4).length >= 2 && h.roles[R.Pusher] >= 4) fits.push('Pushes to end before their carries scale');
    if (avg(R.Durable) <= 1.5 && h.roles[R.Nuker] >= 4) fits.push('Their squishy lineup is easy to burst');
    return fits;
  }

  function renderChoose() {
    const q = $('chooseSearch').value;
    $('chooseList').innerHTML = searchHeroes(q)
      .map(h => `<button data-k="${h.key}"><img src="${imgIcon(h.key)}" alt="" loading="lazy">${esc(h.name)}</button>`).join('')
      || '<p class="muted">No heroes found.</p>';
  }

  // ---------- Weights dialog ----------
  function renderWeights() {
    const q = $('weightSearch').value;
    const onlyMatching = $('weightOnlyMatching').checked;
    const onlyChanged = $('weightOnlyChanged').checked;
    const byWeight = $('weightSort').checked;
    const { eligible } = pools();
    const eligibleSet = new Set(eligible);
    const total = eligible.reduce((s, h) => s + weightOf(h), 0);
    const shown = searchHeroes(q).filter(h =>
      (!onlyMatching || evaluate(h).ok) &&
      (!onlyChanged || weightOf(h) !== 1));
    if (byWeight) shown.sort((a, b) => weightOf(b) - weightOf(a) || a.name.localeCompare(b.name));   // highest first
    const list = $('weightList');
    const scroll = list.scrollTop;
    list.innerHTML = shown.map(h => {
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
    list.dataset.shown = shown.map(h => h.key).join(',');
    list.scrollTop = scroll;
  }
  // Update the rows already on screen (no re-render, so the list never jumps).
  function updateWeightRows() {
    const { eligible } = pools();
    const eligibleSet = new Set(eligible);
    const total = eligible.reduce((s, h) => s + weightOf(h), 0);
    $('weightList').querySelectorAll('.wrow').forEach(row => {
      const h = byKey[row.dataset.k];
      const w = weightOf(h);
      row.classList.toggle('changed', w !== 1);
      row.classList.toggle('zero', w === 0);
      const input = row.querySelector('input');
      if (+input.value !== w) input.value = w;
      const chance = eligibleSet.has(h) && total ? (w / total) * 100 : 0;
      row.querySelector('.wchance').textContent = evaluate(h).ok
        ? `${chance < 0.1 && chance > 0 ? '<0.1' : chance.toFixed(1)}% chance` : 'Filtered out';
    });
  }
  function setWeight(k, v) {
    v = clamp(Math.round((+v || 0) * 2) / 2, 0, MAX_WEIGHT);
    if (v === 1) delete state.weights[k]; else state.weights[k] = v;
  }
  function shownKeys() { return ($('weightList').dataset.shown || '').split(',').filter(Boolean); }

  // ---------- Wire up ----------
  function showUpdated() {
    const el = $('updated');
    const d = new Date(el.dataset.ts);
    if (isNaN(d)) return;
    el.textContent = 'Last Updated ' + d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    el.title = d.toString();
    $('updatedFoot').textContent = el.textContent;   // shown in the footer on a phone instead
  }

  // ---------- Who Would You Rather Play? ----------
  // A preference model that tunes Hero Weights from your choices.
  // Each hero's score (log2 of the weight it should have) = what your taste in its kind of hero predicts
  // (roles, positions, attack type, attribute) + what is learned about that hero itself.
  // Matchups are chosen where the answer is least predictable, so every choice teaches something.
  const ATTRS = ['str', 'agi', 'int', 'all'];
  const FEAT = h => [...h.roles.map(v => v / 5), ...h.pos.map(v => v / 5), h.attack === 'melee' ? 1 : 0, ...ATTRS.map(a => (h.attr === a ? 1 : 0))];
  const NFEAT = FEAT(HEROES[0]).length;
  const G_SLOPE = 1.5;           // win chance = logistic(G_SLOPE × score gap)
  const G_MIN_W = 0.5, G_MAX_W = 10;   // the game never excludes a hero, and never raises one past 10
  const G_UNDO = 5;              // choices Undo can take back, newest first
  const G_RECENT = 14;           // heroes shown this recently are mostly left out
  const sigm = x => 1 / (1 + Math.exp(-x));
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  let game = { theta: Array(NFEAT).fill(0), h: {}, recent: [], rounds: 0 };
  let gameRound = null;          // { keys: [...], order: [...] }

  // The learned state of hero k: { b: own offset, n: times compared }. A weight you changed by hand re-anchors it.
  function gHero(k) {
    const h = byKey[k], w = weightOf(h), taste = dot(game.theta, FEAT(h));
    let g = game.h[k];
    if (!g) {
      g = game.h[k] = { b: k in state.weights ? Math.log2(Math.max(w, 0.25)) - taste : 0, n: 0, w };
    } else if (g.w !== w) {
      g.b = Math.log2(Math.max(w, 0.25)) - taste; g.w = w;
    }
    return g;
  }
  const gScore = k => clamp(dot(game.theta, FEAT(byKey[k])) + gHero(k).b, Math.log2(G_MIN_W), Math.log2(G_MAX_W));
  const gUnsure = k => 1 / Math.sqrt(1 + gHero(k).n);

  function pickMatchup() {
    const pool = HEROES.filter(h => weightOf(h) > 0).map(h => h.key);
    if (pool.length < 2) return null;
    const recent = new Set(game.recent);
    const fresh = k => (recent.has(k) ? 0.08 : 1);
    const pickBy = (list, f) => {
      const ws = list.map(f), tot = ws.reduce((a, b) => a + b, 0);
      let r = Math.random() * tot;
      for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
      return list[list.length - 1];
    };
    // Start from a hero the model knows little about...
    const anchor = pickBy(pool, k => gUnsure(k) ** 2 * fresh(k));
    // ...and pair it with heroes whose outcome is closest to a coin flip.
    const info = (a, b) => { const p = sigm(G_SLOPE * (gScore(a) - gScore(b))); return p * (1 - p); };
    const keys = [anchor];
    const known = pool.filter(k => gHero(k).n > 0).length;
    const size = pool.length >= 3 && (known < pool.length * 0.6 || Math.random() < 0.5) ? 3 : 2;
    while (keys.length < size) {
      const cands = pool.filter(k => !keys.includes(k));
      const scored = cands.map(k => ({ k, s: Math.min(...keys.map(o => info(o, k))) * (0.5 + gUnsure(k)) * fresh(k) * (0.6 + 0.8 * Math.random()) }));
      scored.sort((a, b) => b.s - a.s);
      keys.push(scored[0].k);
    }
    return keys.sort(() => Math.random() - 0.5);
  }

  // Learn from a ranking (best first). Heroes from index tieFrom on are about equal ("Can't Decide"):
  // ranked ones still beat them, they just tie with each other. tieFrom = Infinity for a full ranking.
  function learn(ranked, tieFrom = Infinity, tieTo = ranked.length) {
    // Saved so Undo can take this choice back: the learning before it, the matchup, and each weight it changes.
    const undo = { game: JSON.parse(JSON.stringify(game)), keys: gameRound ? gameRound.keys.slice() : ranked.slice(), weights: {} };
    const feats = Object.fromEntries(ranked.map(k => [k, FEAT(byKey[k])]));
    const pairScale = ranked.length === 3 ? 0.7 : 1;
    const db = Object.fromEntries(ranked.map(k => [k, 0]));
    const dTheta = Array(NFEAT).fill(0);
    for (let i = 0; i < ranked.length; i++) for (let j = i + 1; j < ranked.length; j++) {
      const a = ranked[i], b = ranked[j], tie = i >= tieFrom && j < tieTo;
      const p = sigm(G_SLOPE * (gScore(a) - gScore(b)));
      const g = ((tie ? 0.5 : 1) - p) * pairScale * (tie ? 0.6 : 1);
      const rate = k => Math.max(0.15, 0.7 / (1 + 0.3 * gHero(k).n));
      db[a] += rate(a) * g; db[b] -= rate(b) * g;
      feats[a].forEach((v, f) => { dTheta[f] += 0.12 * g * (v - feats[b][f]); });
    }
    game.theta = game.theta.map((t, f) => (t + dTheta[f]) * 0.995);   // the small decay keeps taste from running away
    for (const k of ranked) { const g = gHero(k); g.b += db[k]; g.n++; }
    // Move each shown hero's weight toward what the model now thinks: by 0.5 or 1, or not at all.
    for (const k of ranked) {
      const h = byKey[k], w = weightOf(h);
      const target = Math.round(2 ** gScore(k) * 2) / 2;
      const diff = target - w;
      if (Math.abs(diff) < 0.5) continue;
      const nw = clamp(w + Math.sign(diff) * Math.min(1, Math.floor(Math.abs(diff) * 2) / 2), Math.min(w, G_MIN_W), Math.max(w, G_MAX_W));
      if (nw === 1) delete state.weights[k]; else state.weights[k] = nw;
      game.h[k].w = nw;
      undo.weights[k] = [w, nw];
      // Keep the hero's score where the model put it, even though the weight moved only part of the way.
    }
    game.rounds++;
    game.recent = [...ranked, ...game.recent].slice(0, G_RECENT);
    state.game = game;
    state.gameUndo = [undo, ...(state.gameUndo || [])].slice(0, G_UNDO);
    changed();
  }
  // Take back the latest choice: its learning, its weight changes, and show its heroes again.
  function undoChoice() {
    const u = (state.gameUndo || [])[0];
    if (!u) return;
    state.gameUndo = state.gameUndo.slice(1);
    for (const [k, [before, after]] of Object.entries(u.weights)) {
      if (!byKey[k] || weightOf(byKey[k]) !== after) continue;   // changed by hand since: leave it
      if (before === 1) delete state.weights[k]; else state.weights[k] = before;
    }
    game = state.game = cleanGame(u.game) || game;
    gameRound = { keys: u.keys.filter(k => byKey[k]), order: [] };
    changed();
    renderGame();
  }

  function renderGame() {
    const box = $('wyrHeroes');
    if (!gameRound) {
      const keys = pickMatchup();
      gameRound = keys && { keys, order: [] };
    }
    $('wyrUndo').disabled = !(state.gameUndo || []).length;
    $('wyrCount').textContent = game.rounds ? `${game.rounds} choice${game.rounds === 1 ? '' : 's'} made` : '';
    if (!gameRound) { box.innerHTML = '<p class="muted small">At least 2 heroes need a weight above 0.</p>'; return; }
    const { keys, order, last } = gameRound;
    const tap = TOUCH ? 'Tap' : 'Click';
    $('wyrHint').textContent = (keys.length === 3 ? `${tap} them from favorite to least favorite.` : `${tap} the one you would rather play.`)
      + (TOUCH ? ' Long-press for last.' : ' Right-click or Ctrl+click for last.');
    box.className = `wyr-heroes n${keys.length}`;
    box.innerHTML = keys.map(k => {
      const h = byKey[k], r = k === last ? keys.length - 1 : order.indexOf(k);
      return `<button class="wyr-hero${r >= 0 ? ' ranked' : ''}${k === last ? ' last' : ''}" data-k="${k}" aria-label="${esc(h.name)}">
        <img src="${imgCrop(k)}" alt="" draggable="false" onerror="this.onerror=null;this.src='${imgWide(k)}'">
        ${r >= 0 ? `<span class="wyr-rank">${['1st', '2nd', '3rd'][r]}</span>` : ''}
        <span class="wyr-name">${esc(h.name)}</span>
      </button>`;
    }).join('');
  }
  function nextRound() {
    gameRound = null;
    const box = $('wyrHeroes');
    box.classList.add('fade');
    setTimeout(() => { renderGame(); box.classList.remove('fade'); }, 180);
  }
  // Click: next place in the ranking (click a ranked hero again to undo). last: rank it at the bottom.
  function rankHero(k, last) {
    const g = gameRound, { keys, order } = g;
    const at = order.indexOf(k);
    if (last) {
      if (at >= 0) order.splice(at, 1);
      g.last = g.last === k ? null : k;
    } else if (g.last === k) {
      g.last = null;
    } else if (at >= 0) {
      order.splice(at);
    } else {
      order.push(k);
    }
    // One hero left unplaced: its place is known.
    const open = keys.filter(x => !order.includes(x) && x !== g.last);
    if (open.length === 1 && order.length + (g.last ? 1 : 0) === keys.length - 1) order.push(open[0]);
    renderGame();
    if (order.length + (g.last ? 1 : 0) === keys.length) {
      g.done = true;
      const ranked = [...order, ...(g.last ? [g.last] : [])];
      setTimeout(() => { learn(ranked); nextRound(); }, 320);
    }
  }
  function initGame() {
    if (state.game) game = state.game;
    renderGame();
    const wyr = $('wyrHeroes');
    let wTimer = 0, wLong = false, wTouch = false;
    wyr.addEventListener('click', e => {
      if (wLong) { wLong = false; return; }   // the long-press already ranked it
      const btn = e.target.closest('.wyr-hero');
      if (!btn || !gameRound || gameRound.done) return;
      rankHero(btn.dataset.k, e.ctrlKey || e.metaKey);
    });
    // Long-press on a phone ranks a hero last, like Ctrl+click. Timed here so Android's own menus never open.
    wyr.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      const btn = e.target.closest('.wyr-hero');
      if (!btn) return;
      wTouch = true; wLong = false;
      clearTimeout(wTimer);
      wTimer = setTimeout(() => {
        if (!gameRound || gameRound.done) return;
        wLong = true; navigator.vibrate?.(30);
        rankHero(btn.dataset.k, true);
      }, 500);
    });
    ['pointerup', 'pointercancel', 'pointermove'].forEach(t => wyr.addEventListener(t, e => {
      if (t !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) { clearTimeout(wTimer); if (t !== 'pointermove') setTimeout(() => { wTouch = false; }, 50); }
    }));
    // Right-click ranks last on desktop; on a phone the menu is just blocked.
    wyr.addEventListener('contextmenu', e => {
      const btn = e.target.closest('.wyr-hero');
      if (!btn) return;
      e.preventDefault();
      if (wTouch || !gameRound || gameRound.done) return;
      rankHero(btn.dataset.k, true);
    });
    $('wyrTie').addEventListener('click', () => { if (gameRound && !gameRound.done) { // Ranked heroes stay above the unranked ones, a last-ranked hero stays below them; the unranked ones tie.
      const { keys, order, last } = gameRound;
      const rest = keys.filter(k => !order.includes(k) && k !== last);
      learn([...order, ...rest, ...(last ? [last] : [])], order.length, order.length + rest.length); nextRound(); } });
    $('wyrUndo').addEventListener('click', () => {
      if (gameRound && gameRound.done) return;   // a choice is being saved
      $('wyrHeroes').classList.add('fade');
      setTimeout(() => { undoChoice(); $('wyrHeroes').classList.remove('fade'); }, 180);
    });
    $('wyrSkip').addEventListener('click', () => {
      if (gameRound) game.recent = [...gameRound.keys, ...game.recent].slice(0, G_RECENT);
      nextRound();
    });
  }

  // ---------- Sync across devices (private GitHub gist) ----------
  // Syncs Hero Weights and the mini-game's learning. The token stays on this device.
  const SYNC_KEY = 'dotaPicker.sync';
  const SYNC_FILE = 'dota-picker-sync.json';
  const SYNC_DESC = 'Dota Hero Picker sync (Hero Weights and mini-game learning)';
  let sync = {};            // { token, gistId, updatedAt, syncedAt }
  let syncSnap = '';        // what was last saved or pulled, to spot local changes
  let syncTimer = 0, syncBusy = false, syncMsg = '', syncReady = false;
  const syncSnapshot = () => JSON.stringify({ w: state.weights, g: state.game || null, p: state.myPicks, c: state.myPickCount, r: state.lastRoll || null });
  const syncSave = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); } catch { /* ignore */ } };
  async function gh(path, opts = {}) {
    const res = await fetch(`https://api.github.com${path}`, { cache: 'no-store', ...opts,
      headers: { Authorization: `Bearer ${sync.token}`, Accept: 'application/vnd.github+json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (res.status === 401) throw new Error('GitHub rejected the token. Check it has the gist permission and hasn\'t expired.');
    if (!res.ok) throw new Error(`GitHub error ${res.status}.`);
    return res.json();
  }
  // The shared copy as of this device's last sync, so a later sync can tell which side changed what.
  // { remote: the gist file's text then, local: this device's data then }
  const SYNC_BASE = 'dotaPicker.syncBase';
  let syncBase = null, syncAgain = false, syncCheckedAt = 0;
  const baseSave = () => { try { syncBase ? localStorage.setItem(SYNC_BASE, JSON.stringify(syncBase)) : localStorage.removeItem(SYNC_BASE); } catch { /* ignore */ } };
  const syncFields = () => ({ weights: state.weights, game: state.game || null, myPicks: state.myPicks, myPickCount: state.myPickCount, lastRoll: state.lastRoll || null });
  // Same data, same text, whatever order its keys were added in.
  const canon = x => JSON.stringify(x === undefined ? null : x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v));
  const sameData = (a, b) => canon(a) === canon(b);

  // Called by save(): a change gets synced a few seconds later.
  function syncNoteChange() {
    if (!syncReady) return;   // loading the app is not a change
    const snap = syncSnapshot();
    if (snap === syncSnap) return;
    syncSnap = snap;
    sync.updatedAt = Date.now();
    syncSave();
    if (sync.token && sync.gistId) { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncRun(), 3000); }
  }
  // Both devices changed something since they last synced: keep the changes from both.
  // B: the shared copy both started from, L: this device, R: the other device.
  function syncMerge(B, L, R) {
    const W = d => (d && d.weights) || {};
    const weights = {};
    for (const k of new Set([...Object.keys(W(B)), ...Object.keys(W(L)), ...Object.keys(W(R))])) {
      const from = W(L)[k] !== W(B)[k] ? W(L) : W(R);   // this device's change, else the other's
      if (k in from) weights[k] = from[k];
    }
    const gB = cleanGame(B.game), gL = cleanGame(L.game), gR = cleanGame(R.game);
    let g;
    if (!gL || !gR) g = gL || gR;
    else if (!gB) g = gL.rounds >= gR.rounds ? gL : gR;
    else if (sameData(gL, gB)) g = gR;
    else if (sameData(gR, gB)) g = gL;
    else {
      // Both learned: add up what each side learned since the shared copy.
      const add = (l, r, b) => l + r - b;
      g = { theta: gB.theta.map((b, f) => add(gL.theta[f], gR.theta[f], b)), h: {}, rounds: add(gL.rounds, gR.rounds, gB.rounds),
        recent: [...new Set([...gL.recent, ...gR.recent])].slice(0, G_RECENT) };
      for (const k of new Set([...Object.keys(gL.h), ...Object.keys(gR.h)])) {
        const l = gL.h[k], r = gR.h[k], b = gB.h[k];
        if (!l || !r) g.h[k] = l || r;
        else if (!b) g.h[k] = l.n >= r.n ? l : r;
        else if (sameData(l, b)) g.h[k] = r;
        else if (sameData(r, b)) g.h[k] = l;
        else g.h[k] = { ...l, b: add(l.b, r.b, b.b), n: add(l.n, r.n, b.n), w: k in weights ? weights[k] : 1 };
      }
    }
    const picks = sameData([L.myPicks, L.myPickCount], [B.myPicks, B.myPickCount]) ? R : L;
    const tL = (L.lastRoll && L.lastRoll.time) || 0, tR = (R.lastRoll && R.lastRoll.time) || 0;
    const lastRoll = tL > tR ? L.lastRoll : tR > tL ? R.lastRoll : sameData(L.lastRoll, B.lastRoll) ? R.lastRoll : L.lastRoll;
    return { weights, game: g, myPicks: picks.myPicks, myPickCount: picks.myPickCount, lastRoll };
  }
  function applyRemote(data) {
    const w = {};
    if (data.weights && typeof data.weights === 'object') {
      for (const [k, v] of Object.entries(data.weights)) if (byKey[k] && Number.isFinite(+v)) w[k] = clamp(+v, 0, MAX_WEIGHT);
    }
    state.weights = w;
    const g = cleanGame(data.game);
    if (!sameData(g, cleanGame(state.game))) {
      // The learning changed: its undo steps and the heroes on screen belong to the old one.
      state.gameUndo = [];
      if (g) { state.game = g; game = g; } else { delete state.game; game = { theta: Array(NFEAT).fill(0), h: {}, recent: [], rounds: 0 }; }
      gameRound = null;
    }
    if (Array.isArray(data.myPicks)) state.myPicks = [0, 1, 2, 3, 4].map(i => (byKey[data.myPicks[i]] ? data.myPicks[i] : null));
    if (Number.isInteger(data.myPickCount)) state.myPickCount = clamp(data.myPickCount, 1, 5);
    if (data.lastRoll) { restoreRoll(data.lastRoll); if (history.length) state.lastRoll = packRoll(history[0]); }
    sync.updatedAt = +data.updatedAt || Date.now();
    syncSnap = syncSnapshot();
    syncSave();
    changed();
    renderGame();
  }
  // Read the shared copy first, then bring in the other device's changes and upload this device's.
  // firstConnect: keep whichever side has more mini-game choices.
  async function syncRun(firstConnect, keepalive) {
    if (!sync.token) return;
    if (syncBusy) { syncAgain = true; return; }
    clearTimeout(syncTimer); syncTimer = 0;
    syncBusy = true; syncCheckedAt = Date.now(); renderSync();
    const upload = async (fields, how) => {
      const body = JSON.stringify({ v: 1, updatedAt: Date.now(), ...fields });
      const local = canon(fields);   // taken now: a change made during the upload still counts as unsynced
      if (how === 'create') {
        const made = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: SYNC_DESC, public: false, files: { [SYNC_FILE]: { content: body } } }) });
        sync.gistId = made.id;
      } else await gh(`/gists/${sync.gistId}`, { method: 'PATCH', keepalive: !!keepalive, body: JSON.stringify({ files: { [SYNC_FILE]: { content: body } } }) });
      syncBase = { remote: body, local };
    };
    try {
      if (!sync.gistId) {
        const list = await gh('/gists?per_page=100');
        sync.gistId = list.find(g => g.files && g.files[SYNC_FILE])?.id || '';
        syncSave();
      }
      if (!sync.gistId) await upload(syncFields(), 'create');
      else {
        const gist = await gh(`/gists/${sync.gistId}`);
        const text = (gist.files && gist.files[SYNC_FILE] && gist.files[SYNC_FILE].content) || '';
        let remote = null;
        try { remote = JSON.parse(text); } catch { /* missing or bad file: overwrite it */ }
        const rounds = d => (d && d.game && +d.game.rounds) || 0;
        let send = null;
        if (!remote || typeof remote !== 'object') send = syncFields();
        else if (firstConnect || !syncBase) {
          // No shared copy to compare with yet: keep the side with more choices, or (after an update) the newest.
          const useRemote = firstConnect ? rounds(remote) >= rounds(syncFields()) : (+remote.updatedAt || 0) > (sync.updatedAt || 0);
          if (useRemote) applyRemote(remote); else send = syncFields();
        } else {
          const remoteChanged = text !== syncBase.remote, localChanged = canon(syncFields()) !== syncBase.local;
          if (remoteChanged && localChanged) {
            let base = null;
            try { base = JSON.parse(syncBase.remote); } catch { /* ignore */ }
            applyRemote(syncMerge(base || {}, syncFields(), remote));
            send = syncFields();
          } else if (remoteChanged) applyRemote(remote);
          else if (localChanged) send = syncFields();
        }
        if (send) await upload(send);
        else syncBase = { remote: text, local: canon(syncFields()) };
      }
      sync.syncedAt = Date.now(); syncSave(); baseSave(); syncMsg = '';
    } catch (err) {
      syncMsg = err.message;
      if (/404/.test(err.message)) { sync.gistId = ''; syncBase = null; syncSave(); baseSave(); }   // gist deleted: a new one is made next time
    } finally {
      syncBusy = false; renderSync();
      if (syncAgain) { syncAgain = false; syncRun(); }
    }
  }
  // Coming back to the app (focus or unhiding) checks for the other device's changes, at most every 10 seconds.
  function syncCheck() { if (sync.token && Date.now() - syncCheckedAt > 10000) syncRun(); }
  function syncAgo(t) {
    const s = Math.round((Date.now() - t) / 1000);
    return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString();
  }
  function renderSync() {
    const on = !!sync.token;
    $('syncOpen').textContent = on ? (syncMsg ? 'Sync: Problem' : 'Sync: On') : 'Sync Across Devices';
    $('syncOpen').classList.toggle('warn', !!syncMsg);
    $('filtersToggle').classList.toggle('warn', !!syncMsg);   // on a phone the Sync button is inside Filters
    $('syncSetup').hidden = on;
    $('syncOn').hidden = !on;
    $('syncStatus').textContent = syncMsg || (syncBusy ? 'Syncing…' : sync.syncedAt ? `Last synced ${syncAgo(sync.syncedAt)}.` : 'Not synced yet.');
    $('syncStatus').classList.toggle('err', !!syncMsg);
  }
  function initSync() {
    try { sync = JSON.parse(localStorage.getItem(SYNC_KEY) || '{}') || {}; } catch { sync = {}; }
    try { syncBase = JSON.parse(localStorage.getItem(SYNC_BASE) || 'null'); } catch { syncBase = null; }
    if (!syncBase || typeof syncBase.remote !== 'string' || typeof syncBase.local !== 'string') syncBase = null;
    syncSnap = syncSnapshot();
    syncReady = true;
    renderSync();
    const dlg = $('syncDialog');
    $('syncOpen').addEventListener('click', () => { renderSync(); dlg.showModal(); });
    $('closeSync').addEventListener('click', () => dlg.close());
    $('syncConnect').addEventListener('click', async () => {
      const t = $('syncToken').value.trim();
      if (!t) { $('syncToken').focus(); return; }
      sync = { token: t, gistId: '', updatedAt: sync.updatedAt || 0 };
      $('syncToken').value = '';
      syncMsg = '';
      syncBase = null;
      await syncRun(true);
      if (syncMsg) { sync.token = ''; syncSave(); renderSync(); $('syncSetup').hidden = false; $('syncOn').hidden = true; }
    });
    $('syncNow').addEventListener('click', () => syncRun());
    $('syncOff').addEventListener('click', () => { sync = { updatedAt: sync.updatedAt }; syncBase = null; syncSave(); baseSave(); syncMsg = ''; renderSync(); });
    document.addEventListener('visibilitychange', () => {
      if (!sync.token) return;
      if (document.visibilityState === 'visible') syncCheck();
      else if (syncTimer) syncRun(false, true);   // send pending changes before the app is closed
    });
    window.addEventListener('focus', syncCheck);   // a desktop window that was open but in the background
    if (sync.token) syncRun();
  }

  function init() {
    load();
    document.body.classList.toggle('touch', TOUCH);
    if (TOUCH) { $('quick-team').placeholder = 'Add a teammate'; $('quick-enemy').placeholder = 'Add an enemy'; $('quick-picks').placeholder = 'Add a hero'; }
    $('resultsHint').textContent = TOUCH ? 'Tap a hero to make it your pick. Long-press marks it Not Picking.'
      : 'Click a hero to make it your pick. Ctrl+click marks it Not Picking.';
    showUpdated();
    renderRoleFilters();
    renderPosFilters();
    $('suspense').checked = state.suspense;
    changed();
    renderTeam();
    initGame();
    restoreRoll(state.lastRoll);
    initSync();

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
    $('againBtn').addEventListener('click', doRoll);
    $('addResultBtn').addEventListener('click', () => { if (!rolling && current) openChooser('extra', 0); });
    $('backBtn').addEventListener('click', () => { if (!rolling) setMode(false); });
    $('historyList').addEventListener('click', e => {
      const b = e.target.closest('button[data-h]');
      if (b) showEntry(history.find(h => String(h.id) === b.dataset.h));
    });
    $('toDraft').addEventListener('click', () => $('draft').scrollIntoView({ behavior: 'smooth', block: 'start' }));
    let fitQueued = false;
    window.addEventListener('resize', () => {
      if (fitQueued) return;
      fitQueued = true;
      requestAnimationFrame(() => { fitQueued = false; setTopbarH(); fitResults(); placeTags(); });
    });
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
      if ($('weightsDialog').open || $('chooseDialog').open || $('syncDialog').open) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (['input', 'select', 'textarea', 'button'].includes(tag)) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); doRoll(); }
      // T / E jump to the team or enemy quick-add box on the results screen.
      const q = { t: 'quick-team', e: 'quick-enemy' }[e.key.toLowerCase()];
      if (q && !e.ctrlKey && !e.metaKey && !e.altKey && document.body.classList.contains('results-mode')) {
        e.preventDefault();
        $(q).scrollIntoView({ behavior: 'smooth', block: 'start' });
        $(q).focus({ preventScroll: true });
      }
      if (e.key === 'Escape' && document.body.classList.contains('results-mode') && !rolling) setMode(false);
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
      openChooser('myPicks', i);
    });
    $('teamSlots').addEventListener('click', e => {
      const slot = e.target.closest('.myslot');
      if (!slot || slot.classList.contains('yourhero')) return;
      const i = +slot.dataset.i;
      if (e.target.closest('.clear')) { state.team[i] = null; save(); renderTeam(); return; }
      openChooser('team', i);
    });
    // Result cards: click = your pick for the game (toggle); Ctrl+click, right-click or long-press = not picking this hero.
    function toggleCard(card, choose) {
      if (rolling || !card || card.classList.contains('spinning')) return;
      if (choose) {
        const was = card.classList.contains('chosen');
        document.querySelectorAll('#results .card.chosen').forEach(c => c.classList.remove('chosen'));
        if (!was) card.classList.remove('benched');
        card.classList.toggle('chosen', !was);
      } else {
        card.classList.remove('chosen');
        card.classList.toggle('benched');
      }
      renderTeam();
    }
    $('results').addEventListener('click', e => {
      if (longPressed) { longPressed = false; return; }   // the long-press already marked it
      toggleCard(e.target.closest('.card'), !(e.ctrlKey || e.metaKey));
    });
    // Long-press on a phone marks a card Not Picking. Timed here so Android's own menus never open.
    let pressTimer = 0, longPressed = false, pressTouch = false;
    $('results').addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      const card = e.target.closest('.card');
      if (!card) return;
      pressTouch = true; longPressed = false;
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => { longPressed = true; navigator.vibrate?.(30); toggleCard(card, false); }, 500);
    });
    ['pointerup', 'pointercancel', 'pointermove'].forEach(t => $('results').addEventListener(t, e => {
      if (t !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) { clearTimeout(pressTimer); if (t !== 'pointermove') setTimeout(() => { pressTouch = false; }, 50); }
    }));
    // Right-click marks Not Picking on desktop; on a phone the menu is just blocked.
    $('results').addEventListener('contextmenu', e => {
      const card = e.target.closest('.card');
      if (!card) return;
      e.preventDefault();
      if (!pressTouch) toggleCard(card, false);
    });
    $('teamSlots').addEventListener('click', e => {
      if (e.target.closest('.yourhero .clear')) {
        document.querySelectorAll('#results .card.chosen').forEach(c => c.classList.remove('chosen'));
        renderTeam();
      }
    });

    $('enemySlots').addEventListener('click', e => {
      const slot = e.target.closest('.myslot');
      if (!slot) return;
      const i = +slot.dataset.i;
      if (e.target.closest('.clear')) { state.enemy[i] = null; save(); renderTeam(); return; }
      openChooser('enemy', i);
    });
    // Quick add: type heroes one after another (or comma-separated) and press Enter after each.
    // The same box adds to Your Picks (only its open slots, repeats of the Draft Helper allowed).
    document.querySelectorAll('.quick').forEach(box => {
      const list = box.dataset.list, isPicks = list === 'myPicks';
      const input = box.querySelector('input'), sug = box.querySelector('.quick-sug');
      let sel = 0, matches = [];
      const slots = () => (isPicks ? state.myPicks.slice(0, state.myPickCount) : state[list]);
      const taken = () => new Set((isPicks ? slots() : [...state.team, ...state.enemy]).filter(Boolean));
      const full = () => !slots().includes(null);
      const after = () => { if (isPicks) changed(); else { save(); renderTeam(); } };
      const find = q => searchHeroes(q).filter(h => !taken().has(h.key));
      function show(msg) {
        const q = input.value.split(',').pop().trim();
        matches = q ? find(q).slice(0, 6) : [];
        sel = Math.min(sel, Math.max(0, matches.length - 1));
        if (!msg && q && !matches.length) {
          const best = searchHeroes(q)[0];
          msg = best ? `${best.name} is already picked` : 'No hero matches';
        }
        sug.innerHTML = msg ? `<span class="quick-msg">${esc(msg)}</span>`
          : full() && document.activeElement === input ? '<span class="quick-msg">All slots are filled. Backspace removes the last hero.</span>'
          : matches.map((h, i) => `<button type="button" data-k="${h.key}" class="${i === sel ? 'sel' : ''}" tabindex="-1">
              <img src="${imgIcon(h.key)}" alt="">${esc(h.name)}</button>`).join('');
      }
      function add(k) {
        const i = slots().indexOf(null);
        if (i < 0 || !byKey[k] || taken().has(k)) return false;
        state[list][i] = k;
        after();
        return true;
      }
      input.addEventListener('input', () => { sel = 0; show(); });
      input.addEventListener('focus', () => show());
      input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) sug.innerHTML = ''; }, 150));
      input.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (matches.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length; show(); }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const parts = input.value.split(',').map(t => t.trim()).filter(Boolean);
          if (!parts.length) { input.blur(); return; }   // Enter on an empty box closes it
          const missed = [];
          parts.forEach((t, j) => {
            const h = j === parts.length - 1 && matches[sel] ? matches[sel] : find(t)[0];
            if (!h || !add(h.key)) missed.push(t);
          });
          input.value = ''; sel = 0;
          show(missed.length ? (full() ? `Full: couldn't add ${missed.join(', ')}` : `No match for ${missed.join(', ')}`) : '');
        } else if (e.key === 'Backspace' && !input.value) {
          const last = slots().map((k, i) => (k ? i : -1)).filter(i => i >= 0).pop();
          if (last !== undefined) { state[list][last] = null; after(); show(); }
        } else if (e.key === 'Escape') {
          e.stopPropagation(); input.value = ''; input.blur();
        }
      });
      sug.addEventListener('pointerdown', e => e.preventDefault());   // keep the keyboard open on phones
      sug.addEventListener('click', e => {
        const b = e.target.closest('button[data-k]');
        if (!b) return;
        add(b.dataset.k);
        const parts = input.value.split(',');
        parts.pop();
        input.value = parts.length ? parts.join(',') + ', ' : '';
        sel = 0; show(); input.focus();
      });
    });

    $('enemyClear').addEventListener('click', () => { state.enemy = [null, null, null, null, null]; save(); renderTeam(); });
    $('teamClear').addEventListener('click', () => { state.team = [null, null, null, null]; save(); renderTeam(); });
    function openChooser(list, i) {
      chooseTarget = { list, i };
      $('chooseSearch').value = '';
      renderChoose();
      choose.showModal();
      $('chooseSearch').focus();
    }
    $('chooseSearch').addEventListener('input', renderChoose);
    $('chooseSearch').addEventListener('keydown', e => {
      if (e.key === 'Enter') { const b = $('chooseList').querySelector('button'); if (b) b.click(); }
    });
    $('chooseList').addEventListener('click', e => {
      const b = e.target.closest('button[data-k]');
      if (!b) return;
      choose.close();
      if (chooseTarget.list === 'extra') { addResultCard(b.dataset.k); return; }
      state[chooseTarget.list][chooseTarget.i] = b.dataset.k;
      changed();
      renderTeam();
    });
    $('closeChoose').addEventListener('click', () => choose.close());
    choose.addEventListener('click', e => { if (e.target === choose) choose.close(); });

    // Weights dialog
    const dlg = $('weightsDialog');
    $('openWeights').addEventListener('click', () => { renderWeights(); dlg.showModal(); });
    $('closeWeights').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    ['weightSearch', 'weightOnlyMatching', 'weightOnlyChanged', 'weightSort'].forEach(id => $(id).addEventListener('input', renderWeights));
    $('weightList').addEventListener('click', e => {
      const b = e.target.closest('button[data-d]');
      if (!b) return;
      const k = b.closest('.wrow').dataset.k;
      const cur = weightOf(byKey[k]);
      const d = +b.dataset.d;
      setWeight(k, cur + (cur < 1 || (cur === 1 && d < 0) ? 0.5 * d : d));
      bulkUndo(null);
      changed();
    });
    $('weightList').addEventListener('change', e => {
      if (e.target.matches('input')) { setWeight(e.target.closest('.wrow').dataset.k, e.target.value); bulkUndo(null); changed(); }
    });
    // The buttons that change many weights at once can be taken back while the dialog is open.
    // The mini-game's learning is saved too, since it re-anchors to changed weights.
    let weightsBefore = null;
    function bulkUndo(text) {
      weightsBefore = text ? { weights: { ...state.weights }, game: state.game ? JSON.parse(JSON.stringify(state.game)) : null } : null;
      $('weightsUndo').hidden = !text;
      $('weightsUndoText').textContent = text || '';
    }
    const bulk = (text, fn) => () => { bulkUndo(text); fn(); changed(); renderWeights(); };
    $('weightsReset').addEventListener('click', bulk('All weights reset to 1.', () => { state.weights = {}; }));
    $('weightsZero').addEventListener('click', bulk('All weights set to 0.', () => HEROES.forEach(h => setWeight(h.key, 0))));
    $('weightsShownOne').addEventListener('click', bulk('Shown heroes set to 1.', () => shownKeys().forEach(k => setWeight(k, 1))));
    $('weightsShownZero').addEventListener('click', bulk('Shown heroes set to 0.', () => shownKeys().forEach(k => setWeight(k, 0))));
    $('weightsUndoBtn').addEventListener('click', () => {
      if (!weightsBefore) return;
      state.weights = weightsBefore.weights;
      const g = cleanGame(weightsBefore.game);
      if (g) { state.game = g; game = g; }
      bulkUndo(null);
      changed(); renderWeights();
    });
    dlg.addEventListener('close', () => bulkUndo(null));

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
