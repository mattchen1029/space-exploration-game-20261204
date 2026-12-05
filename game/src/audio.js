// Astra Surveyor — sound effects, synthesised with WebAudio only.
// One job: every beep, chirp and rumble the game makes, no audio files.

let audioContext = null;
let thrustNodes = null;

/** Lazily create the AudioContext on the first user gesture. */
export function ensureAudio() {
  if (audioContext) {
    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
  }
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioContext = new Ctor();
  } catch {
    audioContext = null;
  }
  return audioContext;
}

/** Short tone: frequency sweep from `from` to `to` over `seconds`. */
function playTone({ from = 440, to = 440, seconds = 0.12, type = 'sine', gain = 0.08, delay = 0 }) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export function playClick() {
  playTone({ from: 660, to: 520, seconds: 0.06, type: 'triangle', gain: 0.05 });
}

export function playScanTick() {
  playTone({ from: 1180, to: 1560, seconds: 0.09, type: 'sine', gain: 0.045 });
}

export function playScanComplete() {
  playTone({ from: 523, to: 523, seconds: 0.1, type: 'sine', gain: 0.07 });
  playTone({ from: 659, to: 659, seconds: 0.1, type: 'sine', gain: 0.07, delay: 0.09 });
  playTone({ from: 784, to: 784, seconds: 0.16, type: 'sine', gain: 0.08, delay: 0.18 });
}

export function playDiscovery() {
  playTone({ from: 392, to: 392, seconds: 0.12, type: 'triangle', gain: 0.07 });
  playTone({ from: 523, to: 523, seconds: 0.12, type: 'triangle', gain: 0.07, delay: 0.1 });
  playTone({ from: 659, to: 659, seconds: 0.2, type: 'triangle', gain: 0.08, delay: 0.2 });
  playTone({ from: 1046, to: 1046, seconds: 0.28, type: 'sine', gain: 0.06, delay: 0.3 });
}

export function playHarvest() {
  playTone({ from: 220, to: 440, seconds: 0.25, type: 'sawtooth', gain: 0.04 });
  playTone({ from: 880, to: 1320, seconds: 0.2, type: 'sine', gain: 0.05, delay: 0.12 });
}

export function playHullHit() {
  playTone({ from: 140, to: 55, seconds: 0.22, type: 'square', gain: 0.09 });
}

export function playFlareAlarm() {
  playTone({ from: 880, to: 880, seconds: 0.14, type: 'square', gain: 0.05 });
  playTone({ from: 880, to: 880, seconds: 0.14, type: 'square', gain: 0.05, delay: 0.2 });
}

export function playVictory() {
  [523, 659, 784, 1046, 1318].forEach((freq, i) => {
    playTone({ from: freq, to: freq, seconds: 0.3, type: 'triangle', gain: 0.07, delay: i * 0.14 });
  });
}

export function playGameOver() {
  playTone({ from: 330, to: 110, seconds: 0.9, type: 'sawtooth', gain: 0.06 });
}

/** Start the low engine rumble while thrusting; stopThrust() silences it. */
export function startThrust() {
  const ctx = ensureAudio();
  if (!ctx || thrustNodes) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(52, ctx.currentTime);
  amp.gain.setValueAtTime(0.0001, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.035, ctx.currentTime + 0.1);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start();
  thrustNodes = { osc, amp };
}

export function stopThrust() {
  if (!thrustNodes || !audioContext) return;
  const { osc, amp } = thrustNodes;
  thrustNodes = null;
  amp.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.12);
  osc.stop(audioContext.currentTime + 0.15);
}
