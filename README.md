# Tideglass Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/shiqixjiang/tideglass-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/shiqixjiang/tideglass-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Chart the drowned maze, steal its brass keys, and reach the EXIT gate before
the tide returns. A complete browser maze game in plain static files: no
build step, no libraries, no network requests — every wall, crab and chime is
drawn and synthesised in code.

## Play

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server pointed at `game/` works too.

- **Move** — arrow keys / WASD, click a corridor to walk the shortest route
  there, swipe, or use the on-screen pad on touch screens.
- **Echo pulse** — `Space` / `E`: a sonar trail lights the way to the nearest
  brass key (or the gate, once you hold them all). Charges are limited.
- **Restart** `R` · **Pause** `P` · **Sound** `M`.

## The run

Eight charts, each bigger and loopier than the last. Every corridor you walk
fills in the chart at the side of the screen; dead ends get a chalk cross so
you never pay for the same wrong turn twice. Brass keys hide in distant dead
ends and the EXIT gate stays barred until you hold them all. Tide pearls buy
back two seconds each. Patrol crabs chase you down straight corridors and a
pinch hands the tide five seconds. Paired whirlpools fold the chart in half.
Finish fast, with pearls in hand, for three stars — best times and unlocked
charts are kept between visits.

Your time, your step count, the returning tide, keys, pearls, echo charges
and the filling chart are on screen for the whole run.

## Layout

- `game/index.html` — the page; `game/style.css` — the shell around the canvas.
- `game/src/maze.js` — seeded maze growing (carve, braid, place keys/pearls/
  whirlpools/crabs) and breadth-first route-finding.
- `game/src/levels.js` — the eight charts and their palettes.
- `game/src/main.js` — game state and rules: movement, crabs, pickups, win/lose.
- `game/src/render.js` — all drawing: sea-glass walls, the cartographer, HUD,
  the filling chart, title and results screens.
- `game/src/input.js` — keyboard, mouse and touch as game intents.
- `game/src/audio.js` — WebAudio-synthesised sound, no audio files.
- `game/src/rng.js` — deterministic seeded randomness.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game (`?shot=play|title|deep|win`
  stages each scene deterministically; see `shots.json`).

## Run the entrypoint

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node.js 22.18 or later. MIT licensed — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
