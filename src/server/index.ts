import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { addPlayer, applyAction, createGame, endVote, GameError, resetToLobby, startGame, viewFor } from '../shared/engine';
import { botAction, botName } from '../shared/bots';
import {
  framesDuration, MAX_PLAYERS, MAX_PLAYERS_BASE, MIN_PLAYERS,
  type Action, type Frame, type GameState, type HostCommand,
} from '../shared/types';

// In dev (--dev) always use 3001 so Vite can proxy to it; in production honour $PORT.
const PORT = process.argv.includes("--dev") ? 3001 : Number(process.env.PORT ?? 3001);
const rng = Math.random;

interface Room {
  state: GameState;
  /** secret -> public player id (secrets never leave the server). */
  secrets: Map<string, string>;
  /** socket id -> player id (or null for spectators). */
  sockets: Map<string, string | null>;
  busyUntil: number;
  timer: NodeJS.Timeout | null;
  lastActive: number;
}

const rooms = new Map<string, Room>();

function newCode(): string {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += letters[Math.floor(rng() * letters.length)];
    if (!rooms.has(c)) return c;
  }
}

const newId = () => Math.random().toString(36).slice(2, 10);
const cleanName = (n: unknown) =>
  String(n ?? '').replace(/[^\p{L}\p{N} _.'!-]/gu, '').trim().slice(0, 16) || 'Racer';

const app = express();
const http = createServer(app);
const io = new Server(http, { cors: { origin: '*' } });

app.get('/health', (_req, res) => { res.json({ ok: true, rooms: rooms.size }); });

// Serve the built client in production.
const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = [path.join(here, 'public'), path.join(here, '../../dist/public')].find(existsSync);
if (publicDir) {
  app.use(express.static(publicDir, { maxAge: '1h', index: false }));
  app.get(/^(?!\/socket\.io).*/, (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));
}

function broadcast(room: Room, frames: Frame[] = []) {
  room.lastActive = Date.now();
  const dur = framesDuration(frames);
  room.busyUntil = Math.max(room.busyUntil, Date.now()) + dur;
  for (const [sid, pid] of room.sockets) {
    io.to(sid).emit('state', { state: viewFor(room.state, pid), you: pid, frames });
  }
  scheduleBots(room);
}

/** Let bots (and humans who dropped out) take their turns once animations finish. */
function scheduleBots(room: Room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
  const s = room.state;
  const actors = s.players.filter((p) => {
    if (!botAction(s, p.id, () => 0.5)) return false;
    return p.isBot || !p.connected;
  });
  if (!actors.length) return;
  const anyBot = actors.some((p) => p.isBot);
  const wait = Math.max(0, room.busyUntil - Date.now()) + (anyBot ? 1300 : 10000);
  room.timer = setTimeout(() => {
    room.timer = null;
    const p = actors[0];
    const fresh = room.state.players.find((x) => x.id === p.id);
    if (!fresh || (!fresh.isBot && fresh.connected)) return scheduleBots(room);
    const a = botAction(room.state, p.id, rng);
    if (!a) return scheduleBots(room);
    try {
      const frames = applyAction(room.state, p.id, a, rng);
      broadcast(room, frames);
    } catch (e) {
      console.error('bot error', e);
    }
  }, wait);
}

function roomOf(socket: Socket): Room | null {
  const code = socket.data.room as string | undefined;
  return code ? rooms.get(code) ?? null : null;
}

function leaveCurrent(socket: Socket) {
  const room = roomOf(socket);
  if (!room) return;
  const pid = room.sockets.get(socket.id);
  room.sockets.delete(socket.id);
  socket.leave(room.state.code);
  socket.data.room = undefined;
  if (pid) {
    const stillHere = [...room.sockets.values()].includes(pid);
    const p = room.state.players.find((x) => x.id === pid);
    if (p && !stillHere) {
      if (room.state.phase === 'lobby') {
        room.state.players = room.state.players.filter((x) => x.id !== pid);
        for (const [sec, id] of room.secrets) if (id === pid) room.secrets.delete(sec);
        if (room.state.hostId === pid) {
          const next = room.state.players.find((x) => !x.isBot);
          if (next) room.state.hostId = next.id;
        }
      } else {
        p.connected = false;
      }
    }
  }
  broadcast(room);
}

function seat(socket: Socket, room: Room, secret: string, name: string) {
  let pid = room.secrets.get(secret) ?? null;
  const s = room.state;
  if (pid && s.players.some((p) => p.id === pid)) {
    const p = s.players.find((x) => x.id === pid)!;
    p.connected = true;
    if (s.phase === 'lobby') p.name = name;
  } else if (s.phase === 'lobby' && s.players.length < MAX_PLAYERS) {
    pid = newId();
    room.secrets.set(secret, pid);
    addPlayer(s, { id: pid, name });
  } else {
    pid = null; // spectator
  }
  room.sockets.set(socket.id, pid);
  socket.data.room = s.code;
  socket.join(s.code);
  return pid;
}

io.on('connection', (socket) => {
  const fail = (msg: string) => socket.emit('oops', msg);

  socket.on('create', ({ name, secret }: { name: string; secret: string }) => {
    leaveCurrent(socket);
    const code = newCode();
    const pid = newId();
    const nm = cleanName(name);
    const room: Room = {
      state: createGame(code, { id: pid, name: nm }),
      secrets: new Map([[String(secret), pid]]),
      sockets: new Map(),
      busyUntil: 0,
      timer: null,
      lastActive: Date.now(),
    };
    rooms.set(code, room);
    room.sockets.set(socket.id, pid);
    socket.data.room = code;
    socket.join(code);
    broadcast(room);
  });

  socket.on('join', ({ code, name, secret }: { code: string; name: string; secret: string }) => {
    const room = rooms.get(String(code ?? '').toUpperCase().trim());
    if (!room) return fail('No race with that code. Check the letters and try again!');
    if (roomOf(socket) !== room) leaveCurrent(socket);
    const pid = seat(socket, room, String(secret), cleanName(name));
    if (!pid) socket.emit('oops', room.state.phase === 'lobby' ? 'That race is full, so you are watching as a spectator.' : 'Race already started, so you are watching as a spectator.');
    broadcast(room);
  });

  socket.on('leave', () => {
    const room = roomOf(socket);
    if (room) {
      const pid = room.sockets.get(socket.id);
      // Explicit leave during a game: hand the seat to a bot so the race can go on.
      if (pid && room.state.phase !== 'lobby') {
        const p = room.state.players.find((x) => x.id === pid);
        if (p) { p.isBot = true; p.name = `${p.name} (bot)`; }
        for (const [sec, id] of room.secrets) if (id === pid) room.secrets.delete(sec);
      }
    }
    leaveCurrent(socket);
    socket.emit('left');
  });

  socket.on('action', (a: Action) => {
    const room = roomOf(socket);
    const pid = room?.sockets.get(socket.id);
    if (!room || !pid) return fail('You are not seated in a race.');
    try {
      const frames = applyAction(room.state, pid, a, rng);
      broadcast(room, frames);
    } catch (e) {
      if (e instanceof GameError) fail(e.message);
      else { console.error(e); fail('Something went sideways. Try again.'); }
    }
  });

  socket.on('host', (c: HostCommand) => {
    const room = roomOf(socket);
    const pid = room?.sockets.get(socket.id);
    if (!room || !pid) return;
    const s = room.state;
    if (s.hostId !== pid) return fail('Only the host can do that.');
    switch (c.type) {
      case 'addBot':
        if (s.phase !== 'lobby' || s.players.length >= MAX_PLAYERS) return fail('No free seats.');
        addPlayer(s, { id: newId(), name: botName(s.players.map((p) => p.name)), isBot: true });
        return broadcast(room);
      case 'removePlayer': {
        if (s.phase !== 'lobby' || c.playerId === s.hostId) return;
        s.players = s.players.filter((p) => p.id !== c.playerId);
        for (const [sid, id] of room.sockets) if (id === c.playerId) {
          room.sockets.set(sid, null);
          io.to(sid).emit('oops', 'The host removed you from the seat. You are now spectating.');
        }
        for (const [sec, id] of room.secrets) if (id === c.playerId) room.secrets.delete(sec);
        return broadcast(room);
      }
      case 'endVote':
        if (s.phase !== 'vote') return;
        return broadcast(room, endVote(s, rng));
      case 'setExpansion':
        if (s.phase !== 'lobby') return;
        s.expansion = !!c.on;
        return broadcast(room);
      case 'start':
        if (s.phase !== 'lobby') return;
        if (s.players.length < MIN_PLAYERS) return fail(`Need at least ${MIN_PLAYERS} racers. Add a bot!`);
        if (!s.expansion && s.players.length > MAX_PLAYERS_BASE) {
          return fail(`The base 20 racers only support ${MAX_PLAYERS_BASE} players. Turn on the expansion!`);
        }
        return broadcast(room, startGame(s, rng));
      case 'playAgain':
        if (s.phase !== 'gameOver') return;
        s.players = s.players.filter((p) => p.isBot || p.connected);
        resetToLobby(s);
        return broadcast(room);
    }
  });

  socket.on('disconnect', () => leaveCurrent(socket));
});

// Tidy up abandoned rooms.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.sockets.size === 0 && now - room.lastActive > 30 * 60_000) {
      if (room.timer) clearTimeout(room.timer);
      rooms.delete(code);
    }
  }
}, 5 * 60_000);

http.listen(PORT, () => {
  console.log(`🏁 Wacky Racers server on http://localhost:${PORT}${publicDir ? '' : ' (API only: run Vite for the client)'}`);
});
