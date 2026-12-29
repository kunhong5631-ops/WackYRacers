import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ITEMS } from '../../shared/items';
import { MAP_BY_ID, TILE_INFO, cellKey, locOfKey, type MapId, type Tile } from '../../shared/maps';
import { H, W, artFor, drawnCells, svgPath, type CellGeo, type Pt } from '../mapArt';
import { POOL_TINT, TileIcon } from '../tileArt';

const TIP_W = 280;
/** Between a tab and its space. */
const GAP = 14;
/** Kept clear at the window's edges (the top trimmings stick out of the card a little). */
const EDGE = 12;

function inside(p: Pt, poly: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** The outline of a space as drawn: the figure-eight's crossing is a diamond, not a wedge. */
function outlineOf(mapId: MapId, c: CellGeo): Pt[] {
  const art = artFor(mapId), x = MAP_BY_ID[mapId].crossing;
  if (!x || !art.crossing || c.lane !== 'main' || !x.includes(c.pos)) return c.poly;
  const r = art.width * 0.66 * Math.SQRT2, o = art.crossing;
  return [{ x: o.x, y: o.y - r }, { x: o.x + r, y: o.y }, { x: o.x, y: o.y + r }, { x: o.x - r, y: o.y }];
}

/** What this particular tile will do right now, when its card text can't say. */
function statusOf(t: Tile): string | null {
  const n = t.n ?? 0, by = t.by?.length ?? 0;
  switch (t.kind) {
    case 'arrow': return `This one: ${Math.abs(n)} ${n < 0 ? 'back' : 'forward'}.`;
    case 'conveyor': return `This belt runs ${n < 0 ? 'backward' : 'forward'}.`;
    case 'wormhole': return t.link ? `This one leads to space ${locOfKey(t.link).pos}.` : null;
    case 'mousetrap': return t.used ? 'Already sprung. Harmless now.' : null;
    case 'thinIce': return t.used ? 'Already cracked. Harmless now.' : null;
    case 'starShard': case 'sugarCube': case 'chest': return t.used ? 'Already claimed.' : null;
    case 'stalactite': return t.used ? 'Already fallen. It’s a boulder now.' : null;
    case 'bridge': return by >= 2 ? 'Collapsed! Stopping here trips anyone new.' : by === 1 ? '1 more racer can cross safely.' : null;
    default: return null;
  }
}

/** The trimmings that make each map's tab its own. The rest of each look is in index.css. */
function Trim({ mapId }: { mapId: MapId }) {
  if (mapId === 'avalanche') {
    return (
      <>
        <svg className="tip-trim -top-2.5" viewBox="0 0 280 26" height="26" aria-hidden>
          <path d="M4 20 Q0 6 18 7 Q34 -2 56 6 Q80 0 104 6 Q134 -1 160 6 Q190 0 214 6 Q240 -1 260 7 Q280 6 276 20 Q266 27 254 18 Q240 24 226 16 Q204 23 186 15 Q160 23 138 16 Q112 23 92 15 Q70 24 50 16 Q34 25 22 18 Q12 26 4 20 Z" fill="#fff" stroke="#23203a" strokeWidth="3" strokeLinejoin="round" />
        </svg>
        <svg className="tip-trim -bottom-3" viewBox="0 0 280 16" height="16" aria-hidden>
          <path d="M20 1 L25 13 L31 1 L37 9 L43 1 M206 1 L211 9 L217 1 L224 15 L231 1 L236 10 L242 1" fill="#e4f4ff" stroke="#23203a" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      </>
    );
  }
  if (mapId === 'reef') {
    return (
      <svg className="tip-trim -top-3" viewBox="0 0 280 44" height="44" aria-hidden fill="#c9f6ff" fillOpacity="0.9" stroke="#23203a" strokeWidth="2.5">
        <circle cx="252" cy="16" r="11" /><circle cx="270" cy="33" r="6" /><circle cx="231" cy="10" r="5" />
        <path d="M246 14 Q248 9 253 9" fill="none" stroke="#fff" strokeLinecap="round" />
      </svg>
    );
  }
  if (mapId === 'carnival') {
    return (
      <svg className="tip-trim -top-3" viewBox="0 0 280 22" height="22" aria-hidden stroke="#23203a" strokeWidth="2.5" strokeLinejoin="round">
        {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${5 + i * 27} 2 H${32 + i * 27} V11 A13.5 9 0 0 1 ${5 + i * 27} 11 Z`} fill={i % 2 ? '#fffaf0' : '#e8453c'} />)}
      </svg>
    );
  }
  if (mapId === 'classic') {
    return (
      <svg className="tip-trim -top-2" viewBox="0 0 280 16" height="16" aria-hidden stroke="#23203a" strokeWidth="2.5">
        {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={24 + i * 29} cy="8" r="5.5" fill={i % 2 ? '#fffaf0' : '#ffd23f'} />)}
      </svg>
    );
  }
  if (mapId === 'kitchen') return <span className="tip-tape" aria-hidden />;
  return null;
}

interface Extra { emoji: string; name: string; text: string }

function TileTip({ mapId, tile, extras, box }: {
  mapId: MapId;
  tile?: Tile;
  extras: Extra[];
  /** The space on screen, in pixels. */
  box: { left: number; right: number; top: number; bottom: number };
}) {
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const w = Math.min(TIP_W, vw - EDGE * 2);
  const mid = (box.left + box.right) / 2;
  const left = Math.max(EDGE, Math.min(vw - w - EDGE, mid - w / 2));
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  // Measured before the first paint, and again if the tile changes under the pointer.
  useLayoutEffect(() => { setH(ref.current?.offsetHeight ?? 0); });
  // Above the space if it fits there, or if there's no more room below. Never off the window.
  const above = box.top - GAP - h >= EDGE || box.top > vh - box.bottom;
  const top = Math.max(EDGE, Math.min(vh - h - EDGE, above ? box.top - GAP - h : box.bottom + GAP));
  const style = {
    left, top, width: w,
    ['--ax' as string]: `${Math.max(26, Math.min(w - 26, mid - left))}px`,
  } as CSSProperties;
  const info = tile && TILE_INFO[tile.kind];
  const status = tile && statusOf(tile);
  return createPortal(
    <div ref={ref} className="tip" data-map={mapId} data-side={above ? 'above' : 'below'} style={style} role="tooltip">
      <span className="tip-arrow" />
      <div className="tip-card">
        <div className="tip-body">
          {tile && info && (
            <div className="flex">
              <div className="tip-icon"><TileIcon kind={tile.kind} size={46} mapId={mapId} n={tile.n} /></div>
              <div className="tip-text">
                <div className="tip-name">{info.name}</div>
                <span className="tip-pool" style={{ background: POOL_TINT[info.pool] }}>{info.pool}</span>
                <p>{info.text}</p>
                {status && <p className="tip-status">{status}</p>}
              </div>
            </div>
          )}
          {extras.map((e) => (
            <div key={e.name} className="tip-extra flex">
              <div className="tip-icon text-3xl leading-none">{e.emoji}</div>
              <div className="tip-text"><div className="tip-name">{e.name}</div><p>{e.text}</p></div>
            </div>
          ))}
        </div>
      </div>
      <Trim mapId={mapId} />
    </div>,
    document.body,
  );
}

/**
 * The board's frame. Pointing at (or tapping) a space that has an effect pops up a tab about it.
 * It works from the pointer's position, so racers standing on a space don't get in the way.
 */
export function HoverBoard({ mapId, tiles, mud, peels, off, children }: {
  mapId: MapId;
  tiles: Record<string, Tile>;
  mud: string[];
  peels: string[];
  off?: boolean;
  children: ReactNode;
}) {
  const [at, setAt] = useState<{ cell: CellGeo; rect: DOMRect } | null>(null);
  const m = MAP_BY_ID[mapId];
  const keyOf = (c: CellGeo) => cellKey(m, c.pos, c.lane);
  const has = (k: string) => !!tiles[k] || mud.includes(k) || peels.includes(k);

  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (off) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const p = { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
    // Later spaces are drawn on top, so they win.
    const cell = [...drawnCells(mapId)].reverse().find((c) => inside(p, outlineOf(mapId, c)));
    setAt((old) => (!cell ? null : old?.cell === cell ? old : { cell, rect }));
  };

  // The tab is pinned to the window, so let go of it when the board moves underneath or a tap lands elsewhere.
  useEffect(() => {
    if (!at) return;
    const clear = () => setAt(null);
    window.addEventListener('scroll', clear, true);
    window.addEventListener('resize', clear);
    window.addEventListener('pointerdown', clear, true);
    return () => {
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('resize', clear);
      window.removeEventListener('pointerdown', clear, true);
    };
  }, [at]);

  const k = at && keyOf(at.cell);
  const show = !off && at && k && has(k) ? at : null;
  const outline = show && outlineOf(mapId, show.cell);
  const xs = outline?.map((p) => p.x) ?? [], ys = outline?.map((p) => p.y) ?? [];
  const extras: Extra[] = [];
  if (k && peels.includes(k)) extras.push({ emoji: ITEMS.peel.emoji, name: ITEMS.peel.name, text: 'Passing over it costs 2 movement. Stopping on it trips you.' });
  if (k && mud.includes(k)) extras.push({ emoji: '🟤', name: 'Mud', text: 'Lose 1 movement passing through. Stopping here trips you.' });

  return (
    <div
      className="relative aspect-[16/9] w-full select-none"
      onPointerMove={(e) => { if (e.pointerType !== 'touch') point(e); }}
      onPointerDown={point}
      onPointerLeave={(e) => { if (e.pointerType !== 'touch') setAt(null); }}
    >
      {children}
      {show && outline && (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 z-10 h-full w-full" aria-hidden>
            <path d={`${svgPath(outline)}Z`} className="tip-glow" data-map={mapId} />
          </svg>
          <TileTip
            key={k}
            mapId={mapId} tile={tiles[k!]} extras={extras}
            box={{
              left: show.rect.left + (Math.min(...xs) / W) * show.rect.width, right: show.rect.left + (Math.max(...xs) / W) * show.rect.width,
              top: show.rect.top + (Math.min(...ys) / H) * show.rect.height, bottom: show.rect.top + (Math.max(...ys) / H) * show.rect.height,
            }}
          />
        </>
      )}
    </div>
  );
}
