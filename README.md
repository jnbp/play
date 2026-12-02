# play.bapo.me

Party games for the browser, all in one place. Pick how many of you there are, and the lobby shows which games fit and starts them with the player count already set.

**Play:** [play.bapo.me](https://play.bapo.me)

| Game | Players | Path |
|---|---|---|
| Werewolf (game-master app) | 4–30 | [/werwolf](https://play.bapo.me/werwolf/) |
| Who is the spy? | 3–20 | [/spy](https://play.bapo.me/spy/) |
| Peng (ticking-bomb word game) | 2–20 | [/peng](https://play.bapo.me/peng/) |
| Room Bomb (two-room social deduction) | 6–30 | [/roombomb](https://play.bapo.me/roombomb/) |
| Spin (lucky wheel, "who starts?") | any | [/spin](https://play.bapo.me/spin/) |

Each game has its own README in its folder.

## Player count from the lobby

Werewolf, Who is the spy?, Peng and Room Bomb accept `?players=N`. The value is clamped to the game's range, applied once, saved like a normal setting and then removed from the address. Werewolf needs names, so there it suggests balanced roles for `N` players. Spin gets a wheel with one field per seat through its share link (`#w=…`).

## Structure

Plain HTML, CSS and JavaScript with no build step. GitHub Pages serves the repository as is; `CNAME` points the site to `play.bapo.me`.

All games share one address, so each one keeps its browser storage under its own prefix (`ww2.`, `spy.v2.`, `peng.`, `rb.`, `spin:`, `play.`) and only ever removes its own keys.

Locally, any static server works, e.g. `python3 -m http.server`, then open `http://localhost:8000`.
