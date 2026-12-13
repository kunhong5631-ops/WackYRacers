import { io } from 'socket.io-client';
import { useSyncExternalStore } from 'react';
import { frameDuration, type Action, type Frame, type GameState, type HostCommand } from '../shared/types';
import { afterSounds, frameSounds, stateSounds } from './sounds';

interface Packet { state: GameState; you: string | null; frames: Frame[] }

export interface View {
  connected: boolean;
  state: GameState | null;
  you: string | null;
  /** While a turn is replaying, this frame overrides racer positions. */
  frame: Frame | null;
  animating: boolean;
  /** Most recent narration line + dice, kept after playback ends. */
  banner: Frame | null;
  diceKey: number;
  /** Last dice rolled; stays on screen until the next roll. */
  dice: Frame['dice'] | null;
  toast: { id: number; text: string } | null;
  /** The last power effect to show in the middle of the board. */
  fx: (NonNullable<Frame['fx']> & { key: number }) | null;
  /** Bumps when a race starts, to show the 3-2-1-GO countdown. */
  countdown: number;
}

const SECRET_KEY = 'wr.secret';
const ROOM_KEY = 'wr.room';
const NAME_KEY = 'wr.name';

export const secret = (() => {
  // Per tab, so two tabs in one browser can be two different players; survives refreshes.
  let s = sessionStorage.getItem(SECRET_KEY);
  if (!s) {
    s = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(SECRET_KEY, s);
  }
  return s;
})();

export const savedName = () => localStorage.getItem(NAME_KEY) ?? '';

let view: View = {
  connected: false, state: null, you: null, frame: null, animating: false, banner: null, diceKey: 0, dice: null, toast: null, fx: null, countdown: 0,
};
const listeners = new Set<() => void>();
function set(patch: Partial<View>) {
  view = { ...view, ...patch };
  listeners.forEach((l) => l());
}

export function useView(): View {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => view,
  );
}

const socket = io({ transports: ['websocket', 'polling'] });

socket.on('connect', () => {
  set({ connected: true });
  // Rejoin automatically only if this tab was already in a room (refresh / dropped connection).
  // Invite links just pre-fill the code on the home screen.
  const code = sessionStorage.getItem(ROOM_KEY);
  const name = savedName();
  if (code && name) socket.emit('join', { code, name, secret });
});
socket.on('disconnect', () => set({ connected: false }));

let toastId = 0;
export function toast(text: string) {
  const id = ++toastId;
  set({ toast: { id, text } });
  setTimeout(() => { if (view.toast?.id === id) set({ toast: null }); }, 3500);
}
socket.on('oops', (msg: string) => toast(msg));
socket.on('left', () => {
  sessionStorage.removeItem(ROOM_KEY);
  queue.length = 0;
  set({ state: null, you: null, frame: null, banner: null, animating: false });
  history.replaceState(null, '', location.pathname);
});

// ── playback ──
const queue: Packet[] = [];
let playing = false;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let fxSeq = 0;

socket.on('state', (p: Packet) => {
  sessionStorage.setItem(ROOM_KEY, p.state.code);
  if (new URLSearchParams(location.search).get('room') !== p.state.code) {
    history.replaceState(null, '', `?room=${p.state.code}`);
  }
  queue.push(p);
  if (!playing) void pump();
});

async function pump() {
  playing = true;
  while (queue.length) {
    const p = queue.shift()!;
    const before = view.state;
    const live = queue.length === 0 && !document.hidden;
    if (live) stateSounds(before, p.state, p.you);
    if (p.state.race && before?.race?.num !== p.state.race.num) {
      // A new race: drop the last race's power effect, banner and dice so they don't replay on the new board.
      set({ fx: null, banner: null, dice: null, frame: null, ...(before && before.code === p.state.code ? { countdown: view.countdown + 1 } : {}) });
    }
    if (p.frames.length && p.state.race) {
      set({ state: p.state, you: p.you, animating: true });
      let prev: Frame | null = view.frame ?? view.banner;
      for (const f of p.frames) {
        // Catch up quickly if several updates piled up (e.g. after a reconnect).
        const speed = queue.length > 1 || document.hidden ? 6 : 1;
        set({
          frame: f, banner: f,
          ...(f.dice ? { dice: f.dice, diceKey: view.diceKey + 1 } : {}),
          ...(f.fx && speed === 1 ? { fx: { ...f.fx, key: ++fxSeq } } : {}),
        });
        if (speed === 1) frameSounds(prev, f);
        await sleep(frameDuration(prev, f) / speed);
        prev = f;
      }
      set({ frame: null, animating: false });
    } else {
      set({ state: p.state, you: p.you });
    }
    if (live) afterSounds(before, p.state, p.you);
  }
  playing = false;
}

// ── commands ──
export const net = {
  create(name: string) {
    localStorage.setItem(NAME_KEY, name);
    socket.emit('create', { name, secret });
  },
  join(code: string, name: string) {
    localStorage.setItem(NAME_KEY, name);
    socket.emit('join', { code: code.toUpperCase().trim(), name, secret });
  },
  leave() { socket.emit('leave'); },
  act(a: Action) { socket.emit('action', a); },
  host(c: HostCommand) { socket.emit('host', c); },
};
