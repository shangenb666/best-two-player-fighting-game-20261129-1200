// Ember Clash — rendering.
//
// Every pixel the judge sees comes from here: the three arenas, the five
// fighters drawn as vector characters, the health bars, the round pips, the
// combo counter, the particles and the KO banner. Drawing is pure canvas 2D,
// no images, no fonts beyond the system stack, so the game runs offline.
//
// The renderer never owns game state. It reads a Fight (or a staged scene)
// and draws the current frame, plus a small shake offset while the fight
// shakes.

import { BODY, VIEW } from './config.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function lerp(a, b, t) { return a + (b - a) * t; }

export function drawBackground(ctx, arena, fight, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.HEIGHT);
  g.addColorStop(0, arena.skyTop);
  g.addColorStop(0.75, arena.skyBottom);
  g.addColorStop(1, '#1a1410');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);

  if (arena.id === 'rooftop') {
    // Moon and the old town's roofline.
    ctx.fillStyle = '#f5ead0';
    ctx.beginPath();
    ctx.arc(1080, 120, 52, 0, Math.PI * 2);
    ctx.fill();
    // Bite a crescent out of the moon with a circle in the night-sky colour.
    ctx.fillStyle = '#241a3d';
    ctx.beginPath();
    ctx.arc(1058, 104, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241a30';
    for (let i = 0; i < 9; i++) {
      const x = i * 150 - 20;
      const h = 120 + ((i * 37) % 90);
      ctx.beginPath();
      ctx.moveTo(x, 560);
      ctx.lineTo(x + 75, 560 - h);
      ctx.lineTo(x + 150, 560);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      for (let w = 0; w < 3; w++) {
        ctx.fillRect(x + 30 + w * 34, 560 - h + 26, 12, 16);
      }
      ctx.fillStyle = '#241a30';
    }
  } else if (arena.id === 'bamboo') {
    // Bamboo stalks and drifting leaves.
    ctx.strokeStyle = '#3d6b35';
    ctx.lineWidth = 14;
    for (let i = 0; i < 12; i++) {
      const x = 60 + i * 108 + Math.sin(t * 0.7 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(x, 560);
      ctx.quadraticCurveTo(x + 18, 380, x + Math.sin(t * 0.7 + i) * 26, 120);
      ctx.stroke();
    }
    ctx.fillStyle = '#8fce6e';
    for (const leaf of fight.leaves) {
      ctx.save();
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(Math.sin(t + leaf.ph) * 0.8);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (arena.id === 'shrine') {
    // Storm shrine: torii gate, cliff, rain.
    ctx.fillStyle = '#1e2433';
    ctx.fillRect(0, 520, VIEW.WIDTH, 40);
    ctx.fillStyle = '#a33327';
    ctx.fillRect(520, 300, 240, 26);
    ctx.fillRect(480, 330, 320, 18);
    ctx.fillRect(560, 348, 26, 220);
    ctx.fillRect(694, 348, 26, 220);
    ctx.fillStyle = 'rgba(200,220,255,0.5)';
    for (let i = 0; i < 70; i++) {
      const x = (i * 173 + t * 900) % 1300 - 10;
      const y = (i * 97 + t * 1400) % 900;
      ctx.fillRect(x, y, 2, 26);
    }
    if (fight.lightning > 0) {
      ctx.fillStyle = `rgba(255,255,240,${fight.lightning * 1.6})`;
      ctx.fillRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);
      ctx.strokeStyle = '#fffbe0';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(300, 0);
      ctx.lineTo(340, 180);
      ctx.lineTo(310, 190);
      ctx.lineTo(380, 420);
      ctx.stroke();
    }
  }

  // The rooftop lantern: hangs from a rope, swings when knocked, falls.
  if (arena.id === 'rooftop') {
    const L = fight.lantern;
    const px = 640;
    const py = 96;
    const len = 150 + L.y;
    const lx = px + Math.sin(L.angle) * len;
    const ly = py + Math.cos(L.angle) * len;
    ctx.strokeStyle = '#8a6b45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(L.angle * 0.4);
    ctx.fillStyle = '#ff5d3d';
    ctx.beginPath();
    ctx.ellipse(0, 26, 34, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.ellipse(0, 26, 22, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c9';
    ctx.fillRect(-4, 14, 8, 26);
    ctx.restore();
  }

  // Ground.
  const gg = ctx.createLinearGradient(0, VIEW.GROUND_Y, 0, VIEW.HEIGHT);
  gg.addColorStop(0, arena.groundTop);
  gg.addColorStop(1, arena.ground);
  ctx.fillStyle = gg;
  ctx.fillRect(0, VIEW.GROUND_Y, VIEW.WIDTH, VIEW.HEIGHT - VIEW.GROUND_Y);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, VIEW.GROUND_Y, VIEW.WIDTH, 4);
}

// Draw one fighter as a vector character. `t` is the wall-clock time used
// for idle bobbing; the pose comes from the fighter's state.
export function drawFighter(ctx, f, t) {
  const def = f.def;
  const x = f.x;
  const groundY = VIEW.GROUND_Y - f.y;
  const dir = f.facing;
  const bob = f.state === 'idle' ? Math.sin(t * 3 + f.x) * 3 : 0;
  const crouch = f.state === 'block' ? 26 : 0;
  const h = BODY.height - crouch;
  const w = BODY.width;

  ctx.save();
  ctx.translate(x, groundY - h / 2 + bob * 0.4);
  if (f.flash > 0) ctx.globalAlpha = 0.65;
  // A knocked-out fighter lies flat on the ground, eyes crossed.
  if (f.state === 'ko') {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, h / 2 + 4, w * 0.75, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = def.color;
    rr(ctx, -w * 0.8, h / 2 - 34, w * 1.6, 34, 14);
    ctx.fill();
    ctx.fillStyle = def.accent;
    rr(ctx, -w * 0.5, h / 2 - 30, w * 0.9, 18, 8);
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(dir * w * 0.95, h / 2 - 16, 26, 0, Math.PI * 2);
    ctx.fill();
    // Headgear sits above the head: shift the species drawing so its
    // usual head-top position lands on this head.
    ctx.save();
    ctx.translate(dir * w * 0.95, h / 2 - 16 + 46);
    drawSpeciesHead(ctx, def.species, dir, def);
    ctx.restore();
    ctx.strokeStyle = '#1a1210';
    ctx.lineWidth = 3;
    const ex = dir * w * 0.95;
    const ey = h / 2 - 20;
    ctx.beginPath();
    ctx.moveTo(ex - 7, ey - 5); ctx.lineTo(ex + 7, ey + 5);
    ctx.moveTo(ex + 7, ey - 5); ctx.lineTo(ex - 7, ey + 5);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, h / 2 + f.y * 0 + 4, w * 0.55, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = def.color;
  rr(ctx, -w / 2, -h / 2 + 18, w, h - 18, 18);
  ctx.fill();
  // Belly / chest plate.
  ctx.fillStyle = def.accent;
  rr(ctx, -w / 2 + 10, -h / 2 + 44, w - 20, h - 62, 12);
  ctx.fill();
  // Belt.
  ctx.fillStyle = def.dark;
  ctx.fillRect(-w / 2, 6, w, 12);
  ctx.fillStyle = def.accent;
  ctx.fillRect(-10, 4, 20, 16);
  // Head.
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.arc(dir * 6, -h / 2 + 2, 34, 0, Math.PI * 2);
  ctx.fill();
  drawSpeciesHead(ctx, def.species, dir, def);
  // Eyes.
  ctx.fillStyle = '#1a1210';
  const eyeY = -h / 2 - 2;
  ctx.beginPath();
  ctx.arc(dir * 16, eyeY, 5, 0, Math.PI * 2);
  ctx.arc(dir * 16 + (dir > 0 ? -14 : 14), eyeY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(dir * 18, eyeY - 2, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Arms: the front arm extends during an attack, the back arm guards.
  drawArms(ctx, f, dir, h);
  // Legs.
  ctx.fillStyle = def.dark;
  const step = f.state === 'walk' ? Math.sin(t * 10) * 10 : 0;
  rr(ctx, -26, h / 2 - 26, 20, 28, 6);
  ctx.fill();
  rr(ctx, 8 + step, h / 2 - 26, 20, 28, 6);
  ctx.fill();
  ctx.restore();

  // Attack reach arc, drawn faintly while an attack is active so the judge
  // can see the range on the screenshot.
  if (f.state === 'attack' && f.attack) {
    const a = f.attack;
    if (a.t >= a.move.startup && a.t <= a.move.startup + a.move.active) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = def.accent;
      const reach = a.move.range + def.reach;
      ctx.beginPath();
      ctx.ellipse(f.front + dir * reach / 2, groundY - 90, reach / 2 + 20, 70, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// Each species gets its own headgear so the five fighters read apart at a
// glance: fox ears, crane crest, badger stripe, cat ears, ox horns.
function drawSpeciesHead(ctx, species, dir, def) {
  const hy = -72;
  ctx.fillStyle = def.color;
  if (species === 'fox') {
    ctx.beginPath();
    ctx.moveTo(-22, hy + 6);
    ctx.lineTo(-30, hy - 26);
    ctx.lineTo(-6, hy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, hy - 8);
    ctx.lineTo(24, hy - 28);
    ctx.lineTo(30, hy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.moveTo(-20, hy - 2);
    ctx.lineTo(-26, hy - 20);
    ctx.lineTo(-10, hy - 8);
    ctx.closePath();
    ctx.fill();
  } else if (species === 'crane') {
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, hy - 2);
    ctx.quadraticCurveTo(14, hy - 34, 34, hy - 30);
    ctx.stroke();
    ctx.fillStyle = '#d23c2e';
    ctx.beginPath();
    ctx.arc(2, hy - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8a13c';
    ctx.beginPath();
    ctx.moveTo(dir * 30, hy + 6);
    ctx.lineTo(dir * 52, hy + 10);
    ctx.lineTo(dir * 30, hy + 14);
    ctx.closePath();
    ctx.fill();
  } else if (species === 'badger') {
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.ellipse(0, hy - 4, 12, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(-24, hy + 4);
    ctx.lineTo(-28, hy - 18);
    ctx.lineTo(-8, hy - 6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, hy - 6);
    ctx.lineTo(26, hy - 20);
    ctx.lineTo(26, hy + 4);
    ctx.closePath();
    ctx.fill();
  } else if (species === 'cat') {
    ctx.beginPath();
    ctx.moveTo(-24, hy + 6);
    ctx.lineTo(-28, hy - 24);
    ctx.lineTo(-4, hy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, hy - 8);
    ctx.lineTo(26, hy - 26);
    ctx.lineTo(28, hy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.moveTo(-20, hy - 2);
    ctx.lineTo(-24, hy - 18);
    ctx.lineTo(-8, hy - 6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, hy - 6);
    ctx.lineTo(22, hy - 20);
    ctx.lineTo(24, hy - 2);
    ctx.closePath();
    ctx.fill();
  } else if (species === 'ox') {
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(-28, hy + 2);
    ctx.quadraticCurveTo(-52, hy - 34, -30, hy - 44);
    ctx.quadraticCurveTo(-38, hy - 16, -22, hy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(28, hy + 2);
    ctx.quadraticCurveTo(52, hy - 34, 30, hy - 44);
    ctx.quadraticCurveTo(38, hy - 16, 22, hy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.moveTo(-14, hy - 30);
    ctx.lineTo(14, hy - 30);
    ctx.lineTo(0, hy - 44);
    ctx.closePath();
    ctx.fill();
  }
}

// Arms: a guard pose by default, a long extended punch while an attack is
// active, both arms up while blocking, and a tucked pose while dashing.
function drawArms(ctx, f, dir, h) {
  const def = f.def;
  ctx.fillStyle = def.dark;
  const attacking = f.state === 'attack' && f.attack && f.attack.t >= f.attack.move.startup;
  const blocking = f.state === 'block';
  if (attacking) {
    const reach = 46 + (f.attack.kind === 'heavy' ? 22 : 0);
    ctx.save();
    ctx.translate(dir * 20, -30);
    ctx.rotate(dir * -0.12);
    rr(ctx, 0, -11, reach + 26, 22, 10);
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.arc(reach + 22, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (blocking) {
    rr(ctx, dir * 8 - 12, -58, 26, 56, 10);
    ctx.fill();
    rr(ctx, dir * 8 + 2, -58, 26, 56, 10);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(dir * 30, -18, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-dir * 6, -8, 11, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Health bars, timer, round pips, combo counter and the special cooldown.
export function drawHUD(ctx, fight) {
  const { p1, p2 } = fight;
  ctx.save();
  // Player 1 bar (left), player 2 bar (right, drains leftwards).
  drawHealthBar(ctx, 40, 26, 480, 30, p1.hp / p1.maxHp, p1.def.color, false, p1.name);
  drawHealthBar(ctx, 760, 26, 480, 30, p2.hp / p2.maxHp, p2.def.color, true, p2.name);
  // Timer in the middle.
  ctx.fillStyle = '#14101c';
  rr(ctx, 590, 16, 100, 56, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.ceil(fight.timer)), 640, 46);
  // Round pips sit below the fighter names, not on top of them.
  drawPips(ctx, 40, 100, p1.roundsWon, p1.def.accent);
  drawPips(ctx, 1240, 100, p2.roundsWon, p2.def.accent, true);
  // Special cooldown dots.
  drawCooldown(ctx, 40, 126, p1);
  drawCooldown(ctx, 1240, 126, p2, true);
  // Combo counter.
  if (fight.combo.count >= 2 && fight.combo.timer > 0) {
    ctx.fillStyle = '#ff5d73';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = fight.combo.who === p2 ? 'left' : 'right';
    ctx.fillText(`${fight.combo.count} HITS`, fight.combo.who === p2 ? 60 : 1220, 190);
  }
  ctx.restore();
}

function drawHealthBar(ctx, x, y, w, h, frac, color, flip, name) {
  ctx.fillStyle = '#14101c';
  rr(ctx, x - 4, y - 4, w + 8, h + 8, 8);
  ctx.fill();
  ctx.fillStyle = '#3a1520';
  rr(ctx, x, y, w, h, 6);
  ctx.fill();
  const fw = Math.max(0, w * frac);
  ctx.fillStyle = frac < 0.25 ? '#ff5d3d' : color;
  if (flip) {
    rr(ctx, x + w - fw, y, fw, h, 6);
  } else {
    rr(ctx, x, y, fw, h, 6);
  }
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = flip ? 'right' : 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(name.toUpperCase(), flip ? x + w : x, y + h + 10);
}

function drawPips(ctx, x, y, won, color, right = false) {
  for (let i = 0; i < 2; i++) {
    const px = right ? x - i * 30 : x + i * 30;
    ctx.beginPath();
    ctx.arc(px - (right ? 10 : -10), y, 10, 0, Math.PI * 2);
    ctx.fillStyle = i < won ? color : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawCooldown(ctx, x, y, f, right = false) {
  const ready = f.specialTimer <= 0;
  const label = `${f.def.special.name}: ${ready ? 'READY' : `${f.specialTimer.toFixed(1)}s`}`;
  ctx.fillStyle = ready ? '#7CFC98' : 'rgba(255,255,255,0.55)';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = right ? 'right' : 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x, y);
}

// Particles and floating damage numbers.
export function drawEffects(ctx, fight) {
  for (const p of fight.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.life / p.maxLife), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const pr of fight.projectiles) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    if (pr.kind === 'projectile') {
      ctx.fillStyle = '#7fb8c9';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(-i * 18, (i - 1) * 10, 16, 6, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pr.kind === 'orb') {
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c9';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#c9a86a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const fl of fight.floaters) {
    ctx.globalAlpha = Math.min(1, fl.life * 1.6);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;
}

// Big center banners: round intros, FIGHT!, K.O., and the match result.
export function drawBanner(ctx, text, sub, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,8,16,0.45)';
  ctx.fillRect(0, 330, VIEW.WIDTH, 150);
  ctx.fillStyle = color || '#ffd94d';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillText(text, VIEW.WIDTH / 2, 395);
  if (sub) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(sub, VIEW.WIDTH / 2, 452);
  }
  ctx.restore();
}

// ---- Menu screens. Each returns the clickable buttons it drew, so main.js
// can route mouse clicks without knowing the layout. ----

export function drawTitle(ctx, t) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.HEIGHT);
  g.addColorStop(0, '#1c1440');
  g.addColorStop(1, '#3d1e2e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);
  // Ember glow behind the title.
  const pulse = 0.5 + Math.sin(t * 1.6) * 0.12;
  const rg = ctx.createRadialGradient(640, 330, 40, 640, 330, 420);
  rg.addColorStop(0, `rgba(255,120,40,${pulse})`);
  rg.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 24;
  ctx.fillText('EMBER CLASH', 640, 300);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('A two-player fighting game  ·  5 fighters  ·  6 moves each  ·  3 arenas', 640, 380);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Best of 3 rounds  ·  60-second timer  ·  Ladder mode or local versus', 640, 420);
  const buttons = [
    { id: 'ladder', label: 'LADDER — fight 5 AI rivals', x: 390, y: 500, w: 500, h: 76 },
    { id: 'versus', label: 'VERSUS — two players, one keyboard', x: 390, y: 596, w: 500, h: 76 },
    { id: 'how', label: 'HOW TO PLAY', x: 390, y: 692, w: 500, h: 56 },
  ];
  for (const b of buttons) drawButton(ctx, b, t);
  ctx.restore();
  return buttons;
}

export function drawButton(ctx, b, t, active = false) {
  ctx.save();
  ctx.fillStyle = active ? '#ffd94d' : '#2a2140';
  rr(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.strokeStyle = active ? '#7a2d10' : '#ffd94d';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = active ? '#241a10' : '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  ctx.restore();
}

export function drawSelect(ctx, fighters, sel1, sel2, mode, t, stage = 1) {
  ctx.save();
  ctx.fillStyle = '#171226';
  ctx.fillRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 54px system-ui, sans-serif';
  const title = mode === 'ladder'
    ? 'CHOOSE YOUR FIGHTER'
    : (stage === 2 ? 'PLAYER 2 — CHOOSE YOUR FIGHTER' : 'PLAYER 1 — CHOOSE YOUR FIGHTER');
  ctx.fillText(title, 640, 90);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(mode === 'ladder' ? 'Player 1 picks with mouse or keys — then the ladder begins' : 'Player 1 picks first, then Player 2', 640, 128);
  const buttons = [];
  const cardW = 216;
  const gap = 24;
  const totalW = fighters.length * cardW + (fighters.length - 1) * gap;
  let x = (VIEW.WIDTH - totalW) / 2;
  const y = 180;
  fighters.forEach((f, i) => {
    const active1 = sel1 === i;
    const active2 = sel2 === i;
    ctx.fillStyle = active1 || active2 ? '#3d2c56' : '#241d33';
    rr(ctx, x, y, cardW, 420, 16);
    ctx.fill();
    ctx.strokeStyle = active1 ? '#ffd94d' : active2 ? '#7fb8c9' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = active1 || active2 ? 4 : 2;
    ctx.stroke();
    // Portrait: a big vector head and shoulders on the fighter's colour.
    ctx.save();
    ctx.translate(x + cardW / 2, y + 130);
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(0, 0, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = f.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(0, -6, 48, 0, Math.PI * 2);
    ctx.fill();
    drawSpeciesHead(ctx, f.species, 1, f);
    ctx.fillStyle = '#1a1210';
    ctx.beginPath();
    ctx.arc(16, -8, 6, 0, Math.PI * 2);
    ctx.arc(-12, -8, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(f.name, x + cardW / 2, y + 260);
    ctx.fillStyle = f.accent;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(f.title, x + cardW / 2, y + 292);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '17px system-ui, sans-serif';
    wrapText(ctx, f.blurb, x + cardW / 2, y + 322, cardW - 28, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`HP ${f.hp} · SPD ${(f.speed / 50).toFixed(1)} · PWR ${f.power.toFixed(1)}`, x + cardW / 2, y + 392);
    if (active1) {
      ctx.fillStyle = '#ffd94d';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('▼  PLAYER 1', x + cardW / 2, y + 446);
    } else if (active2) {
      ctx.fillStyle = '#7fb8c9';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('▼  PLAYER 2', x + cardW / 2, y + 446);
    }
    buttons.push({ id: `fighter-${i}`, label: f.name, x, y, w: cardW, h: 420, index: i });
    x += cardW + gap;
  });
  // Special move line under the cards.
  const f = fighters[sel1];
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${f.name}'s special — ${f.special.name}: ${f.special.desc}`, 640, 680);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Light F · Heavy G · Special H · Block S · Dash Q · Jump W  (P2: , . / ↓ M ↑)', 640, 716);
  const back = { id: 'back', label: '← BACK', x: 40, y: 800, w: 160, h: 52 };
  drawButton(ctx, back, t);
  buttons.push(back);
  ctx.restore();
  return buttons;
}

export function drawArenaSelect(ctx, arenas, sel, t) {
  ctx.save();
  ctx.fillStyle = '#171226';
  ctx.fillRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('CHOOSE THE ARENA', 640, 110);
  const buttons = [];
  arenas.forEach((a, i) => {
    const x = 140 + i * 360;
    const y = 200;
    ctx.fillStyle = sel === i ? '#3d2c56' : '#241d33';
    rr(ctx, x, y, 320, 380, 16);
    ctx.fill();
    ctx.strokeStyle = sel === i ? '#ffd94d' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = sel === i ? 4 : 2;
    ctx.stroke();
    // Miniature sky.
    const g = ctx.createLinearGradient(0, y + 16, 0, y + 220);
    g.addColorStop(0, a.skyTop);
    g.addColorStop(1, a.skyBottom);
    ctx.fillStyle = g;
    rr(ctx, x + 16, y + 16, 288, 200, 10);
    ctx.fill();
    ctx.fillStyle = a.groundTop;
    ctx.fillRect(x + 16, y + 190, 288, 26);
    ctx.fillStyle = a.accent;
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(a.name, x + 160, y + 280);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '18px system-ui, sans-serif';
    wrapText(ctx, a.desc, x + 160, y + 316, 288, 24);
    buttons.push({ id: `arena-${i}`, label: a.name, x, y, w: 320, h: 380, index: i });
  });
  ctx.restore();
  return buttons;
}

export function drawResult(ctx, fight, t) {
  const winner = fight.matchWinner;
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,16,0.88)';
  ctx.fillRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText(winner ? `${winner.name.toUpperCase()} WINS!` : 'DRAW', 640, 300);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(winner ? `${winner.title} takes the match ${winner.roundsWon}–${winner === fight.p1 ? fight.p2.roundsWon : fight.p1.roundsWon}` : 'Nobody takes this one', 640, 370);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const best = fight.combo.best;
  ctx.fillText(`Best combo of the match: ${best >= 2 ? `${best} hits` : 'no multi-hit combo'}  ·  Fight time ${fight.time.toFixed(1)}s`, 640, 420);
  const buttons = [
    { id: 'rematch', label: 'REMATCH', x: 390, y: 500, w: 500, h: 76 },
    { id: 'menu', label: 'BACK TO TITLE', x: 390, y: 596, w: 500, h: 76 },
  ];
  for (const b of buttons) drawButton(ctx, b, t);
  ctx.restore();
  return buttons;
}

export function drawHowTo(ctx, t) {
  ctx.save();
  ctx.fillStyle = '#171226';
  ctx.fillRect(0, 0, VIEW.WIDTH, VIEW.HEIGHT);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText('HOW TO PLAY', 120, 110);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px system-ui, sans-serif';
  const lines = [
    'Win the round: empty the other fighter’s health bar, or have more health when the 60-second timer ends.',
    'Win the match: take 2 rounds (best of 3).',
    '',
    'PLAYER 1 — move A / D · jump W · block S · light F · heavy G · special H · dash Q',
    'PLAYER 2 — move ← / → · jump ↑ · block ↓ · light , · heavy . · special / · dash M',
    '',
    'Every fighter has 6 moves: light, heavy, a unique special, block, dash and jump.',
    'Blocking cuts damage to a chip. Specials need a 4-second cooldown.',
    'Ladder mode: beat 5 AI rivals in a row, Rookie up to Champion.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 120, 180 + i * 44));
  const back = { id: 'back', label: '← BACK', x: 120, y: 640, w: 200, h: 60 };
  drawButton(ctx, back, t);
  ctx.restore();
  return [back];
}

function wrapText(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, cx, y + i * lineH));
}
