// Wer ist der Spion? (Who is the spy?) – Version 2
// Flow: setup → per player: "ready?" gate → role (press and hold) → round with timer → next round.
// UI texts are German on purpose; the game is played in German.
(function () {
  'use strict';

  const VERSION = '2.0.6';
  const NEWS_VERSION = '2.0.6';   // bump only when the "what's new" dialog should show again
  const KEY = { settings: 'spy.v2.settings', used: 'spy.v2.used', news: 'spy.v2.news' };
  const LIMITS = { players: [3, 20], minutes: [0, 20] };
  const GATE_LOCK_MS = 1200;   // how long "Ich bin …" stays locked so nobody taps through by accident
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Storage (fails silently if the browser blocks it) ----------
  const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } }
  };

  // ---------- Load location packs ----------
  const packs = [];
  window.Spy = {
    pack(def) {
      // a pack holds either locations (with roles) or words (with hints for the spy)
      const kind = def.kind === 'words' ? 'words' : 'places';
      const { places, problems } = window.SpyParse(def.words || def.places);
      problems.forEach((p) => console.warn(`[${def.id}] ${p}`));
      packs.push({ id: def.id, kind, name: def.name, icon: def.icon || '📍', places });
    }
  };

  function loadPacks() {
    const ids = window.SPY_PACKS || [];
    return Promise.all(ids.map((id) => new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = `packs/${id}.js?v=${VERSION}`;
      s.onload = resolve;
      s.onerror = () => { console.warn(`Pack ${id} could not be loaded`); resolve(); };
      document.head.appendChild(s);
    }))).then(() => {
      packs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      const seen = new Set();   // count duplicates across packs of the same kind only once
      packs.forEach((p) => {
        p.places = p.places.filter((pl) => {
          const k = `${p.kind}:${norm(pl.name)}`;
          if (seen.has(k)) { console.warn(`Duplicate location ignored: ${pl.name} (${p.id})`); return false; }
          seen.add(k); return true;
        });
      });
    });
  }
  const norm = (s) => s.toLowerCase().replace(/[^a-zäöüß0-9]/g, '');

  // ---------- Settings ----------
  const defaults = { mode: 'places', players: 4, spies: 1, minutes: 8, roles: true, hints: false, useNames: false, names: [], packs: null };
  const settings = Object.assign({}, defaults, store.get(KEY.settings, {}));
  const save = () => store.set(KEY.settings, settings);
  // Player count handed over by the lobby (?players=N): used once, then removed from the address
  const takePlayers = (lo, hi) => {
    try {
      const u = new URL(location.href);
      const n = parseInt(u.searchParams.get('players'), 10);
      if (!u.searchParams.has('players')) return null;
      u.searchParams.delete('players');
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
      return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
    } catch (e) { return null; }
  };
  const handed = takePlayers(...LIMITS.players);
  if (handed) { settings.players = handed; save(); }
  const isWords = () => settings.mode === 'words';
  const T = {   // texts that differ between the two modes
    places: { thing: 'Ort', things: 'Orte', packErr: 'Wähle mindestens ein Ortspaket.', here: 'Du bist hier:', find: 'Finde den Ort heraus', was: 'Der Ort war',
      modeHint: 'Alle kennen den Ort, nur der Spion nicht.', hintDesc: 'Der Spion erfährt die Kategorie des Ortes, z. B. „Essen & Trinken“.',
      rules: 'Stellt euch reihum Fragen zum Ort. Die Spione versuchen, den Ort zu erraten, ohne aufzufliegen. Wer jemanden verdächtigt, startet eine Abstimmung.' },
    words: { thing: 'Begriff', things: 'Begriffe', packErr: 'Wähle mindestens ein Begriffspaket.', here: 'Dein Begriff:', find: 'Finde den Begriff heraus', was: 'Der Begriff war',
      modeHint: 'Alle kennen den Begriff, nur der Spion nicht.', hintDesc: 'Der Spion bekommt ein Stichwort zum Begriff, damit er mitreden kann.',
      rules: 'Sagt reihum ein Wort oder stellt eine Frage zum Begriff, ohne ihn zu verraten. Die Spione bluffen und versuchen, den Begriff zu erraten. Wer jemanden verdächtigt, startet eine Abstimmung.' }
  };
  const t = () => T[settings.mode] || T.places;

  // ---------- Animation helpers ----------
  const $ = (id) => document.getElementById(id);

  // Split text into letters that fly in staggered
  function splitText(el, text) {
    el.textContent = '';
    el.setAttribute('aria-label', text);
    let c = 0;
    text.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(' ')); c++; return; }
      const word = document.createElement('span');   // keep words together so lines only break between words
      word.className = 'w';
      word.setAttribute('aria-hidden', 'true');
      [...part].forEach((ch) => {
        const s = document.createElement('span');
        s.className = 'ch';
        s.style.setProperty('--c', c++);
        s.textContent = ch;
        word.appendChild(s);
      });
      el.appendChild(word);
    });
  }
  // Restart an animation (remove class, force reflow, add again)
  function replay(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }
  // Set the stagger index for entrance animations
  function stagger(selector, root = document) {
    root.querySelectorAll(selector).forEach((el, i) => el.style.setProperty('--i', i));
  }
  // Paper confetti in the game colours
  function confetti(x, y, n = 28) {
    if (reduceMotion) return;
    const fx = $('fx');
    const colors = ['#e8d5a3', '#d4bb7c', '#c8323a', '#c9d3e0', '#f2c14e'];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('span');
      c.className = 'confetti';
      const a = Math.random() * Math.PI * 2;
      const d = 90 + Math.random() * 180;
      c.style.left = `${x}px`;
      c.style.top = `${y}px`;
      c.style.background = colors[i % colors.length];
      c.style.setProperty('--dx', `${Math.cos(a) * d}px`);
      c.style.setProperty('--dy', `${Math.sin(a) * d + 160}px`);
      c.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
      c.style.setProperty('--dur', `${1 + Math.random() * 0.8}s`);
      fx.appendChild(c);
      setTimeout(() => c.remove(), 2000);
    }
  }
  const centerOf = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  // Ripple when tapping buttons
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.btn, .fx-press');
    if (!btn || btn.disabled || reduceMotion) return;
    const r = btn.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2.2;
    const rip = document.createElement('span');
    rip.className = 'ripple';
    rip.style.width = rip.style.height = `${size}px`;
    rip.style.left = `${e.clientX - r.left - size / 2}px`;
    rip.style.top = `${e.clientY - r.top - size / 2}px`;
    btn.appendChild(rip);
    setTimeout(() => rip.remove(), 650);
  });

  const screens = { setup: $('screen-setup'), gate: $('screen-gate'), deal: $('screen-deal'), play: $('screen-play') };
  function show(name) {
    Object.values(screens).forEach((s) => s.classList.remove('is-active'));
    const el = screens[name];
    void el.offsetWidth;   // restart the entrance animation every time
    el.classList.add('is-active');
    window.scrollTo(0, 0);
    if (name === 'setup') { replayPackEntrance(); renderLocalInfo(); }
  }

  // Pack chips fly in once each time the setup screen appears; after that the entrance is switched off
  let packsEnteredTimer = null;
  function replayPackEntrance() {
    const box = $('packs');
    box.classList.remove('entered');
    clearTimeout(packsEnteredTimer);
    packsEnteredTimer = setTimeout(() => box.classList.add('entered'), 350 + packs.length * 30 + 600);
  }

  const playerName = (i) => (settings.useNames && (settings.names[i] || '').trim()) || `Spieler ${i + 1}`;

  // ---------- Setup screen ----------
  function clampSettings() {
    settings.players = Math.min(LIMITS.players[1], Math.max(LIMITS.players[0], settings.players));
    settings.spies = Math.min(Math.max(1, settings.players - 2), Math.max(1, settings.spies));
    settings.minutes = Math.min(LIMITS.minutes[1], Math.max(LIMITS.minutes[0], settings.minutes));
  }

  function setOut(id, text, dir) {
    const el = $(id);
    if (el.textContent === String(text)) return;
    el.textContent = text;
    if (dir) replay(el, dir > 0 ? 'bump-up' : 'bump-down');
  }

  function renderSetup(changed, dir) {
    clampSettings();
    setOut('out-players', settings.players, changed === 'players' || changed === 'spies' ? dir : 0);
    setOut('out-spies', settings.spies, changed === 'spies' || changed === 'players' ? dir : 0);
    setOut('out-minutes', settings.minutes ? `${settings.minutes} Min.` : 'Aus', changed === 'minutes' ? dir : 0);
    document.querySelector('[data-step="players"][data-dir="-1"]').disabled = settings.players <= LIMITS.players[0];
    document.querySelector('[data-step="players"][data-dir="1"]').disabled = settings.players >= LIMITS.players[1];
    document.querySelector('[data-step="spies"][data-dir="-1"]').disabled = settings.spies <= 1;
    document.querySelector('[data-step="spies"][data-dir="1"]').disabled = settings.spies >= settings.players - 2;
    document.querySelector('[data-step="minutes"][data-dir="-1"]').disabled = settings.minutes <= LIMITS.minutes[0];
    document.querySelector('[data-step="minutes"][data-dir="1"]').disabled = settings.minutes >= LIMITS.minutes[1];
    $('opt-roles').checked = settings.roles;
    $('opt-hints').checked = settings.hints;
    $('opt-names').checked = settings.useNames;
    renderMode();
    renderNames();
    renderPacks();
    validate();
  }

  function renderMode(animate) {
    const box = document.querySelector('.mode');
    box.dataset.mode = settings.mode;
    box.querySelectorAll('.mode-opt').forEach((b) => b.setAttribute('aria-checked', b.dataset.mode === settings.mode));
    $('row-roles').hidden = isWords();
    $('packs-title').textContent = t().things;
    $('hint-desc').textContent = t().hintDesc;
    const hint = $('mode-hint');
    hint.textContent = t().modeHint;
    if (animate) replay(hint, 'swap');
  }
  document.querySelectorAll('.mode-opt').forEach((b) => b.addEventListener('click', () => {
    if (settings.mode === b.dataset.mode) return;
    settings.mode = b.dataset.mode;
    save();
    renderMode(true);
    const box = $('packs');
    box.textContent = '';   // rebuild chips for the other kind
    shownTotal = 0;
    renderPacks();
    validate();
    replayPackEntrance();
    if (navigator.vibrate) navigator.vibrate(10);
  }));

  function renderNames() {
    const box = $('names');
    box.hidden = !settings.useNames;
    if (!settings.useNames) return;
    const inputs = box.querySelectorAll('input');
    if (inputs.length === settings.players) return;
    box.textContent = '';
    for (let i = 0; i < settings.players; i++) {
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 24;
      input.placeholder = `Spieler ${i + 1}`;
      input.setAttribute('aria-label', `Name von Spieler ${i + 1}`);
      input.style.setProperty('--i', i);
      input.value = settings.names[i] || '';
      input.addEventListener('input', () => { settings.names[i] = input.value; save(); });
      box.appendChild(input);
    }
  }

  const modePacks = () => packs.filter((p) => p.kind === settings.mode);
  // selection is stored for both kinds together; this returns the selected packs of the current mode
  function selectedIds() {
    const mine = modePacks();
    if (!Array.isArray(settings.packs)) return mine.map((p) => p.id);
    return settings.packs.filter((id) => mine.some((p) => p.id === id));
  }
  function setSelected(idsOfMode) {
    const others = Array.isArray(settings.packs)
      ? settings.packs.filter((id) => !modePacks().some((p) => p.id === id))
      : packs.filter((p) => p.kind !== settings.mode).map((p) => p.id);
    const set = new Set([...others, ...idsOfMode]);
    settings.packs = packs.map((p) => p.id).filter((id) => set.has(id));
  }

  let shownTotal = 0;
  function countUp(el, from, to, suffix) {
    if (reduceMotion || from === to) { el.textContent = `${to}${suffix}`; return; }
    const start = performance.now();
    const dur = 450;
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = `${Math.round(from + (to - from) * e)}${suffix}`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function renderPacks(poppedId) {
    const box = $('packs');
    const sel = new Set(selectedIds());
    if (!box.children.length) {
      modePacks().forEach((p, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pack';
        b.dataset.id = p.id;
        b.style.setProperty('--i', i);
        const icon = document.createElement('span'); icon.textContent = p.icon; icon.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span'); name.textContent = p.name;
        const count = document.createElement('span'); count.className = 'count'; count.textContent = p.places.length;
        b.append(icon, name, count);
        b.addEventListener('click', () => {
          const now = new Set(selectedIds());
          now.has(p.id) ? now.delete(p.id) : now.add(p.id);
          setSelected([...now]);
          save(); renderPacks(p.id); validate();
        });
        b.addEventListener('animationend', () => b.classList.remove('pop'));
        box.appendChild(b);
      });
    }
    box.querySelectorAll('.pack').forEach((b) => {
      b.setAttribute('aria-pressed', sel.has(b.dataset.id));
      if (b.dataset.id === poppedId) replay(b, 'pop');
    });
    const total = modePacks().reduce((n, p) => n + p.places.length, 0);
    const chosen = modePacks().filter((p) => sel.has(p.id)).reduce((n, p) => n + p.places.length, 0);
    countUp($('pack-summary'), shownTotal, chosen, ` von ${total}`);
    shownTotal = chosen;
  }

  function validate() {
    const err = selectedIds().length ? '' : t().packErr;
    $('setup-error').textContent = err;
    $('btn-start').disabled = !!err;
    return !err;
  }

  document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
    const dir = Number(b.dataset.dir);
    settings[b.dataset.step] += dir;
    save(); renderSetup(b.dataset.step, dir);
  }));
  $('opt-roles').addEventListener('change', (e) => { settings.roles = e.target.checked; save(); });
  $('opt-hints').addEventListener('change', (e) => { settings.hints = e.target.checked; save(); });
  $('opt-names').addEventListener('change', (e) => { settings.useNames = e.target.checked; save(); renderNames(); });
  $('packs-all').addEventListener('click', () => {
    setSelected(modePacks().map((p) => p.id)); save(); renderPacks(); validate();
    document.querySelectorAll('.pack').forEach((b, i) => setTimeout(() => replay(b, 'pop'), i * 18));
  });
  $('packs-none').addEventListener('click', () => { setSelected([]); save(); renderPacks(); validate(); });

  // ---------- Draw a location without repeats ----------
  function drawPlace() {
    const sel = new Set(selectedIds());
    const pool = [];
    modePacks().forEach((p) => { if (sel.has(p.id)) p.places.forEach((pl) => pool.push({ ...pl, pack: p.name, key: `${p.id}:${norm(pl.name)}` })); });
    const used = new Set(store.get(KEY.used, []));
    let available = pool.filter((pl) => !used.has(pl.key));
    if (!available.length) {          // every selected location was used → start over
      pool.forEach((pl) => used.delete(pl.key));
      available = pool;
    }
    const place = available[Math.floor(Math.random() * available.length)];
    used.add(place.key);
    store.set(KEY.used, [...used]);
    return place;
  }

  const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

  // ---------- Prepare a round ----------
  let round = null;

  function newRound() {
    const place = drawPlace();
    const order = shuffle([...Array(settings.players).keys()]);
    const spies = new Set(order.slice(0, settings.spies));
    const words = isWords();
    const roles = words ? [] : shuffle([...place.roles]);
    let r = 0;
    // spy hint: in word mode one of the word's hints, in location mode the pack's category
    const hint = !settings.hints ? '' : (words
      ? (place.roles.length ? place.roles[Math.floor(Math.random() * place.roles.length)] : place.pack)
      : place.pack);
    const cards = [...Array(settings.players).keys()].map((i) => spies.has(i)
      ? { spy: true, hint }
      : { spy: false, role: !words && settings.roles && roles.length ? roles[r++ % roles.length] : '' });
    round = { place, spies, cards, words, hint, current: 0, starter: Math.floor(Math.random() * settings.players) };
    showGate();
  }

  // ---------- "Player X – ready?" gate ----------
  let gateTimer = null;
  function showGate() {
    closeCard(true);
    const i = round.current;
    const name = playerName(i);
    $('gate-progress').textContent = `${i + 1} von ${settings.players}`;
    splitText($('gate-name'), name);
    $('gate-name-inline').textContent = name;
    $('gate-name-inline2').textContent = name;
    $('gate-btn-label').textContent = `Ich bin ${name}`;
    const btn = $('btn-gate');
    btn.disabled = true;
    btn.style.setProperty('--lock-ms', `${GATE_LOCK_MS}ms`);
    btn.classList.remove('is-locking', 'btn-enabled-flash');
    void btn.offsetWidth;
    btn.classList.add('is-locking');
    clearTimeout(gateTimer);
    gateTimer = setTimeout(() => {
      btn.disabled = false;
      btn.classList.remove('is-locking');
      replay(btn, 'btn-enabled-flash');
    }, GATE_LOCK_MS);
    show('gate');
  }
  $('btn-gate').addEventListener('click', () => { if (!$('btn-gate').disabled) showDeal(); });

  // ---------- Role reveal by press and hold ----------
  const dossier = $('dossier');
  const hold = $('btn-hold');
  let holdTimer = null;
  let isOpen = false;

  function showDeal() {
    closeCard(true);
    const i = round.current;
    const name = playerName(i);
    $('deal-progress').textContent = `${i + 1} von ${settings.players}`;
    $('deal-name').textContent = name;
    $('flap-name').textContent = name;
    const next = $('btn-next');
    next.disabled = true;
    next.textContent = i === settings.players - 1 ? 'Runde starten' : `Weitergeben an ${playerName(i + 1)}`;
    show('deal');
  }

  function fillCard() {
    const card = round.cards[round.current];
    dossier.classList.toggle('is-spy', card.spy);
    $('card-emoji').textContent = card.spy ? '🕵🏽' : (round.place.emoji || '📍');
    const tx = T[round.words ? 'words' : 'places'];
    $('card-label').textContent = card.spy
      ? (settings.spies > 1 ? `Ihr seid ${settings.spies} Spione. ${tx.find}.` : `${tx.find}, ohne aufzufliegen.`)
      : tx.here;
    if (card.spy) $('card-place').textContent = '';
    else splitText($('card-place'), round.place.name);
    const roleEl = $('card-role');
    roleEl.textContent = '';
    if (card.spy && card.hint) {
      const h = document.createElement('span');
      h.className = 'dossier-hint';
      h.textContent = `Hinweis: ${card.hint}`;
      roleEl.appendChild(h);
    } else if (!card.spy && card.role) roleEl.textContent = `Deine Rolle: ${card.role}`;
  }

  function clearCard() {
    ['card-emoji', 'card-label', 'card-place', 'card-role'].forEach((id) => { $(id).textContent = ''; });
    $('card-place').removeAttribute('aria-label');
    dossier.classList.remove('is-spy');
  }

  let clearTimer = null;
  function openCard() {
    clearTimeout(clearTimer);
    fillCard();
    isOpen = true;
    dossier.classList.remove('is-holding');
    dossier.classList.add('is-open');
    hold.classList.add('is-open');
    $('dossier-inside').setAttribute('aria-hidden', 'false');
    if (navigator.vibrate) navigator.vibrate(round.cards[round.current].spy ? [40, 60, 80] : 30);
    const next = $('btn-next');
    if (next.disabled) { next.disabled = false; replay(next, 'btn-enabled-flash'); }
  }

  function closeCard(immediate) {
    clearTimeout(holdTimer);
    hold.classList.remove('is-holding', 'is-open');
    dossier.classList.remove('is-holding');
    if (immediate) {   // jump closed without the fold animation (e.g. next player)
      dossier.classList.add('no-anim');
      dossier.classList.remove('is-open');
      void dossier.offsetWidth;
      dossier.classList.remove('no-anim');
    } else {
      dossier.classList.remove('is-open');   // CSS transition folds the flap back down
    }
    $('dossier-inside').setAttribute('aria-hidden', 'true');
    isOpen = false;
    clearTimeout(clearTimer);
    if (immediate) clearCard();
    else clearTimer = setTimeout(clearCard, 550); // clear only once the folder is closed
  }

  const holdMs = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hold-ms')) || 450;
  function startHold() {
    if (isOpen) return;
    hold.classList.add('is-holding');
    dossier.classList.add('is-holding');
    holdTimer = setTimeout(openCard, holdMs());
  }
  function endHold() { if (hold.classList.contains('is-holding') || isOpen) closeCard(false); }

  hold.addEventListener('pointerdown', (e) => { e.preventDefault(); hold.setPointerCapture(e.pointerId); startHold(); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => hold.addEventListener(t, endHold));
  hold.addEventListener('contextmenu', (e) => e.preventDefault());
  hold.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); } });
  hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && isOpen) closeCard(true); });

  $('btn-next').addEventListener('click', () => {
    closeCard(true);
    round.current++;
    if (round.current < settings.players) showGate();
    else startPlay();
  });

  // ---------- Round screen ----------
  let clock = { total: 0, remaining: 0, deadline: 0, running: false, tick: null };
  let audioCtx = null;
  let wakeLock = null;
  const RING = 628.3;

  function startPlay() {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); } catch { audioCtx = null; }
    $('play-info').textContent = settings.spies > 1 ? `${settings.spies} Spione sind unter euch` : '1 Spion ist unter euch';
    $('reveal-card').classList.remove('is-flipped');
    $('btn-reveal').disabled = false;
    $('reveal-place').textContent = `${round.place.emoji} ${round.place.name}`;
    $('reveal-label').textContent = T[round.words ? 'words' : 'places'].was;
    $('rules').textContent = T[round.words ? 'words' : 'places'].rules;
    const spyNames = [...round.spies].sort((a, b) => a - b).map(playerName);
    $('reveal-spies').textContent = `${spyNames.length > 1 ? 'Spione' : 'Spion'}: ${spyNames.join(', ')}`;
    const hasClock = settings.minutes > 0;
    $('clock-wrap').hidden = !hasClock;
    $('clock-actions').hidden = !hasClock;
    $('btn-pause').disabled = false;
    show('play');
    requestWakeLock();
    spinStarter();
    if (hasClock) { clock.total = clock.remaining = settings.minutes * 60000; resumeClock(); }
  }

  // Pick the starting player like a slot machine
  function spinStarter() {
    const el = $('starter-name');
    const target = round.starter;
    if (reduceMotion || settings.players < 2) { el.textContent = playerName(target); return; }
    let step = 0;
    const steps = 14 + settings.players + Math.floor(Math.random() * settings.players);
    let idx = (target - steps % settings.players + settings.players * 10) % settings.players;
    const tick = () => {
      idx = (idx + 1) % settings.players;
      el.textContent = playerName(idx);
      replay(el, 'spin');
      step++;
      if (step < steps) setTimeout(tick, 50 + Math.pow(step / steps, 3) * 260);
      else {
        el.textContent = playerName(target);
        replay(el, 'landed');
        const [x, y] = centerOf(el);
        confetti(x, y, 22);
        if (navigator.vibrate) navigator.vibrate(20);
      }
    };
    setTimeout(tick, 400);
  }

  function fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function renderClock() {
    const left = clock.running ? clock.deadline - Date.now() : clock.remaining;
    const wrap = $('clock-wrap');
    $('clock').textContent = fmt(left);
    $('clock-fill').style.strokeDashoffset = `${RING * (1 - Math.max(0, left) / (clock.total || 1))}`;
    wrap.classList.toggle('is-low', left <= 60000 && left > 0);
    wrap.classList.toggle('is-over', left <= 0);
    wrap.classList.toggle('is-paused', !clock.running && left > 0);
    if (left <= 0 && clock.running) { stopClock(); clock.remaining = 0; timeUp(); }
  }
  function resumeClock() {
    if (clock.remaining <= 0) return;
    clock.deadline = Date.now() + clock.remaining;
    clock.running = true;
    clearInterval(clock.tick);
    clock.tick = setInterval(renderClock, 250);
    $('btn-pause').textContent = 'Pause';
    renderClock();
  }
  function stopClock() {
    if (clock.running) clock.remaining = clock.deadline - Date.now();
    clock.running = false;
    clearInterval(clock.tick);
  }
  function timeUp() {
    $('btn-pause').textContent = 'Zeit ist um';
    $('btn-pause').disabled = true;
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 600]);
    beep();
  }
  function beep() {
    if (!audioCtx) return;
    try {
      audioCtx.resume();
      [0, 0.35, 0.7].forEach((t) => {
        const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
        const at = audioCtx.currentTime + t;
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.3, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
        o.start(at); o.stop(at + 0.3);
      });
    } catch { /* no sound */ }
  }
  async function requestWakeLock() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch { wakeLock = null; }
  }
  function releaseWakeLock() { try { wakeLock && wakeLock.release(); } catch { /* ignore */ } wakeLock = null; }

  $('btn-pause').addEventListener('click', () => {
    if (clock.running) { stopClock(); $('btn-pause').textContent = 'Weiter'; renderClock(); }
    else resumeClock();
  });
  // Generic confirmation dialog; resolves true when the red button was chosen
  const confirmDlg = $('confirm');
  let confirmResolve = null;
  function ask({ title, text, ok, cancel }) {
    if (typeof confirmDlg.showModal !== 'function') return Promise.resolve(window.confirm(`${title} ${text}`));
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    $('confirm-ok').textContent = ok;
    $('confirm-cancel').textContent = cancel;
    confirmDlg.returnValue = '';
    confirmDlg.showModal();
    return new Promise((resolve) => { confirmResolve = resolve; });
  }
  confirmDlg.addEventListener('close', () => {
    if (confirmResolve) { confirmResolve(confirmDlg.returnValue === 'ok'); confirmResolve = null; }
  });

  // Reveal only after a confirmation
  $('btn-reveal').addEventListener('click', async () => {
    const yes = await ask({
      title: 'Wirklich auflösen?',
      text: 'Damit endet die Runde. Ort und Spione werden für alle sichtbar.',
      ok: 'Auflösen', cancel: 'Weiterspielen'
    });
    if (yes) reveal();
  });
  function reveal() {
    if (settings.minutes > 0) { stopClock(); renderClock(); }
    $('btn-reveal').disabled = true;
    $('reveal-card').classList.add('is-flipped');
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    setTimeout(() => { const [x, y] = centerOf($('reveal-card')); confetti(x, y, 40); }, 450);
  }
  function leavePlay() { stopClock(); releaseWakeLock(); $('btn-pause').disabled = false; }
  $('btn-again').addEventListener('click', () => { leavePlay(); newRound(); });
  $('btn-setup').addEventListener('click', () => { leavePlay(); renderSetup(); show('setup'); });
  $('btn-start').addEventListener('click', () => { if (validate()) newRound(); });

  // Reset everything this game stores on the device (played locations, settings, names)
  function renderLocalInfo() {
    const used = store.get(KEY.used, []).length;
    $('local-data-info').textContent = used
      ? `${used.toLocaleString('de-DE')} ${used === 1 ? 'Ort oder Begriff' : 'Orte und Begriffe'} schon gespielt. Das liegt nur auf diesem Gerät.`
      : 'Gespielte Orte und Einstellungen werden nur auf diesem Gerät gespeichert.';
  }
  $('btn-reset').addEventListener('click', async () => {
    const yes = await ask({
      title: 'Lokale Daten zurücksetzen?',
      text: 'Gespielte Orte, Einstellungen und Spielernamen auf diesem Gerät werden gelöscht. Alle Orte kommen wieder in den Topf.',
      ok: 'Zurücksetzen', cancel: 'Abbrechen'
    });
    if (!yes) return;
    Object.values(KEY).forEach((k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
    round = null;
    location.reload();
  });

  // Ask before reloading or leaving while a round is in progress
  window.addEventListener('beforeunload', (e) => {
    if (!screens.setup.classList.contains('is-active') && round) { e.preventDefault(); e.returnValue = ''; }
  });

  // ---------- What's new dialog ----------
  const news = $('news');
  $('btn-news').addEventListener('click', () => news.showModal());
  news.addEventListener('close', () => store.set(KEY.news, NEWS_VERSION));

  // ---------- Start ----------
  splitText($('title'), $('title').textContent);
  stagger('#screen-setup .rise');
  stagger('.news-list li');
  loadPacks().then(() => {
    const count = (kind) => packs.filter((p) => p.kind === kind);
    const sum = (list) => list.reduce((n, p) => n + p.places.length, 0).toLocaleString('de-DE');
    const fill = (attr, v) => document.querySelectorAll(`[${attr}]`).forEach((el) => { el.textContent = v; });
    fill('data-total-places', sum(count('places')));
    fill('data-total-packs', count('places').length);
    fill('data-total-words', sum(count('words')));
    fill('data-total-wpacks', count('words').length);
    renderSetup();
    replayPackEntrance();
    renderLocalInfo();
    if (store.get(KEY.news, '') !== NEWS_VERSION && typeof news.showModal === 'function') news.showModal();
  });
})();
