/**
 * Mystery box items. Racers pick one up each time they pass or stop on a Mystery Box, hold up to
 * MAX_ITEMS, and may use one per turn before rolling. The effects live in `useItem()` in engine.ts.
 */

/** Items a racer can hold at once. With full hands, boxes are passed by untouched. */
export const MAX_ITEMS = 2;

export type ItemId = 'skates' | 'peel' | 'firework' | 'storm' | 'shield' | 'wand' | 'jetpack' | 'ghost';

export interface ItemInfo {
  name: string;
  emoji: string;
  text: string;
  /**
   * How likely a box is to hold it (relative to the other items), for a racer at `back` in the
   * standings: 0 is the leader, 1 is last. Racers at the back find stronger items.
   */
  weight: (back: number) => number;
}

export const ITEMS: Record<ItemId, ItemInfo> = {
  skates: { name: 'Rocket Skates', emoji: '🛼', text: '+3 to your next roll.', weight: () => 3 },
  peel: { name: 'Banana Peel', emoji: '🍌', text: 'Drop it on your space. The next racer to pass over it loses 2 movement, or trips if they stop on it.', weight: (b) => 4 - 3 * b },
  shield: { name: 'Bubble Shield', emoji: '🛡️', text: 'Pops to block the next item, trip or knock-back that hits you.', weight: (b) => 3 - 1.5 * b },
  firework: { name: 'Homing Firework', emoji: '🧨', text: 'Knocks the nearest racer ahead of you 3 back.', weight: (b) => (b > 0 ? 3 : 0) },
  storm: { name: 'Storm Cloud', emoji: '🌩️', text: 'Every racer ahead of you is knocked 2 back.', weight: (b) => 2 * b },
  wand: { name: 'Swap Wand', emoji: '🪄', text: 'Swap places with the nearest racer ahead, up to 8 spaces away.', weight: (b) => 2 * b },
  ghost: { name: 'Sneaky Ghost', emoji: '👻', text: 'Steal a random item from a racer of your choice.', weight: () => 1.5 },
  jetpack: { name: 'Jetpack', emoji: '🎒', text: 'Instead of rolling, fly 7 spaces forward over everything in the way.', weight: (b) => 2.5 * b * b },
};

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export function randomItem(back: number, rng: () => number): ItemId {
  const weights = ITEM_IDS.map((id) => ITEMS[id].weight(back));
  let t = rng() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < ITEM_IDS.length; i++) if (weights[i] > 0 && (t -= weights[i]) < 0) return ITEM_IDS[i];
  return 'skates';
}
