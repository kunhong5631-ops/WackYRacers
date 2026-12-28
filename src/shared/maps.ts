/**
 * Maps: a fixed skeleton (length, shape, branches) plus pools of tiles that are randomly
 * scattered over the track before every race.
 */

export type Pool = 'material' | 'trap' | 'utility';

export type TileKind =
  // Every map
  | 'mystery'
  // Classic Stadium
  | 'rock' | 'star' | 'arrow'
  // Zero-G Asteroid Belt
  | 'moonDust' | 'gravity' | 'solar' | 'crater' | 'tractor' | 'airlock' | 'wormhole' | 'thruster' | 'starShard'
  // Avalanche Ridge
  | 'ice' | 'snow' | 'scree' | 'snowball' | 'thinIce' | 'blizzard' | 'skiLift' | 'campfire' | 'zipLine'
  // Chaos Kitchen Counter
  | 'butter' | 'honey' | 'stovetop' | 'mousetrap' | 'rollingPin' | 'pepper' | 'toaster' | 'sugarCube' | 'blender'
  // Coral Reef Rapids
  | 'jetStream' | 'kelp' | 'bubble' | 'clam' | 'whirlpool' | 'jellyfish' | 'geyser' | 'chest' | 'turtle'
  // Clockwork Carnival
  | 'conveyor' | 'bounce' | 'funhouse' | 'pie' | 'trapdoor' | 'toll' | 'prize' | 'mirror' | 'ticket'
  // Magma Foundry
  | 'obsidian' | 'ash' | 'bridge' | 'lava' | 'steam' | 'stalactite' | 'minecart' | 'goldVein' | 'fan';

export interface Tile {
  kind: TileKind;
  /** Arrow distance, or a conveyor belt's direction (+1 / -1). */
  n?: number;
  /** Wormhole: the linked cell. */
  link?: string;
  /** Ash-Covered Tile: what is underneath. Never sent to clients until flipped. */
  hidden?: TileKind;
  /** One-shot tiles: claimed / sprung / cracked / fallen. */
  used?: boolean;
  /** Crumbling Bridge: racers who crossed. Gold Vein: racers who collected. */
  by?: string[];
}

export interface TileInfo { name: string; emoji: string; pool: Pool; text: string }

export const TILE_INFO: Record<TileKind, TileInfo> = {
  mystery: { name: 'Mystery Box', emoji: '🎁', pool: 'utility', text: 'Pass or stop here to grab a random item. You can hold 2.' },

  rock: { name: 'Rock', emoji: '🪨', pool: 'trap', text: 'Stop here and you trip.' },
  star: { name: 'Star', emoji: '⭐', pool: 'utility', text: 'Stop here for +1 point.' },
  arrow: { name: 'Arrow', emoji: '➡️', pool: 'material', text: 'Stop here to move the number shown.' },

  moonDust: { name: 'Moon Dust', emoji: '🌫️', pool: 'material', text: 'Low friction: whenever you stop here, slide 1 extra space forward.' },
  gravity: { name: 'Heavy Gravity Plate', emoji: '🧲', pool: 'material', text: 'Leaving this space costs 1 extra movement.' },
  solar: { name: 'Solar Strip', emoji: '☀️', pool: 'material', text: 'Passing over this space without stopping adds +1 to your move.' },
  crater: { name: 'Meteor Crater', emoji: '☄️', pool: 'trap', text: 'Stopping here trips you.' },
  tractor: { name: 'Tractor Beam', emoji: '🛸', pool: 'trap', text: 'Stop here: the nearest racer within 3 behind you is pulled onto your space. If there is none, you are yanked 2 back.' },
  airlock: { name: 'Airlock Leak', emoji: '💨', pool: 'trap', text: 'Stop here: every racer on this space is blasted 2 back.' },
  wormhole: { name: 'Wormhole', emoji: '🌀', pool: 'utility', text: 'Comes in a linked pair. Stop on one to warp to the other.' },
  thruster: { name: 'Thruster Pad', emoji: '🚀', pool: 'utility', text: 'Stop here to launch 3 spaces forward.' },
  starShard: { name: 'Star Shard', emoji: '💠', pool: 'utility', text: 'The first racer to stop here gets +1 point.' },

  ice: { name: 'Glacier Ice', emoji: '🧊', pool: 'material', text: 'Stop here and slide forward until you reach a space that isn’t ice.' },
  snow: { name: 'Deep Snow', emoji: '❄️', pool: 'material', text: 'Start your turn here and your die roll is capped at 3.' },
  scree: { name: 'Loose Scree', emoji: '🪨', pool: 'material', text: 'Standing here, each time another racer passes you, you tumble 1 back.' },
  snowball: { name: 'Snowball Trigger', emoji: '⛄', pool: 'trap', text: 'Stop here: you trip, and the snowball trips anyone on the 2 spaces behind.' },
  thinIce: { name: 'Thin Ice', emoji: '🥶', pool: 'trap', text: 'Safe for one. If a second racer stops here it cracks: both go 2 back.' },
  blizzard: { name: 'Blizzard Gust', emoji: '🌨️', pool: 'trap', text: 'Stop here: your power is frozen until the end of your next turn.' },
  skiLift: { name: 'Ski Lift', emoji: '🚡', pool: 'utility', text: 'Stop here to ride 4 spaces forward, sailing over everything.' },
  campfire: { name: 'Campfire', emoji: '🔥', pool: 'utility', text: 'Stop here: clears a trip, and you may reroll your next die once.' },
  zipLine: { name: 'Zip-Line Anchor', emoji: '🪢', pool: 'utility', text: 'Stop here while someone is ahead of you to zip 2 forward.' },

  butter: { name: 'Butter Slick', emoji: '🧈', pool: 'material', text: 'Start your turn here for +2 to your main move.' },
  honey: { name: 'Spilled Honey', emoji: '🍯', pool: 'material', text: 'Start your turn here for −1 to your main move.' },
  stovetop: { name: 'Hot Stovetop', emoji: '🍳', pool: 'material', text: 'Too hot! Stop here and hop 1 forward or 1 back (your choice).' },
  mousetrap: { name: 'Mousetrap', emoji: '🪤', pool: 'trap', text: 'Trips the first racer who stops here, then is harmless.' },
  rollingPin: { name: 'Rolling Pin', emoji: '🥖', pool: 'trap', text: 'Stop here: everyone on this space and the one behind goes 1 back.' },
  pepper: { name: 'Pepper Cloud', emoji: '🌶️', pool: 'trap', text: 'Stop here and sneeze 2 spaces back.' },
  toaster: { name: 'Toaster Pop', emoji: '🍞', pool: 'utility', text: 'Stop here: next turn you skip the roll and pop 4 forward.' },
  sugarCube: { name: 'Sugar Cube', emoji: '🍬', pool: 'utility', text: 'The first racer to stop here gets +1 point.' },
  blender: { name: 'Blender Gamble', emoji: '🥤', pool: 'utility', text: 'Stop here and roll: 4–6 shoots you 3 ahead, 1–3 spins you 1 back.' },

  jetStream: { name: 'Jet Stream', emoji: '🌊', pool: 'material', text: 'Any move that passes over or stops here gains +1.' },
  kelp: { name: 'Kelp Tangle', emoji: '🌿', pool: 'material', text: 'Start your turn here and your die roll is halved (rounded up).' },
  bubble: { name: 'Bubble Cushion', emoji: '🫧', pool: 'material', text: 'While here, other racers can’t trip, pull or push you back.' },
  clam: { name: 'Giant Clam', emoji: '🦪', pool: 'trap', text: 'Stop here and trip, until another racer lands here and frees you.' },
  whirlpool: { name: 'Whirlpool', emoji: '🌀', pool: 'trap', text: 'Stop here: racers 1 space away are sucked in, then everyone here spins 1 back.' },
  jellyfish: { name: 'Jellyfish Drift', emoji: '🪼', pool: 'trap', text: 'You can’t pass through: your move ends here.' },
  geyser: { name: 'Geyser Vent', emoji: '⛲', pool: 'utility', text: 'Stop here to warp 3 ahead, passing no one.' },
  chest: { name: 'Sunken Chest', emoji: '💰', pool: 'utility', text: 'The first racer to stop here gets +1 point.' },
  turtle: { name: 'Sea Turtle Taxi', emoji: '🐢', pool: 'utility', text: 'Standing here, if a racer passes you, you hitch a ride to where they land.' },

  conveyor: { name: 'Conveyor Belt', emoji: '⏩', pool: 'material', text: 'At the end of every round, racers on the belt shift 1 in its direction.' },
  bounce: { name: 'Bounce House', emoji: '🏰', pool: 'material', text: 'Stop here to spring 2 forward.' },
  funhouse: { name: 'Funhouse Carpet', emoji: '🎭', pool: 'material', text: 'Roll a 1 or a 6 from this space and you move 3 instead.' },
  pie: { name: 'Pie Cannon', emoji: '🥧', pool: 'trap', text: 'Stop here: a pie knocks the leader 1 back (even if that’s you).' },
  trapdoor: { name: 'Trapdoor', emoji: '🕳️', pool: 'trap', text: 'Stop here: drop back to the nearest plain space (up to 4 back).' },
  toll: { name: 'Toll Booth', emoji: '🎟️', pool: 'trap', text: 'Stop here: pay 1 point, or trip.' },
  prize: { name: 'Prize Wheel', emoji: '🎡', pool: 'utility', text: 'Stop here and choose: move 2 forward, or take +1 point.' },
  mirror: { name: 'Mirror Portal', emoji: '🪞', pool: 'utility', text: 'Stop here to swap places with the closest racer (ahead or behind).' },
  ticket: { name: 'Ticket Boost', emoji: '🎫', pool: 'utility', text: 'Stop here: after your next main move, move 2 more.' },

  obsidian: { name: 'Cooled Obsidian', emoji: '⬛', pool: 'material', text: 'While here, you can’t be moved backward or swapped.' },
  ash: { name: 'Ash-Covered Tile', emoji: '❔', pool: 'material', text: 'Face-down! Flips over to reveal its tile when a racer first steps on it.' },
  bridge: { name: 'Crumbling Bridge', emoji: '🌉', pool: 'material', text: 'Safe for the first two racers to cross. After that, stopping here trips you.' },
  lava: { name: 'Lava Geyser', emoji: '🌋', pool: 'trap', text: 'Erupts whenever anyone rolls a 6: everyone on it goes 2 back.' },
  steam: { name: 'Steam Exhaust', emoji: '♨️', pool: 'trap', text: 'Land here with a move of 5 or more and you trip.' },
  stalactite: { name: 'Falling Stalactite', emoji: '🗿', pool: 'trap', text: 'Trips the first racer who stops here, then becomes a boulder: passing over costs 1.' },
  minecart: { name: 'Minecart Boost', emoji: '🛒', pool: 'utility', text: 'Stop here to ride 4 forward, bumping everyone you pass 1 back.' },
  goldVein: { name: 'Gold Vein', emoji: '🪙', pool: 'utility', text: 'Entering here ends your move, but you mine +2 points (once per racer).' },
  fan: { name: 'Exhaust Fan', emoji: '🌬️', pool: 'utility', text: 'Stop here: every racer up to 3 spaces ahead is blown 1 back.' },
};

export type MapId = 'asteroid' | 'avalanche' | 'kitchen' | 'reef' | 'carnival' | 'foundry' | 'classic';
export type VoteChoice = MapId | 'random';

export interface AltRoute {
  /** The fork space on the main path. */
  from: number;
  /** Where the alternate route rejoins the main path. */
  to: number;
  /** Spaces on the alternate route. Its cells count as progress from+1 … from+len. */
  len: number;
  name: string;
  mainName: string;
  /** Only enterable by a move that starts on the fork space. */
  startOnly: boolean;
  /** Tile mix on the alternate route and on the main path beside it. */
  altMix: Record<Pool, number>;
  mainMix?: Record<Pool, number>;
}

export type MapSize = 'Small' | 'Medium' | 'Large';
/** Small: up to 33 spaces. Medium: 34–36. Large: 37 or more. */
export const sizeFor = (finish: number): MapSize => (finish <= 33 ? 'Small' : finish <= 36 ? 'Medium' : 'Large');

export interface MapDef {
  id: MapId;
  name: string;
  theme: string;
  emoji: string;
  /** Derived from the main route's length (see sizeFor), so the label always matches the space count. */
  size: MapSize;
  /** Spaces on the default route (shown to players). */
  spaces: number;
  /** Progress index of the finish line. */
  finish: number;
  pace: string;
  blurb: string;
  pools: Record<Pool, TileKind[]>;
  alt?: AltRoute;
  /** Two main-path spaces that are the same physical space (figure-eight). */
  crossing?: [number, number];
  /** Share of eligible spaces that get a tile. */
  density: number;
  /** Tile kinds that prefer the middle zone. */
  midFavourites?: TileKind[];
}

const MIX: Record<Pool, number> = { material: 0.38, trap: 0.32, utility: 0.3 };

export const MAPS: MapDef[] = ([] as Omit<MapDef, 'size'>[]).concat([
  {
    id: 'asteroid', name: 'Zero-G Asteroid Belt', theme: 'Space', emoji: '🪐', spaces: 36, finish: 36,
    pace: 'Fast momentum, warping and risky shortcuts',
    blurb: 'A winding path hopping across drifting space rocks. Start a move on the junction to risk the trap-strewn Spacewalk Shortcut (2 spaces quicker).',
    pools: {
      material: ['moonDust', 'gravity', 'solar'],
      trap: ['crater', 'tractor', 'airlock'],
      utility: ['wormhole', 'thruster', 'starShard'],
    },
    alt: {
      from: 15, to: 22, len: 4, name: 'Spacewalk Shortcut', mainName: 'Crater Loop', startOnly: true,
      altMix: { material: 0.2, trap: 0.6, utility: 0.2 },
    },
    density: 0.38,
  },
  {
    id: 'avalanche', name: 'Avalanche Ridge', theme: 'Mountains', emoji: '🏔️', spaces: 34, finish: 34,
    pace: 'Uphill grind into a slippery downhill plunge',
    blurb: 'A zigzag climb up a freezing peak bunches everyone up, then a plunge slingshots them down to the cabin.',
    pools: {
      material: ['ice', 'snow', 'scree'],
      trap: ['snowball', 'thinIce', 'blizzard'],
      utility: ['skiLift', 'campfire', 'zipLine'],
    },
    density: 0.38,
  },
  {
    id: 'kitchen', name: 'Chaos Kitchen Counter', theme: 'Giant Kitchen', emoji: '🍳', spaces: 32, finish: 32,
    pace: 'A quick sprint packed with bouncy hazards',
    blurb: 'Shrunk to mouse size, racers dart past spills and sizzling cookware on an S-bend around the cutting board.',
    pools: {
      material: ['butter', 'honey', 'stovetop'],
      trap: ['mousetrap', 'rollingPin', 'pepper'],
      utility: ['toaster', 'sugarCube', 'blender'],
    },
    density: 0.42,
  },
  {
    id: 'reef', name: 'Coral Reef Rapids', theme: 'Underwater', emoji: '🐠', spaces: 34, finish: 34,
    pace: 'Split paths trading speed for safety and points',
    blurb: 'At the split, pick the Upper Reef (3 spaces shorter, full of traps) or the Deep Trench (longer, full of goodies).',
    pools: {
      material: ['jetStream', 'kelp', 'bubble'],
      trap: ['clam', 'whirlpool', 'jellyfish'],
      utility: ['geyser', 'chest', 'turtle'],
    },
    alt: {
      from: 10, to: 26, len: 12, name: 'Upper Reef', mainName: 'Deep Trench', startOnly: false,
      altMix: { material: 0.2, trap: 0.65, utility: 0.15 },
      mainMix: { material: 0.2, trap: 0.1, utility: 0.7 },
    },
    density: 0.38,
  },
  {
    id: 'carnival', name: 'Clockwork Carnival', theme: 'Fairground', emoji: '🎡', spaces: 38, finish: 38,
    pace: 'A figure-eight crossing that forces collisions',
    blurb: 'A boardwalk shaped like a figure-eight: leaders cross the centre again while stragglers are still on their first loop.',
    pools: {
      material: ['conveyor', 'bounce', 'funhouse'],
      trap: ['pie', 'trapdoor', 'toll'],
      utility: ['prize', 'mirror', 'ticket'],
    },
    crossing: [11, 26],
    density: 0.38,
  },
  {
    id: 'foundry', name: 'Magma Foundry', theme: 'Volcanic Mine', emoji: '🌋', spaces: 40, finish: 40,
    pace: 'Shifting terrain and high-stakes minecart bursts',
    blurb: 'A sprawling mine snaking between rivers of molten lava, with a rickety minecart rail along the middle stretch.',
    pools: {
      material: ['obsidian', 'ash', 'bridge'],
      trap: ['lava', 'steam', 'stalactite'],
      utility: ['minecart', 'goldVein', 'fan'],
    },
    density: 0.38,
    midFavourites: ['minecart'],
  },
  {
    id: 'classic', name: 'Classic Stadium', theme: 'Stadium', emoji: '🏟️', spaces: 30, finish: 30,
    pace: 'The original oval: clean sprints and bramble chaos',
    blurb: 'Races alternate between Sunnyside Sprint (nothing but mystery boxes) and Bramble Gauntlet (rocks, stars and arrows).',
    pools: { material: ['arrow'], trap: ['rock'], utility: ['star'] },
    density: 0,
  },
]).map((m) => ({ ...m, size: sizeFor(m.finish) }));

export const MAP_BY_ID = Object.fromEntries(MAPS.map((m) => [m.id, m])) as Record<MapId, MapDef>;

export function raceTitle(map: MapId, raceNum: number): string {
  if (map === 'classic') return raceNum % 2 === 0 ? 'Sunnyside Sprint' : 'Bramble Gauntlet';
  return MAP_BY_ID[map].name;
}

// ───────────────────────────── path ─────────────────────────────

export type Lane = 'main' | 'alt';
export interface Loc { pos: number; lane: Lane }

/** The physical space a location is on. Tiles, mud and "same space" checks use this. */
export function cellKey(m: MapDef, pos: number, lane: Lane): string {
  if (lane === 'alt') return `a${pos}`;
  if (m.crossing && pos === m.crossing[1]) return String(m.crossing[0]);
  return String(pos);
}

export function stepFwd(m: MapDef, at: Loc, route: Lane, startOfMove: boolean): Loc {
  const a = m.alt;
  if (a && at.lane === 'alt') return at.pos >= a.from + a.len ? { pos: a.to, lane: 'main' } : { pos: at.pos + 1, lane: 'alt' };
  if (a && at.pos === a.from && route === 'alt' && (!a.startOnly || startOfMove)) return { pos: a.from + 1, lane: 'alt' };
  return { pos: Math.min(at.pos + 1, m.finish), lane: 'main' };
}

export function stepBack(m: MapDef, at: Loc): Loc {
  const a = m.alt;
  if (a && at.lane === 'alt') return at.pos <= a.from + 1 ? { pos: a.from, lane: 'main' } : { pos: at.pos - 1, lane: 'alt' };
  return { pos: Math.max(0, at.pos - 1), lane: 'main' };
}

/** Every location of the map, in drawing order (main path, then the alternate route). */
export function allLocs(m: MapDef): Loc[] {
  const out: Loc[] = [];
  for (let p = 0; p <= m.finish; p++) out.push({ pos: p, lane: 'main' });
  if (m.alt) for (let p = m.alt.from + 1; p <= m.alt.from + m.alt.len; p++) out.push({ pos: p, lane: 'alt' });
  return out;
}

/** Cells reachable 1…n steps forward (either route), with their distance. */
export function cellsAhead(m: MapDef, from: Loc, n: number): Map<string, number> {
  const out = new Map<string, number>();
  let frontier: Loc[] = [from];
  for (let d = 1; d <= n; d++) {
    const next: Loc[] = [];
    for (const l of frontier) {
      for (const route of ['main', 'alt'] as Lane[]) {
        const s = stepFwd(m, l, route, d === 1);
        if (s.pos === l.pos && s.lane === l.lane) continue;
        const k = cellKey(m, s.pos, s.lane);
        if (!out.has(k)) { out.set(k, d); next.push(s); }
      }
    }
    frontier = next;
  }
  return out;
}

export function cellsBehind(m: MapDef, from: Loc, n: number): Map<string, number> {
  const out = new Map<string, number>();
  let at = from;
  for (let d = 1; d <= n; d++) {
    const s = stepBack(m, at);
    if (s.pos === at.pos && s.lane === at.lane) break;
    out.set(cellKey(m, s.pos, s.lane), d);
    at = s;
  }
  return out;
}

export function locOfKey(key: string): Loc {
  return key.startsWith('a') ? { pos: Number(key.slice(1)), lane: 'alt' } : { pos: Number(key), lane: 'main' };
}

/** Cells walked from one location to another (for animating tokens). Null if not a simple walk. */
export function walk(m: MapDef, from: Loc, to: Loc, max = 40): Loc[] | null {
  if (from.pos === to.pos && from.lane === to.lane) return [from];
  // Forward, trying both routes at the fork.
  for (const route of ['main', 'alt'] as Lane[]) {
    const path = [from];
    let at = from;
    for (let i = 0; i < max; i++) {
      const s = stepFwd(m, at, route, i === 0);
      if (s.pos === at.pos && s.lane === at.lane) break;
      path.push(s);
      at = s;
      if (at.pos === to.pos && at.lane === to.lane) return path;
    }
  }
  const path = [from];
  let at = from;
  for (let i = 0; i < max; i++) {
    const s = stepBack(m, at);
    if (s.pos === at.pos && s.lane === at.lane) break;
    path.push(s);
    at = s;
    if (at.pos === to.pos && at.lane === to.lane) return path;
  }
  return null;
}

// ───────────────────────────── randomization ─────────────────────────────

type Rng = () => number;

function pickWeighted<T extends string>(w: Record<T, number>, rng: Rng): T {
  const entries = Object.entries(w) as [T, number][];
  let t = rng() * entries.reduce((s, [, v]) => s + v, 0);
  for (const [k, v] of entries) { if ((t -= v) <= 0) return k; }
  return entries[0][0];
}

const POINT_TILES: TileKind[] = ['starShard', 'sugarCube', 'chest'];

export function classicTiles(raceNum: number): Record<string, Tile> {
  if (raceNum % 2 === 0) return {};
  const t: Record<string, Tile> = {};
  const put = (p: number, tile: Tile) => { t[String(p)] = tile; };
  [4, 13, 21, 28].forEach((p) => put(p, { kind: 'star' }));
  [7, 16, 25].forEach((p) => put(p, { kind: 'rock' }));
  put(10, { kind: 'arrow', n: 3 }); put(19, { kind: 'arrow', n: -2 }); put(23, { kind: 'arrow', n: 2 }); put(27, { kind: 'arrow', n: -3 });
  return t;
}

/**
 * Fill a map's dynamic slots. Guardrails from the design guide:
 * 1. Opening / Mid-Track / Home Stretch each draw their own quota.
 * 2. Spaces 1–2 and the space before the finish stay neutral.
 * 3. No two traps next to each other.
 * 4. Roughly half the track stays neutral.
 */
export function generateTiles(m: MapDef, raceNum: number, rng: Rng): Record<string, Tile> {
  const tiles = mapTiles(m, raceNum, rng);
  addMysteryBoxes(m, tiles, rng);
  return tiles;
}

/** Mystery boxes on the main route, spread evenly from start to finish. */
const BOXES = 4;

/** Puts mystery boxes on plain spaces. The alternate route gets one too, so neither side of a fork misses out. */
function addMysteryBoxes(m: MapDef, tiles: Record<string, Tile>, rng: Rng) {
  const put = (lane: Lane, first: number, last: number) => {
    const target = first + (last - first) * (0.3 + rng() * 0.4);
    const slots: { key: string; off: number }[] = [];
    for (let pos = first; pos <= last; pos++) {
      const key = cellKey(m, pos, lane);
      if (tiles[key]?.kind === 'wormhole' || (lane === 'main' && m.crossing?.includes(pos))) continue;
      // Plain spaces first; a stretch with none gives up a tile.
      slots.push({ key, off: Math.abs(pos - target) + (tiles[key] ? 100 : 0) });
    }
    slots.sort((a, b) => a.off - b.off);
    if (slots.length) tiles[slots[0].key] = { kind: 'mystery' };
  };
  const lo = 3, span = (m.finish - 1 - lo) / BOXES;
  for (let i = 0; i < BOXES; i++) put('main', Math.round(lo + i * span), Math.round(lo + (i + 1) * span) - 1);
  if (m.alt) put('alt', m.alt.from + 1, m.alt.from + m.alt.len);
}

function mapTiles(m: MapDef, raceNum: number, rng: Rng): Record<string, Tile> {
  if (m.id === 'classic') return classicTiles(raceNum);
  const tiles: Record<string, Tile> = {};
  const a = m.alt;
  interface Slot { key: string; loc: Loc; zone: number; mix: Record<Pool, number> }
  const slots: Slot[] = [];
  const third = (m.finish - 4) / 3;
  for (const loc of allLocs(m)) {
    if (loc.lane === 'main' && (loc.pos < 3 || loc.pos > m.finish - 2)) continue;
    if (loc.lane === 'main' && m.crossing && loc.pos === m.crossing[1]) continue;
    const zone = Math.min(2, Math.floor((loc.pos - 3) / third));
    let mix = MIX;
    if (a && loc.lane === 'alt') mix = a.altMix;
    else if (a?.mainMix && loc.pos > a.from && loc.pos < a.to) mix = a.mainMix;
    slots.push({ key: cellKey(m, loc.pos, loc.lane), loc, zone, mix });
  }
  const free = (k: string) => !tiles[k] && slots.some((s) => s.key === k);
  // Adjacency in both directions (a shortcut's last space touches the space it rejoins).
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => { if (!adj.has(a)) adj.set(a, new Set()); adj.get(a)!.add(b); };
  for (const loc of allLocs(m)) {
    const k = cellKey(m, loc.pos, loc.lane);
    for (const n of cellsAhead(m, loc, 1).keys()) { link(k, n); link(n, k); }
  }
  const trapNear = (loc: Loc) => [...(adj.get(cellKey(m, loc.pos, loc.lane)) ?? [])].some((k) => tiles[k] && TILE_INFO[tiles[k].kind].pool === 'trap');
  const count = (k: TileKind) => Object.values(tiles).filter((t) => t.kind === k).length;

  for (let zone = 0; zone < 3; zone++) {
    const zs = slots.filter((s) => s.zone === zone);
    let quota = Math.round(zs.length * m.density);
    const order = [...zs].sort(() => rng() - 0.5);
    for (const slot of order) {
      if (quota <= 0) break;
      if (tiles[slot.key]) continue;
      for (let attempt = 0; attempt < 6; attempt++) {
        const pool = pickWeighted(slot.mix, rng);
        let options = m.pools[pool];
        if (zone === 1 && m.midFavourites) options = [...options, ...m.midFavourites.filter((k) => options.includes(k))];
        const kind = options[Math.floor(rng() * options.length)];
        if (pool === 'trap' && trapNear(slot.loc)) continue;
        if (POINT_TILES.includes(kind) && count(kind) >= (m.id === 'reef' ? 3 : 2)) continue;
        if (kind === 'wormhole') {
          if (count('wormhole') > 0) continue;
          const partner = slots.find((s) => s.loc.lane === 'main' && free(s.key) && Math.abs(s.loc.pos - slot.loc.pos) >= 6 && s.zone !== zone);
          if (!partner) continue;
          tiles[slot.key] = { kind, link: partner.key };
          tiles[partner.key] = { kind, link: slot.key };
          quota -= 2;
          break;
        }
        const tile: Tile = { kind };
        if (kind === 'ash') {
          const under = [...m.pools.material, ...m.pools.trap, ...m.pools.utility].filter((k) => k !== 'ash');
          tile.hidden = under[Math.floor(rng() * under.length)];
        }
        if (kind === 'conveyor') tile.n = rng() < 0.5 ? 1 : -1;
        tiles[slot.key] = tile;
        quota--;
        // Materials can spawn as 2–3 tile strips.
        if (pool === 'material' && kind !== 'ash' && rng() < 0.4) {
          const extra = rng() < 0.5 ? 1 : 2;
          let at = slot.loc;
          for (let i = 0; i < extra && quota > 0; i++) {
            const nxt = stepFwd(m, at, at.lane, false);
            const k = cellKey(m, nxt.pos, nxt.lane);
            if (!free(k)) break;
            tiles[k] = { ...tile };
            quota--;
            at = nxt;
          }
        }
        break;
      }
    }
  }
  return tiles;
}

/** What clients may see: face-down ash stays a mystery. */
export function maskTiles(tiles: Record<string, Tile>): Record<string, Tile> {
  const out: Record<string, Tile> = {};
  for (const [k, t] of Object.entries(tiles)) out[k] = t.hidden ? { kind: t.kind } : t;
  return out;
}
