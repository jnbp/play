/* Room Bomb 1.2 – house rule: the Gambler picks a favourite team at the start (on their phone) and reveals it at the end. */
(function (global) {
  'use strict';
  const R = global.RB_ROLES, EN = global.RB_ROLES_EN;
  const g = R.byId.gambler;
  g.goal = 'Du gewinnst, wenn dein Tipp stimmt: Blau, Rot oder keiner.';
  g.how = 'Wähle gleich zu Beginn auf deinem Handy dein Team (Blau, Rot oder keiner) – danach ist der Tipp gesperrt. Nach der letzten Runde, bevor alle aufdecken, zeigst du ihn allen. Du gehörst zu keinem Team.';
  if (EN) EN.gambler = ['Gambler', 'You win if your pick is right: Blue, Red or nobody.',
    'Pick your team on your phone right at the start (Blue, Red or nobody) – then it is locked. After the last round, before anyone reveals, show it to everyone. You are on no team.'];
})(typeof globalThis !== 'undefined' ? globalThis : window);
