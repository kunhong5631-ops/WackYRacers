import type { RacerId } from './racers';
import type { Rng } from './engine';
import type { ItemId } from './items';
import { MAPS } from './maps';
import type { Action, GameState, ItemOffer } from './types';

/** Rough strength ranking used by bots when drafting (higher = better). */
const TIER: Partial<Record<RacerId, number>> = {
  pins: 9, turbo: 7, fizz: 7, espresso: 8, pico: 7, barnaby: 6, quax: 5, strike: 5,
  floss: 5, ink: 6, shelby: 5, merlin: 5, beats: 6, digby: 5, stretch: 4, pop: 5,
  coo: 4, clover: 4, clawd: 5, cam: 6,
  cheeks: 5, bling: 5, patch: 5, baron: 6, swindle: 5, bookie: 5, gavel: 5, billy: 6, hoover: 6, domino: 5,
};

const BOT_NAMES = ['Bot Bonnie', 'Bot Pickles', 'Bot Noodle', 'Bot Waffles', 'Bot Biscuit', 'Bot Tofu', 'Bot Jellybean'];

export function botName(taken: string[]): string {
  return BOT_NAMES.find((n) => !taken.includes(n)) ?? `Bot ${taken.length + 1}`;
}

/** What a bot (or an auto-played disconnected human) does next, or null if nothing to do. */
export function botAction(s: GameState, pid: string, rng: Rng): Action | null {
  const me = s.players.find((p) => p.id === pid);
  if (!me) return null;

  if (s.phase === 'vote' && s.vote && pid in s.vote.votes && !s.vote.votes[pid]) {
    return { type: 'vote', map: rng() < 0.15 ? 'random' : MAPS[Math.floor(rng() * MAPS.length)].id };
  }

  if (s.phase === 'draft' && s.draft && s.draft.order[s.draft.index] === pid) {
    const ranked = [...s.draft.pool].sort((a, b) => (TIER[b] ?? 5) + rng() * 4 - ((TIER[a] ?? 5) + rng() * 4));
    return { type: 'draftPick', racer: ranked[0] };
  }

  if (s.phase === 'choose' && !s.choices[pid]) {
    // Save stronger racers for the bigger-point later races.
    const sorted = [...me.hand].sort((a, b) => (TIER[a] ?? 5) - (TIER[b] ?? 5));
    const pick = rng() < 0.6 ? sorted[0] : sorted[Math.floor(rng() * sorted.length)];
    return { type: 'chooseRacer', racer: pick };
  }

  const race = s.race;
  if (s.phase === 'race' && race?.pending && race.pending.owner === pid) {
    const p = race.pending;
    const FINISH = race.finish;
    if (p.kind === 'tile') {
      if (p.tile === 'stovetop') return { type: 'tile', pick: 0 };
      if (p.tile === 'prize') return { type: 'tile', pick: rng() < 0.5 ? 0 : 1 };
      return { type: 'tile', pick: p.canPay && rng() < 0.5 ? 0 : 1 };
    }
    if (p.kind === 'reroll') return { type: 'reroll', again: p.roll <= 2 };
    if (p.kind === 'espresso') return { type: 'espressoPick', index: p.dice[0] >= p.dice[1] ? 0 : 1 };
    const me = race.racers.find((r) => r.id === p.racer)!;
    if (p.kind === 'stash') {
      // Stash on a big roll unless close to the finish.
      const n = me.pos + p.amount >= FINISH ? 0 : p.amount >= 5 ? p.max : rng() < 0.3 ? 1 : 0;
      return { type: 'stash', n };
    }
    if (p.kind === 'bet') {
      // Bet when the odds are good; 3.5 is the average d6.
      if (p.value === 3 || p.value === 4) return { type: 'bet', call: rng() < 0.3 ? (p.value === 3 ? 'higher' : 'lower') : 'skip' };
      return { type: 'bet', call: p.value <= 2 ? 'higher' : 'lower' };
    }
    if (p.kind === 'boost') {
      const gain = p.boosted - p.amount;
      const finishes = me.pos + p.boosted >= FINISH && me.pos + p.amount < FINISH;
      return { type: 'boost', use: finishes || gain >= 4 || (gain >= 3 && rng() < 0.6) || (gain >= 2 && me.pos >= FINISH - 10) };
    }
    const item = pickItem(s, p.items, me.pos, rng);
    if (item) return item;
    const a: Extract<Action, { type: 'roll' }> = { type: 'roll' };
    if (p.route) a.route = rng() < 0.6 ? 'alt' : 'main';
    const o = p.power;
    if (!o?.ok) return a;
    const near = me.pos >= FINISH - 12;
    const others = race.racers.filter((r) => r !== me && r.place === null);
    const ahead = others.filter((r) => r.pos > me.pos).length;
    const chance = (x: number) => rng() < x;
    let use = false;
    switch (o.ability) {
      case 'merlin': {
        const best = (o.targets ?? []).map((id) => race.racers.find((r) => r.id === id)!).sort((x, y) => y.pos - x.pos)[0];
        if (best && best.pos - me.pos >= 2) { use = true; a.target = best.id; }
        break;
      }
      case 'floss': case 'hoover': case 'coo': case 'quax':
        use = (o.count ?? 0) >= 2 || ((o.count ?? 0) >= 1 && (near || chance(0.45)));
        break;
      case 'clawd': case 'digby': use = chance(near ? 0.7 : 0.4); break;
      case 'billy': use = (o.count ?? 0) >= 5 || ((o.count ?? 0) >= 3 && near); break;
      case 'patch': use = (o.count ?? 0) >= 5 || (near && (o.count ?? 0) >= 4); break;
      case 'barnaby': use = (o.count ?? 0) >= 6; break;
      case 'swindle': use = (o.count ?? 0) >= 5 || chance(0.5); break;
      case 'baron': use = me.pos < FINISH - 12 && chance(0.45); break;
      case 'beats': use = race.turnNo > race.racers.length * 2 && (ahead > 0 || chance(0.25)); break;
      case 'clover': case 'gavel': use = ahead >= 2 ? chance(0.6) : chance(0.2); break;
      case 'cheeks': use = (o.count ?? 0) >= 4 || near; break;
      case 'bling': use = near && chance(0.6); break;
      case 'ink': use = chance(0.45); a.guess = chance(0.5) ? 'even' : 'odd'; break;
      default: use = chance(near ? 0.7 : 0.35);
    }
    // Don't sit on unused charges near the end.
    if (!use && o.uses !== null && o.uses > 0 && me.pos >= FINISH - 8 && o.mode === 'before' && o.ability !== 'merlin') use = chance(0.7);
    if (use) a.power = true;
    if (a.power && o.guess && !a.guess) a.guess = chance(0.5) ? 'even' : 'odd';
    return a;
  }
  return null;
}

/** How keen a bot is to use each item as soon as it can (0–1). */
const ITEM_KEEN: Record<ItemId, number> = { skates: 0.6, peel: 0.6, firework: 0.6, storm: 0.7, shield: 0.8, wand: 0, ghost: 0.7, jetpack: 0.8 };

function pickItem(s: GameState, items: ItemOffer[], pos: number, rng: Rng): Action | null {
  const race = s.race!;
  const usable = items.map((o, index) => ({ ...o, index })).filter((o) => o.ok);
  // With both hands full (or the finish close) there's no point saving items.
  const hurry = items.length >= 2 || pos >= race.finish - 10;
  for (const o of usable) {
    let keen = ITEM_KEEN[o.id];
    if (o.id === 'wand') {
      const gap = Math.min(...race.racers.filter((r) => r.place === null && r.pos > pos).map((r) => r.pos - pos));
      keen = gap >= 3 ? 0.9 : 0.1;
    } else if (hurry) keen = Math.max(keen, 0.9);
    if (rng() >= keen) continue;
    if (o.targets) {
      // Steal from whoever is furthest ahead.
      const target = [...o.targets].sort((x, y) => race.racers.find((r) => r.id === y)!.pos - race.racers.find((r) => r.id === x)!.pos)[0];
      return { type: 'item', index: o.index, target };
    }
    return { type: 'item', index: o.index };
  }
  return null;
}
