/* ==========================================================================
   Room Bomb – app
   Setup → deal (QR or on this phone, per player) → rooms → rounds with timer,
   announcements and Home Assistant lights → reveal and result.
   No server: a player's role travels inside the QR link (#c=…).
   ========================================================================== */
(function () {
  'use strict';
  const RR = window.RB_ROLES, HA = window.RB_HA, I = window.RB_I18N, t = I.t;
  const $app = document.getElementById('app');
  const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js';
  const QR_KEY = 'RoomBomb';

  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  const DEF = { n: 10, useNames: false, names: [], preset: 'docs', specials: ['doctor', 'engineer'], bury: false,
    roomA: '', roomB: '', phoneVoice: true, beeps: true, five: true, lang: (navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en' };
  const setup = Object.assign({}, DEF, store.get('rb.setup', {}));
  let game = store.get('rb.game', null);
  const saveSetup = () => store.set('rb.setup', setup);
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
  const handed = takePlayers(6, 30);
  if (handed) { setup.n = handed; saveSetup(); }
  const saveGame = () => store.set('rb.game', game);

  function applyLang(l) {
    I.setLang(l); RR.setLang(l); document.documentElement.lang = l;
    HA.state.lang = l === 'en' ? 'en-US' : 'de-DE';
  }
  applyLang(setup.lang);
  const roomA = () => setup.roomA || t('roomA'), roomB = () => setup.roomB || t('roomB');
  const langBtn = () => `<button class="btn sm ghost lang" data-act="lang">${I.lang === 'de' ? '🇬🇧 EN' : '🇩🇪 DE'}</button>`;

  let view = 'home';
  let ui = { cat: null, haFilter: { lA: '', sA: '', lB: '', sB: '' }, sheet: null, hold: false, coverOpen: false };
  if (location.hash.startsWith('#c=')) view = 'card';
  else if (game && game.view) view = game.view;

  /* ---------- helpers ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const toast = msg => { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); };
  /* ---------- seeded shuffle: host and player phones compute the same deal from seed + game number ---------- */
  function rng(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  }
  function dealCards(total, seed, no, bury) {
    const r = rng(seed + ':' + no);
    const pool = total.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    let sober = null, buried = null;
    if (pool.some(k => RR.parse(k).role.id === 'drunk')) { const i = pool.findIndex(k => RR.parse(k).role.id !== 'drunk'); sober = pool.splice(i, 1)[0]; }
    if (bury) {
      const ids0 = pool.map(k => RR.parse(k).role.id);
      const ok = pool.map((k, i) => i).filter(i => { const id = RR.parse(pool[i]).role.id;
        return !(id === 'president' && !ids0.includes('daughter')) && !(id === 'bomber' && !ids0.includes('martyr')); });
      buried = pool.splice(ok[Math.floor(r() * ok.length)], 1)[0];
    }
    return { cards: pool, sober, buried };
  }
  const EMO = ['🍎', '🚀', '🐙', '🌵', '🎸', '🦊', '🍕', '⚓', '🌙', '🐝', '🎈', '🧊'];
  const checkCode = (seed, no) => { const r = rng('code' + seed + ':' + no); return [0, 1, 2].map(() => EMO[Math.floor(r() * EMO.length)]).join(''); };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const minWord = m => t('minW')[m] || m + ' min';
  const hostWord = h => h === 1 ? t('oneHostage') : t('nHostages', { n: t('numW')[h] || h });
  const hostN = h => plural(h, t('hostage'), t('hostages'));
  const RN = r => RR.nameOf(r);
  const teamCls = t => 't-' + t;

  function playerName(i) { return setup.useNames && game && game.names[i] ? game.names[i] : t('card', { n: i + 1 }); }
  const extraCards = () => (setup.bury ? 1 : 0) + (setup.specials.includes('drunk') ? 1 : 0);
  const deckNow = () => RR.fill(setup.specials, setup.n + extraCards(), setup.n);

  /* ---------- sound + phone voice ---------- */
  let actx = null;
  function beep(freq, ms, vol) {
    if (!setup.beeps) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = freq || 880; o.type = 'sine';
      g.gain.value = vol || 0.15; o.connect(g); g.connect(actx.destination);
      o.start(); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + (ms || 150) / 1000);
      o.stop(actx.currentTime + (ms || 150) / 1000 + 0.02);
    } catch (e) { /* ignore */ }
  }
  function boom() { beep(90, 900, 0.5); setTimeout(() => beep(60, 1200, 0.4), 120); }
  function phoneSay(text) {
    if (!setup.phoneVoice || !('speechSynthesis' in window)) return;
    try { const u = new SpeechSynthesisUtterance(text); u.lang = I.lang === 'en' ? 'en-US' : 'de-DE'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* ignore */ }
  }
  /** Announcement: room speakers via HA if set up, otherwise on this phone. Always shown as banner. */
  function announce(text, which) {
    const shown = document.getElementById('announce');
    if (shown) { shown.textContent = '📣 ' + text; shown.classList.remove('pop'); void shown.offsetWidth; shown.classList.add('pop'); }
    if (game) { game.lastSay = text; saveGame(); }
    if (HA.hasSpeakers()) HA.say(text, which); else phoneSay(text);
  }

  /* ---------- keep the host screen on during the game ---------- */
  let wake = null;
  async function keepAwake(on) {
    try {
      if (on && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
      if (!on && wake) { await wake.release(); wake = null; }
    } catch (e) { /* not supported or denied */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && game && game.view === 'game') keepAwake(true); });

  /* ---------- QR link encoding ---------- */
  function b64(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj)).map((b, i) => b ^ QR_KEY.charCodeAt(i % QR_KEY.length));
    let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(s) {
    try {
      const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = Uint8Array.from(bin, (c, i) => c.charCodeAt(0) ^ QR_KEY.charCodeAt(i % QR_KEY.length));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { return null; }
  }
  const codeOf = key => { const p = RR.parse(key); return p.role.c + (p.side ? p.side[0] : ''); };
  function fromCode(code) {
    const r = RR.byCode[code.slice(0, 2)]; if (!r) return null;
    const side = code[2] === 'b' ? 'blue' : code[2] === 'r' ? 'red' : null;
    return RR.parse(RR.keyOf(r.id, side));
  }
  function cardLink(i) {
    const key = game.cards[i];
    const uniq = [...new Set(game.deck.map(codeOf))];
    const o = { v: 2, s: game.seed, i, no: game.no, D: game.deck.map(codeOf), k: codeOf(key), n: game.n, d: uniq, b: game.bury ? 1 : 0, f: game.five ? 1 : 0, g: game.id, l: I.lang };
    if (setup.useNames && game.names[i]) o.nm = game.names[i];
    return location.origin + location.pathname + '#c=' + b64(o);
  }
  function loadScript(src) {
    return new Promise((res, rej) => {
      if ([...document.scripts].some(s => s.src === src)) return res();
      const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }
  async function drawQr(url) {
    const box = document.getElementById('qrBox'); if (!box) return;
    try {
      await loadScript(QR_LIB);
      const qr = window.qrcode(0, 'L'); qr.addData(url); qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch (e) { box.innerHTML = `<p class="small">${t('qrFail')}</p>`; }
  }

  /* ---------- shared rule texts (adapted to player count) ---------- */
  function rulesBlock(n, five, inGameKeys) {
    const rounds = RR.rounds(n, five);
    const ids = (inGameKeys || []).map(k => RR.parse(k).role.id);
    const extras = [];
    if (ids.includes('doctor')) extras.push(`<li>${t('ruleDoc')}</li>`);
    if (ids.includes('engineer')) extras.push(`<li>${t('ruleEng')}</li>`);
    if (ids.includes('drunk')) extras.push(`<li>${t('ruleDrunk')}</li>`);
    return `
      <div class="panel">
        <h3>${t('whoWins')}</h3>
        <div class="win2">
          <div class="win-b"><b>🔵 ${t('blue')}</b><span>${t('blueWins')}</span></div>
          <div class="win-r"><b>🔴 ${t('red')}</b><span>${t('redWins')}</span></div>
        </div>
        ${extras.length ? `<ul class="tight">${extras.join('')}</ul>` : ''}
      </div>
      <div class="panel">
        <h3>${t('yourGame', { n, r: rounds.length })}</h3>
        <div class="rounds">${rounds.map((r, i) => `<div><b>${t('round', { n: i + 1 })}</b><span>${t('min', { m: r[0] })}</span><small>${hostN(r[1])} ${t('perRoom')}</small></div>`).join('')}</div>
      </div>
      <div class="panel">
        <h3>${t('howItGoes')}</h3>
        <ol class="steps">${['s1', 's2', 's3', 's4', 's5', 's6'].map(k => `<li>${t(k)}</li>`).join('')}</ol>
      </div>
      <div class="panel">
        <h3>${t('showing')}</h3>
        <ul class="tight">
          <li>${t('cardShare')}</li>
          <li>${n >= 11 ? t('colorYes') : t('colorNo')}</li>
          <li>${t('publicShow')}</li>
          <li>${t('lying')}</li>
        </ul>
      </div>`;
  }
  function roleRow(p, open) {
    return `<details class="rrow" ${open ? 'open' : ''}><summary><span class="ri ${teamCls(p.team)}">${p.role.icon}</span><span class="rn">${esc(RN(p.role))}</span><span class="rt">${RR.TEAM_EMO[p.team]} ${RR.TEAM_NAME[p.team]}</span></summary>
      <p><b>${t('goal')}:</b> ${esc(RR.goalOf(p))}</p><p><b>${t('soPlay')}:</b> ${esc(RR.howOf(p.role))}</p></details>`;
  }

  /* ---------- card visual ---------- */
  function cardHtml(p, name, fresh) {
    return `<div class="rcard ${teamCls(p.team)}${fresh ? ' fresh' : ''}"><div class="rc-scan"></div>
      <div class="rc-top"><span>${RR.TEAM_EMO[p.team]} ${p.team === 'purple' ? '????' : t('team') + ' ' + RR.TEAM_NAME[p.team]}</span>${name ? `<span>${esc(name)}</span>` : ''}</div>
      <div class="rc-icon">${p.role.icon}</div>
      <div class="rc-you">${t('youAre')}</div>
      <div class="rc-name">${esc(RN(p.role))}</div>
      <div class="rc-goal">${esc(RR.goalOf(p))}</div>
    </div>`;
  }
  /** Team-only card for colour share: no role, just the colour (the Spy shows the other team). */
  function colorHtml(p) {
    const c = RR.shownColor(p);
    const label = { blue: t('blueTeam'), red: t('redTeam'), grey: t('greyTeam'), green: t('greenTeam'), purple: t('purpleTeam') }[c];
    return `<div class="rcard ${teamCls(c)} only-color"><div class="rc-top"><span>${t('teamOnly')}</span></div>
      <div class="rc-icon">${{ blue: '🔵', red: '🔴', grey: '⚪', green: '🟢', purple: '🟣' }[c]}</div><div class="rc-name">${label}</div></div>`;
  }

  /* =======================================================================
     VIEWS
     ======================================================================= */
  function render() {
    document.body.className = 'v-' + view;
    let html = '';
    if (view === 'home') html = vHome();
    else if (view === 'roles') html = vRoles();
    else if (view === 'ha') html = vHa();
    else if (view === 'deal') html = vDeal();
    else if (view === 'rooms') html = vRooms();
    else if (view === 'game') html = vGame();
    else if (view === 'end') html = vEnd();
    else if (view === 'card') html = vCard();
    else if (view === 'rules') html = vRules();
    $app.innerHTML = html;
    after();
  }

  function logo(small) {
    return `<div class="logo ${small ? 'sm' : ''}"><div class="dev" aria-hidden="true"><b>00</b><i><span></span></i></div><div><div class="lt">ROOM BOMB</div>${small ? '' : `<div class="ls">${t('tagline')}</div>`}</div></div>`;
  }

  function vHome() {
    const deck = deckNow();
    const warn = RR.check(deck, setup.n, setup.bury);
    const cnt = tm => deck.filter(k => RR.parse(k).team === tm).length;
    const b = cnt('blue'), r = cnt('red'), g = deck.length - b - r;
    const grouped = {};
    deck.forEach(k => { grouped[k] = (grouped[k] || 0) + 1; });
    const haOn = HA.state.status === 'on';
    const nameRows = setup.useNames ? Array.from({ length: setup.n }, (_, i) =>
      `<input class="name-in" data-name="${i}" placeholder="${t('player', { n: i + 1 })}" value="${esc(setup.names[i] || '')}" maxlength="18">`).join('') : '';
    return `<div class="screen">
      <div class="row between">${logo()}${langBtn()}</div>
      <div class="panel">
        <div class="row between"><h3>${t('howMany')}</h3>
          <div class="stepper big"><button data-act="n" data-d="-1">−</button><b>${setup.n}</b><button data-act="n" data-d="1">+</button></div></div>
        <label class="switch"><input type="checkbox" data-set="useNames" ${setup.useNames ? 'checked' : ''}><span></span>${t('withNames')} <small>${t('namesHint')}</small></label>
        ${setup.useNames ? `<div class="names">${nameRows}</div>` : ''}
      </div>

      <div class="panel">
        <h3>${t('quick')}</h3>
        <div class="presets">${RR.PRESETS.map(p => { const x = RR.presetText(p); return `<button class="preset ${setup.preset === p.id ? 'on' : ''}" data-act="preset" data-id="${p.id}"><span class="pi">${p.icon}</span><b>${x.name}</b><small>${x.desc}</small></button>`; }).join('')}</div>
      </div>

      <div class="panel">
        <div class="row between"><h3>${t('inGame')} <small class="muted">(${deck.length} ${t('cards')})</small></h3><button class="btn sm" data-act="go" data-v="roles">${t('adjust')}</button></div>
        <div class="bal"><span class="bb" style="flex:${b}">${b} ${t('blue')}</span>${g ? `<span class="bg" style="flex:${g}">${g}</span>` : ''}<span class="br" style="flex:${r}">${r} ${t('red')}</span></div>
        <div class="chips">${Object.entries(grouped).map(([k, c]) => { const p = RR.parse(k); return `<span class="chip ${teamCls(p.team)}">${p.role.icon} ${esc(RN(p.role))}${c > 1 ? ' ×' + c : ''}</span>`; }).join('')}</div>
        ${warn.length ? `<div class="warn">${warn.map(w => '⚠️ ' + esc(w)).join('<br>')}</div>` : ''}
        <div class="opts">
          <label class="switch"><input type="checkbox" data-set="bury" ${setup.bury ? 'checked' : ''}><span></span>${t('bury')} <small>${t('buryHint')}</small></label>
          ${setup.n > 10 ? `<label class="switch"><input type="checkbox" data-set="five" ${setup.five ? 'checked' : ''}><span></span>${t('five')} <small>${t('fiveHint')}</small></label>` : ''}
        </div>
        <div class="rounds mini">${RR.rounds(setup.n, setup.five).map((x, i) => `<div><b>${t('round', { n: i + 1 })}</b><span>${t('min', { m: x[0] })}</span><small>${hostN(x[1])}</small></div>`).join('')}</div>
      </div>

      <div class="panel">
        <div class="row between"><h3>${t('roomsLight')}</h3><button class="btn sm" data-act="go" data-v="ha">${haOn ? t('setUp') : 'Home Assistant'}</button></div>
        <div class="row gap"><input class="in" data-set="roomA" placeholder="${t('roomA')}" value="${esc(setup.roomA)}" maxlength="18"><input class="in" data-set="roomB" placeholder="${t('roomB')}" value="${esc(setup.roomB)}" maxlength="18"></div>
        <p class="small muted">${haOn ? t('haOn', { l: HA.state.rooms.A.lights.length + HA.state.rooms.B.lights.length, s: HA.state.rooms.A.speakers.length + HA.state.rooms.B.speakers.length }) : t('noHa')}</p>
      </div>

      <button class="btn primary huge" data-act="deal" ${deck.length !== setup.n + extraCards() ? 'disabled' : ''}>${t('deal')}</button>
      <button class="btn ghost block" data-act="go" data-v="rules">${t('rules')}</button>
      ${game && game.view && game.view !== 'home' ? `<button class="btn ghost block" data-act="resume">${t('resume')}</button>` : ''}
      <p class="foot">${t('foot')}</p>
    </div>`;
  }

  function vRoles() {
    const count = {}; setup.specials.forEach(k => { count[k] = (count[k] || 0) + 1; });
    const deck = deckNow();
    const filler = deck.length - setup.specials.filter(k => k !== 'president' && k !== 'bomber').length - 2;
    const step = (key, cls) => `<div class="stepper ${cls || ''}"><button data-act="sp" data-k="${key}" data-d="-1">−</button><b>${count[key] || 0}</b><button data-act="sp" data-k="${key}" data-d="1">+</button></div>`;
    return `<div class="screen">
      <div class="topbar"><button class="btn sm ghost" data-act="go" data-v="home">${t('back')}</button><b>${t('editRoles')}</b><span></span></div>
      <p class="small muted">${t('editHint', { n: filler })}</p>
      ${RR.CATS.map(cat => {
        const roles = RR.R.filter(r => r.cat === cat.id && r.id !== 'president' && r.id !== 'bomber' && !r.multi);
        if (!roles.length) return '';
        return `<div class="panel"><h3>${RR.catName(cat)}</h3>${roles.map(r => {
          const tags = [r.minPlayers ? t('from', { n: r.minPlayers }) : '', r.bury ? t('withBury') : ''].filter(Boolean);
          const goal = r.sides ? '' : RR.goalOf(RR.parse(r.id));
          return `<div class="erow"><details><summary><span class="ri ${r.sides ? 't-both' : teamCls(r.team)}">${r.icon}</span><span class="rn">${esc(RN(r))}${tags.map(x => `<em>${x}</em>`).join('')}</span></summary>
            <p class="small">${goal && r.goal ? '<b>' + t('goal') + ':</b> ' + esc(goal) + '<br>' : ''}${esc(RR.howOf(r))}${r.pairs ? '<br><b>' + t('fitsWith') + ':</b> ' + r.pairs.map(p => RN(RR.byId[p])).join(', ') : ''}</p></details>
            <div class="steps2">${r.sides ? step(r.id + '@blue', 'sb') + step(r.id + '@red', 'sr') : step(r.id, r.team === 'blue' ? 'sb' : r.team === 'red' ? 'sr' : '')}</div></div>`;
        }).join('')}</div>`;
      }).join('')}
      <button class="btn primary huge" data-act="go" data-v="home">${t('done')}</button>
    </div>`;
  }

  function haList(kind, room, filterKey) {
    const all = HA.state.all[kind] || [];
    const sel = HA.state.rooms[room][kind === 'light' ? 'lights' : 'speakers'];
    const f = (ui.haFilter[filterKey] || '').toLowerCase();
    const list = all.filter(x => !f || (x.name + ' ' + (x.area || '') + ' ' + x.id).toLowerCase().includes(f));
    return `<input class="in" data-filter="${filterKey}" placeholder="${t('search')}" value="${esc(ui.haFilter[filterKey] || '')}">
      <div class="elist">${list.slice(0, 80).map(x => `<label class="echk"><input type="checkbox" data-ha="${room}|${kind}|${x.id}" ${sel.includes(x.id) ? 'checked' : ''}><span>${esc(x.name)}<small>${esc(x.area || x.id)}</small></span></label>`).join('') || `<p class="small muted">${t('nothing')}</p>`}</div>`;
  }
  function vHa() {
    const s = HA.state;
    const st = { off: t('stOff'), connecting: t('stConn'), on: t('stOn'), error: t('stErr') + (s.error || '') }[s.status];
    const roomBox = (room, label) => `<div class="panel"><h3>🚪 ${esc(label)}</h3>
      <div class="sub">${t('lights')} <small>(${t('chosen', { n: s.rooms[room].lights.length })})</small></div>${haList('light', room, 'l' + room)}
      <div class="sub">${t('speakers')} <small>(${t('chosen', { n: s.rooms[room].speakers.length })})</small></div>${haList('media_player', room, 's' + room)}</div>`;
    return `<div class="screen">
      <div class="topbar"><button class="btn sm ghost" data-act="go" data-v="home">${t('back')}</button><b>Home Assistant</b><span></span></div>
      <div class="panel">
        <p class="small muted">${t('haLogin')}</p>
        ${s.status === 'on' ? `<p>${st} <small class="muted">${esc(s.url || '')}</small></p><button class="btn sm ghost" data-act="haOff">${t('disconnect')}</button>` : `
          <input class="in" id="haUrl" placeholder="https://home-assistant.example" value="${esc(store.get('rb.haUrl', ''))}">
          <button class="btn primary block" data-act="haConnect">${t('connect')}</button>
          <details class="tokbox" ${ui.tok ? 'open' : ''}><summary>${t('tokOr')}</summary>
            <p class="small muted">${t('tokHint')}</p>
            <input class="in" id="haToken" type="password" autocomplete="off" spellcheck="false" placeholder="${t('tokPh')}" value="${esc(ui.tok || '')}">
            <button class="btn block" data-act="haToken">${t('tokBtn')}</button></details>
          <p class="small">${st}</p>`}
      </div>
      ${s.status === 'on' ? `
        <div class="panel"><h3>${t('announcements')}</h3>
          <label class="switch"><input type="checkbox" data-haset="voiceOn" ${s.voiceOn ? 'checked' : ''}><span></span>${t('viaSpeakers')}</label>
          <label class="switch"><input type="checkbox" data-haset="lightsOn" ${s.lightsOn ? 'checked' : ''}><span></span>${t('controlLights')}</label>
          <div class="sub">${t('voice')}</div>
          <select class="in" data-hasel="tts">${s.all.tts.map(x => `<option value="${x.id}" ${x.id === s.tts ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
          <div class="sub">${t('volume')} ${s.volume === null ? t('unchanged') : s.volume + ' %'}</div>
          <input type="range" min="0" max="100" step="5" value="${s.volume === null ? 50 : s.volume}" data-hasel="volume">
          <button class="btn sm ghost" data-act="haVolReset">${t('keepVol')}</button>
          <button class="btn block" data-act="haTest">${t('test')}</button>
        </div>
        ${roomBox('A', roomA())}${roomBox('B', roomB())}` : ''}
      <button class="btn primary huge" data-act="go" data-v="home">${t('done')}</button>
    </div>`;
  }

  function vRules() {
    const deck = game && game.deck ? game.deck : deckNow();
    const n = game && game.n ? game.n : setup.n, five = game ? game.five : (setup.five && setup.n > 10);
    const uniq = [...new Set(deck)];
    return `<div class="screen">
      <div class="topbar"><button class="btn sm ghost" data-act="go" data-v="${game && game.view === 'game' ? 'game' : 'home'}">${t('back')}</button><b>${t('rulesTitle')}</b>${langBtn()}</div>
      ${rulesBlock(n, five, deck)}
      <div class="panel"><h3>${t('rolesInGame')}</h3>${uniq.map(k => roleRow(RR.parse(k))).join('')}</div>
    </div>`;
  }

  /* ---------- deal ---------- */
  function startDeal(keep) {
    const total = keep ? game.deck : deckNow();
    const seed = keep ? game.seed : Math.random().toString(36).slice(2, 10);
    const no = keep ? game.no + 1 : 1;
    const d = dealCards(total, seed, no, setup.bury && !keep ? true : (keep ? game.bury : false));
    const prev = keep ? game : null;
    game = {
      id: Math.random().toString(36).slice(2, 7), seed, no, n: prev ? prev.n : setup.n, five: prev ? prev.five : (setup.five && setup.n > 10), bury: prev ? prev.bury : setup.bury,
      deck: total, cards: d.cards, sober: d.sober, buried: d.buried, names: prev ? prev.names : (setup.useNames ? setup.names.slice(0, setup.n) : []),
      // phones that scanned a v2 link follow along by themselves – they count as done
      how: prev ? prev.how.map(h => h === 'qr' ? 'qr' : null) : Array(setup.n).fill(null),
      cur: null, view: 'deal', round: 0, phase: 'ready', endAt: null, pausedLeft: null, said: {}, rooms: null, result: null, lastSay: ''
    };
    game.done = game.how.map(h => h === 'qr');
    saveGame(); view = 'deal'; render();
  }
  function vDeal() {
    const g = game; const doneN = g.done.filter(Boolean).length;
    if (g.cur !== null) return vDealOne();
    return `<div class="screen">
      <div class="topbar"><button class="btn sm ghost" data-act="home">⌂</button><b>${t('dealTitle')}</b><span class="muted">${doneN}/${g.n}</span></div>
      ${g.seed ? `<div class="gamebar"><b>${I.lang === 'en' ? 'Game' : 'Spiel'} ${g.no}</b><span class="code">${checkCode(g.seed, g.no)}</span>${g.no > 1 ? `<small>${I.lang === 'en' ? 'Scanned phones: tap "Next game" – the code must match.' : 'Gescannte Handys: „Nächstes Spiel“ tippen – der Code muss gleich sein.'}</small>` : ''}</div>` : ''}
      <p class="small muted center">${setup.useNames ? t('tapName') : t('tapCard')} ${t('thenChoose')}</p>
      <div class="tiles">${g.cards.map((_, i) => `<button class="tile ${g.done[i] ? 'done' : ''}" data-act="pick" data-i="${i}">${g.done[i] ? '✅' : '🂠'}<span>${esc(playerName(i))}</span><small>${g.done[i] ? (g.how[i] === 'qr' ? t('scanned') : t('seenSt')) : t('free')}</small></button>`).join('')}</div>
      <button class="btn primary huge" data-act="toRooms">${doneN < g.n ? t('openLeft', { n: g.n - doneN }) : t('toRooms')}</button>
    </div>`;
  }
  function vDealOne() {
    const g = game, i = g.cur, name = playerName(i), p = RR.parse(g.cards[i]);
    if (ui.sheet === 'qr') {
      return `<div class="screen center">
        <div class="topbar"><button class="btn sm ghost" data-act="back">${t('back')}</button><b>${esc(name)}</b><span></span></div>
        <p>${t('scanCam')}</p>
        <div class="qr-box" id="qrBox"><div class="spinner"></div></div>
        <p class="small muted">${t('qrHint')}</p>
        <button class="btn primary huge" data-act="seen" data-how="qr">${t('scannedBtn')}</button>
      </div>`;
    }
    if (ui.sheet === 'here') {
      return `<div class="screen center">
        <div class="topbar"><button class="btn sm ghost" data-act="back">${t('back')}</button><b>${esc(name)}</b><span></span></div>
        <p class="small muted">${t('onlyLook', { n: esc(name) })}</p>
        <div class="holdwrap ${ui.hold ? 'show' : ''}">
          <div class="flip"><div class="front"><div class="cover">🂠<span>${t('holdToReveal')}</span></div></div><div class="back" id="holdBack"></div></div>
          <button class="holdbtn" id="hold">${t('hold')}</button>
          <p class="holdhow" id="holdHow"></p>
        </div>
        <button class="btn primary huge" data-act="seen" data-how="here">${t('seenBtn')}</button>
      </div>`;
    }
    return `<div class="screen center">
      <div class="topbar"><button class="btn sm ghost" data-act="back">${t('back')}</button><b>${esc(name)}</b><span class="muted mono">${g.done.filter(Boolean).length + (g.done[i] ? 0 : 1)}/${g.n}</span></div>
      <div class="bigemo">🎴</div>
      <h2>${t('howSee')}</h2>
      <button class="btn primary huge" data-act="sheet" data-s="qr">${t('qrBtn')}</button>
      <button class="btn huge" data-act="sheet" data-s="here">${t('hereBtn')}</button>
      <p class="small muted">${t('qrInfo')}</p>
    </div>`;
  }

  /* ---------- player card page (from QR) – nothing about the role is visible until the card is tapped ---------- */
  function vCard() {
    const o = unb64(location.hash.slice(3));
    if (!o || !fromCode(o.k)) return `<div class="screen center"><div class="bigemo">🤷</div><p>${t('badLink')}</p><a class="btn" href="./">${t('openApp')}</a></div>`;
    let p = fromCode(o.k), no = o.no || 1;
    if (o.v === 2 && o.s && o.D) {
      no = store.get('rb.cg.' + o.s, o.no || 1);
      const total = o.D.map(fromCode).map(x => x.key);
      p = RR.parse(dealCards(total, o.s, no, !!o.b).cards[o.i]);
    }
    const deck = (o.d || []).map(fromCode).filter(Boolean).map(x => x.key);
    const rounds = RR.rounds(o.n, !!o.f);
    const open = ui.coverOpen, en = I.lang === 'en';
    const mins = rounds.map(r => t('min', { m: r[0] })).join(', '), hs = rounds.map(r => r[1]).join('/');
    const showIntro = !open && (ui.intro !== null && ui.intro !== undefined ? true : !store.get('rb.knows', false));
    const st = Math.min(2, ui.intro || 0);
    const intro = [[t('i1t'), t('i1d', { n: o.n })], [t('i2t'), t('i2d', { c: o.n >= 11 ? t('i2c') : '' })], [t('i3t'), t('i3d', { r: rounds.length, mins, hs })]][st];
    let main;
    if (open) {
      main = `<div class="cardhead"><span class="label">${t('yourRole')}</span><button class="btn sm" data-act="cover">${t('hideCard')}</button></div>
        ${cardHtml(p, o.nm, ui.fresh)}
        <div class="sec"><span class="label">${t('howLabel')}</span><p>${esc(RR.howOf(p.role))}</p></div>
        ${p.role.id === 'gambler' ? gamblerBox(o, no) : ''}
        <div class="showrow">${o.n >= 11 ? `<button class="btn" data-act="showColor">${t('showTeamS')}</button>` : ''}<button class="btn primary" data-act="showCard">${t('showCardS')}</button></div>
        ${o.n >= 11 ? '' : `<p class="small muted">${t('colorOnly11')}</p>`}`;
    } else if (showIntro) {
      main = `<div class="intro"><div class="dots">${[0, 1, 2].map(i => `<span class="${i === st ? 'on' : ''}"></span>`).join('')}<small>${t('stepOf', { n: st + 1 })}</small></div>
        <div class="step"><h2>${intro[0]}</h2><p>${intro[1]}</p></div>
        <button class="btn primary huge" data-act="intro" data-d="1">${st < 2 ? t('iNext') : t('iDone')}</button>
        ${st < 2 ? `<button class="btn ghost block" data-act="intro" data-d="skip">${t('iKnow')}</button>` : ''}</div>`;
    } else {
      main = `<div class="ready"><h2>${t('readyT')}</h2><p>${t('readyD')}</p>
        <div class="lever" id="lever"><div class="lv-fill"></div><div class="lv-txt">${t('lever')}</div>
          <button class="knob" id="knob" aria-label="${t('leverKey')}"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></button></div>
        <button class="btn ghost block" data-act="intro" data-d="again">${t('iAgain')}</button></div>`;
    }
    return `<div class="screen">
      <div class="row between">${logo(true)}${langBtn()}</div>
      ${o.v === 2 ? `<div class="gamebar"><button class="btn sm" data-act="cg" data-d="-1" ${no <= 1 ? 'disabled' : ''} aria-label="${t('prevGame')}">◀</button><div class="gb-mid"><b>${t('gameN', { n: no })}</b><span class="code">${checkCode(o.s, no)}</span></div><button class="btn sm primary" data-act="cg" data-d="1">${t('nextGame')}</button></div>` : ''}
      ${main}
      <details class="panel"><summary><h3>${t('allRules')}</h3></summary>${rulesBlock(o.n, !!o.f, deck)}</details>
      <details class="panel"><summary><h3>${t('rolesIn', { n: deck.length })}</h3></summary>${deck.map(k => roleRow(RR.parse(k))).join('')}</details>
      <p class="foot">${t('keepOpen')}</p>
      ${ui.overlay ? `<div class="overlay" data-act="closeOverlay"><div class="ov-card">${ui.overlay === 'color' ? colorHtml(p) : ui.overlay === 'bet' ? betHtml(o, no) : cardHtml(p, o.nm)}</div><p>${t('tapClose')}</p></div>` : ''}
    </div>`;
  }

  /* ---------- Gambler: pick a team at the start, locked, shown at the end ---------- */
  const betKey = (o, no) => 'rb.bet.' + (o.s || o.g) + ':' + no;
  const BET = { blue: ['🔵', 'blueTeam'], red: ['🔴', 'redTeam'], none: ['🤷', null] };
  const betLabel = b => b === 'none' ? (I.lang === 'en' ? 'Nobody wins' : 'Keiner gewinnt') : t(BET[b][1]);
  function gamblerBox(o, no) {
    const b = store.get(betKey(o, no), null), en = I.lang === 'en';
    return `<div class="panel"><h3>🎲 ${en ? 'Your pick' : 'Dein Tipp'}</h3>
      ${b ? `<p class="bet-chosen">${BET[b][0]} <b>${betLabel(b)}</b> <small>🔒 ${en ? 'locked' : 'gesperrt'}</small></p>
        <button class="btn block" data-act="showBet">📣 ${en ? 'Show my pick' : 'Tipp allen zeigen'}</button>`
      : `<p class="small muted">${en ? 'Choose now, at the start. You cannot change it afterwards.' : 'Wähle jetzt, zu Beginn. Danach kannst du ihn nicht mehr ändern.'}</p>
        <div class="row gap"><button class="btn blue" data-act="bet" data-b="blue">🔵 ${t('blue')}</button><button class="btn red" data-act="bet" data-b="red">🔴 ${t('red')}</button><button class="btn" data-act="bet" data-b="none">🤷 ${en ? 'Nobody' : 'Keiner'}</button></div>`}
    </div>`;
  }
  function betHtml(o, no) {
    const b = store.get(betKey(o, no), 'none'), c = b === 'none' ? 'grey' : b;
    return `<div class="rcard ${teamCls(c)} only-color"><div class="rc-top"><span>🎲 ${I.lang === 'en' ? 'Gambler\'s pick' : 'Tipp des Zockers'}</span></div>
      <div class="rc-icon">${BET[b][0]}</div><div class="rc-name">${betLabel(b)}</div></div>`;
  }

  /* ---------- rooms ---------- */
  function vRooms() {
    const g = game;
    if (!g.rooms && setup.useNames) { const idx = shuffle([...Array(g.n).keys()]); g.rooms = { A: idx.filter((_, i) => i % 2 === 0), B: idx.filter((_, i) => i % 2 === 1) }; saveGame(); }
    return `<div class="screen">
      <div class="topbar"><button class="btn sm ghost" data-act="go" data-v="deal">${t('cardsBack')}</button><b>${t('roomsTitle')}</b><span></span></div>
      ${setup.useNames ? `
        <div class="roomgrid">
          <div class="room"><h3>🚪 ${esc(roomA())}</h3>${g.rooms.A.map(i => `<div>${esc(playerName(i))}</div>`).join('')}</div>
          <div class="room"><h3>🚪 ${esc(roomB())}</h3>${g.rooms.B.map(i => `<div>${esc(playerName(i))}</div>`).join('')}</div>
        </div><button class="btn sm ghost block" data-act="reroll">${t('reroll')}</button>` : `
        <div class="panel center"><div class="bigemo">🔢</div><h3>${t('countOff')}</h3>
        <p>${t('ones', { a: esc(roomA()), b: esc(roomB()) })}</p></div>`}
      <div class="panel"><h3>${t('thenEach')}</h3><p>${t('leaderText')}</p></div>
      ${g.deck.some(k => RR.parse(k).role.id === 'drunk') ? `<div class="panel"><h3>${t('soberTitle')}</h3><p>${t('soberText')}</p></div>` : ''}
      <button class="btn primary huge" data-act="toGame">${t('toGame')}</button>
    </div>`;
  }

  /* ---------- game ---------- */
  const plan = () => RR.rounds(game.n, game.five);
  const isLast = () => game.round === plan().length - 1;
  const left = () => game.phase === 'running' ? (game.pausedLeft !== null ? game.pausedLeft : Math.max(0, game.endAt - Date.now())) : 0;
  const fmt = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtLed = ms => fmt(ms).padStart(5, '0');

  function startRound() {
    const [m] = plan()[game.round];
    game.phase = 'running'; game.endAt = Date.now() + m * 60000; game.pausedLeft = null; game.said = {};
    saveGame();
    const ids = game.deck.map(k => RR.parse(k).role.id);
    let tx = t('aRound', { n: game.round + 1, m: minWord(m) });
    if (isLast()) {
      tx = t('aLast', { m: minWord(m) });
      if (ids.includes('drunk')) tx += t('aDrunk');
      if (ids.includes('doctor') || ids.includes('engineer')) tx += t('aDocs');
    }
    announce(tx); beep(660, 200); keepAwake(true);
    HA.mood('play');
    render();
  }
  function tick() {
    if (!game || game.view !== 'game' || game.phase !== 'running') return;
    const ms = left();
    const el = document.getElementById('clock'); if (el) el.textContent = fmtLed(ms);
    const ring = document.getElementById('ring'), bar = document.getElementById('bar');
    if (ring) { const tot = plan()[game.round][0] * 60000; if (bar) bar.style.width = (ms / tot) * 100 + '%'; ring.classList.toggle('hot', ms <= 30000 && game.pausedLeft === null); }
    if (game.pausedLeft !== null) return;
    const s = Math.ceil(ms / 1000), once = (k, fn) => { if (!game.said[k]) { game.said[k] = 1; saveGame(); fn(); } };
    const m = plan()[game.round][0];
    if (m > 1 && s <= 60 && s > 58) once('60', () => announce(t('a60')));
    if (s <= 30 && s > 28) once('30', () => { announce(t('a30')); HA.mood('hurry'); });
    if (s <= 10 && s > 8) once('10', () => { announce(t('a10')); HA.flash([255, 120, 0], 2); });
    if (s <= 5 && s > 0) once('b' + s, () => beep(880, 120));
    if (ms <= 0) once('end', timeUp);
  }
  function timeUp() {
    const h = plan()[game.round][1];
    game.phase = 'hostages'; saveGame();
    beep(440, 600, 0.3);
    announce(t('aTime', { h: hostWord(h) }));
    HA.flash([255, 0, 0], 3).then(() => HA.mood('timeup'));
    render();
  }
  function vGame() {
    const g = game, pl = plan(), [m, h] = pl[g.round];
    const rnd = `<div class="rdots" aria-label="${t('round', { n: g.round + 1 })}">${pl.map((r, i) => `<span class="${i < g.round ? 'past' : i === g.round ? 'now' : ''}">${i + 1}</span>`).join('')}</div>`;
    const rlist = `<div class="rlist">${pl.map((r, i) => `<div class="${i < g.round ? 'past' : i === g.round ? 'now' : ''}"><span>${i === g.round && g.phase === 'running' ? '<span class="ledot"></span>' : ''}${t('round', { n: i + 1 })}</span><span>${t('min', { m: r[0] })} · ${hostN(r[1])}</span></div>`).join('')}</div>`;
    let body = '';
    if (g.phase === 'ready') {
      body = `<div class="ledbox"><div class="led dim">${fmtLed(m * 60000)}</div><div class="ledsub">${t('round', { n: g.round + 1 })} · ${t('leds', { h: hostN(h) })}</div></div>
        <button class="btn primary huge" data-act="start">${t('startRound', { n: g.round + 1 })}</button>${rlist}`;
    } else if (g.phase === 'running') {
      const ms = left();
      body = `<div class="ledbox ${ms <= 30000 && g.pausedLeft === null ? 'hot' : ''}" id="ring"><div class="led" id="clock">${fmtLed(ms)}</div><div class="ledsub">${t('round', { n: g.round + 1 })} · ${t('leds', { h: hostN(h) })}</div><div class="bar"><i id="bar" style="width:${(ms / (m * 60000)) * 100}%"></i></div></div>
        <div class="row gap">
          <button class="btn block" data-act="pause">${g.pausedLeft !== null ? t('resumeT') : t('pause')}</button>
          <button class="btn block" data-act="plus">+30 s</button>
          <button class="btn block" data-act="skip">${t('skip')}</button>
        </div>${rlist}`;
    } else {
      const last = isLast();
      const steps = [
        { id: 'hostages', t: t('st1'), d: t('st1d', { h: hostN(h) }), btn: t('st1b') },
        { id: 'parley', t: t('st2'), d: t('st2d'), btn: t('st2b') },
        { id: 'exchange', t: t('st3'), d: last ? t('st3dLast') : t('st3d'), btn: last ? t('st3bLast') : t('st3b', { n: g.round + 2 }) }
      ];
      const idx = steps.findIndex(s => s.id === g.phase);
      body = `<div class="ledbox done"><div class="led">00:00</div><div class="ledsub">${t('timeUp')}</div></div>
        <div class="steplist">${steps.map((s, i) => `<div class="stp ${i < idx ? 'ok' : i === idx ? 'now' : ''}"><b><span class="num">${i < idx ? '✓' : '0' + (i + 1)}</span> ${s.t}</b>${i === idx ? `<p>${s.d}</p><button class="btn primary block" data-act="stepOk">${s.btn}</button>` : ''}</div>`).join('')}</div>`;
    }
    return `<div class="screen">
      <div class="topbar"><button class="btn sm ghost" data-act="home">⌂</button>${rnd}<button class="btn sm ghost" data-act="menu">⋯</button></div>
      <div class="saybar"><div id="announce" class="announce" data-act="repeat">${g.lastSay ? '📣 ' + esc(g.lastSay) : ''}</div>${g.lastSay ? `<button class="btn sm" data-act="repeat">🔁 ${I.lang === 'en' ? 'Repeat' : 'Wiederholen'}</button>` : ''}</div>
      ${body}
      ${ui.sheet === 'menu' ? `<div class="sheet"><div class="panel">
        <h3>${t('menu')}</h3>
        <button class="btn block" data-act="repeat">${t('repeat')}</button>
        <button class="btn block" data-act="go" data-v="rules">${t('menuRules')}</button>
        ${g.deck.some(k => ['drboom', 'knight'].includes(RR.parse(k).role.id)) ? `<button class="btn block" data-act="instant" data-w="red">${t('boomBtn')}</button><button class="btn block" data-act="instant" data-w="knight">${t('hugBtn')}</button>` : ''}
        <button class="btn block" data-act="toEnd">${t('endNow')}</button>
        <button class="btn ghost block" data-act="closeSheet">${t('close')}</button></div></div>` : ''}
    </div>`;
  }
  function stepOk() {
    const g = game, last = isLast();
    if (g.phase === 'hostages') {
      g.phase = 'parley'; saveGame();
      announce(t('aMeet'));
      HA.mood('hostage');
    } else if (g.phase === 'parley') {
      g.phase = 'exchange'; saveGame();
      announce(t('aSwap'));
    } else if (g.phase === 'exchange') {
      if (last) { g.view = 'end'; g.endStep = 0; saveGame(); view = 'end'; announce(t('aOver')); render(); return; }
      g.round++; g.phase = 'ready'; saveGame();
      startRound(); return;
    }
    render();
  }

  /* ---------- end ---------- */
  /** Role ids that are really in play (without the buried card). */
  function liveIds() {
    const keys = game.deck.slice(); if (game.buried) keys.splice(keys.indexOf(game.buried), 1);
    return keys.map(k => RR.parse(k).role.id);
  }
  /** Who must card share with President / Bomber: doctor, or nurse if the doctor is buried. */
  function helpers() {
    const ids = liveIds(), bur = game.buried ? RR.parse(game.buried).role.id : null;
    const nm = id => RN(RR.byId[id]);
    return { doc: ids.includes('doctor') ? nm('doctor') : (bur === 'doctor' && ids.includes('nurse')) ? nm('nurse') : null,
             eng: ids.includes('engineer') ? nm('engineer') : (bur === 'engineer' && ids.includes('tinkerer')) ? nm('tinkerer') : null };
  }
  function vEnd() {
    const g = game, ids = g.deck.map(k => RR.parse(k).role.id);
    const pauses = RR.R.filter(r => r.pause && ids.includes(r.id)).sort((a, b) => a.pause - b.pause);
    const greys = [...new Set(g.deck)].map(RR.parse).filter(p => p.team === 'grey' || p.team === 'green' || p.team === 'purple');
    const rl = k => { const p = RR.parse(k); return `<b>${p.role.icon} ${esc(RN(p.role))}</b> (${RR.TEAM_NAME[p.team]})`; };
    const extra = [g.buried ? t('buried', { r: rl(g.buried) }) : '', g.sober ? t('soberWas', { r: rl(g.sober) }) : ''].filter(Boolean);
    let body = '';
    if (g.result) {
      const R = g.result;
      const txt = { red: ['💥', t('redWin'), t('redWinT')], blue: ['🛡️', t('blueWin'), t('blueWinT')], none: ['🤷', t('noWin'), t('noWinT')] }[R];
      body = `${ui.blast ? '<div class="blast"></div>' : ''}<div class="result r-${R}"><div class="bigemo">${txt[0]}</div><h1>${txt[1]}</h1><p>${txt[2]}</p></div>
        ${greys.length ? `<div class="panel"><h3>${t('others')}</h3><p class="small muted">${t('othersHint')}</p>${greys.map(p => `<label class="echk"><input type="checkbox"><span>${p.role.icon} <b>${esc(RN(p.role))}</b><small>${esc(RR.goalOf(p))}</small></span></label>`).join('')}</div>` : ''}
        ${extra.length ? `<div class="panel">${extra.join('<br>')}</div>` : ''}
        <button class="btn primary huge" data-act="again">${t('again')}</button>
        <button class="btn block" data-act="newSetup">${t('newSetup')}</button>
        ${HA.lightsReady() ? `<button class="btn ghost block" data-act="lightsBack">${t('lightsBack')}</button>` : ''}`;
    } else {
      const step = g.endStep || 0;
      const qs = [];
      const hp = helpers();
      if (hp.doc) qs.push(['doc', t('qDoc', { x: hp.doc })]);
      if (hp.eng) qs.push(['eng', t('qEng', { x: hp.eng })]);
      g.ans = g.ans || {};
      body = `
        ${pauses.length ? `<div class="panel"><h3>${t('beforeReveal')}</h3>${pauses.map(r => `<div class="stp now"><b>${r.icon} ${esc(RN(r))}</b><p>${esc(RR.goalOf(RR.parse(r.id)))}</p><button class="btn sm" data-act="sayPause" data-id="${r.id}">${t('call')}</button></div>`).join('')}</div>` : ''}
        ${step === 0 ? `<button class="btn primary huge" data-act="reveal">${t('revealBtn')}</button>` : `
          <div class="panel"><h3>${t('samePB')}</h3>
            ${qs.map(([k, q]) => `<div class="q"><p>${q}</p><div class="row gap"><button class="btn ${g.ans[k] === true ? 'primary' : ''}" data-act="ans" data-k="${k}" data-v="1">${t('yes')}</button><button class="btn ${g.ans[k] === false ? 'primary' : ''}" data-act="ans" data-k="${k}" data-v="0">${t('no')}</button></div></div>`).join('')}
            <div class="row gap"><button class="btn huge red" data-act="same" data-v="1" ${qs.some(([k]) => g.ans[k] === undefined) ? 'disabled' : ''}>${t('together')}</button><button class="btn huge blue" data-act="same" data-v="0" ${qs.some(([k]) => g.ans[k] === undefined) ? 'disabled' : ''}>${t('apart')}</button></div>
          </div>`}`;
    }
    return `<div class="screen ${ui.blast ? 'quake' : ''}">
      <div class="topbar"><button class="btn sm ghost" data-act="home">⌂</button><b>${t('reveal')}</b><span></span></div>
      <div class="saybar"><div id="announce" class="announce" data-act="repeat">${g.lastSay ? '📣 ' + esc(g.lastSay) : ''}</div>${g.lastSay ? `<button class="btn sm" data-act="repeat">🔁 ${I.lang === 'en' ? 'Repeat' : 'Wiederholen'}</button>` : ''}</div>
      ${body}
    </div>`;
  }
  function decide(same) {
    const a = game.ans || {}, hp = helpers();
    const docOk = !hp.doc || a.doc === true;
    const engOk = !hp.eng || a.eng === true;
    const red = same && engOk;
    const res = red ? 'red' : docOk ? 'blue' : 'none';
    finish(res);
  }
  function finish(res) {
    game.result = res; game.view = 'end'; saveGame(); view = 'end'; keepAwake(false);
    if (res === 'red') { announce(t('aRed')); boom(); HA.explode(); ui.blast = true; setTimeout(() => { ui.blast = false; }, 1700); }
    else if (res === 'blue') { announce(t('aBlue')); beep(880, 300); HA.mood('blue'); }
    else { announce(t('aNone')); HA.mood('none'); }
    render();
  }

  /* =======================================================================
     EVENTS
     ======================================================================= */
  const ACT = {
    go(el) { view = el.dataset.v; ui.sheet = null; if (game && ['deal', 'rooms', 'game', 'end'].includes(view)) { game.view = view; saveGame(); } render(); scrollTo(0, 0); },
    home() { view = 'home'; render(); scrollTo(0, 0); },
    resume() { view = game.view; render(); },
    n(el) { setup.n = Math.min(30, Math.max(6, setup.n + +el.dataset.d)); saveSetup(); render(); },
    preset(el) { const p = RR.PRESETS.find(x => x.id === el.dataset.id); setup.preset = p.id; setup.specials = p.keys.slice(); if (p.id === 'big' && setup.n < 11) toast(t('bigToast')); saveSetup(); render(); },
    lang() {
      const l = I.lang === 'de' ? 'en' : 'de';
      if (view === 'card') store.set('rb.cardLang', l); else { setup.lang = l; saveSetup(); }
      applyLang(l); render();
    },
    showCard() { ui.overlay = 'card'; render(); },
    cg(el) {
      const o = unb64(location.hash.slice(3)); if (!o || !o.s) return;
      const cur = store.get('rb.cg.' + o.s, o.no || 1), nx = Math.max(1, cur + +el.dataset.d);
      store.set('rb.cg.' + o.s, nx); ui.coverOpen = false; ui.overlay = null; render(); scrollTo(0, 0);
    },
    showColor() { ui.overlay = 'color'; render(); },
    bet(el) {
      const o = unb64(location.hash.slice(3)); if (!o) return;
      const no = o.s ? store.get('rb.cg.' + o.s, o.no || 1) : 1, k = betKey(o, no);
      if (store.get(k, null)) return;
      if (!ui.betConfirm || ui.betConfirm !== el.dataset.b) { ui.betConfirm = el.dataset.b; toast(I.lang === 'en' ? 'Tap again to lock this pick.' : 'Nochmal tippen, um den Tipp festzulegen.'); return; }
      store.set(k, el.dataset.b); ui.betConfirm = null; render();
    },
    showBet() { ui.overlay = 'bet'; render(); },
    closeOverlay() { ui.overlay = null; render(); },
    sp(el) {
      const k = el.dataset.k, d = +el.dataset.d;
      if (d > 0) setup.specials.push(k); else { const i = setup.specials.lastIndexOf(k); if (i >= 0) setup.specials.splice(i, 1); }
      setup.preset = null; saveSetup(); render();
    },
    deal() {
      if (game && game.view && game.view !== 'home' && !game.result && !confirmBox) { confirmBox = true; toast(t('confirmNew')); setTimeout(() => { confirmBox = false; }, 3000); return; }
      confirmBox = false; HA.restore(); startDeal(false);
    },
    pick(el) { game.cur = +el.dataset.i; ui.sheet = null; ui.hold = false; saveGame(); render(); },
    sheet(el) { ui.sheet = el.dataset.s; render(); if (ui.sheet === 'qr') drawQr(cardLink(game.cur)); },
    back() { if (ui.sheet) ui.sheet = null; else game.cur = null; saveGame(); render(); },
    seen(el) {
      const g = game; if (g.cur === null) return; g.done[g.cur] = true; g.how[g.cur] = el.dataset.how;
      let nx = null; for (let k = 1; k <= g.n; k++) { const j = (g.cur + k) % g.n; if (!g.done[j]) { nx = j; break; } }
      g.cur = nx; ui.sheet = null; ui.hold = false; saveGame(); render(); scrollTo(0, 0);
      if (nx !== null) toast(t('passTo', { n: playerName(nx) }));
    },
    toRooms() { game.view = 'rooms'; saveGame(); view = 'rooms'; render(); scrollTo(0, 0); },
    reroll() { game.rooms = null; saveGame(); render(); },
    toGame() { game.view = 'game'; saveGame(); view = 'game'; render(); },
    start() { startRound(); },
    pause() {
      if (game.pausedLeft !== null) { game.endAt = Date.now() + game.pausedLeft; game.pausedLeft = null; announce(t('aGo')); }
      else { game.pausedLeft = Math.max(0, game.endAt - Date.now()); announce(t('aPause')); }
      saveGame(); render();
    },
    plus() { if (game.pausedLeft !== null) game.pausedLeft += 30000; else game.endAt += 30000; game.said = {}; saveGame(); tick(); },
    skip() { timeUp(); },
    stepOk() { stepOk(); },
    menu() { ui.sheet = 'menu'; render(); },
    closeSheet() { ui.sheet = null; render(); },
    repeat() { ui.sheet = null; if (game.lastSay) announce(game.lastSay); render(); },
    instant(el) { ui.sheet = null; finish(el.dataset.w === 'red' ? 'red' : 'blue'); },
    toEnd() { ui.sheet = null; game.phase = 'done'; game.view = 'end'; game.endStep = 0; saveGame(); view = 'end'; render(); },
    sayPause(el) { const r = RR.byId[el.dataset.id]; announce({ privateeye: t('aPE'), gambler: I.lang === 'en' ? 'Gambler: show everyone your pick now.' : 'Zocker: Zeig jetzt allen deinen Tipp.', sniper: t('aSN') }[r.id] || RN(r)); },
    reveal() {
      announce(t('aReveal')); beep(500, 150); setTimeout(() => beep(500, 150), 900); setTimeout(() => beep(1000, 400), 1800);
      HA.mood('reveal'); game.endStep = 1; saveGame(); setTimeout(render, 600);
    },
    ans(el) { game.ans = game.ans || {}; game.ans[el.dataset.k] = el.dataset.v === '1'; saveGame(); render(); },
    same(el) { decide(el.dataset.v === '1'); },
    again() { HA.restore(); if (game.seed) startDeal(true); else startDeal(); },
    newSetup() { HA.restore(); game = null; store.set('rb.game', null); view = 'home'; render(); },
    cover() {
      if (!ui.coverOpen) { ui.coverOpen = true; ui.fresh = true; ui.intro = null; render(); scrollTo(0, 0); setTimeout(() => { ui.fresh = false; }, 2000); }
      else { ui.coverOpen = false; ui.fresh = false; ui.overlay = null; render(); scrollTo(0, 0); }
    },
    intro(el) {
      const d = el.dataset.d;
      if (d === 'again') ui.intro = 0;
      else if (d === 'skip' || (ui.intro || 0) >= 2) { store.set('rb.knows', true); ui.intro = null; }
      else ui.intro = (ui.intro || 0) + 1;
      render(); scrollTo(0, 0);
    },
    haConnect() { const u = document.getElementById('haUrl').value.trim(); store.set('rb.haUrl', u); HA.connect(u); },
    haToken() {
      const u = document.getElementById('haUrl').value.trim(), k = document.getElementById('haToken').value.trim();
      if (!u || !k) { toast(t('tokMissing')); return; }
      store.set('rb.haUrl', u); ui.tok = k; HA.connect(u, k).then(() => { if (HA.state.status === 'on') ui.tok = ''; });
    },
    haOff() { ui.tok = ''; HA.disconnect(); },
    lightsBack() { HA.restore(); toast(t('lightsReset')); },
    haTest() { HA.say(t('aTest')); if (HA.lightsReady()) { HA.mood('play'); setTimeout(() => HA.explode(), 1500); setTimeout(() => HA.restore(), 4500); } toast(t('testRun')); },
    haVolReset() { HA.state.volume = null; HA.save(); render(); }
  };
  let confirmBox = false;

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el); }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.set) {
      setup[t.dataset.set] = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.set === 'useNames' && !Array.isArray(setup.names)) setup.names = [];
      saveSetup(); if (t.type === 'checkbox') render();
    } else if (t.dataset.ha) {
      const [room, kind, id] = t.dataset.ha.split('|'), list = HA.state.rooms[room][kind === 'light' ? 'lights' : 'speakers'];
      const i = list.indexOf(id); if (t.checked && i < 0) list.push(id); if (!t.checked && i >= 0) list.splice(i, 1);
      HA.save(); render();
    } else if (t.dataset.haset) { HA.state[t.dataset.haset] = t.checked; HA.save(); }
    else if (t.dataset.hasel) { HA.state[t.dataset.hasel] = t.dataset.hasel === 'volume' ? +t.value : t.value; HA.save(); if (t.dataset.hasel === 'volume') render(); }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.name !== undefined) { setup.names[+t.dataset.name] = t.value.trim(); saveSetup(); }
    else if (t.dataset.set && t.type !== 'checkbox') { setup[t.dataset.set] = t.value; saveSetup(); }
    else if (t.dataset.filter) {
      ui.haFilter[t.dataset.filter] = t.value; const pos = t.selectionStart, key = t.dataset.filter;
      render(); const n = document.querySelector(`[data-filter="${key}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    }
  });

  function after() {
    const lv = document.getElementById('lever'), kn = document.getElementById('knob');
    if (lv && kn) {
      let x0 = null, dx = 0;
      const max = () => lv.clientWidth - kn.offsetWidth - 12;
      const paint = () => { kn.style.transform = `translateX(${dx}px)`; lv.querySelector('.lv-fill').style.width = (dx + kn.offsetWidth / 2 + 6) + 'px'; };
      kn.addEventListener('pointerdown', e => { e.preventDefault(); x0 = e.clientX - dx; kn.classList.remove('back'); lv.classList.add('drag'); try { kn.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } });
      kn.addEventListener('pointermove', e => { if (x0 === null) return; dx = Math.max(0, Math.min(max(), e.clientX - x0)); paint(); });
      const up = () => {
        if (x0 === null) return; x0 = null; lv.classList.remove('drag');
        if (dx >= max() * 0.85) { dx = max(); paint(); if (navigator.vibrate) navigator.vibrate(30); setTimeout(() => ACT.cover(), 120); }
        else { kn.classList.add('back'); dx = 0; paint(); if (!lv.dataset.hinted) { lv.dataset.hinted = 1; toast(t('readyD')); } }
      };
      kn.addEventListener('pointerup', up); kn.addEventListener('pointercancel', up);
      kn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ACT.cover(); } });
      kn.addEventListener('contextmenu', e => e.preventDefault());
    }
    const h = document.getElementById('hold');
    if (h) {
      const set = v => {
        ui.hold = v; const w = document.querySelector('.holdwrap'); if (!w) return;
        const g = game, p = RR.parse(g.cards[g.cur]), bk = document.getElementById('holdBack'), hw = document.getElementById('holdHow');
        if (v) { bk.innerHTML = cardHtml(p, setup.useNames ? playerName(g.cur) : ''); hw.textContent = RR.howOf(p.role); }
        else setTimeout(() => { if (!ui.hold) { bk.innerHTML = ''; hw.textContent = ''; } }, 560);
        w.classList.toggle('show', v);
      };
      ['pointerdown'].forEach(ev => h.addEventListener(ev, e => { e.preventDefault(); set(true); }));
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => h.addEventListener(ev, () => set(false)));
      h.addEventListener('contextmenu', e => e.preventDefault());
    }
  }

  HA.onChange(() => { if (view === 'ha' || view === 'home') { const a = document.activeElement; if (!(a && a.dataset && a.dataset.filter)) render(); } });
  window.addEventListener('hashchange', () => { if (location.hash.startsWith('#c=')) { view = 'card'; ui.coverOpen = false; ui.overlay = null; ui.intro = null; cardLang(); render(); } });
  /** Player page language: own choice on this phone, otherwise the host's language from the link. */
  function cardLang() { const o = unb64(location.hash.slice(3)) || {}; applyLang(store.get('rb.cardLang', null) || o.l || setup.lang); }
  if (view === 'card') cardLang();
  window.RB_LINK = i => cardLink(i);
  setInterval(tick, 250);
  HA.resume();
  render();
})();
