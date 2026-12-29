export type RacerId =
  | 'shelby' | 'fizz' | 'floss' | 'turbo' | 'merlin'
  | 'clawd' | 'pico' | 'coo' | 'strike' | 'pop'
  | 'espresso' | 'ink' | 'barnaby' | 'digby' | 'clover'
  | 'stretch' | 'quax' | 'pins' | 'beats' | 'cam'
  // Expansion (#21–#30)
  | 'cheeks' | 'bling' | 'patch' | 'baron' | 'swindle'
  | 'bookie' | 'gavel' | 'billy' | 'hoover' | 'domino';

export type Archetype = 'Disruptor' | 'Speedster' | 'Catch-Up' | 'Defensive' | 'Rule-Bender';

/** When a power can be used on your turn. */
export type PowerWhen =
  /** Switch it on before rolling; it changes this move. */
  | 'before'
  /** Use it instead of rolling. */
  | 'instead'
  /** Decide after you see your die. */
  | 'after'
  /** Decide after your move lands. */
  | 'move';

export interface RacerDef {
  id: RacerId;
  num: number;
  name: string;
  title: string;
  /** The power's name. */
  power: string;
  /** What the power does. */
  text: string;
  when: PowerWhen;
  /** Uses per race; null when the power has its own cost instead (points, a skipped turn, stored spaces). */
  uses: number | null;
  /** An always-on quirk, for the few racers that keep one. */
  trait?: { name: string; text: string };
  archetype: Archetype;
  /** Card accent colour (matches the roster art panels). */
  color: string;
  /** Part of the "10 More Wacky Racers" expansion. */
  expansion?: boolean;
}

export const RACERS: RacerDef[] = [
  { id: 'shelby', num: 1, name: 'Shelby', title: 'The Over-Prepared Snail', archetype: 'Defensive', color: '#f6c445',
    power: 'Shell Spin', when: 'after', uses: 2,
    text: 'After you see your die, spin out of your shell: ignore your cap and add +2.',
    trait: { name: 'Heavy Shell', text: 'Your die is capped at 4, but no other racer, mud or hazard can trip you, push you back or swap you.' } },
  { id: 'fizz', num: 2, name: 'Fizz', title: 'The Soda Frog', archetype: 'Speedster', color: '#7cc576',
    power: 'Shake It Up', when: 'before', uses: 3,
    text: 'Shake the can before rolling. Odd (1, 3, 5): the can explodes, move double your die +2. Even: it fizzles, move only 1.' },
  { id: 'floss', num: 3, name: 'Dr. Floss', title: 'The Dental Shrimp', archetype: 'Disruptor', color: '#f48a9b',
    power: 'Cavity Check', when: 'before', uses: 2,
    text: 'Before rolling, trip every opponent on your space or the space just ahead. +1 to your move for each.' },
  { id: 'turbo', num: 4, name: 'Turbo-T', title: 'The Rocket Turtle', archetype: 'Speedster', color: '#f6c445',
    power: 'Nitrous', when: 'before', uses: 2,
    text: 'Hit the nitrous: roll 2 dice and move the total. Doubles blow the engine: move 1 and trip.' },
  { id: 'merlin', num: 5, name: 'Merlin', title: 'The Wizard Cat', archetype: 'Rule-Bender', color: '#6fa8dc',
    power: 'Portal Paw', when: 'before', uses: 2,
    text: 'Before rolling, swap places with any racer up to 3 spaces ahead of or behind you. Then roll as normal.' },
  { id: 'clawd', num: 6, name: 'Clawd', title: 'The Mud Lobster', archetype: 'Disruptor', color: '#f39c4a',
    power: 'Mud Bomb', when: 'before', uses: 3,
    text: 'Before rolling, lob mud just in front of the 2 nearest racers ahead, then skid +1 on the splatter. Passing through mud costs 1; stopping in it trips.',
    trait: { name: 'Mud Lover', text: 'Mud never slows or trips you.' } },
  { id: 'pico', num: 7, name: 'Pico', title: 'The Spicy Chihuahua', archetype: 'Speedster', color: '#ef5b4c',
    power: 'Spicy Dash', when: 'before', uses: 3,
    text: 'Chomp a pepper before rolling: +4 to your move. Roll a 1, 2 or 3 and your tongue burns: you trip after.' },
  { id: 'coo', num: 8, name: 'Mayor Coo', title: 'The Pigeon', archetype: 'Catch-Up', color: '#6fa8dc',
    power: 'Tax Day', when: 'before', uses: 2,
    text: 'Before rolling, tax every opponent up to 5 spaces ahead: each moves back 1, and you get +1 to your move per racer taxed.' },
  { id: 'strike', num: 9, name: 'Strike', title: 'The Bowling Pig', archetype: 'Disruptor', color: '#f48a9b',
    power: 'Strike!', when: 'before', uses: 2,
    text: 'Bowl down the lane: +2 to your move, and every racer you pass is knocked back 2.' },
  { id: 'pop', num: 10, name: 'Pop', title: 'The Balloon Dog', archetype: 'Defensive', color: '#a78bdb',
    power: 'Helium Hop', when: 'after', uses: 1,
    text: 'After you see your die, puff up and double it.',
    trait: { name: 'Floaty', text: 'You float over traps, mud and backward arrows.' } },
  { id: 'espresso', num: 11, name: 'Espresso', title: 'The Ferret', archetype: 'Speedster', color: '#f6c445',
    power: 'Double Shot', when: 'before', uses: 3,
    text: 'Roll 2 dice and choose which one to move. Doubles? Move them both!' },
  { id: 'ink', num: 12, name: 'Madame Ink', title: 'The Octopus', archetype: 'Rule-Bender', color: '#a78bdb',
    power: 'Prophecy', when: 'before', uses: 3,
    text: 'Call Even or Odd before rolling. Right: +4 to your move. Wrong: −1.' },
  { id: 'barnaby', num: 13, name: 'Barnaby', title: 'The Sloth', archetype: 'Defensive', color: '#7cc576',
    power: 'Nap Momentum', when: 'instead', uses: 2,
    text: 'Instead of rolling, move 1 space for every turn you have taken this race (up to 8). Save it for later!' },
  { id: 'digby', num: 14, name: 'Digby', title: 'The Magnetic Mole', archetype: 'Catch-Up', color: '#f39c4a',
    power: 'Iron Pull', when: 'before', uses: 2,
    text: 'Before rolling, drag the nearest racer ahead (up to 6 away) back 3 toward you, never past you. +2 to your move.' },
  { id: 'clover', num: 15, name: 'Clover', title: 'The Opossum', archetype: 'Catch-Up', color: '#7cc576',
    power: 'Jinx', when: 'before', uses: 3,
    text: 'Curse the field: until your next turn, every opponent’s main move is 2 shorter.' },
  { id: 'stretch', num: 16, name: 'Stretch', title: 'The Giraffe', archetype: 'Catch-Up', color: '#f6c445',
    power: 'Neck Reach', when: 'after', uses: 2,
    text: 'After you see your die, stretch out: +1 for every racer ahead of you (at least +2, up to +4).' },
  { id: 'quax', num: 17, name: 'Quax', title: 'The Rubber Duck', archetype: 'Rule-Bender', color: '#6fa8dc',
    power: 'Make Waves', when: 'before', uses: 3,
    text: 'Before rolling, wash every racer within 2 spaces of you (ahead or behind) back 1. +1 to your move for each.' },
  { id: 'pins', num: 18, name: 'Pins', title: 'The Possum', archetype: 'Defensive', color: '#f48a9b',
    power: 'Steady Roll', when: 'after', uses: 2,
    text: 'After you see your die, play dead and turn it into a 5.' },
  { id: 'beats', num: 19, name: 'Beats', title: 'The Raccoon DJ', archetype: 'Rule-Bender', color: '#a78bdb',
    power: 'Remix', when: 'before', uses: 1,
    text: 'Drop the REMIX before rolling: until your next turn, every opponent’s main move goes backward.' },
  { id: 'cam', num: 20, name: 'Cam', title: 'The Chameleon', archetype: 'Rule-Bender', color: '#5cc8c0',
    power: 'Copy-Blend', when: 'before', uses: 3,
    text: 'You can use the power of whichever racer is in 1st place (3 uses in all). Leading or tied for it, you have nothing to copy.',
    trait: { name: 'Blend In', text: 'You also take on the 1st-place racer’s quirks, like Heavy Shell or Floaty.' } },

  // ── Expansion: 10 More Wacky Racers ──
  { id: 'cheeks', num: 21, name: 'Cheeks', title: 'The Hoarder Hamster', archetype: 'Rule-Bender', color: '#4fc0b6', expansion: true,
    power: 'Cheek Stash', when: 'after', uses: null,
    text: 'After rolling, stash up to 3 of your move instead of using it (max 5 stored). Before a later roll, empty your cheeks for stash +2. Trip and you lose the stash.' },
  { id: 'bling', num: 22, name: 'Bling', title: 'The Magpie', archetype: 'Catch-Up', color: '#f6c445', expansion: true,
    power: 'Shiny Spend', when: 'before', uses: null,
    text: 'Before rolling, spend 1 of your points for +5 to your move.',
    trait: { name: 'Shiny Stash', text: 'End your turn alone in last place: collect 1 point.' } },
  { id: 'patch', num: 23, name: 'Patch', title: 'The Paramedic Bear', archetype: 'Catch-Up', color: '#a78bdb', expansion: true,
    power: 'Code Blue', when: 'instead', uses: 3,
    text: 'Instead of rolling, race to the nearest tripped racer ahead, stand them up, then move 2 more. Nobody tripped? Move 5.' },
  { id: 'baron', num: 24, name: 'Baron von Boom', title: 'The Cannonball Armadillo', archetype: 'Speedster', color: '#f39c4a', expansion: true,
    power: 'Charge Shot', when: 'instead', uses: null,
    text: 'Instead of moving, curl up and charge. Next turn, uncurl: roll 2 dice and add +3. Tripping loses the charge.' },
  { id: 'swindle', num: 25, name: 'Swindle', title: 'The Pickpocket Fox', archetype: 'Disruptor', color: '#7cc576', expansion: true,
    power: 'Sticky Paws', when: 'instead', uses: 3,
    text: 'If the racer just before you rolled a 4 or more, skip rolling to copy that roll and shove them back 1.' },
  { id: 'bookie', num: 26, name: 'Bookie', title: 'The Betting Crow', archetype: 'Speedster', color: '#f6a93b', expansion: true,
    power: 'Side Bet', when: 'move', uses: 3,
    text: 'After your move, bet Higher or Lower on the next racer’s roll versus yours. Right: move 3. Wrong or a tie: move back 1.' },
  { id: 'gavel', num: 27, name: 'Judge Gavel', title: 'The Rulebook Owl', archetype: 'Disruptor', color: '#5aa0e0', expansion: true,
    power: 'Speed Limit', when: 'before', uses: 2,
    text: 'Bang the gavel: until your next turn, no opponent’s main move can go over 3. You move 2 for every racer ahead of you it slows.' },
  { id: 'billy', num: 28, name: 'Billy', title: 'The Mountaineer Goat', archetype: 'Catch-Up', color: '#f06fa8', expansion: true,
    power: 'Grappling Hook', when: 'instead', uses: 3,
    text: 'Instead of rolling, warp straight to the nearest racer ahead (up to 10 spaces away), then climb 1 more.' },
  { id: 'hoover', num: 29, name: 'Hoover', title: 'The Vacuum Anteater', archetype: 'Disruptor', color: '#f39c4a', expansion: true,
    power: 'Suction', when: 'before', uses: 3,
    text: 'Before rolling, suck every racer up to 3 spaces ahead back onto your space. +1 to your move for each one pulled.' },
  { id: 'domino', num: 30, name: 'Domino', title: 'The Toppling Penguin', archetype: 'Disruptor', color: '#4fc0b6', expansion: true,
    power: 'Belly Slide', when: 'before', uses: 2,
    text: 'Belly-slide: +2 to your move. If you stop on other racers, bump them back 1 (chaining into anyone they land on) and slide 1 per racer bumped.' },
];

/** A short tag for when a power is used, shown on cards. */
export const WHEN_LABEL: Record<PowerWhen, string> = {
  before: 'Before your roll',
  instead: 'Instead of rolling',
  after: 'After you see your die',
  move: 'After your move',
};

export const usesLabel = (r: RacerDef) => (r.uses === null ? 'No limit' : r.uses === 1 ? 'Once per race' : `${r.uses}× per race`);

export const RACER_BY_ID: Record<RacerId, RacerDef> = Object.fromEntries(
  RACERS.map((r) => [r.id, r]),
) as Record<RacerId, RacerDef>;

/** Set by vite.config.ts from the portrait files. Only the client build has it. */
declare const __PORTRAIT_VERSION__: string;

export const portrait = (id: RacerId) => `/portraits/${id}.jpg?v=${__PORTRAIT_VERSION__}`;
