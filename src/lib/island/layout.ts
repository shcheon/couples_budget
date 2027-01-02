/**
 * 봉봉 아일랜드 Phase 7 — 실제 섬 배치(`state.island` · `state.buildings` · `state.nodes`)에서
 * 좌표·동선·부두 위치를 계산하는 순수 함수들.
 *
 * Phase 6 까지 손님 동선과 부두 위치는 `scene.ts` 의 고정 `PATH_TILES` · `LAYOUT` 상수였다.
 * Phase 7 부터는 플레이어가 건물·길을 자유롭게 배치하고 섬을 넓히므로, 다음을 모두
 * 지금 상태에서 다시 계산한다:
 *  - 부두 끝(하선 자리) · 접안 자리 · 먼 바다 자리 — 부두 건물 위치에서
 *  - 카페 입구 타일 · 창구 자리 · 대기줄 자리 — 카페 건물과 지금 지형·건물에서
 *  - 손님 이동 경로 — 돌길(비용 ×1/1.6)을 우선하는 다익스트라 최단 경로 (건물·물·노드 막힘)
 *  - 탭 히트테스트 — 아이소메트릭 기둥 높이를 고려한 건물·노드 판정
 */
import { iso, gridFromWorld, TILE_W, TILE_H, tileCenter } from './iso';
import { homeLand } from './fog';
import { mainlandBerth } from './mainland';
import type {
  Building,
  IslandGrid,
  ResourceNode,
  Season,
  TileTerrain,
  TrashItem,
} from './types';

export interface Pt {
  x: number;
  y: number;
}

export interface TileXY {
  x: number;
  y: number;
}

/** 대기줄 자리 수 — 수용 3명 × 2 상한 (GDD §10-G ③) */
export const QUEUE_SPOTS = 6;
/** 잔디·모래 1칸 이동 속도 (칸/게임분=현실 초) — 배속 없이도 시원하게 걷도록 상향, 돌길이 더 빠르다 */
export const GRASS_TILES_PER_MINUTE = 0.9;
export const PATH_TILES_PER_MINUTE = 1.35;
/** 다익스트라 비용 — 돌길은 1/1.6 배로 싸게 */
const PATH_COST = 1 / 1.6;
const GROUND_COST = 1;

const SEASON_ORDER: Season[] = ['spring', 'summer', 'autumn', 'winter'];
/** 1년 = 4계절 × 28일 */
export const DAYS_PER_SEASON = 28;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASON_ORDER.length;

/** 절대 게임 일차 — 나무·바위 재생 기준 (0부터) */
export function absoluteDay(time: { season: Season; day: number; year: number }): number {
  const idx = Math.max(0, SEASON_ORDER.indexOf(time.season));
  return (time.year - 1) * DAYS_PER_YEAR + idx * DAYS_PER_SEASON + (time.day - 1);
}

/** 모서리 물 · 나머지는 잔디가 바다까지 (buildIslandTiles 와 같은 규칙) */
export function baseTerrainAt(x: number, y: number, width: number, height: number): TileTerrain {
  const corner = (x === 0 || x === width - 1) && (y === 0 || y === height - 1);
  if (corner) return 'water';
  return 'grass';
}

export function inBounds(island: IslandGrid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < island.width && y < island.height;
}

export function isLandAt(island: IslandGrid, x: number, y: number): boolean {
  if (!inBounds(island, x, y)) return false;
  return island.tiles[y][x] !== 'water';
}

export function isPathAt(island: IslandGrid, x: number, y: number): boolean {
  return inBounds(island, x, y) && island.tiles[y][x] === 'path';
}

/** 건물이 이 타일을 차지하는가 */
export function buildingAtTile(buildings: Building[], x: number, y: number): Building | undefined {
  return buildings.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
}

export function nodeAtTile(nodes: ResourceNode[], x: number, y: number): ResourceNode | undefined {
  return nodes.find((n) => n.x === x && n.y === y);
}

/** 걸어 다닐 수 있는 타일 — 물·섬 밖이 아니고, 막는 건물(길·부두 제외)이나 노드가 없다 */
export function isWalkableTile(
  layout: { island: IslandGrid; buildings: Building[]; nodes: ResourceNode[] },
  x: number,
  y: number,
): boolean {
  if (!isLandAt(layout.island, x, y)) return false;
  if (nodeAtTile(layout.nodes, x, y)) return false;
  const b = buildingAtTile(layout.buildings, x, y);
  if (!b) return true;
  return b.kind === 'stone-path' || b.kind === 'dock' || b.kind === 'bridge' || b.kind === 'shuttle-stop';
}

/** 부두 위치 기준점 — 부두가 새 해안으로 옮겨지면 손님·배 좌표도 함께 따라간다 */
export function dockAnchors(island: IslandGrid, buildings: Building[]): {
  dock: Building | undefined;
  dockEnd: Pt;
  boatDock: Pt;
  boatFar: Pt;
  dockTile: TileXY;
} {
  const dock = buildings.find((b) => b.kind === 'dock');
  const w = island.width;
  const h = island.height;
  const dx = dock ? dock.x : Math.floor(w / 2) - 1;
  const dy = dock ? dock.y : h - 1;
  const dw = dock ? dock.w : 2;
  const dh = dock ? dock.h : 1;
  // 하선 자리 — 부두의 바다 쪽 끝 타일 한가운데
  const dockEnd = { x: dx + dw - 0.5, y: dy + dh - 0.5 };
  const boatDock = { x: dx + dw / 2, y: dy + dh + 0.8 };
  // 2027-01-02 — 지도 가장자리 본토 선착장: 배는 본토 잔교에서 출발해 부두로 들어오고,
  // 떠날 때는 다시 본토 선착장으로 회항한다. 본토가 없는 작은 월드는 예전처럼 지도 밖 먼 바다에서 온다.
  // (+gx·+gy 를 같은 만큼 늘리면 화면에서는 곧장 아래(남쪽 바다)로 멀어진다.)
  const off = Math.max(18, Math.round(Math.max(w, h) * 0.75));
  const berth = mainlandBerth(w, h);
  const boatFar = berth ?? { x: boatDock.x + off, y: boatDock.y + off };
  const dockTile = { x: dx + dw - 1, y: dy + dh - 1 };
  return { dock, dockEnd, boatDock, boatFar, dockTile };
}

/** 건물 그림 높이 (px) — 히트테스트·창문 불빛 기준 (Phase 10: 19종 가게·시설) */
export function shopHeight(kind: Building['kind']): number {
  if (kind === 'takeout-cafe') return 34;
  switch (kind) {
    case 'sandwich':
    case 'bakery':
    case 'korean':
    case 'pork':
    case 'chinese':
    case 'drip-coffee':
    case 'souvenir':
    case 'sushi':
    case 'pojangmacha':
    case 'izakaya':
    case 'bar':
      return 30;
    case 'bathhouse':
    case 'western':
    case 'beef':
    case 'hof':
      return 34;
    case 'observatory':
      return 44;
    case 'marketing-office':
      return 36;
    case 'pension':
    case 'onsen':
    case 'museum':
      return 38;
    case 'pool':
    case 'garden':
    case 'ski':
      return 40;
    case 'beach-resort':
      return 30;
    case 'warehouse':
      return 26;
    case 'bridge':
    case 'shuttle-stop':
      return 0;
    default:
      return 0;
  }
}

/** 가게 창구(앞벽 창문) 월드 좌표 — setGridSize 가 지금 섬 크기로 맞춰져 있어야 한다 */
export function shopWindowWorld(b: Building): Pt {
  const q = iso(b.x + b.w * 0.45, b.y + b.h);
  return { x: q.x, y: q.y - (shopHeight(b.kind) * 1.24 + 2) * 0.48 };
}

/** 건물 발자국에 물 타일이 하나라도 있는가 (해안 바다 낚시터 판정) */
function footprintHasWater(island: IslandGrid, b: Building): boolean {
  for (let j = 0; j < b.h; j += 1) {
    for (let i = 0; i < b.w; i += 1) {
      const x = b.x + i;
      const y = b.y + j;
      if (x >= 0 && y >= 0 && x < island.width && y < island.height && island.tiles[y][x] === 'water') return true;
    }
  }
  return false;
}

/** 가게 정면(+gy) 쪽에 붙은 걸어 다닐 수 있는 입구 타일 */
export function findEntranceTile(
  layout: { island: IslandGrid; buildings: Building[]; nodes: ResourceNode[] },
  shop: Building,
): TileXY {
  const centerX = shop.x + shop.w / 2;
  const centerY = shop.y + shop.h / 2;
  // 2027-01-02 해안 바다 낚시터 — 일꾼이 물 위를 걷지 않고, 낚시터 둘레의 본섬 육지(해안) 타일에 서서 낚시한다
  if (shop.kind === 'fishing-spot' && footprintHasWater(layout.island, shop)) {
    const home = homeLand(layout);
    const boundary: TileXY[] = [];
    for (let i = 0; i < shop.w; i += 1) boundary.push({ x: shop.x + i, y: shop.y + shop.h });
    for (let j = 0; j < shop.h; j += 1) {
      boundary.push({ x: shop.x - 1, y: shop.y + j });
      boundary.push({ x: shop.x + shop.w, y: shop.y + j });
    }
    for (let i = 0; i < shop.w; i += 1) boundary.push({ x: shop.x + i, y: shop.y - 1 });
    const walkable = boundary
      .filter((t) => isWalkableTile(layout, t.x, t.y) && home.isHome(t.x, t.y))
      .sort((a, b) => Math.hypot(a.x + 0.5 - centerX, a.y + 0.5 - centerY) - Math.hypot(b.x + 0.5 - centerX, b.y + 0.5 - centerY));
    if (walkable.length > 0) return walkable[0];
    const shore = boundary.filter((t) => home.isHome(t.x, t.y));
    if (shore.length > 0) return shore[0];
  }
  const front: TileXY[] = [];
  for (let i = 0; i < shop.w; i += 1) front.push({ x: shop.x + i, y: shop.y + shop.h });
  front.sort((a, b) => Math.abs(a.x + 0.5 - centerX) - Math.abs(b.x + 0.5 - centerX));
  for (const t of front) if (isWalkableTile(layout, t.x, t.y)) return t;

  // 앞이 막혔으면 건물 둘레에서 가장 가까운 걸을 수 있는 타일
  const ring: TileXY[] = [];
  for (let x = shop.x; x < shop.x + shop.w; x += 1) ring.push({ x, y: shop.y - 1 });
  for (let y = shop.y; y < shop.y + shop.h; y += 1) {
    ring.push({ x: shop.x - 1, y });
    ring.push({ x: shop.x + shop.w, y });
  }
  for (const t of ring) if (isWalkableTile(layout, t.x, t.y)) return t;
  return { x: Math.floor(centerX), y: shop.y + shop.h };
}

/**
 * 다익스트라 최단 경로 — from 이 있는 타일에서 goal 타일까지.
 * 돌길 타일은 비용 1/1.6 으로 싸고 잔디·모래는 1 이다. 결과는 출발 타일 다음부터의
 * 타일 한가운데 좌표 목록(goal 포함)이다. 이미 goal 타일 위면 빈 배열.
 */
export function findRoute(
  layout: { island: IslandGrid; buildings: Building[]; nodes: ResourceNode[] },
  from: Pt,
  goal: TileXY,
): Pt[] {
  const { width: W, height: H, tiles } = layout.island;
  const sx = Math.min(W - 1, Math.max(0, Math.floor(from.x)));
  const sy = Math.min(H - 1, Math.max(0, Math.floor(from.y)));
  const gx = Math.min(W - 1, Math.max(0, goal.x));
  const gy = Math.min(H - 1, Math.max(0, goal.y));
  const gCenter: Pt = { x: gx + 0.5, y: gy + 0.5 };
  if (sx === gx && sy === gy) return [];

  const n = W * H;
  const dist = new Float64Array(n);
  dist.fill(Infinity);
  const prev = new Int32Array(n);
  prev.fill(-1);
  const start = sy * W + sx;
  const goalIdx = gy * W + gx;
  dist[start] = 0;

  // 작은 이진 힙 (비용, 인덱스)
  const heapCost: number[] = [];
  const heapIdx: number[] = [];
  const push = (cost: number, idx: number) => {
    let i = heapCost.length;
    heapCost.push(cost);
    heapIdx.push(idx);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapCost[p] <= heapCost[i]) break;
      [heapCost[p], heapCost[i]] = [heapCost[i], heapCost[p]];
      [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const cost = heapCost[0];
    const idx = heapIdx[0];
    const lastCost = heapCost.pop()!;
    const lastIdx = heapIdx.pop()!;
    if (heapCost.length > 0) {
      heapCost[0] = lastCost;
      heapIdx[0] = lastIdx;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heapCost.length && heapCost[l] < heapCost[m]) m = l;
        if (r < heapCost.length && heapCost[r] < heapCost[m]) m = r;
        if (m === i) break;
        [heapCost[m], heapCost[i]] = [heapCost[i], heapCost[m]];
        [heapIdx[m], heapIdx[i]] = [heapIdx[i], heapIdx[m]];
        i = m;
      }
    }
    return [cost, idx];
  };
  push(0, start);

  // 8방향 — 대각선도 허용해 격자 축을 따라 꺾어 다니지 않는다 (모서리 끼어들기는 아래에서 막는다)
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  let reached = false;
  while (heapCost.length > 0) {
    const [cost, idx] = pop();
    if (cost > dist[idx]) continue;
    if (idx === goalIdx) {
      reached = true;
      break;
    }
    const x = idx % W;
    const y = (idx - x) / W;
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nIdx = ny * W + nx;
      if (!isWalkableTile(layout, nx, ny)) continue;
      // 대각선 이동은 양옆 타일이 모두 열려 있을 때만 — 건물 모서리를 뚫고 지나가지 않게
      if (dx !== 0 && dy !== 0 && (!isWalkableTile(layout, x + dx, y) || !isWalkableTile(layout, x, y + dy))) continue;
      const step = (tiles[ny][nx] === 'path' ? PATH_COST : GROUND_COST) * Math.hypot(dx, dy);
      const next = cost + step;
      if (next < dist[nIdx]) {
        dist[nIdx] = next;
        prev[nIdx] = idx;
        push(next, nIdx);
      }
    }
  }

  if (!reached) {
    // 길이 끊겼으면 목표 한가운데로 곧장 (막다른 경우의 안전 fallback)
    return [gCenter];
  }
  const cells: number[] = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== start) {
    cells.push(cur);
    cur = prev[cur];
  }
  cells.reverse();
  const pts = cells.map((idx) => {
    const x = idx % W;
    const y = (idx - x) / W;
    return { x: x + 0.5, y: y + 0.5 };
  });
  return smoothRoute(layout, from, pts);
}

/**
 * 경로 다듬기 — 격자무늬를 따라다니지 않게 세 단계로 푼다.
 * 1) 시야가 트인 구간은 곧게 잇는다(string pulling). 몸 반경만큼 여유를 두고 검사해
 *    건물 모서리를 스치지 않는다.
 * 2) 중간 꺾은점을 타일 한가운데에서 살짝 비껴 놓는다(결정적 오프셋) — 모두가 같은
 *    중심선만 밟지 않게.
 * 3) 모서리를 잘라내며(Chakin) 곡선처럼 둥글게 만든다. 잘라낸 구간이 막히면 그 단계는 버린다.
 */
function smoothRoute(
  layout: { island: IslandGrid; buildings: Building[]; nodes: ResourceNode[] },
  from: Pt,
  pts: Pt[],
): Pt[] {
  if (pts.length <= 1) return pts;
  const R = 0.16; // 몸 반경 여유
  const clear = (a: Pt, b: Pt) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(d / 0.1));
    for (let i = 1; i < steps; i += 1) {
      const x = a.x + ((b.x - a.x) * i) / steps;
      const y = a.y + ((b.y - a.y) * i) / steps;
      if (
        !isWalkableTile(layout, Math.floor(x), Math.floor(y)) ||
        !isWalkableTile(layout, Math.floor(x + R), Math.floor(y)) ||
        !isWalkableTile(layout, Math.floor(x - R), Math.floor(y)) ||
        !isWalkableTile(layout, Math.floor(x), Math.floor(y + R)) ||
        !isWalkableTile(layout, Math.floor(x), Math.floor(y - R))
      ) return false;
    }
    return true;
  };
  const pulled: Pt[] = [];
  let anchor = from;
  let i = 0;
  while (i < pts.length) {
    let j = i;
    while (j + 1 < pts.length && clear(anchor, pts[j + 1])) j += 1;
    pulled.push(pts[j]);
    anchor = pts[j];
    i = j + 1;
  }
  // 중간점을 진행 방향 수직으로 살짝 비껴 — 도착점(마지막)은 자리 그대로
  const offset: Pt[] = pulled.map((p, k) => {
    if (k === pulled.length - 1) return p;
    const prev = k === 0 ? from : pulled[k - 1];
    const next = pulled[k + 1];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const seed = Math.sin((p.x * 12.9898 + p.y * 78.233) * 43758.5453);
    const amt = (seed - Math.floor(seed) - 0.5) * 0.36; // ±0.18칸
    const cand = { x: p.x + (-dy / len) * amt, y: p.y + (dx / len) * amt };
    return clear(prev, cand) && clear(cand, next) ? cand : p;
  });
  // 모서리 자르기 — 꺾이는 곳을 둥글게. 한 번 자를 때 최대 0.45칸까지만 먹는다
  let curve: Pt[] = [from, ...offset];
  for (let round = 0; round < 2; round += 1) {
    if (curve.length <= 2) break;
    const next: Pt[] = [curve[0]];
    for (let k = 0; k < curve.length - 1; k += 1) {
      const a = curve[k];
      const b = curve[k + 1];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 0.3) continue;
      const cut = Math.min(0.25, 0.45 / d);
      next.push({ x: a.x + (b.x - a.x) * cut, y: a.y + (b.y - a.y) * cut });
      next.push({ x: b.x - (b.x - a.x) * cut, y: b.y - (b.y - a.y) * cut });
    }
    next.push(curve[curve.length - 1]);
    let ok = true;
    for (let k = 0; k < next.length - 1 && ok; k += 1) ok = clear(next[k], next[k + 1]);
    if (!ok) break;
    curve = next;
  }
  return curve.slice(1);
}

/** 카페 입구 · 창구 자리 · 대기줄 6자리 (지금 배치에서 계산) */
export function queueLayout(
  layout: { island: IslandGrid; buildings: Building[]; nodes: ResourceNode[] },
  cafe: Building,
): { entrance: TileXY; windowSpot: Pt; slots: Pt[] } {
  const entrance = findEntranceTile(layout, cafe);
  const { dockTile } = dockAnchors(layout.island, layout.buildings);
  const routeToDock = findRoute(layout, { x: entrance.x + 0.5, y: entrance.y + 0.5 }, dockTile);
  const slots: Pt[] = [{ x: entrance.x + 0.5, y: entrance.y + 0.62 }];
  for (const p of routeToDock) {
    if (slots.length >= QUEUE_SPOTS) break;
    slots.push(p);
  }
  while (slots.length < QUEUE_SPOTS) slots.push({ ...slots[slots.length - 1] });
  return {
    entrance,
    windowSpot: { x: entrance.x + 0.5, y: entrance.y + 0.08 },
    slots,
  };
}

/**
 * Phase 10 — 가게 하나의 대기줄 자리 (수용 인원 ×2 상한만큼).
 *
 * 2027-01-03 (v2.1.119) — 해안가 상가에서 직선 줄이 바다 타일 위로 뻗어 손님이 바다에 빠지던 버그 수정:
 *  입구 타일에서 **걸을 수 있는 육지 타일만 BFS(4방향)** 로 탐색해, 장애물·해안선을 만나면 자연스럽게
 *  안쪽/외곽선을 따라 휘어지는 줄을 만든다. 모든 슬롯 좌표는 반드시 걸을 수 있는(물·건물·노드가 아닌)
 *  타일 안에 들어간다. 육지 타일이 모자라면 마지막 육지 자리를 재사용할 뿐, 절대 물 위로 넘기지 않는다.
 */
export function queueSlotsFor(
  layout: { island: IslandGrid; buildings: Building[]; nodes: ResourceNode[] },
  shop: Building,
  count: number,
): { entrance: TileXY; windowSpot: Pt; slots: Pt[] } {
  const entrance = findEntranceTile(layout, shop);
  const slots: Pt[] = [{ x: entrance.x + 0.5, y: entrance.y + 0.62 }];
  const dirs: [number, number][] = [[0, 1], [1, 0], [-1, 0], [0, -1]];
  const W = layout.island.width;
  const H = layout.island.height;
  const keyOf = (t: TileXY) => `${t.x},${t.y}`;
  const walkable = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && isWalkableTile(layout, x, y);

  /**
   * 걸을 수 있는 육지 타일만 따라가는 **뱀 같은 줄 경로** — 입구에서 출발해 아직 안 간 이웃 타일로
   * 계속 나아가고(직진을 가장 선호 → 해안선을 따라 자연스럽게 휘어짐), 막히면 왔던 길을 되짚어
   * 갈림길로 돌아간다. 경로의 모든 타일은 걸을 수 있는 육지이므로 슬롯도 절대 물 위로 가지 않는다.
   */
  const path: TileXY[] = [];
  let start: TileXY | null = null;
  if (walkable(entrance.x, entrance.y)) start = { x: entrance.x, y: entrance.y };
  else {
    for (const d of dirs) if (walkable(entrance.x + d[0], entrance.y + d[1])) { start = { x: entrance.x + d[0], y: entrance.y + d[1] }; break; }
  }
  const visited = new Set<string>();
  if (start) {
    path.push(start);
    visited.add(keyOf(start));
    let cur = start;
    let dir: [number, number] = [0, 1];
    // 직진 → 좌·우 회전 → 되돌아가기 순서 (4방향)
    const neighborOrder = (dr: [number, number]): [number, number][] => {
      const [dx, dy] = dr;
      const list: [number, number][] = [[dx, dy]];
      if (dx !== 0) { list.push([0, 1], [0, -1]); }
      else { list.push([1, 0], [-1, 0]); }
      list.push([-dx, -dy]);
      return list;
    };
    let guard = 0;
    while (guard < 600) {
      guard += 1;
      if (path.length * 2 >= count * 2 + 4) break;
      let next: TileXY | null = null;
      let nextDir: [number, number] = dir;
      for (const d of neighborOrder(dir)) {
        const nx = cur.x + d[0];
        const ny = cur.y + d[1];
        if (!walkable(nx, ny)) continue;
        if (visited.has(`${nx},${ny}`)) continue;
        next = { x: nx, y: ny };
        nextDir = d;
        break;
      }
      if (next) {
        dir = nextDir;
        cur = next;
        visited.add(keyOf(cur));
        path.push(cur);
        continue;
      }
      // 막힌 길 — 왔던 길을 되짚어 갈림길을 찾는다 (되짚은 타일도 걸을 수 있는 육지)
      let backTo = -1;
      for (let j = path.length - 2; j >= 0; j -= 1) {
        const t = path[j];
        const hasOpen = dirs.some((d) => walkable(t.x + d[0], t.y + d[1]) && !visited.has(`${t.x + d[0]},${t.y + d[1]}`));
        if (hasOpen) { backTo = j; break; }
      }
      if (backTo < 0) break;
      for (let j = path.length - 2; j >= backTo; j -= 1) {
        path.push(path[j]);
        if (path.length > 240) break;
      }
      cur = path[path.length - 1];
      dir = [0, 0] as [number, number];
      dir = [path.length >= 2 ? cur.x - path[path.length - 2].x : 0, path.length >= 2 ? cur.y - path[path.length - 2].y : 0] as [number, number];
      if (dir[0] === 0 && dir[1] === 0) dir = [0, 1];
    }
  }
  // 경로를 따라 각 타일마다 2자리(이동 방향 기준 −0.2 · +0.16, 모두 같은 타일 안) 채운다
  for (let k = 1; k < path.length && slots.length < count; k += 1) {
    const t = path[k];
    const prev = path[k - 1];
    let dx = t.x - prev.x;
    let dy = t.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const cx = t.x + 0.5;
    const cy = t.y + 0.5;
    slots.push({ x: cx - dx * 0.2, y: cy - dy * 0.2 });
    if (slots.length < count) slots.push({ x: cx + dx * 0.16, y: cy + dy * 0.16 });
  }
  // 육지 타일이 모자라면 마지막 육지 자리를 그대로 재사용 (겹침 허용 — 물 위로는 절대 내보내지 않는다)
  while (slots.length < count) {
    const last = slots[slots.length - 1];
    slots.push({ x: last.x, y: last.y });
  }
  return {
    entrance,
    windowSpot: { x: entrance.x + 0.5, y: entrance.y + 0.08 },
    slots,
  };
}

/** 타일 위의 이동 속도 (칸/게임분) — 돌길 ×1.6 */
export function speedAtTile(island: IslandGrid, gx: number, gy: number): number {
  const x = Math.floor(gx);
  const y = Math.floor(gy);
  return isPathAt(island, x, y) ? PATH_TILES_PER_MINUTE : GRASS_TILES_PER_MINUTE;
}

/** 평소 탭이 걸리지 않는 소품 — 돌길이 자꾸 클릭돼 불편하다는 피드백. 제거 모드에서만 선택된다 */
const PROP_KINDS = new Set(['stone-path', 'lamp', 'bench', 'tree', 'flowers', 'tent', 'campfire', 'palm', 'hibiscus', 'rose', 'plumeria', 'fountain', 'parasol', 'sunbed', 'flower-arch', 'stone-lantern', 'gazebo']);
export function isPropKind(kind: string): boolean { return PROP_KINDS.has(kind); }

export interface HitResult {
  type: 'building' | 'node';
  id: string;
}

/**
 * 월드 좌표 탭이 어느 건물·노드인지 — 건물 기둥 높이(0~44px)를 위로 훑어 판정한다.
 * 탭 지점에서 가장 낮은 lift 에서 걸린 것을 고른다 (가까운 것 우선).
 */
export function hitTest(
  layout: { island: IslandGrid; buildings: Building[]; nodes: ResourceNode[] },
  wx: number,
  wy: number,
  includeNodes = true,
  includeProps = true,
): HitResult | null {
  const { width: W, height: H } = layout.island;
  const maxLift = includeNodes ? 44 : 40;
  for (let lift = 0; lift <= maxLift; lift += 4) {
    const g = gridFromWorld(wx, wy + lift, W, H);
    const tx = Math.floor(g.x);
    const ty = Math.floor(g.y);
    for (const b of layout.buildings) {
      if (!includeProps && isPropKind(b.kind)) continue;
      if (tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h) {
        return { type: 'building', id: b.id };
      }
    }
    if (includeNodes) {
      for (const n of layout.nodes) {
        if (n.x === tx && n.y === ty) return { type: 'node', id: n.id };
      }
    }
  }
  return null;
}

/** 건물의 지금 지형 기준 반지름·타일 목록 (미리보기·선택 강조용) */
export function footprintTiles(x: number, y: number, w: number, h: number): TileXY[] {
  const out: TileXY[] = [];
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) out.push({ x: x + i, y: y + j });
  return out;
}

/**
 * Phase 8 — 월드 좌표 탭이 어느 쓰레기인지. 쓰레기는 타일 한가운데 살짝 위(ground)에 보이므로
 * 탭 지점을 0~16px 위로 올려 가며 가장 가까운 쓰레기(월드 거리 22px 이내)를 찾는다.
 */
export function hitTrash(trash: TrashItem[], wx: number, wy: number): string | null {
  let best: string | null = null;
  let bestDist = 22;
  for (const item of trash) {
    const c = tileCenter(item.x, item.y);
    const d = Math.hypot(wx - c.x, wy + 8 - c.y);
    if (d <= bestDist) {
      bestDist = d;
      best = item.id;
    }
  }
  return best;
}

/**
 * Phase 9 — 30초 터치 이벤트 탭 판정 — 격자 연속 좌표(x+0.5) 의 아이콘(위로 10px 띄움)과
 * 화면 월드 좌표의 거리가 24 이내면 그 이벤트 id. 쓰레기보다 먼저 검사한다.
 */
export function hitTouchEvent(
  events: { id: number; x: number; y: number }[],
  wx: number,
  wy: number,
): number | null {
  let best: number | null = null;
  let bestDist = 24;
  for (const item of events) {
    const c = iso(item.x, item.y);
    const d = Math.hypot(wx - c.x, wy + 10 - c.y);
    if (d <= bestDist) {
      bestDist = d;
      best = item.id;
    }
  }
  return best;
}

/** 화면 타일 한가운데의 다이아몬드 크기 (px) — 고스트·선택 강조에 쓴다 */
export const TILE_DIAMOND = { hw: TILE_W / 2, hh: TILE_H / 2 };
