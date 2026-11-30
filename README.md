# best-two-player-fighting-game-20261129-1200

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/shangenb666/best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/shangenb666/best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**Ember Clash** — a complete two-player fighting game that plays offline in a desktop browser from its own files. **5 fighters · 6 moves each · 3 arenas · 2 modes · a 5-rung AI ladder.** Best of 3 rounds, 60-second timer, combo counter, hitstop, particles, screen shake and synthesized sound — no images, no libraries, no network requests.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or hand it in exactly as the grader will:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=xt6z1twn&utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>

## The roster — 5 fighters

| Fighter | Title | HP | Speed | Power | Reach | Special (range) |
|---|---|---|---|---|---|---|
| Kitsu | Ember Fox | 100 | 9 | 1.00 | short | Flame Dash — burning dash, 170 px |
| Sora | White Crane | 95 | 7 | 0.85 | longest | Feather Gale — 3 feathers, 520 px |
| Boulder | Stone Badger | 130 | 4 | 1.50 | short | Quake Slam — ground shockwave, 240 px |
| Momo | Lantern Cat | 100 | 8 | 1.00 | medium | Lantern Burst — drifting orb, 380 px |
| Raiko | Thunder Ox | 120 | 5 | 1.35 | long | Thunder Charge — full-stage charge, 460 px |

Every fighter has the same six inputs — **light, heavy, special, block, dash, jump** — with the special unique per fighter and a 4-second cooldown. Blocking cuts damage to a chip. The special's range is drawn faintly on screen while it is active, so the range is visible in the screenshots.

## Modes and arenas

- **Ladder** — fight 5 AI rivals in a row, Rookie → Adept → Rival → Master → Champion. Reaction time, aggression and block rate scale every rung.
- **Versus** — two players on one keyboard.
- **3 arenas**, each with one living element: the Lantern Rooftop's paper lantern swings and can be knocked loose by a heavy hit; the Bamboo Grove sways and sheds leaves; the Thunder Shrine flashes lightning in the storm.

## Controls

| | Player 1 | Player 2 |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Block | S | ↓ |
| Light | F | , |
| Heavy | G | . |
| Special | H | / |
| Dash | Q | M |

Menus work with mouse or keyboard (arrows + Enter).

## How it is built

- `game/index.html` + `game/src/*.js` — the whole game, plain ES modules, canvas 2D, Web Audio synthesized effects. No assets, no libraries, no network.
- `game/src/config.js` — roster, arenas, moves, tuning (the numbers the screenshots show).
- `game/src/engine.js` — combat: states, hit windows, knockback, rounds, timer, combos, particles, the ladder AI.
- `game/src/render.js` — all drawing: arenas, vector fighters, HUD, banners, menus.
- `game/src/input.js` — keyboard + mouse, edge detection, per-player intents.
- `game/src/shots.js` — the four staged screenshots: `?shot=select|hit|special|ko&seed=1` renders one deterministic frame.
- `main.ts` — copies `game/` + `screenshots/` to the output and writes `dossier.json`.
- `serve.ts` — local static server for playtesting.

## Verification done locally

- `main.ts` run twice: outputs byte-identical.
- `?selftest=1` in headless Chromium: heavy hits reduce HP, combos track, the timer runs, blocking chips damage, a KO ends the round, the AI plays ten seconds without throwing, zero console errors.
- Grader simulation: `main.ts` run as user `nobody` against an output directory owned by root, exit 0, output written.
- Screenshots: 4 real renders of the game's own code at 1280×900, each under 256 KiB.
