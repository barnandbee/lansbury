// Tiny synthesised sound effects for the quiz. Nothing plays until someone presses something.
const KEY = 'lansbury-sound';
let audio = null;
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* private browsing */ }

export const soundOn = () => on;
export function setSound(value) {
  on = value;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private browsing */ }
}

function ready() {
  if (!on) return null;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    return audio;
  } catch { return null; }
}

/** One note, sliding to `to` if given. */
function tone(freq, { type = 'triangle', length = 0.3, volume = 0.16, at = 0, to } = {}) {
  const a = ready();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + length);
}

function noise({ length = 0.2, volume = 0.2, freq = 1800, filter = 'highpass', at = 0 } = {}) {
  const a = ready();
  if (!a) return;
  const t = a.currentTime + at;
  const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * length), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource();
  const f = a.createBiquadFilter();
  const g = a.createGain();
  s.buffer = buffer;
  f.type = filter;
  f.frequency.value = freq;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  s.connect(f).connect(g).connect(a.destination);
  s.start(t);
}

const SCALE = [0, 2, 4, 7, 9]; // pentatonic, so any slide sounds deliberate
const step = (i) => 220 * 2 ** ((12 * Math.floor(i / 5) + SCALE[i % 5]) / 12);

export const sfx = {
  snare: (k = 0) => { noise({ length: 0.22 }); tone(210 - k * 25, { length: 0.14, to: 110, volume: 0.3 }); },
  pluck: (i) => tone(step(i), { length: 0.5, volume: 0.13 }),
  key: (k) => { tone(261.6 * [1, 1.25, 1.5, 2][k], { length: 0.9, volume: 0.2 }); },
  step: () => [0, 0.16, 0.32].forEach((at) => tone(130, { type: 'square', length: 0.05, volume: 0.07, at })),
  click: () => tone(900, { type: 'square', length: 0.03, volume: 0.05 }),
  clunk: () => { tone(120, { type: 'square', length: 0.12, to: 60, volume: 0.12 }); noise({ length: 0.06, volume: 0.1 }); },
  buzz: () => tone(110, { type: 'sawtooth', length: 0.45, volume: 0.12 }),
  pop: () => { noise({ length: 0.09, volume: 0.35, freq: 900 }); tone(500, { length: 0.08, to: 90, volume: 0.2 }); },
  crunch: () => [0, 0.14, 0.28].forEach((at) => noise({ length: 0.09, volume: 0.2, freq: 1100, filter: 'bandpass', at })),
  rip: () => noise({ length: 0.28, volume: 0.16, freq: 2600 }),
  whirr: () => tone(180, { type: 'sawtooth', length: 0.7, to: 260, volume: 0.04 }),
  punch: () => { noise({ length: 0.1, volume: 0.3, freq: 500, filter: 'lowpass' }); tone(160, { length: 0.15, to: 50, volume: 0.3 }); },
  right: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, { type: 'square', length: 0.16, volume: 0.06, at: i * 0.08 })),
  wrong: () => { tone(233, { type: 'square', length: 0.22, volume: 0.06 }); tone(175, { type: 'square', length: 0.45, volume: 0.06, at: 0.2 }); },
};
