// Ember Clash — sound.
//
// All sound effects are synthesized with the Web Audio API at run time: no
// audio files, no network requests, nothing to download. The context is
// created lazily on the first user gesture (browsers refuse audio before
// one), and every function below is a no-op when there is no context yet,
// so the staged screenshots and the self-test run silently.

let ctx = null;
let master = null;

// Create the audio graph on first use. Returns false when the browser has
// no Web Audio support or has not had a user gesture yet.
export function ensureAudio() {
  if (ctx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || !master) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  } catch {
    // Sound must never break the game.
  }
}

function noise(dur, vol, lowpass) {
  if (!ctx || !master) return;
  try {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  } catch {
    // Sound must never break the game.
  }
}

// One short whoosh for a swing that meets only air.
export function sfxSwing() {
  noise(0.09, 0.25, 2400);
  tone(320, 0.09, 'sine', 0.1, 140);
}

// A hit lands: a low thump plus a burst of noise. `power` 0..1 scales it.
export function sfxHit(power) {
  const p = Math.min(1, Math.max(0.2, power));
  tone(150 + 60 * p, 0.14, 'square', 0.32 * p, 55);
  noise(0.12, 0.4 * p, 1600);
  if (p > 0.7) tone(70, 0.22, 'sine', 0.5, 38);
}

// A blocked hit is a dull wooden knock, quieter and higher.
export function sfxBlock() {
  tone(220, 0.08, 'triangle', 0.25, 160);
  noise(0.06, 0.2, 3200);
}

// A dash is a short airy rush.
export function sfxDash() {
  noise(0.12, 0.2, 3600);
  tone(520, 0.12, 'sine', 0.08, 900);
}

// A special move charges up, then releases.
export function sfxSpecial() {
  tone(180, 0.25, 'sawtooth', 0.16, 720);
  noise(0.2, 0.3, 4200);
}

// The round-ending knockout: a deep boom and a falling tone.
export function sfxKo() {
  tone(90, 0.5, 'sine', 0.55, 30);
  noise(0.4, 0.5, 900);
  tone(660, 0.5, 'square', 0.1, 110);
}

// Menu clicks and the round-start bell.
export function sfxSelect() {
  tone(880, 0.07, 'sine', 0.2);
  tone(1320, 0.09, 'sine', 0.14);
}

export function sfxBell() {
  tone(1046, 0.35, 'sine', 0.3);
  tone(1568, 0.3, 'sine', 0.16);
}

// A jump is a soft rising blip; a landing is a short thud.
export function sfxJump() {
  tone(300, 0.12, 'sine', 0.12, 620);
}

export function sfxLand() {
  noise(0.06, 0.18, 700);
  tone(120, 0.07, 'sine', 0.16, 70);
}

// The crowd-free "ROUND 2" sting: two quick notes.
export function sfxRound() {
  tone(523, 0.1, 'triangle', 0.22);
  setTimeout(() => tone(784, 0.14, 'triangle', 0.22), 110);
}
