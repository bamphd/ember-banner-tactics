// audio.js — WebAudio synth: sword, bow, nova, mend, miss, victory fanfare. No audio files.
// Starts on first user gesture (browser policy); screenshot mode stays silent.

let ctx = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
}
export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(); const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noise(dur, gain = 0.1, delay = 0, freq = 1200) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let s = 22222; for (let i = 0; i < len; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; data[i] = ((s / 0x40000000) - 1) * (1 - i / len); }
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { noise(0.12, 0.04, 0, 500); },
  sword() { noise(0.16, 0.14, 0, 2400); tone(180, 0.14, 'sawtooth', 0.05, 70); },
  bow() { tone(900, 0.16, 'sine', 0.07, 240); noise(0.1, 0.05, 0.02, 3000); },
  nova() { noise(0.45, 0.2, 0, 300); tone(90, 0.45, 'sine', 0.2, 40); },
  mend() { tone(523, 0.18, 'sine', 0.09); tone(784, 0.24, 'sine', 0.09, null, 0.1); },
  hit() { tone(140, 0.12, 'square', 0.08, 70); },
  crit() { tone(1200, 0.1, 'square', 0.07, 500); noise(0.2, 0.16, 0, 1800); },
  miss() { noise(0.18, 0.06, 0, 3600); },
  death() { tone(320, 0.5, 'sawtooth', 0.08, 50); },
  turn() { tone(440, 0.09, 'triangle', 0.06); tone(587, 0.12, 'triangle', 0.06, null, 0.08); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.11, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.1, null, i * 0.16)); },
};
