# Wer ist der Spion? (Who is the spy?)

A party game for 3 to 20 people sharing one phone. Everyone knows the secret except the spy. Ask each other clever questions to unmask the spy, while the spy tries to guess the secret without blowing their cover.

Two modes:

- **Orte (locations):** everyone knows the location and gets a role there, like the classic Spyfall.
- **Begriffe (words):** everyone knows a word, like the Imposter game. Players take turns saying one related word or asking a question without giving it away.

The game itself is in German.

**Play:** [play.bapo.me/spy](https://play.bapo.me/spy/)

## How a round works

1. Pick a mode, set the number of players, spies and the round time, then pick packs. Optionally the spy gets a hint.
2. The phone goes around. Before each player, a big "Spieler 4 – bereit?" (player 4 – ready?) screen appears, and the role only shows up after that player confirms. Press and hold the fingerprint: while you hold it, your secret file opens and shows the location and your role, or the "Spion" stamp.
3. The timer starts and the game picks who asks the first question. Tap "Auflösen" (reveal) at the end and confirm to show the location and the spies.

## What's new in version 2

- 2,500 locations in 25 packs (100 each), no duplicates
- Word mode with 2,500 words in 25 packs, each word with 4 hints
- Optional hint for the spy: a word hint in word mode, the location's category in location mode
- No location repeats until every selected location has been played
- A role for every player at the location, can be turned off
- A "ready?" gate before each player so nobody taps through by accident
- Press and hold to reveal your role
- Round timer with sound and vibration, random starting player, optional player names
- Revealing the solution needs a confirmation
- "Lokale Daten zurücksetzen" (reset local data) at the bottom of the setup screen clears played locations, settings and names on this device
- New design with animations; settings are saved in the browser

## Adding locations

All packs live in `packs/`, one file per pack, one entry per line. A location pack:

```
🛒 Supermarkt: Kassiererin, Kunde, Filialleiter, Regalauffüller, Ladendetektiv, Kind an der Quengelkasse
```

A word pack sets `kind: 'words'` and uses `words:` instead of `places:`; after the colon come hints for the spy instead of roles:

```
🐘 Elefant: Rüssel, Afrika, groß, grau
```

Each line starts with one emoji, then the name. After the colon come the roles or hints, separated by commas. Location names must not contain a colon or a comma. Lines starting with `#` are comments.

- **Add a location:** add one line to the matching pack file. That's it.
- **Add a pack:** create `packs/mypack.js` following an existing file and add the id `'mypack'` to `packs/_list.js`. Word pack ids start with `w-` by convention.
- **Check:** `node scripts/check-packs.mjs` reports format errors, duplicates and hints that give the word away.

The game is plain HTML, CSS and JavaScript with no build step. Locally, any static server works, e.g. `python3 -m http.server`. It is hosted on GitHub Pages (`.nojekyll` keeps files starting with an underscore, such as `packs/_list.js`).

## Structure

| File | Contents |
|---|---|
| `index.html` | Screens: setup, ready gate, role reveal, round, "what's new" dialog, reveal confirmation |
| `css/style.css` | Design and animations |
| `js/app.js` | Game logic |
| `js/parse.js` | Parses the pack line format |
| `packs/_list.js` | Which packs are loaded, in which order |
| `packs/*.js` | The location packs and word packs (`w-*.js`) |
| `scripts/check-packs.mjs` | Pack validation script |
