// Ember Clash — combat engine.
//
// The engine is pure logic: no canvas, no DOM, no sound. A Fight owns two
// Fighter objects, the round timer, the round score, the particles and the
// projectiles, and steps forward in fixed 1/60s ticks. The renderer only
// reads state out of it, which is what makes the staged screenshots
// deterministic: stage a fight, step it N ticks with a seeded RNG, draw it.
//
// A fighter's state machine: idle, walk, jump, dash, attack, block, hit,
// ko. Attacks carry their own timing (startup / active / recovery) from
// config.js; a hit only lands while the attack is in its active window and
// the opponent is inside its reach.

import { BODY, LADDER, MOVES, TUNE, VIEW } from './config.js';

let fighterCounter = 0;

export class Fighter {
  constructor(def, x, facing) {
    this.id = 'f' + (++fighterCounter);
    this.def = def;
    this.name = def.name;
    this.title = def.title;
    this.x = x;
    this.y = 0; // height above the ground, 0 = standing on it
    this.vx = 0;
    this.vy = 0;
    this.facing = facing; // 1 = facing right, -1 = facing left
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.state = 'idle';
    this.stateT = 0;
    this.attack = null; // { move, kind, t, hasHit, projectile }
    this.attackName = '';
    this.blocking = false;
    this.onGround = true;
    this.specialTimer = 0;
    this.dashTimer = 0;
    this.dashDir = 1;
    this.roundsWon = 0;
    this.comboGiven = 0;
    this.comboTaken = 0;
    this.lastHitAt = -99;
    this.flash = 0; // white hit-flash timer, for the renderer
    this.ko = false;
  }

  get width() { return BODY.width; }
  get height() { return this.blocking ? BODY.crouchHeight : BODY.height; }

  // Front edge of the fighter, the point ranges are measured from.
  get front() { return this.x + (this.facing * this.width) / 2; }
  get back() { return this.x - (this.facing * this.width) / 2; }

  get busy() {
    return this.state === 'attack' || this.state === 'hit' || this.state === 'ko' || this.state === 'dash';
  }

  // Begin an attack. Returns false when the fighter cannot attack now.
  startAttack(kind, now) {
    if (this.busy || this.ko) return false;
    if (kind === 'special' && this.specialTimer > 0) return false;
    const move = kind === 'special' ? this.def.special : MOVES[kind];
    if (!move) return false;
    this.attack = { move, kind, t: 0, hasHit: false, spawned: false };
    this.attackName = move.label || move.name;
    this.state = 'attack';
    this.stateT = 0;
    this.vx = 0;
    if (kind === 'special') this.specialTimer = TUNE.SPECIAL_COOLDOWN;
    return true;
  }

  startBlock() {
    if (this.busy || this.ko || !this.onGround) return false;
    this.state = 'block';
    this.blocking = true;
    this.stateT = 0;
    this.vx = 0;
    return true;
  }

  endBlock() {
    if (this.state === 'block') {
      this.state = 'idle';
      this.blocking = false;
    }
  }

  startDash(dir) {
    if (this.busy || this.ko || !this.onGround) return false;
    this.state = 'dash';
    this.stateT = 0;
    this.dashTimer = TUNE.DASH_TIME;
    this.dashDir = dir;
    return true;
  }

  startJump() {
    if (this.busy || this.ko || !this.onGround) return false;
    this.state = 'jump';
    this.stateT = 0;
    this.vy = TUNE.JUMP_VELOCITY;
    this.onGround = false;
    return true;
  }

  // Take a hit. Blocking turns it into chip damage; otherwise the fighter
  // is knocked back into hitstun. Returns the damage actually dealt.
  takeHit(move, attacker, now) {
    if (this.ko) return 0;
    const blocked = this.state === 'block' && this.facing !== attacker.facing;
    let dmg = Math.round(move.damage * attacker.def.power);
    if (blocked) dmg = Math.max(1, Math.round(dmg * TUNE.BLOCK_CHIP));
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = 0.12;
    if (blocked) {
      this.vx = attacker.facing * move.knock * 0.25;
      return dmg;
    }
    this.state = 'hit';
    this.stateT = 0;
    this.blocking = false;
    this.attack = null;
    this.vx = attacker.facing * move.knock * this.def.weight * 0.6;
    if (!this.onGround) this.vy = -260;
    if (this.hp <= 0) {
      this.ko = true;
      this.state = 'ko';
      this.vx = attacker.facing * 420;
    }
    return dmg;
  }

  update(dt, now) {
    this.stateT += dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.specialTimer > 0) this.specialTimer -= dt;

    // Gravity and landing.
    if (!this.onGround) {
      this.vy += TUNE.GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y >= 0) {
        this.y = 0;
        this.vy = 0;
        this.onGround = true;
        if (this.state === 'jump') this.state = 'idle';
      }
    }

    // Dash movement.
    if (this.state === 'dash') {
      this.x += this.dashDir * TUNE.DASH_SPEED * dt;
      this.dashTimer -= dt;
      if (this.dashTimer <= 0) this.state = 'idle';
    } else if (this.state === 'attack') {
      // Attacks root the fighter, except dash-type specials which carry it.
      const a = this.attack;
      if (a && a.kind === 'special' && (a.move.kind === 'dash' || a.move.kind === 'charge')) {
        const active = a.t >= a.move.startup && a.t <= a.move.startup + a.move.active;
        if (active) this.x += this.facing * TUNE.DASH_SPEED * 0.85 * dt;
      }
      if (a) {
        a.t += dt;
        if (a.t >= a.move.startup + a.move.active + a.move.recovery) {
          this.attack = null;
          this.state = 'idle';
        }
      }
    } else if (this.state === 'hit') {
      this.x += this.vx * dt;
      this.vx *= Math.pow(0.02, dt);
      if (this.stateT > 0.32) this.state = 'idle';
    } else if (this.state === 'ko') {
      this.x += this.vx * dt;
      this.vx *= Math.pow(0.02, dt);
    } else {
      // Idle / walk / block: friction.
      this.x += this.vx * dt;
      this.vx *= Math.pow(0.001, dt);
      if (Math.abs(this.vx) < 4) this.vx = 0;
    }
  }
}

// A particle is a short-lived spark, puff or shard the renderer draws.
function spawnBurst(list, x, y, color, count, speed, rng) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const s = speed * (0.4 + rng() * 0.8);
    list.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 120,
      life: 0.35 + rng() * 0.3,
      maxLife: 0.65,
      size: 3 + rng() * 6,
      color,
      gravity: 900,
    });
  }
}

export class Fight {
  constructor(defA, defB, arena, opts = {}) {
    this.arena = arena;
    this.rng = opts.rng || Math.random;
    this.mode = opts.mode || 'versus';
    this.ladderTier = opts.ladderTier || null;
    this.p1 = new Fighter(defA, 380, 1);
    this.p2 = new Fighter(defB, 900, -1);
    this.round = 1;
    this.timer = TUNE.ROUND_TIME;
    this.phase = 'intro'; // intro -> fight -> roundEnd -> matchEnd
    this.phaseT = 0;
    this.hitstop = 0;
    this.shake = 0;
    this.slowmo = 1;
    this.particles = [];
    this.projectiles = [];
    this.floaters = []; // damage numbers
    this.combo = { who: null, count: 0, timer: 0, best: 0 };
    this.time = 0;
    this.events = []; // plain-text log the self-test and the dossier read
    this.lantern = { angle: 0, vel: 0, fallen: false, y: 0 };
    this.leaves = [];
    for (let i = 0; i < 26; i++) {
      this.leaves.push({ x: this.rng() * 1280, y: this.rng() * 900, s: 0.5 + this.rng(), ph: this.rng() * 6.28 });
    }
    this.lightning = 0;
    this.lightningTimer = 2.5 + this.rng() * 3;
    this.winner = null;
    this.matchWinner = null;
    this.onEvent = opts.onEvent || null;
  }

  log(text) {
    this.events.push(`${this.time.toFixed(2)}s ${text}`);
    if (this.onEvent) this.onEvent(text);
  }

  // Face the fighters toward each other. Called every tick; it is cheap
  // and keeps the block direction honest after a jump-over.
  faceEachOther() {
    if (this.p1.x < this.p2.x) { this.p1.facing = 1; this.p2.facing = -1; }
    else { this.p1.facing = -1; this.p2.facing = 1; }
  }

  // Resolve one attack's active window against its target.
  resolveAttack(att, def) {
    const a = att.attack;
    if (!a || a.hasHit) return;
    const inWindow = a.t >= a.move.startup && a.t <= a.move.startup + a.move.active;
    if (!inWindow) return;
    // Projectile / orb / shockwave specials travel instead of hitting here.
    if (a.kind === 'special' && (a.move.kind === 'projectile' || a.move.kind === 'orb' || a.move.kind === 'shockwave')) {
      if (!a.spawned) {
        a.spawned = true;
        this.spawnSpecial(att, a.move);
      }
      return;
    }
    const reach = a.move.range + att.def.reach;
    const gap = Math.abs(att.front - def.front);
    const vertical = Math.abs(att.y - def.y) < 120;
    if (gap <= reach + 42 && vertical) {
      a.hasHit = true;
      this.applyHit(att, def, a.move);
    }
  }

  // Fire a travelling special: feathers, an orb, or a ground shockwave.
  // Projectiles fly at fighter chest height in canvas coordinates: the
  // ground line minus 100 px, less the owner's height above the ground.
  spawnSpecial(att, move) {
    const dir = att.facing;
    const startX = att.front + dir * 30;
    const y = VIEW.GROUND_Y - 100 - att.y;
    this.projectiles.push({
      owner: att, move, x: startX, y,
      vx: dir * (move.kind === 'projectile' ? 780 : move.kind === 'orb' ? 420 : 640),
      life: 1.6, hit: false, kind: move.kind,
    });
    this.log(`${att.name} fires ${move.name}`);
  }

  applyHit(att, def, move) {
    const dmg = def.takeHit(move, att, this.time);
    const blocked = def.state === 'block' && def.hp > 0 && dmg <= Math.round(move.damage * att.def.power * TUNE.BLOCK_CHIP) + 1;
    const hx = def.x - def.facing * 30;
    const hy = VIEW.GROUND_Y - 100 - def.y;
    if (blocked) {
      spawnBurst(this.particles, hx, hy, '#9fb7c9', 6, 260, this.rng);
      this.hitstop = Math.max(this.hitstop, 0.03);
    } else {
      spawnBurst(this.particles, hx, hy, att.def.accent, 16, 520, this.rng);
      spawnBurst(this.particles, hx, hy, '#ffffff', 6, 300, this.rng);
      this.hitstop = Math.max(this.hitstop, move.hitstop || TUNE.HITSTOP_LIGHT);
      this.shake = Math.max(this.shake, Math.min(14, 4 + move.damage));
      this.floaters.push({ x: hx, y: hy - 30, text: `-${dmg}`, life: 0.8, color: '#ffd94d' });
      // Combo tracking: hits on the same victim inside the window chain.
      if (this.combo.who === def && this.combo.timer > 0) this.combo.count += 1;
      else { this.combo.who = def; this.combo.count = 1; }
      this.combo.timer = TUNE.COMBO_WINDOW;
      this.combo.best = Math.max(this.combo.best, this.combo.count);
      if (this.combo.count >= 2) {
        this.floaters.push({ x: hx, y: hy - 70, text: `${this.combo.count} HITS!`, life: 0.9, color: '#ff5d73' });
      }
      // A heavy hit near the rooftop lantern knocks it loose.
      if (this.arena.hazard === 'lantern' && move.damage >= 13 && Math.abs(def.x - 640) < 420) {
        this.lantern.vel += (this.rng() - 0.5) * 6 + 4;
      }
    }
    this.log(`${att.name} ${blocked ? 'blocked' : 'hits'} ${def.name} with ${move.label || move.name} for ${dmg}`);
    if (def.ko) this.endRound(att);
    return dmg;
  }

  endRound(winner) {
    if (this.phase !== 'fight') return;
    this.phase = 'roundEnd';
    this.phaseT = 0;
    winner.roundsWon += 1;
    this.winner = winner;
    this.slowmo = TUNE.KO_SLOWMO;
    this.log(`Round ${this.round} to ${winner.name} (${winner.roundsWon}-${winner === this.p1 ? this.p2.roundsWon : this.p1.roundsWon})`);
    if (winner.roundsWon >= TUNE.ROUNDS_TO_WIN) {
      this.matchWinner = winner;
    }
  }

  nextRound() {
    this.round += 1;
    this.timer = TUNE.ROUND_TIME;
    this.phase = 'intro';
    this.phaseT = 0;
    this.slowmo = 1;
    this.p1.hp = this.p1.maxHp;
    this.p2.hp = this.p2.maxHp;
    this.p1.ko = false;
    this.p2.ko = false;
    this.p1.state = 'idle';
    this.p2.state = 'idle';
    this.p1.x = 380;
    this.p2.x = 900;
    this.p1.y = 0;
    this.p2.y = 0;
    this.p1.vx = 0;
    this.p2.vx = 0;
    this.projectiles = [];
    this.combo = { who: null, count: 0, timer: 0, best: this.combo.best };
    this.log(`Round ${this.round} begins`);
  }

  step(dt) {
    // Hitstop freezes the world for a few frames after a clean hit: that
    // freeze is the whole feel of a fighting game.
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }
    const scaled = dt * this.slowmo;
    this.time += scaled;
    this.phaseT += scaled;

    if (this.phase === 'intro') {
      if (this.phaseT > 1.4) { this.phase = 'fight'; this.phaseT = 0; this.log('FIGHT!'); }
    } else if (this.phase === 'fight') {
      this.timer -= scaled;
      if (this.timer <= 0) {
        this.timer = 0;
        const w = this.p1.hp === this.p2.hp ? null : (this.p1.hp > this.p2.hp ? this.p1 : this.p2);
        if (w) this.endRound(w);
        else { this.phase = 'roundEnd'; this.phaseT = 0; this.winner = null; this.log('Time! Draw round'); }
      }
    } else if (this.phase === 'roundEnd') {
      if (this.slowmo < 1) this.slowmo = Math.min(1, this.slowmo + scaled * 0.5);
      if (this.phaseT > 2.2) {
        if (this.matchWinner) { this.phase = 'matchEnd'; this.phaseT = 0; this.log(`${this.matchWinner.name} wins the match`); }
        else this.nextRound();
      }
    }

    if (this.combo.timer > 0) this.combo.timer -= scaled;

    // Keep fighters facing each other, then let each one act.
    if (this.phase === 'fight') this.faceEachOther();
    this.p1.update(scaled, this.time);
    this.p2.update(scaled, this.time);
    this.clampFighter(this.p1);
    this.clampFighter(this.p2);
    this.separateFighters();

    if (this.phase === 'fight') {
      this.resolveAttack(this.p1, this.p2);
      this.resolveAttack(this.p2, this.p1);
      this.updateProjectiles(scaled);
    }

    // Particles, floaters, arena life.
    for (const p of this.particles) {
      p.x += p.vx * scaled;
      p.y += p.vy * scaled;
      p.vy += p.gravity * scaled;
      p.life -= scaled;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) { f.y -= 46 * scaled; f.life -= scaled; }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - scaled * 40);
    this.updateArena(scaled);
  }

  clampFighter(f) {
    const half = f.width / 2;
    if (f.x < 70 + half) f.x = 70 + half;
    if (f.x > 1210 - half) f.x = 1210 - half;
  }

  separateFighters() {
    const minGap = 64;
    const gap = this.p2.x - this.p1.x;
    if (Math.abs(gap) < minGap && this.p1.y < 40 && this.p2.y < 40) {
      const push = (minGap - Math.abs(gap)) / 2;
      const dir = gap >= 0 ? 1 : -1;
      this.p1.x -= dir * push;
      this.p2.x += dir * push;
      this.clampFighter(this.p1);
      this.clampFighter(this.p2);
    }
  }

  updateProjectiles(dt) {
    for (const pr of this.projectiles) {
      pr.x += pr.vx * dt;
      pr.life -= dt;
      const target = pr.owner === this.p1 ? this.p2 : this.p1;
      const targetChestY = VIEW.GROUND_Y - 100 - target.y;
      if (!pr.hit && Math.abs(pr.x - target.x) < 58 && Math.abs(pr.y - targetChestY) < 130) {
        pr.hit = true;
        this.applyHit(pr.owner, target, pr.move);
      }
      if (pr.x < 40 || pr.x > 1240) pr.hit = true;
    }
    this.projectiles = this.projectiles.filter((p) => !p.hit && p.life > 0);
  }

  updateArena(dt) {
    if (this.arena.hazard === 'lantern') {
      const L = this.lantern;
      if (!L.fallen) {
        L.vel += (-L.angle * 22 - L.vel * 1.4) * dt;
        L.angle += L.vel * dt;
        if (Math.abs(L.vel) > 7) { L.fallen = true; this.log('The rooftop lantern falls'); }
      } else if (L.y < 240) {
        L.y += 260 * dt;
      }
    } else if (this.arena.hazard === 'leaves') {
      for (const leaf of this.leaves) {
        leaf.y += 26 * leaf.s * dt;
        leaf.x += Math.sin(this.time * 0.8 + leaf.ph) * 22 * dt;
        if (leaf.y > 900) { leaf.y = -12; leaf.x = this.rng() * 1280; }
      }
    } else if (this.arena.hazard === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightning = 0.22;
        this.lightningTimer = 2.5 + this.rng() * 4;
      }
      if (this.lightning > 0) this.lightning -= dt;
    }
  }
}

// The ladder AI. It thinks on a timer (the difficulty's reaction time) and
// picks one action: walk toward the foe, attack when in reach, block when
// the foe winds up, jump sometimes, and fire its special off cooldown. The
// numbers in LADDER are the whole difficulty curve.
export function driveAI(fight, me, foe, diff, dt) {
  if (me.ko || fight.phase !== 'fight') return;
  if (me._think === undefined) me._think = 0;
  if (me._hold === undefined) me._hold = null;
  me._think -= dt;
  if (me._think > 0) {
    applyHold(fight, me, foe, diff);
    return;
  }
  me._think = diff.reaction * (0.7 + fight.rng() * 0.6);
  const gap = Math.abs(me.x - foe.x);
  const dir = foe.x > me.x ? 1 : -1;
  const foeAttacking = foe.state === 'attack' && foe.attack && foe.attack.t < (foe.attack.move.startup + 0.05);
  const r = fight.rng();

  // Block a telegraphed attack sometimes.
  if (foeAttacking && r < diff.blockChance && me.onGround && !me.busy) {
    me.startBlock();
    me._hold = { kind: 'block', t: 0.35 };
    return;
  }
  // Special off cooldown, at a sensible range.
  if (me.specialTimer <= 0 && gap < me.def.special.range + 120 && gap > 90 && r < 0.5) {
    me.startAttack('special', fight.time);
    return;
  }
  // In reach: strike. Heavy when the foe is cornered or the AI is bold.
  const reach = 62 + me.def.reach + 42;
  if (gap <= reach + 26) {
    if (r < 0.22 + diff.aggression * 0.25) me.startAttack('heavy', fight.time);
    else me.startAttack('light', fight.time);
    return;
  }
  // Out of reach: close the gap, dash when far, jump over a projectile.
  if (gap > 420 && r < 0.3) {
    me.startDash(dir);
    return;
  }
  if (foe.attack && foe.attack.kind === 'special' && r < diff.jumpChance + 0.15) {
    me.startJump();
    return;
  }
  me._hold = { kind: 'walk', dir, t: 0.22 };
}

function applyHold(fight, me, foe, diff) {
  const h = me._hold;
  if (!h) return;
  if (h.kind === 'walk') {
    if (!me.busy && me.onGround) {
      me.state = 'walk';
      me.vx = h.dir * me.def.speed * 0.85;
      me.x += me.vx * 0.016;
      me.vx = 0;
    }
  } else if (h.kind === 'block') {
    if (me.state === 'block') {
      h.t -= 0.016;
      if (h.t <= 0) me.endBlock();
    } else {
      me._hold = null;
    }
  }
}
