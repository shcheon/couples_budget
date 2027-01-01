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
 *  - **노드 잔량 한정**: 자원 노드마다 100,000까지만 캘 수 있다 — 다 캐면 일꾼은 유휴가 된다.
 *  - **자원 보관소(Resource Depot) 다중 건설**: 건설 메뉴에서 추가로 지을 수 있고, 일꾼은 매번 지금 섬의 모든 보관소 중
 *    **가장 가까운 곳**으로 납품한다. 보관 용량은 공유 합산 — 기본 150칸 + 추가 보관소 1곳당 +100칸.
 *
 * 여기 있는 함수는 모두 순수 함수다 (원래 상태를 건드리지 않고 새 상태를 돌려준다).
 */
import { GAME_MINUTES_PER_REAL_SECOND } from './clock';
import { findEntranceTile, findRoute, type Pt, type TileXY } from './layout';
import { desiredWorkerFace, type Face } from './motion';
import { applyResourceDelta } from './resources';
import { UPGRADE_FIELD, upgradeLevel, type UpgradeKey } from './upgrades';
import type {
  Building,
  GatherState,
  GatherWorker,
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
  stone: { name: '돌', emoji: '🪨', price: 2, color: '#9a9a9a' },
  iron: { name: '철광석', emoji: '⛩️', price: 6, color: '#55585e' },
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
export const MAX_WORKERS = 50;
/** 자원 노드마다 캘 수 있는 수량 한정 */
export const NODE_CAPACITY = 100000;
/** 노드 잔량 — 옛 저장에 없으면 가득 찬 것으로 본다 */
export function nodeRemaining(node: ResourceNode): number {
  return Math.max(0, Math.min(NODE_CAPACITY, Math.round(node.remaining ?? NODE_CAPACITY)));
}
/** 자원 보관함 시작 용량 150칸 · 확장 Lv.1~5 */
export const WAREHOUSE_CAPS = [150, 250, 400, 600, 900] as const;
/** Phase 14 — 추가 자원 보관소 1곳마다 늘어나는 공유 보관 용량 (기본 150 + 추가 1곳당 +100칸) */
export const DEPOT_CAP_BONUS = 100;
/** 운반량 Lv.1~5 (한 번 왕복에 나르는 양) */
export const CARRY_CAPS = [5, 8, 11, 14, 17] as const;
/**
 * 도구 강화 Lv.1~5 — 노드에서 캐는 시간 (현실 초).
 * 2027-01-01 사용자 요청: "자원채취시간은 현실시간 10초 단위로 해줘. 그리고 강화하면 점점 빨라지게해주고"
 *  - 기본(Lv.1 = 강화 없음) = 현실 정확히 10초 — 자원 6종 모두 같은 10초
 *  - 강화할 때마다 10 → 8 → 6 → 4 → 2.5초로 점점 짧아진다 (최소 하한 2.5초)
 */
export const GATHER_SECONDS = [10, 8, 6, 4, 2.5] as const;
/**
 * 같은 값을 게임 분으로 — 현실 1초 = 게임 10분(10배속)이라 10초 = 100게임분.
 * 시뮬레이션(일꾼 timer)은 게임 분으로 흐르고, 화면 표시는 GATHER_SECONDS(현실 초)를 쓴다.
 */
export const GATHER_MINUTES: readonly number[] = GATHER_SECONDS.map(
  (sec) => Math.round(sec * GAME_MINUTES_PER_REAL_SECOND),
);
/** 최대 업그레이드 레벨 */
export const MAX_GATHER_LEVEL = 5;
/** 업그레이드 비용 — Lv.n → n+1 (인덱스 n-1) */
export const GATHER_UPGRADE_COSTS: Record<UpgradeKey, readonly number[]> = {
  speed: [150, 350, 700, 1400],
  carry: [180, 400, 800, 1600],
  workerSpeed: [150, 350, 700, 1400],
  shopSpeed: [300, 700, 1400, 2800],
  shopRevenue: [400, 900, 1800, 3600],
  marketing: [350, 800, 1600, 3200],
  boat: [500, 1100, 2200, 4400],
};
/** 일꾼 생산 비용 — 2번째부터 [250, 500, 1000, 2000, 3500, 5000] */
export const WORKER_HIRE_COSTS = [250, 500, 1000, 2000, 3500, 5000] as const;
/** 일꾼 이동 속도 (칸 / 게임 분) */
export const WORKER_SPEED = 0.8;
/** 인부 속도 강화 Lv.1~5 (칸 / 게임 분) */
export const WORKER_SPEEDS = [0.8, 1.0, 1.25, 1.55, 1.9] as const;
export function workerSpeed(g: Pick<GatherState, 'workerSpeedLv'>): number {
  return WORKER_SPEEDS[Math.min(5, Math.max(1, Math.round(g.workerSpeedLv ?? 1))) - 1];
}

/**
 * 일꾼 표시 위치 — 시뮬레이션은 1게임분 단위로 뛰므로, 그 사이(extraMinutes)만큼
 * 목적지 쪽으로 미리 당겨 그린다. 일꾼 그림과 머리 위 말풍선이 같은 좌표를 써야
 * 말풍선이 일꾼에 붙어 실시간으로 따라간다 (v2.1.54).
 */
export function workerVisualPos(worker: GatherWorker, extraMinutes: number, speed = WORKER_SPEED): { x: number; y: number } {
  const moving = worker.phase === 'toNode' || worker.phase === 'toWarehouse';
  if (!moving || extraMinutes <= 0) return { x: worker.gx, y: worker.gy };
  let budget = extraMinutes * speed;
  let x = worker.gx;
  let y = worker.gy;
  // 저장된 경로를 그대로 따라 미리 걷는다 — 자원 변경으로 경로가 비면 현재 위치에 머문다
  const targets = worker.route.length > 0 && worker.wp < worker.route.length
    ? worker.route.slice(worker.wp)
    : [{ x: worker.tx, y: worker.ty }];
  for (const target of targets) {
    const dx = target.x - x;
    const dy = target.y - y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;
    if (d <= budget) {
      x = target.x;
      y = target.y;
      budget -= d;
    } else {
      x += (dx / d) * budget;
      y += (dy / d) * budget;
      break;
    }
  }
  return { x, y };
}

/**
 * 일꾼 표시 위치·방향 캐시.
 * 시뮬레이션은 1게임분(현실 0.1초) 단위로 뛰고 `extraMinutes` 가 그 사이를 미리 당겨 그린다.
 * 예전에는 표시 위치를 `max(2.6, 속도×1.5)칸/초` 상한으로만 좁혀 따라갔는데,
 * 1초 = 게임 10분이 된 뒤로 일꾼은 실제 8칸/초로 걸어 목표가 표시를 앞질렀고,
 * 4칸 넘게 벌어질 때마다 목표로 스냅해 순간이동처럼 보였다.
 * 이제는 **짧은 시상수(35ms)의 지수 스무딩**으로 목표를 따라가 — 속도 상한이 없어 앞지르지 않고,
 * 모서리를 꺾어도 미끄러지듯 부드럽게 붙는다. 같은 프레임(clock)에 여러 번 불러도 한 번만 전진한다
 * (그림·말풍선·탭 판정·검증 데이터가 모두 이 값을 공유).
 *
 * 방향(face)도 여기서 함께 정한다 — 채취 중에는 담당 노드를 즉시 바라보고, 이동 중에는
 * 70ms 동안 같은 방향이 유지돼야 좌우를 바꿔 타일 모서리에서 깜빡이지 않는다.
 */
interface WorkerDisplay {
  x: number;
  y: number;
  clock: number;
  grid: string;
  face: Face;
  faceCand: Face | 0;
  faceSince: number;
}
const workerDisplay = new Map<string, WorkerDisplay>();
/** 표시 위치가 목표를 따라가는 시상수(초) — 8칸/초로 걷는 일꾼 뒤로 반 칸 안쪽만 남는다 */
const DISPLAY_TAU = 0.035;
/** 이동 중 좌우 방향을 확정하기까지 기다리는 시간(초) — 모서리에서 깜빡임 방지 */
const FACE_HOLD = 0.07;

export interface WorkerDisplayPoint {
  x: number;
  y: number;
  face: Face;
}

export function workerDisplayPos(
  worker: GatherWorker,
  extraMinutes: number,
  speed: number | undefined,
  clock: number,
  gridKey = '',
  reduceMotion = false,
  lookAt: { x: number; y: number } | null = null,
): WorkerDisplayPoint {
  const spd = speed ?? WORKER_SPEED;
  const target = workerVisualPos(worker, extraMinutes, spd);
  const cur = workerDisplay.get(worker.id);
  if (!cur || cur.grid !== gridKey || reduceMotion) {
    const face = desiredWorkerFace(worker, target.x, target.y, lookAt) || 1;
    workerDisplay.set(worker.id, { x: target.x, y: target.y, clock, grid: gridKey, face, faceCand: 0, faceSince: clock });
    return { x: target.x, y: target.y, face };
  }
  const dt = Math.min(0.1, Math.max(0, clock - cur.clock));
  cur.clock = clock;
  const dx = target.x - cur.x;
  const dy = target.y - cur.y;
  const d = Math.hypot(dx, dy);
  if (d > 3) {
    // 땅 구매·초기화·저장 불러오기 같은 정당한 재배치는 스냅
    cur.x = target.x;
    cur.y = target.y;
    cur.face = desiredWorkerFace(worker, cur.x, cur.y, lookAt) || cur.face;
    cur.faceCand = 0;
    cur.faceSince = clock;
    return { x: cur.x, y: cur.y, face: cur.face };
  }
  if (d > 1e-5 && dt > 0) {
    // 35ms 지수 스무딩 — 다만 출발·방향 전환 때 한 프레임에 너무 크게 튀지 않도록
    // 실제 이동 속도의 1.5배(최소 14칸/초)로만 따라간다 (평소 속도 8칸/초보다 빨라 지연은 안 쌓인다)
    const k = 1 - Math.exp(-dt / DISPLAY_TAU);
    const maxStep = dt * Math.max(14, spd * GAME_MINUTES_PER_REAL_SECOND * 1.5);
    const step = Math.min(d * k, maxStep);
    cur.x += (dx / d) * step;
    cur.y += (dy / d) * step;
  }
  const want = desiredWorkerFace(worker, cur.x, cur.y, lookAt, dx, dy);
  if (want !== 0) {
    if (want === cur.face) {
      cur.faceCand = 0;
    } else if (worker.phase === 'gather' || worker.phase === 'deposit') {
      // 채취 중 — 담당 노드를 향해 즉시 돌아선다
      cur.face = want;
      cur.faceCand = 0;
      cur.faceSince = clock;
    } else if (cur.faceCand !== want) {
      cur.faceCand = want;
      cur.faceSince = clock;
    } else if (clock - cur.faceSince >= FACE_HOLD) {
      cur.face = want;
      cur.faceCand = 0;
      cur.faceSince = clock;
    }
  }
  return { x: cur.x, y: cur.y, face: cur.face };
}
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
    if (n.kind !== kind || nodeRemaining(n) <= 0) continue;
    const d = distTiles(n.x + 0.5, n.y + 0.5, from.x, from.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/**
 * 새 게임의 자원 상태 — 일꾼 1명이 유휴로 시작한다.
 * 자원 자동 지정은 없다 — 사용자가 일꾼을 눌러 자원을 지정해야 채취를 시작한다.
 */
export function createInitialGather(start: Pt = { x: 14.5, y: 15.5 }, _nodes: ResourceNode[] = []): GatherState {
  return {
    store: emptyStore(),
    gatherSpeedLv: 1,
    carryLv: 1,
    workers: [makeWorker(1, 'wood', start.x, start.y, null)],
    nextWorkerNo: 2,
    totalGathered: emptyStore(),
  };
}

const clampLv = (lv: number) => Math.min(MAX_GATHER_LEVEL, Math.max(1, Math.round(lv)));

/** 한 번 왕복에 나르는 양 */
export function carryCap(g: Pick<GatherState, 'carryLv'>): number {
  return CARRY_CAPS[clampLv(g.carryLv) - 1];
}

/** 노드에서 캐는 시간 (게임 분) — 일꾼 timer 가 쓰는 시뮬레이션 단위 (Lv.1 100게임분 = 현실 10초) */
export function gatherMinutes(g: Pick<GatherState, 'gatherSpeedLv'>): number {
  return GATHER_MINUTES[clampLv(g.gatherSpeedLv) - 1];
}

/** 노드에서 캐는 시간 (현실 초) — 화면 표시용 (Lv.1 10초 → Lv.5 2.5초) */
export function gatherSeconds(g: Pick<GatherState, 'gatherSpeedLv'>): number {
  return GATHER_SECONDS[clampLv(g.gatherSpeedLv) - 1];
}

/** 레벨별 채취 시간 (현실 초) — 다음 레벨 미리보기용 (1~5 밖은 1~5 로 맞춤) */
export function gatherSecondsAt(level: number): number {
  return GATHER_SECONDS[clampLv(level) - 1];
}

/** 초 표시 — 10 → "10", 2.5 → "2.5" */
export function formatGatherSeconds(sec: number): string {
  return Number.isInteger(sec) ? String(sec) : String(Math.round(sec * 10) / 10);
}

/** 보관함에 쌓인 총량 */
export function totalStored(g: Pick<GatherState, 'store'>): number {
  return RESOURCE_ORDER.reduce((sum, k) => sum + (g.store[k] ?? 0), 0);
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

/** 저장고 목록 — 텃밭·낚시터 수확물 반납 지점 (패널 기능은 없음) */
export function warehouses(state: Pick<IslandState, 'buildings'>): Building[] {
  return state.buildings.filter((b) => b.kind === 'warehouse');
}

function nearestWarehouseEntrance(state: IslandState, from: Pt): TileXY | null {
  let best: TileXY | null = null;
  let bestD = Infinity;
  for (const b of warehouses(state)) {
    const tile = findEntranceTile(state, b);
    const d = distTiles(tile.x + 0.5, tile.y + 0.5, from.x, from.y);
    if (d < bestD) { bestD = d; best = tile; }
  }
  return best;
}

/** 시작 보관소 id (initialState.WAREHOUSE_BUILDING_ID 와 같다 — 순환 import 를 피해 문자열로 둔다) */
const STARTER_WAREHOUSE_ID = 'bld-warehouse';

/** 건물·노드·물·섬 밖을 피한 빈 타일 — 중심에서 가까운 순서로 찾는다 */
function freeTileNear(state: IslandState, cx: number, cy: number): TileXY {
  const { width, height, tiles } = state.island;
  const blocked = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return true;
    if (tiles[y]?.[x] === 'water') return true;
    if (state.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)) return true;
    if (state.nodes.some((n) => n.x === x && n.y === y)) return true;
    return false;
  };
  const startX = Math.min(width - 1, Math.max(0, Math.floor(cx)));
  const startY = Math.min(height - 1, Math.max(0, Math.floor(cy)));
  if (!blocked(startX, startY)) return { x: startX, y: startY };
  for (let r = 1; r <= Math.max(width, height); r += 1) {
    let best: TileXY | null = null;
    let bestD = Infinity;
    for (let y = startY - r; y <= startY + r; y += 1) {
      for (let x = startX - r; x <= startX + r; x += 1) {
        if (Math.max(Math.abs(x - startX), Math.abs(y - startY)) !== r) continue;
        if (blocked(x, y)) continue;
        const d = Math.hypot(x - startX, y - startY);
        if (d < bestD) { bestD = d; best = { x, y }; }
      }
    }
    if (best) return best;
  }
  return { x: startX, y: startY };
}

/**
 * 새 일꾼이 나타날 타일 — **보관소 입구 옆**.
 *  - 담당 노드/건물(`target`)이 있으면 그곳에서 가장 가까운 보관소 입구
 *  - 없으면 시작 보관소(`bld-warehouse`) 입구, 그마저 없으면 첫 보관소
 *  - 보관소가 0곳이면 섬 중앙의 안전한 빈 타일 (크래시·NaN 없음)
 */
export function workerSpawnTile(state: IslandState, target: GatherTarget | null): TileXY {
  const list = warehouses(state);
  if (list.length > 0) {
    if (target) {
      const from = target.building
        ? { x: target.building.x + target.building.w / 2, y: target.building.y + target.building.h / 2 }
        : { x: target.node!.x + 0.5, y: target.node!.y + 0.5 };
      const near = nearestWarehouseEntrance(state, from);
      if (near) return near;
    }
    const starter = list.find((b) => b.id === STARTER_WAREHOUSE_ID) ?? list[0];
    return findEntranceTile(state, starter);
  }
  return freeTileNear(state, state.island.width / 2, state.island.height / 2);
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
 *  - 노드(`nodeId`)에 배치된 일꾼: 노드로 걸어가 캐고(노드 잔량 100,000 한정) → 게이지가 한 번 차면
 *    **한 번에 정량(carryCap)을 통째로 들고** 가장 가까운 보관소로 걸어가 납품 → 같은 노드로 복귀 (왕복 반복)
 *  - 납품하면 그 자리에서 자원이 늘고 머리 위에 `+N` 팝업이 뜬다 (wood→목재 · stone→돌 · iron→강철 · gold/veggie/fish→코인)
 *  - 보관소가 0곳이면 자원을 든 채 노드 옆에서 기다린다(phase `deposit`) — 보관소를 지우면 다음 분에 출발한다
 *  - 노드 잔량이 다 떨어지면 일꾼은 유휴(idle)가 된다 (텃밭·낚시터 건물은 한정 없음)
 *  - 유휴(idle) 일꾼: 배치가 없으면 서 있거나, 자원을 들고 있으면 보관소에 내려놓은 뒤 기다린다
 */
export function advanceGather(state: IslandState, minute: number): IslandState {
  const g = state.gather;
  if (!g || !Array.isArray(g.workers)) return state;
  const carryMax = carryCap(g);
  const gatherMins = gatherMinutes(g);
  const speed = workerSpeed(g);

  let store = g.store;
  let storeChanged = false;
  let total = g.totalGathered;
  let totalChanged = false;
  let workers: GatherWorker[] | null = null;
  // 노드 잔량 — 같은 분에 여러 일꾼이 캐도 순서대로 차감한다
  const remainingById = new Map<string, number>();
  const remainingOf = (node: ResourceNode) => remainingById.get(node.id) ?? nodeRemaining(node);
  const resourceDelta: Partial<Record<'coin' | 'wood' | 'stone' | 'steel', number>> = {};
  const popups: { kind: ResourceKind6; qty: number; gx: number; gy: number }[] = [];
  const credit = (kind: ResourceKind6, qty: number) => {
    if (!Number.isFinite(qty) || qty <= 0) return;
    const n = Math.floor(qty);
    if (n <= 0) return;
    if (!totalChanged) { total = { ...total }; totalChanged = true; }
    total[kind] += n;
    if (kind === 'wood') resourceDelta.wood = (resourceDelta.wood ?? 0) + n;
    else if (kind === 'stone') resourceDelta.stone = (resourceDelta.stone ?? 0) + n;
    else if (kind === 'iron') resourceDelta.steel = (resourceDelta.steel ?? 0) + n;
    else resourceDelta.coin = (resourceDelta.coin ?? 0) + n * RESOURCE_INFO[kind].price;
  };
  // 옛 저장에 쌓여 있던 자원은 한 번에 바로 반영하고 비운다
  if (totalStored(g) > 0) {
    store = { ...store };
    storeChanged = true;
    for (const kind of RESOURCE_ORDER) {
      credit(kind, store[kind] ?? 0);
      store[kind] = 0;
    }
  }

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

    /** 들고 있는 자원을 보관소에 납품한다 — 자원 증가 + `+N` 팝업 + 담당 노드로 복귀(또는 유휴) */
    const depositNow = () => {
      const w = touch();
      if (w.carry > 0 && w.carryKind) {
        credit(w.carryKind, w.carry);
        popups.push({ kind: w.carryKind, qty: Math.floor(w.carry), gx: w.gx, gy: w.gy });
      }
      w.carry = 0;
      w.carryKind = null;
      w.route = [];
      w.wp = 0;
      w.timer = 0;
      if (w.nodeId && targetOf(state, w.nodeId)) {
        // 담당 노드 잔량이 다 떨어졌으면 복귀하지 않고 유휴가 된다
        const t = targetOf(state, w.nodeId);
        const depleted = !!t?.node && remainingOf(t.node) <= 0;
        if (depleted) {
          w.nodeId = null;
          w.phase = 'idle';
        } else {
          w.phase = 'toNode';
        }
      } else {
        w.nodeId = null;
        w.phase = 'idle';
      }
    };

    /** 지금 자리에서 가장 가까운 보관소 입구로 출발한다 — 보관소가 없으면 들고 기다린다 */
    const haulToWarehouse = () => {
      const w = touch();
      w.route = [];
      w.wp = 0;
      w.tx = w.gx;
      w.ty = w.gy;
      const entrance = nearestWarehouseEntrance(state, { x: w.gx, y: w.gy });
      if (!entrance) {
        w.phase = 'deposit';
        return;
      }
      w.phase = 'toWarehouse';
      w.route = routeTo(state, { x: w.gx, y: w.gy }, entrance);
      w.wp = 0;
      if (w.route.length === 0) depositNow();
    };

    if (orig.phase === 'toWarehouse' || orig.phase === 'deposit') {
      // 들고 있는 자원을 보관소로 옮기는 중 (또는 보관소가 생기길 들고 기다리는 중)
      if (!(orig.carry > 0 && orig.carryKind)) {
        depositNow();
        continue;
      }
      const entrance = nearestWarehouseEntrance(state, { x: orig.gx, y: orig.gy });
      if (!entrance) {
        // 보관소가 0곳 — 들고 제자리에서 기다린다 (보관소를 지으면 다음 분에 출발)
        if (orig.phase !== 'deposit' || orig.route.length > 0) {
          const w = touch();
          w.phase = 'deposit';
          w.route = [];
          w.wp = 0;
          w.tx = w.gx;
          w.ty = w.gy;
        }
        continue;
      }
      const w = touch();
      w.phase = 'toWarehouse';
      const dest = w.route[w.route.length - 1];
      if (w.route.length === 0 || w.wp >= w.route.length || !dest || Math.abs(dest.x - (entrance.x + 0.5)) > 0.01 || Math.abs(dest.y - (entrance.y + 0.5)) > 0.01) {
        w.route = routeTo(state, { x: w.gx, y: w.gy }, entrance);
        w.wp = 0;
      }
      const arrived = w.route.length === 0 || moveAlongRoute(w, w.route, speed);
      if (arrived) depositNow();
      continue;
    }

    if (orig.phase === 'idle') {
      if (orig.carry > 0 && orig.carryKind) {
        // 들고 있는 자원이 있으면 먼저 보관소에 내려놓는다
        haulToWarehouse();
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
      const done = w.route.length === 0 || moveAlongRoute(w, w.route, speed);
      if (done) {
        w.phase = 'gather';
        w.timer = gatherMins;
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
      // 노드 잔량이 다 떨어졌으면 캐지 않고 유휴가 된다
      if (target.node && remainingOf(target.node) <= 0) {
        const w = touch();
        w.nodeId = null;
        w.phase = 'idle';
        w.route = [];
        w.wp = 0;
        w.timer = 0;
        continue;
      }
      // 게이지(채취 시간)가 한 번 다 차면 정량을 한 번에 들고 나른다
      if (orig.timer - 1 > 0) {
        const w = touch();
        w.timer = orig.timer - 1;
        continue;
      }
      const w = touch();
      w.timer = 0;
      w.carryKind = target.resource;
      w.focus = target.resource;
      // 게이지 1회 = 1회 채취량(기본+강화 = carryCap)만큼 한 번에 캔다 — 노드 잔량만큼만 (텃밭·낚시터 건물은 한정 없음)
      w.carry = target.node ? Math.min(carryMax, remainingOf(target.node)) : carryMax;
      if (target.node) remainingById.set(target.node.id, remainingOf(target.node) - w.carry);
      haulToWarehouse();
    }
  }

  const deltaKeys = Object.keys(resourceDelta).length > 0;
  if (!workers && !storeChanged && remainingById.size === 0 && !deltaKeys) return state;
  const funded = deltaKeys ? applyResourceDelta(state, resourceDelta) : state;
  let next: IslandState = {
    ...funded,
    nodes: remainingById.size > 0
      ? state.nodes.map((n) => (remainingById.has(n.id) ? { ...n, remaining: remainingById.get(n.id) } : n))
      : state.nodes,
    gather: {
      ...g,
      store,
      totalGathered: total,
      workers: workers ?? g.workers,
    },
  };
  // 납품 `+N` 팝업 — 기존 손님 연출과 같은 fx 목록에 넣는다 (부른 시각 = 지금 게임 분)
  if (popups.length > 0 && next.sim && Array.isArray(next.sim.fx)) {
    let nextId = next.sim.nextId ?? 1;
    const added = popups.map((p) => ({
      id: nextId++,
      kind: 'coin' as const,
      gx: p.gx,
      gy: p.gy,
      text: `${RESOURCE_INFO[p.kind].emoji} +${p.qty}`,
      born: minute,
      ttl: 16,
      res: p.kind,
    }));
    next = {
      ...next,
      sim: {
        ...next.sim,
        fx: [...next.sim.fx, ...added].slice(-32),
        nextId,
      },
    };
  }
  return next;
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
  // 채취 시간 강화 — 지금 게이지를 채우던 일꾼의 남은 시간(timer)이 새 주기보다 길면 새 주기에 맞춰 줄인다.
  // 그대로 두면 게이지 분모만 짧아져 진행률이 0 으로 떨어졌다가 다시 차오른다.
  if (which === 'speed') {
    const cap = gatherMinutes(nextGather);
    if (g.workers.some((w) => w.timer > cap)) {
      nextGather.workers = g.workers.map((w) => (w.timer > cap ? { ...w, timer: cap } : w));
    }
  }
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
  // 옛 목적지(tx/ty)를 현재 위치로 되돌린다 — 남겨 두면 표시 위치가 옛 방향으로 당겨져 튄다
  return { ...w, nodeId: targetId, focus, phase: 'toNode', route: [], wp: 0, timer: 0, tx: w.gx, ty: w.gy };
}

/** 유휴 일꾼 한 명을 이 노드에 배치 (없으면 reason 'no-idle') */
export function assignWorkerToNode(state: IslandState, nodeId: string): AssignResult {
  const target = targetOf(state, nodeId);
  if (!target) return { ok: false, state, nodeId, reason: 'missing' };
  if (target.node && nodeRemaining(target.node) <= 0) return { ok: false, state, nodeId, reason: 'none' };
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
  if (target.node && nodeRemaining(target.node) <= 0) return { ok: false, state, nodeId, reason: 'none' };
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
          tx: w.gx,
          ty: w.gy,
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
          tx: w.gx,
          ty: w.gy,
        }
      : w,
  );
  return { ok: true, state: { ...state, gather: { ...g, workers } }, nodeId: cur.nodeId ?? '', workerId };
}

/** 일꾼 해고 — 마지막 1명은 남긴다 (전부 없으면 채취가 막힌다) */
export function fireWorker(state: IslandState, workerId: string): AssignResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur || g.workers.length <= 1) return { ok: false, state, nodeId: '', reason: 'missing' };
  const workers = g.workers.filter((w) => w.id !== workerId);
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
 * 일꾼 증원 — **항상 보관소 입구 옆에서 새 일꾼이 나타난다** (노드 위에 바로 튀어나오지 않는다).
 *  - `nodeId` 를 주면(노드 패널에서 직접 고용) 그 노드에 배치 — 보관소 입구에서 출발해(`toNode`) 걸어간 뒤 도착하면 채취 시작
 *  - 없으면 유휴 고용 — 보관소 입구(없으면 섬 가운데)에서 `idle` 로 기다린다. 자원 자동 지정은 없다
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
  }
  // 스폰은 언제나 보관소 입구 옆 (담당 노드가 있으면 그 노드와 가까운 보관소 · 없으면 시작 보관소 · 보관소 0곳이면 중앙 빈 타일)
  const spawnTile = workerSpawnTile(state, target ?? null);
  const startPt = { x: spawnTile.x + 0.5, y: spawnTile.y + 0.5 };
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
