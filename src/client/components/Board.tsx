import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { STEP_MS, type FrameRacer, type GameState } from '../../shared/types';
import { RACER_BY_ID, portrait, type RacerId } from '../../shared/racers';
import { ITEMS, type ItemId } from '../../shared/items';
import { abilityOf } from '../../shared/engine';
import { MAP_BY_ID, TILE_INFO, cellKey, raceTitle, walk, type Lane, type MapId, type Tile, type TileKind } from '../../shared/maps';
import { H, TITLE_BOX, W, artFor, drawnCells, locId, svgPath, type Box, type CellGeo, type MapArt, type Pt } from '../mapArt';
import { MAP_ART, POOL_COLOR, POOL_TINT, TileGlyph, TileIcon } from '../tileArt';
import { SceneFrame, Scenery } from './Scenery';
import { PowerFx } from './PowerFx';
import { Die, plain } from './ui';
import type { View } from '../net';

const INK = '#2a2233';
const RAINBOW = ['#e8453c', '#f5c133', '#3d8fd8', '#8a5cc7', '#4caf50', '#f28c28'];
const pctX = (x: number) => `${(x / W) * 100}%`;
const pctY = (y: number) => `${(y / H) * 100}%`;
const STACK = [[0, 0], [0.3, -0.3], [-0.3, -0.3], [0.3, 0.3], [-0.3, 0.3], [0, -0.45]];

// ───────────── callout labels ─────────────

interface Label { x: number; y: number; lines: string[]; box: Box }

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function splitName(name: string): string[] {
  const up = name.toUpperCase();
  if (up.length <= 11) return [up];
  const words = up.split(' ');
  let best = [up], bestLen = up.length;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    if (Math.max(a.length, b.length) < bestLen) { best = [a, b]; bestLen = Math.max(a.length, b.length); }
  }
  return best;
}

/** Finds a free spot beside each space for its callout, like the labels on the reference boards. */
function placeLabels(art: MapArt, cells: CellGeo[], items: { cell: CellGeo; lines: string[]; size: number }[]): (Label | null)[] {
  const placed: Box[] = [TITLE_BOX, art.hud];
  const hitsTrack = (b: Box) => cells.some((c) => {
    const nx = Math.max(b.x, Math.min(c.c.x, b.x + b.w)), ny = Math.max(b.y, Math.min(c.c.y, b.y + b.h));
    return Math.hypot(nx - c.c.x, ny - c.c.y) < art.width * 0.62;
  });
  return items.map(({ cell, lines, size }) => {
    const w = Math.max(...lines.map((l) => l.length)) * size * 0.56 + 10;
    const h = lines.length * size * 1.05 + 6;
    for (const dist of [art.width / 2 + 10, art.width / 2 + 30, art.width / 2 + 55]) {
      for (const side of [1, -1]) {
        for (const tilt of [0, 0.5, -0.5]) {
          const nx = cell.n.x + tilt * cell.n.y, ny = cell.n.y - tilt * cell.n.x, l = Math.hypot(nx, ny);
          const cx = cell.c.x + (side * nx * (dist + w * Math.abs(nx / l) * 0.5)) / l;
          const cy = cell.c.y + (side * ny * (dist + h * Math.abs(ny / l) * 0.5)) / l;
          const box = { x: cx - w / 2, y: cy - h / 2, w, h };
          if (box.x < 36 || box.y < 36 || box.x + w > W - 36 || box.y + h > H - 36) continue;
          if (placed.some((p) => overlaps(p, box)) || hitsTrack(box)) continue;
          placed.push(box);
          return { x: cx, y: cy, lines, box };
        }
      }
    }
    return null;
  });
}

function LabelText({ l, size, color = INK }: { l: Label; size: number; color?: string }) {
  return (
    <text x={l.x} y={l.y - ((l.lines.length - 1) * size * 1.05) / 2 + size * 0.36} textAnchor="middle" fontSize={size} fill={color}
      fontFamily="var(--font-display)" letterSpacing={0.5} stroke="#fffaf0" strokeWidth={5} paintOrder="stroke" strokeLinejoin="round">
      {l.lines.map((line, i) => <tspan key={i} x={l.x} dy={i ? size * 1.05 : 0}>{line}</tspan>)}
    </text>
  );
}

function Banner({ x, y, text, checkered }: { x: number; y: number; text: string; checkered?: boolean }) {
  const w = text.length * 15 + 34;
  return (
    <g stroke={INK} strokeWidth={3}>
      <path d={`M${x - w / 2} ${y - 22} V${y + 40} M${x + w / 2} ${y - 22} V${y + 40}`} strokeWidth={5} stroke="#6b4a2f" />
      <circle cx={x - w / 2} cy={y - 24} r={5} fill="#e8453c" /><circle cx={x + w / 2} cy={y - 24} r={5} fill="#e8453c" />
      <rect x={x - w / 2 + 3} y={y - 16} width={w - 6} height={34} rx={3} fill={checkered ? 'url(#wr-check)' : '#fffaf0'} />
      {checkered && <rect x={x - w / 2 + 14} y={y - 10} width={w - 28} height={22} rx={3} fill="#fffaf0" />}
      <text x={x} y={y + 8} textAnchor="middle" fontSize={20} fill={INK} stroke="none" fontFamily="var(--font-display)">{text}</text>
    </g>
  );
}

function TitlePlaque({ mapId, subtitle }: { mapId: MapId; subtitle: string }) {
  const m = MAP_BY_ID[mapId];
  const b = TITLE_BOX;
  const name = m.name.toUpperCase();
  const fs = Math.min(64, 1180 / name.length);
  const sw = Math.min(b.w - 40, subtitle.length * 12.5 + 40);
  return (
    <g>
      <defs>
        <linearGradient id="wr-title" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb347" /><stop offset="1" stopColor="#e8453c" /></linearGradient>
      </defs>
      <path d={`M${b.x} ${b.y + 14} L${b.x + 18} ${b.y} H${b.x + b.w - 18} L${b.x + b.w} ${b.y + 14} V${b.y + 96} L${b.x + b.w - 18} ${b.y + 110} H${b.x + 18} L${b.x} ${b.y + 96} Z`}
        fill="#fbf1dc" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      <text x={800} y={b.y + 58 + fs * 0.28} textAnchor="middle" fontSize={fs} fill="url(#wr-title)" stroke={INK} strokeWidth={5} paintOrder="stroke" strokeLinejoin="round" fontFamily="var(--font-display)" letterSpacing={1}>
        {name}
      </text>
      <rect x={800 - sw / 2} y={b.y + 98} width={sw} height={32} rx={4} fill="#f5c133" stroke={INK} strokeWidth={3.5} />
      <text x={800} y={b.y + 121} textAnchor="middle" fontSize={19} fill={INK} fontFamily="var(--font-display)" letterSpacing={0.5}>{subtitle}</text>
    </g>
  );
}

// ───────────── the map ─────────────

/** The map itself: scenery, the track and its tiles. Tokens and the HUD go in `children`. */
export function TrackView({ mapId, tiles, mud = [], mini, subtitle, children }: {
  mapId: MapId;
  tiles: Record<string, Tile>;
  mud?: string[];
  /** Small preview (vote cards): no numbers, labels or banners. */
  mini?: boolean;
  /** Text on the title plaque's ribbon. */
  subtitle?: string;
  children?: ReactNode;
}) {
  const m = MAP_BY_ID[mapId];
  const art = artFor(mapId);
  const cells = drawnCells(mapId);
  const w = art.width;
  const keyOf = (c: CellGeo) => cellKey(m, c.pos, c.lane);
  const isCross = (c: CellGeo) => !!m.crossing && c.lane === 'main' && c.pos === m.crossing[0];
  const forked = m.alt && !m.alt.startOnly;
  const numberOf = (c: CellGeo) => {
    if (isCross(c)) return `${m.crossing![0]}/${m.crossing![1]}`;
    if (c.lane === 'alt') return forked ? `${c.pos}U` : '';
    if (forked && c.pos > m.alt!.from && c.pos < m.alt!.to) return `${c.pos}D`;
    return String(c.pos);
  };
  const fillOf = (c: CellGeo, t?: Tile) => {
    if (t) return POOL_TINT[TILE_INFO[t.kind].pool];
    if (c.lane === 'alt' && m.alt?.startOnly) return '#c9ccd6';
    return RAINBOW[c.pos % RAINBOW.length];
  };
  const finish = art.cells.get(locId(m.finish, 'main'))!;
  const start = art.cells.get(locId(0, 'main'))!;

  const tileKeys = Object.keys(tiles).sort().join(',');
  const labels = useMemo(() => {
    if (mini) return [] as { label: Label | null; key: string; size: number }[];
    const items = cells
      .filter((c) => tiles[keyOf(c)] && c.pos !== 0 && !(c.lane === 'main' && c.pos === m.finish))
      // Mystery boxes speak for themselves.
      .filter((c) => tiles[keyOf(c)].kind !== 'mystery')
      // One callout per run of identical tiles.
      .filter((c) => {
        const t = tiles[keyOf(c)];
        const prev = art.cells.get(locId(c.pos - 1, c.lane));
        return !(prev && tiles[keyOf(prev)]?.kind === t.kind);
      })
      .map((c) => ({ cell: c, key: keyOf(c), lines: splitName(TILE_INFO[tiles[keyOf(c)].kind].name), size: 17 }));
    const flags = [
      { cell: start, key: '__start', lines: ['START'], size: 30 },
      { cell: finish, key: '__finish', lines: ['FINISH LINE'], size: 30 },
    ];
    const all = [...flags, ...items];
    const placed = placeLabels(art, cells, all.map(({ cell, lines, size }) => ({ cell, lines, size })));
    return all.map((it, i) => ({ label: placed[i], key: it.key, size: it.size }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapId, tileKeys, mini]);

  const links = Object.entries(tiles).filter(([k, t]) => t.kind === 'wormhole' && t.link && k < t.link);
  const cellByKey = new Map(cells.map((c) => [keyOf(c), c]));

  return (
    <div className="relative aspect-[16/9] w-full select-none">
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" role="img" aria-label={`${m.name} board`}>
        <defs>
          <filter id="wr-gray"><feColorMatrix type="saturate" values="0" /></filter>
          <pattern id="wr-check" width="20" height="20" patternUnits="userSpaceOnUse">
            <rect width="20" height="20" fill="#fff" /><rect width="10" height="10" fill={INK} /><rect x="10" y="10" width="10" height="10" fill={INK} />
          </pattern>
          <pattern id="wr-hazard" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="24" height="24" fill="#f5c133" /><rect width="12" height="24" fill={INK} />
          </pattern>
          <filter id="wr-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2" floodColor="#000" floodOpacity="0.35" /></filter>
        </defs>
        <Scenery mapId={mapId} art={art} image={MAP_ART[mapId]} />

        {/* track border */}
        {art.paths.map((p, i) => <path key={`o${i}`} d={svgPath(p)} fill="none" stroke={INK} strokeWidth={w + 22} strokeLinejoin="round" strokeLinecap="round" />)}
        {art.paths.map((p, i) => (
          <g key={`b${i}`}>
            <path d={svgPath(p)} fill="none" stroke={i === 1 && m.alt?.startOnly ? '#f5c133' : '#fffaf0'} strokeWidth={w + 14} strokeLinejoin="round" strokeLinecap="round" />
            {i === 1 && m.alt?.startOnly && <path d={svgPath(p)} fill="none" stroke={INK} strokeWidth={w + 14} strokeDasharray="14 14" />}
          </g>
        ))}

        {/* spaces */}
        {cells.map((c) => {
          const t = tiles[keyOf(c)];
          const isFinish = c.lane === 'main' && c.pos === m.finish;
          return (
            <path key={locId(c.pos, c.lane)} d={svgPath(c.poly) + 'Z'}
              fill={isFinish ? 'url(#wr-check)' : c.pos === 0 && c.lane === 'main' ? '#fffaf0' : fillOf(c, t)}
              stroke={INK} strokeWidth={mini ? 4 : 3} strokeLinejoin="round" />
          );
        })}
        {art.crossing && (
          <g transform={`rotate(45 ${art.crossing.x} ${art.crossing.y})`}>
            <rect x={art.crossing.x - w * 0.66} y={art.crossing.y - w * 0.66} width={w * 1.32} height={w * 1.32} rx={6} fill="url(#wr-hazard)" stroke={INK} strokeWidth={4} />
            <rect x={art.crossing.x - w * 0.46} y={art.crossing.y - w * 0.46} width={w * 0.92} height={w * 0.92} rx={4} fill={tiles[String(m.crossing![0])] ? POOL_TINT[TILE_INFO[tiles[String(m.crossing![0])].kind].pool] : '#7d838e'} stroke={INK} strokeWidth={3} />
          </g>
        )}

        {/* wormhole links */}
        {links.map(([a, t], i) => {
          const A = cellByKey.get(a)?.c, B = t.link ? cellByKey.get(t.link)?.c : undefined;
          if (!A || !B) return null;
          const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 - 120;
          return <path key={i} d={`M${A.x} ${A.y} Q${mx} ${my} ${B.x} ${B.y}`} fill="none" stroke="#7fd0ff" strokeWidth={5} strokeDasharray="4 12" strokeLinecap="round" opacity={0.9} />;
        })}

        {/* numbers and tiles */}
        {cells.map((c) => {
          const k = keyOf(c);
          const t = tiles[k];
          const isFinish = c.lane === 'main' && c.pos === m.finish;
          if (c.pos === 0 && c.lane === 'main') {
            return mini ? null : <text key={k} x={c.c.x} y={c.c.y + w * 0.13} textAnchor="middle" fontSize={w * 0.34} fill="#4caf50" fontFamily="var(--font-display)" stroke={INK} strokeWidth={1.5}>GO</text>;
          }
          if (isFinish) return null;
          if (t) {
            const info = TILE_INFO[t.kind];
            return (
              <g key={k} filter={mini ? undefined : 'url(#wr-shadow)'}>
                <title>{`${info.name}: ${info.text}`}</title>
                <TileGlyph t={t} x={c.c.x} y={c.c.y} s={w * (mini ? 0.9 : 1.04)} mapId={mapId} />
              </g>
            );
          }
          if (mini) return null;
          const label = numberOf(c);
          const dark = c.lane === 'main' && ['#3d8fd8', '#8a5cc7', '#e8453c'].includes(fillOf(c));
          return (
            <text key={k} x={c.c.x} y={c.c.y + w * (label.length > 3 ? 0.1 : 0.15)} textAnchor="middle" fontSize={w * (label.length > 3 ? 0.3 : 0.42)}
              fill={dark && !isCross(c) ? '#fffaf0' : isCross(c) ? '#fffaf0' : INK} fontFamily="var(--font-display)"
              stroke={dark || isCross(c) ? INK : 'none'} strokeWidth={dark || isCross(c) ? 3 : 0} paintOrder="stroke">
              {label}
            </text>
          );
        })}

        {/* Clawd's mud */}
        {!mini && mud.map((k) => {
          const c = cellByKey.get(k);
          if (!c) return null;
          return (
            <g key={`mud${k}`}>
              <title>Mud: lose 1 movement passing through, trip if you stop</title>
              <path d={`M${c.c.x - w * 0.32} ${c.c.y + w * 0.05} Q${c.c.x - w * 0.36} ${c.c.y - w * 0.28} ${c.c.x - w * 0.02} ${c.c.y - w * 0.26} Q${c.c.x + w * 0.36} ${c.c.y - w * 0.3} ${c.c.x + w * 0.32} ${c.c.y + w * 0.04} Q${c.c.x + w * 0.3} ${c.c.y + w * 0.3} ${c.c.x} ${c.c.y + w * 0.26} Q${c.c.x - w * 0.3} ${c.c.y + w * 0.3} ${c.c.x - w * 0.32} ${c.c.y + w * 0.05} Z`}
                fill="#7a5230" stroke={INK} strokeWidth={3} opacity={0.95} />
              <circle cx={c.c.x - w * 0.1} cy={c.c.y - w * 0.08} r={w * 0.06} fill="#a37a52" />
            </g>
          );
        })}

        {/* route names */}
        {!mini && m.alt && (() => {
          const mid = art.cells.get(locId(m.alt.from + Math.ceil(m.alt.len / 2), 'alt'))!;
          const side = mid.n.y > 0 ? -1 : 1;
          const x = mid.c.x + mid.n.x * side * (w / 2 + 22), y = mid.c.y + mid.n.y * side * (w / 2 + 22);
          const text = `${m.alt.name.toUpperCase()}${m.alt.startOnly ? ' – HIGH RISK!' : ' – RISKY & FAST'}`;
          return (
            <text x={x} y={y} textAnchor="middle" fontSize={20} fill={INK} fontFamily="var(--font-display)" stroke="#fffaf0" strokeWidth={6} paintOrder="stroke" letterSpacing={0.5}>{text}</text>
          );
        })()}

        {/* callouts */}
        {labels.map(({ label, key, size }) => {
          if (!label) return null;
          if (key === '__start' || key === '__finish') return <Banner key={key} x={label.x} y={label.y} text={label.lines[0]} checkered={key === '__finish'} />;
          return <LabelText key={key} l={label} size={size} />;
        })}

        {!mini && <TitlePlaque mapId={mapId} subtitle={subtitle ?? `${m.size.toUpperCase()} MAP • ${m.finish} SPACES • ${art.tagline}`} />}
        <SceneFrame mapId={mapId} />
      </svg>
      {children}
    </div>
  );
}

// ───────────── tokens ─────────────

function Token({ r, path, slot, color, ability, focus, size, got }: {
  r: FrameRacer; path: Pt[]; slot: number;
  color: string; ability: RacerId | null; focus: boolean; size: number;
  /** An item it just grabbed, popping up overhead. */
  got?: ItemId;
}) {
  const [ox, oy] = STACK[slot % STACK.length].map((v) => v * size);
  const xs = path.map((p, k) => pctX(p.x + (k === path.length - 1 ? ox : 0)));
  const ys = path.map((p, k) => pctY(p.y + (k === path.length - 1 ? oy : 0) - (k > 0 && k < path.length - 1 ? 14 : 0)));
  const duration = path.length > 1 ? Math.min(path.length - 1, 12) * (STEP_MS / 1000) : 0.4;
  const def = RACER_BY_ID[r.id];
  const copying = r.id === 'cam' && ability && ability !== 'cam';
  return (
    <motion.div
      className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
      style={{ width: `${(size / W) * 100}%`, zIndex: got ? 35 : focus ? 30 : 20 }}
      initial={false}
      animate={{ left: xs, top: ys }}
      transition={{ duration, ease: 'easeInOut' }}
    >
      <motion.div
        animate={{ rotate: r.tripped ? 90 : 0, scale: focus ? 1.18 : 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 14 }}
        className="relative aspect-square w-full"
      >
        <div
          className={clsx('h-full w-full overflow-hidden rounded-full border-[3px] border-ink shadow-pop-sm', r.tripped && 'grayscale-[60%]')}
          style={{ background: def.color, boxShadow: `0 0 0 3px ${color}, 2px 3px 0 3px #23203a` }}
        >
          <img src={portrait(r.id)} alt={def.name} className="h-full w-full object-cover" draggable={false} />
        </div>
        {r.shield && (
          <motion.span title={ITEMS.shield.name} className="absolute -inset-[14%] rounded-full border-[3px] border-sky bg-sky/25"
            animate={{ scale: [1, 1.07, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} />
        )}
        {r.tripped && <span className="absolute -top-2 -right-1 text-lg">💫</span>}
        {r.place && <span className="absolute -top-3 -right-2 text-xl">{r.place === 1 ? '🥇' : '🥈'}</span>}
        {copying && (
          <img src={portrait(ability!)} alt="" title={`Copying ${RACER_BY_ID[ability!].name}`} className="absolute -bottom-1 -left-1 h-1/2 w-1/2 rounded-full border-2 border-ink object-cover" />
        )}
      </motion.div>
      <AnimatePresence>
        {got && (
          <motion.div key="got" className="absolute bottom-full left-1/2 grid aspect-square w-[110%] place-items-center rounded-xl border-[3px] border-ink bg-white text-[clamp(16px,2.6vw,36px)] leading-none shadow-pop-sm"
            initial={{ x: '-50%', y: '60%', scale: 0.2, rotate: -180 }} animate={{ x: '-50%', y: '-8%', scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.4 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
            {ITEMS[got].emoji}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** Remembers where each token was, so it can walk along the track to its new space. */
function useTokenPaths(mapId: MapId, art: MapArt, racers: FrameRacer[]) {
  const prev = useRef(new Map<RacerId, { pos: number; lane: Lane }>());
  const m = MAP_BY_ID[mapId];
  const paths = useMemo(() => {
    const out = new Map<RacerId, Pt[]>();
    for (const r of racers) {
      const to = { pos: r.pos, lane: r.lane };
      const from = prev.current.get(r.id) ?? to;
      const steps = walk(m, from, to) ?? [from, to];
      out.set(r.id, steps.map((l) => art.cells.get(locId(l.pos, l.lane))?.c).filter((p): p is Pt => !!p));
    }
    return out;
  }, [racers, m, art]);
  useEffect(() => {
    for (const r of racers) prev.current.set(r.id, { pos: r.pos, lane: r.lane });
  }, [racers]);
  return paths;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Where the dice and narration go on a map. */
export function Hud({ mapId, children }: { mapId: MapId; children: ReactNode }) {
  const h = artFor(mapId).hud;
  return (
    <div
      className="absolute z-[15] flex flex-col items-center justify-center gap-[4%] text-center"
      style={{ left: pctX(h.x), top: pctY(h.y), width: pctX(h.w), height: pctY(h.h) }}
    >
      {children}
    </div>
  );
}

export const titleStyle = { WebkitTextStroke: '1.5px #23203a', textShadow: '2px 2px 0 #23203a' } as const;

export function Board({ s, v }: { s: GameState; v: View }) {
  const race = s.race!;
  const [ref, width] = useWidth();
  const art = artFor(race.map);
  const m = MAP_BY_ID[race.map];
  const racers: FrameRacer[] = v.frame?.racers ?? race.racers.map((r) => ({ id: r.id, pos: r.pos, lane: r.lane, tripped: r.tripped, place: r.place, items: r.items, shield: r.shield }));
  const mud = v.frame?.mud ?? race.mud;
  const peels = v.frame?.peels ?? race.peels;
  const tiles = v.frame?.tiles ?? race.tiles;
  const focus = v.frame?.focus ?? race.pending?.racer;
  const paths = useTokenPaths(race.map, art, racers);

  // Stack slots for racers sharing a space.
  const slots = new Map<RacerId, number>();
  const count = new Map<string, number>();
  for (const r of racers) {
    const k = cellKey(m, r.pos, r.lane);
    const n = count.get(k) ?? 0;
    slots.set(r.id, n);
    count.set(k, n + 1);
  }
  const shownRace = { ...race, racers: race.racers.map((r) => ({ ...r, ...racers.find((x) => x.id === r.id)! })) };
  const banner = v.banner;
  const dice = race.lastDice ? v.dice : null;
  const compact = art.hud.w < 320 || art.hud.h < 200;
  const subtitle = race.map === 'classic'
    ? `RACE ${race.num + 1} OF 4 • ${raceTitle(race.map, race.num).toUpperCase()}`
    : `RACE ${race.num + 1} OF 4 • ${m.finish} SPACES • ${art.tagline}`;

  return (
    <div ref={ref}>
      <TrackView mapId={race.map} tiles={tiles} mud={mud} subtitle={subtitle}>
        {racers.map((r) => {
          const rr = race.racers.find((x) => x.id === r.id)!;
          const owner = s.players.find((p) => p.id === rr.owner);
          const ab = abilityOf(shownRace, shownRace.racers.find((x) => x.id === r.id)!);
          const at = art.cells.get(locId(r.pos, r.lane))!.c;
          const path = paths.get(r.id) ?? [];
          return (
            <Token key={r.id} r={r} path={path.length ? path : [at]} slot={slots.get(r.id) ?? 0}
              color={owner?.color ?? '#000'} ability={ab} focus={focus === r.id} size={art.width * 0.95}
              got={v.frame?.got?.racer === r.id ? v.frame.got.item : undefined} />
          );
        })}
        {/* Banana Peels sit in the corner of their space, on top of any racer standing there. */}
        {peels.map((k) => {
          const c = drawnCells(race.map).find((x) => cellKey(m, x.pos, x.lane) === k)?.c;
          if (!c) return null;
          const size = art.width * 0.5;
          return (
            <div key={`peel${k}`} title={`${ITEMS.peel.name}: passing over it costs 2 movement, stopping on it trips you`}
              className="absolute z-[32] grid aspect-square -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-ink bg-cream leading-none"
              style={{ left: pctX(c.x + art.width * 0.32), top: pctY(c.y + art.width * 0.32), width: pctX(size), fontSize: (width * size * 0.62) / W }}>
              {ITEMS.peel.emoji}
            </div>
          );
        })}
        <Hud mapId={race.map}>
          <div className="flex min-h-[34%] items-center gap-3">
            {dice ? dice.values.map((d, i) => (
              <Die key={`${v.diceKey}-${i}`} value={d} size={Math.max(28, Math.round(width * (compact ? 0.045 : 0.055)))} rollKey={`${v.diceKey}-${i}`} />
            )) : race.remix && <span className="text-[clamp(20px,4vw,48px)]">🎧</span>}
          </div>
          <AnimatePresence mode="wait">
            {banner && (
              <motion.div
                key={banner.text + v.diceKey}
                initial={{ y: 10, opacity: 0, scale: 0.9 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: -10, opacity: 0 }}
                transition={{ duration: 0.18 }}
                style={{ fontSize: Math.max(9, Math.min(17, width * (compact ? 0.0115 : 0.0135))) }}
                className={clsx(
                  'max-w-full rounded-xl border-[3px] border-ink px-[0.8em] py-[0.25em] leading-tight font-extrabold shadow-pop-sm',
                  banner.tone === 'bad' ? 'bg-bubble' : banner.tone === 'good' ? 'bg-turf' : banner.tone === 'power' ? 'bg-grape text-white' : banner.tone === 'big' ? 'bg-sun' : 'bg-white',
                )}
              >
                {plain(banner.text)}
              </motion.div>
            )}
          </AnimatePresence>
          {race.remix && <div className="chip bg-grape text-white">REMIX ACTIVE</div>}
          {race.jinx && <div className="chip bg-grass text-white">JINXED: −2</div>}
          {race.limit && <div className="chip bg-sky text-white">SPEED LIMIT 3</div>}
        </Hud>
        <PowerFx fx={v.fx} />
      </TrackView>
    </div>
  );
}

/** The tiles on a track, explained. */
export function TileKey({ mapId, tiles, all }: { mapId: MapId; tiles: Record<string, Tile>; all?: boolean }) {
  const m = MAP_BY_ID[mapId];
  const present = new Set(Object.values(tiles).map((t) => t.kind));
  const pool: TileKind[] = ['mystery', ...m.pools.material, ...m.pools.trap, ...m.pools.utility];
  const kinds = all ? pool : pool.filter((k) => present.has(k));
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      {kinds.map((k) => {
        const info = TILE_INFO[k];
        return (
          <div key={k} className="flex items-start gap-2 rounded-xl border-2 px-2 py-1.5" style={{ background: POOL_TINT[info.pool], borderColor: `${POOL_COLOR[info.pool]}55` }}>
            <TileIcon kind={k} size={38} mapId={mapId} />
            <div className="min-w-0 text-[12.5px] leading-snug">
              <b>{info.name}</b> <span className="text-[10px] font-extrabold tracking-wide uppercase" style={{ color: POOL_COLOR[info.pool] }}>{info.pool}</span>
              <div className="font-semibold text-ink/75">{info.text}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
