// Tiny WebAudio synth: every sound is generated, no audio files ship with the game.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'square', vol = 0.05, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator(); const gain = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.015); },
  core() { tone(880, 0.09, 'sine', 0.06, 1320); tone(1760, 0.12, 'sine', 0.04, null, 0.05); },
  keycard() { [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 'square', 0.045, null, i * 0.07)); },
  locked() { tone(160, 0.16, 'sawtooth', 0.05, 110); },
  hit() { tone(320, 0.25, 'sawtooth', 0.08, 60); },
  laser() { tone(1400, 0.18, 'sawtooth', 0.05, 300); },
  alarm() { tone(980, 0.14, 'square', 0.04); tone(980, 0.14, 'square', 0.04, null, 0.18); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, null, i * 0.1)); },
  caught() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.24, 'sawtooth', 0.06, null, i * 0.14)); },
  click() { tone(720, 0.05, 'square', 0.03); },
};
