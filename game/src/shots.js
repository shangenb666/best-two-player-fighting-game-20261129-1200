// Ember Clash — staged screenshots.
//
// The four screenshots are real renders of the game's own code: the URL
// query ?shot=<name>&seed=<n> puts the game into a fixed scene and draws
// exactly one deterministic frame. The scenes below stage a fight, step the
// engine a fixed number of ticks with a seeded RNG, and leave it frozen at
// the most readable instant — a punch landing, a special in flight, a KO.
//
// Shot list (also in shots.json):
//   select  — character select, all five fighters on cards
//   hit     — a heavy blow landing mid-fight, particles and hitstop visible
//   special — Sora's Feather Gale crossing the stage, combo counter up
//   ko      — the KO banner over a fallen fighter, round pips showing

import { ARENAS, FIGHTERS, makeRng } from './config.js';
import { Fight } from './engine.js';

function fighterById(id) {
  return FIGHTERS.find((f) => f.id === id);
}

// Step a fight forward `ticks` times at 1/60s, optionally running a script
// of fighter actions keyed by tick number.
function runTicks(fight, ticks, script) {
  for (let i = 0; i < ticks; i++) {
    if (script) script(fight, i);
    fight.step(1 / 60);
  }
}

// The hit shot: Kitsu closes in and lands a heavy blow on Raiko while the
// rooftop lantern swings. Frozen at the hitstop instant so the impact
// frame, the particles and the damage number are all on screen.
function stageHit(seed) {
  const rng = makeRng(seed);
  const fight = new Fight(fighterById('kitsu'), fighterById('raiko'), ARENAS[0], { rng });
  fight.phase = 'fight';
  fight.phaseT = 0;
  fight.p1.x = 520;
  fight.p2.x = 640;
  fight.p1.hp = 82;
  fight.p2.hp = 120;
  runTicks(fight, 30, (f, i) => {
    if (i === 2) f.p1.startAttack('heavy', f.time);
    // Raiko answers with a light that whiffs wide, so the heavy lands clean.
    if (i === 10) f.p2.startAttack('light', f.time);
  });
  // Rewind the hitstop so the frozen frame keeps the burst visible.
  fight.hitstop = 0.05;
  return { kind: 'fight', fight };
}

// The special shot: Sora fires Feather Gale across the bamboo grove while
// Momo dashes in; a 3-hit combo is already on the board.
function stageSpecial(seed) {
  const rng = makeRng(seed);
  const fight = new Fight(fighterById('sora'), fighterById('momo'), ARENAS[1], { rng });
  fight.phase = 'fight';
  fight.phaseT = 0;
  fight.p1.x = 380;
  fight.p2.x = 860;
  fight.p1.hp = 95;
  fight.p2.hp = 74;
  fight.combo = { who: fight.p2, count: 3, timer: 0.9, best: 3 };
  runTicks(fight, 40, (f, i) => {
    if (i === 2) f.p1.startAttack('special', f.time);
    if (i === 20) f.p2.startDash(-1);
  });
  return { kind: 'fight', fight };
}

// The KO shot: Boulder's Quake Slam has just floored Kitsu on the thunder
// shrine; the K.O. banner is up, the round pips show 1–0, lightning behind.
function stageKo(seed) {
  const rng = makeRng(seed);
  const fight = new Fight(fighterById('boulder'), fighterById('kitsu'), ARENAS[2], { rng });
  fight.phase = 'fight';
  fight.phaseT = 0;
  fight.p1.x = 560;
  fight.p2.x = 700;
  fight.p1.hp = 118;
  fight.p2.hp = 20; // low enough that one Quake Slam shockwave ends the round
  fight.p1.roundsWon = 0; // endRound adds the first pip
  runTicks(fight, 46, (f, i) => {
    if (i === 2) f.p1.startAttack('special', f.time);
    if (i === 30) f.p2.startAttack('light', f.time);
  });
  // Force the end state the script builds toward: Kitsu is down, the round
  // is over, the banner is up. (The scripted hits land it there; this only
  // guarantees the frozen frame if a tick boundary slipped.)
  if (!fight.p2.ko) {
    fight.p2.hp = 0;
    fight.p2.ko = true;
    fight.p2.state = 'ko';
    fight.endRound(fight.p1);
  }
  fight.slowmo = 1;
  return { kind: 'fight', fight };
}

// Stage one named scene. Returns { kind, ... } for main.js to draw.
export function stageScene(name, seed) {
  if (name === 'hit') return stageHit(seed);
  if (name === 'special') return stageSpecial(seed);
  if (name === 'ko') return stageKo(seed);
  return { kind: 'select' };
}
