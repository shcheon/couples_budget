/**
 * 봉봉 아일랜드 Phase 7 — 건설·배치·이동·철거·채집·고급 자재 구매·섬 확장 순수 로직.
 *
 * GDD 확정 규칙(§3 · §3-1 · §10-D · §10-G ②):
 *  - 자유 배치 + 겹침 검사: 물 타일·섬 밖·다른 건물/노드와 겹치면 배치 불가
 *  - 비용 차감: 건설 비용(코인·목재·돌·강철·유리)은 `applyResourceDelta` 로 차감 (0 하한)
 *  - 이동/재배치는 무료, 영업 중에도 가능
 *  - 철거 환급: 건설 코인의 50% · 자재의 30% (소수점 버림)
 *  - 채집: 나무 1그루 목재 3 (재생 1일) · 바위 1개 돌 3 (재생 2일)
 *  - 고급 자재: 강철 12G/개 · 유리 15G/개 (부두 상인, 목재·돌은 구매 불가)
 *  - 섬 확장: Lv.1 12×12 → Lv.2 16×16 … Lv.7 48×48+ — 기존 건물·길·조경은 상대 좌표
 *    그대로(섬 중앙 유지), 땅은 사방으로 확장, 부두만 새 남쪽 해안 중앙으로 자동 이동
 *
 * GDD 에 수치가 없는 조경·길 5종의 건설 비용은 Phase 7 기본값이다(현황 문서에 기록):
 *  돌길 5G·돌 1 / 가로등 40G·목재 2 / 벤치 30G·목재 3 / 나무 20G·목재 1 / 꽃 15G.
 */
import { EXPANSION, SHOPS } from './dummy';
import { applyArchipelago, ARCHIPELAGO_LEVEL } from './archipelago';
import { firstExpandDiscount, roundCostMult, shopUnlockFor } from './catalog';
import { absoluteDay, baseTerrainAt, inBounds } from './layout';
import { applyMissionEvent } from './missions';
import { applyResourceDelta } from './resources';
import { buildIslandTiles } from './initialState';
import type { Building, BuildingKind, IslandState, ResourcesState } from './types';

export interface BuildCost {
  coin?: number;
  wood?: number;
  stone?: number;
  steel?: number;
  glass?: number;
}

export interface BuildSpec {
  kind: BuildingKind;
  /** i18n 키 (한국어 이름) */
  name: string;
  emoji: string;
  w: number;
  h: number;
  cost: BuildCost;
  category: 'shop' | 'landscape';
}

/** GDD 에 없는 조경·길 5종 건설 비용 (Phase 7 기본값) */
export const LANDSCAPE_SPECS: BuildSpec[] = [
  { kind: 'stone-path', name: '돌길', emoji: '🪨', w: 1, h: 1, cost: { coin: 5, stone: 1 }, category: 'landscape' },
  { kind: 'lamp', name: '가로등', emoji: '💡', w: 1, h: 1, cost: { coin: 40, wood: 2 }, category: 'landscape' },
  { kind: 'bench', name: '벤치', emoji: '🪑', w: 1, h: 1, cost: { coin: 30, wood: 3 }, category: 'landscape' },
  { kind: 'tree', name: '나무', emoji: '🌳', w: 1, h: 1, cost: { coin: 20, wood: 1 }, category: 'landscape' },
  { kind: 'flowers', name: '꽃', emoji: '🌸', w: 1, h: 1, cost: { coin: 15 }, category: 'landscape' },
];

function parseSize(size: string | undefined): { w: number; h: number } {
  const m = /(\d+)\s*×\s*(\d+)/.exec(size ?? '');
  if (!m) return { w: 2, h: 2 };
  return { w: Number(m[1]), h: Number(m[2]) };
}

/** 19종 가게·시설 중 시작 기본(테이크아웃 카페)을 뺀 18종 — 3막 해금 순서대로 (GDD §8-11 · §8-12) */
export const SHOP_SPECS: BuildSpec[] = SHOPS.filter((shop) => !shop.owned).map((shop) => {
  const { w, h } = parseSize(shop.size);
  return {
    kind: shop.id as BuildingKind,
    name: shop.name,
    emoji: shop.emoji,
    w,
    h,
    cost: { coin: shop.coin, wood: shop.wood, stone: shop.stone, steel: shop.steel, glass: shop.glass },
    category: 'shop' as const,
  };
});

export const BUILD_SPECS: BuildSpec[] = [...SHOP_SPECS, ...LANDSCAPE_SPECS];

export function specFor(kind: BuildingKind): BuildSpec | undefined {
  return BUILD_SPECS.find((spec) => spec.kind === kind);
}

/** 코인·자재가 모두 충분한가 */
export function canAfford(resources: ResourcesState, cost: BuildCost): boolean {
  return (
    resources.coin >= (cost.coin ?? 0) &&
    resources.wood >= (cost.wood ?? 0) &&
    resources.stone >= (cost.stone ?? 0) &&
    resources.steel >= (cost.steel ?? 0) &&
    resources.glass >= (cost.glass ?? 0)
  );
}

function costDelta(cost: BuildCost, sign: 1 | -1): BuildCost {
  return {
    coin: (cost.coin ?? 0) * sign,
    wood: (cost.wood ?? 0) * sign,
    stone: (cost.stone ?? 0) * sign,
    steel: (cost.steel ?? 0) * sign,
    glass: (cost.glass ?? 0) * sign,
  };
}

export type PlacementError = 'bounds' | 'water' | 'overlap' | 'cost' | 'locked';

/** Phase 10 — 뉴게임+ 회차 난이도 배율을 건설 비용에 곱한다 (회차마다 +10%, 최대 +50%) */
export function scaledBuildCost(state: IslandState, cost: BuildCost): BuildCost {
  const mult = roundCostMult(state.meta);
  if (mult === 1) return cost;
  return {
    coin: Math.round((cost.coin ?? 0) * mult),
    wood: Math.round((cost.wood ?? 0) * mult),
    stone: Math.round((cost.stone ?? 0) * mult),
    steel: Math.round((cost.steel ?? 0) * mult),
    glass: Math.round((cost.glass ?? 0) * mult),
  };
}

/**
 * 직사각형(x, y, w, h)을 놓을 수 있는지 겹침·물·경계 검사.
 * `ignoreId` 는 이동할 때 자기 자신을 겹침에서 빼기 위한 것.
 * 통과하면 null, 아니면 이유.
 */
export function checkRect(
  state: IslandState,
  x: number,
  y: number,
  w: number,
  h: number,
  ignoreId?: string,
): PlacementError | null {
  const { island, buildings, nodes } = state;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return 'bounds';
  if (x < 0 || y < 0 || x + w > island.width || y + h > island.height) return 'bounds';
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const tx = x + i;
      const ty = y + j;
      if (!inBounds(island, tx, ty)) return 'bounds';
      if (island.tiles[ty][tx] === 'water') return 'water';
    }
  }
  for (const b of buildings) {
    if (b.id === ignoreId) continue;
    if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return 'overlap';
  }
  for (const n of nodes) {
    if (n.x >= x && n.x < x + w && n.y >= y && n.y < y + h) return 'overlap';
  }
  return null;
}

/** 놓을 수 있는지 — 해금·자재·코인까지 포함한 최종 판정 (고스트 초록/빨강) */
export function checkPlacement(state: IslandState, kind: BuildingKind, x: number, y: number): PlacementError | null {
  const spec = specFor(kind);
  if (!spec) return 'bounds';
  if (spec.category === 'shop' && shopUnlockFor(state, kind).status !== 'open') return 'locked';
  const rect = checkRect(state, x, y, spec.w, spec.h);
  if (rect) return rect;
  if (!canAfford(state.resources, scaledBuildCost(state, spec.cost))) return 'cost';
  return null;
}

function nextBuildingId(state: IslandState, kind: BuildingKind): string {
  const base = `bld-${kind}`;
  const used = new Set(state.buildings.map((b) => b.id));
  let n = 1;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

function withTile(state: IslandState, x: number, y: number, terrain: IslandState['island']['tiles'][number][number]): IslandState {
  if (!inBounds(state.island, x, y)) return state;
  const tiles = state.island.tiles.map((row) => row.slice());
  tiles[y][x] = terrain;
  return { ...state, island: { ...state.island, tiles } };
}

export interface PlaceResult {
  ok: boolean;
  state: IslandState;
  building?: Building;
  reason?: PlacementError;
}

/** 건설 모드 확정 배치 — 비용 차감 후 건물 추가 (돌길은 타일도 'path' 로) */
export function tryPlaceBuilding(state: IslandState, kind: BuildingKind, x: number, y: number): PlaceResult {
  const spec = specFor(kind);
  if (!spec) return { ok: false, state, reason: 'bounds' };
  const err = checkPlacement(state, kind, x, y);
  if (err) return { ok: false, state, reason: err };

  let next = applyResourceDelta(state, costDelta(scaledBuildCost(state, spec.cost), -1));
  const building: Building = {
    id: nextBuildingId(state, kind),
    kind,
    name: spec.name,
    x,
    y,
    w: spec.w,
    h: spec.h,
    level: 1,
  };
  if (spec.category === 'shop') {
    building.todaySales = 0;
    building.waiting = 0;
  }
  next = { ...next, buildings: [...next.buildings, building] };
  if (kind === 'stone-path') next = withTile(next, x, y, 'path');
  // Phase 9 — 2일차(돌길 5칸) · 3일차(가로등 2개) · 4일차(샌드위치집) 미션 진행
  next = applyMissionEvent(next, { type: 'placed', kind });
  return { ok: true, state: next, building };
}

export interface MoveResult {
  ok: boolean;
  state: IslandState;
  building?: Building;
  reason?: PlacementError | 'protected' | 'missing' | 'same';
}

/** 이동·재배치 — 무료. 부두는 해안 고정(안전 규칙), 카페는 이동 가능 */
export function tryMoveBuilding(state: IslandState, id: string, x: number, y: number): MoveResult {
  const building = state.buildings.find((b) => b.id === id);
  if (!building) return { ok: false, state, reason: 'missing' };
  if (building.kind === 'dock' || building.kind === 'bridge' || building.kind === 'shuttle-stop') {
    return { ok: false, state, reason: 'protected' };
  }
  if (building.x === x && building.y === y) return { ok: false, state, reason: 'same' };
  const err = checkRect(state, x, y, building.w, building.h, id);
  if (err) return { ok: false, state, reason: err };

  let next = state;
  if (building.kind === 'stone-path') {
    next = withTile(next, building.x, building.y, (baseTerrainAt(building.x, building.y, state.island.width, state.island.height) === 'water' ? 'grass' : baseTerrainAt(building.x, building.y, state.island.width, state.island.height)));
    next = withTile(next, x, y, 'path');
  }
  const moved: Building = { ...building, x, y };
  next = { ...next, buildings: next.buildings.map((b) => (b.id === id ? moved : b)) };
  return { ok: true, state: next, building: moved };
}

export interface DemolishResult {
  ok: boolean;
  state: IslandState;
  refund?: BuildCost;
  building?: Building;
  reason?: 'protected' | 'missing';
}

/** 철거 — 코인 50% · 자재 30% 환급 (소수점 버림). 테이크아웃 카페·부두는 안전 규칙으로 보호 */
export function tryDemolishBuilding(state: IslandState, id: string): DemolishResult {
  const building = state.buildings.find((b) => b.id === id);
  if (!building) return { ok: false, state, reason: 'missing' };
  if (
    building.kind === 'takeout-cafe' ||
    building.kind === 'dock' ||
    building.kind === 'bridge' ||
    building.kind === 'shuttle-stop'
  ) {
    return { ok: false, state, building, reason: 'protected' };
  }
  const spec = specFor(building.kind);
  const paid = spec ? scaledBuildCost(state, spec.cost) : {};
  const refund: BuildCost = {
    coin: Math.floor((paid.coin ?? 0) * 0.5),
    wood: Math.floor((paid.wood ?? 0) * 0.3),
    stone: Math.floor((paid.stone ?? 0) * 0.3),
    steel: Math.floor((paid.steel ?? 0) * 0.3),
    glass: Math.floor((paid.glass ?? 0) * 0.3),
  };
  let next = applyResourceDelta(state, refund);
  next = { ...next, buildings: next.buildings.filter((b) => b.id !== id) };
  if (building.kind === 'stone-path') {
    next = withTile(next, building.x, building.y, (baseTerrainAt(building.x, building.y, state.island.width, state.island.height) === 'water' ? 'grass' : baseTerrainAt(building.x, building.y, state.island.width, state.island.height)));
  }
  return { ok: true, state: next, refund, building };
}

/* ---------- 자재 채집 · 부두 상인 고급 자재 ---------- */

/** 채집 한 번에 얻는 양 (GDD §10-G ②) */
export const GATHER_YIELD = 3;
/** 나무 재생 1일 · 바위 재생 2일 (GDD §10-G ②) */
export const TREE_REGROW_DAYS = 1;
export const ROCK_REGROW_DAYS = 2;
/** 고급 자재 단가 (GDD §10-G ②) — 강철 12G · 유리 15G */
export const MATERIAL_PRICES = { steel: 12, glass: 15 } as const;
export type MaterialKey = keyof typeof MATERIAL_PRICES;

export interface GatherResult {
  ok: boolean;
  state: IslandState;
  resource?: 'wood' | 'stone';
  amount?: number;
  daysLeft?: number;
  reason?: 'missing' | 'depleted';
}

/** 나무·바위 노드를 톡 탭해 채집 — 목재 3 / 돌 3, 재생 쿨다운 */
export function tryGather(state: IslandState, nodeId: string): GatherResult {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return { ok: false, state, reason: 'missing' };
  const today = absoluteDay(state.time);
  if (node.readyOnDay > today) {
    return { ok: false, state, reason: 'depleted', daysLeft: node.readyOnDay - today };
  }
  const resource = node.kind === 'tree' ? 'wood' : 'stone';
  const regrow = node.kind === 'tree' ? TREE_REGROW_DAYS : ROCK_REGROW_DAYS;
  const funded = applyResourceDelta(state, { [resource]: GATHER_YIELD });
  const nodes = funded.nodes.map((n) => (n.id === nodeId ? { ...n, readyOnDay: today + regrow } : n));
  return { ok: true, state: { ...funded, nodes }, resource, amount: GATHER_YIELD };
}

export interface BuyResult {
  ok: boolean;
  state: IslandState;
  material?: MaterialKey;
  price?: number;
  reason?: 'coin';
}

/** 부두 상인에게 강철(12G)·유리(15G) 1개 구매 */
export function tryBuyMaterial(state: IslandState, material: MaterialKey): BuyResult {
  const price = MATERIAL_PRICES[material];
  if (state.resources.coin < price) return { ok: false, state, material, price, reason: 'coin' };
  const next = applyResourceDelta(state, { coin: -price, [material]: 1 });
  return { ok: true, state: next, material, price };
}


/* ---------- 한 칸씩 땅 사기 (매립) ---------- */

/** 격자 최대 크기 — 저장 정규화 상한(64)과 같게 둔다 */
export const MAX_GRID = 64;

export interface LandTile { x: number; y: number; price: number }

/**
 * 한 칸 땅 가격 — 산 칸 수가 늘수록, 섬 레벨이 높을수록 비싸진다.
 * Lv.1 첫 칸 70G, 칸마다 ×1.15, 레벨마다 ×(1+0.6×(Lv-1)), 10G 단위 반올림.
 * 뉴게임+ 회차 배율도 함께 적용한다.
 */
export function landTilePrice(state: IslandState): number {
  const count = state.island.reclaimed ?? 0;
  const base = 70 * Math.pow(1.15, count) * (1 + 0.6 * (state.island.level - 1));
  return Math.max(10, Math.round((base * roundCostMult(state.meta)) / 10) * 10);
}

function isLandTile(state: IslandState, x: number, y: number): boolean {
  const { island } = state;
  return x >= 0 && y >= 0 && x < island.width && y < island.height && island.tiles[y][x] !== 'water';
}

/**
 * 지금 살 수 있는 칸 — 땅에 4방향으로 붙은 바다 칸 (격자 밖 한 칸 포함).
 * 부두가 있는 칸은 땅으로 치지 않아 부두 앞바다를 막지 않는다.
 */
export function buyableLandTiles(state: IslandState): LandTile[] {
  const { island, buildings } = state;
  const price = landTilePrice(state);
  const dockCells = new Set<string>();
  for (const b of buildings) {
    if (b.kind !== 'dock') continue;
    for (let j = 0; j < b.h; j += 1) for (let i = 0; i < b.w; i += 1) dockCells.add(`${b.x + i},${b.y + j}`);
  }
  const seen = new Set<string>();
  const out: LandTile[] = [];
  for (let y = -1; y <= island.height; y += 1) {
    for (let x = -1; x <= island.width; x += 1) {
      if (isLandTile(state, x, y)) continue;
      if (dockCells.has(`${x},${y}`)) continue;
      const adjacent =
        (isLandTile(state, x - 1, y) && !dockCells.has(`${x - 1},${y}`)) ||
        (isLandTile(state, x + 1, y) && !dockCells.has(`${x + 1},${y}`)) ||
        (isLandTile(state, x, y - 1) && !dockCells.has(`${x},${y - 1}`)) ||
        (isLandTile(state, x, y + 1) && !dockCells.has(`${x},${y + 1}`));
      if (!adjacent) continue;
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ x, y, price });
    }
  }
  return out;
}

/** 격자를 한쪽으로 한 칸 넓히며 모든 좌표를 함께 옮긴다 (북·서쪽으로 살 때) */
function padGrid(state: IslandState, dx: number, dy: number, dw: number, dh: number): IslandState {
  const { island } = state;
  const width = island.width + dw;
  const height = island.height + dh;
  const tiles = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const ox = x - dx;
      const oy = y - dy;
      return ox >= 0 && oy >= 0 && ox < island.width && oy < island.height
        ? island.tiles[oy][ox]
        : ('water' as const);
    }),
  );
  const shiftPt = <T extends { x: number; y: number }>(v: T): T => ({ ...v, x: v.x + dx, y: v.y + dy });
  return {
    ...state,
    island: {
      ...island, width, height, tiles,
      reclaimedTiles: (island.reclaimedTiles ?? []).map((k) => { const [x, y] = k.split(',').map(Number); return `${x + dx},${y + dy}`; }),
    },
    buildings: state.buildings.map(shiftPt),
    nodes: state.nodes.map(shiftPt),
    trash: state.trash.map(shiftPt),
    sim: {
      ...state.sim,
      guests: state.sim.guests.map((g) => ({ ...g, gx: g.gx + dx, gy: g.gy + dy, tx: g.tx + dx, ty: g.ty + dy })),
      fx: state.sim.fx.map((f) => ({ ...f, gx: f.gx + dx, gy: f.gy + dy })),
    },
    touch: { ...state.touch, events: state.touch.events.map(shiftPt) },
    automation: {
      ...state.automation,
      robot: { ...state.automation.robot, x: state.automation.robot.x + dx, y: state.automation.robot.y + dy },
    },
    archipelago: state.archipelago
      ? { ...state.archipelago, islets: state.archipelago.islets.map(shiftPt) }
      : state.archipelago,
  };
}

export interface BuyLandResult {
  ok: boolean;
  state: IslandState;
  price?: number;
  /** 산 칸의 최종 좌표 (격자가 넓어졌으면 옮겨진 좌표) */
  x?: number;
  y?: number;
  reason?: 'coin' | 'invalid' | 'max';
}

/** 바다 한 칸을 사서 잔디 땅으로 만든다 — 산 칸은 건물 배치·이동이 가능하다 */
export function tryBuyLandTile(state: IslandState, x: number, y: number): BuyLandResult {
  if (!buyableLandTiles(state).some((t) => t.x === x && t.y === y)) {
    return { ok: false, state, reason: 'invalid' };
  }
  const price = landTilePrice(state);
  if (state.resources.coin < price) return { ok: false, state, price, reason: 'coin' };
  const { island } = state;
  const dx = x < 0 ? 1 : 0;
  const dy = y < 0 ? 1 : 0;
  const dw = x < 0 || x >= island.width ? 1 : 0;
  const dh = y < 0 || y >= island.height ? 1 : 0;
  if (island.width + dw > MAX_GRID || island.height + dh > MAX_GRID) {
    return { ok: false, state, price, reason: 'max' };
  }
  let next = dw || dh ? padGrid(state, dx, dy, dw, dh) : state;
  const nx = x + dx;
  const ny = y + dy;
  next = withTile(next, nx, ny, 'grass');
  next = {
    ...next,
    island: { ...next.island, reclaimed: (next.island.reclaimed ?? 0) + 1, reclaimedTiles: [...(next.island.reclaimedTiles ?? []), `${nx},${ny}`] },
  };
  next = applyResourceDelta(next, { coin: -price });
  return { ok: true, state: next, price, x: nx, y: ny };
}

/* ---------- 땅 지우기 (한 칸씩 산 땅만) ---------- */

/** 지울 때 환급 — 마지막 칸 가격의 50% */
export function landTileRefund(state: IslandState): number {
  const count = state.island.reclaimed ?? 0;
  if (count <= 0) return 0;
  const last = { ...state, island: { ...state.island, reclaimed: count - 1 } };
  return Math.floor(landTilePrice(last) / 2 / 10) * 10;
}

/** 지울 수 있는 칸 — 한 칸씩 산 땅 중 건물·노드가 없는 잔디 칸만 (원래 섬 땅 불가) */
export function deletableLandTiles(state: IslandState): { x: number; y: number }[] {
  const { island, buildings, nodes } = state;
  const occupied = new Set<string>();
  for (const b of buildings) for (let j = 0; j < b.h; j += 1) for (let i = 0; i < b.w; i += 1) occupied.add(`${b.x + i},${b.y + j}`);
  for (const n of nodes) occupied.add(`${n.x},${n.y}`);
  return (island.reclaimedTiles ?? [])
    .map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; })
    .filter(({ x, y }) => x >= 0 && y >= 0 && x < island.width && y < island.height
      && island.tiles[y][x] === 'grass' && !occupied.has(`${x},${y}`));
}

export interface DeleteLandResult { ok: boolean; state: IslandState; refund?: number; reason?: 'invalid' }

/** 산 땅 한 칸을 바다로 되돌리고 50% 환급한다 */
export function tryDeleteLandTile(state: IslandState, x: number, y: number): DeleteLandResult {
  if (!deletableLandTiles(state).some((t) => t.x === x && t.y === y)) return { ok: false, state, reason: 'invalid' };
  const refund = landTileRefund(state);
  let next = withTile(state, x, y, 'water');
  next = {
    ...next,
    island: {
      ...next.island,
      reclaimed: Math.max(0, (next.island.reclaimed ?? 0) - 1),
      reclaimedTiles: (next.island.reclaimedTiles ?? []).filter((k) => k !== `${x},${y}`),
    },
  };
  next = applyResourceDelta(next, { coin: refund });
  return { ok: true, state: next, refund };
}

/* ---------- 섬 확장 ---------- */

export interface ExpandResult {
  ok: boolean;
  state: IslandState;
  level?: number;
  size?: string;
  reason?: 'max' | 'cost';
}

/**
 * 섬 확장 — Lv.n → Lv.n+1.
 *  - 땅: 사방으로 (새 크기 - 옛 크기) / 2 칸씩 추가, 옛 'grass'·'path' 타일은 같은 상대 위치로
 *    옮겨 섬 중앙 그대로 유지된다 (옛 모래 해변은 안쪽 잔디가 된다)
 *  - 건물·노드: 같은 offset 만큼 좌표를 옮겨 월드 위치가 그대로 (섬 중앙 유지)
 *  - 부두만 새 남쪽 해안 중앙(floor(새 너비/2)-1, 새 높이-1)으로 자동 이동
 *  - 손님·연출 좌표도 함께 offset 이동
 */
export function expandIsland(state: IslandState): ExpandResult {
  const island = state.island;
  if (island.level >= EXPANSION.length) return { ok: false, state, reason: 'max' };
  const step = EXPANSION[island.level]; // Lv.level+1 단계 (0-based)
  const stepSize = parseSize(step.size);
  // 한 칸씩 사서 이미 단계 크기보다 넓으면, 지금 크기에서 사방으로 더 넓힌다
  const newW = Math.max(stepSize.w, island.width + 4);
  const newH = Math.max(stepSize.h, island.height + 4);
  const baseCost: BuildCost = { coin: step.coin, wood: step.wood, stone: step.stone, steel: step.steel, glass: step.glass };
  // Phase 10 — 뉴게임+ 회차 난이도(+10%/회차, 최대 +50%) · ⭐1 첫 삽의 축복(첫 확장 -30%/레벨)
  const discount = firstExpandDiscount(state.meta, island.level);
  const scaled = scaledBuildCost(state, baseCost);
  const cost: BuildCost = discount > 0
    ? {
        coin: Math.round((scaled.coin ?? 0) * (1 - discount)),
        wood: Math.round((scaled.wood ?? 0) * (1 - discount)),
        stone: Math.round((scaled.stone ?? 0) * (1 - discount)),
        steel: Math.round((scaled.steel ?? 0) * (1 - discount)),
        glass: Math.round((scaled.glass ?? 0) * (1 - discount)),
      }
    : scaled;
  if (!canAfford(state.resources, cost)) return { ok: false, state, reason: 'cost' };

  let next = applyResourceDelta(state, costDelta(cost, -1));
  const ox = Math.floor((newW - island.width) / 2);
  const oy = Math.floor((newH - island.height) / 2);

  // 타일 — 새 테두리(모래·물) + 옛 잔디·돌길을 offset 위치에 복사
  const tiles = buildIslandTiles(newW, newH);
  for (let j = 0; j < island.height; j += 1) {
    for (let i = 0; i < island.width; i += 1) {
      const t = island.tiles[j][i];
      if (t !== 'water') {
        const nx = i + ox;
        const ny = j + oy;
        if (nx >= 0 && ny >= 0 && nx < newW && ny < newH) tiles[ny][nx] = t;
      }
    }
  }

  const dockX = Math.floor(newW / 2) - 1;
  const dockY = newH - 1;
  const buildings = next.buildings.map((b) => {
    if (b.kind === 'dock') return { ...b, x: dockX, y: dockY, w: 2, h: 1 };
    return { ...b, x: b.x + ox, y: b.y + oy };
  });
  const nodes = next.nodes.map((n) => ({ ...n, x: n.x + ox, y: n.y + oy }));
  const sim = next.sim;
  const shiftedSim = {
    ...sim,
    guests: sim.guests.map((g) => ({ ...g, gx: g.gx + ox, gy: g.gy + oy, tx: g.tx + ox, ty: g.ty + oy })),
    fx: sim.fx.map((f) => ({ ...f, gx: f.gx + ox, gy: f.gy + oy })),
  };

  next = {
    ...next,
    island: {
      level: island.level + 1, width: newW, height: newH, tiles, reclaimed: island.reclaimed ?? 0,
      reclaimedTiles: (island.reclaimedTiles ?? []).map((k) => { const [x, y] = k.split(',').map(Number); return `${x + ox},${y + oy}`; }),
    },
    buildings,
    nodes,
    sim: shiftedSim,
  };
  // Phase 10 — Lv.7 확장: 부속 섬 군도(다리·셔틀 정류장·부두 둑)를 만든다
  if (island.level + 1 === ARCHIPELAGO_LEVEL) {
    next = applyArchipelago(next, island.width, island.height);
  }
  // Phase 9 — 7일차(섬 Lv.2 확장) 미션 진행
  next = applyMissionEvent(next, { type: 'expanded', level: island.level + 1 });
  return { ok: true, state: next, level: island.level + 1, size: `${newW}×${newH}` };
}
