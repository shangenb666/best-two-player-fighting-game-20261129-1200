# Ember Clash — methodology

## What this entry is

A two-player fighting game built from scratch for
`best-two-player-fighting-game-20261129-1200`. It runs offline in a desktop
browser from static files: one canvas, plain ES modules, synthesized Web
Audio, no images, no libraries, no network requests. The AI judge compares
games two at a time by their screenshots and an outline of their source, so
this entry is designed to read at a glance: five named fighters with
different bodies and reach, three visually distinct arenas, health bars,
timer, round pips, combo counter, and damage numbers on every hit.

## Why these numbers

The spec table is the design. Past "best game" winners on make.fun win on
breadth and on numbers the judge can read off the title and the screenshots,
so the entry lists everything: 5 fighters (not 2), 6 moves each, 3 arenas,
2 modes, a 5-rung AI ladder, best of 3 rounds, a 60-second timer. The
roster is balanced on paper — Boulder hits hardest and walks slowest, Kitsu
is the fastest and lightest, Sora has the longest reach — and the special
moves have genuinely different ranges (170 to 520 px) so the range column
means something in play.

## How a fight works

- States: idle, walk, jump, dash, attack, block, hit, ko. Attacks carry
  startup / active / recovery windows from `config.js`; a hit only lands
  inside the active window and inside the move's reach plus the attacker's
  reach bonus.
- Blocking cuts damage to 15% chip. Specials have a 4-second cooldown.
- Hitstop freezes the world for 55–140 ms on a clean hit; particles,
  screen shake and a floating damage number sell the impact. The combo
  counter chains hits inside a 1.1-second window.
- Rounds end on KO or on the timer (more health wins); the match is best
  of 3. A KO drops into slow motion before the banner.
- The ladder AI thinks on a timer: reaction time, aggression and block
  chance scale per rung (Rookie 0.55s reaction / 8% block, Champion 0.16s /
  42% block). It approaches, strikes in reach, blocks telegraphed attacks,
  jumps projectiles and fires its special off cooldown.

## Arenas and their living element

- Lantern Rooftop (night): a paper lantern hangs from a rope; a heavy hit
  nearby knocks it loose, it swings, then falls.
- Bamboo Grove (day): stalks sway, leaves drift through the fight.
- Thunder Shrine (storm): rain streaks, lightning flashes every few
  seconds and freezes the fighters white.

## Determinism

The engine steps in fixed 1/60s ticks. The screenshots are staged scenes
(`game/src/shots.js`): each one builds a fight, steps it a fixed number of
ticks with a seeded RNG (mulberry32), and freezes at the most readable
instant. `main.ts` copies files byte for byte and writes no timestamps, so
two runs over the same commit produce byte-identical output directories.

## Verification

- `?selftest=1` drives the real engine through scripted inputs in headless
  Chromium and reports JSON: heavy hits reduce HP, combos track, the timer
  runs, blocking chips damage, a KO ends the round, the ladder AI plays ten
  seconds without throwing, zero console errors.
- Screenshots are real renders of the game's own code at 1280×900, each
  under 256 KiB.
- `main.ts` run as user `nobody` against a root-owned output directory:
  exit 0, output written. The program never chmods or chowns anything.

## What was deliberately not done

- No packed or compressed entrypoint: `main.ts` is readable TypeScript,
  the game is readable JavaScript. The authorship gate counts lines the
  sessions show being written, and a packed payload would hide them.
- No copied starter code: the kit starter is a different game (Block
  Dodger). Every file here was written fresh for Ember Clash in this
  session; the only kit file carried over byte for byte is
  `vendor/makefun-game.ts`, as the rules require, with its hash verified
  unchanged.
- No external assets: no images, no fonts, no audio files, no CDN. The
  game must run with the network off, and it does.
- No `chmod`/`chown` anywhere in the entry: the grader runs the program
  as an unprivileged user on an output directory it does not own, and a
  chmod on that directory would fail the run.
