// Headless bot-vs-bot simulator: checks the engine never stalls or crashes,
// and prints win rates per racer so you can tune balance.
import { RACERS, type RacerId } from './racers';
import { addPlayer, applyAction, createGame, endVote, startGame } from './engine';
import { MAPS, type MapId } from './maps';
import { botAction } from './bots';

const games = Number(process.argv[2] ?? 2000);
const rng = Math.random;
const stats = new Map<RacerId, { races: number; wins: number; podium: number }>();
for (const r of RACERS) stats.set(r.id, { races: 0, wins: 0, podium: 0 });
let turns = 0, races = 0, frames = 0;
const mapRaces = new Map<MapId, number>();
const mapTurns = new Map<MapId, number>();

for (let g = 0; g < games; g++) {
  const n = 2 + (g % 5);
  const s = createGame('SIM', { id: 'p0', name: 'P0', isBot: true });
  for (let i = 1; i < n; i++) addPlayer(s, { id: `p${i}`, name: `P${i}`, isBot: true });
  startGame(s, rng);
  endVote(s, rng); // bots don't vote: the map is random
  mapRaces.set(s.map, (mapRaces.get(s.map) ?? 0) + 1);
  let guard = 0;
  while (s.phase !== 'gameOver') {
    if (++guard > 5000) throw new Error('Game stalled in phase ' + s.phase);
    if (s.phase === 'raceEnd') {
      const race = s.race!;
      races++; turns += race.turnNo;
      mapTurns.set(race.map, (mapTurns.get(race.map) ?? 0) + race.turnNo / race.racers.length);
      for (const r of race.racers) {
        const st = stats.get(r.id)!;
        st.races++;
        if (r.place === 1) st.wins++;
        if (r.place !== null) st.podium++;
      }
      applyAction(s, 'p0', { type: 'continue' }, rng);
      continue;
    }
    let acted = false;
    for (const p of s.players) {
      const a = botAction(s, p.id, rng);
      if (a) { frames += applyAction(s, p.id, a, rng).length; acted = true; break; }
    }
    if (!acted) throw new Error('No bot could act in phase ' + s.phase);
  }
}
console.log(`${games} games, ${races} races, avg ${(turns / races).toFixed(1)} turns/race, ${(frames / races).toFixed(1)} frames/race`);
console.log('Racer        races   win%   podium%   (fair win% ≈ 1/players)');
for (const [id, st] of [...stats].sort((a, b) => b[1].wins / b[1].races - a[1].wins / a[1].races)) {
  console.log(`${id.padEnd(10)} ${String(st.races).padStart(7)} ${(100 * st.wins / st.races).toFixed(1).padStart(6)} ${(100 * st.podium / st.races).toFixed(1).padStart(8)}`);
}
console.log('\nMap                       games  avg rounds/race');
for (const m of MAPS) {
  const g = mapRaces.get(m.id) ?? 0;
  console.log(`${m.name.padEnd(24)} ${String(g).padStart(6)} ${g ? ((mapTurns.get(m.id) ?? 0) / (g * 4)).toFixed(1).padStart(8) : '-'}`);
}
