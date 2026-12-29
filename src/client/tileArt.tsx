import clsx from 'clsx';
import { TILE_INFO, type MapId, type Pool, type Tile, type TileKind } from '../shared/maps';

/**
 * Tile pictures: drop `<tileKind>.png` (or .webp / .jpg / .svg) into src/client/assets/tiles/
 * and it is picked up automatically. Map backdrops work the same way in src/client/assets/maps/.
 */
const tileFiles = import.meta.glob('./assets/tiles/*.{png,webp,jpg,jpeg,svg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const mapFiles = import.meta.glob('./assets/maps/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byName = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.[^.]+$/, ''), url]));

export const TILE_ART = byName(tileFiles) as Partial<Record<TileKind, string>>;
/** A map's own version of a tile picture, saved as `<tileKind>-<mapId>.png`. */
const mapTileArt = (kind: TileKind, mapId?: MapId) => (mapId ? (TILE_ART as Record<string, string>)[`${kind}-${mapId}`] : undefined);
export const MAP_ART = byName(mapFiles) as Partial<Record<MapId, string>>;

export const POOL_COLOR: Record<Pool, string> = { material: '#3d8fd8', trap: '#e8453c', utility: '#4caf50' };
export const POOL_TINT: Record<Pool, string> = { material: '#d8e9fb', trap: '#fbd9d6', utility: '#d9f0d6' };

/** A simple drawn symbol for each pool, used where a tile has no picture yet. */
function PoolGlyph({ pool, x, y, s }: { pool: Pool; x: number; y: number; s: number }) {
  const c = POOL_COLOR[pool];
  if (pool === 'trap') {
    return (
      <g>
        <path d={`M${x} ${y - s * 0.42} L${x + s * 0.42} ${y + s * 0.34} L${x - s * 0.42} ${y + s * 0.34} Z`} fill={c} stroke="#2a2233" strokeWidth={s * 0.07} strokeLinejoin="round" />
        <text x={x} y={y + s * 0.26} textAnchor="middle" fontSize={s * 0.5} fontWeight={900} fill="#fff" fontFamily="var(--font-display)">!</text>
      </g>
    );
  }
  if (pool === 'utility') {
    return (
      <path d={`M${x + s * 0.08} ${y - s * 0.45} L${x - s * 0.3} ${y + s * 0.06} L${x - s * 0.02} ${y + s * 0.06} L${x - s * 0.1} ${y + s * 0.45} L${x + s * 0.3} ${y - s * 0.08} L${x + s * 0.02} ${y - s * 0.08} Z`}
        fill={c} stroke="#2a2233" strokeWidth={s * 0.07} strokeLinejoin="round" />
    );
  }
  const r = s * 0.38;
  const hex = Array.from({ length: 6 }, (_, i) => `${x + r * Math.cos((Math.PI / 3) * i + Math.PI / 6)} ${y + r * Math.sin((Math.PI / 3) * i + Math.PI / 6)}`).join(' L');
  return <path d={`M${hex} Z`} fill={c} stroke="#2a2233" strokeWidth={s * 0.07} strokeLinejoin="round" />;
}

function Star({ x, y, s }: { x: number; y: number; s: number }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? s * 0.2 : s * 0.46, a = -Math.PI / 2 + (Math.PI / 5) * i;
    return `${x + r * Math.cos(a)} ${y + r * Math.sin(a)}`;
  }).join(' L');
  return <path d={`M${pts} Z`} fill="#ffd23f" stroke="#2a2233" strokeWidth={s * 0.07} strokeLinejoin="round" />;
}

function Rock({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g>
      <path d={`M${x - s * 0.4} ${y + s * 0.25} Q${x - s * 0.45} ${y - s * 0.15} ${x - s * 0.15} ${y - s * 0.32} Q${x + s * 0.2} ${y - s * 0.42} ${x + s * 0.38} ${y - s * 0.1} Q${x + s * 0.5} ${y + s * 0.22} ${x + s * 0.2} ${y + s * 0.32} Z`}
        fill="#9a9184" stroke="#2a2233" strokeWidth={s * 0.07} strokeLinejoin="round" />
      <path d={`M${x - s * 0.15} ${y - s * 0.18} Q${x + s * 0.05} ${y - s * 0.26} ${x + s * 0.2} ${y - s * 0.12}`} stroke="#c9c1b4" strokeWidth={s * 0.06} fill="none" strokeLinecap="round" />
    </g>
  );
}

/** A tile drawn inside the board's SVG, centred on (x, y) and `s` wide. */
export function TileGlyph({ t, x, y, s, mapId }: { t: Tile; x: number; y: number; s: number; mapId?: MapId }) {
  const info = TILE_INFO[t.kind];
  const own = mapTileArt(t.kind, mapId);
  if (own) return <image href={own} x={x - s / 2} y={y - s / 2} width={s} height={s} preserveAspectRatio="xMidYMid meet" />;
  if (t.kind === 'star') return <Star x={x} y={y} s={s} />;
  if (t.kind === 'mystery') {
    return (
      <g>
        <rect x={x - s * 0.4} y={y - s * 0.4} width={s * 0.8} height={s * 0.8} rx={s * 0.16} fill="#9b7ad8" stroke="#2a2233" strokeWidth={s * 0.07} />
        <rect x={x - s * 0.3} y={y - s * 0.3} width={s * 0.6} height={s * 0.6} rx={s * 0.1} fill="#ffc94a" stroke="#fffaf0" strokeWidth={s * 0.05} />
        <text x={x} y={y + s * 0.2} textAnchor="middle" fontSize={s * 0.56} fill="#fffaf0" stroke="#2a2233" strokeWidth={s * 0.09} paintOrder="stroke" strokeLinejoin="round" fontFamily="var(--font-display)">?</text>
      </g>
    );
  }
  if (t.kind === 'rock' || (t.kind === 'stalactite' && t.used)) return <Rock x={x} y={y} s={s} />;
  if (t.kind === 'arrow') {
    const n = t.n ?? 0, dir = n > 0 ? 1 : -1, w = s * 0.42;
    return (
      <g>
        <path d={`M${x - dir * w} ${y - s * 0.14} L${x + dir * s * 0.05} ${y - s * 0.14} L${x + dir * s * 0.05} ${y - s * 0.32} L${x + dir * w} ${y} L${x + dir * s * 0.05} ${y + s * 0.32} L${x + dir * s * 0.05} ${y + s * 0.14} L${x - dir * w} ${y + s * 0.14} Z`}
          fill={n > 0 ? '#4caf50' : '#e8453c'} stroke="#2a2233" strokeWidth={s * 0.06} strokeLinejoin="round" />
        <text x={x - dir * s * 0.12} y={y + s * 0.1} textAnchor="middle" fontSize={s * 0.28} fill="#fff" fontFamily="var(--font-display)">{n > 0 ? `+${n}` : n}</text>
      </g>
    );
  }
  if (t.kind === 'ash') {
    return (
      <g>
        <rect x={x - s * 0.36} y={y - s * 0.36} width={s * 0.72} height={s * 0.72} rx={s * 0.1} fill="#9b9590" stroke="#2a2233" strokeWidth={s * 0.06} />
        <path d={`M${x - s * 0.3} ${y - s * 0.05} Q${x - s * 0.1} ${y - s * 0.15} ${x + s * 0.05} ${y - s * 0.3}`} stroke="#6f6964" strokeWidth={s * 0.04} fill="none" />
        <text x={x} y={y + s * 0.17} textAnchor="middle" fontSize={s * 0.48} fill="#2a2233" fontFamily="var(--font-display)">?</text>
      </g>
    );
  }
  const spent = t.used && ['mousetrap', 'thinIce', 'starShard', 'sugarCube', 'chest'].includes(t.kind);
  const img = TILE_ART[t.kind];
  const flip = t.kind === 'conveyor' && (t.n ?? 1) < 0;
  return (
    <g opacity={spent ? 0.35 : 1} filter={spent ? 'url(#wr-gray)' : undefined}>
      {img ? (
        <image href={img} x={x - s / 2} y={y - s / 2} width={s} height={s} preserveAspectRatio="xMidYMid meet"
          transform={flip ? `translate(${2 * x} 0) scale(-1 1)` : undefined} />
      ) : (
        <g>
          <rect x={x - s * 0.42} y={y - s * 0.42} width={s * 0.84} height={s * 0.84} rx={s * 0.14} fill="#ffffffcc" stroke={POOL_COLOR[info.pool]} strokeWidth={s * 0.05} strokeDasharray={`${s * 0.1} ${s * 0.07}`} />
          <PoolGlyph pool={info.pool} x={x} y={y} s={s * 0.7} />
        </g>
      )}
      {t.kind === 'bridge' && (t.by?.length ?? 0) >= 2 && (
        <path d={`M${x - s * 0.3} ${y - s * 0.3} L${x + s * 0.3} ${y + s * 0.3} M${x + s * 0.3} ${y - s * 0.3} L${x - s * 0.3} ${y + s * 0.3}`} stroke="#e8453c" strokeWidth={s * 0.1} strokeLinecap="round" />
      )}
    </g>
  );
}

/** A tile picture for HTML (track key, vote cards). */
export function TileIcon({ kind, size = 32, className, mapId }: { kind: TileKind; size?: number; className?: string; mapId?: MapId }) {
  const img = mapTileArt(kind, mapId) ?? TILE_ART[kind];
  const info = TILE_INFO[kind];
  if (img) return <img src={img} alt={info.name} title={info.name} width={size} height={size} className={clsx('shrink-0 object-contain', className)} draggable={false} />;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={clsx('shrink-0', className)} role="img" aria-label={info.name}>
      <TileGlyph t={{ kind }} x={50} y={50} s={96} />
    </svg>
  );
}
