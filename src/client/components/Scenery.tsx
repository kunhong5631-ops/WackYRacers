import type { ReactNode } from 'react';
import type { MapId } from '../../shared/maps';
import { H, TITLE_BOX, W, svgPath, type MapArt } from '../mapArt';

/**
 * Hand-drawn (SVG) scenery for each map, after the reference boards: background, set pieces
 * and frame. Small props are only placed where they don't cover the track.
 */

const INK = '#2a2233';

function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

interface Ctx { art: MapArt; clear: (x: number, y: number, r: number) => boolean; rnd: () => number }

function makeCtx(art: MapArt, seed: number): Ctx {
  const cells = [...art.cells.values()].map((c) => c.c);
  const boxes = [TITLE_BOX, art.hud];
  const clear = (x: number, y: number, r: number) =>
    x - r > 14 && x + r < W - 14 && y - r > 14 && y + r < H - 14 &&
    cells.every((c) => Math.hypot(c.x - x, c.y - y) > r + art.width / 2 + 12) &&
    boxes.every((b) => x + r < b.x || x - r > b.x + b.w || y + r < b.y || y - r > b.y + b.h);
  return { art, clear, rnd: rng(seed) };
}

/** Places props at the listed spots that are clear of the track. */
function scatter(ctx: Ctx, spots: [number, number, number][], draw: (x: number, y: number, s: number, i: number) => ReactNode) {
  return spots.filter(([x, y, s]) => ctx.clear(x, y, s * 0.5)).map(([x, y, s], i) => <g key={i}>{draw(x, y, s, i)}</g>);
}

/** Random spots over the whole board, kept clear of the track. */
function randomSpots(ctx: Ctx, n: number, size: [number, number], gap = 70): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let t = 0; t < n * 40 && out.length < n; t++) {
    const x = 30 + ctx.rnd() * (W - 60), y = 30 + ctx.rnd() * (H - 60), s = size[0] + ctx.rnd() * (size[1] - size[0]);
    if (!ctx.clear(x, y, s * 0.5)) continue;
    if (out.some(([ox, oy]) => Math.hypot(ox - x, oy - y) < gap)) continue;
    out.push([x, y, s]);
  }
  return out;
}

const Band = ({ art, color, extra = 46, opacity = 1 }: { art: MapArt; color: string; extra?: number; opacity?: number }) => (
  <g opacity={opacity}>
    {art.paths.map((p, i) => <path key={i} d={svgPath(p)} fill="none" stroke={color} strokeWidth={art.width + extra} strokeLinejoin="round" strokeLinecap="round" />)}
  </g>
);

// ───────────── props ─────────────

function Pine({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g>
      <rect x={x - s * 0.06} y={y + s * 0.3} width={s * 0.12} height={s * 0.2} fill="#6b4a2f" />
      {[0, 1, 2].map((k) => (
        <path key={k} d={`M${x} ${y - s * 0.5 + k * s * 0.22} L${x + s * (0.22 + k * 0.08)} ${y - s * 0.12 + k * s * 0.22} L${x - s * (0.22 + k * 0.08)} ${y - s * 0.12 + k * s * 0.22} Z`}
          fill={k % 2 ? '#2f7a4a' : '#3a8c55'} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      ))}
      <path d={`M${x} ${y - s * 0.5} L${x + s * 0.08} ${y - s * 0.36} L${x - s * 0.08} ${y - s * 0.36} Z`} fill="#fff" />
    </g>
  );
}

function Asteroid({ x, y, s, seed }: { x: number; y: number; s: number; seed: number }) {
  const r = rng(seed);
  const pts = Array.from({ length: 9 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 9, rr = s * (0.38 + r() * 0.14);
    return `${(x + rr * Math.cos(a)).toFixed(1)} ${(y + rr * Math.sin(a)).toFixed(1)}`;
  });
  return (
    <g>
      <path d={`M${pts.join(' L')} Z`} fill="#8d8a97" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
      <circle cx={x - s * 0.1} cy={y - s * 0.08} r={s * 0.1} fill="#6e6b78" stroke={INK} strokeWidth={2} />
      <circle cx={x + s * 0.14} cy={y + s * 0.1} r={s * 0.07} fill="#6e6b78" stroke={INK} strokeWidth={2} />
    </g>
  );
}

function Sparkle({ x, y, s, color = '#ffd84d' }: { x: number; y: number; s: number; color?: string }) {
  return <path d={`M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s} Z`} fill={color} />;
}

function Fish({ x, y, s, color, flip }: { x: number; y: number; s: number; color: string; flip?: boolean }) {
  return (
    <g transform={flip ? `translate(${2 * x} 0) scale(-1 1)` : undefined}>
      <path d={`M${x + s * 0.35} ${y} L${x + s * 0.6} ${y - s * 0.2} L${x + s * 0.6} ${y + s * 0.2} Z`} fill={color} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <ellipse cx={x} cy={y} rx={s * 0.4} ry={s * 0.24} fill={color} stroke={INK} strokeWidth={2.5} />
      <circle cx={x - s * 0.2} cy={y - s * 0.04} r={s * 0.05} fill={INK} />
    </g>
  );
}

function Coral({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  const b = (dx: number, h: number, bend: number) => `M${x + dx * s} ${y} Q${x + (dx + bend) * s} ${y - h * s * 0.6} ${x + (dx + bend * 1.6) * s} ${y - h * s}`;
  return (
    <g stroke={color} strokeWidth={s * 0.11} strokeLinecap="round" fill="none">
      <path d={b(0, 0.9, 0.05)} />
      <path d={b(-0.05, 0.7, -0.25)} />
      <path d={b(0.05, 0.65, 0.3)} />
      <path d={b(0, 0.5, -0.45)} />
    </g>
  );
}

function Weed({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g stroke="#3f9b4f" strokeWidth={s * 0.08} strokeLinecap="round" fill="none">
      {[-0.15, 0, 0.15].map((dx, i) => (
        <path key={i} d={`M${x + dx * s} ${y} C${x + (dx + 0.2) * s} ${y - s * 0.3} ${x + (dx - 0.2) * s} ${y - s * 0.6} ${x + (dx + 0.1) * s} ${y - s * (0.85 + i * 0.08)}`} />
      ))}
    </g>
  );
}

function Tent({ x, y, s, a = '#e8453c', b = '#fff' }: { x: number; y: number; s: number; a?: string; b?: string }) {
  const w = s * 0.5;
  return (
    <g stroke={INK} strokeWidth={3} strokeLinejoin="round">
      <rect x={x - w} y={y - s * 0.05} width={w * 2} height={s * 0.4} fill={b} />
      {[-0.6, -0.2, 0.2, 0.6].map((k, i) => <rect key={i} x={x + k * w - w * 0.1} y={y - s * 0.05} width={w * 0.2} height={s * 0.4} fill={a} stroke="none" />)}
      <rect x={x - w} y={y - s * 0.05} width={w * 2} height={s * 0.4} fill="none" />
      <path d={`M${x - w * 1.1} ${y} L${x} ${y - s * 0.45} L${x + w * 1.1} ${y} Z`} fill={a} />
      <path d={`M${x - w * 0.37} ${y} L${x} ${y - s * 0.45} L${x + w * 0.37} ${y} Z`} fill={b} />
      <path d={`M${x} ${y - s * 0.45} L${x} ${y - s * 0.6} L${x + s * 0.12} ${y - s * 0.55} L${x} ${y - s * 0.5}`} fill="#ffd23f" />
      <path d={`M${x - w * 0.25} ${y + s * 0.35} L${x} ${y + s * 0.08} L${x + w * 0.25} ${y + s * 0.35} Z`} fill="#4a2a3a" />
    </g>
  );
}

function Balloons({ x, y, s }: { x: number; y: number; s: number }) {
  const cs = ['#e8453c', '#3d8fd8', '#f5c133', '#8a5cc7'];
  return (
    <g>
      {cs.map((c, i) => {
        const bx = x + (i - 1.5) * s * 0.2, by = y - s * 0.3 - (i % 2) * s * 0.15;
        return (
          <g key={i}>
            <path d={`M${bx} ${by + s * 0.14} Q${bx + 4} ${y} ${x} ${y + s * 0.3}`} stroke={INK} strokeWidth={1.5} fill="none" />
            <ellipse cx={bx} cy={by} rx={s * 0.11} ry={s * 0.14} fill={c} stroke={INK} strokeWidth={2.5} />
          </g>
        );
      })}
    </g>
  );
}

function Crystal({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  const shard = (dx: number, h: number, w: number, tilt: number) =>
    `M${x + dx * s - w * s} ${y} L${x + (dx + tilt) * s - w * s * 0.8} ${y - h * s * 0.8} L${x + (dx + tilt) * s} ${y - h * s} L${x + (dx + tilt) * s + w * s * 0.8} ${y - h * s * 0.8} L${x + dx * s + w * s} ${y} Z`;
  return (
    <g fill={color} stroke={INK} strokeWidth={3} strokeLinejoin="round">
      <path d={shard(-0.2, 0.6, 0.1, -0.12)} />
      <path d={shard(0.18, 0.7, 0.1, 0.12)} />
      <path d={shard(0, 1, 0.13, 0)} />
      <path d={`M${x} ${y - s * 0.9} L${x - s * 0.03} ${y - s * 0.3}`} stroke="#ffffffaa" strokeWidth={3} />
    </g>
  );
}

function Cloud({ x, y, s, color = '#ffffff' }: { x: number; y: number; s: number; color?: string }) {
  return (
    <g fill={color} stroke={INK} strokeWidth={2.5}>
      <circle cx={x - s * 0.25} cy={y} r={s * 0.22} />
      <circle cx={x + s * 0.25} cy={y} r={s * 0.2} />
      <circle cx={x} cy={y - s * 0.12} r={s * 0.28} />
      <rect x={x - s * 0.25} y={y - s * 0.02} width={s * 0.5} height={s * 0.2} stroke="none" />
    </g>
  );
}

// ───────────── frames ─────────────

function Frame({ kind }: { kind: 'metal' | 'carnival' | 'rope' | 'wood' | 'gold' | 'plain' }) {
  const r = 44;
  if (kind === 'metal') {
    const rivets: ReactNode[] = [];
    for (let x = 40; x < W; x += 80) rivets.push(<circle key={`t${x}`} cx={x} cy={13} r={4} />, <circle key={`b${x}`} cx={x} cy={H - 13} r={4} />);
    for (let y = 60; y < H; y += 80) rivets.push(<circle key={`l${y}`} cx={13} cy={y} r={4} />, <circle key={`r${y}`} cx={W - 13} cy={y} r={4} />);
    return (
      <g>
        <rect x={13} y={13} width={W - 26} height={H - 26} fill="none" stroke="#7d8189" strokeWidth={26} />
        <rect x={26} y={26} width={W - 52} height={H - 52} fill="none" stroke={INK} strokeWidth={4} />
        <rect x={2} y={2} width={W - 4} height={H - 4} fill="none" stroke={INK} strokeWidth={4} />
        <g fill="#b9bcc2" stroke={INK} strokeWidth={1.5}>{rivets}</g>
      </g>
    );
  }
  if (kind === 'carnival') {
    const bulbs: ReactNode[] = [];
    for (let x = 30; x < W; x += 46) bulbs.push(<circle key={`t${x}`} cx={x} cy={14} r={5} />, <circle key={`b${x}`} cx={x} cy={H - 14} r={5} />);
    for (let y = 56; y < H - 30; y += 46) bulbs.push(<circle key={`l${y}`} cx={14} cy={y} r={5} />, <circle key={`r${y}`} cx={W - 14} cy={y} r={5} />);
    return (
      <g>
        <rect x={14} y={14} width={W - 28} height={H - 28} fill="none" stroke="#d93a35" strokeWidth={28} />
        <rect x={28} y={28} width={W - 56} height={H - 56} fill="none" stroke={INK} strokeWidth={4} />
        <rect x={2} y={2} width={W - 4} height={H - 4} fill="none" stroke={INK} strokeWidth={4} />
        <g fill="#ffe27a" stroke={INK} strokeWidth={1.5}>{bulbs}</g>
      </g>
    );
  }
  if (kind === 'rope') {
    return (
      <g>
        <rect x={12} y={12} width={W - 24} height={H - 24} rx={r} fill="none" stroke="#b98a4e" strokeWidth={16} />
        <rect x={12} y={12} width={W - 24} height={H - 24} rx={r} fill="none" stroke="#7a5630" strokeWidth={16} strokeDasharray="6 10" />
        <rect x={2} y={2} width={W - 4} height={H - 4} rx={r + 8} fill="none" stroke={INK} strokeWidth={4} />
        {[[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]].map(([x, y], i) => (
          <g key={i}><circle cx={x} cy={y} r={20} fill="#f3d2b0" stroke={INK} strokeWidth={3} /><path d={`M${x - 12} ${y + 6} L${x} ${y - 14} L${x + 12} ${y + 6}`} stroke="#c98d6a" strokeWidth={3} fill="none" /></g>
        ))}
      </g>
    );
  }
  const color = kind === 'wood' ? '#a8703f' : kind === 'gold' ? '#c9a048' : INK;
  return (
    <g>
      <rect x={8} y={8} width={W - 16} height={H - 16} rx={r} fill="none" stroke={color} strokeWidth={kind === 'plain' ? 6 : 16} />
      <rect x={2} y={2} width={W - 4} height={H - 4} rx={r + 6} fill="none" stroke={INK} strokeWidth={4} />
    </g>
  );
}

// ───────────── scenes ─────────────

function SpaceScene({ ctx }: { ctx: Ctx }) {
  const r = rng(7);
  const stars = Array.from({ length: 170 }, () => [r() * W, r() * H, 0.8 + r() * 1.8, 0.4 + r() * 0.6]);
  return (
    <g>
      <defs>
        <linearGradient id="sp-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1a1c40" /><stop offset="1" stopColor="#2b1f50" /></linearGradient>
        <radialGradient id="sp-neb"><stop offset="0" stopColor="#7b4fc0" stopOpacity="0.55" /><stop offset="1" stopColor="#7b4fc0" stopOpacity="0" /></radialGradient>
        <radialGradient id="sp-neb2"><stop offset="0" stopColor="#2f7fc0" stopOpacity="0.45" /><stop offset="1" stopColor="#2f7fc0" stopOpacity="0" /></radialGradient>
        <linearGradient id="sp-tail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ffb347" stopOpacity="0" /><stop offset="1" stopColor="#ffb347" /></linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#sp-bg)" />
      <ellipse cx={1150} cy={650} rx={420} ry={260} fill="url(#sp-neb)" />
      <ellipse cx={380} cy={260} rx={380} ry={220} fill="url(#sp-neb2)" />
      <ellipse cx={820} cy={330} rx={300} ry={160} fill="url(#sp-neb)" />
      {stars.map(([x, y, s, o], i) => <circle key={i} cx={x} cy={y} r={s} fill="#fff" opacity={o} />)}
      {scatter(ctx, [[1460, 130, 150], [1520, 230, 1]], (x, y, s, i) => i === 0 ? (
        <g>
          <circle cx={x} cy={y} r={s * 0.4} fill="#e8a35a" stroke={INK} strokeWidth={4} />
          <path d={`M${x - s * 0.38} ${y - 12} Q${x} ${y - 4} ${x + s * 0.38} ${y - 16} M${x - s * 0.36} ${y + 14} Q${x} ${y + 22} ${x + s * 0.37} ${y + 10}`} stroke="#c97a3a" strokeWidth={8} fill="none" />
          <ellipse cx={x} cy={y} rx={s * 0.75} ry={s * 0.18} fill="none" stroke="#f3d19a" strokeWidth={9} transform={`rotate(-18 ${x} ${y})`} />
          <ellipse cx={x} cy={y} rx={s * 0.75} ry={s * 0.18} fill="none" stroke={INK} strokeWidth={2} transform={`rotate(-18 ${x} ${y})`} />
        </g>
      ) : null)}
      {scatter(ctx, [[190, 150, 70]], (x, y, s) => (
        <g><circle cx={x} cy={y} r={s * 0.45} fill="#9b7ad8" stroke={INK} strokeWidth={3.5} /><circle cx={x - 8} cy={y - 6} r={7} fill="#7a5bb8" /><circle cx={x + 10} cy={y + 9} r={5} fill="#7a5bb8" /></g>
      ))}
      {scatter(ctx, randomSpots(ctx, 16, [44, 86], 110), (x, y, s, i) => <Asteroid x={x} y={y} s={s} seed={i * 31 + 5} />)}
      {scatter(ctx, randomSpots(ctx, 14, [10, 18], 60), (x, y, s) => <Sparkle x={x} y={y} s={s} />)}
      {scatter(ctx, [[1320, 130, 90], [300, 830, 80]], (x, y, s) => (
        <g transform={`rotate(-25 ${x} ${y})`}>
          <rect x={x - s} y={y - 5} width={s} height={10} fill="url(#sp-tail)" />
          <circle cx={x} cy={y} r={11} fill="#ff8a3d" stroke={INK} strokeWidth={2.5} />
        </g>
      ))}
      {scatter(ctx, [[110, 820, 110], [1500, 840, 100]], (x, y, s) => (
        <g>
          <ellipse cx={x} cy={y} rx={s * 0.5} ry={s * 0.16} fill="#9aa0ad" stroke={INK} strokeWidth={3} />
          <path d={`M${x - s * 0.25} ${y - s * 0.06} Q${x} ${y - s * 0.42} ${x + s * 0.25} ${y - s * 0.06}`} fill="#bfe6ff" stroke={INK} strokeWidth={3} />
          <circle cx={x} cy={y - s * 0.16} r={s * 0.07} fill="#6cbf62" />
          {[-0.3, 0, 0.3].map((k) => <circle key={k} cx={x + k * s} cy={y + 2} r={4} fill="#ffd84d" />)}
        </g>
      ))}
    </g>
  );
}

function SnowScene({ ctx }: { ctx: Ctx }) {
  return (
    <g>
      <defs>
        <linearGradient id="sn-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b9dcf3" /><stop offset="0.55" stopColor="#e7f3fb" /><stop offset="1" stopColor="#f7fbfe" /></linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#sn-sky)" />
      <path d="M0 330 L120 210 L210 280 L330 140 L450 260 L560 180 L700 300 L820 150 L950 270 L1080 160 L1200 280 L1330 120 L1460 240 L1600 170 L1600 900 L0 900 Z" fill="#d6e6f3" stroke="#9fb6c9" strokeWidth={3} />
      <path d="M330 140 L380 190 L350 200 L320 185 L290 195 Z M820 150 L870 200 L835 205 L805 195 L780 205 Z M1330 120 L1385 175 L1350 180 L1320 172 L1290 180 Z" fill="#fff" />
      <path d="M0 520 Q200 380 420 470 Q650 560 860 430 Q1100 300 1320 440 Q1480 530 1600 470 L1600 900 L0 900 Z" fill="#ffffff" stroke="#c4d6e4" strokeWidth={3} />
      <path d="M0 700 Q300 620 600 700 Q900 780 1200 690 Q1450 620 1600 690 L1600 900 L0 900 Z" fill="#f3f8fc" stroke="#d3e1ec" strokeWidth={3} />
      <Band art={ctx.art} color="#ffffff" opacity={0.9} />
      {scatter(ctx, [[1470, 650, 170]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3} strokeLinejoin="round">
          <rect x={x - s * 0.4} y={y - s * 0.1} width={s * 0.8} height={s * 0.42} fill="#9a6a3f" />
          {[0, 1, 2, 3].map((k) => <path key={k} d={`M${x - s * 0.4} ${y + k * s * 0.1} H${x + s * 0.4}`} strokeWidth={1.5} />)}
          <path d={`M${x - s * 0.5} ${y - s * 0.05} L${x} ${y - s * 0.42} L${x + s * 0.5} ${y - s * 0.05} Z`} fill="#7a4b2a" />
          <path d={`M${x - s * 0.5} ${y - s * 0.05} L${x} ${y - s * 0.42} L${x + s * 0.5} ${y - s * 0.05} L${x + s * 0.42} ${y - s * 0.12} L${x} ${y - s * 0.36} L${x - s * 0.42} ${y - s * 0.12} Z`} fill="#fff" />
          <rect x={x - s * 0.08} y={y + s * 0.12} width={s * 0.16} height={s * 0.2} fill="#5a3a20" />
          <rect x={x - s * 0.3} y={y + s * 0.05} width={s * 0.13} height={s * 0.1} fill="#ffd56b" />
          <rect x={x + s * 0.17} y={y + s * 0.05} width={s * 0.13} height={s * 0.1} fill="#ffd56b" />
          <rect x={x + s * 0.2} y={y - s * 0.4} width={s * 0.08} height={s * 0.18} fill="#7d8189" />
          <Cloud x={x + s * 0.3} y={y - s * 0.52} s={s * 0.28} color="#e9eef3" />
        </g>
      ))}
      {scatter(ctx, [[600, 790, 60], [1060, 800, 56]], (x, y, s) => (
        <g stroke={INK} strokeWidth={2.5}>
          <circle cx={x} cy={y} r={s * 0.3} fill="#fff" /><circle cx={x} cy={y - s * 0.42} r={s * 0.2} fill="#fff" />
          <rect x={x - s * 0.14} y={y - s * 0.72} width={s * 0.28} height={s * 0.12} fill={INK} /><rect x={x - s * 0.2} y={y - s * 0.6} width={s * 0.4} height={s * 0.04} fill={INK} />
          <path d={`M${x} ${y - s * 0.42} L${x + s * 0.18} ${y - s * 0.38}`} stroke="#f28c28" strokeWidth={4} />
        </g>
      ))}
      {scatter(ctx, randomSpots(ctx, 26, [50, 90], 70), (x, y, s) => <Pine x={x} y={y} s={s} />)}
      {scatter(ctx, [[60, 700, 80]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3} strokeLinejoin="round"><path d={`M${x - s * 0.45} ${y + s * 0.2} L${x} ${y - s * 0.3} L${x + s * 0.45} ${y + s * 0.2} Z`} fill="#f5c133" /><path d={`M${x - s * 0.1} ${y + s * 0.2} L${x} ${y - s * 0.05} L${x + s * 0.1} ${y + s * 0.2}`} fill="#8a5a2a" /></g>
      ))}
    </g>
  );
}

function KitchenScene({ ctx }: { ctx: Ctx }) {
  const r = rng(3);
  const crumbs = Array.from({ length: 120 }, () => [r() * W, 140 + r() * (H - 140), 1 + r() * 2.5]);
  return (
    <g>
      <rect width={W} height={H} fill="#f4e5c8" />
      {crumbs.map(([x, y, s], i) => <circle key={i} cx={x} cy={y} r={s} fill="#d9c39a" />)}
      {/* back wall & cabinets */}
      <rect x={0} y={0} width={W} height={120} fill="#e9c98f" />
      <path d={`M0 120 H${W}`} stroke={INK} strokeWidth={4} />
      {[[40, 'sink'], [1180, 'cab']].map(([x, k]) => (
        <g key={String(x)} stroke={INK} strokeWidth={3}>
          <rect x={Number(x)} y={18} width={380} height={96} rx={8} fill="#b9814b" />
          {[0, 1, 2].map((i) => <g key={i}><rect x={Number(x) + 12 + i * 124} y={28} width={110} height={76} rx={6} fill="#c99560" /><rect x={Number(x) + 60 + i * 124} y={60} width={14} height={6} rx={3} fill="#e9e3d6" /></g>)}
          {k === 'sink' && <g><rect x={120} y={66} width={200} height={42} rx={8} fill="#c9d1d8" /><path d="M220 66 V40 Q220 26 236 26 H252" fill="none" strokeWidth={6} stroke="#8d969e" /></g>}
        </g>
      ))}
      <Band art={ctx.art} color="#fffaf0" extra={40} opacity={0.65} />
      {/* cutting board under the HUD */}
      {(() => {
        const h = ctx.art.hud;
        return (
          <g stroke={INK} strokeWidth={4}>
            <rect x={h.x - 34} y={h.y - 24} width={h.w + 68} height={h.h + 48} rx={26} fill="#c98e55" />
            <circle cx={h.x + h.w + 10} cy={h.y + h.h / 2} r={10} fill="#f4e5c8" />
            {[0.25, 0.5, 0.75].map((k) => <path key={k} d={`M${h.x - 10} ${h.y + h.h * k} Q${h.x + h.w * 0.5} ${h.y + h.h * k - 12} ${h.x + h.w} ${h.y + h.h * k}`} stroke="#b37a43" strokeWidth={3} fill="none" />)}
          </g>
        );
      })()}
      {scatter(ctx, [[110, 430, 120]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3.5}>
          <path d={`M${x + s * 0.3} ${y - s * 0.15} Q${x + s * 0.52} ${y - s * 0.15} ${x + s * 0.5} ${y + s * 0.05} Q${x + s * 0.48} ${y + s * 0.22} ${x + s * 0.28} ${y + s * 0.2}`} fill="none" strokeWidth={8} />
          <rect x={x - s * 0.32} y={y - s * 0.3} width={s * 0.64} height={s * 0.65} rx={12} fill="#fff" />
          <ellipse cx={x} cy={y - s * 0.3} rx={s * 0.32} ry={s * 0.08} fill="#6b3e22" />
          <path d={`M${x - 12} ${y - s * 0.45} q-8 -20 4 -36 M${x + 12} ${y - s * 0.45} q-8 -20 4 -36`} fill="none" stroke="#c9c1b4" strokeWidth={3} />
        </g>
      ))}
      {scatter(ctx, [[110, 700, 170]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3.5} strokeLinejoin="round">
          <rect x={x - s * 0.3} y={y - s * 0.45} width={s * 0.5} height={s * 0.8} fill="#f5c133" />
          <path d={`M${x + s * 0.2} ${y - s * 0.45} L${x + s * 0.34} ${y - s * 0.52} L${x + s * 0.34} ${y + s * 0.28} L${x + s * 0.2} ${y + s * 0.35} Z`} fill="#d99a1f" />
          <path d={`M${x - s * 0.3} ${y - s * 0.45} L${x - s * 0.16} ${y - s * 0.52} L${x + s * 0.34} ${y - s * 0.52} L${x + s * 0.2} ${y - s * 0.45} Z`} fill="#fbe08a" />
          <text x={x - s * 0.05} y={y - s * 0.08} textAnchor="middle" fontSize={s * 0.16} fill="#e8453c" fontFamily="var(--font-display)" stroke={INK} strokeWidth={1.5} transform={`rotate(-12 ${x} ${y})`}>CRUNCH</text>
          <ellipse cx={x - s * 0.05} cy={y + s * 0.15} rx={s * 0.17} ry={s * 0.1} fill="#fff" />
          {[-0.1, 0, 0.08].map((k) => <circle key={k} cx={x + k * s} cy={y + s * 0.13} r={5} fill="#e8a35a" />)}
        </g>
      ))}
      {scatter(ctx, [[1480, 640, 190], [1460, 400, 120]], (x, y, s, i) => i === 0 ? (
        <g stroke={INK} strokeWidth={3.5}>
          <ellipse cx={x} cy={y + s * 0.28} rx={s * 0.48} ry={s * 0.14} fill="#fff" />
          {[0, 1, 2, 3].map((k) => <ellipse key={k} cx={x} cy={y + s * 0.16 - k * s * 0.1} rx={s * 0.34} ry={s * 0.1} fill="#e0a45c" />)}
          <path d={`M${x - s * 0.3} ${y - s * 0.16} Q${x - s * 0.1} ${y + s * 0.06} ${x + s * 0.05} ${y - s * 0.1} Q${x + s * 0.2} ${y + s * 0.12} ${x + s * 0.32} ${y - s * 0.12}`} fill="#d4892c" />
          <rect x={x - s * 0.09} y={y - s * 0.28} width={s * 0.18} height={s * 0.11} rx={4} fill="#ffe38a" />
          <circle cx={x + s * 0.38} cy={y + s * 0.24} r={s * 0.06} fill="#e8453c" />
        </g>
      ) : (
        <g stroke={INK} strokeWidth={3}>
          {[-0.18, 0.18].map((k, j) => <g key={k}><rect x={x + k * s - s * 0.1} y={y - s * 0.3} width={s * 0.2} height={s * 0.5} rx={10} fill={j ? '#cfd3d6' : '#fff'} /><rect x={x + k * s - s * 0.1} y={y - s * 0.38} width={s * 0.2} height={s * 0.1} rx={4} fill="#a5abb1" /></g>)}
        </g>
      ))}
      {scatter(ctx, randomSpots(ctx, 10, [40, 60], 120), (x, y, s, i) => i % 3 === 0 ? (
        <g stroke={INK} strokeWidth={2.5}><ellipse cx={x} cy={y} rx={s * 0.35} ry={s * 0.22} fill="#fff" /><circle cx={x} cy={y} r={s * 0.12} fill="#f5c133" /></g>
      ) : i % 3 === 1 ? (
        <g stroke={INK} strokeWidth={2.5}><path d={`M${x - s * 0.3} ${y + s * 0.1} Q${x} ${y - s * 0.4} ${x + s * 0.3} ${y + s * 0.1} Q${x} ${y + s * 0.25} ${x - s * 0.3} ${y + s * 0.1} Z`} fill="#e8453c" /><path d={`M${x - 6} ${y - s * 0.2} l6 -10 l6 10`} fill="#4caf50" /></g>
      ) : (
        <g stroke={INK} strokeWidth={2.5}><circle cx={x} cy={y} r={s * 0.3} fill="#c98e55" />{[[-0.1, -0.08], [0.1, 0.05], [-0.04, 0.12]].map(([a, b], k) => <circle key={k} cx={x + a * s} cy={y + b * s} r={3} fill="#5a3a20" stroke="none" />)}</g>
      ))}
    </g>
  );
}

function ReefScene({ ctx }: { ctx: Ctx }) {
  const r = rng(11);
  const bubbles = Array.from({ length: 40 }, () => [r() * W, r() * H, 3 + r() * 8]);
  const fishColors = ['#f5c133', '#f28c28', '#e8453c', '#8a5cc7', '#4fc0b6'];
  return (
    <g>
      <defs>
        <linearGradient id="rf-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7fd6e4" /><stop offset="0.6" stopColor="#2f8db5" /><stop offset="1" stopColor="#1c6188" /></linearGradient>
        <radialGradient id="rf-tr"><stop offset="0" stopColor="#0d3552" stopOpacity="0.85" /><stop offset="1" stopColor="#0d3552" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#rf-bg)" />
      {[[200, 0, 120], [520, 0, 90], [980, 0, 140], [1350, 0, 100]].map(([x, , w], i) => <path key={i} d={`M${x} 0 L${x + w} 0 L${x + w * 2.4} ${H} L${x + w * 0.8} ${H} Z`} fill="#ffffff" opacity={0.08} />)}
      <ellipse cx={900} cy={520} rx={420} ry={230} fill="url(#rf-tr)" />
      <path d={`M0 790 Q200 760 400 800 Q650 850 900 820 Q1200 785 1400 815 Q1520 830 ${W} 805 L${W} ${H} L0 ${H} Z`} fill="#e9d39b" stroke="#b9a06a" strokeWidth={3} />
      <Band art={ctx.art} color="#e9d39b" extra={36} opacity={0.55} />
      {bubbles.map(([x, y, s], i) => <circle key={i} cx={x} cy={y} r={s} fill="#ffffff22" stroke="#ffffffaa" strokeWidth={2} />)}
      {scatter(ctx, [[150, 120, 150]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3.5}>
          <ellipse cx={x} cy={y} rx={s * 0.5} ry={s * 0.22} fill="#a9b6c2" />
          <rect x={x - s * 0.08} y={y - s * 0.38} width={s * 0.18} height={s * 0.2} rx={6} fill="#a9b6c2" />
          <path d={`M${x + s * 0.04} ${y - s * 0.38} V${y - s * 0.52} H${x + s * 0.14}`} fill="none" />
          {[-0.25, 0, 0.25].map((k) => <circle key={k} cx={x + k * s} cy={y} r={s * 0.07} fill="#bfe6ff" />)}
          <path d={`M${x - s * 0.5} ${y} L${x - s * 0.66} ${y - s * 0.14} L${x - s * 0.66} ${y + s * 0.14} Z`} fill="#8796a3" />
        </g>
      ))}
      {scatter(ctx, [[1400, 150, 150], [1300, 690, 110]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3.5} strokeLinejoin="round">
          <rect x={x - s * 0.32} y={y - s * 0.1} width={s * 0.64} height={s * 0.34} fill="#9a6a3f" />
          <path d={`M${x - s * 0.32} ${y - s * 0.1} Q${x} ${y - s * 0.42} ${x + s * 0.32} ${y - s * 0.1} Z`} fill="#b27a48" />
          <rect x={x - s * 0.06} y={y - s * 0.06} width={s * 0.12} height={s * 0.12} fill="#f5c133" />
          {[-0.5, -0.4, 0.42, 0.52, 0.47].map((k, i) => <circle key={i} cx={x + k * s} cy={y + s * 0.26 - (i % 2) * 8} r={8} fill="#f5c133" strokeWidth={2} />)}
        </g>
      ))}
      {scatter(ctx, randomSpots(ctx, 14, [60, 110], 90), (x, y, s, i) => i % 2 ? <Coral x={x} y={y + s * 0.4} s={s} color={['#f48a9b', '#f28c28', '#9b7ad8', '#e8453c'][i % 4]} /> : <Weed x={x} y={y + s * 0.45} s={s} />)}
      {scatter(ctx, randomSpots(ctx, 10, [50, 80], 120), (x, y, s, i) => <Fish x={x} y={y} s={s} color={fishColors[i % fishColors.length]} flip={i % 2 === 1} />)}
      {scatter(ctx, [[640, 70, 90]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3}>
          <path d={`M${x - s * 0.3} ${y} Q${x} ${y - s * 0.5} ${x + s * 0.3} ${y} Z`} fill="#e7a7d8" />
          {[-0.2, -0.07, 0.07, 0.2].map((k) => <path key={k} d={`M${x + k * s} ${y} q-8 20 0 40 q8 20 0 40`} fill="none" stroke="#c77fb6" strokeWidth={3} />)}
        </g>
      ))}
    </g>
  );
}

function CarnivalScene({ ctx }: { ctx: Ctx }) {
  return (
    <g>
      <defs>
        <linearGradient id="cv-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe6ff" /><stop offset="1" stopColor="#e9f7ff" /></linearGradient>
      </defs>
      <rect width={W} height={H} fill="#9fd46e" />
      <rect width={W} height={230} fill="url(#cv-sky)" />
      <path d={`M0 230 Q160 190 320 222 Q520 186 720 226 Q920 192 1120 224 Q1320 188 1600 226 L1600 250 L0 250 Z`} fill="#6fb24f" stroke="#4f8f3a" strokeWidth={3} />
      {Array.from({ length: 20 }, (_, i) => [40 + i * 82, 226 - (i % 3) * 10]).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={28 + (i % 4) * 5} fill={i % 2 ? '#5aa04a' : '#4f9542'} stroke="#3e7a33" strokeWidth={2.5} />)}
      {scatter(ctx, [[1290, 145, 230]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3}>
          <path d={`M${x - s * 0.22} ${y + s * 0.42} L${x} ${y} L${x + s * 0.22} ${y + s * 0.42}`} fill="none" strokeWidth={6} stroke="#7d8189" />
          <circle cx={x} cy={y} r={s * 0.36} fill="none" stroke="#e8453c" strokeWidth={6} />
          {Array.from({ length: 8 }, (_, k) => { const a = (Math.PI / 4) * k; return <path key={k} d={`M${x} ${y} L${x + s * 0.36 * Math.cos(a)} ${y + s * 0.36 * Math.sin(a)}`} strokeWidth={2} />; })}
          {Array.from({ length: 8 }, (_, k) => { const a = (Math.PI / 4) * k + 0.2; return <rect key={k} x={x + s * 0.36 * Math.cos(a) - 9} y={y + s * 0.36 * Math.sin(a) - 4} width={18} height={14} rx={3} fill={['#f5c133', '#3d8fd8', '#4caf50', '#8a5cc7'][k % 4]} />; })}
          <circle cx={x} cy={y} r={8} fill="#f5c133" />
        </g>
      ))}
      {scatter(ctx, [[1480, 120, 1]], (x, y) => (
        <g fill="none" stroke="#c0392b" strokeWidth={5}>
          <path d={`M${x - 120} ${y + 90} Q${x - 80} ${y - 70} ${x - 30} ${y + 40} Q${x + 20} ${y - 60} ${x + 90} ${y + 60}`} />
          {[-110, -80, -50, -20, 10, 40, 70].map((k) => <path key={k} d={`M${x + k} ${y + 100} V${y + 20}`} strokeWidth={3} />)}
        </g>
      ))}
      <Band art={ctx.art} color="#f2dfad" extra={50} />
      {/* bunting */}
      {[[40, 50, 450, 70], [1140, 70, 1560, 50]].map(([x1, y1, x2, y2], j) => (
        <g key={j}>
          <path d={`M${x1} ${y1} Q${(x1 + x2) / 2} ${y1 + 40} ${x2} ${y2}`} stroke={INK} strokeWidth={2} fill="none" />
          {Array.from({ length: 9 }, (_, k) => {
            const t = (k + 0.5) / 9, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t + 40 * 2 * t * (1 - t);
            return <path key={k} d={`M${x - 14} ${y} L${x + 14} ${y} L${x} ${y + 26} Z`} fill={['#e8453c', '#f5c133', '#3d8fd8', '#4caf50', '#8a5cc7'][k % 5]} stroke={INK} strokeWidth={2} />;
          })}
        </g>
      ))}
      {scatter(ctx, [[1140, 430, 150]], (x, y, s) => (
        <g stroke={INK} strokeWidth={3}>
          <ellipse cx={x} cy={y + s * 0.3} rx={s * 0.5} ry={s * 0.12} fill="#c98e55" />
          {[-0.35, -0.12, 0.12, 0.35].map((k) => <path key={k} d={`M${x + k * s} ${y - s * 0.1} V${y + s * 0.3}`} stroke="#f5c133" strokeWidth={4} />)}
          <path d={`M${x - s * 0.55} ${y - s * 0.1} L${x} ${y - s * 0.5} L${x + s * 0.55} ${y - s * 0.1} Z`} fill="#e8453c" />
          <path d={`M${x - s * 0.18} ${y - s * 0.1} L${x} ${y - s * 0.5} L${x + s * 0.18} ${y - s * 0.1} Z`} fill="#fff" />
          {[-0.2, 0.2].map((k) => <ellipse key={k} cx={x + k * s} cy={y + s * 0.12} rx={s * 0.1} ry={s * 0.07} fill="#fff" />)}
        </g>
      ))}
      {scatter(ctx, randomSpots(ctx, 9, [90, 120], 150), (x, y, s, i) => <Tent x={x} y={y} s={s} a={['#e8453c', '#3d8fd8', '#f5c133', '#8a5cc7'][i % 4]} />)}
      {scatter(ctx, randomSpots(ctx, 7, [70, 90], 120), (x, y, s) => <Balloons x={x} y={y} s={s} />)}
    </g>
  );
}

function FoundryScene({ ctx }: { ctx: Ctx }) {
  const r = rng(5);
  const cracks = Array.from({ length: 30 }, () => {
    const x = r() * W, y = r() * H;
    return `M${x} ${y} l${(r() - 0.5) * 60} ${(r() - 0.5) * 40} l${(r() - 0.5) * 50} ${(r() - 0.5) * 40}`;
  });
  const lava = [
    'M640 0 C620 120 700 220 640 330 S700 520 760 600 S900 700 960 900',
    'M0 420 C120 440 180 380 260 430',
    'M1600 300 C1500 360 1460 470 1380 540 S1260 640 1300 760 S1250 880 1220 900',
    'M1000 140 C1060 220 1040 300 980 360',
  ];
  return (
    <g>
      <defs>
        <radialGradient id="fd-bg" cx="0.5" cy="0.45" r="0.75"><stop offset="0" stopColor="#5a4339" /><stop offset="1" stopColor="#2d201c" /></radialGradient>
        <filter id="fd-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="10" /></filter>
      </defs>
      <rect width={W} height={H} fill="url(#fd-bg)" />
      {cracks.map((d, i) => <path key={i} d={d} stroke="#201713" strokeWidth={3} fill="none" opacity={0.7} />)}
      <g filter="url(#fd-glow)">{lava.map((d, i) => <path key={i} d={d} stroke="#ff9a3d" strokeWidth={70} fill="none" strokeLinecap="round" opacity={0.7} />)}</g>
      {lava.map((d, i) => <path key={i} d={d} stroke="#ff6a1a" strokeWidth={44} fill="none" strokeLinecap="round" />)}
      {lava.map((d, i) => <path key={i} d={d} stroke="#ffc94a" strokeWidth={10} fill="none" strokeLinecap="round" strokeDasharray="30 50" />)}
      {(() => {
        const h = ctx.art.hud;
        return <ellipse cx={h.x + h.w / 2} cy={h.y + h.h / 2} rx={h.w * 0.62} ry={h.h * 0.62} fill="#ff6a1a" stroke="#ffc94a" strokeWidth={6} />;
      })()}
      <Band art={ctx.art} color="#6b5141" extra={40} />
      {scatter(ctx, [[110, 90, 130]], (x, y, s) => (
        <g stroke="#9aa0a8" strokeWidth={6} fill="none">
          <rect x={x - s * 0.35} y={y - s * 0.6} width={s * 0.7} height={s * 1.1} stroke={INK} strokeWidth={3} fill="#5a6068" />
          <path d={`M${x - s * 0.35} ${y - s * 0.6} L${x + s * 0.35} ${y + s * 0.5} M${x + s * 0.35} ${y - s * 0.6} L${x - s * 0.35} ${y + s * 0.5}`} />
          <rect x={x - s * 0.35} y={y + s * 0.3} width={s * 0.7} height={s * 0.12} fill="#f5c133" stroke={INK} strokeWidth={2} />
        </g>
      ))}
      {scatter(ctx, [[1470, 650, 170], [1530, 560, 1]], (x, y, s, i) => i === 0 ? (
        <g stroke={INK} strokeWidth={3.5} strokeLinejoin="round">
          <rect x={x - s * 0.45} y={y - s * 0.1} width={s * 0.9} height={s * 0.5} fill="#7d8189" />
          {[-0.3, 0.05].map((k) => <rect key={k} x={x + k * s} y={y - s * 0.55} width={s * 0.14} height={s * 0.45} fill="#6b6f76" />)}
          <Cloud x={x - s * 0.22} y={y - s * 0.66} s={s * 0.32} color="#d9d4cf" />
          <Cloud x={x + s * 0.14} y={y - s * 0.74} s={s * 0.36} color="#cfc9c3" />
          <rect x={x - s * 0.1} y={y + s * 0.05} width={s * 0.2} height={s * 0.18} fill="#ffb347" />
          <path d={`M${x + s * 0.1} ${y + s * 0.14} Q${x + s * 0.3} ${y + s * 0.2} ${x + s * 0.28} ${y + s * 0.4}`} stroke="#ff6a1a" strokeWidth={10} fill="none" />
        </g>
      ) : null)}
      {scatter(ctx, randomSpots(ctx, 10, [60, 100], 140), (x, y, s, i) => <Crystal x={x} y={y + s * 0.4} s={s} color={i % 2 ? '#8fd3f5' : '#f08cb0'} />)}
      {scatter(ctx, randomSpots(ctx, 10, [26, 40], 90), (x, y, s) => (
        <path d={`M${x - s * 0.5} ${y + s * 0.3} L${x - s * 0.3} ${y - s * 0.3} L${x + s * 0.2} ${y - s * 0.4} L${x + s * 0.5} ${y + s * 0.3} Z`} fill="#7b6a60" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      ))}
    </g>
  );
}

function StadiumScene({ ctx }: { ctx: Ctx }) {
  return (
    <g>
      <rect width={W} height={H} fill="#8fd16f" />
      {Array.from({ length: 16 }, (_, i) => <rect key={i} x={i * 100} y={0} width={50} height={H} fill="#84c765" />)}
      {[[60, 40, 640, 90], [960, 40, 580, 90], [60, 790, 1480, 70]].map(([x, y, w, h], i) => (
        <g key={i}>
          <rect x={x} y={y} width={w} height={h} rx={10} fill="#a4a9b2" stroke={INK} strokeWidth={3} />
          {Array.from({ length: Math.floor(w / 22) * 3 }, (_, k) => (
            <circle key={k} cx={x + 14 + (k % Math.floor(w / 22)) * 22} cy={y + 18 + Math.floor(k / Math.floor(w / 22)) * (h - 30) / 2} r={7}
              fill={['#e8453c', '#f5c133', '#3d8fd8', '#8a5cc7', '#fff'][(k * 7) % 5]} stroke={INK} strokeWidth={1.5} />
          ))}
        </g>
      ))}
      <Band art={ctx.art} color="#e7c48e" extra={44} />
    </g>
  );
}

const SCENES: Record<MapId, { Scene: (p: { ctx: Ctx }) => ReactNode; frame: Parameters<typeof Frame>[0]['kind']; seed: number }> = {
  asteroid: { Scene: SpaceScene, frame: 'gold', seed: 17 },
  avalanche: { Scene: SnowScene, frame: 'plain', seed: 23 },
  kitchen: { Scene: KitchenScene, frame: 'wood', seed: 31 },
  reef: { Scene: ReefScene, frame: 'rope', seed: 41 },
  carnival: { Scene: CarnivalScene, frame: 'carnival', seed: 53 },
  foundry: { Scene: FoundryScene, frame: 'metal', seed: 61 },
  classic: { Scene: StadiumScene, frame: 'plain', seed: 71 },
};

/** The board's background. A picture in src/client/assets/maps/<mapId>.png replaces the drawn scenery. */
export function Scenery({ mapId, art, image }: { mapId: MapId; art: MapArt; image?: string }) {
  const { Scene, seed } = SCENES[mapId];
  if (image) return <image href={image} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid slice" />;
  return <Scene ctx={makeCtx(art, seed)} />;
}

export function SceneFrame({ mapId }: { mapId: MapId }) {
  return <Frame kind={SCENES[mapId].frame} />;
}
