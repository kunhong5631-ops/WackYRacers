import { RACERS, RACER_BY_ID, type RacerId } from './racers';
import {
  MAPS, MAP_BY_ID, TILE_INFO, cellKey, cellsAhead, cellsBehind, generateTiles, locOfKey, maskTiles, raceTitle, stepBack, stepFwd,
  type Lane, type Loc, type MapDef, type Tile, type TileKind, type VoteChoice,
} from './maps';
import { ITEMS, MAX_ITEMS, randomItem } from './items';
import {
  goldFor, silverFor, teamSize, SEAT_COLORS,
  type Action, type Frame, type GameState, type ItemOffer, type Pending, type Player, type PowerOffer,
  type RaceRacer, type RaceState, type Tone,
} from './types';

export type Rng = () => number;

export class GameError extends Error {}

type ChoiceTile = 'stovetop' | 'prize' | 'toll';

interface Ctx {
  s: GameState;
  frames: Frame[];
  rng: Rng;
  depth: number;
  /** The racer whose own main move is resolving (they get to make tile decisions). */
  mainMover: RaceRacer | null;
  deferred: { racer: RaceRacer; key: string; tile: ChoiceTile } | null;
  /** Strike's power is on for this main move. */
  striker: RaceRacer | null;
  /** Domino's power is on for this main move. */
  domino: RaceRacer | null;
  /** Tiles already triggered this action, as racer@cell: each fires once per racer per action. */
  fired: Set<string>;
}

type TurnPending = Extract<Pending, { kind: 'turn' }>;
type RollAction = Extract<Action, { type: 'roll' }>;

const nameOf = (id: RacerId) => RACER_BY_ID[id].name;
const d6 = (rng: Rng) => 1 + Math.floor(rng() * 6);
const newCtx = (s: GameState, rng: Rng): Ctx => ({ s, frames: [], rng, depth: 0, mainMover: null, deferred: null, striker: null, domino: null, fired: new Set() });

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ───────────────────────────── setup ─────────────────────────────

export function createGame(code: string, host: { id: string; name: string; isBot?: boolean }): GameState {
  const s: GameState = {
    code,
    phase: 'lobby',
    hostId: host.id,
    players: [],
    draft: null,
    choices: {},
    raceNum: 0,
    races: 4,
    race: null,
    results: [],
    log: [],
    startSeat: 0,
    deck: [],
    logSeq: 0,
    expansion: true,
    vote: null,
    map: 'classic',
    nextTiles: null,
  };
  addPlayer(s, host);
  return s;
}

export function addPlayer(s: GameState, p: { id: string; name: string; isBot?: boolean }): Player {
  const used = new Set(s.players.map((x) => x.color));
  const color = SEAT_COLORS.find((c) => !used.has(c)) ?? SEAT_COLORS[0];
  const player: Player = {
    id: p.id, name: p.name, isBot: !!p.isBot, connected: true, color,
    hand: [], used: [], score: 0, chips: [],
  };
  s.players.push(player);
  return player;
}

export function resetToLobby(s: GameState) {
  s.phase = 'lobby';
  s.draft = null;
  s.choices = {};
  s.raceNum = 0;
  s.race = null;
  s.results = [];
  s.deck = [];
  s.vote = null;
  s.nextTiles = null;
  for (const p of s.players) {
    p.hand = []; p.used = []; p.score = 0; p.chips = [];
  }
}

/** Host pressed Start: the human players vote on the map first. */
export function startGame(s: GameState, rng: Rng): Frame[] {
  const ctx = newCtx(s, rng);
  s.deck = shuffle(RACERS.filter((r) => s.expansion || !r.expansion).map((r) => r.id), rng);
  s.raceNum = 0;
  s.races = teamSize(s.players.length);
  s.results = [];
  const voters = s.players.filter((p) => !p.isBot);
  s.vote = { votes: Object.fromEntries(voters.map((p) => [p.id, null])), winner: null, tally: {} };
  s.phase = 'vote';
  log(ctx, '🗺️ Vote for the map!', 'big');
  return ctx.frames;
}

/** Close the vote now (host button), counting the votes so far. */
export function endVote(s: GameState, rng: Rng): Frame[] {
  const ctx = newCtx(s, rng);
  if (s.phase !== 'vote') throw new GameError('No vote is open.');
  resolveVote(ctx);
  return ctx.frames;
}

function resolveVote(ctx: Ctx) {
  const { s, rng } = ctx;
  const v = s.vote!;
  const tally: Partial<Record<VoteChoice, number>> = {};
  for (const c of Object.values(v.votes)) if (c) tally[c] = (tally[c] ?? 0) + 1;
  const top = Math.max(0, ...Object.values(tally).map((n) => n ?? 0));
  const leaders = (Object.keys(tally) as VoteChoice[]).filter((k) => tally[k] === top);
  let pick: VoteChoice = leaders.length ? leaders[Math.floor(rng() * leaders.length)] : 'random';
  const how = !leaders.length ? 'No votes, so the map is a surprise' : leaders.length > 1 ? 'A tie! The die decides' : 'The vote is in';
  if (pick === 'random') pick = MAPS[Math.floor(rng() * MAPS.length)].id;
  v.winner = pick;
  v.tally = tally;
  s.map = pick;
  log(ctx, `🗺️ ${how}: racing on ${MAP_BY_ID[pick].emoji} ${MAP_BY_ID[pick].name}!`, 'big');
  s.startSeat = Math.floor(rng() * s.players.length);
  log(ctx, `🎲 Roll-off! ${s.players[s.startSeat].name} drafts first.`, 'big');
  setupDraft(ctx, 1);
}

function setupDraft(ctx: Ctx, round: number) {
  const { s } = ctx;
  const n = s.players.length;
  const rounds = Math.ceil(s.races / 2);
  // Two picks each (a snake there and back), or a single pass when one pick per player is left.
  const picks = Math.min(2, s.races - 2 * (round - 1));
  const pool = s.deck.splice(0, n * picks);
  const first = (s.startSeat + round - 1) % n;
  const seats = Array.from({ length: n }, (_, i) => s.players[(first + i) % n].id);
  s.draft = { round, rounds, pool, order: picks === 2 ? [...seats, ...[...seats].reverse()] : seats, index: 0 };
  s.phase = 'draft';
  if (round === 1) log(ctx, `👥 ${n} players: everyone drafts ${s.races} racers, so there ${s.races === 1 ? 'is 1 race' : `are ${s.races} races`}.`, 'info');
  log(ctx, `${picks === 2 ? 'Snake draft' : 'Draft'}, round ${round}: ${pool.length} racers flipped up.`, 'info');
}

// ───────────────────────────── helpers ─────────────────────────────

function log(ctx: Ctx, text: string, tone: Tone = 'info') {
  const { s } = ctx;
  s.log.push({ id: ++s.logSeq, text, tone });
  if (s.log.length > 120) s.log.splice(0, s.log.length - 120);
}

function frame(ctx: Ctx, text: string, tone: Tone = 'info', extra?: Pick<Frame, 'dice' | 'focus' | 'fx' | 'got'>) {
  log(ctx, text, tone);
  const race = ctx.s.race;
  if (!race) return;
  ctx.frames.push({
    text,
    tone,
    racers: race.racers.map((r) => ({ id: r.id, pos: r.pos, lane: r.lane, tripped: r.tripped, place: r.place, items: [...r.items], shield: r.shield })),
    mud: [...race.mud],
    peels: [...race.peels],
    tiles: maskTiles(race.tiles),
    ...extra,
  });
}

/** A power going off: the big effect in the middle of the board. */
function fx(ctx: Ctx, r: RaceRacer, ability: RacerId, text: string, tone: Tone = 'power', trait = false) {
  const def = RACER_BY_ID[ability];
  const name = trait ? def.trait?.name ?? def.power : def.power;
  frame(ctx, text, tone, { focus: r.id, fx: { racer: r.id, ability, name, trait } });
}

const active = (race: RaceState) => race.racers.filter((r) => r.place === null);
const ownerOf = (ctx: Ctx, r: RaceRacer) => ctx.s.players.find((p) => p.id === r.owner)!;
const mapOf = (race: RaceState): MapDef => MAP_BY_ID[race.map];
const locOf = (r: RaceRacer): Loc => ({ pos: r.pos, lane: r.lane });
export const keyOf = (race: RaceState, r: { pos: number; lane: Lane }) => cellKey(mapOf(race), r.pos, r.lane);
const sameCell = (race: RaceState, a: RaceRacer, b: RaceRacer) => keyOf(race, a) === keyOf(race, b);
/** The tile kind in effect on a cell (a face-down ash tile does nothing until flipped). */
const kindAtKey = (race: RaceState, key: string): TileKind | undefined => {
  const t = race.tiles[key];
  return t && !t.hidden ? t.kind : undefined;
};
const kindAt = (race: RaceState, r: RaceRacer) => kindAtKey(race, keyOf(race, r));

/** The power a racer currently has. Cam's changes during a race; a Blizzard Gust freezes any power. */
export function abilityOf(race: RaceState, r: RaceRacer): RacerId | null {
  if (r.frozenUntil !== null) return null;
  if (r.id !== 'cam') return r.id;
  const others = active(race).filter((x) => x !== r);
  if (!others.length) return 'cam';
  const max = Math.max(...others.map((x) => x.pos));
  if (r.pos >= max) return 'cam';
  return others.find((x) => x.pos === max)!.id;
}

const has = (race: RaceState, r: RaceRacer, id: RacerId) => abilityOf(race, r) === id;
const isShelled = (race: RaceState, r: RaceRacer) => has(race, r, 'shelby');
const floats = (race: RaceState, r: RaceRacer) => has(race, r, 'shelby') || has(race, r, 'pop');
const mudSticks = (race: RaceState, r: RaceRacer) => !floats(race, r) && !has(race, r, 'clawd');
const cushioned = (race: RaceState, r: RaceRacer) => kindAt(race, r) === 'bubble';
const anchored = (race: RaceState, r: RaceRacer) => kindAt(race, r) === 'obsidian';

function label(race: RaceState, r: RaceRacer) {
  const a = abilityOf(race, r);
  return r.id === 'cam' && a && a !== 'cam' ? `Cam (as ${nameOf(a)})` : nameOf(r.id);
}

function award(ctx: Ctx, r: RaceRacer, pts: number, text: string) {
  const race = ctx.s.race!;
  const owner = ownerOf(ctx, r);
  owner.score += pts;
  owner.chips.push({ kind: pts < 0 ? 'spent' : 'star', pts, race: race.num });
  frame(ctx, `${text} ${pts > 0 ? `+${pts}` : pts} point${Math.abs(pts) > 1 ? 's' : ''} for ${owner.name}!`, pts > 0 ? 'good' : 'bad', { focus: r.id });
}

/** Bubble Shield: pops to absorb one trip or knock-back. */
function shielded(ctx: Ctx, r: RaceRacer, why: string): boolean {
  if (!r.shield) return false;
  r.shield = false;
  frame(ctx, `🛡️ POP! ${label(ctx.s.race!, r)}'s Bubble Shield blocks ${why}.`, 'good', { focus: r.id });
  return true;
}

/** `own`: the racer's own power backfired, so a Bubble Shield doesn't help. */
function trip(ctx: Ctx, r: RaceRacer, why: string, byOther = false, own = false): boolean {
  const race = ctx.s.race!;
  if (isShelled(race, r)) {
    fx(ctx, r, 'shelby', `🐌 ${label(race, r)} shrugs off ${why} (Heavy Shell).`, 'power', true);
    return false;
  }
  if (byOther && cushioned(race, r)) {
    frame(ctx, `🫧 ${label(race, r)} bounces off ${why} (Bubble Cushion).`, 'good', { focus: r.id });
    return false;
  }
  if (!own && shielded(ctx, r, why)) return false;
  r.tripped = true;
  frame(ctx, `💫 ${label(race, r)} trips on ${why}!`, 'bad', { focus: r.id });
  if (r.stash > 0) {
    frame(ctx, `🐹 ${label(race, r)} spits out ${r.stash} stashed space${r.stash > 1 ? 's' : ''}!`, 'bad', { focus: r.id });
    r.stash = 0;
  }
  if (r.charged) {
    r.charged = false;
    frame(ctx, `💣 ${label(race, r)} loses the charge.`, 'bad', { focus: r.id });
  }
  return true;
}

interface MoveOpts {
  main?: boolean;
  /** Caused by another racer's power (Shelby and the Bubble Cushion block these). */
  byOther?: boolean;
  /** Caused by a track tile. */
  hazard?: boolean;
  /** A pull toward another racer (the Bubble Cushion blocks it). */
  pull?: boolean;
  /** Minecart: everyone passed is bumped 1 back. */
  cart?: boolean;
  text?: string;
  tone?: Tone;
}

/** Can this racer be moved backward right now? Explains why not. */
function blockedBack(ctx: Ctx, r: RaceRacer, o: { byOther?: boolean; hazard?: boolean }): boolean {
  const race = ctx.s.race!;
  if ((o.byOther || o.hazard) && isShelled(race, r)) {
    fx(ctx, r, 'shelby', `🐌 ${label(race, r)} can't be pushed back (Heavy Shell).`, 'power', true);
    return true;
  }
  if (anchored(race, r)) {
    frame(ctx, `⬛ ${label(race, r)} stands firm on Cooled Obsidian.`, 'good', { focus: r.id });
    return true;
  }
  if (o.byOther && cushioned(race, r)) {
    frame(ctx, `🫧 ${label(race, r)} is protected by the Bubble Cushion.`, 'good', { focus: r.id });
    return true;
  }
  if ((o.byOther || o.hazard) && shielded(ctx, r, 'the knock-back')) return true;
  return false;
}

function reveal(ctx: Ctx, key: string) {
  const race = ctx.s.race!;
  const t = race.tiles[key];
  if (!t?.hidden) return;
  const kind = t.hidden;
  race.tiles[key] = kind === 'conveyor' ? { kind, n: ctx.rng() < 0.5 ? 1 : -1 } : { kind };
  log(ctx, `❔ The ash tile flips over: ${TILE_INFO[kind].emoji} ${TILE_INFO[kind].name}!`, 'info');
}

function move(ctx: Ctx, r: RaceRacer, delta: number, o: MoveOpts = {}) {
  const race = ctx.s.race!;
  const m = mapOf(race);
  if (race.over || r.place !== null || delta === 0) return;
  if (ctx.depth > 14) return; // chain-reaction safety valve
  if (delta < 0 && blockedBack(ctx, r, o)) return;
  if (delta > 0 && o.pull && cushioned(race, r)) {
    frame(ctx, `🫧 ${label(race, r)} can't be pulled off the Bubble Cushion.`, 'good', { focus: r.id });
    return;
  }
  ctx.depth++;
  try {
    const start = locOf(r);
    const dir = Math.sign(delta);
    let steps = Math.abs(delta);
    let at = start;
    const trail: string[] = [];
    const notes: string[] = [];
    const fl = floats(race, r);
    if (dir > 0 && kindAt(race, r) === 'gravity') { steps--; notes.push('Heavy gravity −1.'); }
    let first = true;
    while (steps > 0) {
      const nxt = dir > 0 ? stepFwd(m, at, r.route, first) : stepBack(m, at);
      first = false;
      if (nxt.pos === at.pos && nxt.lane === at.lane) break;
      at = nxt;
      steps--;
      const k = cellKey(m, at.pos, at.lane);
      trail.push(k);
      if (at.lane === 'main' && at.pos >= race.finish) break;
      if (dir < 0) continue;
      if (race.tiles[k]?.hidden) reveal(ctx, k);
      const t = race.tiles[k];
      const kind = t?.kind;
      if (steps > 0) {
        if (race.mud.includes(k) && mudSticks(race, r)) {
          race.mud = race.mud.filter((x) => x !== k);
          steps--;
          notes.push('Slogs through mud (−1).');
        }
        if (race.peels.includes(k) && !fl && steps > 0) {
          race.peels = race.peels.filter((x) => x !== k);
          if (r.shield) {
            r.shield = false;
            notes.push('🛡️ POP! The Bubble Shield blocks a Banana Peel.');
          } else {
            steps = Math.max(0, steps - 2);
            notes.push('🍌 Skids on a Banana Peel (−2)!');
          }
        }
        if (kind === 'gravity' && steps > 0) { steps--; notes.push('Heavy gravity −1.'); }
        if (kind === 'stalactite' && t!.used && !fl && !t!.by?.includes(r.id) && steps > 0) { steps--; notes.push('Climbs the boulder (−1).'); }
        if (kind === 'solar') { steps++; notes.push('☀️ Solar Strip +1!'); }
        if (kind === 'jellyfish' && !fl) { steps = 0; notes.push('🪼 Stopped by a jellyfish!'); }
      }
      if (kind === 'jetStream') { steps++; notes.push('🌊 Jet Stream +1!'); }
      if (kind === 'goldVein' && !t!.by?.includes(r.id)) steps = 0;
      if (kind === 'bridge') {
        t!.by ??= [];
        if (t!.by.length < 2 && !t!.by.includes(r.id)) t!.by.push(r.id);
      }
    }
    const others = active(race).filter((x) => x !== r);
    r.pos = Math.min(at.pos, race.finish);
    r.lane = r.pos >= race.finish ? 'main' : at.lane;
    const through = new Set(dir > 0 ? trail.slice(0, -1) : []);
    const passed = others.filter((x) => through.has(keyOf(race, x)));

    const moved = trail.length;
    let text = o.text ?? `${label(race, r)} moves ${dir > 0 ? moved : `back ${moved}`}.`;
    if (notes.length) text += ` ${notes.join(' ')}`;
    frame(ctx, text, o.tone ?? 'info', { focus: r.id });

    if (r.pos >= race.finish) finishRacer(ctx, r);
    if (race.over) return;

    // Mystery boxes passed on the way (one it stops on is picked up in tileStop)
    if (dir > 0) for (const k of trail.slice(0, -1)) if (kindAtKey(race, k) === 'mystery') openBox(ctx, r);

    // Mover's own pass powers
    if (o.main && passed.length && ctx.striker === r) {
      frame(ctx, `🎳 STRIKE! ${label(race, r)} bowls through ${passed.length} racer${passed.length > 1 ? 's' : ''}.`, 'power', { focus: r.id });
      for (const x of passed) move(ctx, x, -2, { byOther: true, text: `${label(race, x)} is knocked back 2.`, tone: 'bad' });
    }
    if (o.cart && passed.length) {
      for (const x of passed) move(ctx, x, -1, { hazard: true, text: `🛒 ${label(race, x)} gets clipped by the minecart: back 1.`, tone: 'bad' });
    }
    // Passed racers' powers and tiles
    for (const x of passed) {
      if (x.place !== null || race.over) continue;
      const xk = kindAt(race, x);
      if (xk === 'scree' && !floats(race, x)) {
        move(ctx, x, -1, { hazard: true, text: `🪨 The scree gives way: ${label(race, x)} tumbles back 1.`, tone: 'bad' });
      } else if (xk === 'turtle') {
        x.pos = r.pos; x.lane = r.lane;
        frame(ctx, `🐢 ${label(race, x)} hitches a Sea Turtle Taxi to ${label(race, r)}'s space!`, 'good', { focus: x.id });
        if (x.pos >= race.finish) finishRacer(ctx, x);
      }
    }
    if (r.place === null && !race.over) onStop(ctx, r, { moved });
  } finally {
    ctx.depth--;
  }
}

/** Where n forward steps lead, ignoring everything on the way. */
function aheadBy(race: RaceState, r: RaceRacer, n: number): Loc {
  const m = mapOf(race);
  let at = locOf(r);
  for (let i = 0; i < n; i++) at = stepFwd(m, at, r.route, i === 0);
  return at;
}

/** Jump straight to a space (no passing), then land there. */
function warpTo(ctx: Ctx, r: RaceRacer, to: Loc, text: string, tone: Tone = 'power') {
  const race = ctx.s.race!;
  r.pos = Math.min(Math.max(0, to.pos), race.finish);
  r.lane = r.pos >= race.finish ? 'main' : to.lane;
  frame(ctx, text, tone, { focus: r.id });
  if (r.pos >= race.finish) { finishRacer(ctx, r); return; }
  onStop(ctx, r, { noWarp: true });
}

function onStop(ctx: Ctx, r: RaceRacer, opts: { moved?: number; noWarp?: boolean } = {}) {
  const race = ctx.s.race!;
  if (race.over || r.place !== null || r.pos === 0) return;
  const here = () => active(race).filter((x) => x !== r && sameCell(race, x, r));


  const key = keyOf(race, r);
  if (race.mud.includes(key) && mudSticks(race, r)) {
    race.mud = race.mud.filter((m) => m !== key);
    trip(ctx, r, 'a mud puddle');
  }
  if (race.peels.includes(key) && !floats(race, r)) {
    race.peels = race.peels.filter((x) => x !== key);
    trip(ctx, r, 'a Banana Peel');
  }
  if (race.over || r.place !== null) return;
  tileStop(ctx, r, opts);
}

function tileStop(ctx: Ctx, r: RaceRacer, opts: { moved?: number; noWarp?: boolean }) {
  const race = ctx.s.race!;
  const m = mapOf(race);
  const key = keyOf(race, r);
  if (race.tiles[key]?.hidden) reveal(ctx, key);
  const t = race.tiles[key];
  if (!t) return;
  // Stops two neighbouring tiles from bouncing a racer back and forth (e.g. Hot Stovetop ↔ Rolling Pin).
  const stamp = `${r.id}@${key}`;
  if (ctx.fired.has(stamp)) return;
  ctx.fired.add(stamp);
  const info = TILE_INFO[t.kind];
  const L = label(race, r);
  const here = () => active(race).filter((x) => sameCell(race, x, r));
  const say = (text: string, tone: Tone = 'info') => frame(ctx, `${info.emoji} ${text}`, tone, { focus: r.id });

  if (info.pool === 'trap' && floats(race, r)) {
    fx(ctx, r, isShelled(race, r) ? 'shelby' : 'pop', `${info.emoji} ${L} floats right over the ${info.name}.`, 'power', true);
    return;
  }

  switch (t.kind) {
    case 'mystery': openBox(ctx, r); break;

    // ── Classic ──
    case 'rock': trip(ctx, r, 'a rock'); break;
    case 'star': award(ctx, r, 1, `⭐ ${L} grabs a star:`); break;
    case 'arrow': {
      const n = t.n ?? 0;
      if (n < 0 && floats(race, r)) { say(`${L} floats past the backward arrow.`, 'power'); break; }
      move(ctx, r, n, { hazard: true, text: `${n > 0 ? '⏩' : '⏪'} Arrow! ${L} moves ${n > 0 ? n : `back ${-n}`}.`, tone: n > 0 ? 'good' : 'bad' });
      break;
    }

    // ── Materials ──
    case 'moonDust': move(ctx, r, 1, { text: `🌫️ Moon Dust! ${L} slides 1 more.`, tone: 'good' }); break;
    case 'ice': {
      let n = 0;
      let at = locOf(r);
      do { at = stepFwd(m, at, r.route, n === 0); n++; } while (n < 8 && kindAtKey(race, cellKey(m, at.pos, at.lane)) === 'ice' && at.pos < race.finish);
      move(ctx, r, n, { text: `🧊 Glacier Ice! ${L} slides ${n} forward.`, tone: 'good' });
      break;
    }
    case 'stovetop': choiceTile(ctx, r, key, 'stovetop'); break;
    case 'bounce': move(ctx, r, 2, { text: `🏰 Bounce House! ${L} springs 2 forward.`, tone: 'good' }); break;
    case 'bridge':
      if ((t.by ?? []).length >= 2 && !t.by!.includes(r.id)) trip(ctx, r, 'the collapsed Crumbling Bridge');
      break;

    // ── Traps ──
    case 'crater': trip(ctx, r, 'a Meteor Crater'); break;
    case 'tractor': {
      const behind = active(race).filter((x) => x !== r && x.pos < r.pos && x.pos >= r.pos - 3);
      const near = behind.sort((a, b) => b.pos - a.pos)[0];
      if (near && !cushioned(race, near)) {
        near.pos = r.pos; near.lane = r.lane;
        say(`Tractor Beam! ${label(race, near)} is beamed up onto ${L}'s space.`, 'bad');
      } else {
        move(ctx, r, -2, { hazard: true, text: `🛸 Tractor Beam! ${L} is yanked 2 back.`, tone: 'bad' });
      }
      break;
    }
    case 'airlock':
      say('Airlock Leak! Everyone here is blasted 2 back.', 'bad');
      for (const x of here()) if (!floats(race, x)) move(ctx, x, -2, { hazard: true, text: `💨 ${label(race, x)} is blasted back 2.`, tone: 'bad' });
      break;
    case 'snowball': {
      trip(ctx, r, 'a Snowball Trigger');
      const behind = cellsBehind(m, locOf(r), 2);
      for (const x of active(race)) {
        if (x !== r && behind.has(keyOf(race, x)) && !floats(race, x)) trip(ctx, x, 'the rolling snowball');
      }
      break;
    }
    case 'thinIce': {
      const others = here().filter((x) => x !== r);
      if (!t.used && others.length) {
        t.used = true;
        say('CRACK! The Thin Ice breaks under the weight.', 'bad');
        for (const x of here()) if (!floats(race, x)) move(ctx, x, -2, { hazard: true, text: `🥶 ${label(race, x)} falls back 2.`, tone: 'bad' });
      }
      break;
    }
    case 'blizzard':
      r.frozenUntil = r.turns + 1;
      say(`Blizzard Gust! ${L}'s power is frozen until the end of their next turn.`, 'bad');
      break;
    case 'mousetrap':
      if (!t.used) { t.used = true; trip(ctx, r, 'a Mousetrap'); }
      break;
    case 'rollingPin': {
      const behind = cellsBehind(m, locOf(r), 1);
      say('Rolling Pin! Everyone here and just behind gets flattened 1 back.', 'bad');
      const hit = active(race).filter((x) => (sameCell(race, x, r) || behind.has(keyOf(race, x))) && !floats(race, x));
      for (const x of hit) move(ctx, x, -1, { hazard: true, text: `🥖 ${label(race, x)} goes back 1.`, tone: 'bad' });
      break;
    }
    case 'pepper': move(ctx, r, -2, { hazard: true, text: `🌶️ Achoo! ${L} sneezes 2 back.`, tone: 'bad' }); break;
    case 'clam': {
      const stuck = here().filter((x) => x !== r && x.clammed && x.tripped);
      if (stuck.length) {
        for (const x of stuck) { x.tripped = false; x.clammed = false; }
        say(`${L} pries the Giant Clam open: ${stuck.map((x) => label(race, x)).join(' & ')} ${stuck.length > 1 ? 'are' : 'is'} free!`, 'good');
      } else if (trip(ctx, r, 'a Giant Clam')) {
        r.clammed = true;
      }
      break;
    }
    case 'whirlpool': {
      const near = new Set([...cellsAhead(m, locOf(r), 1).keys(), ...cellsBehind(m, locOf(r), 1).keys()]);
      say('Whirlpool! Nearby racers get sucked in.', 'bad');
      for (const x of active(race)) {
        if (x === r || !near.has(keyOf(race, x))) continue;
        if (x.pos > r.pos ? blockedBack(ctx, x, { hazard: true }) : cushioned(race, x)) continue;
        x.pos = r.pos; x.lane = r.lane;
        frame(ctx, `🌀 ${label(race, x)} is sucked into the whirlpool.`, 'bad', { focus: x.id });
      }
      for (const x of here()) if (!floats(race, x)) move(ctx, x, -1, { hazard: true, text: `🌀 ${label(race, x)} spins 1 back.`, tone: 'bad' });
      break;
    }
    case 'pie': {
      const lead = Math.max(...active(race).map((x) => x.pos));
      const leaders = active(race).filter((x) => x.pos === lead);
      say(`Pie Cannon! ${L} fires at the leader.`, 'power');
      for (const x of leaders) move(ctx, x, -1, { hazard: true, text: `🥧 SPLAT! ${label(race, x)} is knocked 1 back.`, tone: 'bad' });
      break;
    }
    case 'trapdoor': {
      let k = 0;
      let at = locOf(r);
      for (let i = 1; i <= 4; i++) {
        const b = stepBack(m, at);
        if (b.pos === at.pos && b.lane === at.lane) break;
        at = b;
        k = i;
        const bk = cellKey(m, at.pos, at.lane);
        if ((!race.tiles[bk] || race.tiles[bk].kind === 'mystery') && !race.mud.includes(bk)) break;
      }
      if (k) move(ctx, r, -k, { hazard: true, text: `🕳️ Trapdoor! ${L} drops ${k} back.`, tone: 'bad' });
      break;
    }
    case 'toll': choiceTile(ctx, r, key, 'toll'); break;
    case 'lava': break; // erupts on rolls of 6
    case 'steam':
      if ((opts.moved ?? 0) >= 5) trip(ctx, r, 'a blast of Steam Exhaust');
      break;
    case 'stalactite':
      if (!t.used) {
        t.used = true;
        t.by = [r.id];
        trip(ctx, r, 'a Falling Stalactite');
        frame(ctx, '🗿 It stays behind as a boulder: passing over it costs 1.', 'info');
      }
      break;
    case 'jellyfish': break;

    // ── Utilities ──
    case 'wormhole':
      if (!opts.noWarp && t.link) warpTo(ctx, r, locOfKey(t.link), `🌀 Wormhole! ${L} warps across the belt.`, 'power');
      break;
    case 'thruster': move(ctx, r, 3, { text: `🚀 Thruster Pad! ${L} launches 3 forward.`, tone: 'good' }); break;
    case 'starShard': case 'sugarCube': case 'chest':
      if (!t.used) { t.used = true; award(ctx, r, 1, `${info.emoji} ${L} claims the ${info.name}:`); }
      break;
    case 'skiLift': warpTo(ctx, r, aheadBy(race, r, 4), `🚡 Ski Lift! ${L} sails 4 forward.`, 'good'); break;
    case 'campfire':
      r.tripped = false; r.clammed = false;
      r.campfire = true;
      say(`${L} warms up at the Campfire: may reroll the next die.`, 'good');
      break;
    case 'zipLine':
      if (active(race).some((x) => x !== r && x.pos > r.pos)) move(ctx, r, 2, { text: `🪢 Zip-Line! ${L} zips 2 forward.`, tone: 'good' });
      break;
    case 'toaster':
      r.toaster = true;
      say(`${L} is loaded into the Toaster: next turn they pop 4 forward.`, 'good');
      break;
    case 'blender': {
      const roll = d6(ctx.rng);
      frame(ctx, `🥤 Blender Gamble! ${L} rolls a ${roll}.`, 'power', { dice: { racer: r.id, values: [roll] }, focus: r.id });
      if (roll >= 4) move(ctx, r, 3, { text: `🥤 Whirr! ${L} shoots 3 ahead.`, tone: 'good' });
      else move(ctx, r, -1, { hazard: true, text: `🥤 ${L} gets spun 1 back.`, tone: 'bad' });
      break;
    }
    case 'geyser': warpTo(ctx, r, aheadBy(race, r, 3), `⛲ Geyser Vent! ${L} shoots 3 ahead.`, 'good'); break;
    case 'prize': choiceTile(ctx, r, key, 'prize'); break;
    case 'mirror': {
      if (anchored(race, r)) break;
      const cands = active(race)
        .filter((x) => x !== r && !sameCell(race, x, r))
        .sort((a, b) => Math.abs(a.pos - r.pos) - Math.abs(b.pos - r.pos) || b.pos - a.pos);
      const x = cands[0];
      if (!x) break;
      if (isShelled(race, x) || anchored(race, x)) { say(`${label(race, x)} can't be swapped.`, 'info'); break; }
      const [p, l] = [r.pos, r.lane];
      r.pos = x.pos; r.lane = x.lane;
      x.pos = p; x.lane = l;
      say(`Mirror Portal! ${L} swaps places with ${label(race, x)}.`, 'power');
      break;
    }
    case 'ticket':
      r.ticket = true;
      say(`${L} grabs a Ticket Boost: +2 after the next main move.`, 'good');
      break;
    case 'minecart': move(ctx, r, 4, { cart: true, text: `🛒 Minecart Boost! ${L} rides 4 forward.`, tone: 'good' }); break;
    case 'goldVein':
      if (!t.by?.includes(r.id)) {
        (t.by ??= []).push(r.id);
        award(ctx, r, 2, `🪙 ${L} mines the Gold Vein:`);
      }
      break;
    case 'fan': {
      const ahead = active(race).filter((x) => x !== r && x.pos > r.pos && x.pos <= r.pos + 3);
      if (ahead.length) say(`Exhaust Fan! ${L} blows the racers ahead back.`, 'power');
      for (const x of ahead) move(ctx, x, -1, { byOther: true, text: `🌬️ ${label(race, x)} is blown 1 back.`, tone: 'bad' });
      break;
    }
    default: break; // passive tiles: gravity, solar, snow, scree, butter, honey, jetStream, kelp, bubble, turtle, conveyor, funhouse, obsidian, ash
  }
}

/** A tile with a decision: the racer decides on their own main move, otherwise the default applies. */
function choiceTile(ctx: Ctx, r: RaceRacer, key: string, tile: ChoiceTile) {
  if (ctx.mainMover === r && !ctx.deferred) {
    ctx.deferred = { racer: r, key, tile };
    return;
  }
  applyTileChoice(ctx, r, tile, tile === 'toll' ? 1 : 0);
}

function applyTileChoice(ctx: Ctx, r: RaceRacer, tile: ChoiceTile, pick: 0 | 1) {
  const race = ctx.s.race!;
  const L = label(race, r);
  if (tile === 'stovetop') {
    move(ctx, r, pick === 0 ? 1 : -1, { text: `🍳 Too hot! ${L} hops 1 ${pick === 0 ? 'forward' : 'back'}.`, tone: 'info' });
  } else if (tile === 'prize') {
    if (pick === 0) move(ctx, r, 2, { text: `🎡 Prize Wheel! ${L} takes the 2-space dash.`, tone: 'good' });
    else award(ctx, r, 1, `🎡 Prize Wheel! ${L} takes the prize:`);
  } else {
    const owner = ownerOf(ctx, r);
    if (pick === 0 && owner.score >= 1) award(ctx, r, -1, `🎟️ ${L} pays the Toll Booth:`);
    else trip(ctx, r, 'the Toll Booth gate');
  }
}

function finishRacer(ctx: Ctx, r: RaceRacer) {
  const race = ctx.s.race!;
  if (r.place !== null) return;
  const place = race.racers.filter((x) => x.place !== null).length + 1;
  r.place = place;
  r.pos = race.finish;
  r.lane = 'main';
  r.tripped = false;
  frame(ctx, `🏁 ${nameOf(r.id)} crosses the finish line in ${place === 1 ? '1st' : '2nd'} place!`, 'big', { focus: r.id });
  if (place >= 2 || active(race).length === 0) endRace(ctx);
}

// ───────────────────────────── race flow ─────────────────────────────

function startRace(ctx: Ctx) {
  const { s } = ctx;
  const n = s.players.length;
  const m = MAP_BY_ID[s.map];
  if (s.raceNum === 0) s.startSeat = Math.floor(ctx.rng() * n);
  const racers: RaceRacer[] = [];
  for (let i = 0; i < n; i++) {
    const p = s.players[(s.startSeat + i) % n];
    const id = s.choices[p.id] as RacerId;
    p.hand = p.hand.filter((h) => h !== id);
    p.used.push(id);
    racers.push({
      id, owner: p.id, pos: 0, tripped: false, place: null, turns: 0, uses: RACER_BY_ID[id].uses ?? 0,
      stash: 0, charged: false, lastRoll: null,
      lane: 'main', route: 'main', frozenUntil: null, toaster: false, campfire: false, ticket: false, clammed: false,
      items: [], skates: false, shield: false,
    });
  }
  const tiles: Record<string, Tile> = JSON.parse(JSON.stringify(s.nextTiles ?? generateTiles(m, s.raceNum, ctx.rng)));
  s.nextTiles = null;
  s.race = {
    num: s.raceNum, map: m.id, finish: m.finish, tiles, racers, current: 0, mud: [], peels: [], itemUsed: false,
    remix: null, jinx: null, limit: null, bet: null, pending: null, after: null, turnNo: 0, over: false, lastDice: null,
  };
  s.phase = 'race';
  frame(ctx, `🚩 Race ${s.raceNum + 1} on ${raceTitle(m.id, s.raceNum)}: ${racers.map((r) => nameOf(r.id)).join(', ')} line up!`, 'big');
  beginTurn(ctx);
}

/** The active racer who takes their turn just before r. */
function previousRacer(race: RaceState, r: RaceRacer): RaceRacer | null {
  const n = race.racers.length;
  const idx = race.racers.indexOf(r);
  for (let k = 1; k < n; k++) {
    const x = race.racers[(idx - k + n) % n];
    if (x.place === null) return x;
  }
  return null;
}

const TERRAIN: TileKind[] = ['butter', 'honey', 'snow', 'kelp', 'funhouse'];

/** Powers decided after seeing the die. */
const AFTER_ROLL: RacerId[] = ['shelby', 'pop', 'stretch', 'pins'];
/** Does using this racer's current power cost one of its uses? (Cam always pays.) */
const limited = (r: RaceRacer, a: RacerId) => r.id === 'cam' || RACER_BY_ID[a].uses !== null;

/** Clawd's Mud Bomb lands in front of the 2 nearest racers ahead (within 10). */
const mudTargets = (race: RaceState, r: RaceRacer) =>
  active(race).filter((x) => x !== r && x.pos > r.pos && x.pos - r.pos <= 10).sort((a, b) => a.pos - b.pos).slice(0, 2);

const nearestAhead = (race: RaceState, r: RaceRacer, within: number) =>
  active(race).filter((x) => x !== r && x.pos > r.pos && x.pos - r.pos <= within).sort((a, b) => a.pos - b.pos)[0] ?? null;

/** Who a before-roll power would hit right now. */
function powerTargets(race: RaceState, r: RaceRacer, a: RacerId): RaceRacer[] {
  const m = mapOf(race);
  const others = active(race).filter((x) => x !== r);
  switch (a) {
    case 'floss': {
      const reach = cellsAhead(m, locOf(r), 1);
      return others.filter((x) => sameCell(race, x, r) || reach.has(keyOf(race, x)));
    }
    case 'hoover': {
      const reach = cellsAhead(m, locOf(r), 3);
      return others.filter((x) => reach.has(keyOf(race, x)));
    }
    case 'coo': return others.filter((x) => x.pos > r.pos && x.pos - r.pos <= 5);
    case 'quax': return others.filter((x) => x.pos > 0 && Math.abs(x.pos - r.pos) <= 2);
    case 'merlin':
      if (anchored(race, r)) return [];
      return others.filter((x) => x.pos !== r.pos && Math.abs(x.pos - r.pos) <= 3 && !isShelled(race, x) && !anchored(race, x));
    default: return [];
  }
}

function powerOffer(ctx: Ctx, r: RaceRacer): PowerOffer | null {
  const race = ctx.s.race!;
  const a = abilityOf(race, r);
  if (!a) return null;
  const def = RACER_BY_ID[a];
  if (def.when === 'move' || AFTER_ROLL.includes(a)) return null;
  if (a === 'baron' && r.charged) return null;
  if (a === 'cheeks' && r.stash === 0) return null;
  const lim = limited(r, a);
  const base = { ability: a, uses: lim ? r.uses : null, mode: def.when === 'instead' ? 'instead' : 'before' } as const;
  if (lim && r.uses <= 0) return { ...base, ok: false, note: 'No uses left this race.' };
  const hits = powerTargets(race, r, a);
  const n = hits.length;
  const s = (k: number) => (k === 1 ? '' : 's');
  switch (a) {
    case 'merlin':
      return { ...base, ok: n > 0, targets: hits.map((x) => x.id), note: n ? 'Pick a racer to swap with, then roll.' : 'Nobody within 3 spaces to swap with.' };
    case 'floss': return { ...base, ok: true, count: n, note: n ? `Would trip ${n} racer${s(n)}: +${n} to your move.` : 'Nobody in reach right now.' };
    case 'hoover': return { ...base, ok: true, count: n, note: n ? `Would suck up ${n} racer${s(n)}: +${n} to your move.` : 'Nobody in reach right now.' };
    case 'coo': return { ...base, ok: true, count: n, note: n ? `Would tax ${n} racer${s(n)}: +${n} to your move.` : 'Nobody close enough ahead to tax.' };
    case 'quax': return { ...base, ok: true, count: n, note: n ? `Would wash back ${n} racer${s(n)}: +${n} to your move.` : 'Nobody within 2 spaces.' };
    case 'clawd': {
      const ts = mudTargets(race, r);
      return { ...base, ok: true, count: ts.length, note: ts.length ? `Mud lands in front of ${ts.map((t) => label(race, t)).join(' & ')}; +1 for you.` : 'Nobody ahead to bomb, but you still skid +1.' };
    }
    case 'digby': {
      const t = nearestAhead(race, r, 6);
      return { ...base, ok: !!t, count: t ? Math.min(3, t.pos - r.pos) : 0, note: t ? `Drags ${label(race, t)} back ${Math.min(3, t.pos - r.pos)}.` : 'Nobody within 6 spaces ahead.' };
    }
    case 'billy': {
      const t = nearestAhead(race, r, 10);
      return { ...base, ok: !!t, count: t ? t.pos - r.pos : 0, note: t ? `Hook onto ${label(race, t)}: ${t.pos - r.pos} + 1 spaces.` : 'Nobody within 10 spaces ahead.' };
    }
    case 'patch': {
      const t = active(race).filter((x) => x !== r && x.tripped && x.pos > r.pos).sort((x, y) => x.pos - y.pos)[0];
      return { ...base, ok: true, count: t ? t.pos - r.pos + 2 : 5, note: t ? `Rush to ${label(race, t)}: ${t.pos - r.pos} + 2 spaces.` : 'Nobody tripped ahead: move 5.' };
    }
    case 'barnaby': {
      const k = Math.min(r.turns, 8);
      return { ...base, ok: true, count: k, note: `Move ${k} right now (grows each turn, up to 8).` };
    }
    case 'swindle': {
      const prev = previousRacer(race, r);
      const v = prev?.lastRoll ?? null;
      return { ...base, ok: !!prev && v !== null && v >= 4, count: v ?? 0, note: prev && v !== null && v >= 4 ? `Steal ${label(race, prev)}'s ${v}.` : 'The racer before you didn’t roll a 4 or more.' };
    }
    case 'bling': {
      const pts = ownerOf(ctx, r).score;
      return { ...base, ok: pts >= 1, note: pts >= 1 ? `You have ${pts} point${s(pts)}.` : 'You have no points to spend.' };
    }
    case 'cheeks': return { ...base, ok: true, count: r.stash + 2, note: `+${r.stash + 2} to this move.` };
    case 'ink': return { ...base, ok: true, guess: true, note: 'Call it, then the die rolls.' };
    case 'clover': case 'gavel': {
      const k = active(race).filter((x) => x !== r).length;
      return { ...base, ok: true, count: k, note: 'Lasts until your next turn.' };
    }
    case 'beats': return { ...base, ok: true, note: 'Lasts until your next turn.' };
    default: return { ...base, ok: true, note: '' };
  }
}

function makePending(ctx: Ctx, r: RaceRacer): TurnPending {
  const race = ctx.s.race!;
  const m = mapOf(race);
  const alt = m.alt;
  const showRoute = !!alt && r.lane === 'main' && r.pos <= alt.from && (alt.startOnly ? r.pos === alt.from : alt.from - r.pos <= 12);
  const here = kindAt(race, r);
  return {
    kind: 'turn',
    racer: r.id,
    owner: r.owner,
    ability: abilityOf(race, r),
    power: powerOffer(ctx, r),
    uncurl: r.charged,
    route: showRoute ? { main: alt!.mainName, alt: alt!.name, current: r.route } : null,
    terrain: here && TERRAIN.includes(here) ? [here] : [],
    reroll: r.campfire,
    items: itemOffers(race, r),
  };
}

function nextIndex(ctx: Ctx) {
  const race = ctx.s.race!;
  race.current = (race.current + 1) % race.racers.length;
  if (race.current === 0) roundEnd(ctx);
}

/** Conveyor belts shift everyone standing on them at the end of each full round. */
function roundEnd(ctx: Ctx) {
  const race = ctx.s.race!;
  for (const x of active(race)) {
    if (race.over) return;
    const t = race.tiles[keyOf(race, x)];
    if (t?.kind === 'conveyor' && !t.hidden && t.n) {
      move(ctx, x, t.n, { hazard: true, text: `⏩ The conveyor belt carries ${label(race, x)} ${t.n > 0 ? 'forward' : 'back'} 1.`, tone: t.n > 0 ? 'good' : 'bad' });
    }
  }
}

function beginTurn(ctx: Ctx) {
  const race = ctx.s.race!;
  for (let guard = 0; guard < 60; guard++) {
    if (race.over) return;
    if (race.turnNo > 400) {
      frame(ctx, 'The sun sets on an endless race… it ends where it stands!', 'big');
      endRace(ctx);
      return;
    }
    const r = race.racers[race.current];
    if (r.place !== null) { nextIndex(ctx); continue; }
    race.turnNo++;
    race.itemUsed = false;
    r.turns++;
    r.lastRoll = null;
    const gone = (id: RacerId) => { const x = race.racers.find((y) => y.id === id); return !x || x.place !== null || x === r; };
    if (race.remix && gone(race.remix.by)) {
      race.remix = null;
      frame(ctx, '🎧 The remix fades out. Everyone runs forward again.', 'info');
    }
    if (race.jinx && gone(race.jinx.by)) {
      race.jinx = null;
      frame(ctx, '🍀 The jinx wears off.', 'info');
    }
    if (race.limit && gone(race.limit.by)) {
      race.limit = null;
      frame(ctx, '⚖️ Court is adjourned: the Speed Limit is lifted.', 'info');
    }
    if (race.bet?.by === r.id) {
      race.bet = null;
      frame(ctx, `🐦‍⬛ ${label(race, r)}'s side bet expires: no one rolled.`, 'info');
    }
    if (r.tripped) {
      r.tripped = false;
      r.clammed = false;
      frame(ctx, `${label(race, r)} gets back up and skips this main move.`, 'bad', { focus: r.id });
      endTurn(ctx, r);
      continue;
    }
    if (r.toaster) {
      r.toaster = false;
      race.pending = null;
      frame(ctx, `🍞 POP! ${label(race, r)} skips the roll and launches out of the toaster.`, 'good', { focus: r.id });
      resolveMain(ctx, r, null, 4, false);
      return;
    }
    race.pending = makePending(ctx, r);
    return;
  }
}

function endTurn(ctx: Ctx, r: RaceRacer) {
  const race = ctx.s.race!;
  race.pending = null;
  if (!race.over && r.place === null && has(race, r, 'bling')) {
    const others = active(race).filter((x) => x !== r);
    if (others.length && others.every((x) => x.pos > r.pos)) {
      const owner = ownerOf(ctx, r);
      owner.score += 1;
      owner.chips.push({ kind: 'bonus', pts: 1, race: race.num });
      fx(ctx, r, 'bling', `🪙 Shiny Stash! ${label(race, r)} pockets a point from last place.`, 'good', true);
    }
  }
  if (r.frozenUntil !== null && r.turns >= r.frozenUntil) {
    r.frozenUntil = null;
    if (!race.over) frame(ctx, `🌤️ ${nameOf(r.id)} thaws out: power restored.`, 'info', { focus: r.id });
  }
  if (!race.over) nextIndex(ctx);
}

/** Bookie's open bet pays out on the next racer's main-move roll. */
function settleBet(ctx: Ctx, roller: RaceRacer, value: number) {
  const race = ctx.s.race!;
  const bet = race.bet;
  if (!bet || bet.by === roller.id || race.over) return;
  race.bet = null;
  const bookie = race.racers.find((x) => x.id === bet.by);
  if (!bookie || bookie.place !== null) return;
  const won = bet.call === 'higher' ? value > bet.value : value < bet.value;
  move(ctx, bookie, won ? 3 : -1, {
    text: won
      ? `🐦‍⬛ Side Bet pays out! ${label(race, roller)} rolled ${value} (${bet.call} than ${bet.value}): ${label(race, bookie)} moves 3.`
      : `🐦‍⬛ Side Bet busts! ${label(race, roller)} rolled ${value}: ${label(race, bookie)} moves back 1.`,
    tone: won ? 'good' : 'bad',
  });
}

interface Warp { to: Loc; text: string; then?: number }

/**
 * Resolve a main move. `value` is the number rolled (for roll-triggered effects), `amount` is how far
 * to move. `warp` replaces the move with a jump (Billy, Patch), optionally followed by a short move.
 */
function resolveMain(ctx: Ctx, r: RaceRacer, value: number | null, amount: number, tripAfter: boolean, warp?: Warp) {
  const race = ctx.s.race!;
  r.lastRoll = value;
  if (value === 6 && !race.over) {
    const burnt = active(race).filter((x) => kindAt(race, x) === 'lava' && !floats(race, x));
    if (burnt.length) frame(ctx, '🌋 A 6! The Lava Geyser ERUPTS!', 'big');
    for (const x of burnt) move(ctx, x, -2, { hazard: true, text: `🌋 ${label(race, x)} is blasted 2 back.`, tone: 'bad' });
  }

  const tickets: RaceRacer[] = [];
  ctx.mainMover = r;
  if (warp) {
    warpTo(ctx, r, warp.to, warp.text, 'power');
    if (warp.then && !race.over && r.place === null) move(ctx, r, warp.then, { text: `${label(race, r)} moves ${warp.then} more.`, tone: 'power' });
  } else {
    if (race.remix && race.remix.by !== r.id && amount > 0) {
      if (isShelled(race, r)) {
        fx(ctx, r, 'shelby', `🐌 ${label(race, r)} ignores the remix (Heavy Shell).`, 'power', true);
      } else {
        amount = -amount;
        frame(ctx, `🎧 REMIX! ${label(race, r)} moonwalks backward.`, 'power', { focus: r.id });
      }
    }
    if (race.jinx && race.jinx.by !== r.id && amount > 0) {
      const cut = Math.min(2, amount);
      amount -= cut;
      frame(ctx, `🍀 Jinxed! ${label(race, r)}'s move is ${cut} shorter.`, 'bad', { focus: r.id });
    }
    const judge = race.limit && race.racers.find((x) => x.id === race.limit!.by);
    if (judge && judge !== r && Math.abs(amount) > 3) {
      const lost = Math.abs(amount) - 3;
      amount = Math.sign(amount) * 3;
      frame(ctx, `⚖️ Speed Limit! ${label(race, r)}'s move is capped at 3 (−${lost}).`, 'power', { focus: r.id });
      if (r.pos > judge.pos) tickets.push(judge);
    }
    if (amount !== 0) move(ctx, r, amount, { main: true });
    else frame(ctx, `${label(race, r)} doesn't budge.`, 'bad', { focus: r.id });

    // Domino: Belly Slide chain
    if (!race.over && r.place === null && ctx.domino === r) {
      let group = active(race).filter((x) => x !== r && sameCell(race, x, r));
      if (group.length) {
        frame(ctx, `🐧 Belly Slide! ${label(race, r)} topples the pile.`, 'power', { focus: r.id });
        const done = new Set<RaceRacer>([r]);
        let bumped = 0;
        while (group.length && !race.over) {
          const landing = new Set<string>();
          for (const g of group) {
            done.add(g);
            const before = g.pos;
            move(ctx, g, -1, { byOther: true, text: `${label(race, g)} gets bumped back 1.`, tone: 'bad' });
            if (g.pos !== before) { bumped++; landing.add(keyOf(race, g)); }
          }
          group = active(race).filter((x) => !done.has(x) && landing.has(keyOf(race, x)));
        }
        if (bumped && !race.over) move(ctx, r, bumped, { text: `🐧 ${label(race, r)} slides forward ${bumped}.`, tone: 'power' });
      }
    }
  }
  ctx.mainMover = null;
  ctx.striker = null;
  ctx.domino = null;
  race.after = { racer: r.id, value, tripAfter, tickets: tickets.map((j) => j.id) };
  const d = ctx.deferred;
  ctx.deferred = null;
  if (race.over) return;
  if (d && d.racer.place === null && keyOf(race, d.racer) === d.key) {
    const owner = ownerOf(ctx, d.racer);
    race.pending = { kind: 'tile', racer: d.racer.id, owner: owner.id, tile: d.tile, canPay: owner.score >= 1 };
    frame(ctx, `${TILE_INFO[d.tile].emoji} ${label(race, d.racer)} stops on the ${TILE_INFO[d.tile].name}…`, 'info', { focus: d.racer.id });
    return;
  }
  afterMain(ctx);
}

/** Everything that happens after a main move lands. */
function afterMain(ctx: Ctx) {
  const race = ctx.s.race!;
  const a = race.after;
  race.after = null;
  if (!a || race.over) return;
  const r = race.racers.find((x) => x.id === a.racer)!;
  if (r.ticket && r.place === null) {
    r.ticket = false;
    move(ctx, r, 2, { text: `🎫 Ticket Boost! ${label(race, r)} dashes 2 more.`, tone: 'good' });
  }
  if (a.tripAfter && !race.over && r.place === null) trip(ctx, r, 'their own momentum', false, true);

  for (const id of a.tickets) {
    const j = race.racers.find((x) => x.id === id)!;
    if (!race.over && j.place === null) move(ctx, j, 2, { text: `⚖️ Speeding ticket! ${label(race, j)} moves 2.`, tone: 'power' });
  }
  if (a.value !== null) settleBet(ctx, r, a.value);

  if (race.over) return;
  if (a.value !== null && r.place === null && has(race, r, 'bookie') && r.uses > 0) {
    race.pending = { kind: 'bet', racer: r.id, owner: r.owner, value: a.value, uses: r.uses };
    return;
  }
  endTurn(ctx, r);
  beginTurn(ctx);
}

// ───────────────────────────── items ─────────────────────────────

/** Passing or stopping on a Mystery Box: grab a random item if there's a free slot. */
function openBox(ctx: Ctx, r: RaceRacer) {
  const race = ctx.s.race!;
  if (race.over || r.place !== null) return;
  if (r.items.length >= MAX_ITEMS) {
    log(ctx, `🎁 ${label(race, r)} passes a Mystery Box with full hands.`);
    return;
  }
  const others = active(race).filter((x) => x !== r);
  const back = others.length ? others.filter((x) => x.pos > r.pos).length / others.length : 0;
  const item = randomItem(back, ctx.rng);
  r.items.push(item);
  frame(ctx, `🎁 Mystery Box! ${label(race, r)} grabs ${aItem(item)}.`, 'good', { focus: r.id, got: { racer: r.id, item } });
}

const aItem = (id: ItemOffer['id']) => (id === 'skates' ? ITEMS[id].name : `a ${ITEMS[id].name}`);

const wandTarget = (race: RaceState, r: RaceRacer) => nearestAhead(race, r, 8);

/** What each held item would do right now. */
function itemOffers(race: RaceState, r: RaceRacer): ItemOffer[] {
  const others = active(race).filter((x) => x !== r);
  return r.items.map((id): ItemOffer => {
    if (race.itemUsed) return { id, ok: false, note: 'One item per turn.' };
    switch (id) {
      case 'skates': return r.skates ? { id, ok: false, note: 'Your skates are already on.' } : { id, ok: true, note: '+3 to your next roll.' };
      case 'shield': return r.shield ? { id, ok: false, note: 'You already have a shield up.' } : { id, ok: true, note: 'Lasts until it blocks something.' };
      case 'peel':
        if (r.pos === 0) return { id, ok: false, note: 'Not on the start line.' };
        return race.peels.includes(keyOf(race, r)) ? { id, ok: false, note: 'There is already a peel here.' } : { id, ok: true, note: `Drops on space ${r.pos}.` };
      case 'firework': {
        const t = nearestAhead(race, r, Infinity);
        return { id, ok: !!t, note: t ? `Hits ${label(race, t)}.` : 'Nobody is ahead of you.' };
      }
      case 'storm': {
        const n = others.filter((x) => x.pos > r.pos).length;
        return { id, ok: n > 0, note: n ? `Hits ${n} racer${n > 1 ? 's' : ''}.` : 'Nobody is ahead of you.' };
      }
      case 'wand': {
        const t = wandTarget(race, r);
        if (!t) return { id, ok: false, note: 'Nobody within 8 spaces ahead.' };
        if (anchored(race, r)) return { id, ok: false, note: 'You can’t be swapped off Cooled Obsidian.' };
        if (isShelled(race, t) || anchored(race, t)) return { id, ok: false, note: `${label(race, t)} can’t be swapped.` };
        return { id, ok: true, note: `Swap with ${label(race, t)}: ${t.pos - r.pos} ahead.` };
      }
      case 'ghost': {
        const targets = others.filter((x) => x.items.length).map((x) => x.id);
        return { id, ok: targets.length > 0, targets, note: targets.length ? 'Pick who to steal from.' : 'Nobody else has an item.' };
      }
      case 'jetpack': return { id, ok: true, note: 'Replaces your roll.' };
    }
  });
}

function useItem(ctx: Ctx, r: RaceRacer, a: Extract<Action, { type: 'item' }>) {
  const race = ctx.s.race!;
  const p = race.pending as TurnPending;
  const offer = Number.isInteger(a.index) ? p.items[a.index] : undefined;
  if (!offer) throw new GameError('You don’t have that item.');
  if (!offer.ok) throw new GameError(offer.note);
  if (offer.targets && !offer.targets.includes(a.target!)) throw new GameError('Pick who to steal from.');
  if (a.route && p.route) r.route = a.route === 'alt' ? 'alt' : 'main';

  const { id } = offer;
  const info = ITEMS[id];
  const L = label(race, r);
  const say = (text: string) => frame(ctx, `${info.emoji} ${text}`, 'power', { focus: r.id, fx: { racer: r.id, ability: r.id, name: info.name, item: id } });
  const ahead = nearestAhead(race, r, Infinity);
  r.items.splice(a.index, 1);
  race.itemUsed = true;

  switch (id) {
    case 'skates': r.skates = true; say(`${L} straps on Rocket Skates: +3 to the next roll.`); break;
    case 'shield': r.shield = true; say(`${L} blows up a Bubble Shield.`); break;
    case 'peel': race.peels.push(keyOf(race, r)); say(`${L} drops a Banana Peel on space ${r.pos}.`); break;
    case 'firework':
      say(`${L} lights a Homing Firework!`);
      move(ctx, ahead!, -3, { byOther: true, text: `🧨 BANG! ${label(race, ahead!)} is knocked 3 back.`, tone: 'bad' });
      break;
    case 'storm': {
      const hits = active(race).filter((x) => x.pos > r.pos);
      say(`${L} unleashes a Storm Cloud on everyone ahead!`);
      for (const x of hits) move(ctx, x, -2, { byOther: true, text: `🌩️ ZAP! ${label(race, x)} is knocked 2 back.`, tone: 'bad' });
      break;
    }
    case 'wand': {
      const t = wandTarget(race, r)!;
      say(`${L} waves the Swap Wand at ${label(race, t)}.`);
      if (shielded(ctx, t, 'the swap')) break;
      const from = locOf(r);
      r.pos = t.pos; r.lane = t.lane;
      t.pos = from.pos; t.lane = from.lane;
      frame(ctx, `🪄 ${L} and ${label(race, t)} trade spaces.`, 'power', { focus: r.id });
      onStop(ctx, t);
      break;
    }
    case 'ghost': {
      const t = race.racers.find((x) => x.id === a.target)!;
      say(`${L} sends a Sneaky Ghost after ${label(race, t)}.`);
      if (shielded(ctx, t, 'the ghost')) break;
      const [loot] = t.items.splice(Math.floor(ctx.rng() * t.items.length), 1);
      r.items.push(loot);
      frame(ctx, `👻 Boo! ${L} steals ${aItem(loot)} from ${label(race, t)}.`, 'power', { focus: r.id, got: { racer: r.id, item: loot } });
      break;
    }
    case 'jetpack':
      race.pending = null;
      race.lastDice = { racer: r.id, values: [], note: 'Jetpack' };
      say(`${L} fires up the Jetpack!`);
      resolveMain(ctx, r, null, 0, false, { to: aheadBy(race, r, 7), text: `🎒 ${L} flies 7 spaces over everything.` });
      return;
  }
  if (race.over) return;
  if (r.place !== null) { endTurn(ctx, r); beginTurn(ctx); return; }
  race.pending = makePending(ctx, r);
}

function doRoll(ctx: Ctx, r: RaceRacer, a: RollAction) {
  const race = ctx.s.race!;
  const m = mapOf(race);
  const p = race.pending as TurnPending;
  if (a.route && p.route) r.route = a.route === 'alt' ? 'alt' : 'main';
  const offer = p.power;
  const use = !!a.power && !!offer?.ok;
  const ab = offer?.ability ?? null;
  const L = label(race, r);
  const spendUse = () => { if (offer!.uses !== null) r.uses = Math.max(0, r.uses - 1); };
  const pf = (text: string, tone: Tone = 'power') => fx(ctx, r, ab!, text, tone);

  // ── powers used instead of rolling ──
  if (use && offer!.mode === 'instead') {
    switch (ab) {
      case 'baron':
        if (r.id === 'cam') spendUse();
        r.charged = true;
        pf(`💣 ${L} curls up and charges. Next turn: 2 dice +1!`);
        endTurn(ctx, r);
        beginTurn(ctx);
        return;
      case 'swindle': {
        const t = previousRacer(race, r)!;
        const v = t.lastRoll!;
        spendUse();
        race.lastDice = { racer: r.id, values: [v], note: 'Sticky Paws' };
        pf(`🦊 Sticky Paws! ${L} pockets ${label(race, t)}'s ${v}.`);
        frame(ctx, `🦊 ${L} rolls a stolen ${v}.`, 'power', { dice: { racer: r.id, values: [v] }, focus: r.id });
        move(ctx, t, -1, { byOther: true, text: `${label(race, t)} gets shoved back 1.`, tone: 'bad' });
        if (race.over) return;
        resolveMain(ctx, r, v, v, false);
        return;
      }
      case 'barnaby': {
        const n = Math.min(r.turns, 8);
        spendUse();
        race.lastDice = { racer: r.id, values: [], note: `Nap Momentum: ${n}` };
        pf(`🦥 Nap Momentum! ${L} wakes up rolling: ${n} spaces.`);
        resolveMain(ctx, r, null, n, false);
        return;
      }
      case 'billy': {
        const t = nearestAhead(race, r, 10)!;
        spendUse();
        race.lastDice = { racer: r.id, values: [], note: 'Grappling Hook' };
        pf(`🪝 Grappling Hook! ${L} fires at ${label(race, t)}.`);
        resolveMain(ctx, r, null, 0, false, { to: locOf(t), text: `🪝 ${L} swings up to space ${t.pos}.`, then: 1 });
        return;
      }
      case 'patch': {
        spendUse();
        race.lastDice = { racer: r.id, values: [], note: 'Code Blue' };
        const t = active(race).filter((x) => x !== r && x.tripped && x.pos > r.pos).sort((x, y) => x.pos - y.pos)[0];
        if (t) {
          pf(`🚑 Code Blue! ${L} races to ${label(race, t)}.`);
          t.tripped = false; t.clammed = false;
          resolveMain(ctx, r, null, 0, false, { to: locOf(t), text: `🩹 ${L} patches up ${label(race, t)}: back on their feet!`, then: 2 });
        } else {
          pf(`🚑 Code Blue! Sirens on: ${L} speeds 5.`);
          resolveMain(ctx, r, null, 5, false);
        }
        return;
      }
    }
  }

  // ── before-roll powers ──
  let bonus = 0;
  let tripAfter = false;
  let cashing = false;
  let guess: 'even' | 'odd' | null = null;
  let shake = false;
  let twoDice = false;
  let nitro = false;
  let spicy = false;

  const terrain = kindAt(race, r);
  if (terrain === 'butter') { bonus += 2; frame(ctx, `🧈 Butter Slick! ${L} gets +2.`, 'good', { focus: r.id }); }
  if (terrain === 'honey') { bonus -= 1; frame(ctx, `🍯 Sticky honey: ${L} gets −1.`, 'bad', { focus: r.id }); }

  if (r.skates) {
    r.skates = false;
    bonus += 3;
    frame(ctx, `🛼 Rocket Skates! ${L} gets +3.`, 'good', { focus: r.id });
  }

  if (use && offer!.mode === 'before') {
    if (ab === 'merlin' && !offer!.targets?.includes(a.target!)) throw new GameError('Pick someone to swap with.');
    spendUse();
    const hits = powerTargets(race, r, ab!);
    switch (ab) {
      case 'merlin': {
        const t = race.racers.find((x) => x.id === a.target)!;
        pf(`🔮 Portal Paw! ${L} swaps places with ${label(race, t)}.`);
        const [rp, rl] = [r.pos, r.lane];
        r.pos = t.pos; r.lane = t.lane;
        t.pos = rp; t.lane = rl;
        frame(ctx, `✨ ${L} and ${label(race, t)} trade spaces.`, 'power', { focus: r.id });
        onStop(ctx, t);
        if (race.over || r.place !== null) return;
        break;
      }
      case 'fizz': shake = true; pf(`🥤 Shake It Up! ${L} rattles the can: odd explodes, even fizzles.`); break;
      case 'floss': {
        pf(`🦷 Cavity Check! ${L} inspects everyone in reach.`);
        let n = 0;
        for (const x of hits) if (!race.over && trip(ctx, x, `${L}'s Cavity Check`, true)) n++;
        if (n) { bonus += n; frame(ctx, `🦐 ${L} gets +${n} to this move.`, 'power', { focus: r.id }); }
        break;
      }
      case 'turbo': nitro = true; pf(`🚀 NITROUS! ${L} rolls 2 dice. Don't roll doubles…`); break;
      case 'clawd': {
        const ts = mudTargets(race, r);
        pf(ts.length ? `🦞 Mud Bomb! ${L} splats mud in front of ${ts.map((t) => label(race, t)).join(' & ')}.` : `🦞 Mud Bomb! ${L} splats mud everywhere.`);
        for (const t of ts) {
          const at = aheadBy(race, t, 1);
          const k = cellKey(m, at.pos, at.lane);
          if (!race.mud.includes(k)) race.mud.push(k);
        }
        while (race.mud.length > 6) race.mud.shift();
        bonus += 1;
        break;
      }
      case 'pico': bonus += 4; spicy = true; pf(`🌶️ Spicy Dash! ${L} chomps a pepper: +4. Roll low and it burns!`); break;
      case 'coo': {
        pf(`🐦 Tax Day! ${L} collects from the racers ahead.`);
        let n = 0;
        for (const x of hits) {
          const before = x.pos;
          move(ctx, x, -1, { byOther: true, text: `🪙 ${label(race, x)} pays up: back 1.`, tone: 'bad' });
          if (x.pos !== before) n++;
        }
        if (n) { bonus += n; frame(ctx, `🐦 ${L} gets +${n} to this move.`, 'power', { focus: r.id }); }
        break;
      }
      case 'strike': bonus += 2; ctx.striker = r; pf(`🎳 STRIKE! ${L} bowls down the lane: +2, and anyone passed is knocked back 2.`); break;
      case 'espresso': twoDice = true; pf(`☕ Double Shot! ${L} rolls 2 dice.`); break;
      case 'ink': guess = a.guess === 'odd' ? 'odd' : 'even'; pf(`🔮 Prophecy! ${L} calls ${guess.toUpperCase()}.`); break;
      case 'digby': {
        const t = nearestAhead(race, r, 6);
        pf(`🧲 Iron Pull! ${L} switches on the magnet.`);
        if (t) move(ctx, t, -Math.min(3, t.pos - r.pos), { byOther: true, text: `🧲 ${label(race, t)} is dragged back toward ${L}.`, tone: 'bad' });
        bonus += 2;
        break;
      }
      case 'clover': race.jinx = { by: r.id }; pf(`🍀 Jinx! Until ${L}'s next turn, every opponent moves 2 less.`); break;
      case 'quax': {
        pf(`🌊 Make Waves! ${L} belly-flops a tidal wave.`);
        let n = 0;
        for (const x of hits) {
          const before = x.pos;
          move(ctx, x, -1, { byOther: true, text: `🌊 ${label(race, x)} is washed back 1.`, tone: 'bad' });
          if (x.pos !== before) n++;
        }
        if (n) { bonus += n; frame(ctx, `🦆 ${L} gets +${n} to this move.`, 'power', { focus: r.id }); }
        break;
      }
      case 'beats': race.remix = { by: r.id }; pf(`🎧 ${L} drops the REMIX! Opponents run backward until their next turn.`, 'big'); break;
      case 'cheeks': bonus += r.stash + 2; pf(`🐹 ${L} empties the cheeks: +${r.stash + 2}!`); r.stash = 0; cashing = true; break;
      case 'bling': {
        const owner = ownerOf(ctx, r);
        owner.score -= 1;
        owner.chips.push({ kind: 'spent', pts: -1, race: race.num });
        bonus += 5;
        pf(`🪙 ${L} spends a shiny point: +5 to the roll!`);
        break;
      }
      case 'gavel': race.limit = { by: r.id }; pf(`⚖️ ORDER! ${L} sets a Speed Limit of 3 until their next turn.`); break;
      case 'hoover': {
        pf(`🌀 Suction! ${L} vacuums up the racers just ahead.`);
        let n = 0;
        for (const t of hits) {
          if (blockedBack(ctx, t, { byOther: true })) continue;
          t.pos = r.pos; t.lane = r.lane;
          n++;
          frame(ctx, `${label(race, t)} gets sucked back to space ${r.pos}.`, 'bad', { focus: t.id });
        }
        if (n) { bonus += n; frame(ctx, `🌀 ${L} gets +${n} to this move.`, 'power', { focus: r.id }); }
        break;
      }
      case 'domino': bonus += 2; ctx.domino = r; pf(`🐧 Belly Slide! ${L} dives: +2, and bowls over anyone it lands on.`); break;
    }
    if (race.over) return;
  }

  const campfire = r.campfire;
  r.campfire = false;

  if (r.charged) {
    r.charged = false;
    const dice = [d6(ctx.rng), d6(ctx.rng)];
    const total = dice[0] + dice[1] + 3;
    race.lastDice = { racer: r.id, values: dice, note: `Charge Shot: ${total}` };
    fx(ctx, r, 'baron', `💥 KABOOM! ${L} uncurls: ${dice[0]} + ${dice[1]} + 3 = ${total}!`, 'big');
    frame(ctx, `💥 ${L} rolls ${dice[0]} + ${dice[1]} + 3.`, 'big', { dice: { racer: r.id, values: dice }, focus: r.id });
    resolveMain(ctx, r, total, total + bonus, tripAfter);
    return;
  }

  if (nitro) {
    const dice = [d6(ctx.rng), d6(ctx.rng)];
    race.lastDice = { racer: r.id, values: dice, note: 'Nitrous' };
    if (dice[0] === dice[1]) {
      frame(ctx, `🚀 Doubles (${dice[0]}–${dice[1]})! The engine blows: ${L} sputters 1 and crashes.`, 'bad', { dice: { racer: r.id, values: dice }, focus: r.id });
      resolveMain(ctx, r, dice[0], 1, true);
      return;
    }
    const total = dice[0] + dice[1];
    frame(ctx, `🚀 ${L} rolls ${dice[0]} + ${dice[1]}: blasting ${total + bonus}!`, 'power', { dice: { racer: r.id, values: dice }, focus: r.id });
    resolveMain(ctx, r, total, total + bonus, tripAfter);
    return;
  }

  if (twoDice) {
    const dice: [number, number] = [d6(ctx.rng), d6(ctx.rng)];
    race.lastDice = { racer: r.id, values: dice };
    if (dice[0] === dice[1]) {
      frame(ctx, `☕ DOUBLES (${dice[0]}–${dice[1]})! ${L} downs both shots: ${dice[0] * 2 + bonus}!`, 'big', { dice: { racer: r.id, values: dice }, focus: r.id });
      resolveMain(ctx, r, dice[0], dice[0] * 2 + bonus, tripAfter);
      return;
    }
    frame(ctx, `☕ ${L} rolls ${dice[0]} and ${dice[1]}. Pick one!`, 'info', { dice: { racer: r.id, values: dice }, focus: r.id });
    race.pending = { kind: 'espresso', racer: r.id, owner: r.owner, dice, bonus };
    return;
  }

  const roll = d6(ctx.rng);
  if (campfire) {
    race.lastDice = { racer: r.id, values: [roll] };
    frame(ctx, `🎲 ${L} rolls a ${roll}. 🔥 Keep it, or use the Campfire reroll?`, 'info', { dice: { racer: r.id, values: [roll] }, focus: r.id });
    race.pending = { kind: 'reroll', racer: r.id, owner: r.owner, roll, bonus, tripAfter, cashing, guess, shake, spicy, striking: ctx.striker === r, sliding: ctx.domino === r };
    return;
  }
  continueRoll(ctx, r, roll, bonus, tripAfter, cashing, guess, shake, spicy);
}

/** The single-die path of a main move, once the die is final. */
function continueRoll(ctx: Ctx, r: RaceRacer, raw: number, bonus: number, tripAfter: boolean, cashing: boolean, guess: 'even' | 'odd' | null, shake: boolean, spicy = false) {
  const race = ctx.s.race!;
  const ability = abilityOf(race, r);
  const terrain = kindAt(race, r);
  let roll = raw;
  let note = '';
  if (terrain === 'snow' && roll > 3) { note += ' ❄️ Deep Snow caps it at 3.'; roll = 3; }
  if (terrain === 'kelp' && roll > 1) { const h = Math.ceil(roll / 2); note += ` 🌿 Kelp halves it to ${h}.`; roll = h; }
  const uncapped = roll;
  if (isShelled(race, r) && roll > 4) { note += ` 🐌 Heavy Shell caps it at 4.`; roll = 4; }
  let die = roll;
  if (shake) {
    die = roll % 2 === 1 ? roll * 2 + 2 : 1;
    note += roll % 2 === 1 ? ` 🥤 ODD: the can explodes, ${roll * 2 + 2}!` : ' 🥤 EVEN: it fizzles, just 1.';
  }
  if (spicy && roll <= 3) { tripAfter = true; note += ' 🌶️ Too hot! Trips after.'; }
  if (terrain === 'funhouse' && (roll === 1 || roll === 6) && !shake) { die = 3; note += ' 🎭 Funhouse Carpet: move 3!'; }
  let extra = bonus;
  if (guess) {
    const right = (roll % 2 === 0) === (guess === 'even');
    extra += right ? 4 : -1;
    note += right ? ` 🔮 ${guess.toUpperCase()}: the prophecy holds, +4!` : ` 🔮 ${guess.toUpperCase()}: the prophecy fails, −1.`;
  }
  const amount = Math.max(0, die + extra);
  race.lastDice = { racer: r.id, values: [raw], note: note.trim() || undefined };
  frame(ctx, `🎲 ${label(race, r)} rolls a ${raw}.${note}`, note ? 'power' : 'info', { dice: { racer: r.id, values: [raw] }, focus: r.id });

  // After-roll powers: offer them once the die is known.
  if (ability && AFTER_ROLL.includes(ability) && r.uses > 0 && !shake && amount >= 0) {
    const ahead = active(race).filter((x) => x !== r && x.pos > r.pos).length;
    const boosted =
      ability === 'shelby' ? Math.max(0, uncapped + 2 + extra)
        : ability === 'pop' ? Math.max(0, die * 2 + extra)
          : ability === 'stretch' ? amount + Math.max(2, Math.min(4, ahead))
            : Math.max(0, 5 + extra);
    if (boosted > amount && !shake) {
      race.pending = { kind: 'boost', racer: r.id, owner: r.owner, ability, roll, amount, boosted, uses: r.uses, tripAfter };
      return;
    }
  }

  if (ability === 'cheeks' && !cashing && r.stash < 5 && amount > 0) {
    race.pending = {
      kind: 'stash', racer: r.id, owner: r.owner, roll, amount,
      max: Math.min(3, amount, 5 - r.stash), tripAfter,
    };
    return;
  }
  resolveMain(ctx, r, roll, amount, tripAfter);
}

const BOOST_TEXT: Partial<Record<RacerId, (l: string) => string>> = {
  shelby: (l) => `🐌 Shell Spin! ${l} bursts out of the shell: +2, no cap.`,
  pop: (l) => `🎈 Helium Hop! ${l} puffs up and doubles the die.`,
  stretch: (l) => `🦒 Neck Reach! ${l} stretches past the pack.`,
  pins: (l) => `💤 Steady Roll! ${l} plays dead… and it's a 5.`,
};

function endRace(ctx: Ctx) {
  const { s } = ctx;
  const race = s.race!;
  race.over = true;
  race.pending = null;
  race.after = null;
  // If the race was cut short, award by position.
  const ranked = [...race.racers].sort((a, b) =>
    (a.place ?? 99) - (b.place ?? 99) || b.pos - a.pos);
  const podium = ranked.slice(0, 2).map((r, i) => {
    const pts = i === 0 ? goldFor(s.races, s.raceNum) : silverFor(s.races, s.raceNum);
    const owner = s.players.find((p) => p.id === r.owner)!;
    owner.score += pts;
    owner.chips.push({ kind: i === 0 ? 'gold' : 'silver', pts, race: s.raceNum });
    return { racer: r.id, owner: r.owner, place: i + 1, pts };
  });
  s.results.push({ num: s.raceNum, map: race.map, podium });
  // The player with the racer farthest behind starts next race.
  const unfinished = race.racers.filter((r) => r.place === null);
  const pool = unfinished.length ? unfinished : race.racers;
  const minPos = Math.min(...pool.map((r) => r.pos));
  const last = pool.find((r) => r.pos === minPos)!;
  s.startSeat = s.players.findIndex((p) => p.id === last.owner);
  s.phase = 'raceEnd';
  log(ctx, `🏆 Race ${s.raceNum + 1} over! ${podium.map((p) => `${nameOf(p.racer)} +${p.pts}`).join(', ')}`, 'big');
}

function toChoose(ctx: Ctx) {
  const { s } = ctx;
  s.phase = 'choose';
  s.choices = Object.fromEntries(s.players.map((p) => [p.id, null]));
  // Reveal the randomized track before anyone picks a racer.
  s.nextTiles = generateTiles(MAP_BY_ID[s.map], s.raceNum, ctx.rng);
  log(ctx, `Race ${s.raceNum + 1} track revealed. Pick your racer!`, 'info');
  // Last race: only one racer left, so pick it automatically.
  for (const p of s.players) if (p.hand.length === 1) s.choices[p.id] = p.hand[0];
  if (s.players.every((p) => s.choices[p.id])) startRace(ctx);
}

// ───────────────────────────── actions ─────────────────────────────

/** Rebuilds the current racer's turn prompt (used by tests that set up a race by hand). */
export function refreshPending(s: GameState, rng: Rng = Math.random) {
  const race = s.race!;
  race.pending = makePending(newCtx(s, rng), race.racers[race.current]);
}

export function applyAction(s: GameState, playerId: string, a: Action, rng: Rng): Frame[] {
  const ctx = newCtx(s, rng);
  const player = s.players.find((p) => p.id === playerId);
  if (!player) throw new GameError('You are not seated in this game.');

  switch (a.type) {
    case 'vote': {
      const v = s.vote;
      if (s.phase !== 'vote' || !v) throw new GameError('No vote is open.');
      if (!(playerId in v.votes)) throw new GameError('Bots don’t vote.');
      if (a.map !== 'random' && !MAP_BY_ID[a.map]) throw new GameError('Unknown map.');
      v.votes[playerId] = a.map;
      if (Object.values(v.votes).every(Boolean)) resolveVote(ctx);
      break;
    }
    case 'draftPick': {
      const d = s.draft;
      if (s.phase !== 'draft' || !d) throw new GameError('Not drafting right now.');
      if (d.order[d.index] !== playerId) throw new GameError('Not your pick.');
      if (!d.pool.includes(a.racer)) throw new GameError('That racer is not available.');
      d.pool = d.pool.filter((r) => r !== a.racer);
      player.hand.push(a.racer);
      d.index++;
      log(ctx, `${player.name} drafts ${nameOf(a.racer)}.`, 'good');
      if (d.index >= d.order.length) {
        if (d.round < d.rounds) setupDraft(ctx, d.round + 1);
        else { s.draft = null; toChoose(ctx); }
      }
      break;
    }
    case 'chooseRacer': {
      if (s.phase !== 'choose') throw new GameError('Not choosing racers right now.');
      if (!player.hand.includes(a.racer)) throw new GameError('That racer is not in your hand.');
      s.choices[playerId] = a.racer;
      if (s.players.every((p) => s.choices[p.id])) startRace(ctx);
      break;
    }
    case 'roll':
    case 'item':
    case 'espressoPick':
    case 'stash':
    case 'bet':
    case 'reroll':
    case 'boost':
    case 'tile': {
      const race = s.race;
      if (s.phase !== 'race' || !race || !race.pending) throw new GameError('Nothing to do right now.');
      const pend = race.pending;
      if (pend.owner !== playerId) throw new GameError('Not your turn.');
      const r = race.racers.find((x) => x.id === pend.racer)!;
      if (a.type === 'roll') {
        if (pend.kind !== 'turn') throw new GameError('Finish your current choice first.');
        doRoll(ctx, r, a);
      } else if (a.type === 'item') {
        if (pend.kind !== 'turn') throw new GameError('Items are used before you roll.');
        useItem(ctx, r, a);
      } else if (a.type === 'espressoPick') {
        if (pend.kind !== 'espresso') throw new GameError('No dice to pick.');
        const v = pend.dice[a.index === 1 ? 1 : 0];
        race.pending = null;
        frame(ctx, `☕ ${label(race, r)} takes the ${v}.`, 'info', { focus: r.id });
        resolveMain(ctx, r, v, v + pend.bonus, false);
      } else if (a.type === 'stash') {
        if (pend.kind !== 'stash') throw new GameError('Nothing to stash.');
        const n = Math.max(0, Math.min(pend.max, Math.floor(Number(a.n) || 0)));
        race.pending = null;
        if (n) {
          r.stash += n;
          frame(ctx, `🐹 ${label(race, r)} stuffs ${n} into the cheeks (${r.stash} stored).`, 'power', { focus: r.id });
        }
        resolveMain(ctx, r, pend.roll, pend.amount - n, pend.tripAfter);
      } else if (a.type === 'reroll') {
        if (pend.kind !== 'reroll') throw new GameError('No reroll on offer.');
        race.pending = null;
        let roll = pend.roll;
        if (a.again) {
          roll = d6(rng);
          frame(ctx, `🔥 ${label(race, r)} rerolls… ${roll}!`, 'power', { dice: { racer: r.id, values: [roll] }, focus: r.id });
        }
        // The reroll is a new action, so switch the move's powers back on.
        if (pend.striking) ctx.striker = r;
        if (pend.sliding) ctx.domino = r;
        continueRoll(ctx, r, roll, pend.bonus, pend.tripAfter, pend.cashing, pend.guess, pend.shake, pend.spicy);
      } else if (a.type === 'boost') {
        if (pend.kind !== 'boost') throw new GameError('No power to use right now.');
        race.pending = null;
        if (a.use && r.uses > 0) {
          r.uses--;
          fx(ctx, r, pend.ability, `${BOOST_TEXT[pend.ability]?.(label(race, r)) ?? `${label(race, r)} uses ${RACER_BY_ID[pend.ability].power}!`} Moving ${pend.boosted} instead of ${pend.amount}.`);
        }
        const amount = a.use ? pend.boosted : pend.amount;
        if (abilityOf(race, r) === 'cheeks' && r.stash < 5 && amount > 0) {
          race.pending = { kind: 'stash', racer: r.id, owner: r.owner, roll: pend.roll, amount, max: Math.min(3, amount, 5 - r.stash), tripAfter: pend.tripAfter };
        } else {
          resolveMain(ctx, r, pend.roll, amount, pend.tripAfter);
        }
      } else if (a.type === 'tile') {
        if (pend.kind !== 'tile') throw new GameError('No tile decision right now.');
        race.pending = null;
        applyTileChoice(ctx, r, pend.tile, a.pick === 1 ? 1 : 0);
        afterMain(ctx);
      } else {
        if (pend.kind !== 'bet') throw new GameError('No bet to place.');
        if (a.call !== 'skip') {
          const call = a.call === 'lower' ? 'lower' : 'higher';
          r.uses = Math.max(0, r.uses - 1);
          race.bet = { by: r.id, call, value: pend.value };
          fx(ctx, r, 'bookie', `🐦‍⬛ Side Bet! ${label(race, r)} bets the next roll is ${call.toUpperCase()} than ${pend.value}.`);
        }
        endTurn(ctx, r);
        beginTurn(ctx);
      }
      break;
    }
    case 'continue': {
      if (s.phase !== 'raceEnd') throw new GameError('Nothing to continue.');
      s.raceNum++;
      if (s.raceNum >= s.races) {
        s.phase = 'gameOver';
        const top = Math.max(...s.players.map((p) => p.score));
        const winners = s.players.filter((p) => p.score === top).map((p) => p.name);
        log(ctx, `🎉 ${winners.join(' & ')} win${winners.length > 1 ? '' : 's'} with ${top} points!`, 'big');
      } else {
        toChoose(ctx);
      }
      break;
    }
  }
  return ctx.frames;
}

/** Strip hidden info (deck order, other players' secret choices, face-down tiles) for one viewer. */
export function viewFor(s: GameState, viewerId: string | null): GameState {
  const choices: GameState['choices'] = {};
  for (const [pid, c] of Object.entries(s.choices)) {
    choices[pid] = s.phase === 'choose' && pid !== viewerId && c ? 'hidden' : c;
  }
  return {
    ...s,
    deck: [],
    choices,
    nextTiles: s.nextTiles && maskTiles(s.nextTiles),
    race: s.race && { ...s.race, tiles: maskTiles(s.race.tiles) },
  };
}
