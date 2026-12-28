import type { RacerId } from './racers';
import type { ItemId } from './items';
import type { Lane, MapId, Tile, TileKind, VoteChoice } from './maps';

/** The most races a game can have (a 6-player game). */
export const RACES_PER_GAME = 4;
/**
 * Racers each player drafts, which is also how many races the game runs (each racer runs once):
 * 2–3 players draft 2, 4–5 players draft 3, 6 players draft 4.
 */
export const teamSize = (players: number) => (players <= 3 ? 2 : players <= 5 ? 3 : 4);
/** 6 players × 4 racers needs the 30-racer expansion; the base 20 covers up to 5 players (5 × 3). */
export const MAX_PLAYERS = 6;
export const MAX_PLAYERS_BASE = 5;
export const MIN_PLAYERS = 2;
/** Points for 1st / 2nd, per race. Later races are worth more. */
export const GOLD = [4, 5, 6, 8];
export const SILVER = [2, 3, 3, 4];
/** Points for race i of a game with `races` races: shorter games use the end of the table, so the final race always pays most. */
export const goldFor = (races: number, i: number) => GOLD[GOLD.length - races + i];
export const silverFor = (races: number, i: number) => SILVER[SILVER.length - races + i];

export const SEAT_COLORS = ['#ef5b4c', '#3f8fd8', '#4fae5a', '#9b6fd6', '#f08a24', '#e05ca8'];

export type Phase = 'lobby' | 'vote' | 'draft' | 'choose' | 'race' | 'raceEnd' | 'gameOver';

export interface Chip {
  /** star = a point from a map tile; bonus = Bling's last-place chip; spent = a point paid (pts is -1). */
  kind: 'gold' | 'silver' | 'star' | 'bonus' | 'spent';
  pts: number;
  race: number;
}

export interface Player {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  color: string;
  hand: RacerId[];
  used: RacerId[];
  score: number;
  chips: Chip[];
}

export interface RaceRacer {
  id: RacerId;
  owner: string;
  pos: number;
  tripped: boolean;
  /** Finishing place (1, 2, …) or null while still racing. */
  place: number | null;
  turns: number;
  /** Power uses left this race. */
  uses: number;
  /** Cheeks: spaces stored in cheeks. */
  stash: number;
  /** Baron von Boom: curled up, uncurls next turn. */
  charged: boolean;
  /** Raw die rolled for this racer's main move this turn (null if none). Used by Swindle. */
  lastRoll: number | null;
  /** Which route the racer is on, and which route they take at a fork. */
  lane: Lane;
  route: Lane;
  /** Blizzard Gust: power off until the end of this turn number. */
  frozenUntil: number | null;
  /** Toaster Pop: next turn pops forward 4 without rolling. */
  toaster: boolean;
  /** Campfire: may reroll the next die once. */
  campfire: boolean;
  /** Ticket Boost: +2 after the next main move. */
  ticket: boolean;
  /** Tripped by a Giant Clam (another racer landing frees them). */
  clammed: boolean;
  /** Mystery Box items held (up to MAX_ITEMS). */
  items: ItemId[];
  /** Rocket Skates: +3 on the next roll. */
  skates: boolean;
  /** Bubble Shield: blocks the next trip or knock-back. */
  shield: boolean;
}

/** An item the racer is holding, and whether it can be used right now. */
export interface ItemOffer {
  id: ItemId;
  ok: boolean;
  /** Why it can't be used, or what it will do right now. */
  note: string;
  /** Sneaky Ghost: who can be stolen from. */
  targets?: RacerId[];
}

/** The power a racer can switch on this turn. */
export interface PowerOffer {
  /** Whose power it is (Cam may be copying someone). */
  ability: RacerId;
  /** Uses left, or null when it has its own cost. */
  uses: number | null;
  /** 'instead' replaces the roll; 'before' changes the coming roll. */
  mode: 'before' | 'instead';
  /** Usable right now? */
  ok: boolean;
  /** Why it can't be used, or what it will do right now. */
  note: string;
  /** Merlin: who can be swapped with. */
  targets?: RacerId[];
  /** Madame Ink: needs an Even/Odd call. */
  guess?: boolean;
  /** How many racers it would hit, or how far it would move you (helps bots decide). */
  count?: number;
}

export type Pending =
  | {
      kind: 'turn';
      racer: RacerId;
      owner: string;
      /** Ability the racer has right now (differs from racer for Cam). */
      ability: RacerId | null;
      /** The power on offer before rolling, if any. */
      power: PowerOffer | null;
      /** Baron: already charged, so this turn uncurls (2 dice +1). */
      uncurl: boolean;
      /** Fork ahead: which route to take. */
      route: { main: string; alt: string; current: Lane } | null;
      /** Terrain under the racer that changes this roll (Butter Slick, Deep Snow…). */
      terrain: TileKind[];
      /** Campfire: a reroll is available after this roll. */
      reroll: boolean;
      /** Items in hand, in the same order as the racer's `items`. */
      items: ItemOffer[];
    }
  | { kind: 'espresso'; racer: RacerId; owner: string; dice: [number, number]; bonus: number }
  /** Campfire: keep or reroll the die. The rest is whatever the racer switched on before rolling (Strike's bowl, Domino's slide…). */
  | { kind: 'reroll'; racer: RacerId; owner: string; roll: number; bonus: number; tripAfter: boolean; cashing: boolean; guess: 'even' | 'odd' | null; shake: boolean; spicy: boolean; striking: boolean; sliding: boolean }
  /** A map tile that asks for a decision (Hot Stovetop, Prize Wheel, Toll Booth). */
  | { kind: 'tile'; racer: RacerId; owner: string; tile: 'stovetop' | 'prize' | 'toll'; canPay: boolean }
  /** A power that can be used after seeing the die (Shelby, Pop, Stretch, Pins). */
  | { kind: 'boost'; racer: RacerId; owner: string; ability: RacerId; roll: number; amount: number; boosted: number; uses: number; tripAfter: boolean }
  /** Cheeks after rolling: how much of the move to stash. */
  | { kind: 'stash'; racer: RacerId; owner: string; roll: number; amount: number; max: number; tripAfter: boolean }
  /** Bookie after the main move: Higher or Lower on the next roll. */
  | { kind: 'bet'; racer: RacerId; owner: string; value: number; uses: number };

export interface RaceState {
  num: number;
  map: MapId;
  /** Progress index of the finish line. */
  finish: number;
  /** Tiles by cell key (see cellKey). */
  tiles: Record<string, Tile>;
  /** In turn order. */
  racers: RaceRacer[];
  current: number;
  /** Cell keys with Clawd's mud. */
  mud: string[];
  /** Cell keys with a Banana Peel. */
  peels: string[];
  /** The current racer already used an item this turn. */
  itemUsed: boolean;
  remix: { by: RacerId } | null;
  /** Clover's Jinx: opponents' main moves are 2 shorter until Clover's next turn. */
  jinx: { by: RacerId } | null;
  /** Judge Gavel's Speed Limit: opponents' main moves are capped at 3 until Gavel's next turn. */
  limit: { by: RacerId } | null;
  /** Bookie's open side bet on the next racer's roll. */
  bet: { by: RacerId; call: 'higher' | 'lower'; value: number } | null;
  pending: Pending | null;
  /** The rest of a main move, waiting on a tile decision. */
  after: { racer: RacerId; value: number | null; tripAfter: boolean; tickets: RacerId[] } | null;
  turnNo: number;
  over: boolean;
  lastDice: { racer: RacerId; values: number[]; note?: string } | null;
}

export interface DraftState {
  round: number;
  /** Draft rounds this game: each gives everyone up to 2 picks (snake), so teams of 3 end with a 1-pick round. */
  rounds: number;
  pool: RacerId[];
  order: string[];
  index: number;
}

export interface RaceResult {
  num: number;
  map: MapId;
  podium: { racer: RacerId; owner: string; place: number; pts: number }[];
}

export type Tone = 'info' | 'good' | 'bad' | 'power' | 'big';

export interface LogLine {
  id: number;
  text: string;
  tone: Tone;
}

export interface GameState {
  code: string;
  phase: Phase;
  hostId: string;
  players: Player[];
  draft: DraftState | null;
  /** Hidden racer choices: other players see 'hidden' until reveal. */
  choices: Record<string, RacerId | 'hidden' | null>;
  raceNum: number;
  /** Races this game (= racers per team), fixed when the host starts. */
  races: number;
  race: RaceState | null;
  results: RaceResult[];
  log: LogLine[];
  startSeat: number;
  deck: RacerId[];
  logSeq: number;
  /** Include the 10 expansion racers (#21–#30). */
  expansion: boolean;
  /** Map vote before the game: only human players vote. */
  vote: { votes: Record<string, VoteChoice | null>; winner: MapId | null; tally: Partial<Record<VoteChoice, number>> } | null;
  /** The map this game is raced on. */
  map: MapId;
  /** Tiles for the next race, revealed before racers are chosen. */
  nextTiles: Record<string, Tile> | null;
}

export interface FrameRacer {
  id: RacerId;
  pos: number;
  lane: Lane;
  tripped: boolean;
  place: number | null;
  items: ItemId[];
  shield: boolean;
}

/** One animation beat of a turn, replayed by every client. */
export interface Frame {
  text: string;
  tone: Tone;
  racers: FrameRacer[];
  mud: string[];
  peels: string[];
  tiles: Record<string, Tile>;
  dice?: { racer: RacerId; values: number[] };
  focus?: RacerId;
  /** A power going off: shown as a big effect in the middle of the board. */
  fx?: { racer: RacerId; ability: RacerId; name: string; trait?: boolean; item?: ItemId };
  /** An item just picked up: it pops up over the racer's token. */
  got?: { racer: RacerId; item: ItemId };
}

export type Action =
  | { type: 'draftPick'; racer: RacerId }
  | { type: 'chooseRacer'; racer: RacerId }
  | {
      type: 'roll';
      /** Use the power on offer. */
      power?: boolean;
      /** Merlin's swap target. */
      target?: RacerId;
      /** Madame Ink's call. */
      guess?: 'even' | 'odd';
      /** Which way to go at a fork. */
      route?: Lane;
    }
  /** Use a held item before rolling. `route` keeps the fork choice made so far. */
  | { type: 'item'; index: number; target?: RacerId; route?: Lane }
  /** After seeing the die: use the after-roll power or not. */
  | { type: 'boost'; use: boolean }
  | { type: 'reroll'; again: boolean }
  /** Tile decision: 0 = first option (forward / move 2 / pay), 1 = second (back / point / trip). */
  | { type: 'tile'; pick: 0 | 1 }
  | { type: 'vote'; map: VoteChoice }
  | { type: 'espressoPick'; index: 0 | 1 }
  | { type: 'stash'; n: number }
  | { type: 'bet'; call: 'higher' | 'lower' | 'skip' }
  | { type: 'continue' };

export type HostCommand =
  | { type: 'addBot' }
  | { type: 'removePlayer'; playerId: string }
  | { type: 'start' }
  | { type: 'setExpansion'; on: boolean }
  | { type: 'endVote' }
  | { type: 'playAgain' };

/** How long a token takes per space it walks. */
export const STEP_MS = 170;

/** How long a frame plays on screen; the server waits this long before bots act. */
export function frameDuration(prev: Frame | null, f: Frame): number {
  let maxSteps = 0;
  if (prev) {
    for (const r of f.racers) {
      const p = prev.racers.find((x) => x.id === r.id);
      if (p) maxSteps = Math.max(maxSteps, Math.abs(r.pos - p.pos));
    }
  }
  return 900 + Math.min(maxSteps, 12) * STEP_MS + (f.dice ? 900 : 0) + (f.fx ? (f.fx.trait ? 1300 : 1900) : 0);
}

export function framesDuration(frames: Frame[]): number {
  let t = 0;
  let prev: Frame | null = null;
  for (const f of frames) {
    t += frameDuration(prev, f);
    prev = f;
  }
  return t;
}
