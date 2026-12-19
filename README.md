# SENJA RUNWAY — the evening mail run

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/RizqiAlm/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/RizqiAlm/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Entry for the make.fun bounty [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).

Golden hour over Kala Senja: you fly the evening post in a little red mail
plane — thread gold rings above terraced rice fields, drop parcels on village
greens, skim the volcano's ash shoulder and land on a palm-lined dirt strip
before the light and the fuel run out. Eight legs, a lit cockpit, a route
chart, procedural engine and wind sound, and a HUD with altitude, speed and
heading tapes.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network, no build step.

- Arrow keys / A, D — roll, climb and dive
- W / S — throttle
- SPACE — drop parcel (brake on final)
- C — cockpit view · M — route chart · P — pause · N — mute
- Mouse steers too

## Hand in

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory
and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/src/world.js` — the procedural island: terraces, river, volcano, sea
- `game/src/render.js` — perspective painter, plane, cockpit, HUD, chart
- `game/src/missions.js` — the eight mail legs and star rating
- `game/src/audio.js` — procedural WebAudio engine, wind and chimes
- `game/src/main.js` — flight physics, input and the game loop

MIT licensed; see `LICENSE`.
