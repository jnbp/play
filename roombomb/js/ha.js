/* ==========================================================================
   Room Bomb – HOME ASSISTANT (optional)
   Same login as Werwolf Manager: straight from the browser, regular HA login.
   Alternative: URL + long-lived access token (stored on this device only). Per room: lights + speakers. Announcements go through
   tts.speak to the room speakers; light moods follow the game phase.
   Requirement: Home Assistant reachable via HTTPS.
   ========================================================================== */
(function (global) {
  'use strict';

  const LIB = 'https://cdn.jsdelivr.net/npm/home-assistant-js-websocket@9.7.1/dist/haws.umd.js';
  const TOKENS = 'rb.haTokens';
  const SCENE = 'roombomb_restore';
  const LLT = 'rb.haLLT';   // optional long-lived access token { url, token }

  const MOODS = {
    play:    { kelvin: 4000, pct: 90 },
    hurry:   { rgb: [255, 150, 20], pct: 90 },
    timeup:  { rgb: [255, 20, 10], pct: 60 },
    hostage: { rgb: [60, 110, 255], pct: 70 },
    reveal:  { rgb: [255, 255, 255], pct: 100 },
    blue:    { rgb: [40, 90, 255], pct: 90 },
    red:     { rgb: [255, 0, 0], pct: 100 },
    green:   { rgb: [60, 255, 80], pct: 90 },
    none:    { rgb: [140, 140, 160], pct: 35 }
  };

  const state = {
    status: 'off', error: null, conn: null, url: null,
    all: { light: [], media_player: [], tts: [] },
    rooms: { A: { lights: [], speakers: [] }, B: { lights: [], speakers: [] } },
    tts: '', lang: 'de-DE', volume: null, voiceOn: true, lightsOn: true,
    snapshot: false, listeners: []
  };
  let sig = '', registry = { areas: {}, entityArea: {} };
  const emit = what => state.listeners.forEach(fn => { try { fn(what); } catch (e) { /* ignore */ } });

  function loadLib() {
    if (global.HAWS) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = LIB; s.onload = resolve; s.onerror = () => reject(new Error('lib'));
      document.head.appendChild(s);
    });
  }
  const saveTokens = data => { try { localStorage.setItem(TOKENS, JSON.stringify(data)); } catch (e) { /* ignore */ } };
  const loadTokens = async () => { try { return JSON.parse(localStorage.getItem(TOKENS)) || undefined; } catch (e) { return undefined; } };

  async function loadRegistry() {
    try {
      const [areas, devices, entities] = await Promise.all([
        state.conn.sendMessagePromise({ type: 'config/area_registry/list' }),
        state.conn.sendMessagePromise({ type: 'config/device_registry/list' }),
        state.conn.sendMessagePromise({ type: 'config/entity_registry/list' })
      ]);
      const deviceArea = {};
      devices.forEach(d => { deviceArea[d.id] = d.area_id; });
      registry.areas = Object.fromEntries(areas.map(a => [a.area_id, a.name]));
      registry.entityArea = {};
      entities.forEach(e => { registry.entityArea[e.entity_id] = e.area_id || deviceArea[e.device_id] || null; });
    } catch (e) { /* no admin rights – listed without rooms */ }
  }

  function onEntities(ents) {
    const pick = d => Object.values(ents)
      .filter(e => e.entity_id.startsWith(d + '.') && e.state !== 'unavailable')
      .map(e => ({ id: e.entity_id, name: (e.attributes && e.attributes.friendly_name) || e.entity_id, area: null }));
    const all = { light: pick('light'), media_player: pick('media_player'), tts: pick('tts') };
    const s = JSON.stringify([all.light, all.media_player, all.tts].map(l => l.map(x => x.id + x.name).sort()));
    if (s === sig) return;
    sig = s;
    Object.values(all).forEach(list => list.forEach(x => { x.area = registry.areas[registry.entityArea[x.id]] || null; }));
    Object.values(all).forEach(list => list.sort((a, b) => (a.area || '￿').localeCompare(b.area || '￿') || a.name.localeCompare(b.name)));
    state.all = all;
    if (!state.tts && all.tts.length) state.tts = (all.tts.find(t => t.id === 'tts.home_assistant_cloud') || all.tts[0]).id;
    emit('entities');
  }

  /** url + regular HA login, or url + long-lived access token (token given). */
  async function connect(url, token) {
    state.status = 'connecting'; state.error = null; emit('status');
    const fromLogin = location.search.includes('auth_callback');
    try {
      await loadLib();
      const H = global.HAWS;
      const base = url ? url.trim().replace(/\/+$/, '') : '';
      let auth;
      if (token) {
        if (!base) throw new Error('url');
        auth = H.createLongLivedTokenAuth(base, token.trim());
      } else {
        const opts = { saveTokens, loadTokens };
        if (base) opts.hassUrl = base;
        auth = await H.getAuth(opts);
        if (fromLogin) history.replaceState(null, '', location.pathname + location.hash);
      }
      state.url = auth.data.hassUrl;
      state.conn = await H.createConnection({ auth });
      await loadRegistry();
      if (token) { try { localStorage.setItem(LLT, JSON.stringify({ url: base, token: token.trim() })); } catch (e) { /* ignore */ } }
      H.subscribeEntities(state.conn, onEntities);
      state.conn.addEventListener('disconnected', () => { state.status = 'error'; state.error = 'disconnected'; emit('status'); });
      state.conn.addEventListener('ready', () => { state.status = 'on'; state.error = null; emit('status'); });
      state.status = 'on';
      emit('status');
    } catch (e) {
      const code = e && (e.code !== undefined ? e.code : e.message);
      state.status = (url || token || fromLogin) ? 'error' : 'off';
      state.error = String(code);
      emit('status');
    }
  }
  async function resume() {
    let has = false, llt = null;
    try { has = !!localStorage.getItem(TOKENS); llt = JSON.parse(localStorage.getItem(LLT) || 'null'); } catch (e) { /* ignore */ }
    if (llt && llt.url && llt.token && !location.search.includes('auth_callback')) await connect(llt.url, llt.token);
    else if (has || location.search.includes('auth_callback')) await connect(null);
  }
  function disconnect() {
    try { localStorage.removeItem(TOKENS); localStorage.removeItem(LLT); } catch (e) { /* ignore */ }
    if (state.conn) state.conn.close();
    state.conn = null; state.status = 'off'; sig = ''; state.all = { light: [], media_player: [], tts: [] }; emit('status');
  }

  const on = () => state.status === 'on' && !!state.conn;
  const call = (domain, service, data, target) =>
    on() ? global.HAWS.callService(state.conn, domain, service, data, target).catch(e => { console.warn('HA', domain, service, e); }) : Promise.resolve();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const roomsOf = which => (which === 'A' || which === 'B') ? [which] : ['A', 'B'];
  const lightsOf = which => roomsOf(which).flatMap(r => state.rooms[r].lights);
  const speakersOf = which => [...new Set(roomsOf(which).flatMap(r => state.rooms[r].speakers))];
  const allLights = () => [...new Set(lightsOf('both'))];
  const lightsReady = () => on() && state.lightsOn && allLights().length > 0;

  const look = (m, transition) => {
    const c = MOODS[m]; if (!c) return null;
    const d = { brightness_pct: c.pct, transition: transition === undefined ? 1 : transition };
    if (c.rgb) d.rgb_color = c.rgb; else d.color_temp_kelvin = c.kelvin;
    return d;
  };

  async function snapshot() {
    if (!lightsReady() || state.snapshot) return;
    state.snapshot = true;
    await call('scene', 'create', { scene_id: SCENE, snapshot_entities: allLights() });
  }
  async function restore() {
    if (!lightsReady() || !state.snapshot) return;
    state.snapshot = false;
    await call('scene', 'turn_on', { entity_id: `scene.${SCENE}`, transition: 2 });
  }
  async function mood(name, which) {
    if (!lightsReady()) return;
    const ids = lightsOf(which || 'both'); if (!ids.length) return;
    await snapshot();
    await call('light', 'turn_on', look(name), { entity_id: ids });
  }
  async function flash(rgb, times, which) {
    if (!lightsReady()) return;
    const ids = lightsOf(which || 'both'); if (!ids.length) return;
    await snapshot();
    for (let i = 0; i < (times || 2); i++) {
      await call('light', 'turn_on', { rgb_color: rgb, brightness_pct: 100, transition: 0 }, { entity_id: ids });
      await sleep(300);
      await call('light', 'turn_on', { rgb_color: rgb, brightness_pct: 5, transition: 0 }, { entity_id: ids });
      await sleep(260);
    }
  }
  async function explode() {
    if (!lightsReady()) return;
    const ids = allLights();
    await snapshot();
    await call('light', 'turn_on', { rgb_color: [255, 255, 255], brightness_pct: 100, transition: 0 }, { entity_id: ids });
    await sleep(180);
    await flash([255, 60, 0], 3);
    await call('light', 'turn_on', look('red', 0.5), { entity_id: ids });
  }

  /** Announcement on the room speakers (both rooms by default). */
  async function say(text, which) {
    if (!on() || !state.voiceOn || !state.tts) return false;
    const sp = speakersOf(which || 'both');
    if (!sp.length) return false;
    if (state.volume !== null) await call('media_player', 'volume_set', { volume_level: state.volume / 100 }, { entity_id: sp });
    await call('tts', 'speak', { media_player_entity_id: sp, message: text, language: state.lang, cache: true }, { entity_id: state.tts });
    return true;
  }
  const hasSpeakers = () => on() && state.voiceOn && !!state.tts && speakersOf('both').length > 0;

  async function test() {
    await say('Hallo! Hier spricht Room Bomb. Raum A und Raum B sind verbunden.');
    if (!lightsReady()) return;
    const had = state.snapshot;
    await mood('play'); await sleep(1500);
    await mood('hurry', 'A'); await mood('hostage', 'B'); await sleep(1500);
    await explode(); await sleep(1500);
    if (!had) await restore();
  }

  function save() {
    try { localStorage.setItem('rb.haCfg', JSON.stringify({ rooms: state.rooms, tts: state.tts, lang: state.lang, volume: state.volume, voiceOn: state.voiceOn, lightsOn: state.lightsOn })); } catch (e) { /* ignore */ }
  }
  function load() {
    try { const c = JSON.parse(localStorage.getItem('rb.haCfg')); if (c) Object.assign(state, c); } catch (e) { /* ignore */ }
  }
  load();

  global.RB_HA = {
    state, connect, resume, disconnect, save, mood, flash, explode, restore, say, test, hasSpeakers,
    lightsReady, onChange(fn) { state.listeners.push(fn); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
