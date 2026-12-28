/**
 * Sound effects, all synthesized with Web Audio (no files to load). `play(name)` fires one;
 * `frameSounds` and `stateSounds` turn replayed race frames and state changes into sounds.
 */
import { sfxOut } from './music';
import { STEP_MS, type Frame, type GameState } from '../shared/types';
import { TILE_INFO, type TileKind } from '../shared/maps';
import type { RacerId } from '../shared/racers';
import type { ItemId } from '../shared/items';

type Out = { c: AudioContext; dest: AudioNode };

// ───────────── building blocks ─────────────

let noiseBuf: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** Attack, optional hold, then an exponential tail. */
function env(g: GainNode, t: number, peak: number, dur: number, attack = 0.005, hold = 0) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  if (hold) g.gain.setValueAtTime(Math.max(peak, 0.0002), t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

interface ToneOpts {
  type?: OscillatorType; f0: number; f1?: number; dur: number; gain?: number;
  attack?: number; hold?: number; vib?: [rate: number, depth: number]; linear?: boolean; detune?: number;
}
function tone(o: Out, t: number, { type = 'sine', f0, f1, dur, gain = 0.25, attack, hold, vib, linear, detune }: ToneOpts) {
  const { c, dest } = o;
  const osc = c.createOscillator();
  osc.type = type;
  if (detune) osc.detune.value = detune;
  osc.frequency.setValueAtTime(f0, t);
  if (f1) (linear ? osc.frequency.linearRampToValueAtTime(f1, t + dur) : osc.frequency.exponentialRampToValueAtTime(f1, t + dur));
  const g = c.createGain();
  env(g, t, gain, dur, attack, hold);
  if (vib) {
    const lfo = c.createOscillator(); const lg = c.createGain();
    lfo.frequency.value = vib[0]; lg.gain.value = vib[1];
    lfo.connect(lg).connect(osc.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  osc.connect(g).connect(dest);
  osc.start(t); osc.stop(t + dur + 0.05);
}

interface NoiseOpts {
  dur: number; gain?: number; filter?: BiquadFilterType; f0?: number; f1?: number; q?: number; attack?: number; hold?: number;
}
function noise(o: Out, t: number, { dur, gain = 0.25, filter = 'bandpass', f0 = 1000, f1, q = 1, attack, hold }: NoiseOpts) {
  const { c, dest } = o;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const bf = c.createBiquadFilter();
  bf.type = filter; bf.Q.value = q;
  bf.frequency.setValueAtTime(f0, t);
  if (f1) bf.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  env(g, t, gain, dur, attack, hold);
  src.connect(bf).connect(g).connect(dest);
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
}

const wood = (o: Out, t: number, f = 900, gain = 0.3) => {
  tone(o, t, { type: 'triangle', f0: f, f1: f * 0.6, dur: 0.07, gain });
  noise(o, t, { dur: 0.03, gain: gain * 0.6, f0: f * 3, q: 4 });
};
const bell = (o: Out, t: number, f: number, gain = 0.18, dur = 0.6) => {
  tone(o, t, { f0: f, dur, gain });
  tone(o, t, { f0: f * 2.76, dur: dur * 0.5, gain: gain * 0.35 });
  tone(o, t, { f0: f * 5.4, dur: dur * 0.25, gain: gain * 0.15 });
};
const note = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note → Hz

/** A small hall reverb (generated impulse), shared by the celebration sounds. */
const halls = new WeakMap<AudioContext, ConvolverNode>();
function hall(o: Out) {
  let h = halls.get(o.c);
  if (!h) {
    const len = Math.floor(o.c.sampleRate * 2.2);
    const ir = o.c.createBuffer(2, len, o.c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    h = o.c.createConvolver();
    h.buffer = ir;
    const wet = o.c.createGain();
    wet.gain.value = 0.35;
    h.connect(wet).connect(o.dest);
    halls.set(o.c, h);
  }
  return h;
}

/** Warm synth brass: detuned saws through a lowpass that opens on the attack, with late vibrato. */
function brass(o: Out, t: number, f: number, dur: number, gain = 0.14) {
  const { c, dest } = o;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(f * 1.2, t);
  lp.frequency.linearRampToValueAtTime(f * 6, t + 0.05);
  lp.frequency.exponentialRampToValueAtTime(f * 3.2, t + Math.min(0.3, dur));
  const g = c.createGain();
  env(g, t, gain * 0.65, dur + 0.18, 0.035, Math.max(0, dur - 0.05));
  lp.connect(g);
  g.connect(dest);
  g.connect(hall(o));
  const vib = c.createOscillator(); const vg = c.createGain();
  vib.frequency.value = 5.5;
  vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(dur > 0.4 ? f * 0.006 : 0, t + Math.min(0.5, dur));
  vib.connect(vg);
  for (const cents of [-8, 0, 8]) {
    const osc = c.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = cents;
    vg.connect(osc.frequency);
    osc.connect(lp); osc.start(t); osc.stop(t + dur + 0.25);
  }
  const sub = c.createOscillator(); sub.frequency.value = f / 2;
  const sg = c.createGain(); sg.gain.value = 0.35; sub.connect(sg).connect(lp);
  sub.start(t); sub.stop(t + dur + 0.25);
  vib.start(t); vib.stop(t + dur + 0.25);
}
const chord = (o: Out, t: number, notes: number[], dur: number, gain: number) =>
  notes.forEach((n) => brass(o, t, note(n), dur, gain / Math.sqrt(notes.length)));

function cymbal(o: Out, t: number, dur = 1.8, gain = 0.18) {
  noise(o, t, { dur, gain: gain * 0.65, filter: 'highpass', f0: 5500, attack: 0.004 });
  noise(o, t, { dur: dur * 0.7, gain: gain * 0.4, f0: 9000, q: 1.5, attack: 0.01 });
}
function timpani(o: Out, t: number, f: number, gain = 1) {
  tone(o, t, { f0: f * 1.15, f1: f, dur: 0.9, gain: 0.35 * gain, attack: 0.004 });
  tone(o, t, { f0: f * 1.5, f1: f * 1.45, dur: 0.4, gain: 0.12 * gain });
  noise(o, t, { dur: 0.15, gain: 0.25 * gain, filter: 'lowpass', f0: 400 });
}
function glock(o: Out, t: number, notes: number[]) {
  notes.forEach((n, i) => bell(o, t + i * 0.07, note(n), 0.07, 0.9));
}
function crowd(o: Out, t: number, dur: number, amount = 1) {
  noise(o, t, { dur, gain: 0.09 * amount, f0: 900, q: 0.6, attack: 0.3, hold: dur * 0.35 });
  noise(o, t + 0.1, { dur: dur * 0.9, gain: 0.07 * amount, f0: 2200, q: 1.2, attack: 0.35, hold: dur * 0.3 });
  for (let i = 0; i < 6 * amount; i++) {
    // scattered "woo!"s
    const at = t + 0.2 + Math.random() * dur * 0.6;
    const f = 500 + Math.random() * 500;
    tone(o, at, { type: 'triangle', f0: f, f1: f * 1.6, dur: 0.3, gain: 0.02, attack: 0.05, vib: [6, 12] });
  }
}

// ───────────── the kit ─────────────

const KIT = {
  // Core turn loop
  dice(o: Out, t: number, n = 1) {
    for (let i = 0; i < 9; i++) {
      const at = t + i * 0.045 + Math.random() * 0.02;
      noise(o, at, { dur: 0.04, gain: 0.12 + (i / 9) * 0.1, f0: 2200 + Math.random() * 1800, q: 6 });
      if (i % 3 === 0) wood(o, at, 1400 + Math.random() * 400, 0.06);
    }
    for (let k = 0; k < n; k++) wood(o, t + 0.46 + k * 0.08, 780 - k * 90, 0.35);
  },
  hop(o: Out, t: number, step = 0, back = false) {
    const f = 330 * Math.pow(2, (back ? -step : step) / 14);
    tone(o, t, { type: 'triangle', f0: f, f1: f * 1.9, dur: 0.09, gain: 0.16 });
    tone(o, t, { f0: f * 2, f1: f * 2.6, dur: 0.05, gain: 0.05 });
  },
  whoosh(o: Out, t: number) {
    noise(o, t, { dur: 0.32, gain: 0.22, f0: 500, f1: 3200, q: 1.5, attack: 0.12 });
  },
  trip(o: Out, t: number) {
    tone(o, t, { f0: 1500, f1: 260, dur: 0.38, gain: 0.13, vib: [11, 35], attack: 0.02 });
    tone(o, t + 0.4, { f0: 160, f1: 55, dur: 0.28, gain: 0.45 });
    noise(o, t + 0.4, { dur: 0.12, gain: 0.3, filter: 'lowpass', f0: 900 });
    for (let i = 0; i < 3; i++) bell(o, t + 0.55 + i * 0.09, 1800 + i * 300, 0.04, 0.2); // birdies
  },
  recover(o: Out, t: number) {
    tone(o, t, { f0: 180, f1: 720, dur: 0.32, gain: 0.2, vib: [22, 60] });
  },

  // Powers
  hiss(o: Out, t: number) {
    noise(o, t, { dur: 0.7, gain: 0.25, filter: 'highpass', f0: 3500, f1: 6000, attack: 0.02, hold: 0.25 });
    for (let i = 0; i < 6; i++) tone(o, t + 0.1 + i * 0.07, { f0: 900 + Math.random() * 900, f1: 2200, dur: 0.05, gain: 0.05 });
  },
  flame(o: Out, t: number) {
    noise(o, t, { dur: 0.55, gain: 0.35, filter: 'lowpass', f0: 400, f1: 2500, attack: 0.03 });
    for (let i = 0; i < 10; i++) noise(o, t + Math.random() * 0.5, { dur: 0.02, gain: 0.12, f0: 3000, q: 8 });
  },
  rocket(o: Out, t: number) {
    noise(o, t, { dur: 0.9, gain: 0.35, filter: 'lowpass', f0: 150, f1: 1800, attack: 0.08, hold: 0.3 });
    tone(o, t, { type: 'sawtooth', f0: 70, f1: 260, dur: 0.9, gain: 0.08, attack: 0.1 });
  },
  zwoop(o: Out, t: number) {
    tone(o, t, { f0: 260, f1: 1700, dur: 0.45, gain: 0.18, vib: [9, 40] });
    tone(o, t, { type: 'triangle', f0: 265, f1: 1720, dur: 0.45, gain: 0.08 });
    [76, 79, 83, 88].forEach((n, i) => bell(o, t + 0.25 + i * 0.06, note(n), 0.06, 0.35));
  },
  zip(o: Out, t: number) {
    noise(o, t, { dur: 0.3, gain: 0.25, f0: 1200, f1: 5000, q: 3 });
    tone(o, t, { type: 'sawtooth', f0: 300, f1: 1400, dur: 0.28, gain: 0.05 });
    wood(o, t + 0.32, 1300, 0.3); // hook catches
  },
  vacuum(o: Out, t: number) {
    tone(o, t, { type: 'sawtooth', f0: 90, f1: 140, dur: 0.9, gain: 0.08, attack: 0.15, hold: 0.4, vib: [30, 4] });
    noise(o, t, { dur: 0.9, gain: 0.22, f0: 600, f1: 2400, q: 2, attack: 0.2, hold: 0.3 });
    tone(o, t + 0.75, { f0: 500, f1: 1400, dur: 0.08, gain: 0.15 }); // thwop
  },
  magnet(o: Out, t: number) {
    tone(o, t, { type: 'square', f0: 110, dur: 0.6, gain: 0.05, attack: 0.05, hold: 0.3, vib: [14, 6] });
    tone(o, t, { f0: 220, f1: 660, dur: 0.6, gain: 0.12 });
    wood(o, t + 0.6, 500, 0.35);
  },
  pins(o: Out, t: number) {
    noise(o, t, { dur: 0.35, gain: 0.15, filter: 'lowpass', f0: 300, attack: 0.1 }); // ball roll
    for (let i = 0; i < 8; i++) wood(o, t + 0.32 + Math.random() * 0.2, 900 + Math.random() * 900, 0.18);
  },
  dominoes(o: Out, t: number) {
    let at = t;
    for (let i = 0; i < 7; i++) { wood(o, at, 1100 + i * 60, 0.22); at += 0.11 * Math.pow(0.85, i); }
  },
  splash(o: Out, t: number) {
    noise(o, t, { dur: 0.5, gain: 0.3, filter: 'lowpass', f0: 3000, f1: 400, attack: 0.01 });
    for (let i = 0; i < 4; i++) tone(o, t + 0.08 + i * 0.07, { f0: 500 + i * 150, f1: 1400 + i * 200, dur: 0.06, gain: 0.08 });
  },
  splat(o: Out, t: number) {
    noise(o, t, { dur: 0.25, gain: 0.45, filter: 'lowpass', f0: 1400, f1: 200 });
    tone(o, t, { f0: 220, f1: 70, dur: 0.2, gain: 0.25 });
  },
  drill(o: Out, t: number) {
    tone(o, t, { type: 'square', f0: 820, f1: 900, dur: 0.6, gain: 0.05, attack: 0.02, hold: 0.4, vib: [45, 60] });
    tone(o, t + 0.05, { type: 'sawtooth', f0: 1640, dur: 0.5, gain: 0.02, hold: 0.3 });
  },
  coin(o: Out, t: number) {
    bell(o, t, 1975, 0.14, 0.35);
    bell(o, t + 0.08, 2637, 0.14, 0.5);
  },
  kaching(o: Out, t: number) {
    wood(o, t, 600, 0.25);
    noise(o, t + 0.05, { dur: 0.15, gain: 0.15, f0: 5000, q: 2 });
    bell(o, t + 0.12, 2093, 0.18, 0.9);
    bell(o, t + 0.12, 2637, 0.1, 0.9);
  },
  gulp(o: Out, t: number) {
    tone(o, t, { f0: 420, f1: 140, dur: 0.18, gain: 0.28 });
    tone(o, t + 0.16, { f0: 260, f1: 90, dur: 0.14, gain: 0.2 });
  },
  scratch(o: Out, t: number) {
    noise(o, t, { dur: 0.18, gain: 0.3, f0: 600, f1: 3000, q: 4 });
    noise(o, t + 0.17, { dur: 0.22, gain: 0.3, f0: 3000, f1: 500, q: 4 });
    tone(o, t + 0.42, { type: 'square', f0: 120, dur: 0.12, gain: 0.08 });
  },
  gavel(o: Out, t: number) {
    for (let i = 0; i < 2; i++) {
      const at = t + i * 0.2;
      wood(o, at, 420, 0.5);
      tone(o, at, { f0: 140, f1: 70, dur: 0.18, gain: 0.3 });
    }
  },
  spin(o: Out, t: number) {
    tone(o, t, { type: 'triangle', f0: 200, f1: 900, dur: 0.55, gain: 0.14, vib: [26, 80] });
  },
  helium(o: Out, t: number) {
    tone(o, t, { f0: 500, f1: 1800, dur: 0.5, gain: 0.15, vib: [7, 30] });
    noise(o, t, { dur: 0.45, gain: 0.08, filter: 'highpass', f0: 4000, attack: 0.1 });
  },
  boing(o: Out, t: number) {
    tone(o, t, { f0: 120, f1: 600, dur: 0.45, gain: 0.25, vib: [18, 90] });
  },
  snore(o: Out, t: number) {
    tone(o, t, { type: 'sawtooth', f0: 90, f1: 70, dur: 0.5, gain: 0.07, attack: 0.15, vib: [28, 8] });
    tone(o, t + 0.55, { f0: 700, f1: 1600, dur: 0.2, gain: 0.12 }); // and… up!
  },
  siren(o: Out, t: number) {
    for (let i = 0; i < 4; i++) tone(o, t + i * 0.16, { type: 'square', f0: i % 2 ? 660 : 880, dur: 0.15, gain: 0.05, hold: 0.1 });
  },
  boom(o: Out, t: number) {
    tone(o, t, { f0: 120, f1: 35, dur: 0.6, gain: 0.55 });
    noise(o, t, { dur: 0.6, gain: 0.45, filter: 'lowpass', f0: 1200, f1: 120 });
  },
  sneak(o: Out, t: number) {
    [72, 69, 65, 72].forEach((n, i) => tone(o, t + i * 0.09, { type: 'triangle', f0: note(n), dur: 0.08, gain: 0.16 }));
  },
  mystic(o: Out, t: number) {
    [72, 76, 79, 83, 86].forEach((n, i) => bell(o, t + i * 0.07, note(n), 0.07, 0.6));
    tone(o, t, { f0: 220, dur: 0.8, gain: 0.06, attack: 0.2, vib: [5, 4] });
  },
  sparkle(o: Out, t: number) {
    [84, 88, 91, 96].forEach((n, i) => bell(o, t + i * 0.05, note(n), 0.05, 0.35));
  },

  // Map tiles
  slide(o: Out, t: number) {
    noise(o, t, { dur: 0.5, gain: 0.2, f0: 4500, f1: 2500, q: 3, attack: 0.04 });
    tone(o, t, { f0: 1800, f1: 2600, dur: 0.45, gain: 0.04 });
  },
  boost(o: Out, t: number) {
    tone(o, t, { type: 'square', f0: 220, f1: 880, dur: 0.4, gain: 0.07 });
    tone(o, t + 0.05, { type: 'square', f0: 330, f1: 1320, dur: 0.35, gain: 0.04 });
  },
  rails(o: Out, t: number) {
    for (let i = 0; i < 8; i++) wood(o, t + i * 0.075, i % 2 ? 380 : 520, 0.18);
    noise(o, t, { dur: 0.65, gain: 0.08, f0: 2500, q: 5, hold: 0.4 });
  },
  crunch(o: Out, t: number) {
    for (let i = 0; i < 6; i++) noise(o, t + i * 0.03, { dur: 0.06, gain: 0.25, filter: 'lowpass', f0: 1800 + Math.random() * 1000 });
  },
  squelch(o: Out, t: number) {
    tone(o, t, { f0: 160, f1: 380, dur: 0.22, gain: 0.25, vib: [35, 40] });
    noise(o, t, { dur: 0.25, gain: 0.15, filter: 'lowpass', f0: 700 });
  },
  snap(o: Out, t: number) {
    noise(o, t, { dur: 0.05, gain: 0.5, filter: 'highpass', f0: 2500 });
    tone(o, t, { type: 'square', f0: 2400, f1: 900, dur: 0.06, gain: 0.08 });
    bell(o, t + 0.02, 1400, 0.06, 0.4); // spring ring
  },
  eruption(o: Out, t: number) {
    for (let i = 0; i < 6; i++) tone(o, t + i * 0.06, { f0: 90 + Math.random() * 60, f1: 260, dur: 0.08, gain: 0.18 }); // bubbles
    noise(o, t + 0.35, { dur: 0.7, gain: 0.45, filter: 'lowpass', f0: 200, f1: 2500, attack: 0.05 });
  },
  portal(o: Out, t: number) {
    for (let i = 0; i < 3; i++) bell(o, t + i * 0.18, note(79 + i * 5), 0.09 * (1 - i * 0.25), 1.2);
    tone(o, t, { f0: 300, f1: 1200, dur: 0.6, gain: 0.08, vib: [6, 30] });
  },
  ding(o: Out, t: number) {
    wood(o, t, 300, 0.3); // spring
    bell(o, t + 0.12, 2350, 0.2, 1.0);
  },
  crackle(o: Out, t: number) {
    for (let i = 0; i < 12; i++) noise(o, t + Math.random() * 0.6, { dur: 0.025, gain: 0.15 + Math.random() * 0.1, f0: 2500 + Math.random() * 2500, q: 6 });
  },
  crack(o: Out, t: number) {
    noise(o, t, { dur: 0.12, gain: 0.45, filter: 'highpass', f0: 1800 });
    for (let i = 0; i < 4; i++) noise(o, t + 0.08 + i * 0.05, { dur: 0.05, gain: 0.2, f0: 3000 + i * 600, q: 5 });
  },
  wind(o: Out, t: number) {
    noise(o, t, { dur: 0.9, gain: 0.22, f0: 500, f1: 1500, q: 3, attack: 0.25, hold: 0.2 });
    noise(o, t + 0.1, { dur: 0.8, gain: 0.12, f0: 900, f1: 400, q: 6, attack: 0.3 });
  },
  zap(o: Out, t: number) {
    for (let i = 0; i < 5; i++) tone(o, t + i * 0.05, { type: 'sawtooth', f0: 1800 - i * 200, f1: 300, dur: 0.05, gain: 0.07 });
  },
  bloop(o: Out, t: number) {
    tone(o, t, { f0: 300, f1: 900, dur: 0.12, gain: 0.25 });
    tone(o, t + 0.1, { f0: 450, f1: 1300, dur: 0.1, gain: 0.15 });
  },
  creak(o: Out, t: number) {
    tone(o, t, { type: 'sawtooth', f0: 140, f1: 110, dur: 0.4, gain: 0.05, vib: [40, 10], attack: 0.05 });
    tone(o, t + 0.4, { f0: 600, f1: 90, dur: 0.35, gain: 0.2 }); // falling
  },
  whirr(o: Out, t: number) {
    tone(o, t, { type: 'sawtooth', f0: 80, f1: 300, dur: 0.6, gain: 0.07, attack: 0.1, vib: [50, 10] });
    noise(o, t, { dur: 0.6, gain: 0.12, f0: 900, f1: 2500, q: 2, attack: 0.1 });
  },
  rumble(o: Out, t: number) {
    noise(o, t, { dur: 0.6, gain: 0.35, filter: 'lowpass', f0: 250, attack: 0.05, hold: 0.2 });
  },
  sizzle(o: Out, t: number) {
    noise(o, t, { dur: 0.7, gain: 0.18, filter: 'highpass', f0: 5000, attack: 0.02, hold: 0.3 });
    for (let i = 0; i < 8; i++) noise(o, t + Math.random() * 0.6, { dur: 0.02, gain: 0.12, f0: 4000, q: 5 });
  },
  sneeze(o: Out, t: number) {
    tone(o, t, { f0: 500, f1: 900, dur: 0.3, gain: 0.08, attack: 0.25 }); // ah-ah…
    noise(o, t + 0.32, { dur: 0.25, gain: 0.45, f0: 2500, q: 0.8 }); // CHOO
  },
  point(o: Out, t: number) {
    [76, 83].forEach((n, i) => bell(o, t + i * 0.09, note(n), 0.14, 0.5));
  },

  // Flow & UI
  draftPick(o: Out, t: number) {
    noise(o, t, { dur: 0.12, gain: 0.2, f0: 2500, f1: 6000, q: 1.2 });
    wood(o, t + 0.1, 1600, 0.15);
    [72, 79].forEach((n, i) => bell(o, t + 0.16 + i * 0.08, note(n), 0.12, 0.5));
  },
  chosen(o: Out, t: number) {
    [67, 72, 76].forEach((n, i) => bell(o, t + i * 0.07, note(n), 0.1, 0.5));
  },
  vote(o: Out, t: number) {
    tone(o, t, { type: 'triangle', f0: 500, f1: 1000, dur: 0.08, gain: 0.2 });
  },
  yourTurn(o: Out, t: number) {
    bell(o, t, note(79), 0.13, 0.5);
    bell(o, t + 0.12, note(84), 0.13, 0.7);
  },
  countdown(o: Out, t: number) {
    [0, 1, 2].forEach((i) => tone(o, t + i * 0.32, { type: 'square', f0: note(69 + i * 5), dur: 0.14, gain: 0.08, hold: 0.08 }));
    const go = t + 0.96;
    [58, 62, 65, 70].forEach((n) => {
      tone(o, go, { type: 'sawtooth', f0: note(n) * 0.97, f1: note(n), dur: 0.75, gain: 0.07, attack: 0.03, hold: 0.45 });
      tone(o, go, { type: 'square', f0: note(n), dur: 0.75, gain: 0.03, attack: 0.03, hold: 0.45, detune: 8 });
    });
  },
  finish(o: Out, t: number, first = true) {
    // Confetti pop + crowd, then a warm brass "ta-DA!" (1st) or a single bright chord (2nd).
    noise(o, t, { dur: 0.08, gain: 0.3, filter: 'lowpass', f0: 1600 });
    for (let i = 0; i < 16; i++) noise(o, t + 0.04 + Math.random() * 0.7, { dur: 0.025, gain: 0.05, f0: 5000 + Math.random() * 3000, q: 6 });
    crowd(o, t + 0.05, first ? 2.2 : 1.6, first ? 1 : 0.7);
    if (first) {
      chord(o, t + 0.12, [55, 59, 62], 0.16, 0.16); // G major pickup
      chord(o, t + 0.3, [48, 60, 64, 67, 72], 1.3, 0.2); // C major, held
      timpani(o, t + 0.3, note(36));
      cymbal(o, t + 0.3, 1.8, 0.16);
      glock(o, t + 0.45, [84, 88, 91, 96]);
    } else {
      chord(o, t + 0.12, [53, 60, 65, 69], 0.9, 0.16); // F major: bright, a notch less triumphant
      glock(o, t + 0.25, [81, 84, 89]);
    }
  },
  fanfare(o: Out, t: number) {
    // Brass fanfare: triplet pickup → C, up to a held C-major chord with timpani, cymbal and glockenspiel.
    const line: [number, number, number][] = [[67, 0, 0.11], [67, 0.12, 0.11], [67, 0.24, 0.11], [72, 0.38, 0.4], [76, 0.82, 0.16], [79, 1.0, 1.4]];
    for (const [n, at, d] of line) brass(o, t + at, note(n), d, 0.16);
    chord(o, t + 0.38, [48, 55, 60], 0.42, 0.12);
    timpani(o, t + 0.38, note(36));
    chord(o, t + 1.0, [48, 52, 55, 60, 64], 1.5, 0.14);
    timpani(o, t + 1.0, note(36));
    timpani(o, t + 1.12, note(43), 0.6);
    cymbal(o, t + 1.0, 2.2, 0.2);
    glock(o, t + 1.1, [84, 88, 91, 96, 100]);
    crowd(o, t + 0.9, 2.2, 0.8);
  },
} satisfies Record<string, (o: Out, t: number, ...a: never[]) => void>;

export type Sound = keyof typeof KIT;

const devLog: string[] = [];
export function play(name: Sound, delay = 0, ...args: unknown[]) {
  const o = sfxOut();
  if (!o) return;
  if (import.meta.env.DEV) devLog.push(name);
  (KIT[name] as (o: Out, t: number, ...a: unknown[]) => void)(o, o.c.currentTime + 0.01 + delay, ...args);
}

// ───────────── what plays when ─────────────

const POWER: Record<RacerId, Sound> = {
  shelby: 'spin', fizz: 'hiss', floss: 'drill', turbo: 'rocket', merlin: 'zwoop', clawd: 'splat', pico: 'flame',
  coo: 'kaching', strike: 'pins', pop: 'helium', espresso: 'hiss', ink: 'mystic', barnaby: 'snore', digby: 'magnet',
  clover: 'sparkle', stretch: 'boing', quax: 'splash', pins: 'rumble', beats: 'scratch', cam: 'zwoop',
  cheeks: 'gulp', bling: 'coin', patch: 'siren', baron: 'boom', swindle: 'sneak', bookie: 'kaching',
  gavel: 'gavel', billy: 'zip', hoover: 'vacuum', domino: 'dominoes',
};

const ITEM: Record<ItemId, Sound> = {
  skates: 'boost', peel: 'squelch', firework: 'boom', storm: 'zap', shield: 'bloop', wand: 'zwoop', ghost: 'sneak', jetpack: 'rocket',
};

const TILE: Partial<Record<TileKind, Sound>> = {
  mystery: 'sparkle',
  // slippery / boost
  ice: 'slide', butter: 'slide', moonDust: 'slide', thruster: 'boost', solar: 'boost', jetStream: 'boost', bounce: 'boing',
  turtle: 'boost', fan: 'whirr', arrow: 'boost',
  // rides
  minecart: 'rails', conveyor: 'rails', skiLift: 'rails', zipLine: 'zip',
  // sticky / slow
  snow: 'crunch', scree: 'crunch', ash: 'crunch', sugarCube: 'crunch', obsidian: 'crunch', kelp: 'squelch', honey: 'squelch', gravity: 'magnet',
  // traps
  mousetrap: 'snap', clam: 'snap', pie: 'splat', lava: 'eruption', geyser: 'eruption', steam: 'sizzle', stovetop: 'sizzle',
  thinIce: 'crack', blizzard: 'wind', airlock: 'whoosh', tractor: 'zwoop', whirlpool: 'splash', jellyfish: 'zap',
  trapdoor: 'creak', rollingPin: 'rumble', pepper: 'sneeze', snowball: 'rumble', stalactite: 'crack', bridge: 'creak', crater: 'boom',
  // utilities
  wormhole: 'portal', mirror: 'portal', toaster: 'ding', campfire: 'crackle', blender: 'whirr', bubble: 'bloop', funhouse: 'boing',
  star: 'point', starShard: 'point', goldVein: 'coin', chest: 'coin', prize: 'kaching', ticket: 'coin', toll: 'kaching',
};

/** Smoothstep inverse: when an ease-in-out walk reaches fraction p of its path. */
function easeTime(p: number) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    const v = m < 0.5 ? 2 * m * m : 1 - Math.pow(-2 * m + 2, 2) / 2;
    if (v < p) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

function tileSound(f: Frame): Sound | null {
  if (f.fx || f.dice) return null;
  const kinds = new Set<TileKind>(Object.values(f.tiles).map((t) => t.kind));
  for (const k of kinds) {
    const info = TILE_INFO[k];
    if (f.text.startsWith(info.emoji) || f.text.includes(info.name)) return TILE[k] ?? (info.pool === 'trap' ? 'splat' : info.pool === 'utility' ? 'sparkle' : 'crunch');
  }
  return null;
}

/** Sounds for one replayed frame, compared with the one before it. */
export function frameSounds(prev: Frame | null, f: Frame) {
  if (!sfxOut()) return;
  if (f.dice) play('dice', 0, f.dice.values.length);
  if (f.fx) play(f.fx.item ? ITEM[f.fx.item] : f.fx.trait ? 'sparkle' : POWER[f.fx.ability] ?? 'sparkle');
  const tile = tileSound(f);
  if (tile) play(tile);

  if (!prev) return;
  let movers = 0;
  let passed = false;
  for (const r of f.racers) {
    const p = prev.racers.find((x) => x.id === r.id);
    if (!p) continue;
    const delta = r.pos - p.pos;
    if (delta !== 0 && movers < 3) {
      // One hop per space, timed to the token's ease-in-out walk; pitch climbs as it goes.
      const steps = Math.min(Math.abs(delta), 12);
      const dur = (steps * STEP_MS) / 1000;
      for (let k = 1; k <= steps; k++) play('hop', easeTime(k / steps) * dur - 0.03 + movers * 0.012, k - 1 + movers, delta < 0);
      movers++;
      if (delta > 0 && !passed) {
        passed = f.racers.some((o) => {
          const op = prev.racers.find((x) => x.id === o.id);
          return o.id !== r.id && op && op.pos === o.pos && p.pos < o.pos && r.pos > o.pos;
        });
        if (passed) play('whoosh', dur * 0.5);
      }
    }
    if (r.tripped && !p.tripped) play('trip', 0.05);
    if (!r.tripped && p.tripped) play('recover');
    if (r.place && !p.place) play('finish', 0.1, r.place === 1);
  }
}

/** Sounds for a new state as it arrives (before any race replay): draft picks, votes, race start. */
export function stateSounds(prev: GameState | null, s: GameState, you: string | null) {
  if (!prev || prev.code !== s.code || !sfxOut()) return;
  const held = (g: GameState) => g.players.reduce((n, p) => n + p.hand.length, 0);
  if (s.phase === 'draft' && held(s) > held(prev)) play('draftPick');
  if (s.vote && prev.vote) {
    const n = (g: GameState) => Object.values(g.vote!.votes).filter(Boolean).length;
    if (n(s) > n(prev)) play('vote');
  }
  if (you && s.choices[you] && s.choices[you] !== prev.choices[you] && s.phase === 'choose') play('chosen');
  if (s.race && (!prev.race || prev.race.num !== s.race.num)) play('countdown', 0.45);
}

/** Sounds once a state's replay has finished: results, game over, your turn. */
export function afterSounds(prev: GameState | null, s: GameState, you: string | null) {
  if (!prev || prev.code !== s.code || !sfxOut()) return;
  turnSound(prev, s, you);
  if (s.phase === 'raceEnd' && prev.phase !== 'raceEnd') play('fanfare', 0.3);
  if (s.phase === 'gameOver' && prev.phase !== 'gameOver') { play('fanfare', 0.2); play('finish', 1.6, true); }
}

/** Ping when it becomes your move. */
function turnSound(prev: GameState | null, s: GameState, you: string | null) {
  const p = s.race?.pending;
  const was = prev?.race?.pending;
  if (!you || !p || p.owner !== you) return;
  if (was && was.owner === you && prev?.race?.turnNo === s.race?.turnNo) return;
  play('yourTurn');
}

if (import.meta.env.DEV) Object.assign(window, { __sfx: play, __sfxLog: devLog });
