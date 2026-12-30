/**
 * 봉봉 아일랜드 — Phase 2 시작 섬 고정 배치 (GDD §3-2 시작 상태).
 *
 * 12×12 섬 위에 테이크아웃 카페 · 텐트 · 모닥불 · 나무 부두 · 돛단배 · 돌길 ·
 * 나무 · 꽃 · 작은 캐릭터들을 **고정 배치**로만 둔다. 손님 유입·매출·건설 로직은 없다.
 * 같은 섬이 항상 같은 모습이 되도록 모든 무작위 값은 시드 고정 난수로 만든다.
 */
import {
  GRID,
  TILE_W,
  TILE_H,
  CLIFF,
  iso,
  tileCenter,
  isValidTile,
  isGrassTile,
  mulberry32,
  TAU,
} from './iso';

export type PropKind =
  | 'cafe'
  | 'tent'
  | 'campfire'
  | 'dock'
  | 'boat'
  | 'roundTree'
  | 'pine'
  | 'palm'
  | 'bush'
  | 'flowers'
  | 'rock'
  | 'lantern'
  | 'sign'
  | 'crate'
  | 'cooler'
  | 'fence'
  | 'bench'
  | 'char';

export interface PropDef {
  kind: PropKind;
  /** 땅에 닿는 지점 (world) */
  x: number;
  y: number;
  /** 앞뒤 정렬 키 — 클수록 앞(아래) */
  depth: number;
  seed: number;
  scale?: number;
  variant?: string;
  /** 상자형 건물·가구: 밑면 한 변의 격자 칸 수 */
  fw?: number;
  fd?: number;
  h?: number;
  /** 상자형의 앞쪽 아래 모서리 격자 좌표 (있으면 x·y 대신 사용) */
  gx0?: number;
  gy0?: number;
}

/** 저녁에 따뜻하게 빛나는 자리 (world) */
export interface LightDef {
  x: number;
  y: number;
  r: number;
  /** "r, g, b" */
  color: string;
  /** 저녁 밝기 */
  alpha: number;
  /** 낮에도 은은하게 (모닥불) */
  dayAlpha?: number;
  flicker?: boolean;
}

export interface StoneDef {
  cx: number;
  cy: number;
  path: Path2D;
  fill: string;
}

export interface FringeBlob {
  x: number;
  y: number;
  r: number;
  color: string;
}

export interface FlowerDef {
  x: number;
  y: number;
  palette: number;
  seed: number;
  count: number;
}

export interface RockDef {
  x: number;
  y: number;
  scale: number;
  seed: number;
  inWater: boolean;
}

export interface RimVertex {
  x: number;
  y: number;
  /** 바깥쪽 법선 */
  nx: number;
  ny: number;
}

export interface SceneData {
  sandPath: Path2D;
  grassA: Path2D;
  grassB: Path2D;
  cliffTop: Path2D;
  cliffMid: Path2D;
  cliffLow: Path2D;
  shadowPath: Path2D;
  tufts: Path2D;
  specks: Path2D;
  fringe: FringeBlob[];
  stones: StoneDef[];
  rim: RimVertex[];
  flowers: FlowerDef[];
  props: PropDef[];
  lights: LightDef[];
  /** 걷는 캐릭터가 오가는 돌길 위 점들 (world) */
  walkPath: { x: number; y: number }[];
}

/* ---------- 섬 배치 기준점 (격자 좌표) ---------- */

export const LAYOUT = {
  cafe: { gx0: 5, gy0: 1, fw: 3, fd: 2.2, h: 34 },
  tent: { gx0: 2, gy0: 3.5, fw: 2, fd: 2 },
  campfire: { gx: 2.6, gy: 7.4 },
  dock: { gx0: 11.55, gy0: 7.05, len: 3.75, wid: 1.4 },
  boat: { gx: 16.95, gy: 9.3 },
} as const;

/** 돌길 타일 (i, j) */
export const PATH_TILES: [number, number][] = [
  [5, 3], [6, 3], [7, 3],
  [5, 4], [6, 4], [7, 4],
  [8, 4], [8, 5],
  [9, 5], [9, 6],
  [10, 6], [10, 7], [11, 7],
  [4, 4], [4, 5], [4, 6],
  [3, 6], [3, 7],
];

/** 걷는 캐릭터가 오가는 길 (격자 좌표 → world) */
const WALK_GRID: [number, number][] = [
  [6.55, 4.6],
  [8.2, 5.05],
  [9.4, 5.75],
  [10.6, 6.55],
  [11.45, 7.45],
];

function gridPoint(gx: number, gy: number) {
  const p = iso(gx, gy);
  return { x: p.x, y: p.y };
}

function propAt(kind: PropKind, gx: number, gy: number, extra: Partial<PropDef> = {}): PropDef {
  const p = iso(gx, gy);
  return { kind, x: p.x, y: p.y, depth: gx + gy, seed: Math.round(gx * 97 + gy * 53), ...extra };
}

/** 상자형(카페·텐트)은 앞쪽 아래 모서리를 기준으로 앉힌다 */
function boxProp(
  kind: PropKind,
  b: { gx0: number; gy0: number; fw: number; fd: number; h?: number },
  extra: Partial<PropDef> = {},
): PropDef {
  const p = iso(b.gx0 + b.fw, b.gy0 + b.fd);
  return {
    kind,
    x: p.x,
    y: p.y,
    depth: b.gx0 + b.gy0 + b.fd, // 왼쪽 앞 모서리(L) 기준 — 그 앞의 캐릭터가 위에 그려진다
    seed: 1,
    fw: b.fw,
    fd: b.fd,
    h: b.h,
    gx0: b.gx0,
    gy0: b.gy0,
    ...extra,
  };
}

/* ---------- 씬 만들기 ---------- */

export function buildScene(): SceneData {
  const sandPath = new Path2D();
  const grassA = new Path2D();
  const grassB = new Path2D();
  const cliffTop = new Path2D();
  const cliffMid = new Path2D();
  const cliffLow = new Path2D();
  const shadowPath = new Path2D();
  const tufts = new Path2D();
  const specks = new Path2D();

  const addDiamond = (p: Path2D, cx: number, cy: number, grow = 0) => {
    const hw = TILE_W / 2 + grow;
    const hh = TILE_H / 2 + grow * (TILE_H / TILE_W);
    p.moveTo(cx, cy - hh);
    p.lineTo(cx + hw, cy);
    p.lineTo(cx, cy + hh);
    p.lineTo(cx - hw, cy);
    p.closePath();
  };

  // 흙 절벽 단면 (앞쪽 두 면: +gx 면, +gy 면)
  const addCliffBand = (p: Path2D, a: { x: number; y: number }, b: { x: number; y: number }, d0: number, d1: number) => {
    p.moveTo(a.x, a.y + d0);
    p.lineTo(b.x, b.y + d0);
    p.lineTo(b.x, b.y + d1);
    p.lineTo(a.x, a.y + d1);
    p.closePath();
  };

  // 1) 타일 · 모래 · 잔디 체커 · 절벽 · 물그림자
  for (let j = 0; j < GRID; j += 1) {
    for (let i = 0; i < GRID; i += 1) {
      if (!isValidTile(i, j)) continue;
      const c = tileCenter(i, j);
      addDiamond(sandPath, c.x, c.y, 0.7);
      addDiamond(shadowPath, c.x, c.y + CLIFF + 5, 5);
      if (isGrassTile(i, j)) {
        addDiamond((i + j) % 2 === 0 ? grassA : grassB, c.x, c.y, 0.6);
      }
      // 절벽면
      if (!isValidTile(i + 1, j)) {
        // +gx 면: 모서리 B(i+1,j) → C(i+1,j+1)
        const a = iso(i + 1, j);
        const b = iso(i + 1, j + 1);
        addCliffBand(cliffTop, a, b, 0, CLIFF * 0.42);
        addCliffBand(cliffMid, a, b, CLIFF * 0.42, CLIFF * 0.74);
        addCliffBand(cliffLow, a, b, CLIFF * 0.74, CLIFF);
      }
      if (!isValidTile(i, j + 1)) {
        // +gy 면: 모서리 C(i+1,j+1) → D(i,j+1)
        const a = iso(i + 1, j + 1);
        const b = iso(i, j + 1);
        addCliffBand(cliffTop, a, b, 0, CLIFF * 0.42);
        addCliffBand(cliffMid, a, b, CLIFF * 0.42, CLIFF * 0.74);
        addCliffBand(cliffLow, a, b, CLIFF * 0.74, CLIFF);
      }
    }
  }

  // 2) 섬 바깥 테두리 루프 (물결·거품용) — 경계 모서리를 이어 닫힌 고리로 만든다
  const adj = new Map<string, [number, number][]>();
  const addEdge = (a: [number, number], b: [number, number]) => {
    const ka = `${a[0]},${a[1]}`;
    const kb = `${b[0]},${b[1]}`;
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka)!.push(b);
    adj.get(kb)!.push(a);
  };
  for (let j = 0; j < GRID; j += 1) {
    for (let i = 0; i < GRID; i += 1) {
      if (!isValidTile(i, j)) continue;
      if (!isValidTile(i, j - 1)) addEdge([i, j], [i + 1, j]);
      if (!isValidTile(i - 1, j)) addEdge([i, j], [i, j + 1]);
      if (!isValidTile(i + 1, j)) addEdge([i + 1, j], [i + 1, j + 1]);
      if (!isValidTile(i, j + 1)) addEdge([i + 1, j + 1], [i, j + 1]);
    }
  }
  const loop: { x: number; y: number }[] = [];
  {
    const startKey = adj.keys().next().value as string | undefined;
    if (startKey) {
      let prev = '';
      let cur = startKey;
      for (let n = 0; n < 400; n += 1) {
        const [gx, gy] = cur.split(',').map(Number);
        loop.push(iso(gx, gy));
        const next = (adj.get(cur) ?? []).find((q) => `${q[0]},${q[1]}` !== prev);
        if (!next) break;
        prev = cur;
        cur = `${next[0]},${next[1]}`;
        if (cur === startKey) break;
      }
    }
  }
  const rim: RimVertex[] = [];
  if (loop.length > 3) {
    for (let k = 0; k < loop.length; k += 1) {
      const p = loop[k];
      const a = loop[(k - 1 + loop.length) % loop.length];
      const b = loop[(k + 1) % loop.length];
      const e1 = { x: p.x - a.x, y: p.y - a.y };
      const e2 = { x: b.x - p.x, y: b.y - p.y };
      const n1 = normOut(e1, p);
      const n2 = normOut(e2, p);
      const nx = n1.x + n2.x;
      const ny = n1.y + n2.y;
      const len = Math.hypot(nx, ny) || 1;
      rim.push({ x: p.x, y: p.y, nx: nx / len, ny: ny / len });
    }
  }

  // 3) 잔디 가장자리 프린지 · 풀숲 · 모래 점
  const rng = mulberry32(20261230);
  const fringe: FringeBlob[] = [];
  const GRASS_COLORS = ['#abda87', '#8fcc77'];
  for (let j = 1; j < GRID - 1; j += 1) {
    for (let i = 1; i < GRID - 1; i += 1) {
      const c = tileCenter(i, j);
      const nbrs: [number, number][] = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]];
      for (const [ni, nj] of nbrs) {
        if (isGrassTile(ni, nj)) continue;
        // 잔디 타일과 모래 타일 사이 모서리 — 안쪽 잔디 색 원을 모서리에 걸쳐 둥근 가장자리로
        const nc = tileCenter(ni, nj);
        for (let s = 1; s <= 4; s += 1) {
          const t = s / 5;
          const bx = c.x + (nc.x - c.x) * t + (rng() - 0.5) * 4;
          const by = c.y + (nc.y - c.y) * t + (rng() - 0.5) * 2.5;
          const r = 3.2 + rng() * 3.4;
          fringe.push({ x: bx + (c.x - bx) * 0.25, y: by + (c.y - by) * 0.25, r, color: GRASS_COLORS[(i + j + s) % 2] });
        }
      }
    }
  }

  const occupied = new Set<string>();
  const mark = (i: number, j: number) => occupied.add(`${i},${j}`);
  for (const [i, j] of PATH_TILES) mark(i, j);
  for (let j = 0; j < 3; j += 1) for (let i = 5; i <= 7; i += 1) mark(i, j); // 카페
  for (let j = 3; j <= 5; j += 1) for (let i = 2; i <= 3; i += 1) mark(i, j); // 텐트
  mark(2, 7); // 모닥불

  // 풀숲 잔디 결
  for (let j = 1; j < GRID - 1; j += 1) {
    for (let i = 1; i < GRID - 1; i += 1) {
      if (occupied.has(`${i},${j}`)) continue;
      const c = tileCenter(i, j);
      const n = 1 + Math.floor(rng() * 2);
      for (let k = 0; k < n; k += 1) {
        const gx = c.x + (rng() - 0.5) * (TILE_W - 16);
        const gy = c.y + (rng() - 0.5) * (TILE_H - 10);
        const hgt = 3 + rng() * 2;
        tufts.moveTo(gx - 2.4, gy);
        tufts.lineTo(gx - 0.6, gy - hgt);
        tufts.moveTo(gx, gy);
        tufts.lineTo(gx + 0.2, gy - hgt - 1);
        tufts.moveTo(gx + 2.4, gy);
        tufts.lineTo(gx + 1, gy - hgt);
      }
    }
  }

  // 모래 점
  for (let j = 0; j < GRID; j += 1) {
    for (let i = 0; i < GRID; i += 1) {
      if (!isValidTile(i, j) || isGrassTile(i, j)) continue;
      const c = tileCenter(i, j);
      for (let k = 0; k < 4; k += 1) {
        const x = c.x + (rng() - 0.5) * (TILE_W - 14);
        const y = c.y + (rng() - 0.5) * (TILE_H - 8);
        specks.moveTo(x + 1.1, y);
        specks.arc(x, y, 0.9 + rng() * 0.9, 0, TAU);
      }
    }
  }

  // 4) 돌길 — 타일마다 살짝 비뚤어진 깃돌
  const stones: StoneDef[] = [];
  const stoneRng = mulberry32(7719);
  for (const [i, j] of PATH_TILES) {
    const c = tileCenter(i, j);
    const p = new Path2D();
    const hw = TILE_W / 2 - 4.2;
    const hh = TILE_H / 2 - 2.8;
    const jit = () => (stoneRng() - 0.5) * 4.2;
    // 8각형: 꼭짓점(위·오른·아래·왼) + 모서리 중간
    const v: [number, number][] = [
      [jit() * 0.8, -hh + jit() * 0.3],
      [hw * 0.55, -hh * 0.42 + jit() * 0.5],
      [hw + jit() * 0.5, jit() * 0.5],
      [hw * 0.55, hh * 0.42 + jit() * 0.5],
      [jit() * 0.8, hh + jit() * 0.3],
      [-hw * 0.55, hh * 0.42 + jit() * 0.5],
      [-hw + jit() * 0.5, jit() * 0.5],
      [-hw * 0.55, -hh * 0.42 + jit() * 0.5],
    ];
    const n = v.length;
    const m0x = (v[n - 1][0] + v[0][0]) / 2;
    const m0y = (v[n - 1][1] + v[0][1]) / 2;
    p.moveTo(c.x + m0x, c.y + m0y);
    for (let k = 0; k < n; k += 1) {
      const cur = v[k];
      const next = v[(k + 1) % n];
      const mx = (cur[0] + next[0]) / 2;
      const my = (cur[1] + next[1]) / 2;
      // 꼭짓점을 둥글게: 꼭짓점을 조절점으로, 다음 모서리 중간을 끝점으로
      p.quadraticCurveTo(c.x + cur[0], c.y + cur[1], c.x + mx, c.y + my);
    }
    p.closePath();
    stones.push({ cx: c.x, cy: c.y, path: p, fill: stoneRng() < 0.5 ? '#d9d2c5' : '#cfc7ba' });
  }

  // 5) 꽃 — 잔디 가장자리 타일에 자란다
  const flowers: FlowerDef[] = [];
  const flowerRng = mulberry32(4242);
  for (let j = 1; j < GRID - 1; j += 1) {
    for (let i = 1; i < GRID - 1; i += 1) {
      if (occupied.has(`${i},${j}`)) continue;
      const borderGrass =
        !isGrassTile(i - 1, j) || !isGrassTile(i + 1, j) || !isGrassTile(i, j - 1) || !isGrassTile(i, j + 1);
      if (!borderGrass) continue;
      if (flowerRng() > 0.62) continue;
      const c = tileCenter(i, j);
      flowers.push({
        x: c.x + (flowerRng() - 0.5) * 14,
        y: c.y + (flowerRng() - 0.5) * 8,
        palette: Math.floor(flowerRng() * 5),
        seed: Math.floor(flowerRng() * 1e6),
        count: 3 + Math.floor(flowerRng() * 3),
      });
    }
  }
  for (const [gx, gy] of [[5.6, 9.4], [7.5, 7.4], [2.7, 9.2], [6.3, 6.7]] as [number, number][]) {
    const p = iso(gx, gy);
    flowers.push({ x: p.x, y: p.y, palette: Math.floor(flowerRng() * 5), seed: Math.floor(flowerRng() * 1e6), count: 5 });
  }

  // 6) 고정 배치 오브젝트
  const props: PropDef[] = [];
  const L = LAYOUT;

  props.push(boxProp('cafe', L.cafe));
  props.push(boxProp('tent', L.tent));
  props.push(propAt('campfire', L.campfire.gx, L.campfire.gy, { variant: 'fire' }));
  props.push(propAt('dock', L.dock.gx0 + L.dock.len, L.dock.gy0 + L.dock.wid, {
    depth: L.dock.gx0 + L.dock.gy0 + L.dock.wid,
    variant: 'dock',
    fw: L.dock.len,
    fd: L.dock.wid,
    gx0: L.dock.gx0,
    gy0: L.dock.gy0,
  }));
  props.push(propAt('boat', L.boat.gx, L.boat.gy, { variant: 'boat' }));

  // 나무들
  props.push(propAt('roundTree', 3.6, 1.7, { scale: 1.1, seed: 7 }));
  props.push(propAt('palm', 1.55, 2.7, { scale: 1.0, seed: 21 }));
  props.push(propAt('palm', 1.5, 4.6, { scale: 0.9, seed: 22 }));
  props.push(propAt('palm', 1.55, 7.35, { scale: 0.95, seed: 23 }));
  props.push(propAt('pine', 9.5, 1.5, { scale: 1.0, seed: 31 }));
  props.push(propAt('pine', 10.4, 3.2, { scale: 0.88, seed: 32 }));
  props.push(propAt('pine', 10.45, 5.1, { scale: 0.8, seed: 33 }));
  props.push(propAt('roundTree', 8.5, 6.5, { scale: 0.95, seed: 8 }));
  props.push(propAt('roundTree', 1.5, 8.5, { scale: 1.05, seed: 9 }));
  props.push(propAt('roundTree', 5.75, 8.5, { scale: 0.85, seed: 10 }));
  props.push(propAt('roundTree', 7.5, 9.5, { scale: 0.8, seed: 14 }));

  // 덤불
  props.push(propAt('bush', 1.5, 6.1, { scale: 0.9, seed: 41 }));
  props.push(propAt('bush', 5.5, 7.6, { scale: 1.0, seed: 42 }));
  props.push(propAt('bush', 9.55, 8.6, { scale: 0.95, seed: 43 }));
  props.push(propAt('bush', 2.5, 10.5, { scale: 0.8, seed: 44 }));

  // 바위 (물속 3 · 모래 위 2)
  props.push(propAt('rock', 11.7, 11.4, { scale: 1.0, seed: 51, variant: 'water' }));
  props.push(propAt('rock', 0.1, 10.6, { scale: 0.9, seed: 52, variant: 'water' }));
  props.push(propAt('rock', 12.6, 10.6, { scale: 0.8, seed: 53, variant: 'water' }));
  props.push(propAt('rock', 0.55, 8.5, { scale: 0.75, seed: 54, variant: 'beach' }));
  props.push(propAt('rock', 11.45, 5.5, { scale: 0.8, seed: 55, variant: 'beach' }));

  // 소품
  props.push(propAt('fence', 0.6, 3.4, { scale: 1.0, seed: 61 }));
  props.push(propAt('crate', 4.65, 4.75, { scale: 1.0, seed: 62 }));
  props.push(propAt('cooler', 4.95, 5.35, { scale: 1.0, seed: 63 }));
  props.push(propAt('sign', 8.95, 4.15, { scale: 1.0, seed: 64 }));
  props.push(propAt('lantern', 8.3, 3.65, { scale: 1.0, seed: 71 }));
  props.push(propAt('lantern', 11.15, 6.75, { scale: 1.0, seed: 72 }));
  props.push(propAt('lantern', 4.6, 6.6, { scale: 1.0, seed: 73 }));
  props.push(propAt('bench', 1.55, 6.95, { scale: 1.0, seed: 81 }));
  props.push(propAt('bench', 3.85, 7.05, { scale: 1.0, seed: 82 }));

  // 작은 캐릭터들 (손님 로직 없음 — 서 있거나 살짝 움직일 뿐)
  props.push(propAt('char', 5.45, 4.0, { variant: 'barista', seed: 91 }));
  props.push(propAt('char', 6.3, 4.5, { variant: 'straw', seed: 92 }));
  props.push(propAt('char', 7.05, 4.25, { variant: 'pink', seed: 93 }));
  props.push(propAt('char', 7.9, 4.6, { variant: 'cap', seed: 94 }));
  props.push(propAt('char', 3.45, 7.85, { variant: 'scarf', seed: 95 }));

  // 7) 저녁 불빛 자리
  const cf = LAYOUT.campfire;
  const cfw = iso(cf.gx, cf.gy);
  const dockLamp = iso(L.dock.gx0 + L.dock.len - 0.12, L.dock.gy0 + L.dock.wid - 0.1);
  const boat = iso(L.boat.gx, L.boat.gy);
  const cafeWin = cafeWindowCenter();
  const lights: LightDef[] = [
    { x: cafeWin.x, y: cafeWin.y, r: 78, color: '255, 200, 116', alpha: 0.44 },
    { x: cafeWin.x, y: cafeWin.y - 10, r: 26, color: '255, 235, 190', alpha: 0.34 },
    { x: cfw.x, y: cfw.y - 9, r: 82, color: '255, 150, 70', alpha: 0.62, dayAlpha: 0.14, flicker: true },
    { x: dockLamp.x, y: dockLamp.y - 27, r: 46, color: '255, 198, 110', alpha: 0.52 },
    { x: boat.x + 16, y: boat.y - 24, r: 24, color: '255, 196, 110', alpha: 0.26 },
  ];
  for (const seed of [71, 72, 73]) {
    const gxgy: Record<number, [number, number]> = { 71: [8.3, 3.65], 72: [11.15, 6.75], 73: [4.6, 6.6] };
    const p = iso(gxgy[seed][0], gxgy[seed][1]);
    lights.push({ x: p.x, y: p.y - 25, r: 42, color: '255, 196, 108', alpha: 0.5 });
  }

  return {
    sandPath,
    grassA,
    grassB,
    cliffTop,
    cliffMid,
    cliffLow,
    shadowPath,
    tufts,
    specks,
    fringe,
    stones,
    rim,
    flowers,
    props,
    lights,
    walkPath: WALK_GRID.map(([gx, gy]) => gridPoint(gx, gy)),
  };
}

/** 카페 앞 서비스 창 한가운데 (world) — 저녁 글로우가 여기를 비춘다 */
export function cafeWindowCenter(): { x: number; y: number } {
  const { gx0, gy0, fd } = LAYOUT.cafe;
  const L = iso(gx0, gy0 + fd); // 앞(+gy) 면의 왼쪽 모서리
  return { x: L.x + 1.5 * (TILE_W / 2), y: L.y + 1.5 * (TILE_H / 2) - 15.5 };
}

/** 상자형 모서리 — bt 는 앞쪽 아래 모서리(Bt) */
export function boxCorners(x: number, y: number, fw: number, fd: number) {
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;
  const bt = { x, y };
  const right = { x: x + fd * hw, y: y - fd * hh }; // R: 오른쪽 모서리 (gx0+fw, gy0)
  const left = { x: x - fw * hw, y: y - fw * hh }; // L: 왼쪽 모서리 (gx0, gy0+fd)
  const top = { x: x + (fd - fw) * hw, y: y - (fw + fd) * hh }; // T: 위쪽 모서리 (gx0, gy0)
  return { bt, right, left, top };
}

/**
 * Phase 3 — 짧은 탭이 테이크아웃 카페 건물 위였는지 (world 좌표).
 *
 * 카페는 밑면 다이아몬드를 높이 h 만큼 올린 기둥 모양이다. 탭 지점에서 위로
 * lift(0..h) 만큼 올라간 높이의 밑면 격자 좌표(gx, gy)가 카페 밑면(±패딩) 안에
 * 들어가는 lift 가 하나라도 있으면 카페를 누른 것으로 본다.
 */
export function hitCafeWorld(wx: number, wy: number, pad = 0.35): boolean {
  const { gx0, gy0, fw, fd } = LAYOUT.cafe;
  const h = LAYOUT.cafe.h ?? 34;
  const bt = iso(gx0 + fw, gy0 + fd);
  const HW = TILE_W / 2;
  const HH = TILE_H / 2;
  const dx = wx - bt.x;
  const dy = wy - bt.y;
  // lift 0 에서의 밑면 모서리 기준 격자 좌표 (bt = (gx0+fw, gy0+fd))
  const dgx0 = (dx / HW + dy / HH) / 2;
  const dgy0 = (dy / HH - dx / HW) / 2;
  // 위로 lift px 올라간 점은 같은 격자 좌표의 땅 기준 y + lift 이다.
  // dgx, dgy 는 lift 마다 s = 1/(2*HH) 씩 늘어난다.
  const s = 1 / (2 * HH);
  const lo = (a: number, b: number) => Math.min(a, b);
  const hi = (a: number, b: number) => Math.max(a, b);
  // 원하는 dgx 범위 [-fw - pad, pad], dgy 범위 [-fd - pad, pad] → lift 구간
  const xLo = lo((-fw - pad - dgx0) / s, (pad - dgx0) / s);
  const xHi = hi((-fw - pad - dgx0) / s, (pad - dgx0) / s);
  const yLo = lo((-fd - pad - dgy0) / s, (pad - dgy0) / s);
  const yHi = hi((-fd - pad - dgy0) / s, (pad - dgy0) / s);
  const from = Math.max(0, xLo, yLo);
  const to = Math.min(h, xHi, yHi);
  return from <= to;
}

/** 모서리 평면의 바깥쪽 수직 법선 (e 의 오른쪽) */
function normOut(e: { x: number; y: number }, p: { x: number; y: number }): { x: number; y: number } {
  let nx = e.y;
  let ny = -e.x;
  // 섬 중심(0,0) 바깥쪽을 향하게
  if (nx * p.x + ny * p.y < 0) {
    nx = -nx;
    ny = -ny;
  }
  const len = Math.hypot(nx, ny) || 1;
  return { x: nx / len, y: ny / len };
}
