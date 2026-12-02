/* ==========================================================================
   Room Bomb – roles, presets and deck helpers.
   Every role has: id, short code (for QR links), name, icon, team or sides,
   category, goal (how you win), how (what you do), optional minPlayers
   (needs colour sharing = 11+), pairs (recommended partners).
   sides: ['blue','red'] means the role exists as a blue AND a red card.
   ========================================================================== */
(function (global) {
  'use strict';

  const TEAM_GOAL = {
    blue: 'Dein Team gewinnt, wenn Präsident und Bomber am Ende in verschiedenen Räumen sind.',
    red: 'Dein Team gewinnt, wenn Präsident und Bomber am Ende im selben Raum sind.'
  };

  const R = [
    // ---------- Core ----------
    { id: 'president', c: 'PR', name: 'Präsident', icon: '🎩', team: 'blue', cat: 'core',
      goal: 'Blau gewinnt, wenn du am Ende NICHT im selben Raum wie der Bomber bist.',
      how: 'Du bist die wichtigste Person im blauen Team. Finde heraus, wo der Bomber ist, und bleib weg von ihm.' },
    { id: 'bomber', c: 'BO', name: 'Bomber', icon: '💣', team: 'red', cat: 'core',
      goal: 'Rot gewinnt, wenn du am Ende im selben Raum wie der Präsident bist. Dann sterben alle in deinem Raum.',
      how: 'Finde den Präsidenten und sorg dafür, dass ihr am Ende zusammen seid. Bleib unauffällig.' },
    { id: 'blue_team', c: 'BT', name: 'Blaues Team', icon: '🛡️', team: 'blue', cat: 'core', multi: true,
      goal: TEAM_GOAL.blue, how: 'Keine Sonderfähigkeit. Beschütze den Präsidenten und enttarne den Bomber.' },
    { id: 'red_team', c: 'RT', name: 'Rotes Team', icon: '🧨', team: 'red', cat: 'core', multi: true,
      goal: TEAM_GOAL.red, how: 'Keine Sonderfähigkeit. Hilf dem Bomber, zum Präsidenten zu kommen.' },
    { id: 'gambler', c: 'GA', name: 'Zocker', icon: '🎲', team: 'grey', cat: 'grey', pause: 10,
      goal: 'Du gewinnst, wenn du richtig vorhersagst, wer gewinnt.',
      how: 'Nach der letzten Runde, bevor alle aufdecken, sagst du laut: „Blau“, „Rot“ oder „keiner“. Perfekt bei ungerader Spielerzahl.' },

    // ---------- Doctor / Engineer & backups ----------
    { id: 'doctor', c: 'DR', name: 'Ärztin', icon: '🩺', team: 'blue', cat: 'support', pairs: ['engineer'],
      goal: TEAM_GOAL.blue + ' Zusätzlich: Der Präsident muss bis zum Ende mit dir die Karte getauscht haben (Card Share), sonst verliert Blau.',
      how: 'Finde den Präsidenten und zeigt euch gegenseitig die Karten.' },
    { id: 'engineer', c: 'EN', name: 'Ingenieur', icon: '🔧', team: 'red', cat: 'support', pairs: ['doctor'],
      goal: TEAM_GOAL.red + ' Zusätzlich: Der Bomber muss bis zum Ende mit dir die Karte getauscht haben (Card Share), sonst verliert Rot.',
      how: 'Finde den Bomber und zeigt euch gegenseitig die Karten. Sonst ist die Bombe nicht scharf.' },
    { id: 'nurse', c: 'NU', name: 'Krankenpfleger', icon: '💉', team: 'blue', cat: 'support', bury: true, pairs: ['tinkerer'],
      goal: TEAM_GOAL.blue, how: 'Ersatz für die Ärztin: Ist die Ärztin-Karte vergraben, übernimmst du ihre Aufgabe (Card Share mit dem Präsidenten).' },
    { id: 'tinkerer', c: 'TI', name: 'Bastler', icon: '🪛', team: 'red', cat: 'support', bury: true, pairs: ['nurse'],
      goal: TEAM_GOAL.red, how: 'Ersatz für den Ingenieur: Ist die Ingenieur-Karte vergraben, übernimmst du seine Aufgabe (Card Share mit dem Bomber).' },
    { id: 'daughter', c: 'DA', name: 'Tochter des Präsidenten', icon: '👑', team: 'blue', cat: 'support', bury: true, pairs: ['martyr'],
      goal: TEAM_GOAL.blue, how: 'Ersatz für den Präsidenten: Ist die Präsidenten-Karte vergraben, bist DU der Präsident.' },
    { id: 'martyr', c: 'MA', name: 'Märtyrer', icon: '🔥', team: 'red', cat: 'support', bury: true, pairs: ['daughter'],
      goal: TEAM_GOAL.red, how: 'Ersatz für den Bomber: Ist die Bomber-Karte vergraben, bist DU der Bomber.' },
    { id: 'knight', c: 'KN', name: 'Dienstagsritter', icon: '🤗', team: 'blue', cat: 'power', pairs: ['drboom'],
      goal: TEAM_GOAL.blue, how: 'Zeigst du dem Bomber deine Karte und er dir seine, explodiert sofort dein Raum, nur der Präsident überlebt. Das Spiel ist dann sofort vorbei.' },
    { id: 'drboom', c: 'DB', name: 'Dr. Bumm', icon: '💥', team: 'red', cat: 'power', pairs: ['knight'],
      goal: TEAM_GOAL.red, how: 'Zeigst du dem Präsidenten deine Karte und er dir seine, explodiert sofort dein Raum, Rot gewinnt. Das Spiel ist sofort vorbei.' },

    // ---------- Fun / acting (blue + red) ----------
    { id: 'clown', c: 'CL', name: 'Clown', icon: '🤡', sides: ['blue', 'red'], cat: 'fun',
      how: 'Du musst das ganze Spiel über lächeln. Immer.' },
    { id: 'mime', c: 'MI', name: 'Pantomime', icon: '🤐', sides: ['blue', 'red'], cat: 'fun',
      how: 'Du darfst keinen einzigen Ton machen. Nur Gesten!' },
    { id: 'blind', c: 'BL', name: 'Blind', icon: '🙈', sides: ['blue', 'red'], cat: 'fun',
      how: 'Lass die Augen das ganze Spiel über zu. Lass dich führen und pass auf dich auf.' },
    { id: 'angel', c: 'AN', name: 'Engel', icon: '😇', sides: ['blue', 'red'], cat: 'fun', pairs: ['demon'],
      how: 'Du darfst nur die Wahrheit SAGEN. Mit Gesten oder Karten darfst du trotzdem täuschen.' },
    { id: 'demon', c: 'DE', name: 'Dämon', icon: '😈', sides: ['blue', 'red'], cat: 'fun', pairs: ['angel'],
      how: 'Alles, was du SAGST, muss gelogen sein. Mit Gesten oder Karten darfst du die Wahrheit zeigen.' },
    { id: 'paparazzo', c: 'PA', name: 'Paparazzo', icon: '📸', sides: ['blue', 'red'], cat: 'fun',
      how: 'Sei so aufdringlich wie möglich: Lass keine privaten Gespräche zu, ohne jemanden anzufassen.' },

    // ---------- Hiding (blue + red) ----------
    { id: 'shy', c: 'SH', name: 'Schüchtern', icon: '🫣', sides: ['blue', 'red'], cat: 'hide',
      how: 'Du darfst deine Karte NIEMANDEM zeigen, auch keinen Teil davon. Perfekte Ausrede für den Bomber, also wirst du verdächtigt.' },
    { id: 'paranoid', c: 'PN', name: 'Paranoid', icon: '👀', sides: ['blue', 'red'], cat: 'hide',
      how: 'Du darfst deine Karte nur EIN einziges Mal im ganzen Spiel mit jemandem tauschen (Card Share).' },
    { id: 'coyboy', c: 'CO', name: 'Zurückhaltend', icon: '🙊', sides: ['blue', 'red'], cat: 'hide', minPlayers: 11,
      how: 'Du darfst nur deine Farbe zeigen (Color Share), nie die ganze Karte.' },
    { id: 'negotiator', c: 'NE', name: 'Verhandler', icon: '🤝', sides: ['blue', 'red'], cat: 'hide', minPlayers: 11,
      how: 'Du darfst nur komplette Kartentausche machen (Card Share). Keine Farbe, nicht öffentlich zeigen.' },
    { id: 'psychologist', c: 'PS', name: 'Psychologin', icon: '🧠', sides: ['blue', 'red'], cat: 'hide',
      how: 'Zeigst du deine Karte jemandem, der schüchtern, zurückhaltend oder paranoid ist, darf er danach mit dir tauschen. Dann ist er geheilt.' },

    // ---------- Powers (blue + red) ----------
    { id: 'agent', c: 'AG', name: 'Agent', icon: '🕵️', sides: ['blue', 'red'], cat: 'power', minPlayers: 11,
      how: 'Einmal pro Runde: Zeig jemandem heimlich deine Karte und sag: „Ich nutze meine Agentenkraft. Du musst mit mir tauschen.“ Er muss dir seine Karte zeigen.' },
    { id: 'enforcer', c: 'EF', name: 'Vollstrecker', icon: '👮', sides: ['blue', 'red'], cat: 'power', minPlayers: 11,
      how: 'Einmal pro Runde: Zeig zwei Leuten deine Karte und sag: „Ihr zeigt euch jetzt eure Karten.“ Die beiden müssen sich gegenseitig ihre Karten zeigen.' },
    { id: 'conman', c: 'CM', name: 'Betrüger', icon: '🃏', sides: ['blue', 'red'], cat: 'power', minPlayers: 11,
      how: 'Wer mit dir nur die Farbe zeigen will, muss stattdessen die ganze Karte zeigen. Du auch.' },
    { id: 'criminal', c: 'CR', name: 'Gauner', icon: '🦹', sides: ['blue', 'red'], cat: 'power',
      how: 'Wer mit dir Karten tauscht, wird „schüchtern“: Er darf danach niemandem mehr seine Karte zeigen. Sag es ihm.' },
    { id: 'thug', c: 'TH', name: 'Schläger', icon: '👊', sides: ['blue', 'red'], cat: 'power', minPlayers: 11,
      how: 'Wer mit dir Karten tauscht, wird „zurückhaltend“: Er darf danach nur noch die Farbe zeigen. Sag es ihm.' },
    { id: 'dealer', c: 'DL', name: 'Dealer', icon: '💊', sides: ['blue', 'red'], cat: 'power',
      how: 'Wer mit dir Karten tauscht, wird „leichtsinnig“: Er darf danach kein Angebot zum Zeigen mehr ablehnen. Sag es ihm.' },
    { id: 'medic', c: 'ME', name: 'Sanitäter', icon: '⛑️', sides: ['blue', 'red'], cat: 'power',
      how: 'Wer mit dir Karten tauscht, verliert alle Zustände (schüchtern, verflucht …).' },
    { id: 'mummy', c: 'MU', name: 'Mumie', icon: '🧟‍♂️', sides: ['blue', 'red'], cat: 'power',
      how: 'Wer mit dir Karten tauscht, ist „verflucht“: Er darf keinen Ton mehr machen. Sag es ihm.' },
    { id: 'invincible', c: 'IN', name: 'Unverwundbar', icon: '🦸', sides: ['blue', 'red'], cat: 'power',
      how: 'Keine Fähigkeit und kein Zustand wirkt auf dich. Lüg darüber nie.' },
    { id: 'mayor', c: 'MY', name: 'Bürgermeister', icon: '🏛️', sides: ['blue', 'red'], cat: 'power',
      how: 'Bei gerader Personenzahl im Raum: Zeig deine Karte öffentlich beim Anführer-Stürzen, dann zählt deine Stimme doppelt.' },
    { id: 'usurper', c: 'US', name: 'Putschist', icon: '✊', sides: ['blue', 'red'], cat: 'power',
      how: 'Einmal im Spiel (nicht in der letzten Runde): Zeig deine Karte öffentlich und du bist sofort Anführer. Die Karte bleibt danach offen.' },
    { id: 'security', c: 'SE', name: 'Security', icon: '🦺', sides: ['blue', 'red'], cat: 'power',
      how: 'Einmal im Spiel: Zeig deine Karte öffentlich, zeig auf jemanden und sag „Du gehst nirgendwohin.“ Diese Person darf diese Runde keine Geisel sein.' },
    { id: 'bouncer', c: 'BN', name: 'Türsteher', icon: '🚪', sides: ['blue', 'red'], cat: 'power',
      how: 'Ist dein Raum voller als der andere: Zeig jemandem deine Karte und sag „Raus!“. Er muss sofort den Raum wechseln. Nicht in der letzten Runde.' },
    { id: 'ambassador', c: 'AM', name: 'Botschafter', icon: '🕊️', sides: ['blue', 'red'], cat: 'power', minPlayers: 11, extra: true,
      how: 'Sag sofort laut, dass du Botschafter bist; deine Karte ist offen. Du darfst frei zwischen den Räumen gehen, zählst aber in keinem Raum mit. Immer zu zweit spielen.' },
    { id: 'spy', c: 'SP', name: 'Spion', icon: '🥸', sides: ['blue', 'red'], cat: 'power', minPlayers: 11,
      how: 'Deine Karte zeigt die Farbe des ANDEREN Teams. Beim Farbe-Zeigen täuschst du also alle.' },
    { id: 'cupid', c: 'CU', name: 'Amor', icon: '💘', team: 'red', cat: 'power', pairs: ['eris'],
      goal: TEAM_GOAL.red, how: 'Einmal im Spiel: Zeig zwei Leuten deine Karte und sag „Ihr seid verliebt.“ Die beiden gewinnen nur noch, wenn sie am Ende im selben Raum sind. Trick: Präsident + Bomber!' },
    { id: 'eris', c: 'ER', name: 'Eris', icon: '💔', team: 'blue', cat: 'power', pairs: ['cupid'],
      goal: TEAM_GOAL.blue, how: 'Einmal im Spiel: Zeig zwei Leuten deine Karte und sag „Ihr hasst euch.“ Die beiden gewinnen nur noch, wenn sie am Ende in verschiedenen Räumen sind. Trick: Präsident + Bomber!' },

    // ---------- Grey (own goals) ----------
    { id: 'intern', c: 'IT', name: 'Praktikant', icon: '☕', team: 'grey', cat: 'grey', pairs: ['victim'],
      goal: 'Du gewinnst, wenn du am Ende im selben Raum wie der Präsident bist.', how: 'Kein Team. Häng dich an den Präsidenten.' },
    { id: 'victim', c: 'VI', name: 'Opfer', icon: '🎯', team: 'grey', cat: 'grey', pairs: ['intern'],
      goal: 'Du gewinnst, wenn du am Ende im selben Raum wie der Bomber bist.', how: 'Kein Team. Such die Nähe zum Bomber.' },
    { id: 'survivor', c: 'SU', name: 'Überlebender', icon: '🏃', team: 'grey', cat: 'grey', pairs: ['rival'],
      goal: 'Du gewinnst, wenn du am Ende NICHT im selben Raum wie der Bomber bist.', how: 'Kein Team. Bleib weg vom Bomber.' },
    { id: 'rival', c: 'RI', name: 'Rivale', icon: '😤', team: 'grey', cat: 'grey', pairs: ['survivor'],
      goal: 'Du gewinnst, wenn du am Ende NICHT im selben Raum wie der Präsident bist.', how: 'Kein Team. Bleib weg vom Präsidenten.' },
    { id: 'wife', c: 'WI', name: 'Ehefrau', icon: '💍', team: 'grey', cat: 'grey', pairs: ['mistress'],
      goal: 'Du gewinnst, wenn du am Ende beim Präsidenten bist und die Geliebte nicht.', how: 'Kein Team.' },
    { id: 'mistress', c: 'MS', name: 'Geliebte', icon: '💋', team: 'grey', cat: 'grey', pairs: ['wife'],
      goal: 'Du gewinnst, wenn du am Ende beim Präsidenten bist und die Ehefrau nicht.', how: 'Kein Team.' },
    { id: 'romeo', c: 'RO', name: 'Romeo', icon: '🌹', team: 'grey', cat: 'grey', pairs: ['juliet'],
      goal: 'Du gewinnst, wenn du am Ende mit Julia UND dem Bomber im selben Raum bist.', how: 'Kein Team.' },
    { id: 'juliet', c: 'JU', name: 'Julia', icon: '🥀', team: 'grey', cat: 'grey', pairs: ['romeo'],
      goal: 'Du gewinnst, wenn du am Ende mit Romeo UND dem Bomber im selben Raum bist.', how: 'Kein Team.' },
    { id: 'butler', c: 'BU', name: 'Butler', icon: '🤵', team: 'grey', cat: 'grey', pairs: ['maid'],
      goal: 'Du gewinnst, wenn du am Ende mit dem Dienstmädchen UND dem Präsidenten im selben Raum bist.', how: 'Kein Team.' },
    { id: 'maid', c: 'MD', name: 'Dienstmädchen', icon: '🧹', team: 'grey', cat: 'grey', pairs: ['butler'],
      goal: 'Du gewinnst, wenn du am Ende mit dem Butler UND dem Präsidenten im selben Raum bist.', how: 'Kein Team.' },
    { id: 'ahab', c: 'AH', name: 'Ahab', icon: '⚓', team: 'grey', cat: 'grey', pairs: ['moby'],
      goal: 'Du gewinnst, wenn Moby am Ende beim Bomber ist und du nicht.', how: 'Kein Team.' },
    { id: 'moby', c: 'MO', name: 'Moby', icon: '🐋', team: 'grey', cat: 'grey', pairs: ['ahab'],
      goal: 'Du gewinnst, wenn Ahab am Ende beim Bomber ist und du nicht.', how: 'Kein Team.' },
    { id: 'bombbot', c: 'BB', name: 'Bomben-Bot', icon: '🤖', team: 'grey', cat: 'grey', pairs: ['queen'],
      goal: 'Du gewinnst, wenn du am Ende beim Bomber bist, der Präsident aber nicht.', how: 'Kein Team.' },
    { id: 'queen', c: 'QU', name: 'Königin', icon: '👸', team: 'grey', cat: 'grey', pairs: ['bombbot'],
      goal: 'Du gewinnst, wenn du am Ende weder beim Präsidenten noch beim Bomber bist.', how: 'Kein Team.' },
    { id: 'agoraphobe', c: 'AP', name: 'Stubenhocker', icon: '🏠', team: 'grey', cat: 'grey', pairs: ['traveler'],
      goal: 'Du gewinnst, wenn du deinen Startraum nie verlässt.', how: 'Kein Team. Sorg dafür, dass dich niemand als Geisel schickt.' },
    { id: 'traveler', c: 'TR', name: 'Reisender', icon: '🧳', team: 'grey', cat: 'grey', pairs: ['agoraphobe'],
      goal: 'Du gewinnst, wenn du in den meisten Runden als Geisel verschickt wirst (bei 3 Runden: 2-mal).', how: 'Kein Team. Bring die Anführer dazu, dich zu schicken.' },
    { id: 'anarchist', c: 'AR', name: 'Anarchist', icon: 'Ⓐ', team: 'grey', cat: 'grey', pairs: ['minion'],
      goal: 'Du gewinnst, wenn deine Stimme in den meisten Runden geholfen hat, einen Anführer zu stürzen.', how: 'Kein Team. Zettel Putsche an.' },
    { id: 'minion', c: 'MN', name: 'Mitläufer', icon: '🙇', team: 'grey', cat: 'grey', pairs: ['anarchist'],
      goal: 'Du gewinnst, wenn in deinem Raum nie ein Anführer gestürzt wird.', how: 'Kein Team. Halte die Anführer im Amt.' },
    { id: 'mastermind', c: 'MM', name: 'Drahtzieher', icon: '♟️', team: 'grey', cat: 'grey',
      goal: 'Du gewinnst, wenn du am Ende Anführer bist UND irgendwann Anführer des anderen Raums warst.', how: 'Kein Team. Schwer, aber legendär.' },
    { id: 'mi6', c: 'M6', name: 'MI6', icon: '🍸', team: 'grey', cat: 'grey',
      goal: 'Du gewinnst, wenn du mit dem Bomber UND dem Präsidenten Karten getauscht hast.', how: 'Kein Team. Mach Deals mit beiden Seiten.' },
    { id: 'tyrant', c: 'NT', name: 'Atom-Tyrann', icon: '☢️', team: 'grey', cat: 'grey',
      goal: 'Du gewinnst, wenn weder Präsident noch Bomber mit dir Karten getauscht haben. Dann verlieren ALLE anderen.', how: 'Kein Team. Du darfst kein Angebot zum Kartentausch ablehnen.' },
    { id: 'clone', c: 'CN', name: 'Klon', icon: '👯', team: 'grey', cat: 'grey', pairs: ['robot'],
      goal: 'Du gewinnst, wenn die erste Person gewinnt, mit der du Karte oder Farbe getauscht hast.', how: 'Kein Team. Wähle deinen ersten Tausch klug. Kein Tausch = verloren.' },
    { id: 'robot', c: 'RB', name: 'Roboter', icon: '🦾', team: 'grey', cat: 'grey', pairs: ['clone'],
      goal: 'Du gewinnst, wenn die erste Person verliert, mit der du Karte oder Farbe getauscht hast.', how: 'Kein Team. Kein Tausch = verloren.' },
    { id: 'privateeye', c: 'PE', name: 'Detektivin', icon: '🔎', team: 'grey', cat: 'grey', pause: 5, needsBury: true,
      goal: 'Du gewinnst, wenn du am Ende richtig sagst, welche Karte vergraben ist.', how: 'Kein Team. Nach der letzten Runde sagst du laut deinen Tipp. Nur mit „Karte vergraben“.' },
    { id: 'sniper', c: 'SN', name: 'Scharfschütze', icon: '🎯', team: 'grey', cat: 'grey', pause: 15, pairs: ['target', 'decoy'],
      goal: 'Du gewinnst, wenn du am Ende das Ziel erschießt.', how: 'Kein Team. Nach der letzten Runde zeigst du laut auf eine Person. Ist es das Ziel, gewinnst du.' },
    { id: 'target', c: 'TA', name: 'Ziel', icon: '🎯', team: 'grey', cat: 'grey', pairs: ['sniper', 'decoy'],
      goal: 'Du gewinnst, wenn der Scharfschütze dich am Ende NICHT erschießt.', how: 'Kein Team. Versteck dich.' },
    { id: 'decoy', c: 'DC', name: 'Lockvogel', icon: '🦆', team: 'grey', cat: 'grey', pairs: ['sniper', 'target'],
      goal: 'Du gewinnst, wenn der Scharfschütze dich am Ende erschießt.', how: 'Kein Team. Benimm dich wie das Ziel.' },

    // ---------- Chaos ----------
    { id: 'zombie', c: 'ZO', name: 'Zombie', icon: '🧟', team: 'green', cat: 'chaos',
      goal: 'Team Zombie gewinnt, wenn am Ende alle Überlebenden Zombies sind.',
      how: 'Wer mit dir Karte oder Farbe tauscht, wird Zombie. Sag dann: „Ich bin Zombie, und jetzt du auch.“ Neue Zombies stecken genauso an.' },
    { id: 'leprechaun', c: 'LE', name: 'Kobold', icon: '🍀', team: 'green', cat: 'chaos',
      goal: 'Wer am Ende die Kobold-Karte hat, gewinnt.',
      how: 'Du darfst kein Angebot zum Zeigen ablehnen. Wer mit dir Karte oder Farbe tauscht, tauscht sofort die KARTE mit dir. Jeder kann nur einmal Kobold sein.' },
    { id: 'hotpotato', c: 'HP', name: 'Heiße Kartoffel', icon: '🥔', team: 'grey', cat: 'chaos',
      goal: 'Wer am Ende die Kartoffel-Karte hat, verliert.',
      how: 'Wer mit dir Karte oder Farbe tauscht, tauscht sofort die KARTE mit dir. Werd die Kartoffel schnell los!' },
    { id: 'drunk', c: 'DK', name: 'Betrunken', icon: '🍺', team: 'purple', cat: 'chaos', needsSober: true,
      goal: 'Du weißt erst in der letzten Runde, wer du bist.',
      how: 'Zu Beginn der letzten Runde tauschst du heimlich deine Karte gegen die verdeckte „Nüchtern“-Karte in der Mitte. Ab dann bist du diese Rolle. Vergisst du es, verlierst du.' }
  ];

  const CATS = [
    { id: 'core', name: 'Grundrollen' },
    { id: 'support', name: 'Ärztin, Ingenieur & Ersatz' },
    { id: 'hide', name: 'Verstecken & Misstrauen' },
    { id: 'fun', name: 'Spaßrollen' },
    { id: 'power', name: 'Fähigkeiten' },
    { id: 'grey', name: 'Graue (eigenes Ziel)' },
    { id: 'chaos', name: 'Chaos' }
  ];

  const byId = Object.fromEntries(R.map(r => [r.id, r]));
  const byCode = Object.fromEntries(R.map(r => [r.c, r]));

  /** Deck keys: "id" for single-colour roles, "id@blue" / "id@red" for two-sided roles. */
  const keyOf = (id, side) => (byId[id] && byId[id].sides ? `${id}@${side}` : id);
  function parse(key) {
    const [id, side] = key.split('@');
    const r = byId[id];
    if (!r) return null;
    const team = r.sides ? side : r.team;
    return { key, role: r, team, side: side || null };
  }
  /* ---------- language ---------- */
  let LANG = 'de';
  const EN = () => global.RB_ROLES_EN || {};
  const isEn = () => LANG === 'en' && global.RB_ROLES_EN;
  const setLang = l => { LANG = l === 'en' ? 'en' : 'de'; };
  const TEAM_NAMES = { de: { blue: 'Blau', red: 'Rot', grey: 'Grau', green: 'Grün', purple: '????' },
                       en: { blue: 'Blue', red: 'Red', grey: 'Grey', green: 'Green', purple: '????' } };
  const TEAM_NAME = new Proxy({}, { get: (_, t) => TEAM_NAMES[LANG][t] });
  const TEAM_EMO = { blue: '🔵', red: '🔴', grey: '⚪', green: '🟢', purple: '🟣' };
  const nameOf = r => (isEn() && EN()[r.id]) ? EN()[r.id][0] : r.name;
  const howOf = r => (isEn() && EN()[r.id]) ? EN()[r.id][2] : r.how;
  const teamGoal = t => isEn() ? EN().TEAM_GOAL[t] : TEAM_GOAL[t];
  const goalOf = p => { if (isEn() && EN()[p.role.id]) return EN()[p.role.id][1] || teamGoal(p.team) || ''; return p.role.goal || TEAM_GOAL[p.team] || ''; };
  const catName = c => isEn() ? EN().CATS[c.id] : c.name;
  const presetText = p => isEn() ? { name: EN().PRESETS[p.id][0], desc: EN().PRESETS[p.id][1] } : { name: p.name, desc: p.desc };
  /** Colour a card shows when only the team is revealed (the Spy shows the other team). */
  const shownColor = p => p.role.id === 'spy' ? (p.team === 'blue' ? 'red' : 'blue') : p.team;

  /* ---------- Presets: specials; filled up with team cards automatically ---------- */
  const PRESETS = [
    { id: 'basic', name: 'Grundspiel', icon: '🎓', desc: 'Nur Präsident, Bomber und Teams. Zum Lernen.',
      keys: [] },
    { id: 'docs', name: 'Ärztin & Ingenieur', icon: '🩺', desc: 'Präsident und Bomber müssen sich zeigen.',
      keys: ['doctor', 'engineer'] },
    { id: 'hide', name: 'Versteckspiel', icon: '🫣', desc: 'Nicht-Zeigen ist kein Beweis mehr.',
      keys: ['doctor', 'engineer', 'shy@blue', 'shy@red', 'paranoid@blue', 'paranoid@red'] },
    { id: 'fun', name: 'Spaßrunde', icon: '🤡', desc: 'Lächeln, schweigen, blind tappen.',
      keys: ['doctor', 'engineer', 'clown@blue', 'clown@red', 'mime@blue', 'mime@red', 'blind@blue', 'blind@red'] },
    { id: 'boom', name: 'Explosiv', icon: '💥', desc: 'Jeder Kartentausch kann das Spiel beenden.',
      keys: ['doctor', 'engineer', 'knight', 'drboom', 'shy@blue', 'shy@red'] },
    { id: 'grey', name: 'Graue Zone', icon: '⚪', desc: 'Leute mit eigenen Zielen mischen mit.',
      keys: ['doctor', 'engineer', 'intern', 'victim', 'survivor', 'rival'] },
    { id: 'love', name: 'Liebe & Hass', icon: '💘', desc: 'Amor, Eris, Ehefrau und Geliebte.',
      keys: ['doctor', 'engineer', 'cupid', 'eris', 'wife', 'mistress'] },
    { id: 'chaos', name: 'Chaos', icon: '🧟', desc: 'Zombie und Betrunkener. Für Fortgeschrittene.',
      keys: ['doctor', 'engineer', 'zombie', 'drunk', 'angel@blue', 'demon@red'] },
    { id: 'big', name: 'Große Runde (11+)', icon: '🕵️', desc: 'Farbe zeigen erlaubt, Agenten & Co.',
      keys: ['doctor', 'engineer', 'agent@blue', 'agent@red', 'enforcer@blue', 'enforcer@red', 'conman@blue', 'conman@red', 'coyboy@blue', 'coyboy@red'] }
  ];

  /** Build a full deck of n cards from a list of special keys. */
  function fill(specials, n, players) {
    const odd = (players === undefined ? n : players) % 2 === 1;
    const deck = ['president', 'bomber', ...specials.filter(k => k !== 'president' && k !== 'bomber')].slice(0, n);
    const count = t => deck.filter(k => parse(k).team === t).length;
    while (deck.length < n) {
      const b = count('blue'), r = count('red');
      if (b < r) deck.push('blue_team');
      else if (r < b) deck.push('red_team');
      else if (odd && !deck.includes('gambler')) deck.push('gambler');
      else deck.push('blue_team');
    }
    return deck;
  }

  /** Round plan by player count: [[minutes, hostages], ...]
      3 rounds = rulebook table; 5 rounds (11+ only) = leader card. */
  function rounds(n, five) {
    if (five && n > 10) {
      const h = n <= 13 ? [2, 2, 1, 1, 1] : n <= 17 ? [3, 2, 2, 1, 1] : n <= 21 ? [4, 3, 2, 1, 1] : [5, 4, 3, 2, 1];
      return [5, 4, 3, 2, 1].map((m, i) => [m, h[i]]);
    }
    const h = n <= 10 ? [1, 1, 1] : n <= 21 ? [2, 1, 1] : [3, 2, 1];
    return [3, 2, 1].map((m, i) => [m, h[i]]);
  }

  /** Warnings for a deck. */
  function check(deck, n, bury) {
    const w = [], en = isEn(), N = r => nameOf(r);
    const ids = deck.map(k => parse(k).role.id);
    const has = id => ids.includes(id);
    if (!has('president')) w.push(en ? 'The President is missing.' : 'Der Präsident fehlt.');
    if (!has('bomber')) w.push(en ? 'The Bomber is missing.' : 'Der Bomber fehlt.');
    const need = n + (bury ? 1 : 0) + (has('drunk') ? 1 : 0);
    if (deck.length !== need) w.push(en ? `${deck.length} cards, ${need} needed.` : `Es sind ${deck.length} Karten, gebraucht werden ${need}.`);
    const seen = new Set();
    deck.forEach(k => {
      const r = parse(k).role;
      if (seen.has(r.id)) return; seen.add(r.id);
      if (r.minPlayers && n < r.minPlayers) w.push(en ? `${N(r)} only works from ${r.minPlayers} players (colour share).` : `${N(r)} funktioniert erst ab ${r.minPlayers} Leuten (Farbe zeigen).`);
      (r.pairs || []).forEach(p => { if (!has(p)) w.push(en ? `${N(r)} is usually played with ${N(byId[p])}.` : `${N(r)} wird normalerweise mit ${N(byId[p])} gespielt.`); });
      if (r.bury && !bury) w.push(en ? `${N(r)} is a backup and only makes sense with "bury a card".` : `${N(r)} ist ein Ersatz und lohnt sich nur mit „Karte vergraben“.`);
      if (r.needsBury && !bury) w.push(en ? `${N(r)} needs "bury a card".` : `${N(r)} braucht „Karte vergraben“.`);
    });
    if (has('zombie') && (has('invincible') || has('medic'))) w.push(en ? 'Zombie does not work with Invincible or Medic.' : 'Zombie verträgt sich nicht mit Unverwundbar oder Sanitäter.');
    const b = deck.filter(k => parse(k).team === 'blue').length, r = deck.filter(k => parse(k).team === 'red').length;
    if (Math.abs(b - r) > 1) w.push(en ? `Uneven teams: ${b} Blue, ${r} Red.` : `Teams ungleich: ${b} Blau, ${r} Rot.`);
    return [...new Set(w)];
  }

  global.RB_ROLES = { R, CATS, byId, byCode, keyOf, parse, TEAM_NAME, TEAM_EMO, TEAM_GOAL, goalOf, nameOf, howOf, catName, presetText, shownColor, setLang, PRESETS, fill, rounds, check };
})(typeof globalThis !== 'undefined' ? globalThis : window);
