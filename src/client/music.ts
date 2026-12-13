import { useSyncExternalStore } from 'react';

/**
 * Background music. Each map has a 30-second loop in /music/<mapId>.mp3; every other screen plays
 * /music/menu.mp3 (drop that file in when it's ready; until then those screens stay quiet).
 * Web Audio is used instead of <audio> so loops repeat with no gap, and tracks crossfade.
 */

const FADE_IN = 0.9;
/**
 * Sound effects volume at the default slider position (halfway): turn this down (or up) to change
 * how loud every effect is. The volume slider then scales it, like the music: full slider = double,
 * slider at 0 (or muted) = silent.
 */
const SFX_VOLUME = 0.55;
const sfxLevel = () => (settings.muted ? 0 : SFX_VOLUME * (settings.volume / DEFAULT_VOLUME));
/** How loud a track plays relative to the volume slider: map music sits under the race effects. */
const LEVEL = (name: string) => (name === 'menu' ? 1 : 0.35);
const FADE_OUT = 0.6;
const KEY = 'wr.music';
const DEFAULT_VOLUME = 0.5;

type Settings = { volume: number; muted: boolean; sfx: boolean };
let settings: Settings = (() => {
  try { return { volume: DEFAULT_VOLUME, muted: false, sfx: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; }
  catch { return { volume: DEFAULT_VOLUME, muted: false, sfx: true }; }
})();
const listeners = new Set<() => void>();

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let wanted: string | null = null;
let playing: { name: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = settings.muted ? 0 : settings.volume;
    master.connect(ctx.destination);
  }
  return ctx;
}

function load(name: string) {
  let p = buffers.get(name);
  if (!p) {
    p = fetch(`/music/${name}.mp3`)
      .then((r) => (r.ok && !(r.headers.get('content-type') ?? '').includes('text/html') ? r.arrayBuffer() : null))
      .then((b) => (b ? audio().decodeAudioData(b) : null))
      .catch(() => null);
    buffers.set(name, p);
  }
  return p;
}

function stopCurrent() {
  if (!playing || !ctx) return;
  const { src, gain } = playing;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.linearRampToValueAtTime(0, t + FADE_OUT);
  src.stop(t + FADE_OUT + 0.05);
  playing = null;
}

async function sync() {
  const name = wanted;
  if (playing?.name === name) return;
  if (!name) { stopCurrent(); return; }
  const c = audio();
  // Browsers only allow sound after the player has clicked something; the unlock listener retries.
  if (c.state !== 'running') { try { await c.resume(); } catch { /* not allowed yet */ } }
  if (c.state !== 'running') return;
  const buf = await load(name);
  if (wanted !== name || playing?.name === name) return;
  stopCurrent();
  if (!buf) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  // Skip the first and last few milliseconds: the cut points can click.
  src.loopStart = Math.min(0.05, buf.duration / 4);
  src.loopEnd = Math.max(src.loopStart + 0.1, buf.duration - 0.03);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, c.currentTime);
  gain.gain.linearRampToValueAtTime(LEVEL(name), c.currentTime + FADE_IN);
  src.connect(gain).connect(master!);
  src.start(0, src.loopStart);
  playing = { name, src, gain };
}

let sfxGain: GainNode | null = null;
let sfxTail: AudioNode | null = null;
/** Where sound effects go; null while effects are off or the browser hasn't allowed sound yet. */
export function sfxOut(): { c: AudioContext; dest: AudioNode } | null {
  if (!settings.sfx || !ctx || ctx.state !== 'running') return null;
  if (!sfxGain) {
    sfxGain = ctx.createGain();
    sfxGain.gain.value = sfxLevel();
    // Compress then add makeup gain, so effects punch through the music without clipping when they stack.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.12;
    const makeup = ctx.createGain();
    makeup.gain.value = 1.6;
    // Final brick-wall limiter: big pile-ups (finish + boom + dice) stay just under full scale.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.08;
    sfxGain.connect(comp).connect(makeup).connect(limit).connect(ctx.destination);
    sfxTail = limit;
  }
  return { c: ctx, dest: sfxGain };
}

// Start (or retry) as soon as the player interacts with the page.
const unlock = () => { void sync(); };
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

export const music = {
  /** Which track should be playing; null for silence. */
  play(name: string | null) {
    wanted = name;
    if (name) void load(name);
    void sync();
  },
  setVolume(volume: number) { update({ volume: Math.max(0, Math.min(1, volume)), muted: volume === 0 ? true : false }); },
  toggleSfx() { update({ sfx: !settings.sfx }); },
  toggleMute() { update({ muted: !settings.muted, volume: settings.muted && settings.volume === 0 ? 0.5 : settings.volume }); },
};

function update(next: Partial<Settings>) {
  settings = { ...settings, ...next };
  localStorage.setItem(KEY, JSON.stringify(settings));
  if (master && ctx) master.gain.setTargetAtTime(settings.muted ? 0 : settings.volume, ctx.currentTime, 0.05);
  if (sfxGain && ctx) sfxGain.gain.setTargetAtTime(sfxLevel(), ctx.currentTime, 0.05);
  listeners.forEach((l) => l());
}

export function useMusicSettings() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => settings,
  );
}

if (import.meta.env.DEV) {
  (window as unknown as { __music: unknown }).__music = () => ({ wanted, playing: playing?.name ?? null, state: ctx?.state ?? 'none', settings, nodes: { ctx, master, sfx: sfxTail, sfxGain } });
}
