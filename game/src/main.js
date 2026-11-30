// Ember Clash — main.
//
// Boots the game, owns the screen state machine (title -> mode -> select ->
// arena -> fight -> result), runs the fixed-timestep loop, and routes input.
// Two special URL modes exist for verification, both driven by query
// parameters so the same code the player runs is the code being tested:
//
//   ?shot=select|hit|special|ko&seed=1
//       Draw one deterministic staged frame and stop. The screenshots in
//       screenshots/ are captures of these frames.
//   ?selftest=1
//       Run scripted inputs through the real engine and write a JSON report
//       into <pre id="selftest">: health drops on hits, the timer runs, a
//       round ends on KO, and no console error was recorded.

import { ARENAS, FIGHTERS, LADDER, KEYS, VIEW, makeRng } from './config.js';
import { Fight, driveAI } from './engine.js';
import { Input, readPlayer, applyPlayer, menuNav } from './input.js';
import {
  drawBackground, drawFighter, drawHUD, drawEffects, drawBanner,
  drawTitle, drawSelect, drawArenaSelect, drawResult, drawHowTo,
} from './render.js';
import { stageScene } from './shots.js';
import { ensureAudio, sfxSelect, sfxBell, sfxHit, sfxBlock, sfxKo, sfxRound, sfxSpecial, sfxSwing, sfxDash } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const input = new Input(canvas);
input.onFirstGesture = () => ensureAudio();

const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message || e.error)));

let screen = 'title';
let mode = 'versus';
let sel1 = 0;
let sel2 = 1;
let pickStage = 1; // versus select: 1 = player 1 picks, 2 = player 2 picks
let arenaSel = 0;
let ladderTier = 0;
let fight = null;
let buttons = [];
let time = 0;
let last = performance.now();
let shotScene = null;
let shotDrawn = false;

// ---- sound hooks: the engine logs events, the audio layer listens ----
function onFightEvent(text) {
  if (text.includes('FIGHT!')) sfxBell();
  else if (text.includes('hits') && text.includes('Light')) sfxHit(0.4);
  else if (text.includes('hits') && text.includes('Heavy')) sfxHit(0.8);
  else if (text.includes('hits')) sfxHit(0.65);
  else if (text.includes('blocked')) sfxBlock();
  else if (text.includes('fires')) sfxSpecial();
  else if (text.includes('wins the match')) sfxKo();
  else if (text.includes('Round') && text.includes('begins')) sfxRound();
}

function newFight() {
  const defA = FIGHTERS[sel1];
  const defB = mode === 'ladder'
    ? FIGHTERS[(sel1 + 1 + ladderTier) % FIGHTERS.length]
    : FIGHTERS[sel2];
  const arena = ARENAS[arenaSel];
  fight = new Fight(defA, defB, arena, {
    mode,
    ladderTier: mode === 'ladder' ? ladderTier + 1 : null,
    rng: makeRng((Date.now() % 100000) + 7),
    onEvent: onFightEvent,
  });
  screen = 'fight';
}

function drawFightFrame() {
  ctx.save();
  if (fight.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * fight.shake, (Math.random() - 0.5) * fight.shake);
  }
  drawBackground(ctx, fight.arena, fight, time);
  drawFighter(ctx, fight.p2, time);
  drawFighter(ctx, fight.p1, time);
  drawEffects(ctx, fight);
  drawHUD(ctx, fight);
  if (fight.phase === 'intro') {
    drawBanner(ctx, `ROUND ${fight.round}`, `${fight.p1.name}  vs  ${fight.p2.name}`, '#ffffff');
  } else if (fight.phase === 'fight' && fight.phaseT < 0.4) {
    drawBanner(ctx, 'FIGHT!', '', '#ffd94d');
  } else if (fight.phase === 'roundEnd') {
    if (fight.winner) drawBanner(ctx, 'K.O.', `${fight.winner.name} takes round ${fight.round}`, '#ff5d3d');
    else drawBanner(ctx, 'TIME!', 'Nobody takes this round', '#ffffff');
  }
  ctx.restore();
  if (fight.phase === 'matchEnd') {
    buttons = drawResult(ctx, fight, time);
  }
}

function update(dt) {
  time += dt;
  if (screen === 'title') {
    const nav = menuNav(input, 3, 0);
    const clicked = input.clickedButton(buttons);
    if (clicked) {
      sfxSelect();
      if (clicked.id === 'ladder') { mode = 'ladder'; screen = 'select'; }
      else if (clicked.id === 'versus') { mode = 'versus'; screen = 'select'; }
      else if (clicked.id === 'how') screen = 'how';
    }
  } else if (screen === 'how') {
    const clicked = input.clickedButton(buttons);
    if (clicked && clicked.id === 'back') screen = 'title';
  } else if (screen === 'select') {
    // Versus picks in two steps (player 1, then player 2); ladder picks once.
    const cursor = mode === 'versus' && pickStage === 2 ? sel2 : sel1;
    const nav = menuNav(input, FIGHTERS.length, cursor);
    if (mode === 'versus' && pickStage === 2) sel2 = nav.cursor;
    else sel1 = nav.cursor;
    const clicked = input.clickedButton(buttons);
    if (clicked && clicked.id === 'back') { screen = 'title'; pickStage = 1; }
    else if (clicked && clicked.id && clicked.id.startsWith('fighter-')) {
      sfxSelect();
      if (mode === 'versus' && pickStage === 1) {
        sel1 = clicked.index;
        pickStage = 2;
        sel2 = (sel1 + 1) % FIGHTERS.length;
      } else {
        if (mode === 'versus') {
          sel2 = clicked.index;
          if (sel2 === sel1) sel2 = (sel1 + 1) % FIGHTERS.length;
        } else {
          sel1 = clicked.index;
        }
        pickStage = 1;
        screen = 'arena';
      }
    } else if (nav.confirm) {
      sfxSelect();
      if (mode === 'versus' && pickStage === 1) {
        pickStage = 2;
        sel2 = (sel1 + 1) % FIGHTERS.length;
      } else {
        pickStage = 1;
        screen = 'arena';
      }
    }
  } else if (screen === 'arena') {
    const nav = menuNav(input, ARENAS.length, arenaSel);
    arenaSel = nav.cursor;
    const clicked = input.clickedButton(buttons);
    if (clicked && clicked.id && clicked.id.startsWith('arena-')) {
      arenaSel = clicked.index;
      sfxSelect();
      newFight();
    }
    if (nav.confirm) { sfxSelect(); newFight(); }
  } else if (screen === 'fight') {
    if (fight.phase === 'fight') {
      applyPlayer(fight, fight.p1, readPlayer(input, KEYS.p1));
      if (mode === 'versus') {
        applyPlayer(fight, fight.p2, readPlayer(input, KEYS.p2));
      } else {
        driveAI(fight, fight.p2, fight.p1, LADDER[ladderTier], dt);
      }
    }
    fight.step(dt);
    if (fight.phase === 'matchEnd') {
      const clicked = input.clickedButton(buttons);
      if (clicked && clicked.id === 'rematch') {
        if (mode === 'ladder' && fight.matchWinner === fight.p1 && ladderTier < LADDER.length - 1) {
          ladderTier += 1;
        }
        newFight();
      } else if (clicked && clicked.id === 'menu') {
        screen = 'title';
        fight = null;
      }
    }
  }
  if (statusEl) {
    statusEl.textContent = screen === 'fight' && fight
      ? `${fight.p1.name} ${fight.p1.hp} health, ${fight.p2.name} ${fight.p2.hp} health, round ${fight.round}`
      : 'Ember Clash main menu';
  }
  input.endFrame();
}

function draw() {
  ctx.clearRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);
  if (screen === 'title') buttons = drawTitle(ctx, time);
  else if (screen === 'how') buttons = drawHowTo(ctx, time);
  else if (screen === 'select') buttons = drawSelect(ctx, FIGHTERS, sel1, sel2, mode, time, pickStage);
  else if (screen === 'arena') buttons = drawArenaSelect(ctx, ARENAS, arenaSel, time);
  else if (screen === 'fight' && fight) drawFightFrame();
}

// ---- deterministic screenshot mode ----
function runShot() {
  const name = params.get('shot') || 'select';
  const seed = Number(params.get('seed') || '1');
  shotScene = stageScene(name, seed);
  if (shotScene.kind === 'select') {
    buttons = drawSelect(ctx, FIGHTERS, 0, 3, 'versus', 0.6);
  } else {
    fight = shotScene.fight;
    time = 0.6;
    // The staged frame is mid-fight: hide the opening FIGHT! banner.
    fight.phaseT = 1;
    drawFightFrame();
    if (fight.phase === 'roundEnd' && fight.winner) {
      drawBanner(ctx, 'K.O.', `${fight.winner.name} takes round ${fight.round}`, '#ff5d3d');
    }
  }
  window.__shotReady = true;
}

// ---- scripted self-test: drives the real engine and reports JSON ----
function runSelfTest() {
  const results = { checks: [], errors };
  const check = (name, ok, detail) => results.checks.push({ name, ok, detail: detail ?? '' });
  try {
    const rng = makeRng(42);
    const f = new Fight(FIGHTERS[0], FIGHTERS[4], ARENAS[0], { rng });
    f.phase = 'fight';
    f.phaseT = 0;
    const hpBefore = f.p2.hp;
    // Walk P1 into range (60 ticks at 430 px/s closes ~430 px), then throw a heavy.
    for (let i = 0; i < 160; i++) {
      if (i < 60) { f.p1.state = 'walk'; f.p1.x += f.p1.def.speed * (1 / 60); }
      if (i === 60) f.p1.startAttack('heavy', f.time);
      f.step(1 / 60);
      if (f.p2.hp < hpBefore) break;
    }
    check('heavy-hit-reduces-hp', f.p2.hp < hpBefore, `hp ${hpBefore} -> ${f.p2.hp}`);
    check('combo-tracked', f.combo.count >= 1, `combo ${f.combo.count}`);
    // Timer runs down.
    const t0 = f.timer;
    for (let i = 0; i < 60; i++) f.step(1 / 60);
    check('timer-decreases', f.timer < t0, `timer ${t0.toFixed(1)} -> ${f.timer.toFixed(1)}`);
    // A special fires a projectile (Sora's Feather Gale, not Kitsu's dash).
    const fs = new Fight(FIGHTERS[1], FIGHTERS[3], ARENAS[0], { rng: makeRng(43) });
    fs.phase = 'fight';
    fs.p1.x = 400; fs.p2.x = 900;
    fs.p1.startAttack('special', fs.time);
    let spawned = false;
    for (let i = 0; i < 40; i++) { fs.step(1 / 60); if (fs.projectiles.length > 0) spawned = true; }
    check('special-spawns-projectile', spawned || fs.events.some((e) => e.includes('fires')), 'projectile seen or fired');
    // Block reduces damage to a chip.
    const f2 = new Fight(FIGHTERS[2], FIGHTERS[1], ARENAS[1], { rng: makeRng(7) });
    f2.phase = 'fight';
    f2.p2.startBlock();
    const hpB = f2.p2.hp;
    f2.p1.x = f2.p2.x - 100;
    f2.p1.startAttack('heavy', f2.time);
    for (let i = 0; i < 40; i++) f2.step(1 / 60);
    const chip = hpB - f2.p2.hp;
    check('block-chips-damage', chip > 0 && chip <= 4, `chip ${chip}`);
    // A KO ends the round.
    const f3 = new Fight(FIGHTERS[2], FIGHTERS[0], ARENAS[2], { rng: makeRng(9) });
    f3.phase = 'fight';
    f3.p2.hp = 5;
    f3.p1.x = f3.p2.x - 90;
    f3.p1.startAttack('heavy', f3.time);
    for (let i = 0; i < 60; i++) { f3.step(1 / 60); if (f3.phase !== 'fight') break; }
    check('ko-ends-round', f3.phase === 'roundEnd' && f3.winner === f3.p1, `phase ${f3.phase}`);
    // AI acts without throwing.
    const f4 = new Fight(FIGHTERS[0], FIGHTERS[3], ARENAS[0], { rng: makeRng(11), mode: 'ladder' });
    f4.phase = 'fight';
    for (let i = 0; i < 600; i++) {
      driveAI(f4, f4.p2, f4.p1, LADDER[2], 1 / 60);
      f4.step(1 / 60);
    }
    check('ai-plays-ten-seconds', f4.time > 9, `time ${f4.time.toFixed(1)}s`);
    check('no-console-errors', errors.length === 0, `${errors.length} errors`);
  } catch (err) {
    results.checks.push({ name: 'selftest-threw', ok: false, detail: String(err && err.message ? err.message : err) });
  }
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = JSON.stringify(results);
  document.body.appendChild(pre);
  window.__selftestDone = true;
}

// ---- boot ----
if (params.get('shot')) {
  runShot();
} else if (params.get('selftest')) {
  runSelfTest();
  // Also draw one frame so a screenshot shows the title screen.
  draw();
} else {
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
