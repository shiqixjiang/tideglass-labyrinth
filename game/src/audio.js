// All sound is synthesised with WebAudio: soft sonar steps, pearl chimes,
// a brass-key arpeggio, crab pinches and the gate fanfare. No audio files,
// no network. The context is created on the first user gesture.

let ctx = null;
let master = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

/** Create/resume the context; call from any key press or click. */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function tone(freq, { type = 'sine', dur = 0.15, gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.12, gain = 0.15, freq = 900, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.value = gain;
  src.connect(filter).connect(env).connect(master);
  src.start(t0);
}

export const sfx = {
  step() { tone(210 + Math.random() * 40, { type: 'triangle', dur: 0.05, gain: 0.045 }); },
  bump() { tone(95, { type: 'sine', dur: 0.1, gain: 0.12, slideTo: 70 }); },
  deadEnd() { tone(160, { type: 'triangle', dur: 0.16, gain: 0.1, slideTo: 120 }); },
  pearl() {
    tone(1318, { dur: 0.14, gain: 0.14 });
    tone(1760, { dur: 0.2, gain: 0.1, delay: 0.05 });
  },
  key() {
    [659, 880, 1108, 1318].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.22, gain: 0.16, delay: i * 0.07 }));
  },
  gateOpen() {
    noiseBurst({ dur: 0.5, gain: 0.12, freq: 500 });
    [392, 523, 659, 784].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.4, gain: 0.15, delay: 0.08 + i * 0.09 }));
  },
  pinch() {
    noiseBurst({ dur: 0.09, gain: 0.2, freq: 2200 });
    tone(320, { type: 'square', dur: 0.14, gain: 0.07, slideTo: 150 });
  },
  portal() { tone(300, { dur: 0.45, gain: 0.14, slideTo: 1200 }); },
  echo() {
    tone(880, { dur: 0.5, gain: 0.1, slideTo: 880 });
    tone(1320, { dur: 0.4, gain: 0.06, delay: 0.12 });
  },
  locked() {
    tone(220, { type: 'square', dur: 0.09, gain: 0.06 });
    tone(208, { type: 'square', dur: 0.12, gain: 0.06, delay: 0.1 });
  },
  tideWarning() { tone(1046, { type: 'triangle', dur: 0.18, gain: 0.09 }); },
  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.5, gain: 0.16, delay: i * 0.11 }));
    noiseBurst({ dur: 0.8, gain: 0.05, freq: 3000, delay: 0.2 });
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.45, gain: 0.14, delay: i * 0.16 }));
  },
};
