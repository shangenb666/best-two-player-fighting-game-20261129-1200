// Ember Clash — input.
//
// One place owns the keyboard and the mouse. It tracks which keys are held
// and which were pressed since the last frame (edge detection, so a tap on
// "light" throws exactly one punch), and it turns canvas clicks into button
// presses by testing the rectangles the renderer returns. Game keys are
// preventDefaulted so the page never scrolls mid-fight.

const GAME_KEYS = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyH', 'KeyQ',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Comma', 'Period', 'Slash', 'KeyM', 'Enter', 'Space', 'Escape',
]);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.clicks = [];
    this.onFirstGesture = null;
    this._gestured = false;

    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
      this.gesture();
    });
    window.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      const sx = canvas.width / r.width;
      const sy = canvas.height / r.height;
      this.clicks.push({ x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy });
      this.gesture();
    });
    window.addEventListener('blur', () => {
      this.held.clear();
    });
  }

  gesture() {
    if (!this._gestured) {
      this._gestured = true;
      if (this.onFirstGesture) this.onFirstGesture();
    }
  }

  // True only on the frame the key went down.
  wasPressed(code) {
    return this.pressed.has(code);
  }

  isHeld(code) {
    return this.held.has(code);
  }

  // Which of `buttons` (rects from the renderer) got clicked this frame.
  clickedButton(buttons) {
    if (!buttons || this.clicks.length === 0) return null;
    for (const c of this.clicks) {
      for (const b of buttons) {
        if (c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h) {
          return b;
        }
      }
    }
    return null;
  }

  // Call once per frame after the game has read the input.
  endFrame() {
    this.pressed.clear();
    this.clicks = [];
  }
}

// Read one player's movement + actions out of the input state. Returns a
// plain object the engine consumes; the engine never sees KeyboardEvents.
export function readPlayer(input, map) {
  return {
    left: input.isHeld(map.left),
    right: input.isHeld(map.right),
    jump: input.wasPressed(map.jump),
    blockHeld: input.isHeld(map.block),
    light: input.wasPressed(map.light),
    heavy: input.wasPressed(map.heavy),
    special: input.wasPressed(map.special),
    dash: input.wasPressed(map.dash),
  };
}

// Apply a player's intent to their fighter for one tick. Movement only
// happens when the fighter is free to move; attacks and blocks take over.
export function applyPlayer(fight, fighter, intent) {
  if (fighter.ko || fight.phase !== 'fight') return;
  const dir = intent.right ? 1 : intent.left ? -1 : 0;
  if (intent.dash) {
    const d = dir !== 0 ? dir : fighter.facing;
    fighter.startDash(d);
    return;
  }
  if (intent.jump) {
    fighter.startJump();
    return;
  }
  if (intent.light) { fighter.startAttack('light', fight.time); return; }
  if (intent.heavy) { fighter.startAttack('heavy', fight.time); return; }
  if (intent.special) { fighter.startAttack('special', fight.time); return; }
  if (intent.blockHeld) {
    if (fighter.state !== 'block') fighter.startBlock();
  } else if (fighter.state === 'block') {
    fighter.endBlock();
  }
  if (dir !== 0 && !fighter.busy && fighter.onGround && fighter.state !== 'block') {
    fighter.state = 'walk';
    fighter.vx = dir * fighter.def.speed;
    fighter.x += fighter.vx * (1 / 60);
    fighter.vx = 0;
  } else if (fighter.state === 'walk') {
    fighter.state = 'idle';
  }
}

// Menu navigation helper: arrow keys or A/D move a cursor, Enter confirms.
export function menuNav(input, count, cursor) {
  let next = cursor;
  if (input.wasPressed('ArrowRight') || input.wasPressed('KeyD')) next = (cursor + 1) % count;
  if (input.wasPressed('ArrowLeft') || input.wasPressed('KeyA')) next = (cursor - 1 + count) % count;
  const confirm = input.wasPressed('Enter') || input.wasPressed('Space');
  return { cursor: next, confirm };
}
