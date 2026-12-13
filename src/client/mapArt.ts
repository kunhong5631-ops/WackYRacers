import { MAP_BY_ID, allLocs, type Lane, type MapDef, type MapId } from '../shared/maps';

/** Boards are drawn in a 1600 x 900 (16:9) coordinate space, like the reference art. */
export const W = 1600;
export const H = 900;

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

export interface CellGeo {
  pos: number;
  lane: Lane;
  /** Centre of the space. */
  c: Pt;
  /** Outline of the space (a curved wedge along the track). */
  poly: Pt[];
  /** Unit normal of the track here (for placing callout labels). */
  n: Pt;
}

export interface MapArt {
  cells: Map<string, CellGeo>;
  /** Track width. */
  width: number;
  /** Centre lines of the main route and the alternate route (for the track's border). */
  paths: Pt[][];
  hud: Box;
  tagline: string;
  /** Where the figure-eight crosses itself. */
  crossing?: Pt;
}

export const locId = (pos: number, lane: Lane) => `${lane}:${pos}`;
export const TITLE_BOX: Box = { x: 470, y: 10, w: 660, h: 132 };

type P = [number, number];

export interface Skeleton {
  /** Control points of the main route, start to finish. */
  pts: P[];
  /** Control-point indices of the fork and of the point where the alternate route rejoins. */
  fork?: number;
  join?: number;
  /** Control points of the alternate route, between the fork and the rejoin point. */
  alt?: P[];
  /** Control-point indices of the two passes through the figure-eight crossing. */
  cross?: [number, number];
  hud: Box;
  tagline: string;
  /** Shrinks the whole layout toward the middle of the board. */
  scale?: number;
}

function stadium(): P[] {
  const cx = 800, cy = 500, a = 420, r = 250;
  const out: P[] = [];
  const n = 40;
  const per = 4 * a + 2 * Math.PI * r;
  for (let i = 0; i <= n; i++) {
    let d = ((i / n) * per * 0.985 + per * 0.5) % per;
    const st = 2 * a, arc = Math.PI * r;
    let p: P;
    if (d < st) p = [cx - a + d, cy + r];
    else if ((d -= st) < arc) p = [cx + a + r * Math.sin(d / r), cy + r * Math.cos(d / r)];
    else if ((d -= arc) < st) p = [cx + a - d, cy - r];
    else { d -= st; p = [cx - a - r * Math.sin(d / r), cy - r * Math.cos(d / r)]; }
    out.push(p);
  }
  return out;
}

export const SKELETONS: Record<MapId, Skeleton> = {
  asteroid: {
    pts: [
      [120, 470], [180, 380], [270, 320], [380, 300], [470, 340], [500, 420], [450, 500], [370, 550], [320, 630],
      [340, 720], [430, 775], [540, 780], [630, 735], [690, 660],
      [760, 735], [870, 770], [980, 745], [1050, 670], [1070, 580], [1080, 490],
      [1110, 400], [1180, 320], [1280, 285], [1380, 310], [1440, 390], [1420, 470], [1350, 520], [1290, 590],
      [1290, 680], [1360, 750], [1460, 765], [1530, 700],
    ],
    fork: 13, join: 19,
    alt: [[730, 560], [810, 495], [910, 460], [1010, 455]],
    hud: { x: 560, y: 205, w: 440, h: 180 },
    tagline: 'ORBITAL CHAOS',
  },
  avalanche: {
    pts: [
      [110, 810], [210, 825], [320, 805], [405, 750], [415, 665], [345, 610], [250, 585], [180, 520], [195, 430],
      [285, 385], [395, 380], [480, 335], [545, 260], [640, 215], [750, 205], [860, 225], [970, 215], [1080, 195],
      [1190, 215], [1285, 270], [1320, 360], [1275, 445], [1190, 495], [1130, 570], [1150, 655], [1230, 710],
      [1330, 735], [1420, 775], [1500, 815],
    ],
    hud: { x: 520, y: 400, w: 520, h: 300 },
    tagline: 'SNOWY MOUNTAIN ZIGZAG',
  },
  kitchen: {
    pts: [
      [130, 800], [240, 810], [355, 795], [465, 760], [550, 695], [570, 610], [505, 545], [400, 515], [290, 500],
      [205, 440], [195, 345], [255, 265], [365, 225], [490, 210], [620, 210], [750, 210], [880, 210], [1010, 210],
      [1140, 220], [1255, 265], [1325, 350], [1310, 445], [1230, 505], [1120, 545], [1025, 610], [1010, 705],
      [1080, 780], [1200, 805], [1320, 800], [1450, 770],
    ],
    hud: { x: 640, y: 320, w: 330, h: 190 },
    tagline: 'GIANT-SIZED BREAKFAST SPRINT',
    scale: 0.86,
  },
  reef: {
    pts: [
      [95, 240], [140, 325], [125, 415], [160, 505], [235, 570], [330, 595], [425, 575], [495, 520], [550, 455],
      [590, 545], [605, 645], [660, 740], [760, 790], [880, 805], [1000, 795], [1100, 765], [1170, 695], [1195, 605],
      [1205, 515], [1235, 430],
      [1310, 470], [1390, 512], [1460, 512], [1512, 450], [1518, 365], [1478, 290],
    ],
    fork: 8, join: 19,
    alt: [[600, 365], [670, 285], [775, 235], [890, 220], [1005, 235], [1105, 285], [1175, 355]],
    hud: { x: 700, y: 365, w: 380, h: 280 },
    tagline: 'SPLIT-PATH UNDERWATER RACE',
  },
  carnival: {
    pts: [
      [110, 800], [130, 700], [140, 600], [165, 500], [210, 405], [285, 325], [385, 275], [495, 265], [600, 295],
      [690, 350], [750, 400], [800, 440], [850, 480], [920, 535], [1010, 580], [1115, 600], [1225, 580], [1320, 525],
      [1385, 445], [1395, 355], [1345, 275], [1255, 230], [1145, 225], [1040, 260], [950, 320], [870, 385], [800, 440],
      [745, 500], [700, 570], [680, 650], [710, 730], [790, 785], [900, 815], [1020, 825], [1140, 820], [1260, 815],
      [1380, 805], [1490, 775],
    ],
    cross: [11, 26],
    hud: { x: 290, y: 420, w: 310, h: 190 },
    tagline: 'FIGURE-EIGHT CROSSOVER CHAOS',
    scale: 0.9,
  },
  foundry: {
    pts: [
      [140, 175], [205, 250], [300, 290], [410, 300], [510, 325], [565, 395], [535, 465], [445, 500], [335, 505],
      [235, 535], [170, 605], [180, 690], [250, 755], [360, 790], [480, 795], [590, 770], [680, 715], [745, 640],
      [800, 560], [865, 490], [945, 440], [1035, 410], [1115, 365], [1175, 295], [1240, 225], [1335, 185],
      [1435, 190], [1510, 245], [1535, 330], [1500, 410], [1420, 455], [1320, 480], [1235, 530], [1180, 610],
      [1190, 700], [1255, 770], [1355, 810], [1465, 810], [1540, 760],
    ],
    hud: { x: 845, y: 630, w: 250, h: 175 },
    tagline: 'VOLCANIC MINING RACE',
    scale: 0.94,
  },
  classic: {
    pts: stadium(),
    hud: { x: 500, y: 330, w: 600, h: 300 },
    tagline: 'THE ORIGINAL OVAL',
    scale: 0.84,
  },
};

// ── curve helpers ──

const PER = 24;

function catmull(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    for (let k = 0; k < PER; k++) {
      const t = k / PER, t2 = t * t, t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export class Curve {
  readonly pts: Pt[];
  readonly acc: number[];
  constructor(ctrl: Pt[]) {
    this.pts = catmull(ctrl);
    this.acc = [0];
    for (let i = 1; i < this.pts.length; i++) this.acc.push(this.acc[i - 1] + Math.hypot(this.pts[i].x - this.pts[i - 1].x, this.pts[i].y - this.pts[i - 1].y));
  }
  get length() { return this.acc[this.acc.length - 1]; }
  /** Arc length at a control point. */
  atCtrl(k: number) { return this.acc[k * PER]; }
  private seg(s: number) {
    let lo = 0, hi = this.acc.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.acc[m] <= s) lo = m; else hi = m; }
    return lo;
  }
  at(s: number): Pt {
    s = Math.max(0, Math.min(this.length, s));
    const i = this.seg(s);
    const j = Math.min(i + 1, this.pts.length - 1);
    const t = (s - this.acc[i]) / ((this.acc[j] - this.acc[i]) || 1);
    return { x: this.pts[i].x + (this.pts[j].x - this.pts[i].x) * t, y: this.pts[i].y + (this.pts[j].y - this.pts[i].y) * t };
  }
  normal(s: number): Pt {
    const a = this.at(s - 3), b = this.at(s + 3);
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    return { x: -dy / l, y: dx / l };
  }
  /** Outline of the stretch [s0, s1], `w` wide. */
  wedge(s0: number, s1: number, w: number): Pt[] {
    const left: Pt[] = [], right: Pt[] = [];
    for (let k = 0; k <= 6; k++) {
      const s = s0 + ((s1 - s0) * k) / 6;
      const p = this.at(s), n = this.normal(s);
      left.push({ x: p.x + (n.x * w) / 2, y: p.y + (n.y * w) / 2 });
      right.push({ x: p.x - (n.x * w) / 2, y: p.y - (n.y * w) / 2 });
    }
    return [...left, ...right.reverse()];
  }
}

const CX = 800, CY = 490;
const toPts = (ps: P[], k = 1) => ps.map(([x, y]) => ({ x: CX + (x - CX) * k, y: CY + (y - CY) * k }));
const scaleBox = (b: Box, k = 1): Box => ({ x: CX + (b.x - CX) * k, y: CY + (b.y - CY) * k, w: b.w * k, h: b.h * k });

/** Arc-length positions of every main-route space, honouring the anchored spaces (fork, rejoin, crossing). */
export function mainStations(m: MapDef, sk: Skeleton, curve: Curve): number[] {
  const anchors: [number, number][] = [[0, 0], [curve.length, m.finish]];
  if (m.alt && sk.fork !== undefined && sk.join !== undefined) {
    anchors.push([curve.atCtrl(sk.fork), m.alt.from], [curve.atCtrl(sk.join), m.alt.to]);
  }
  if (m.crossing && sk.cross) anchors.push([curve.atCtrl(sk.cross[0]), m.crossing[0]], [curve.atCtrl(sk.cross[1]), m.crossing[1]]);
  anchors.sort((a, b) => a[1] - b[1]);
  const s: number[] = [];
  for (let i = 0; i < anchors.length - 1; i++) {
    const [s0, c0] = anchors[i], [s1, c1] = anchors[i + 1];
    for (let c = c0; c < c1; c++) s.push(s0 + ((s1 - s0) * (c - c0)) / (c1 - c0));
  }
  s.push(curve.length);
  return s;
}

export function altCurve(sk: Skeleton): Curve | null {
  if (!sk.alt || sk.fork === undefined || sk.join === undefined) return null;
  return new Curve(toPts([sk.pts[sk.fork], ...sk.alt, sk.pts[sk.join]], sk.scale));
}

export const mainCurve = (sk: Skeleton) => new Curve(toPts(sk.pts, sk.scale));

const cache = new Map<MapId, MapArt>();

export function artFor(id: MapId): MapArt {
  const hit = cache.get(id);
  if (hit) return hit;
  const m = MAP_BY_ID[id];
  const sk = SKELETONS[id];
  const main = mainCurve(sk);
  const st = mainStations(m, sk, main);
  const gaps = st.slice(1).map((s, i) => s - st[i]);
  const width = Math.round(Math.max(54, Math.min(76, Math.min(...gaps) * 1.02)));
  const cells = new Map<string, CellGeo>();
  st.forEach((s, i) => {
    const a = i === 0 ? s - gaps[0] / 2 : (st[i - 1] + s) / 2;
    const b = i === st.length - 1 ? s + gaps[gaps.length - 1] / 2 : (s + st[i + 1]) / 2;
    cells.set(locId(i, 'main'), { pos: i, lane: 'main', c: main.at(s), poly: main.wedge(Math.max(0, a), Math.min(main.length, b), width), n: main.normal(s) });
  });
  const paths = [main.pts];
  const alt = altCurve(sk);
  if (m.alt && alt) {
    const g = alt.length / (m.alt.len + 1);
    for (let k = 1; k <= m.alt.len; k++) {
      const s = g * k;
      cells.set(locId(m.alt.from + k, 'alt'), { pos: m.alt.from + k, lane: 'alt', c: alt.at(s), poly: alt.wedge(s - g / 2, s + g / 2, width), n: alt.normal(s) });
    }
    paths.push(alt.pts);
  }
  const art: MapArt = {
    cells, width, paths, hud: scaleBox(sk.hud, sk.scale), tagline: sk.tagline,
    crossing: m.crossing ? cells.get(locId(m.crossing[0], 'main'))!.c : undefined,
  };
  cache.set(id, art);
  return art;
}

/** Every drawn space of a map (the crossing's second pass shares the first one's space). */
export function drawnCells(id: MapId): CellGeo[] {
  const m = MAP_BY_ID[id];
  const art = artFor(id);
  return allLocs(m)
    .filter((l) => !(m.crossing && l.lane === 'main' && l.pos === m.crossing[1]))
    .map((l) => art.cells.get(locId(l.pos, l.lane))!);
}

export const svgPath = (pts: Pt[]) => 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');
