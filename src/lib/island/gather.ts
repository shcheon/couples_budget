/**
 * 봉봉 아일랜드 Phase 13 — 스타크래프트식 자원 채취 · 자원 보관함 · 시장 판매 · 전환 · 업그레이드.
 *
 * 사용자 요구(2026-12-31):
 *  - 자원 6종(나무·돌·철광석·금광석·텃밭 채소·해안 물고기)을 Day 1 / Lv.1 부터 레벨 제한 없이 해금
 *  - 일꾼이 노드 ↔ 자원 보관함을 물리적으로 왕복하며 자동 채취·보관 (시작 일꾼 1명)
 *  - 보관함 용량(warehouseCap) 안에 6종 자원을 통합 보관 · 보관함이 가득 차면 일꾼이 멈춘다
 *  - 자원은 터치로 캐지 않는다 — 일꾼을 선택해 캘 자원을 지정하거나, 자원 노드를 탭해 그 노드에 일꾼을 고정 배치한다
 *  - 시장 판매(코인) · 채소/물고기 → 식자재 전환 · 목재/돌/철광석 → 건설 자재 전환
 *  - 업그레이드: 도구 강화(채취 주기 ↓) · 운반량 확장 · 보관함 확장 · 일꾼 증원 (+ 가게·마케팅·배 강화)
 *
 * Phase 14 — RTS 자원 채취 (에이지 오브 엠파이어 / 스타크래프트식):
 *  - **노드별 일꾼 고정 배치**: 일꾼은 특정 자원 노드(`nodeId`)에 배치된다. 노드를 톡 탭하면 그 노드 전용 시트가 열려
 *    [+ 일꾼 배치] / [− 일꾼 빼기] / 다른 노드에서 데려오기 / 일꾼 고용 을 할 수 있다. 배치가 없는 일꾼은 유휴(idle)로
 *    가장 가까운 자원 보관소 입구에서 기다린다. (채취 패널의 일꾼 선택 → 자원 지정도 그 자원의 가장 가까운 노드에 배치)
 *  - **무한 채취**: 모든 자원 노드는 절대 고갈되지 않는다 — 캐고 → 나르고 → 자기 노드로 돌아가 끝없이 반복한다.
 *  - **자원 보관소(Resource Depot) 다중 건설**: 건설 메뉴에서 추가로 지을 수 있고, 일꾼은 매번 지금 섬의 모든 보관소 중
 *    **가장 가까운 곳**으로 납품한다. 보관 용량은 공유 합산 — 기본 150칸 + 추가 보관소 1곳당 +100칸.
 *
 * 여기 있는 함수는 모두 순수 함수다 (원래 상태를 건드리지 않고 새 상태를 돌려준다).
 */
import { findEntranceTile, findRoute, type Pt, type TileXY } from './layout';
import { applyResourceDelta } from './resources';
import { UPGRADE_FIELD, upgradeLevel, type UpgradeKey } from './upgrades';
import { stockCapacityFor, isShopKind } from './shopOps';
import type {
  Building,
  GatherState,
  GatherWorker,
  IngredientGrade,
  IslandState,
  ResourceKind6,
  ResourceNode,
  ResourceNodeKind,
} from './types';

/** 자원 6종 순서 (UI · 저장 정규화 공용) */
export const RESOURCE_ORDER: ResourceKind6[] = ['wood', 'stone', 'iron', 'gold', 'veggie', 'fish'];

export interface ResourceInfo {
  /** i18n 키 (한국어 이름) */
  name: string;
  emoji: string;
  /** 시장 판매 단가 (G / 1개) */
  price: number;
  color: string;
}

/** 자원 6종 정보 — 금광석이 가장 비싸고 철광석이 중간, 나무·돌·채소·물고기는 초반 현금원 */
export const RESOURCE_INFO: Record<ResourceKind6, ResourceInfo> = {
  wood: { name: '목재', emoji: '🪵', price: 2, color: '#b67943' },
  stone: { name: '돌', emoji: '🪨', price: 2, color: '#9aa4ad' },
  iron: { name: '철광석', emoji: '⛩️', price: 6, color: '#6f84a8' },
  gold: { name: '금광석', emoji: '🪙', price: 18, color: '#f2b632' },
  veggie: { name: '채소', emoji: '🥬', price: 3, color: '#5cb85c' },
  fish: { name: '물고기', emoji: '🐟', price: 4, color: '#4a9fd8' },
};

/** 노드 종류 → 자원 */
export const NODE_KIND_RESOURCE: Record<ResourceNodeKind, ResourceKind6> = {
  tree: 'wood',
  rock: 'stone',
  iron: 'iron',
  gold: 'gold',
  veggie: 'veggie',
  fish: 'fish',
};

/** 자원 → 노드 종류 */
export const RESOURCE_NODE_KIND: Record<ResourceKind6, ResourceNodeKind> = {
  wood: 'tree',
  stone: 'rock',
  iron: 'iron',
  gold: 'gold',
  veggie: 'veggie',
  fish: 'fish',
};

/** 노드 종류 i18n 이름 (노드 시트 제목) */
export const NODE_KIND_LABEL: Record<ResourceNodeKind, string> = {
  tree: '나무',
  rock: '바위',
  iron: '철광석',
  gold: '금광석',
  veggie: '텃밭',
  fish: '낚시터',
};

/** 노드 종류 아이콘 */
export const NODE_KIND_EMOJI: Record<ResourceNodeKind, string> = {
  tree: '🌲',
  rock: '🪨',
  iron: '⛏️',
  gold: '🪙',
  veggie: '🥬',
  fish: '🐟',
};

/* ---------- 수치 (Phase 13 기본값 — 현황 문서에 기록) ---------- */

/** 시작 일꾼 수 */
export const START_WORKERS = 1;
/** 최대 일꾼 수 */
export const MAX_WORKERS = 8;
/** 자원 보관함 시작 용량 150칸 · 확장 Lv.1~5 */
export const WAREHOUSE_CAPS = [150, 250, 400, 600, 900] as const;
/** Phase 14 — 추가 자원 보관소 1곳마다 늘어나는 공유 보관 용량 (기본 150 + 추가 1곳당 +100칸) */
export const DEPOT_CAP_BONUS = 100;
/** 운반량 Lv.1~5 (한 번 왕복에 나르는 양) */
export const CARRY_CAPS = [5, 8, 11, 14, 17] as const;
/** 도구 강화 Lv.1~5 — 노드에서 캐는 시간(게임 분) */
/** 채취 1회 = 게임시간 5분 (기본) — 속도 업그레이드로 4·3·2·1분까지 단축 */
export const GATHER_MINUTES = [5, 4, 3, 2, 1] as const;
/** 최대 업그레이드 레벨 */
export const MAX_GATHER_LEVEL = 5;
/** 업그레이드 비용 — Lv.n → n+1 (인덱스 n-1) */
export const GATHER_UPGRADE_COSTS: Record<UpgradeKey, readonly number[]> = {
  speed: [150, 350, 700, 1400],
  carry: [180, 400, 800, 1600],
  warehouse: [200, 500, 1000, 2000],
  shopSpeed: [300, 700, 1400, 2800],
  shopRevenue: [400, 900, 1800, 3600],
  marketing: [350, 800, 1600, 3200],
  boat: [500, 1100, 2200, 4400],
};
/** 일꾼 생산 비용 — 2번째부터 [250, 500, 1000, 2000, 3500, 5000] */
export const WORKER_HIRE_COSTS = [250, 500, 1000, 2000, 3500, 5000] as const;
/** 일꾼 이동 속도 (칸 / 게임 분) */
export const WORKER_SPEED = 0.8;

/**
 * 일꾼 표시 위치 — 시뮬레이션은 1게임분 단위로 뛰므로, 그 사이(extraMinutes)만큼
 * 목적지 쪽으로 미리 당겨 그린다. 일꾼 그림과 머리 위 말풍선이 같은 좌표를 써야
 * 말풍선이 일꾼에 붙어 실시간으로 따라간다 (v2.1.54).
 */
export function workerVisualPos(worker: GatherWorker, extraMinutes: number): { x: number; y: number } {
  const moving = worker.phase === 'toNode' || worker.phase === 'toWarehouse';
  if (!moving || extraMinutes <= 0) return { x: worker.gx, y: worker.gy };
  const dx = worker.tx - worker.gx;
  const dy = worker.ty - worker.gy;
  const d = Math.hypot(dx, dy);
  if (d <= 1e-4) return { x: worker.gx, y: worker.gy };
  const step = Math.min(d, extraMinutes * WORKER_SPEED);
  return { x: worker.gx + (dx / d) * step, y: worker.gy + (dy / d) * step };
}
/** 식자재 전환 — 자원 3개 → 식자재 1칸 */
export const CONVERT_INGREDIENT_COST = 3;
/** 채소 → 기본 식자재 · 물고기 → 로컬 식자재 */
export const CONVERT_INGREDIENT_GRADE: Partial<Record<ResourceKind6, IngredientGrade>> = {
  veggie: 'basic',
  fish: 'local',
};
/** 건설 자재 전환 — 목재→목재 · 돌→돌 · 철광석→강철 (1:1) */
export const CONVERT_MATERIAL_KEY: Partial<Record<ResourceKind6, 'wood' | 'stone' | 'steel'>> = {
  wood: 'wood',
  stone: 'stone',
  iron: 'steel',
};

export type { UpgradeKey } from './upgrades';
export { upgradeLevel, shopSpeedMult, shopRevenueMult, marketingEffectMult, boatTransportMult } from './upgrades';

/* ---------- 초기 상태 · 값 계산 ---------- */

function emptyStore(): Record<ResourceKind6, number> {
  return { wood: 0, stone: 0, iron: 0, gold: 0, veggie: 0, fish: 0 };
}

function makeWorker(no: number, focus: ResourceKind6, x: number, y: number, nodeId: string | null = null): GatherWorker {
  return {
    id: `worker-${no}`,
    focus,
    phase: nodeId ? 'toNode' : 'idle',
    gx: x,
    gy: y,
    tx: x,
    ty: y,
    route: [],
    wp: 0,
    timer: 0,
    carryKind: null,
    carry: 0,
    nodeId,
  };
}

function distTiles(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** 위치에서 가장 가까운 그 종류 노드 */
export function nearestNodeOfKind(nodes: ResourceNode[], kind: ResourceNodeKind, from: Pt): ResourceNode | null {
  let best: ResourceNode | null = null;
  let bestD = Infinity;
  for (const n of nodes) {
    if (n.kind !== kind) continue;
    const d = distTiles(n.x + 0.5, n.y + 0.5, from.x, from.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/**
 * 새 게임의 자원 보관함 상태 — 일꾼 1명(목재)이 보관함 앞에서 출발한다. 채취 탭에서 돈을 내고 일꾼을 더 생산할 수 있다.
 * Phase 14 — `nodes` 를 주면 가장 가까운 나무 노드에 배치(nodeId)된 채로 시작한다.
 */
export function createInitialGather(start: Pt = { x: 14.5, y: 15.5 }, nodes: ResourceNode[] = []): GatherState {
  const first = nearestNodeOfKind(nodes, 'tree', start);
  return {
    store: emptyStore(),
    gatherSpeedLv: 1,
    carryLv: 1,
    warehouseLv: 1,
    workers: [makeWorker(1, 'wood', start.x, start.y, first ? first.id : null)],
    nextWorkerNo: 2,
    totalGathered: emptyStore(),
  };
}

const clampLv = (lv: number) => Math.min(MAX_GATHER_LEVEL, Math.max(1, Math.round(lv)));

/** 자원 보관함 최대 용량 */
export function warehouseCap(g: Pick<GatherState, 'warehouseLv'>): number {
  return WAREHOUSE_CAPS[clampLv(g.warehouseLv) - 1];
}

/** 섬에 지어진 자원 보관소(warehouse) 건물 목록 — 시작 보관함 포함 */
export function depotBuildings(state: Pick<IslandState, 'buildings'>): Building[] {
  return state.buildings.filter((b) => b.kind === 'warehouse');
}

/** 추가 보관소 보너스 — 보관소가 n곳이면 (n-1) × 100칸 */
export function depotCapacityBonus(state: Pick<IslandState, 'buildings'>): number {
  return Math.max(0, depotBuildings(state).length - 1) * DEPOT_CAP_BONUS;
}

/** Phase 14 — 공유 자원 보관함 최대 용량: 기본(보관함 확장 Lv) + 추가 보관소 1곳당 +100칸 */
export function totalWarehouseCap(state: Pick<IslandState, 'buildings' | 'gather'>): number {
  return warehouseCap(state.gather) + depotCapacityBonus(state);
}

/** 한 번 왕복에 나르는 양 */
export function carryCap(g: Pick<GatherState, 'carryLv'>): number {
  return CARRY_CAPS[clampLv(g.carryLv) - 1];
}

/** 노드에서 캐는 시간 (게임 분) */
export function gatherMinutes(g: Pick<GatherState, 'gatherSpeedLv'>): number {
  return GATHER_MINUTES[clampLv(g.gatherSpeedLv) - 1];
}

/** 보관함에 쌓인 총량 */
export function totalStored(g: Pick<GatherState, 'store'>): number {
  return RESOURCE_ORDER.reduce((sum, k) => sum + (g.store[k] ?? 0), 0);
}

/** 남은 보관 공간 */
export function freeSpace(g: GatherState): number {
  return Math.max(0, warehouseCap(g) - totalStored(g));
}

/** Phase 14 — 남은 공유 보관 공간 (추가 보관소 용량 합산) */
export function freeSpaceIn(state: Pick<IslandState, 'buildings' | 'gather'>): number {
  return Math.max(0, totalWarehouseCap(state) - totalStored(state.gather));
}

/** 지금 자원 종류별로 몇 명의 일꾼이 집중하는지 */
export function workersByFocus(g: Pick<GatherState, 'workers'>): Record<ResourceKind6, number> {
  const out = emptyStore();
  for (const w of g.workers) out[w.focus] = (out[w.focus] ?? 0) + 1;
  return out;
}

/** Phase 14 — 노드별 배치된 일꾼 수 */
export function workersByNode(g: Pick<GatherState, 'workers'>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const w of g.workers) {
    if (!w.nodeId) continue;
    out[w.nodeId] = (out[w.nodeId] ?? 0) + 1;
  }
  return out;
}

/** 노드 하나에 배치된 일꾼 수 */
export function workerCountAtNode(g: Pick<GatherState, 'workers'>, nodeId: string): number {
  let n = 0;
  for (const w of g.workers) if (w.nodeId === nodeId) n += 1;
  return n;
}

/** 유휴 일꾼 (배치된 노드가 없는 일꾼) */
export function idleWorkers(g: Pick<GatherState, 'workers'>): GatherWorker[] {
  return g.workers.filter((w) => !w.nodeId);
}

/** 다음 일꾼 증원 비용 — 최대면 null */
export function workerHireCost(workerCount: number): number | null {
  if (workerCount >= MAX_WORKERS) return null;
  if (workerCount < START_WORKERS) return 0;
  return WORKER_HIRE_COSTS[Math.min(WORKER_HIRE_COSTS.length - 1, workerCount - START_WORKERS)];
}

/** 업그레이드 다음 단계 비용 — 만렙이면 null */
export function upgradeCostFor(g: GatherState, which: UpgradeKey): number | null {
  const lv = upgradeLevel(g, which);
  if (lv >= MAX_GATHER_LEVEL) return null;
  return GATHER_UPGRADE_COSTS[which][clampLv(lv) - 1];
}

/* ---------- 경로 · 이동 ---------- */

function nodeOf(state: IslandState, nodeId: string | null): ResourceNode | undefined {
  if (!nodeId) return undefined;
  return state.nodes.find((n) => n.id === nodeId);
}

/** 텃밭 건물 목록 — 텃밭은 자원 노드가 아니라 건설해서 짓는 건물이다 */
export function vegetableGardens(state: Pick<IslandState, 'buildings'>): Building[] {
  return state.buildings.filter((b) => b.kind === 'vegetable-garden');
}

/** 낚시터 건물 목록 — 낚시터도 자원 노드가 아니라 해안에 짓는 건물이다 */
export function fishingSpots(state: Pick<IslandState, 'buildings'>): Building[] {
  return state.buildings.filter((b) => b.kind === 'fishing-spot');
}

/** 건물에서 캐는 자원 — 텃밭=채소, 낚시터=물고기 */
const BUILDING_RESOURCE: Partial<Record<Building['kind'], ResourceKind6>> = {
  'vegetable-garden': 'veggie',
  'fishing-spot': 'fish',
};

function nearestWorkBuilding(state: IslandState, resource: ResourceKind6, from: Pt): Building | null {
  let best: Building | null = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (BUILDING_RESOURCE[b.kind] !== resource) continue;
    const d = distTiles(b.x + b.w / 2, b.y + b.h / 2, from.x, from.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** 일꾼 작업 대상 — 자원 노드 또는 텃밭 건물 */
interface GatherTarget {
  id: string;
  resource: ResourceKind6;
  node?: ResourceNode;
  building?: Building;
}

function targetOf(state: IslandState, targetId: string | null): GatherTarget | undefined {
  if (!targetId) return undefined;
  const node = nodeOf(state, targetId);
  if (node) return { id: node.id, resource: NODE_KIND_RESOURCE[node.kind], node };
  const building = state.buildings.find((b) => b.id === targetId && BUILDING_RESOURCE[b.kind]);
  if (building) return { id: building.id, resource: BUILDING_RESOURCE[building.kind]!, building };
  return undefined;
}

function targetStandTile(state: IslandState, target: GatherTarget): TileXY {
  return target.building ? findEntranceTile(state, target.building) : nodeStandTile(state, target.node!);
}

/** 노드 옆에 설 수 있는 타일 — 아래 → 좌우 → 위 순서로 걸을 수 있는 곳 */
export function nodeStandTile(state: IslandState, node: ResourceNode): TileXY {
  const cands: TileXY[] = [
    { x: node.x, y: node.y + 1 },
    { x: node.x - 1, y: node.y },
    { x: node.x + 1, y: node.y },
    { x: node.x, y: node.y - 1 },
  ];
  for (const t of cands) {
    if (t.x < 0 || t.y < 0 || t.x >= state.island.width || t.y >= state.island.height) continue;
    if (state.island.tiles[t.y][t.x] === 'water') continue;
    if (state.buildings.some((b) => t.x >= b.x && t.x < b.x + b.w && t.y >= b.y && t.y < b.y + b.h && !(b.kind === 'stone-path' || b.kind === 'dock' || b.kind === 'bridge' || b.kind === 'shuttle-stop'))) continue;
    if (state.nodes.some((n) => n.x === t.x && n.y === t.y)) continue;
    return t;
  }
  return { x: node.x, y: node.y };
}

export interface DepotEntrance {
  building: Building;
  tile: TileXY;
}

/** 모든 자원 보관소의 입구 타일 목록 (건물 순서) */
export function depotEntrances(state: Pick<IslandState, 'island' | 'buildings' | 'nodes'>): DepotEntrance[] {
  const out: DepotEntrance[] = [];
  for (const b of state.buildings) {
    if (b.kind !== 'warehouse') continue;
    out.push({ building: b, tile: findEntranceTile(state, b) });
  }
  return out;
}

export interface NearestDepot {
  /** 가장 가까운 보관소 건물 — 보관소가 없으면 null */
  building: Building | null;
  /** 그 보관소 입구 타일 */
  tile: TileXY;
  /** 입구까지의 거리 (타일 단위 유클리드) */
  dist: number;
}

/** 위치에서 가장 가까운 자원 보관소 — 모든 warehouse 중 최단 거리 */
export function nearestDepotFrom(entrances: DepotEntrance[], from: Pt, fallback: TileXY): NearestDepot {
  let best: Building | null = null;
  let bestTile = fallback;
  let bestD = Infinity;
  for (const e of entrances) {
    const d = distTiles(e.tile.x + 0.5, e.tile.y + 0.5, from.x, from.y);
    if (d < bestD) {
      bestD = d;
      best = e.building;
      bestTile = e.tile;
    }
  }
  return { building: best, tile: bestTile, dist: best ? bestD : 0 };
}

/** 위치에서 가장 가까운 자원 보관소 (입구 타일 기준) */
export function nearestDepot(state: IslandState, from: Pt): NearestDepot {
  const fallback = { x: Math.floor(state.island.width / 2), y: Math.floor(state.island.height / 2) };
  return nearestDepotFrom(depotEntrances(state), from, fallback);
}

/** 보관소 입구 타일 (첫 번째 보관소 기준 — 옛 호출 호환) */
export function warehouseStandTile(state: IslandState): TileXY {
  const list = depotEntrances(state);
  if (list.length === 0) return { x: Math.floor(state.island.width / 2), y: Math.floor(state.island.height / 2) };
  return list[0].tile;
}

export interface NodeDepotInfo {
  /** 가장 가까운 보관소 건물 id — 보관소가 없으면 null */
  depotId: string | null;
  /** 가장 가까운 보관소 입구까지 거리 (타일 수 — 정수 반올림) */
  tiles: number;
  /** 왕복 이동 시간 (게임 분 — 소수 첫째 자리 반올림) */
  roundTripMinutes: number;
  /** 일꾼 1명당 예상 분당 수확량 (개/게임분) */
  perWorkerPerMinute: number;
  /** 지금 배치된 일꾼 n명 전체의 예상 분당 수확량 */
  totalPerMinute: number;
  /** 보관소 개수 */
  depots: number;
}

/**
 * 노드의 가장 가까운 보관소까지 거리 · 왕복 시간 · 예상 분당 수확량 (노드 시트 표시용).
 * 노드 옆에 설 타일에서 보관소 입구 타일까지의 거리를 쓴다 (일꾼은 실제 경로로 걷는다).
 */
export function nodeDepotInfo(state: IslandState, node: ResourceNode): NodeDepotInfo {
  const stand = nodeStandTile(state, node);
  const entrances = depotEntrances(state);
  const fallback = { x: Math.floor(state.island.width / 2), y: Math.floor(state.island.height / 2) };
  const near = nearestDepotFrom(entrances, { x: stand.x + 0.5, y: stand.y + 0.5 }, fallback);
  const exact = near.dist;
  const tiles = Math.max(0, Math.round(exact));
  const travel = (2 * exact) / WORKER_SPEED;
  const cycle = gatherMinutes(state.gather) + travel;
  const perWorker = cycle > 0 ? carryCap(state.gather) / cycle : 0;
  const assigned = workerCountAtNode(state.gather, node.id);
  const round1 = (v: number) => Math.round(v * 10) / 10;
  return {
    depotId: near.building ? near.building.id : null,
    tiles,
    roundTripMinutes: round1(travel),
    perWorkerPerMinute: Math.round(perWorker * 100) / 100,
    totalPerMinute: Math.round(perWorker * assigned * 100) / 100,
    depots: entrances.length,
  };
}

function routeTo(state: IslandState, from: Pt, goal: TileXY): Pt[] {
  return findRoute(state, from, goal);
}

function moveAlongRoute(w: GatherWorker, route: Pt[], dist: number): boolean {
  let budget = dist;
  let idx = w.wp;
  while (budget > 1e-9) {
    const target = route[idx];
    if (!target) return true;
    w.tx = target.x;
    w.ty = target.y;
    const dx = target.x - w.gx;
    const dy = target.y - w.gy;
    const d = Math.hypot(dx, dy);
    if (d <= budget || d < 1e-6) {
      w.gx = target.x;
      w.gy = target.y;
      budget -= d;
      idx += 1;
      if (idx >= route.length) {
        w.wp = idx;
        return true;
      }
    } else {
      w.gx += (dx / d) * budget;
      w.gy += (dy / d) * budget;
      budget = 0;
    }
  }
  w.wp = idx;
  return idx >= route.length;
}

function cloneWorker(w: GatherWorker): GatherWorker {
  return { ...w, route: w.route.map((p) => ({ ...p })) };
}

/* ---------- 1게임분 진행 ---------- */

/**
 * 일꾼들을 1게임분 움직인다 — 변화가 없으면 같은 상태 참조를 돌려준다.
 *  - 노드(`nodeId`)에 배치된 일꾼: 노드로 걸어가 캐고(무한 · 고갈 없음) → 가장 가까운 보관소로 납품 → 같은 노드로 복귀
 *  - 유휴(idle) 일꾼: 가장 가까운 보관소 입구에서 기다린다
 *  - 자원을 실은 채 유휴가 되면 보관소에 내려놓은 뒤 기다린다
 */
export function advanceGather(state: IslandState, _minute: number): IslandState {
  const g = state.gather;
  if (!g || !Array.isArray(g.workers)) return state;
  const cap = totalWarehouseCap(state);
  const carryMax = carryCap(g);
  const gatherMins = gatherMinutes(g);
  const entrances = depotEntrances(state);
  const fallback = { x: Math.floor(state.island.width / 2), y: Math.floor(state.island.height / 2) };

  let store = g.store;
  let storeChanged = false;
  let total = g.totalGathered;
  let totalChanged = false;
  let workers: GatherWorker[] | null = null;
  let coinDelta = 0;

  for (let i = 0; i < g.workers.length; i += 1) {
    const orig = g.workers[i];
    let ww: GatherWorker | null = null;
    const touch = (): GatherWorker => {
      if (!ww) {
        if (!workers) workers = g.workers.map(cloneWorker);
        ww = workers[i];
      }
      return ww;
    };

    const depositNow = () => {
      const w = touch();
      // 텃밭 수확물은 자원이 아니라 골드로 쌓인다 — 보관함에 넣지 않고 바로 코인으로 바꾼다
      if (w.carry > 0 && w.carryKind === 'veggie') {
        coinDelta += w.carry * RESOURCE_INFO.veggie.price;
        if (!totalChanged) {
          total = { ...total };
          totalChanged = true;
        }
        total.veggie += w.carry;
        w.carry = 0;
      }
      const space = Math.max(0, cap - totalStored({ store }));
      if (space > 0 && w.carry > 0 && w.carryKind) {
        const deposit = Math.min(w.carry, space);
        if (!storeChanged) {
          store = { ...store };
          storeChanged = true;
        }
        store[w.carryKind] += deposit;
        if (!totalChanged) {
          total = { ...total };
          totalChanged = true;
        }
        total[w.carryKind] += deposit;
        w.carry -= deposit;
      }
      if (w.carry <= 0) {
        w.carry = 0;
        w.carryKind = null;
        if (w.nodeId && targetOf(state, w.nodeId)) {
          // 자기 담당 노드로 되돌아간다 (무한 반복)
          w.phase = 'toNode';
        } else {
          w.nodeId = null;
          w.phase = 'idle';
        }
        w.route = [];
        w.wp = 0;
        w.timer = 0;
      }
    };

    if (orig.phase === 'deposit') {
      // 보관함이 없으면 반납할 곳이 없다 — 자원을 든 채 기다린다 (섬 중앙 같은 곳에 몰래 넣지 않음)
      if (entrances.length === 0) continue;
      depositNow();
      continue;
    }

    if (orig.phase === 'idle') {
      if (entrances.length === 0) continue; // 반납 지점 없음 — 제자리 대기
      if (orig.carry > 0 && orig.carryKind) {
        const w = touch();
        const dep = nearestDepotFrom(entrances, { x: w.gx, y: w.gy }, fallback);
        w.phase = 'toWarehouse';
        w.route = routeTo(state, { x: w.gx, y: w.gy }, dep.tile);
        w.wp = 0;
        w.tx = dep.tile.x + 0.5;
        w.ty = dep.tile.y + 0.5;
        if (w.route.length === 0) {
          w.phase = 'deposit';
          depositNow();
        }
        continue;
      }
      const dep = nearestDepotFrom(entrances, { x: orig.gx, y: orig.gy }, fallback);
      const gx = dep.tile.x + 0.5;
      const gy = dep.tile.y + 0.5;
      const there = Math.hypot(orig.gx - gx, orig.gy - gy) < 0.08;
      if (there) {
        if (orig.route.length > 0) {
          const w = touch();
          w.route = [];
          w.wp = 0;
          w.gx = gx;
          w.gy = gy;
          w.tx = gx;
          w.ty = gy;
        }
        continue;
      }
      const w = touch();
      if (w.route.length === 0 || w.wp >= w.route.length) {
        w.route = routeTo(state, { x: w.gx, y: w.gy }, dep.tile);
        w.wp = 0;
      }
      w.tx = gx;
      w.ty = gy;
      if (w.route.length === 0 || moveAlongRoute(w, w.route, WORKER_SPEED)) {
        w.gx = gx;
        w.gy = gy;
        w.tx = gx;
        w.ty = gy;
        w.route = [];
        w.wp = 0;
      }
      continue;
    }

    if (orig.phase === 'toNode') {
      const target = targetOf(state, orig.nodeId);
      if (!target) {
        const w = touch();
        w.nodeId = null;
        w.phase = 'idle';
        w.route = [];
        w.wp = 0;
        continue;
      }
      const w = touch();
      if (w.route.length === 0 || w.wp >= w.route.length) {
        w.route = routeTo(state, { x: w.gx, y: w.gy }, targetStandTile(state, target));
        w.wp = 0;
      }
      const done = w.route.length === 0 || moveAlongRoute(w, w.route, WORKER_SPEED);
      if (done) {
        w.phase = 'gather';
        // 직업 보너스 — 맞는 자원이면 채취 시간 절반 (최소 1게임분) · 운반량 +1
        w.timer = jobBonus(w) ? Math.max(1, Math.ceil(gatherMins / 2)) : gatherMins;
        w.tx = w.gx;
        w.ty = w.gy;
        w.route = [];
        w.wp = 0;
      }
    } else if (orig.phase === 'gather') {
      const target = targetOf(state, orig.nodeId);
      if (!target) {
        const w = touch();
        w.nodeId = null;
        w.phase = 'idle';
        w.route = [];
        w.wp = 0;
        continue;
      }
      // 노드는 절대 고갈되지 않는다 — 캐는 시간이 끝나면 무한히 다시 실어 나른다
      if (orig.timer - 1 > 0) {
        const w = touch();
        w.timer = orig.timer - 1;
        continue;
      }
      const w = touch();
      w.timer = 0;
      w.carryKind = target.resource;
      w.focus = target.resource;
      w.carry = carryMax + (jobBonus(w) ? 1 : 0);
      w.phase = 'toWarehouse';
      if (entrances.length === 0) {
        // 보관함이 없으면 캐온 자원을 든 채 노드 옆에서 기다린다
        w.route = [];
        w.wp = 0;
        w.tx = w.gx;
        w.ty = w.gy;
      } else {
        // 가장 가까운 자원 보관함 입구로 가서 반납한다
        const dep = nearestDepotFrom(entrances, { x: w.gx, y: w.gy }, fallback);
        w.route = routeTo(state, { x: w.gx, y: w.gy }, dep.tile);
        w.wp = 0;
        w.tx = dep.tile.x + 0.5;
        w.ty = dep.tile.y + 0.5;
        if (w.route.length === 0) w.phase = 'deposit';
      }
    } else if (orig.phase === 'toWarehouse') {
      if (entrances.length === 0) continue; // 보관함이 지어질 때까지 자원을 들고 대기
      const w = touch();
      if (w.route.length === 0) {
        const dep = nearestDepotFrom(entrances, { x: w.gx, y: w.gy }, fallback);
        w.route = routeTo(state, { x: w.gx, y: w.gy }, dep.tile);
        w.wp = 0;
        w.tx = dep.tile.x + 0.5;
        w.ty = dep.tile.y + 0.5;
        if (w.route.length === 0) w.phase = 'deposit';
      }
      if (w.phase === 'toWarehouse') {
        const done = moveAlongRoute(w, w.route, WORKER_SPEED);
        if (done) {
          w.phase = 'deposit';
          w.tx = w.gx;
          w.ty = w.gy;
        }
      }
    }

    const cur = ww ?? orig;
    if (cur.phase === 'deposit' && entrances.length > 0) depositNow();
  }

  if (!workers) return state;
  const funded = coinDelta > 0 ? applyResourceDelta(state, { coin: coinDelta }) : state;
  return {
    ...funded,
    gather: {
      ...g,
      store,
      totalGathered: total,
      workers,
    },
  };
}

/* ---------- 시장 판매 · 식자재/자재 전환 ---------- */

export interface SellResult {
  ok: boolean;
  state: IslandState;
  resource: ResourceKind6;
  qty: number;
  coin: number;
  reason?: 'empty';
}

/** 보관함의 자원을 시장에 판매 (qty = 개수 또는 'all') */
export function sellResource(state: IslandState, resource: ResourceKind6, qty: number | 'all'): SellResult {
  const g = state.gather;
  const have = g.store[resource] ?? 0;
  const n = qty === 'all' ? have : Math.max(0, Math.min(have, Math.floor(qty)));
  if (n <= 0) return { ok: false, state, resource, qty: 0, coin: 0, reason: 'empty' };
  const coin = n * RESOURCE_INFO[resource].price;
  const funded = applyResourceDelta(state, { coin });
  const next: IslandState = {
    ...funded,
    gather: {
      ...g,
      store: { ...g.store, [resource]: have - n },
    },
  };
  return { ok: true, state: next, resource, qty: n, coin };
}

export interface ConvertIngredientResult {
  ok: boolean;
  state: IslandState;
  resource: ResourceKind6;
  qty: number;
  grade?: IngredientGrade;
  shopId?: string;
  reason?: 'invalid' | 'empty' | 'capacity';
}

/** 식자재를 받을 가게 — 테이크아웃 카페 우선, 그다음 식자재를 쓰는 가게 중 자리가 있는 곳 */
export function findIngredientTarget(state: IslandState): Building | null {
  const shops = state.buildings.filter((b) => isShopKind(b.kind));
  const ordered = [...shops.filter((b) => b.kind === 'takeout-cafe'), ...shops.filter((b) => b.kind !== 'takeout-cafe')];
  for (const shop of ordered) {
    const lots = state.inventory.shops[shop.id]?.lots ?? [];
    const total = lots.reduce((sum, lot) => sum + lot.qty, 0);
    if (total < stockCapacityFor()) return shop;
  }
  return null;
}

/** 채소/물고기 3개 → 식자재 1칸 (채소 → 기본 · 물고기 → 로컬) */
export function convertIngredient(state: IslandState, resource: ResourceKind6): ConvertIngredientResult {
  const grade = CONVERT_INGREDIENT_GRADE[resource];
  if (!grade) return { ok: false, state, resource, qty: 0, reason: 'invalid' };
  const g = state.gather;
  const have = g.store[resource] ?? 0;
  if (have < CONVERT_INGREDIENT_COST) return { ok: false, state, resource, qty: 0, reason: 'empty' };
  const target = findIngredientTarget(state);
  if (!target) return { ok: false, state, resource, qty: 0, reason: 'capacity' };

  const shopStock = state.inventory.shops[target.id]?.lots ?? [];
  const lots = shopStock.map((lot) => ({ ...lot }));
  const existing = lots.find((lot) => lot.grade === grade && lot.freshDaysLeft === null);
  if (existing) {
    existing.qty += 1;
  } else {
    const used = new Set(lots.map((lot) => lot.id));
    let n = 1;
    while (used.has(`lot-conv-${grade}-${n}`)) n += 1;
    lots.push({ id: `lot-conv-${grade}-${n}`, grade, qty: 1, freshDaysLeft: null });
  }
  const next: IslandState = {
    ...state,
    gather: { ...g, store: { ...g.store, [resource]: have - CONVERT_INGREDIENT_COST } },
    inventory: { shops: { ...state.inventory.shops, [target.id]: { lots } } },
  };
  return { ok: true, state: next, resource, qty: CONVERT_INGREDIENT_COST, grade, shopId: target.id };
}

export interface ConvertMaterialResult {
  ok: boolean;
  state: IslandState;
  resource: ResourceKind6;
  qty: number;
  material?: 'wood' | 'stone' | 'steel';
  reason?: 'invalid' | 'empty';
}

/** 목재/돌/철광석 → 건설 자재 1:1 (철광석 → 강철). 보유한 만큼 전부 */
export function convertMaterial(state: IslandState, resource: ResourceKind6): ConvertMaterialResult {
  const key = CONVERT_MATERIAL_KEY[resource];
  if (!key) return { ok: false, state, resource, qty: 0, reason: 'invalid' };
  const g = state.gather;
  const have = g.store[resource] ?? 0;
  if (have <= 0) return { ok: false, state, resource, qty: 0, reason: 'empty' };
  const funded = applyResourceDelta(state, { [key]: have });
  const next: IslandState = {
    ...funded,
    gather: { ...g, store: { ...g.store, [resource]: 0 } },
  };
  return { ok: true, state: next, resource, qty: have, material: key };
}

/* ---------- 업그레이드 · 일꾼 증원 · 노드별 배치 (Phase 14) ---------- */

export interface UpgradeResult {
  ok: boolean;
  state: IslandState;
  which: UpgradeKey;
  level?: number;
  cost?: number;
  reason?: 'max' | 'coin';
}

/** 도구 강화 · 운반량 확장 · 보관함 확장 (+ 가게·마케팅·배 강화 7종) */
export function upgradeGather(state: IslandState, which: UpgradeKey): UpgradeResult {
  const g = state.gather;
  const cost = upgradeCostFor(g, which);
  if (cost === null) return { ok: false, state, which, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, which, cost, reason: 'coin' };
  const funded = applyResourceDelta(state, { coin: -cost });
  const field = UPGRADE_FIELD[which];
  const nextGather: GatherState = { ...g, [field]: upgradeLevel(g, which) + 1 };
  const level = upgradeLevel(nextGather, which);
  return { ok: true, state: { ...funded, gather: nextGather }, which, level, cost };
}

export interface AssignResult {
  ok: boolean;
  state: IslandState;
  nodeId: string;
  workerId?: string;
  cost?: number;
  reason?: 'missing' | 'no-idle' | 'max' | 'coin' | 'none';
}

function startWorking(w: GatherWorker, node: ResourceNode): GatherWorker {
  return startWorkingAt(w, node.id, NODE_KIND_RESOURCE[node.kind]);
}

function startWorkingAt(w: GatherWorker, targetId: string, focus: ResourceKind6): GatherWorker {
  if (w.carry > 0) {
    // 아직 나를 자원이 있으면 먼저 납품한 뒤 새 작업지로 간다
    return { ...w, nodeId: targetId, focus };
  }
  return { ...w, nodeId: targetId, focus, phase: 'toNode', route: [], wp: 0, timer: 0 };
}

/** 유휴 일꾼 한 명을 이 노드에 배치 (없으면 reason 'no-idle') */
export function assignWorkerToNode(state: IslandState, nodeId: string): AssignResult {
  const target = targetOf(state, nodeId);
  if (!target) return { ok: false, state, nodeId, reason: 'missing' };
  const g = state.gather;
  const idx = g.workers.findIndex((w) => !w.nodeId);
  if (idx < 0) return { ok: false, state, nodeId, reason: 'no-idle' };
  const workers = g.workers.map((w, i) => (i === idx ? startWorkingAt(w, target.id, target.resource) : w));
  return {
    ok: true,
    state: { ...state, gather: { ...g, workers } },
    nodeId,
    workerId: workers[idx].id,
  };
}

/** 일꾼 한 명을 지정한 노드로 옮긴다 */
export function moveWorkerToNode(state: IslandState, workerId: string, nodeId: string): AssignResult {
  const target = targetOf(state, nodeId);
  if (!target) return { ok: false, state, nodeId, reason: 'missing' };
  const g = state.gather;
  const idx = g.workers.findIndex((w) => w.id === workerId);
  if (idx < 0) return { ok: false, state, nodeId, reason: 'missing' };
  const workers = g.workers.map((w, i) => (i === idx ? startWorkingAt(w, target.id, target.resource) : w));
  return { ok: true, state: { ...state, gather: { ...g, workers } }, nodeId, workerId };
}

/** 다른 노드에서 일꾼 1명을 데려와 이 노드에 배치 — 일꾼이 많은 노드 우선 · 같으면 이 노드에서 가까운 노드 */
export function transferWorkerToNode(state: IslandState, nodeId: string): AssignResult {
  const target = targetOf(state, nodeId);
  if (!target) return { ok: false, state, nodeId, reason: 'missing' };
  const node = target.node ?? { x: target.building!.x, y: target.building!.y };
  const g = state.gather;
  const counts = workersByNode(g);
  let fromNode: string | null = null;
  let most = 0;
  let bestDist = Infinity;
  for (const [id, count] of Object.entries(counts)) {
    if (id === nodeId) continue;
    const otherTarget = targetOf(state, id);
    if (!otherTarget) continue;
    const other = otherTarget.node ?? { x: otherTarget.building!.x, y: otherTarget.building!.y };
    const d = distTiles(other.x + 0.5, other.y + 0.5, node.x + 0.5, node.y + 0.5);
    if (count > most || (count === most && d < bestDist)) {
      most = count;
      bestDist = d;
      fromNode = id;
    }
  }
  if (!fromNode) return { ok: false, state, nodeId, reason: 'none' };
  const candidates = g.workers.filter((w) => w.nodeId === fromNode);
  const pick = candidates.find((w) => w.carry <= 0) ?? candidates[candidates.length - 1];
  if (!pick) return { ok: false, state, nodeId, reason: 'none' };
  const workers = g.workers.map((w) => (w.id === pick.id ? startWorkingAt(w, target.id, target.resource) : w));
  return { ok: true, state: { ...state, gather: { ...g, workers } }, nodeId, workerId: pick.id };
}

/** 이 노드에서 일꾼 1명 빼기 (유휴로 — 가장 가까운 보관소에서 대기) */
export function removeWorkerFromNode(state: IslandState, nodeId: string): AssignResult {
  const g = state.gather;
  const atNode = g.workers.filter((w) => w.nodeId === nodeId);
  if (atNode.length === 0) return { ok: false, state, nodeId, reason: 'none' };
  const pick = atNode.find((w) => w.carry <= 0 && w.phase !== 'toWarehouse') ?? atNode[atNode.length - 1];
  const workers = g.workers.map((w) =>
    w.id === pick.id
      ? {
          ...w,
          nodeId: null,
          phase: (w.carry > 0 ? 'toWarehouse' : 'idle') as GatherWorker['phase'],
          route: [],
          wp: 0,
          timer: 0,
        }
      : w,
  );
  return { ok: true, state: { ...state, gather: { ...g, workers } }, nodeId, workerId: pick.id };
}

/** 일꾼 한 명 배치 해제 */
export function unassignWorker(state: IslandState, workerId: string): AssignResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, nodeId: '', reason: 'missing' };
  const workers = g.workers.map((w) =>
    w.id === workerId
      ? {
          ...w,
          nodeId: null,
          phase: (w.carry > 0 ? 'toWarehouse' : 'idle') as GatherWorker['phase'],
          route: [],
          wp: 0,
          timer: 0,
        }
      : w,
  );
  return { ok: true, state: { ...state, gather: { ...g, workers } }, nodeId: cur.nodeId ?? '', workerId };
}

export interface HireWorkerResult {
  ok: boolean;
  state: IslandState;
  workerId?: string;
  cost?: number;
  reason?: 'max' | 'coin';
}

/**
 * 일꾼 증원 — `nodeId` 를 주면 그 노드에 바로 배치, 없으면 지금 가장 적게 맡은 자원의
 * 가장 가까운 노드에 배치한다 (노드가 없으면 유휴). 새 일꾼은 그 노드에서 가장 가까운 보관소 입구에서 출발.
 */
export function hireWorker(state: IslandState, nodeId?: string | null): HireWorkerResult {
  const g = state.gather;
  const cost = workerHireCost(g.workers.length);
  if (cost === null) return { ok: false, state, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, cost, reason: 'coin' };
  let target: GatherTarget | undefined;
  if (nodeId) {
    target = targetOf(state, nodeId);
    if (!target) return { ok: false, state, cost, reason: 'max' };
  } else {
    const counts = workersByFocus(g);
    let focus: ResourceKind6 = 'wood';
    let least = Infinity;
    for (const k of RESOURCE_ORDER) {
      if ((k === 'veggie' || k === 'fish') && !nearestWorkBuilding(state, k, { x: state.island.width / 2, y: state.island.height / 2 })) continue;
      if ((counts[k] ?? 0) < least) {
        least = counts[k] ?? 0;
        focus = k;
      }
    }
    const center = { x: state.island.width / 2, y: state.island.height / 2 };
    if (focus === 'veggie' || focus === 'fish') {
      const building = nearestWorkBuilding(state, focus, center);
      if (building) target = { id: building.id, resource: focus, building };
    } else {
      const node = nearestNodeOfKind(state.nodes, RESOURCE_NODE_KIND[focus], center);
      if (node) target = { id: node.id, resource: focus, node };
    }
  }
  const from = target
    ? target.building
      ? { x: target.building.x + target.building.w / 2, y: target.building.y + target.building.h / 2 }
      : { x: target.node!.x + 0.5, y: target.node!.y + 0.5 }
    : { x: state.island.width / 2, y: state.island.height / 2 };
  const wh = nearestDepot(state, from).tile;
  const startPt = { x: wh.x + 0.5, y: wh.y + 0.5 };
  const no = Math.max(g.nextWorkerNo, g.workers.length + 1);
  const worker = makeWorker(no, target ? target.resource : 'wood', startPt.x, startPt.y, target ? target.id : null);
  const funded = applyResourceDelta(state, { coin: -cost });
  return {
    ok: true,
    state: { ...funded, gather: { ...g, workers: [...g.workers, worker], nextWorkerNo: no + 1 } },
    workerId: worker.id,
    cost,
  };
}

export interface FocusResult {
  ok: boolean;
  state: IslandState;
  focus?: ResourceKind6;
  workerId?: string;
  nodeId?: string;
  reason?: 'missing' | 'no-node';
}

/** v2.1.50 — 일꾼 직업 (맞는 자원 채취 보너스: 채취 시간 절반 · 운반량 +1) */
export const WORKER_JOBS = [
  { id: 'lumberjack', name: '나무꾼', emoji: '🪓', resources: ['wood'] },
  { id: 'fisher', name: '어부', emoji: '🎣', resources: ['fish'] },
  { id: 'gatherer', name: '채집가', emoji: '🧺', resources: ['veggie'] },
  { id: 'miner', name: '광부', emoji: '⛏️', resources: ['stone', 'iron', 'gold'] },
] as const;
export type WorkerJob = (typeof WORKER_JOBS)[number]['id'];
export function jobBonus(w: Pick<GatherWorker, 'job' | 'focus'>): boolean {
  const job = WORKER_JOBS.find((j) => j.id === w.job);
  return !!job && (job.resources as readonly string[]).includes(w.focus);
}
export function setWorkerJob(state: IslandState, workerId: string, job: WorkerJob): FocusResult {
  const g = state.gather;
  const idx = g.workers.findIndex((w) => w.id === workerId);
  if (idx < 0) return { ok: false, state, reason: 'missing' };
  const workers = g.workers.map((w, i) => (i === idx ? { ...w, job } : w));
  return { ok: true, state: { ...state, gather: { ...g, workers } }, focus: g.workers[idx].focus };
}

/** 일꾼 한 명의 담당 자원을 바꾼다 — 그 자원에서 가장 가까운 노드로 고정 배치 (채취 패널 '캘 자원 지정') */
export function setWorkerFocus(state: IslandState, workerId: string, focus: ResourceKind6): FocusResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, reason: 'missing' };
  // 텃밭(채소)·낚시터(물고기)는 자원 노드가 아니라 건설한 건물에서 일한다
  if (focus === 'veggie' || focus === 'fish') {
    const building = nearestWorkBuilding(state, focus, { x: cur.gx, y: cur.gy });
    if (!building) return { ok: false, state, focus, workerId, reason: 'no-node' };
    const workers = g.workers.map((w) => (w.id === workerId ? startWorkingAt(w, building.id, focus) : w));
    return { ok: true, state: { ...state, gather: { ...g, workers } }, focus, workerId, nodeId: building.id };
  }
  const node = nearestNodeOfKind(state.nodes, RESOURCE_NODE_KIND[focus], { x: cur.gx, y: cur.gy });
  if (!node) return { ok: false, state, focus, workerId, reason: 'no-node' };
  const workers = g.workers.map((w) => (w.id === workerId ? startWorking(w, node) : w));
  return { ok: true, state: { ...state, gather: { ...g, workers } }, focus, workerId, nodeId: node.id };
}

/** 일꾼 한 명을 담당 자원의 다음 자원 노드로 순환 (노드가 있는 자원까지 건너뛴다) */
export function cycleWorkerFocus(state: IslandState, workerId: string): FocusResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, reason: 'missing' };
  const startIdx = RESOURCE_ORDER.indexOf(cur.focus);
  for (let step = 1; step <= RESOURCE_ORDER.length; step += 1) {
    const next = RESOURCE_ORDER[(startIdx + step) % RESOURCE_ORDER.length];
    if (next === 'veggie' || next === 'fish'
      ? !!nearestWorkBuilding(state, next, { x: cur.gx, y: cur.gy })
      : nearestNodeOfKind(state.nodes, RESOURCE_NODE_KIND[next], { x: cur.gx, y: cur.gy })) {
      return setWorkerFocus(state, workerId, next);
    }
  }
  return { ok: false, state, reason: 'no-node' };
}
