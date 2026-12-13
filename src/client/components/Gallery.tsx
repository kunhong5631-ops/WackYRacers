import { useMemo, useState } from 'react';
import { MAPS, generateTiles, type MapId } from '../../shared/maps';
import { TileKey, TrackView } from './Board';

/** Dev-only preview of every board (open /?gallery). Handy when adding tile or map pictures. */
export function Gallery() {
  const [seed, setSeed] = useState(1);
  const [only, setOnly] = useState<MapId | null>(new URLSearchParams(location.search).get('gallery') as MapId | null || null);
  const tiles = useMemo(() => {
    let s = seed * 7919;
    const rng = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    return Object.fromEntries(MAPS.map((m) => [m.id, generateTiles(m, 1, rng)]));
  }, [seed]);
  const shown = MAPS.filter((m) => !only || m.id === only);
  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-6 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-3xl">Board gallery</h1>
        <button className="btn-plain text-sm" onClick={() => setSeed((n) => n + 1)}>Reshuffle tiles</button>
        <button className="btn-plain text-sm" onClick={() => setOnly(null)}>All</button>
        {MAPS.map((m) => <button key={m.id} className="btn-plain text-sm" onClick={() => setOnly(m.id)}>{m.name}</button>)}
      </div>
      {shown.map((m) => (
        <section key={m.id} data-map={m.id} className="flex flex-col gap-2">
          <div className="panel overflow-hidden bg-white p-1.5"><TrackView mapId={m.id} tiles={tiles[m.id]} /></div>
          <div className="panel bg-white p-3"><TileKey mapId={m.id} tiles={tiles[m.id]} all /></div>
        </section>
      ))}
    </div>
  );
}
