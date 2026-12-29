# 🏁 Wacky Racers

An online multiplayer racing board game for 2–6 players (humans or bots). It has 20 base racers plus the **10 More Wacky Racers** expansion (#21–#30), which the host can switch on or off in the lobby. The base 20 alone support up to 5 players. Vote on a map, draft a team of wacky racers (2 for 2–3 players, 3 for 4–5, 4 for 6), send one into each race, roll the die and let rule-breaking powers cause chaos.

**Stack:** React 19 + TypeScript + Vite, styled with **Tailwind CSS v4** and animated with **Motion** (Framer Motion). An authoritative Node + Express + **Socket.IO** server owns all game state, so clients can't cheat.

## Run it locally

```powershell
npm install
npm run dev
```

Open http://localhost:5173. The Vite client proxies the WebSocket to the game server on port 3001. To test multiplayer on one machine, open a second browser window (or a private window) and join with the 4-letter room code.

Other scripts:

| Command | What it does |
|---|---|
| `npm run build` | Builds the client to `dist/public` and bundles the server to `dist/server.js` |
| `npm start` | Runs the production server (serves the game and WebSocket on `$PORT`, default 3001) |
| `npm run typecheck` | Type-checks everything |
| `npm run sim -- 3000` | Plays 3,000 headless bot games and prints each racer's win rate (balance tuning) |

## Put it online

The production build is **one Node process** that serves the website and the real-time game, so any host that runs Node and supports WebSockets will work.

**Render (free tier, easiest)**
1. Push this folder to a GitHub repo.
2. On render.com: **New → Blueprint** and pick the repo. `render.yaml` sets everything up.
3. Share the `https://wacky-racers-xxxx.onrender.com` URL with friends.

**Railway / Fly.io / any Docker host:** use the included `Dockerfile` (the app listens on `$PORT`).

> Rooms live in server memory, so restarting the server ends games in progress. Free-tier hosts that sleep when idle take a few seconds to wake on the first visit.

## Project layout

```
src/shared/racers.ts   ← all 30 racers: names, powers, card text
src/shared/engine.ts   ← all rules, powers and tile effects (pure TS, runs on the server)
src/shared/maps.ts     ← the 7 maps, 57 tile kinds, track paths and tile randomizer
src/shared/items.ts    ← mystery box items: names, text and how likely each one is
src/shared/types.ts    ← points per race, shared types
src/shared/bots.ts     ← bot AI
src/server/index.ts    ← rooms, reconnects, Socket.IO, bot scheduling
src/client/mapArt.ts   ← where each map's spaces are drawn
src/client/            ← React UI (Home, Lobby, map Vote, Draft, Race board, results)
public/portraits/      ← racer portraits, 512×512, one per racer id
```

## Board art

- **Tile pictures:** `src/client/assets/tiles/<tileKind>.png`. They're picked up automatically, and tiles without one show a placeholder. See the README in that folder for the missing ones.
- **Map backdrops (optional):** `src/client/assets/maps/<mapId>.png` replaces the drawn scenery. The track is still drawn on top.
- **Space tabs:** hovering (or tapping) a space with an effect pops up a tab explaining it, styled per map. Logic is in `src/client/components/TileTip.tsx`; each map's look is the `.tip[data-map='<mapId>']` block in `src/client/index.css`.
- **Preview:** run `npm run dev` and open http://localhost:5173/?gallery to see every board with a sample shuffle.

## Music

Each map has a 30-second loop in `public/music/<mapId>.mp3` (asteroid, avalanche, kitchen, reef, carnival, foundry), cut from *Pockets Full of Mischief*. It plays only during that map's races. Every other screen (home, lobby, map vote, draft, racer pick, final results), and the Classic Stadium, loops `public/music/menu.mp3` (*Mischief at the Arcade*). Replace that file to change the menu music. Players get a mute button and volume slider (top bar, or bottom-right on the home and lobby screens), saved per browser.

## Sound effects

All effects are synthesized in the browser with Web Audio (`src/client/sounds.ts`), so there are no files to load. Race frames drive them: dice rattle, a hop per space (pitch climbs as a token walks), a whoosh when passing, slip-and-bonk trips, a spring when standing up, a sound per racer power and per map tile, and a crowd, confetti and fanfare at the finish. Draft picks, votes, locking in a racer, your-turn pings and a 3-2-1-GO countdown cover the rest. The 🔔 button beside the music control turns effects on and off.

## Tuning the game

- **Team size / number of races:** `teamSize` in `src/shared/types.ts` (2–3 players → 2, 4–5 → 3, 6 → 4)
- **Points per race:** `GOLD` / `SILVER` in `src/shared/types.ts`; games with fewer races use the end of the table, so the final race always pays most
- **Maps:** `MAPS` in `src/shared/maps.ts` (finish line, tile pools, forks, tile density); drawing in `src/client/mapArt.ts`
- **Tiles:** `TILE_INFO` (names and card text) and `tileStop()` / `move()` in `engine.ts` (effects)
- **Racer powers:** each power is a clearly labelled branch in `engine.ts`; card text is in `racers.ts`

## Maps and voting

After the host starts, every human votes on a map (bots don't vote). The vote closes when everyone has voted or the host ends it. A tie is broken at random, and "Surprise me!" (or no votes) picks a random map. Every race of the game runs on the winning map.

Size comes from the length of the main route (`sizeFor` in `maps.ts`): Small is up to 33 spaces, Medium 34–36, Large 37 or more.

| Map | Size | Spaces | Feature |
|---|---|---|---|
| 🪐 Zero-G Asteroid Belt | Medium | 34–36 | 4-space Spacewalk Shortcut from space 15 (saves 2) |
| 🏔️ Avalanche Ridge | Medium | 34 | Zigzag climb, a ridge run, then a steep plunge |
| 🍳 Chaos Kitchen Counter | Small | 32 | S-bend around the cutting board |
| 🐠 Coral Reef Rapids | Medium | 31–34 | Fork at 10: Upper Reef (3 shorter, traps) or Deep Trench (longer, goodies) |
| 🎡 Clockwork Carnival | Large | 38 | Figure-eight: spaces 11 and 26 are one crossing |
| 🌋 Magma Foundry | Large | 40 | Snakes between lava rivers, minecarts on the middle stretch |
| 🏟️ Classic Stadium | Small | 30 | The original Sunnyside Sprint / Bramble Gauntlet |

Before every race, each themed map scatters 12–17 tiles drawn from its 9 tile types (3 materials, 3 traps, 3 utilities) at random, following the guide's guardrails: per-zone quotas, spaces 1–2 and the space before the finish stay clear, no two traps side by side, and about half the track stays plain. The layout is shown on the racer-choice screen.

Tile rulings this build chose:
- "Passing" a tile means moving through it during a move; "landing" means ending a move there. Warps (wormholes, Billy, Merlin) jump without passing.
- Choice tiles (Stovetop, Prize Wheel, Toll Booth) pause the race for the owner's pick; bots and timed-out players take a default.
- Racers on the alternate route count their progress along it, so standings compare fairly across a fork.
- Ash tiles hide what's underneath until someone lands on them or a Minecart rolls over them.
- Pop and Shelby float over trap tiles they land on, and a Blizzard Gust switches off a racer's power for a turn.

## Mystery boxes and items

Every track has 4 mystery boxes on plain spaces of the main route, spread from start to finish, plus one on the alternate route where the map forks. A racer who passes or stops on a box grabs a random item. Boxes never run out, so everyone who goes by gets one.

- Each racer holds up to **2 items** (`MAX_ITEMS` in `src/shared/items.ts`) and passes boxes by with full hands. Items don't carry over to the next race.
- You may use **one item per turn, before rolling**. A tripped racer skips the turn, so can't use one.
- The mix depends on standing: the leader mostly finds defensive items, and racers at the back find stronger ones. Tune it with `weight` in `items.ts`; the effects are in `useItem()` in `engine.ts`.

| Item | Effect |
|---|---|
| Rocket Skates | +3 to your next roll |
| Banana Peel | Left on your space: the next racer to pass over it loses 2 movement, or trips if they stop on it |
| Bubble Shield | Pops to block the next item, trip or knock-back that hits you |
| Homing Firework | Knocks the nearest racer ahead 3 back |
| Storm Cloud | Knocks every racer ahead 2 back |
| Swap Wand | Swap places with the nearest racer ahead, within 8 spaces |
| Sneaky Ghost | Steal a random item from a racer you pick |
| Jetpack | Instead of rolling, fly 7 forward over everything |

Shelby's Heavy Shell, the Bubble Cushion and Cooled Obsidian protect against items as they do against powers. Racers that float (Pop, Shelby) ignore banana peels.

## Racer powers

Every racer has a power **you choose when to use**, with a few charges per race (shown as ⚡ pips). The card says when it can be used:

- **Before your roll:** switch it on in the turn panel, then roll (Nitrous, Cavity Check, Tax Day, Strike!, Jinx…).
- **Instead of rolling:** a separate button that replaces the roll (Nap Momentum, Grappling Hook, Code Blue, Charge Shot, Sticky Paws).
- **After you see your die:** the game asks "Move X instead of Y?" (Shell Spin, Helium Hop, Neck Reach, Steady Roll, Cheek Stash).
- **After your move:** Bookie's optional Side Bet.

Charges reset every race. A few powers have their own cost instead of charges: Bling spends points, Baron skips a move, Cheeks spends stored spaces. Five racers also keep an always-on quirk: Shelby (Heavy Shell), Clawd (mud never affects him), Pop (floats over traps), Bling (last-place point) and Cam (takes on the leader's quirks). Cam copies the 1st-place racer's power, using Cam's own 3 charges.

When a power or quirk goes off, its effect plays in the middle of the board. Each racer has their own colours, particles and motion, defined in `src/client/components/PowerFx.tsx`. Turns play slower than before so you can follow them: the timings are `STEP_MS` and `frameDuration` in `src/shared/types.ts`, and the bot delay is in `src/server/index.ts`.

Notes:
- **Remix, Jinx and Speed Limit** last until that racer's next turn, or until they finish.
- **Merlin** swaps, then still rolls. Shelby and racers on Cooled Obsidian can't be swapped.
- **Swindle** can copy the previous racer's die if it was a 4 or more.
- **Bookie's** bet settles on the next main-move roll by another racer, and expires at Bookie's next turn.
- Disconnected players get 10 seconds, then a bot plays their turn. They can rejoin any time from the same browser.

