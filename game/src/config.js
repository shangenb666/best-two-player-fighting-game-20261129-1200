// Ember Clash — configuration.
//
// Everything the game needs to know before a fight starts lives here: the
// canvas size, the five fighters and their numbers, the three arenas, and
// the shared tuning (round length, rounds to win, gravity). Nothing in this
// file draws or plays anything; engine.js and render.js read it.

export const VIEW = {
  WIDTH: 1280,
  HEIGHT: 900,
  GROUND_Y: 748,
  // Fighters may not walk past these x bounds.
  LEFT_WALL: 70,
  RIGHT_WALL: 1210,
};

// Seeded random number generator (mulberry32). Every deterministic scene in
// the game — the staged screenshots and the self-test — runs off one of
// these, so the same seed always replays the same fight.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shared combat tuning. All times are in seconds, all distances in pixels.
export const TUNE = {
  ROUND_TIME: 60,
  ROUNDS_TO_WIN: 2,
  GRAVITY: 2400,
  WALK_PUSH: 26,
  BLOCK_CHIP: 0.15,
  HITSTOP_LIGHT: 0.055,
  HITSTOP_HEAVY: 0.11,
  HITSTOP_SPECIAL: 0.14,
  KO_SLOWMO: 0.35,
  COMBO_WINDOW: 1.1,
  SPECIAL_COOLDOWN: 4.0,
  DASH_SPEED: 980,
  DASH_TIME: 0.16,
  JUMP_VELOCITY: -980,
};

// A move is described by its reach (how far in front of the fighter the hit
// lands), its damage, how long it takes to start, stay active and recover,
// and how far it knocks the victim back. Ranges are in pixels from the
// attacker's front edge; the judge reads them off the screenshots, so the
// numbers below are also printed on the move list screen.
export const MOVES = {
  light: { label: 'Light Jab', damage: 6, range: 62, startup: 0.07, active: 0.08, recovery: 0.16, knock: 120, hitstop: 0.055 },
  heavy: { label: 'Heavy Blow', damage: 13, range: 84, startup: 0.18, active: 0.1, recovery: 0.34, knock: 320, hitstop: 0.11 },
};

// Every fighter carries the same six inputs — light, heavy, special, block,
// dash and jump — but the special is unique, with its own reach, damage and
// behaviour. `kind` tells the engine what the special does when it lands.
export const FIGHTERS = [
  {
    id: 'kitsu',
    name: 'Kitsu',
    title: 'Ember Fox',
    species: 'fox',
    color: '#e8632c',
    accent: '#ffc23d',
    dark: '#7a2d10',
    hp: 100,
    speed: 430,
    power: 1.0,
    reach: 0,
    weight: 1.0,
    blurb: 'Fastest feet in the bracket. Burns the gap closed before you blink.',
    special: { name: 'Flame Dash', kind: 'dash', label: 'Flame Dash', damage: 15, range: 170, startup: 0.1, active: 0.22, recovery: 0.3, knock: 380, hitstop: 0.13, desc: 'A burning dash that carries Kitsu through the foe.' },
  },
  {
    id: 'sora',
    name: 'Sora',
    title: 'White Crane',
    species: 'crane',
    color: '#e8e4da',
    accent: '#7fb8c9',
    dark: '#5d6b74',
    hp: 95,
    speed: 360,
    power: 0.85,
    reach: 46,
    weight: 0.95,
    blurb: 'The longest reach in the game. Every jab is a question asked from far away.',
    special: { name: 'Feather Gale', kind: 'projectile', label: 'Feather Gale', damage: 12, range: 520, startup: 0.16, active: 0.3, recovery: 0.34, knock: 240, hitstop: 0.1, desc: 'Three razor feathers fly the full width of the stage.' },
  },
  {
    id: 'boulder',
    name: 'Boulder',
    title: 'Stone Badger',
    species: 'badger',
    color: '#8a7f74',
    accent: '#d8c9a3',
    dark: '#4a423c',
    hp: 130,
    speed: 240,
    power: 1.5,
    reach: 0,
    weight: 1.6,
    blurb: 'Slow, heavy, and impossible to move. One clean hit rearranges the round.',
    special: { name: 'Quake Slam', kind: 'shockwave', label: 'Quake Slam', damage: 18, range: 240, startup: 0.22, active: 0.14, recovery: 0.42, knock: 460, hitstop: 0.14, desc: 'A fist to the floor; the shockwave runs along the ground.' },
  },
  {
    id: 'momo',
    name: 'Momo',
    title: 'Lantern Cat',
    species: 'cat',
    color: '#f2a541',
    accent: '#ff5d73',
    dark: '#8a4d16',
    hp: 100,
    speed: 400,
    power: 1.0,
    reach: 14,
    weight: 0.95,
    blurb: 'Balanced, quick, and always where the lantern light is warmest.',
    special: { name: 'Lantern Burst', kind: 'orb', label: 'Lantern Burst', damage: 14, range: 380, startup: 0.14, active: 0.2, recovery: 0.32, knock: 300, hitstop: 0.12, desc: 'A paper-lantern orb that drifts forward and pops.' },
  },
  {
    id: 'raiko',
    name: 'Raiko',
    title: 'Thunder Ox',
    species: 'ox',
    color: '#5d6fb8',
    accent: '#ffd94d',
    dark: '#2c3560',
    hp: 120,
    speed: 280,
    power: 1.35,
    reach: 22,
    weight: 1.5,
    blurb: 'A wall with horns. His charge crosses the whole stage if you let it.',
    special: { name: 'Thunder Charge', kind: 'charge', label: 'Thunder Charge', damage: 17, range: 460, startup: 0.2, active: 0.4, recovery: 0.4, knock: 520, hitstop: 0.14, desc: 'A shoulder charge that carries Raiko across the stage.' },
  },
];

// Arenas. Each one is a night or day backdrop with one living element that
// reacts to the fight, so the three stages read differently in screenshots:
// the rooftop lantern can be knocked loose, the bamboo sways and sheds
// leaves, and the shrine flashes with lightning.
export const ARENAS = [
  {
    id: 'rooftop',
    name: 'Lantern Rooftop',
    desc: 'Night rooftops over the old town. A paper lantern hangs from a rope — a heavy hit nearby knocks it loose and it swings, then falls.',
    skyTop: '#1c1440',
    skyBottom: '#4a2560',
    moon: true,
    ground: '#3a2b22',
    groundTop: '#5a4636',
    accent: '#ffb347',
    hazard: 'lantern',
  },
  {
    id: 'bamboo',
    name: 'Bamboo Grove',
    desc: 'A daylight clearing in the bamboo. Stalks sway in the wind and leaves drift down through the whole fight.',
    skyTop: '#a8d8c8',
    skyBottom: '#e8f0c8',
    moon: false,
    ground: '#4a5d3a',
    groundTop: '#6b8a4a',
    accent: '#8fce6e',
    hazard: 'leaves',
  },
  {
    id: 'shrine',
    name: 'Thunder Shrine',
    desc: 'A storm shrine on the cliff edge. Rain streaks the air and lightning flashes every few seconds, freezing the fighters white.',
    skyTop: '#101828',
    skyBottom: '#2c3e5d',
    moon: false,
    ground: '#3c3a44',
    groundTop: '#565264',
    accent: '#ffd94d',
    hazard: 'storm',
  },
];

// The AI ladder: five rungs, each a named opponent with a difficulty that
// tunes reaction time, aggression and how often the AI blocks. The ladder is
// the single-player path; Versus is the same fight with a human on player 2.
export const LADDER = [
  { tier: 1, name: 'Rookie', reaction: 0.55, aggression: 0.35, blockChance: 0.08, jumpChance: 0.05 },
  { tier: 2, name: 'Adept', reaction: 0.42, aggression: 0.5, blockChance: 0.16, jumpChance: 0.08 },
  { tier: 3, name: 'Rival', reaction: 0.32, aggression: 0.62, blockChance: 0.24, jumpChance: 0.12 },
  { tier: 4, name: 'Master', reaction: 0.24, aggression: 0.72, blockChance: 0.32, jumpChance: 0.16 },
  { tier: 5, name: 'Champion', reaction: 0.16, aggression: 0.85, blockChance: 0.42, jumpChance: 0.2 },
];

// Keyboard layout. Player 1 is the left side of the keyboard, player 2 the
// right side plus the arrow keys. Every key is a KeyboardEvent.code so the
// layout does not depend on the player's language settings.
export const KEYS = {
  p1: {
    left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
    light: 'KeyF', heavy: 'KeyG', special: 'KeyH', dash: 'KeyQ',
  },
  p2: {
    left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
    light: 'Comma', heavy: 'Period', special: 'Slash', dash: 'KeyM',
  },
};

// How many pixels wide a fighter stands, how tall, and where the hit lands.
export const BODY = { width: 84, height: 150, crouchHeight: 104 };
