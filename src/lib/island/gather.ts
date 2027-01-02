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
import { homeLand, isBuildingHomeConnected, isHomeConnected } from './fog';
import { findEntranceTile, findRoute, isWalkableTile, type Pt, type TileXY } from './layout';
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
  WorkerTask,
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
  // 철광석은 이모지가 없어 광석 그림(ResourceIcon·drawIronOreIcon)으로 그린다 — emoji 는 텍스트 폴백용 돌 모양
  iron: { name: '철광석', emoji: '🪨', price: 6, color: '#55585e' },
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
  iron: '🪨', // 텍스트 폴백 — 실제 표시는 광석 그림
  gold: '🪙',
  veggie: '🥬',
  fish: '🐟',
};

/* ---------- 수치 (Phase 13 기본값 — 현황 문서에 기록) ---------- */

/** 시작 일꾼 수 */
export const START_WORKERS = 1;
/** 최대 일꾼 수 */
export const MAX_WORKERS = 50;
/** 옛 저장·테스트 호환 — 2027-01-02 사용자 요청으로 모닥불 유휴 8명 제한은 해제됐다 (무한 링 배치) */
export const CAMPFIRE_MAX_IDLE = 8;
/**
 * 저장고에 도착해 짐을 내려놓는 동작 시간 (게임 분) — 현실 0.4초.
 * 2027-01-02 사용자 요청 "자원을 저장고에 넣을때 자연스럽진 않네":
 * 도착하자마자 상자가 툭 사라지고 180° 튀지 않도록, 잠깐 고개 숙여 상자를 저장고로 쏙 넣는 구간을 둔다.
 */
export const UNLOAD_MINUTES = 4;
/** 자원 노드마다 캘 수 있는 수량 한정 — 2027-01-01 사용자 요청 "자원 개수가 10만인데 일단 100으로 변경" */
export const NODE_CAPACITY = 100;
/** 노드 잔량 — 옛 저장에 없으면 가득 찬 것으로 본다. 100 초과(옛 100,000)는 100으로 클램프 */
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
/**
 * 2027-01-02 사용자 요청 "채취 강화 인력 강화 레벨을 99까지 제한을 둬" — Lv.1~99.
 * Lv.1~5 는 기존 확정값(10 → 8 → 6 → 4 → 2.5초), Lv.6~99 는 완만하게 감소해 최소 0.5초에서 멈춘다.
 */
export const GATHER_SECONDS = [10, 8, 6, 4, 2.5] as const;
/** 채취 시간 최소 하한 (현실 초) — 99 레벨에서도 0초로 폭발하지 않게 */
export const GATHER_SECONDS_MIN = 0.5;
export const GATHER_SECONDS_DECAY = 0.94;
/**
 * 같은 값을 게임 분으로 — 현실 1초 = 게임 10분(10배속)이라 10초 = 100게임분.
 * 시뮬레이션(일꾼 timer)은 게임 분으로 흐르고, 화면 표시는 GATHER_SECONDS(현실 초)를 쓴다.
 */
export const GATHER_MINUTES: readonly number[] = GATHER_SECONDS.map(
  (sec) => Math.round(sec * GAME_MINUTES_PER_REAL_SECOND),
);
/** 최대 업그레이드 레벨 (2027-01-02 최종 확정 — Lv.5 → Lv.100 MAX 통일) */
export const MAX_GATHER_LEVEL = 100;
/**
 * 자원별 채취 강화 비용 — Lv.n → n+1 (인덱스 n-1). 자원 6종 모두 같은 값.
 * 2027-01-01 사용자 요청 "채취강화는 자원별로 할 수 있게 해줘": 통합 도구 강화 대신
 * 나무·돌·철광석·금광석·채소·물고기 각각 독립 레벨(`resourceLv`)을 올린다.
 */
export const GATHER_SPEED_COSTS: readonly number[] = [0, 0, 0, 0]; // 2027-01-02 자원 탭 전부 공짜
/** 업그레이드 비용 — Lv.n → n+1 (인덱스 n-1) */
export const GATHER_UPGRADE_COSTS: Record<UpgradeKey, readonly number[]> = {
  carry: [0, 0, 0, 0],
  workerSpeed: [0, 0, 0, 0],
  shopSpeed: [0, 0, 0, 0],
  shopRevenue: [0, 0, 0, 0],
  marketing: [0, 0, 0, 0],
  boat: [0, 0, 0, 0],
};
/** 일꾼 생산 비용 — 2027-01-02 사용자 요청 "지금 모든 건설 업그레이드 비용은 공짜로 해봐"(테스트용): 전부 0 */
export const WORKER_HIRE_COSTS = [0, 0, 0, 0, 0, 0] as const;
/**
 * 일꾼 이동 속도 (칸 / 게임 분).
 * 2027-01-01 1차: "이동속도도 너무 빨라 줄여" — 0.8 → 0.2칸/게임분(현실 초당 2.0칸).
 * 2027-01-01 2차: "일꾼 움직임 속도가 약간 부자연스러워 자연스러운 속도로" — 0.27칸/게임분 =
 * **현실 초당 2.7칸** (아기자기한 걷기 체감). 걷기 주파수는 motion.ts `WALK_STRIDE_HZ` 2.0사이클/초
 * 와 짝을 이뤄 한 걸음당 0.675칸을 일정하게 내딛어 발이 땅을 딛고 걷는 느낌을 준다.
 */
export const WORKER_SPEED = 0.27;
/** 인부 속도 강화 Lv.1~5 (칸 / 게임 분) — 현실 초당 2.7 → 3.0 → 3.4 → 3.8 → 4.2칸 */
export const WORKER_SPEEDS = [0.27, 0.30, 0.34, 0.38, 0.42] as const;
/** 자원을 들고 저장고로 나를 때의 무게감 — 현실 속도의 0.9배로 살짝 무겁게 걷는다 */
export const CARRY_SPEED_MULT = 0.9;
/** 그 일꾼의 실제 이동 속도 — 자원을 들고 있으면 0.9배 */
export function workerMoveSpeed(worker: Pick<GatherWorker, 'carry' | 'carryKind'>, baseSpeed: number): number {
  return worker.carry > 0 && worker.carryKind ? baseSpeed * CARRY_SPEED_MULT : baseSpeed;
}
export function workerSpeed(g: Pick<GatherState, 'workerSpeedLv'>): number {
  const lv = Math.min(MAX_GATHER_LEVEL, Math.max(1, Math.round(g.workerSpeedLv ?? 1)));
  if (lv <= WORKER_SPEEDS.length) return WORKER_SPEEDS[lv - 1];
  return Math.min(1.5, WORKER_SPEEDS[WORKER_SPEEDS.length - 1] + 0.01 * (lv - WORKER_SPEEDS.length));
}
/** 일꾼 이동 속도 (칸 / 현실 초) — 1초 = 게임 10분이므로 게임 분 속도 × 10 */
export function workerTilesPerSec(g: Pick<GatherState, 'workerSpeedLv'>): number {
  return workerSpeed(g) * GAME_MINUTES_PER_REAL_SECOND;
}

/**
 * 일꾼 표시 위치 — 시뮬레이션은 1게임분 단위로 뛰므로, 그 사이(extraMinutes)만큼
 * 목적지 쪽으로 미리 당겨 그린다. 일꾼 그림과 머리 위 말풍선이 같은 좌표를 써야
 * 말풍선이 일꾼에 붙어 실시간으로 따라간다 (v2.1.54).
 */
export function workerVisualPos(worker: GatherWorker, extraMinutes: number, speed = WORKER_SPEED): { x: number; y: number } {
  const moving = worker.phase === 'toNode' || worker.phase === 'toWarehouse' || worker.phase === 'toCampfire' || worker.phase === 'toPoint' || worker.phase === 'patrol' || worker.phase === 'toTrash';
  if (!moving || extraMinutes <= 0) return { x: worker.gx, y: worker.gy };
  let budget = extraMinutes * workerMoveSpeed(worker, speed);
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
/** 표시 위치가 목표를 따라가는 시상수(초) — 기본 2.7칸/초 걷기에서도 출발·도착이 부드럽게 붙는다 */
const DISPLAY_TAU = 0.04;
/** 이동 중 좌우 방향을 확정하기까지 기다리는 시간(초) — 모서리에서 깜빡임 방지 */
const FACE_HOLD = 0.08;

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
    // 실제 이동 속도의 1.8배(최소 1.2칸/초)로만 따라간다 (평소 속도 2칸/초보다 빨라 지연은 안 쌓인다)
    const k = 1 - Math.exp(-dt / DISPLAY_TAU);
    const maxStep = dt * Math.max(1.2, spd * GAME_MINUTES_PER_REAL_SECOND * 1.8);
    const step = Math.min(d * k, maxStep);
    cur.x += (dx / d) * step;
    cur.y += (dy / d) * step;
  }
  const want = desiredWorkerFace(worker, cur.x, cur.y, lookAt, dx, dy);
  if (want !== 0) {
    if (want === cur.face) {
      cur.faceCand = 0;
    } else if (worker.phase === 'gather' || worker.phase === 'wait' || worker.phase === 'deposit') {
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

function makeWorker(no: number, focus: WorkerTask, x: number, y: number, nodeId: string | null = null): GatherWorker {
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
    resourceLv: emptyResourceLv(),
    carryLv: 1,
    workers: [makeWorker(1, 'wood', start.x, start.y, null)],
    nextWorkerNo: 2,
    totalGathered: emptyStore(),
  };
}

const clampLv = (lv: number) => Math.min(MAX_GATHER_LEVEL, Math.max(1, Math.round(lv)));

/** 자원 6종 채취 강화 초기 레벨 — 모두 Lv.1 (강화 없음 = 10초) */
export function emptyResourceLv(): Record<ResourceKind6, number> {
  return { wood: 1, stone: 1, iron: 1, gold: 1, veggie: 1, fish: 1 };
}

/** 그 자원의 채취 강화 레벨 (Lv.1~5) — 자원마다 독립 */
export function resourceLevel(g: Pick<GatherState, 'resourceLv'>, kind: ResourceKind6): number {
  return clampLv(g.resourceLv?.[kind] ?? 1);
}

/** 한 번 왕복에 나르는 양 — Lv.1~5 5·8·11·14·17개, Lv.6~99 는 레벨마다 +1개 (최대 111개) */
export function carryCap(g: Pick<GatherState, 'carryLv'>): number {
  const lv = clampLv(g.carryLv);
  if (lv <= CARRY_CAPS.length) return CARRY_CAPS[lv - 1];
  return CARRY_CAPS[CARRY_CAPS.length - 1] + (lv - CARRY_CAPS.length);
}

/** 그 자원을 캐는 시간 (현실 초) — Lv.1 10초 → Lv.5 2.5초 → Lv.99 0.5초 */
export function gatherSecondsAt(level: number): number {
  const lv = clampLv(level);
  if (lv <= GATHER_SECONDS.length) return GATHER_SECONDS[lv - 1];
  if (lv >= MAX_GATHER_LEVEL) return GATHER_SECONDS_MIN;
  const curve = GATHER_SECONDS_MIN + (GATHER_SECONDS[GATHER_SECONDS.length - 1] - GATHER_SECONDS_MIN) * Math.pow(GATHER_SECONDS_DECAY, lv - GATHER_SECONDS.length);
  const clamped = Math.min(10, Math.max(GATHER_SECONDS_MIN, curve));
  return Math.round(clamped * 100) / 100;
}

/** 그 자원을 캐는 시간 (게임 분) — 일꾼 timer 가 쓰는 시뮬레이션 단위 */
export function gatherMinutesFor(g: Pick<GatherState, 'resourceLv'>, kind: ResourceKind6): number {
  return Math.max(1, Math.round(gatherSecondsAt(resourceLevel(g, kind)) * GAME_MINUTES_PER_REAL_SECOND));
}

/** 그 자원을 캐는 시간 (현실 초) — 화면 표시용 (Lv.1 10초 → Lv.5 2.5초 → Lv.99 0.5초) */
export function gatherSecondsFor(g: Pick<GatherState, 'resourceLv'>, kind: ResourceKind6): number {
  return gatherSecondsAt(resourceLevel(g, kind));
}

/** 그 자원의 다음 강화 단계 비용 — 만렙(Lv.99)이면 null */
export function resourceUpgradeCostFor(g: GatherState, kind: ResourceKind6): number | null {
  const lv = resourceLevel(g, kind);
  if (lv >= MAX_GATHER_LEVEL) return null;
  return GATHER_SPEED_COSTS[lv - 1] ?? 0;
}

/** 초 표시 — 10 → "10", 2.5 → "2.5" */
export function formatGatherSeconds(sec: number): string {
  return Number.isInteger(sec) ? String(sec) : String(Math.round(sec * 10) / 10);
}

/** 보관함에 쌓인 총량 */
export function totalStored(g: Pick<GatherState, 'store'>): number {
  return RESOURCE_ORDER.reduce((sum, k) => sum + (g.store[k] ?? 0), 0);
}

/** 지금 자원 종류별로 몇 명의 일꾼이 집중하는지 (청소 담당은 자원 수에서 빠진다) */
export function workersByFocus(g: Pick<GatherState, 'workers'>): Record<ResourceKind6, number> {
  const out = emptyStore();
  for (const w of g.workers) {
    if (w.focus === 'clean') continue;
    out[w.focus] = (out[w.focus] ?? 0) + 1;
  }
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
  return GATHER_UPGRADE_COSTS[which][lv - 1] ?? 0;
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

/**
 * 저장고 둘레의 사방(상·하·좌·우) 인접 타일 중 걸어갈 수 있는 칸들.
 * 2027-01-01 사용자 요청 "자원을 저장고에 넣을때 입구쪽에서 안넣고 사방에서 넣을수잇게해줘" —
 * 한쪽 입구만 고집하지 않고 벽·다른 건물·물로 막히지 않은 면을 모두 후보로 삼는다.
 */
export function warehouseAdjacentTiles(state: Pick<IslandState, 'island' | 'buildings' | 'nodes'>, b: Building): TileXY[] {
  const out: TileXY[] = [];
  const seen = new Set<string>();
  const add = (x: number, y: number) => {
    const key = `${x},${y}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (isWalkableTile(state, x, y)) out.push({ x, y });
  };
  for (let i = 0; i < b.w; i += 1) {
    add(b.x + i, b.y - 1); // 위(북)
    add(b.x + i, b.y + b.h); // 아래(남)
  }
  for (let j = 0; j < b.h; j += 1) {
    add(b.x - 1, b.y + j); // 왼쪽(서)
    add(b.x + b.w, b.y + j); // 오른쪽(동)
  }
  return out;
}

/**
 * 모든 저장고의 사방 인접 통행 가능 타일 중, 지금 위치에서 **실제 최단 경로**가 가장 짧은 칸.
 * 같은 거리면 직선 거리가 가까운 쪽을 고른다. 갈 수 있는 면이 하나도 없으면 null.
 */
export function nearestWarehouseEntrance(state: IslandState, from: Pt): TileXY | null {
  let best: TileXY | null = null;
  let bestLen = Infinity;
  let bestEuclid = Infinity;
  for (const b of warehouses(state)) {
    for (const tile of warehouseAdjacentTiles(state, b)) {
      const route = findRoute(state, from, tile);
      const len = pathTiles(from, route);
      const d = distTiles(tile.x + 0.5, tile.y + 0.5, from.x, from.y);
      if (len < bestLen - 1e-6 || (Math.abs(len - bestLen) <= 1e-6 && d < bestEuclid)) {
        best = tile; bestLen = len; bestEuclid = d;
      }
    }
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

/** 시작 모닥불 id (initialState.buildStartBuildings 와 같다 — 순환 import 를 피해 문자열로 둔다) */
const STARTER_CAMPFIRE_ID = 'bld-campfire';

/**
 * 모닥불 둘레의 걸을 수 있는 자리(칸) — 2027-01-02 사용자 요청
 * "모닥불을 중심으로 시계방향으로 인력이 계속 추가되고, 자리 없으면 모닥불의 한 칸 띄워서 또 시계방향으로 채우는 식".
 * 모닥불 중심에서 **1링(반지름 1칸, 8자리) → 2링(2칸, 16자리) → 3링(3칸, 24자리) …** 로 넓혀 가며,
 * 링마다 **등각(마름모) 화면 기준 12시 맨 위 꼭짓점 (-r,-r)부터 시계방향**(12시 → 3시 → 6시 → 9시)으로 늘어놓는다.
 * 모닥불 타일·물·다른 건물·자원 노드가 있는 칸은 뺀다. `minCount` 개 이상 모일 때까지 링을 넓힌다.
 */
export function campfireSeatCandidates(
  state: Pick<IslandState, 'island' | 'buildings' | 'nodes'>,
  campfire: Building,
  minCount = 1,
): TileXY[] {
  const { width, height, tiles } = state.island;
  const out: TileXY[] = [];
  const cx = campfire.x + Math.floor(campfire.w / 2);
  const cy = campfire.y + Math.floor(campfire.h / 2);
  const blocked = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return true;
    if (tiles[y]?.[x] === 'water') return true;
    if (state.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)) return true;
    if (state.nodes.some((n) => n.x === x && n.y === y)) return true;
    return false;
  };
  const maxR = Math.max(width, height);
  for (let r = 1; r <= maxR && out.length < minCount; r += 1) {
    // 2027-01-02 수정 — 등각(마름모) 화면 기준으로 12시 맨 위 꼭짓점 (-r, -r)부터 시계방향.
    //  그리드 (dx, dy) 는 화면에서 sx=(dx-dy), sy=(dx+dy) 로 보이므로 화면 각도(12시=0, 시계방향 +)로 정렬한다.
    //  12시 (-r,-r) → 3시 (+r,-r) → 6시 (+r,+r) → 9시 (-r,+r) 순.
    const ring: { x: number; y: number; ang: number }[] = [];
    for (let dx = -r; dx <= r; dx += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const sx = dx - dy;
        const sy = dx + dy;
        let ang = Math.atan2(sx, -sy);
        if (ang < 0) ang += Math.PI * 2;
        // 같은 각도(수치 오차)면 화면 위→아래 순으로 안정 정렬
        ring.push({ x: cx + dx, y: cy + dy, ang });
      }
    }
    ring.sort((a, b) => a.ang - b.ang || a.y - b.y || a.x - b.x);
    for (const t of ring) {
      if (blocked(t.x, t.y)) continue;
      out.push({ x: t.x, y: t.y });
      if (out.length >= minCount) break;
    }
  }
  return out;
}

export interface CampfireSeat {
  campfireId: string;
  x: number;
  y: number;
}

/**
 * 유휴 일꾼(담당 노드 없음·빈손)이 불을 쬘 **모닥불 둘레 자리** — 서로 겹치지 않게 한 칸씩.
 * 일꾼 번호로 시작 자리를 정하고, 이미 다른 일꾼이 차지한 자리는 다음 자리로 비껴간다.
 * 모닥불이 없거나 자리가 없으면 그 일꾼은 매핑하지 않는다(기존 안전 대기).
 */
export function campfireSeatsFor(state: Pick<IslandState, 'island' | 'buildings' | 'nodes' | 'gather'>): Record<string, CampfireSeat> {
  const out: Record<string, CampfireSeat> = {};
  const camps = state.buildings.filter((b) => b.kind === 'campfire');
  const workers = state.gather?.workers ?? [];
  if (camps.length === 0 || workers.length === 0) return out;
  const idles = workers.filter((w) => !w.nodeId && !w.hold && !(w.carry > 0 && w.carryKind));
  if (idles.length === 0) return out;

  const nearestCamp = (w: GatherWorker): Building => {
    let cf = camps[0];
    let best = Infinity;
    for (const c of camps) {
      const d = Math.hypot(c.x + c.w / 2 - w.gx, c.y + c.h / 2 - w.gy);
      if (d < best - 1e-9 || (Math.abs(d - best) <= 1e-9 && c.id < cf.id)) {
        best = d;
        cf = c;
      }
    }
    return cf;
  };
  const candsByCamp = new Map<string, TileXY[]>();
  const getCands = (cf: Building): TileXY[] => {
    let cands = candsByCamp.get(cf.id);
    if (!cands) {
      // 2027-01-02 — 모닥불별 8명 제한 해제: 유휴 자리 수만큼(무한 링) 12시부터 시계방향 자리를 만들어 둔다
      cands = campfireSeatCandidates(state, cf, Math.max(1, idles.length));
      candsByCamp.set(cf.id, cands);
    }
    return cands;
  };
  const takenByCamp = new Map<string, Set<string>>();
  const taken = (campId: string): Set<string> => {
    let set = takenByCamp.get(campId);
    if (!set) { set = new Set<string>(); takenByCamp.set(campId, set); }
    return set;
  };
  const keyOf = (x: number, y: number) => `${x},${y}`;

  // ① 2027-01-02 수정 — 실제로 도착해 불을 쬐는(warm) 일꾼만 자리를 차지한다. 이미 앉은 자리는 그대로 유지(절대 재배치 안 함)
  for (const w of idles) {
    if (w.phase !== 'warm') continue;
    const cf = nearestCamp(w);
    const tx = Math.floor(w.gx);
    const ty = Math.floor(w.gy);
    out[w.id] = { campfireId: cf.id, x: tx, y: ty };
    taken(cf.id).add(keyOf(tx, ty));
  }

  // ② 아직 걷는 중(toCampfire) — 가고 있던 자리(목표 좌표)가 아직 비어 있으면 그대로 유지해 중간에 방향을 바꾸지 않는다
  const pending: GatherWorker[] = [];
  for (const w of idles) {
    if (w.phase === 'warm') continue;
    const cf = nearestCamp(w);
    const cands = getCands(cf);
    const used = taken(cf.id);
    const match = w.phase === 'toCampfire' || w.phase === 'idle'
      ? cands.find((c) => Math.abs(c.x + 0.5 - w.tx) < 0.01 && Math.abs(c.y + 0.5 - w.ty) < 0.01 && !used.has(keyOf(c.x, c.y)))
      : undefined;
    if (match) {
      out[w.id] = { campfireId: cf.id, x: match.x, y: match.y };
      used.add(keyOf(match.x, match.y));
    } else {
      pending.push(w);
    }
  }

  // ③ 2027-01-02 수정 — 이동 중인 일꾼이 안쪽 자리를 미리 예약하지 않도록, 모닥불에 가까워 먼저 도착할 순서로
  //    화면(등각) 12시 맨 위 꼭짓점 (-r,-r)부터 시계방향의 빈 자리를 하나씩 배정한다.
  //    (멀리서 오는 일꾼은 자연히 바깥 링(가장자리)으로 밀린다)
  pending.sort((a, b) => {
    const ca = nearestCamp(a);
    const cb = nearestCamp(b);
    const da = Math.hypot(ca.x + ca.w / 2 - a.gx, ca.y + ca.h / 2 - a.gy);
    const db = Math.hypot(cb.x + cb.w / 2 - b.gx, cb.y + cb.h / 2 - b.gy);
    if (Math.abs(da - db) > 1e-9) return da - db;
    const na = Math.max(1, Number(String(a.id).replace(/\D/g, '')) || 1);
    const nb = Math.max(1, Number(String(b.id).replace(/\D/g, '')) || 1);
    return na - nb;
  });
  for (const w of pending) {
    const cf = nearestCamp(w);
    const used = taken(cf.id);
    let cands = getCands(cf);
    // 부족하면 링을 더 넓힌다
    let seat = cands.find((c) => !used.has(keyOf(c.x, c.y)));
    if (!seat) {
      cands = campfireSeatCandidates(state, cf, idles.length + 16);
      candsByCamp.set(cf.id, cands);
      seat = cands.find((c) => !used.has(keyOf(c.x, c.y)));
      if (!seat) continue;
    }
    out[w.id] = { campfireId: cf.id, x: seat.x, y: seat.y };
    used.add(keyOf(seat.x, seat.y));
  }
  return out;
}

/** 모닥불이 하나라도 있는지 */
export function hasCampfire(state: Pick<IslandState, 'buildings'>): boolean {
  return state.buildings.some((b) => b.kind === 'campfire');
}

/** 일꾼 위치에서 가장 가까운 모닥불 id — 모닥불이 없으면 null */
export function nearestCampfireId(state: Pick<IslandState, 'buildings'>, gx: number, gy: number): string | null {
  let best: Building | null = null;
  let bestD = Infinity;
  for (const c of state.buildings) {
    if (c.kind !== 'campfire') continue;
    const d = Math.hypot(c.x + c.w / 2 - gx, c.y + c.h / 2 - gy);
    if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && best && c.id < best.id)) {
      bestD = d;
      best = c;
    }
  }
  return best ? best.id : null;
}

/**
 * 모닥불에 붙어 있는(유휴) 일꾼 수 — 작업·이동 명령(nodeId·hold)도 없고 짐도 없이
 * `idle` · `toCampfire` · `warm` 상태인 일꾼.
 * `campfireId` 를 주면 그 모닥불에 가장 가까이 붙은 유휴 일꾼만 센다 (모닥불별 8명 cap).
 */
export function campfireIdleCount(state: Pick<IslandState, 'gather' | 'buildings'>, campfireId?: string | null): number {
  let n = 0;
  for (const w of state.gather?.workers ?? []) {
    if (w.nodeId || w.hold) continue;
    if (w.phase !== 'idle' && w.phase !== 'toCampfire' && w.phase !== 'warm') continue;
    if (w.carry > 0 && w.carryKind) continue;
    if (campfireId && nearestCampfireId(state, w.gx, w.gy) !== campfireId) continue;
    n += 1;
  }
  return n;
}

/**
 * 새 일꾼이 나타날 타일 — **모닥불 옆(가장 가까운 걸을 수 있는 인접 타일)**.
 *  1. 모닥불이 있으면: 담당 노드가 있으면 그곳에서 가장 가까운 모닥불, 없으면 시작 모닥불의 둘레 빈 자리
 *     — 지금 유휴 일꾼이 앉은 자리는 피한다
 *  2. 모닥불이 철거되어 없으면: 옛 동작대로 가장 가까운 보관소 입구
 *  3. 보관소도 0곳이면: 섬 중앙의 안전한 빈 타일 (크래시·NaN 없음)
 */
export function workerSpawnTile(state: IslandState, target: GatherTarget | null, campfireId?: string | null): TileXY {
  const camps = state.buildings.filter((b) => b.kind === 'campfire');
  if (camps.length > 0) {
    let cf = camps[0];
    if (campfireId) {
      cf = camps.find((c) => c.id === campfireId) ?? camps[0];
    } else if (target) {
      const from = target.building
        ? { x: target.building.x + target.building.w / 2, y: target.building.y + target.building.h / 2 }
        : { x: target.node!.x + 0.5, y: target.node!.y + 0.5 };
      let best = Infinity;
      for (const c of camps) {
        const d = distTiles(c.x + c.w / 2, c.y + c.h / 2, from.x, from.y);
        if (d < best) { best = d; cf = c; }
      }
    } else {
      cf = camps.find((c) => c.id === STARTER_CAMPFIRE_ID) ?? camps[0];
    }
    // 2027-01-02 — 빈 자리를 찾으려면 한 바퀴가 아니라 넉넉히(일꾼 수 + 1) 후보를 받아 첫 빈자리를 잡는다
    const cands = campfireSeatCandidates(state, cf, (state.gather?.workers.length ?? 0) + 1);
    if (cands.length > 0) {
      const taken = new Set<string>();
      for (const w of state.gather?.workers ?? []) {
        if (!w.nodeId && !(w.carry > 0 && w.carryKind)) taken.add(`${Math.floor(w.gx)},${Math.floor(w.gy)}`);
      }
      const free = cands.find((t) => !taken.has(`${t.x},${t.y}`));
      return free ?? cands[0];
    }
  }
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
    if (!isTargetConnected(state, b.id)) continue;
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

/**
 * 전장의 안개 — 대상이 본섬과 땅으로 이어져 있어야 채취할 수 있다.
 * 안개 속 섬 자원은 다리를 이어 닿기 전에는 배정·채취 모두 불가.
 */
export function isTargetConnected(state: IslandState, targetId: string): boolean {
  const target = targetOf(state, targetId);
  if (!target) return false;
  if (target.node) return isHomeConnected(state, target.node.x, target.node.y);
  // 2027-01-02 해안 바다 낚시터 — 발자국(물 타일)이 본섬 육지에 맞닿아 있으면 연결된 대상
  return isBuildingHomeConnected(state, target.building!);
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

/** 꺾은점을 차례로 이은 실제 이동 거리 (칸) */
function pathTiles(from: Pt, route: Pt[]): number {
  let total = 0;
  let px = from.x;
  let py = from.y;
  for (const p of route) {
    total += Math.hypot(p.x - px, p.y - py);
    px = p.x;
    py = p.y;
  }
  return total;
}

export interface NodeRoundTrip {
  /** 노드 옆 자리 → 가장 가까운 저장고 입구 거리 (칸) */
  toWarehouseTiles: number;
  /** 저장고 입구 → 노드 옆 자리 거리 (칸) — 경로 다듬기 때문에 갈 때와 다를 수 있다 */
  toNodeTiles: number;
  /** 왕복 이동 거리 (칸) */
  roundTripTiles: number;
  /** 이동 속도 (칸 / 현실 초) — 인부 속도 강화 반영 */
  tilesPerSec: number;
  /** 왕복 이동 시간 (현실 초) */
  travelSeconds: number;
  /** 채취 1회 시간 (현실 초) — 도구 강화 반영 */
  gatherSeconds: number;
  /** 채취 + 왕복 한 사이클 (현실 초) */
  cycleSeconds: number;
  /** 일꾼 1명당 현실 분당 수확량 (개) — 실제 왕복 이동 시간을 포함 */
  perWorkerPerMinute: number;
}

/**
 * 노드(또는 텃밭·낚시터 건물) 하나를 담당한 일꾼 1명의 실제 한 사이클 —
 * 노드 옆 자리 ↔ 가장 가까운 저장고 입구 왕복 이동 시간 + 채취 시간.
 * 노드 시트의 `왕복 시간` · `분당 수확량`이 이 값으로 표시돼 실제 시뮬레이션과 어긋나지 않는다.
 * 갈 때(노드 → 저장고)와 올 때(저장고 → 노드)의 실제 경로를 각각 재어 더한다.
 * 대상이 없으면 null.
 */
export function nodeRoundTrip(state: IslandState, targetId: string): NodeRoundTrip | null {
  const target = targetOf(state, targetId);
  if (!target) return null;
  const g = state.gather;
  const stand = targetStandTile(state, target);
  const standCenter = { x: stand.x + 0.5, y: stand.y + 0.5 };
  const entrance = nearestWarehouseEntrance(state, standCenter);
  const tilesPerSec = workerTilesPerSec(g);
  // 채취 시간은 이 대상 자원의 강화 레벨을 따른다 (자원별 독립)
  const gSec = gatherSecondsFor(g, target.resource);
  const entranceCenter = entrance ? { x: entrance.x + 0.5, y: entrance.y + 0.5 } : null;
  const toWarehouseTiles = entrance ? pathTiles(standCenter, routeTo(state, standCenter, entrance)) : 0;
  const toNodeTiles = entranceCenter ? pathTiles(entranceCenter, routeTo(state, entranceCenter, stand)) : 0;
  const roundTripTiles = toWarehouseTiles + toNodeTiles;
  const travelSeconds = tilesPerSec > 0
    ? toWarehouseTiles / (tilesPerSec * CARRY_SPEED_MULT) + toNodeTiles / tilesPerSec
    : 0;
  const cycleSeconds = gSec + travelSeconds;
  const perWorkerPerMinute = cycleSeconds > 0 ? (carryCap(g) * 60) / cycleSeconds : 0;
  return {
    toWarehouseTiles,
    toNodeTiles,
    roundTripTiles,
    tilesPerSec,
    travelSeconds,
    gatherSeconds: gSec,
    cycleSeconds,
    perWorkerPerMinute,
  };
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

/* ---------- 2027-01-03 (v2.1.119) — 🧹 청소 일꾼 (쓰레기 순찰 · 발견 · 치우기) ---------- */

/** 청소 일꾼이 근처의 쓰레기를 발견하는 반경 (칸) */
export const CLEAN_DETECT_RADIUS = 3;
/** 빗자루로 치우는 모션 시간 (게임 분) — 현실 1.5 ~ 2.5초 (1× 기준 15~25게임분) */
export const CLEAN_SWEEP_MIN_MINUTES = 15;
export const CLEAN_SWEEP_MAX_MINUTES = 25;
/** 청소 일꾼의 상태인가 */
export function isCleanerWorker(w: Pick<GatherWorker, 'focus' | 'phase'>): boolean {
  return w.focus === 'clean' || w.phase === 'patrol' || w.phase === 'toTrash' || w.phase === 'sweep';
}
/** 무작위 순찰 목적지 — 본섬의 걸을 수 있는 육지 타일 중 현재 위치에서 3~11칸 떨어진 곳 (결정적) */
function pickPatrolTile(state: IslandState, from: Pt, salt: number): TileXY | null {
  const home = homeLand(state);
  const W = state.island.width;
  const H = state.island.height;
  const near: TileXY[] = [];
  const any: TileXY[] = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (!isWalkableTile(state, x, y)) continue;
      if (!home.isHome(x, y)) continue;
      const d = Math.hypot(x + 0.5 - from.x, y + 0.5 - from.y);
      if (d < 0.6) continue;
      any.push({ x, y });
      if (d >= 3 && d <= 11) near.push({ x, y });
    }
  }
  const pool = near.length > 0 ? near : any;
  if (pool.length === 0) return null;
  const h = Math.abs(Math.imul(((salt >>> 0) || 1) >>> 0, 2654435761) >>> 0);
  return pool[h % pool.length];
}
/** 치우기 모션 시간 — 일꾼 번호와 위치에 따라 15~25게임분 (현실 1.5~2.5초) · 결정적 */
function sweepMinutesFor(workerId: string, target: { x: number; y: number }, minute: number): number {
  const no = Number(String(workerId).replace(/\D/g, '')) || 1;
  const span = CLEAN_SWEEP_MAX_MINUTES - CLEAN_SWEEP_MIN_MINUTES + 1;
  return CLEAN_SWEEP_MIN_MINUTES + (Math.abs(target.x * 7 + target.y * 13 + no * 5 + minute) % span);
}

/* ---------- 1게임분 진행 ---------- */

/**
 * 일꾼들을 1게임분 움직인다 — 변화가 없으면 같은 상태 참조를 돌려준다.
 *  - 노드(`nodeId`)에 배치된 일꾼: 노드로 걸어가 캐고(노드 잔량 100,000 한정) → 게이지가 한 번 차면
 *    **한 번에 정량(carryCap)을 통째로 들고** 가장 가까운 보관소로 걸어가 납품 → 같은 노드로 복귀 (왕복 반복)
 *  - 납품하면 그 자리에서 자원이 늘고 머리 위에 `+N` 팝업이 뜬다 (wood→목재 · stone→돌 · iron→강철 · gold/veggie/fish→코인)
 *  - 보관소가 0곳이면 자원을 든 채 노드 옆에서 기다린다(phase `deposit`) — 보관소를 지우면 다음 분에 출발한다
 *  - 노드 잔량이 다 떨어지면 일꾼은 유휴(idle)가 돼 **모닥불 옆 자리로 걸어가 불을 쫀다** (phase `toCampfire` → `warm`)
 *  - 유휴(idle) 일꾼: 모닥불이 있으면 둘레 빈 자리를 하나씩 배분받아 걸어가 불을 쫀다.
 *    자원을 들고 있으면 먼저 보관소에 내려놓는다. 모닥불이 없으면 그 자리에서 일반 대기한다.
 */
export function advanceGather(state: IslandState, minute: number): IslandState {
  const g = state.gather;
  if (!g || !Array.isArray(g.workers)) return state;
  const carryMax = carryCap(g);
  const speed = workerSpeed(g);
  // 유휴 일꾼의 모닥불 둘레 자리 배분(이번 분 기준)
  const seats = campfireSeatsFor(state);

  let store = g.store;
  let storeChanged = false;
  let total = g.totalGathered;
  let totalChanged = false;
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

  // 일꾼 목록은 바뀐 게 있을 때만 복제한다 (변화가 없으면 같은 상태 참조를 돌려준다)
  const count = g.workers.length;
  let workers: GatherWorker[] | null = null;
  const W = (i: number): GatherWorker => {
    if (!workers) workers = g.workers.map(cloneWorker);
    return workers[i];
  };
  const peek = (i: number): GatherWorker => (workers ? workers[i] : g.workers[i]);
  const list = (): GatherWorker[] => workers ?? g.workers;

  const targetAlive = (t: GatherTarget | undefined): boolean =>
    !!t && isTargetConnected(state, t.id) && (!t.node || remainingOf(t.node) > 0);

  /** 그 대상에서 지금 게이지를 채우고 있는 활성 채취자가 있는지 — 한 노드의 활성 채취자는 항상 1명뿐 */
  const hasActive = (targetId: string, exceptId?: string): boolean => {
    for (const w of list()) {
      if (w.nodeId === targetId && w.phase === 'gather' && w.id !== exceptId) return true;
    }
    return false;
  };

  /** 같은 자원 종류 중 지금 활성 채취자가 없는(비어 있는) 가장 가까운 대상 — 자동 분산용 */
  const findOpenTarget = (resource: ResourceKind6, from: Pt): GatherTarget | null => {
    let best: GatherTarget | null = null;
    let bestD = Infinity;
    if (resource === 'veggie' || resource === 'fish') {
      for (const b of state.buildings) {
        if (BUILDING_RESOURCE[b.kind] !== resource) continue;
        if (!isTargetConnected(state, b.id)) continue;
        if (hasActive(b.id)) continue;
        const d = distTiles(b.x + b.w / 2, b.y + b.h / 2, from.x, from.y);
        if (d < bestD) { bestD = d; best = { id: b.id, resource, building: b }; }
      }
      return best;
    }
    const nodeKind = RESOURCE_NODE_KIND[resource];
    for (const n of state.nodes) {
      if (n.kind !== nodeKind || remainingOf(n) <= 0) continue;
      if (!isTargetConnected(state, n.id)) continue;
      if (hasActive(n.id)) continue;
      const d = distTiles(n.x + 0.5, n.y + 0.5, from.x, from.y);
      if (d < bestD) { bestD = d; best = { id: n.id, resource, node: n }; }
    }
    return best;
  };

  /** 같은 자원 종류 중 남아 있는 가장 가까운 대상 (활성 여부 무관) — 대기 재배치용 */
  const findAnyTarget = (resource: ResourceKind6, from: Pt, exceptId?: string): GatherTarget | null => {
    let best: GatherTarget | null = null;
    let bestD = Infinity;
    if (resource === 'veggie' || resource === 'fish') {
      for (const b of state.buildings) {
        if (BUILDING_RESOURCE[b.kind] !== resource || b.id === exceptId) continue;
        if (!isTargetConnected(state, b.id)) continue;
        const d = distTiles(b.x + b.w / 2, b.y + b.h / 2, from.x, from.y);
        if (d < bestD) { bestD = d; best = { id: b.id, resource, building: b }; }
      }
      return best;
    }
    const nodeKind = RESOURCE_NODE_KIND[resource];
    for (const n of state.nodes) {
      if (n.kind !== nodeKind || remainingOf(n) <= 0 || n.id === exceptId) continue;
      if (!isTargetConnected(state, n.id)) continue;
      const d = distTiles(n.x + 0.5, n.y + 0.5, from.x, from.y);
      if (d < bestD) { bestD = d; best = { id: n.id, resource, node: n }; }
    }
    return best;
  };

  /** 일꾼을 대상으로 출발시킨다 — 도착하면 활성 채취자 유무에 따라 채취·분산·대기 */
  const sendTo = (w: GatherWorker, target: GatherTarget) => {
    w.nodeId = target.id;
    w.focus = target.resource;
    w.hold = null;
    w.phase = 'toNode';
    w.timer = 0;
    w.waitSince = undefined;
    w.route = [];
    w.wp = 0;
    w.tx = w.gx;
    w.ty = w.gy;
  };

  /** 노드 옆에서 대기열에 선다 — 먼저 기다린 순서(waitSince)를 지키는 FIFO */
  const beginWait = (w: GatherWorker) => {
    w.phase = 'wait';
    w.hold = null;
    w.timer = 0;
    if (w.waitSince === undefined) w.waitSince = minute;
    w.route = [];
    w.wp = 0;
    w.tx = w.gx;
    w.ty = w.gy;
  };

  /**
   * 대기 일꾼이 설 자리 — 노드 바로 옆(사방·대각선)의 걸을 수 있는 타일 중 활성 일꾼 자리(기본 stand)를 뺀 곳.
   * 일꾼 번호로 자리를 정해 여럿이 한 점에만 겹치지 않고 노드 둘레에서 기다린다 (자리가 모자라면 겹침 허용).
   */
  const waitSeatTile = (target: GatherTarget, workerId: string): TileXY | null => {
    if (target.building) {
      // 2027-01-02 — 텃밭·낚시터(물 위 포함) 대기 자리: 건물 둘레의 걸을 수 있는 본섬 육지 타일
      const b = target.building;
      const stand = findEntranceTile(state, b);
      const active = list().find((w) => w.nodeId === target.id && w.phase === 'gather');
      const activeTile = active ? { x: Math.floor(active.gx), y: Math.floor(active.gy) } : null;
      const home = homeLand(state);
      const ring: TileXY[] = [];
      for (let i = 0; i < b.w; i += 1) ring.push({ x: b.x + i, y: b.y - 1 });
      for (let j = 0; j < b.h; j += 1) {
        ring.push({ x: b.x - 1, y: b.y + j });
        ring.push({ x: b.x + b.w, y: b.y + j });
      }
      for (let i = 0; i < b.w; i += 1) ring.push({ x: b.x + i, y: b.y + b.h });
      const cands = ring.filter((t) => {
        if (!isWalkableTile(state, t.x, t.y)) return false;
        if (!home.isHome(t.x, t.y)) return false;
        if (t.x === stand.x && t.y === stand.y) return false;
        return true;
      });
      if (cands.length === 0) return null;
      const num = Number(String(workerId).replace(/\D/g, '')) || 1;
      const start = ((num - 2) % cands.length + cands.length) % cands.length;
      for (let k = 0; k < cands.length; k += 1) {
        const t = cands[(start + k) % cands.length];
        if (activeTile && t.x === activeTile.x && t.y === activeTile.y) continue;
        return t;
      }
      return cands[start];
    }
    if (!target.node) return null;
    const node = target.node;
    const stand = nodeStandTile(state, node);
    const active = list().find((w) => w.nodeId === target.id && w.phase === 'gather');
    const activeTile = active ? { x: Math.floor(active.gx), y: Math.floor(active.gy) } : null;
    const cands: TileXY[] = [
      { x: node.x - 1, y: node.y },
      { x: node.x + 1, y: node.y },
      { x: node.x, y: node.y - 1 },
      { x: node.x - 1, y: node.y + 1 },
      { x: node.x + 1, y: node.y + 1 },
      { x: node.x - 1, y: node.y - 1 },
      { x: node.x + 1, y: node.y - 1 },
    ].filter((t) => {
      if (t.x < 0 || t.y < 0 || t.x >= state.island.width || t.y >= state.island.height) return false;
      if (state.island.tiles[t.y][t.x] === 'water') return false;
      if (state.buildings.some((b) => t.x >= b.x && t.x < b.x + b.w && t.y >= b.y && t.y < b.y + b.h && !(b.kind === 'stone-path' || b.kind === 'dock' || b.kind === 'bridge' || b.kind === 'shuttle-stop'))) return false;
      if (state.nodes.some((n) => n.x === t.x && n.y === t.y)) return false;
      if (t.x === stand.x && t.y === stand.y) return false;
      return true;
    });
    if (cands.length === 0) return null;
    const num = Number(String(workerId).replace(/\D/g, '')) || 1;
    const start = ((num - 2) % cands.length + cands.length) % cands.length;
    for (let k = 0; k < cands.length; k += 1) {
      const t = cands[(start + k) % cands.length];
      if (activeTile && t.x === activeTile.x && t.y === activeTile.y) continue;
      return t;
    }
    return cands[start];
  };

  /** 활성 슬롯을 물려받아 게이지를 채우기 시작한다 */
  const beginGather = (w: GatherWorker, resource: ResourceKind6) => {
    w.phase = 'gather';
    w.hold = null;
    w.timer = gatherMinutesFor(g, resource);
    w.waitSince = undefined;
    w.route = [];
    w.wp = 0;
    w.tx = w.gx;
    w.ty = w.gy;
  };

  /**
   * 담당 대상이 소진·소실됐을 때 같은 종류의 남은 대상으로 재할당한다.
   * 빈 곳(활성 채취자 없음) 우선 → 다 차 있으면 가장 가까운 곳에서 대기 → 같은 종류가 하나도 없으면 유휴(→ 모닥불).
   */
  const reassign = (w: GatherWorker, resource: ResourceKind6) => {
    w.focus = resource;
    const from = { x: w.gx, y: w.gy };
    const open = findOpenTarget(resource, from);
    const next = open ?? findAnyTarget(resource, from);
    if (next) { sendTo(w, next); return true; }
    w.nodeId = null;
    w.hold = null;
    w.phase = 'idle';
    w.timer = 0;
    w.waitSince = undefined;
    w.route = [];
    w.wp = 0;
    w.tx = w.gx;
    w.ty = w.gy;
    return false;
  };

  // 옛 저장 등에 같은 노드를 동시에 채취하는 활성 일꾼이 2명 이상 있으면 뒤쪽은 대기열로 내린다
  {
    const seenActive = new Set<string>();
    for (let i = 0; i < count; i += 1) {
      const w0 = g.workers[i];
      if (w0.phase !== 'gather' || !w0.nodeId) continue;
      if (seenActive.has(w0.nodeId)) beginWait(W(i));
      else seenActive.add(w0.nodeId);
    }
  }

  /** 2027-01-03 (v2.1.119) — 청소 일꾼이 이번 분에 치운 쓰레기 id */
  const removedTrash = new Set<string>();

  for (let i = 0; i < count; i += 1) {
    const orig = peek(i);
    let ww: GatherWorker | null = null;
    const touch = (): GatherWorker => {
      if (!ww) ww = W(i);
      return ww;
    };

    /* 2027-01-03 (v2.1.119) — 🧹 청소 일꾼: 쓰레기로 곧장 달려가지 않고 섬의 걸을 수 있는 땅을 랜덤하게
     * 순찰(patrol)하다가 반경 3칸 안에 쓰레기를 발견하면 다가가(toTrash) 1.5~2.5초간 빗자루로 치우고(sweep) 제거한다. */
    if (isCleanerWorker(orig)) {
      const liveTrash = () => state.trash.filter((t) => !removedTrash.has(t.id));
      if (orig.phase === 'sweep') {
        const target = liveTrash().find((t) => t.id === orig.cleanTargetId);
        if (!target) {
          const w = touch();
          w.focus = 'clean';
          w.phase = 'patrol';
          w.cleanTargetId = null;
          w.timer = 0;
          w.route = [];
          w.wp = 0;
          w.tx = w.gx;
          w.ty = w.gy;
          continue;
        }
        if (orig.timer - 1 > 0) {
          const w = touch();
          w.timer = orig.timer - 1;
          continue;
        }
        // 빗자루질 완료 — 쓰레기 제거
        removedTrash.add(target.id);
        const w = touch();
        w.focus = 'clean';
        w.phase = 'patrol';
        w.cleanTargetId = null;
        w.timer = 1;
        w.route = [];
        w.wp = 0;
        w.tx = w.gx;
        w.ty = w.gy;
        continue;
      }
      if (orig.phase === 'toTrash') {
        const target = liveTrash().find((t) => t.id === orig.cleanTargetId);
        if (!target) {
          const w = touch();
          w.focus = 'clean';
          w.phase = 'patrol';
          w.cleanTargetId = null;
          w.timer = 0;
          w.route = [];
          w.wp = 0;
          w.tx = w.gx;
          w.ty = w.gy;
          continue;
        }
        const w = touch();
        w.focus = 'clean';
        const cx = target.x + 0.5;
        const cy = target.y + 0.5;
        const dist = Math.hypot(w.gx - cx, w.gy - cy);
        if (dist <= 0.95) {
          // 쓰레기 바로 앞 — 빗자루로 치우기 시작
          w.phase = 'sweep';
          w.timer = sweepMinutesFor(w.id, target, minute);
          w.tx = cx;
          w.ty = cy;
          w.route = [];
          w.wp = 0;
          continue;
        }
        const end = w.route[w.route.length - 1];
        if (!(w.route.length > 0 && w.wp < w.route.length && end && Math.abs(end.x - cx) < 0.3 && Math.abs(end.y - cy) < 0.3)) {
          w.route = routeTo(state, { x: w.gx, y: w.gy }, { x: target.x, y: target.y });
          w.wp = 0;
          w.tx = cx;
          w.ty = cy;
        }
        const arrived = w.route.length === 0 || moveAlongRoute(w, w.route, workerMoveSpeed(w, speed));
        if (arrived) {
          w.gx = cx;
          w.gy = cy;
          w.tx = cx;
          w.ty = cy;
          w.route = [];
          w.wp = 0;
          w.phase = 'sweep';
          w.timer = sweepMinutesFor(w.id, target, minute);
        }
        continue;
      }
      // 순찰(patrol) — 주변 3칸 안에 쓰레기가 있으면 발견 → 다가가서 치우기
      let nearest: { id: string; x: number; y: number } | null = null;
      let nearestD = Infinity;
      for (const t of liveTrash()) {
        const d = Math.hypot(t.x + 0.5 - orig.gx, t.y + 0.5 - orig.gy);
        if (d <= CLEAN_DETECT_RADIUS && d < nearestD) {
          nearestD = d;
          nearest = t;
        }
      }
      if (nearest) {
        const w = touch();
        w.focus = 'clean';
        w.cleanTargetId = nearest.id;
        const cx = nearest.x + 0.5;
        const cy = nearest.y + 0.5;
        w.tx = cx;
        w.ty = cy;
        w.route = [];
        w.wp = 0;
        if (nearestD <= 0.95) {
          w.phase = 'sweep';
          w.timer = sweepMinutesFor(w.id, nearest, minute);
        } else {
          w.phase = 'toTrash';
        }
        continue;
      }
      // 쓰레기 없음 — 걸을 수 있는 땅을 랜덤하게 순찰한다 (도착하면 잠깐 쉬었다가 다음 목적지로)
      const w = touch();
      w.focus = 'clean';
      w.nodeId = null;
      w.hold = null;
      if (orig.phase !== 'patrol') {
        w.phase = 'patrol';
        w.route = [];
        w.wp = 0;
        w.timer = 0;
        w.tx = w.gx;
        w.ty = w.gy;
      }
      if (orig.timer > 0) {
        w.timer = orig.timer - 1;
        w.tx = w.gx;
        w.ty = w.gy;
        continue;
      }
      const curRoute = w.route;
      const hasPatrolRoute = curRoute.length > 0 && w.wp < curRoute.length;
      if (!hasPatrolRoute) {
        const dest = pickPatrolTile(state, { x: w.gx, y: w.gy }, minute * 131 + i * 977 + (Number(String(w.id).replace(/\D/g, '')) || 1));
        if (!dest) {
          w.timer = 3;
          w.tx = w.gx;
          w.ty = w.gy;
          continue;
        }
        w.route = routeTo(state, { x: w.gx, y: w.gy }, dest);
        w.wp = 0;
        w.tx = dest.x + 0.5;
        w.ty = dest.y + 0.5;
        if (w.route.length === 0) {
          w.timer = 2;
          continue;
        }
      }
      const arrived = moveAlongRoute(w, w.route, workerMoveSpeed(w, speed));
      if (arrived) {
        w.route = [];
        w.wp = 0;
        w.tx = w.gx;
        w.ty = w.gy;
        w.timer = 2 + ((minute + i * 3) % 4);
      }
      continue;
    }

    /** 들고 있는 자원을 보관소에 납품한다 — 자원 증가 + `+N` 팝업 + 담당 노드로 복귀(또는 같은 종류 재할당·유휴) */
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
      w.waitSince = undefined;
      if (w.nodeId) {
        const t = targetOf(state, w.nodeId);
        if (targetAlive(t)) {
          w.phase = 'toNode';
        } else {
          // 담당 노드가 소진·철거됐다 — 같은 종류 남은 노드로 재할당, 없으면 유휴(→ 모닥불)
          reassign(w, t?.resource ?? (w.focus as ResourceKind6));
        }
      } else if (w.hold) {
        // 땅 이동 명령 중 납품했으면 지정한 자리로 마저 간다
        w.nodeId = null;
        w.phase = 'toPoint';
      } else {
        w.phase = 'idle';
      }
    };

    /** 저장고 옆에 도착 — 잠깐 상자를 내려놓는 동작(unload)을 시작한다 (timer 가 다 되면 depositNow) */
    const beginUnload = () => {
      const w = touch();
      w.phase = 'unload';
      w.timer = UNLOAD_MINUTES;
      w.route = [];
      w.wp = 0;
      w.waitSince = undefined;
      w.tx = w.gx;
      w.ty = w.gy;
    };

    /** 지금 자리에서 가장 가까운 보관소 입구로 출발한다 — 보관소가 없으면 들고 기다린다 */
    const haulToWarehouse = () => {
      const w = touch();
      w.route = [];
      w.wp = 0;
      w.timer = 0;
      w.waitSince = undefined;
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
      if (w.route.length === 0) beginUnload();
    };

    if (orig.phase === 'unload') {
      // 저장고 앞에서 짐을 내려놓는 중 — timer 가 다 되면 자원 증가 + `+N` 팝업
      if (!(orig.carry > 0 && orig.carryKind)) {
        depositNow();
        continue;
      }
      if (orig.timer - 1 > 0) {
        const w = touch();
        w.timer = orig.timer - 1;
        continue;
      }
      depositNow();
      continue;
    }

    if (orig.phase === 'toWarehouse' || orig.phase === 'deposit') {
      // 들고 있는 자원을 보관소로 옮기는 중 (또는 보관소가 생기길 들고 기다리는 중)
      if (!(orig.carry > 0 && orig.carryKind)) {
        depositNow();
        continue;
      }
      // 2027-01-01 — 저장고 사방 인접 칸 중 최단 경로로 고른 면 하나를 목적지로 삼는다.
      // 가는 중에는 그 목적지를 그대로 따라가고(매 분 다익스트라 반복 없이), 목적지가 막히거나
      // 사라졌을 때만 다시 고른다.
      const destOf = (route: Pt[]) => {
        const d = route[route.length - 1];
        return d ? { x: Math.round(d.x - 0.5), y: Math.round(d.y - 0.5) } : null;
      };
      const destAdjacent = (t: TileXY | null): boolean =>
        !!t && warehouses(state).some((b) => warehouseAdjacentTiles(state, b).some((c) => c.x === t.x && c.y === t.y));
      const curDest = destOf(orig.route);
      const routeOk = orig.route.length > 0 && orig.wp < orig.route.length && destAdjacent(curDest);
      if (routeOk) {
        const w = touch();
        w.phase = 'toWarehouse';
        const arrived = moveAlongRoute(w, w.route, workerMoveSpeed(w, speed));
        if (arrived) beginUnload();
        continue;
      }
      const entrance = nearestWarehouseEntrance(state, { x: orig.gx, y: orig.gy });
      if (!entrance) {
        // 보관소가 0곳이거나 사방이 모두 막혔다 — 들고 제자리에서 기다린다 (길이 열리면 다음 분에 출발)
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
      const route = routeTo(state, { x: orig.gx, y: orig.gy }, entrance);
      if (route.length === 0) {
        // 이미 저장고 옆 칸에 서 있다 — 바로 내려놓는 동작으로
        const w = touch();
        w.phase = 'toWarehouse';
        w.route = [];
        w.wp = 0;
        beginUnload();
        continue;
      }
      const w = touch();
      w.phase = 'toWarehouse';
      w.route = route;
      w.wp = 0;
      const arrived = moveAlongRoute(w, w.route, workerMoveSpeed(w, speed));
      if (arrived) beginUnload();
      continue;
    }

    if (orig.phase === 'toPoint') {
      // 사용자가 땅을 눌러 지정한 자리로 이동 — 도착하면 그 자리에 머문다(hold 유지)
      const dest = orig.hold;
      if (!dest) {
        const w = touch();
        w.phase = 'idle';
        w.route = [];
        w.wp = 0;
        continue;
      }
      const dc = { x: dest.x + 0.5, y: dest.y + 0.5 };
      if (Math.hypot(orig.gx - dc.x, orig.gy - dc.y) < 0.02) {
        const w = touch();
        w.phase = 'idle';
        w.gx = dc.x;
        w.gy = dc.y;
        w.tx = dc.x;
        w.ty = dc.y;
        w.route = [];
        w.wp = 0;
        continue;
      }
      const w = touch();
      const destEnd = w.route[w.route.length - 1];
      if (w.route.length === 0 || w.wp >= w.route.length || !destEnd || Math.abs(destEnd.x - dc.x) > 0.6 || Math.abs(destEnd.y - dc.y) > 0.6) {
        w.route = routeTo(state, { x: w.gx, y: w.gy }, dest);
        w.wp = 0;
        w.tx = dc.x;
        w.ty = dc.y;
      }
      const arrived = w.route.length === 0 || moveAlongRoute(w, w.route, workerMoveSpeed(w, speed));
      if (arrived) {
        w.phase = 'idle';
        w.route = [];
        w.wp = 0;
        w.tx = w.gx;
        w.ty = w.gy;
      }
      continue;
    }

    if (orig.phase === 'idle' || orig.phase === 'toCampfire' || orig.phase === 'warm') {
      if (orig.carry > 0 && orig.carryKind) {
        // 들고 있는 자원이 있으면 먼저 보관소에 내려놓는다
        if (orig.phase !== 'toCampfire' && orig.phase !== 'warm') haulToWarehouse();
        else {
          const w = touch();
          w.phase = 'idle';
        }
        continue;
      }
      if (orig.hold) {
        // 땅 이동 명령으로 지정한 자리에 머문다 — 모닥불로 자동 복귀하지 않는다
        if (orig.phase !== 'idle' || orig.route.length > 0) {
          const w = touch();
          w.phase = 'idle';
          w.route = [];
          w.wp = 0;
          w.tx = orig.gx;
          w.ty = orig.gy;
        }
        continue;
      }
      const seat = seats[orig.id];
      if (!seat) {
        // 모닥불이 없거나 자리가 없으면 기존처럼 그 자리에서 안전 대기
        if (orig.phase !== 'idle') {
          const w = touch();
          w.phase = 'idle';
          w.route = [];
          w.wp = 0;
          w.tx = orig.gx;
          w.ty = orig.gy;
        }
        continue;
      }
      const sc = { x: seat.x + 0.5, y: seat.y + 0.5 };
      const atSeat = Math.hypot(orig.gx - sc.x, orig.gy - sc.y) < 0.02;
      if (orig.phase === 'warm' && atSeat) {
        // 불 쬐는 자리 유지 — 모닥불이 옮겨져 새 자리가 바뀌었으면 그때 다시 걸어간다
        if (orig.tx !== sc.x || orig.ty !== sc.y || orig.route.length > 0) {
          const w = touch();
          w.tx = sc.x;
          w.ty = sc.y;
          w.route = [];
          w.wp = 0;
        }
        continue;
      }
      const w = touch();
      if (atSeat) {
        w.phase = 'warm';
        w.gx = sc.x;
        w.gy = sc.y;
        w.tx = sc.x;
        w.ty = sc.y;
        w.route = [];
        w.wp = 0;
        w.timer = 0;
        w.waitSince = undefined;
        continue;
      }
      w.phase = 'toCampfire';
      const seatDest = w.route[w.route.length - 1];
      if (w.route.length === 0 || w.wp >= w.route.length || !seatDest || Math.abs(seatDest.x - sc.x) > 0.01 || Math.abs(seatDest.y - sc.y) > 0.01) {
        w.route = routeTo(state, { x: w.gx, y: w.gy }, seat);
        w.wp = 0;
        w.tx = sc.x;
        w.ty = sc.y;
      }
      const arrived = w.route.length === 0 || moveAlongRoute(w, w.route, speed);
      if (arrived) {
        w.phase = 'warm';
        w.gx = sc.x;
        w.gy = sc.y;
        w.tx = sc.x;
        w.ty = sc.y;
        w.route = [];
        w.wp = 0;
      }
      continue;
    }

    if (orig.phase === 'toNode') {
      const target = targetOf(state, orig.nodeId);
      if (!target || !targetAlive(target)) {
        // 노드가 소진·철거·미연결됐다 — 같은 종류 남은 노드로 재할당, 없으면 유휴
        const w = touch();
        reassign(w, target?.resource ?? (orig.focus as ResourceKind6));
        continue;
      }
      const w = touch();
      if (w.route.length === 0 || w.wp >= w.route.length) {
        w.route = routeTo(state, { x: w.gx, y: w.gy }, targetStandTile(state, target));
        w.wp = 0;
      }
      const done = w.route.length === 0 || moveAlongRoute(w, w.route, speed);
      if (done) {
        w.tx = w.gx;
        w.ty = w.gy;
        w.route = [];
        w.wp = 0;
        if (hasActive(target.id, w.id)) {
          // 이미 다른 일꾼이 활성 채취 중 — ① 빈 같은 종류 노드로 자동 분산, ② 없으면 옆에서 대기
          const open = findOpenTarget(target.resource, { x: w.gx, y: w.gy });
          if (open && open.id !== target.id) {
            sendTo(w, open);
          } else {
            beginWait(w);
          }
        } else {
          beginGather(w, target.resource);
        }
      }
      continue;
    }

    if (orig.phase === 'wait') {
      const target = targetOf(state, orig.nodeId);
      if (!target || !targetAlive(target)) {
        // 노드가 소진·철거·미연결됐다 — 대기하던 일꾼도 같은 종류 남은 노드로 자동 재할당
        const w = touch();
        reassign(w, target?.resource ?? (orig.focus as ResourceKind6));
        continue;
      }
      // 노드 옆 대기 자리로 걸어가 서서 기다린다 (이미 자리에 있으면 그대로)
      const seat = waitSeatTile(target, orig.id);
      if (seat) {
        const sc = { x: seat.x + 0.5, y: seat.y + 0.5 };
        const atSeat = Math.hypot(orig.gx - sc.x, orig.gy - sc.y) < 0.04;
        if (!atSeat) {
          const w = touch();
          const dest = w.route[w.route.length - 1];
          if (w.route.length === 0 || w.wp >= w.route.length || !dest || Math.abs(dest.x - sc.x) > 0.01 || Math.abs(dest.y - sc.y) > 0.01) {
            w.route = routeTo(state, { x: w.gx, y: w.gy }, seat);
            w.wp = 0;
            w.tx = sc.x;
            w.ty = sc.y;
          }
          const arrived = w.route.length === 0 || moveAlongRoute(w, w.route, speed);
          if (arrived) {
            w.gx = sc.x;
            w.gy = sc.y;
            w.tx = sc.x;
            w.ty = sc.y;
            w.route = [];
            w.wp = 0;
          }
        }
      }
      // 활성 슬롯이 빈 상태면 아래 후처리에서 FIFO 1순위가 즉시 승계한다
      continue;
    }

    if (orig.phase === 'gather') {
      const target = targetOf(state, orig.nodeId);
      if (!target || !targetAlive(target)) {
        const w = touch();
        reassign(w, target?.resource ?? (orig.focus as ResourceKind6));
        continue;
      }
      // 방어 — 같은 대상에 다른 활성 채취자가 있으면 게이지를 채우지 않고 분산/대기로 물러난다
      if (hasActive(target.id, orig.id)) {
        const w = touch();
        const open = findOpenTarget(target.resource, { x: w.gx, y: w.gy });
        if (open && open.id !== target.id) sendTo(w, open);
        else beginWait(w);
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
      w.waitSince = undefined;
      w.carryKind = target.resource;
      w.focus = target.resource;
      // 게이지 1회 = 1회 채취량(기본+강화 = carryCap)만큼 한 번에 캔다 — 노드 잔량만큼만 (텃밭·낚시터 건물은 한정 없음)
      w.carry = target.node ? Math.min(carryMax, remainingOf(target.node)) : carryMax;
      if (target.node) remainingById.set(target.node.id, remainingOf(target.node) - w.carry);
      haulToWarehouse();
      continue;
    }
  }

  // ── 후처리 1: 이번 틱에 소진된 노드에 있던 활성·대기·복귀 일꾼 전원을 같은 종류 남은 노드로 재할당 ──
  {
    for (let i = 0; i < count; i += 1) {
      const w0 = peek(i);
      if (!w0.nodeId) continue;
      const t = targetOf(state, w0.nodeId);
      if (targetAlive(t)) continue;
      const res = t?.resource ?? (w0.focus as ResourceKind6);
      if (w0.carry > 0 && w0.carryKind) {
        // 들고 있는 짐은 보존 — 먼저 저장고에 납품하고, 다음 담당지만 같은 종류로 찾아 둔다 (없으면 null)
        const from = { x: w0.gx, y: w0.gy };
        const next = findOpenTarget(res, from) ?? findAnyTarget(res, from, w0.nodeId);
        const w = W(i);
        w.focus = res;
        w.nodeId = next ? next.id : null;
      } else {
        const w = W(i);
        reassign(w, res);
      }
    }
  }

  // ── 후처리 2: 활성 채취자가 비어 버린 대상은 FIFO 대기 1순위가 같은 틱에 즉시 승계 (바통 터치) ──
  {
    const waitTargets: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < count; i += 1) {
      const w = peek(i);
      if (w.phase === 'wait' && w.nodeId && !seen.has(w.nodeId)) {
        seen.add(w.nodeId);
        waitTargets.push(w.nodeId);
      }
    }
    for (const id of waitTargets) {
      if (hasActive(id)) continue;
      const t = targetOf(state, id);
      if (!targetAlive(t)) continue;
      let best = -1;
      let bestSince = Infinity;
      for (let i = 0; i < count; i += 1) {
        const w = peek(i);
        if (w.nodeId !== id || w.phase !== 'wait') continue;
        const since = w.waitSince ?? 0;
        if (since < bestSince) { bestSince = since; best = i; }
      }
      if (best < 0) continue;
      const w = W(best);
      beginGather(w, t!.resource);
    }
  }

  const deltaKeys = Object.keys(resourceDelta).length > 0;
  // 2027-01-01 — 잔량이 0 이 된 노드는 맵·목록에서 완전히 사라진다 (빈 땅이 되어 통행·건설 가능)
  const remainingAfter = (n: ResourceNode) => (remainingById.has(n.id) ? remainingById.get(n.id)! : nodeRemaining(n));
  const nodesChanged = remainingById.size > 0 || state.nodes.some((n) => nodeRemaining(n) <= 0);
  if (!workers && !storeChanged && !nodesChanged && !deltaKeys && removedTrash.size === 0) return state;
  const funded = deltaKeys ? applyResourceDelta(state, resourceDelta) : state;
  let next: IslandState = {
    ...funded,
    ...(removedTrash.size > 0 ? { trash: state.trash.filter((t) => !removedTrash.has(t.id)) } : {}),
    nodes: nodesChanged
      ? state.nodes
          .filter((n) => remainingAfter(n) > 0)
          .map((n) => (remainingById.has(n.id) ? { ...n, remaining: remainingById.get(n.id) } : n))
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
    const add = popups.map((p) => {
      // 2027-01-02 사용자 요청 "낚시랑 채소를 저장고에 넣으면 코인이 증가되도록 하고 애니메이션도 코인이 증가하는걸로"
      // — 금광석 · 채소 · 물고기 모두 저장고에 납품하면 즉시 코인으로 바뀌고 팝업도 코인으로 통일한다
      const coinKind = p.kind === 'gold' || p.kind === 'veggie' || p.kind === 'fish';
      return {
        id: nextId++,
        kind: 'coin' as const,
        gx: p.gx,
        gy: p.gy,
        // 2027-01-02 사용자 요청 "코인을 여러개 보여주지 않아도 되. +숫자 형태로만" — 코인 반납은 `+숫자`만
        text: coinKind ? `+${p.qty * RESOURCE_INFO[p.kind].price}` : p.kind === 'iron' ? `+${p.qty}` : `${RESOURCE_INFO[p.kind].emoji} +${p.qty}`,
        born: minute,
        ttl: 16,
        res: coinKind ? ('gold' as const) : p.kind,
      };
    });
    next = {
      ...next,
      sim: {
        ...next.sim,
        fx: [...next.sim.fx, ...add].slice(-32),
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

/** 도구 강화(자원별) · 운반량 확장 · 보관함 확장 (+ 가게·마케팅·배 강화) */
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

export interface ResourceUpgradeResult {
  ok: boolean;
  state: IslandState;
  kind: ResourceKind6;
  level?: number;
  cost?: number;
  reason?: 'max' | 'coin';
}

/**
 * 자원 하나의 채취 강화 — 그 자원만 한 단계 오른다 (10 → 8 → 6 → 4 → 2.5초).
 * 지금 그 자원을 캐던 일꾼의 남은 게이지(timer)가 새 주기보다 길면 새 주기에 맞춰 줄인다
 * (그대로 두면 게이지 분모만 짧아져 진행률이 0 으로 떨어졌다가 다시 차오른다).
 */
export function upgradeResourceGather(state: IslandState, kind: ResourceKind6): ResourceUpgradeResult {
  const g = state.gather;
  const cost = resourceUpgradeCostFor(g, kind);
  if (cost === null) return { ok: false, state, kind, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, kind, cost, reason: 'coin' };
  const funded = applyResourceDelta(state, { coin: -cost });
  const level = resourceLevel(g, kind) + 1;
  const resourceLv: Record<ResourceKind6, number> = { ...emptyResourceLv(), ...(g.resourceLv ?? {}), [kind]: level };
  const nextGather: GatherState = { ...g, resourceLv };
  const cap = gatherMinutesFor(nextGather, kind);
  let workers = g.workers;
  if (g.workers.some((w) => w.timer > cap && targetOf(state, w.nodeId)?.resource === kind)) {
    workers = g.workers.map((w) => (w.timer > cap && targetOf(state, w.nodeId)?.resource === kind ? { ...w, timer: cap } : w));
  }
  return { ok: true, state: { ...funded, gather: { ...nextGather, workers } }, kind, level, cost };
}

export interface AssignResult {
  ok: boolean;
  state: IslandState;
  nodeId: string;
  workerId?: string;
  cost?: number;
  reason?: 'missing' | 'no-idle' | 'max' | 'coin' | 'none' | 'occupied' | 'unreachable';
}

/**
 * 이 대상(자원 노드·텃밭·낚시터)에서 **지금 게이지를 채우고 있는 활성 채취자** — 없으면 null.
 * 스타크래프트식 개편(2027-01-02): 같은 노드에 여러 일꾼이 배정·대기할 수 있고,
 * 실제로 게이지를 채우는 활성 일꾼은 언제나 1명뿐이다. (배정 자체를 막지 않는다)
 */
export function activeGathererAt(state: Pick<IslandState, 'gather'>, targetId: string, exceptWorkerId?: string): GatherWorker | null {
  for (const w of state.gather?.workers ?? []) {
    if (w.nodeId === targetId && w.phase === 'gather' && w.id !== exceptWorkerId) return w;
  }
  return null;
}

/** 호환용 — 이제 '점유'는 활성 채취자가 있다는 뜻일 뿐 배치를 막지 않는다 */
export function nodeOccupant(state: Pick<IslandState, 'gather'>, targetId: string, exceptWorkerId?: string): GatherWorker | null {
  return activeGathererAt(state, targetId, exceptWorkerId);
}

export function isTargetOccupied(state: Pick<IslandState, 'gather'>, targetId: string, exceptWorkerId?: string): boolean {
  return nodeOccupant(state, targetId, exceptWorkerId) !== null;
}

/**
 * 배정 시 자동 분산 — 같은 자원 종류 중 **활성 채취자가 없는(비어 있는)** 가장 가까운 대상.
 * 배정하려는 대상에 이미 활성 채취자가 있으면 이 빈 대상을 우선 고른다 (없으면 원래 대상에서 대기).
 */
function nearestOpenTargetForAssignment(
  state: IslandState,
  resource: ResourceKind6,
  from: Pt,
  excludeId?: string,
  exceptWorkerId?: string,
): GatherTarget | null {
  let best: GatherTarget | null = null;
  let bestD = Infinity;
  if (resource === 'veggie' || resource === 'fish') {
    for (const b of state.buildings) {
      if (BUILDING_RESOURCE[b.kind] !== resource || b.id === excludeId) continue;
      if (!isTargetConnected(state, b.id)) continue;
      if (activeGathererAt(state, b.id, exceptWorkerId)) continue;
      const d = distTiles(b.x + b.w / 2, b.y + b.h / 2, from.x, from.y);
      if (d < bestD) { bestD = d; best = { id: b.id, resource, building: b }; }
    }
    return best;
  }
  const nodeKind = RESOURCE_NODE_KIND[resource];
  for (const n of state.nodes) {
    if (n.kind !== nodeKind || nodeRemaining(n) <= 0 || n.id === excludeId) continue;
    if (!isTargetConnected(state, n.id)) continue;
    if (activeGathererAt(state, n.id, exceptWorkerId)) continue;
    const d = distTiles(n.x + 0.5, n.y + 0.5, from.x, from.y);
    if (d < bestD) { bestD = d; best = { id: n.id, resource, node: n }; }
  }
  return best;
}

/** 그 자원 종류에 일할 대상(본섬과 이어진 노드 잔량>0 또는 텃밭·낚시터 건물)이 하나라도 있는지 */
function hasTargetOfResource(state: IslandState, resource: ResourceKind6): boolean {
  if (resource === 'veggie' || resource === 'fish') {
    return state.buildings.some((b) => BUILDING_RESOURCE[b.kind] === resource && isTargetConnected(state, b.id));
  }
  return state.nodes.some((n) => n.kind === RESOURCE_NODE_KIND[resource] && nodeRemaining(n) > 0 && isTargetConnected(state, n.id));
}

/**
 * 대기 중인 일꾼 중 담당 대상의 활성 슬롯이 비어 있으면 FIFO 1순위를 즉시 채취로 승계한다.
 * 해고·배치 해제·명령 변경으로 활성 일꾼이 빠진 바로 그 순간 대기 1순위가 이어받도록 상태 함수에서 부른다.
 */
export function promoteWaiters(state: IslandState): IslandState {
  const g = state.gather;
  if (!g || !Array.isArray(g.workers)) return state;
  if (!g.workers.some((w) => w.phase === 'wait' && w.nodeId)) return state;
  let workers: GatherWorker[] | null = null;
  const W = (i: number): GatherWorker => {
    if (!workers) workers = g.workers.map(cloneWorker);
    return workers[i];
  };
  const peek = (i: number): GatherWorker => (workers ? workers[i] : g.workers[i]);
  const n = g.workers.length;
  const targets: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < n; i += 1) {
    const w = g.workers[i];
    if (w.phase === 'wait' && w.nodeId && !seen.has(w.nodeId)) {
      seen.add(w.nodeId);
      targets.push(w.nodeId);
    }
  }
  for (const id of targets) {
    const t = targetOf(state, id);
    if (!t || (t.node && nodeRemaining(t.node) <= 0) || !isTargetConnected(state, id)) continue;
    let active = false;
    for (let i = 0; i < n; i += 1) {
      const w = peek(i);
      if (w.nodeId === id && w.phase === 'gather') { active = true; break; }
    }
    if (active) continue;
    let best = -1;
    let bestSince = Infinity;
    for (let i = 0; i < n; i += 1) {
      const w = peek(i);
      if (w.nodeId !== id || w.phase !== 'wait') continue;
      const since = w.waitSince ?? 0;
      if (since < bestSince) { bestSince = since; best = i; }
    }
    if (best < 0) continue;
    const w = W(best);
    w.phase = 'gather';
    w.hold = null;
    w.timer = gatherMinutesFor(g, t.resource);
    w.waitSince = undefined;
    w.route = [];
    w.wp = 0;
    w.tx = w.gx;
    w.ty = w.gy;
  }
  if (!workers) return state;
  return { ...state, gather: { ...g, workers } };
}

function startWorking(w: GatherWorker, node: ResourceNode): GatherWorker {
  return startWorkingAt(w, node.id, NODE_KIND_RESOURCE[node.kind]);
}

function startWorkingAt(w: GatherWorker, targetId: string, focus: ResourceKind6): GatherWorker {
  if (w.carry > 0) {
    // 아직 나를 자원이 있으면 먼저 납품한 뒤 새 작업지로 간다
    return { ...w, nodeId: targetId, focus, hold: null, waitSince: undefined };
  }
  // 옛 목적지(tx/ty)를 현재 위치로 되돌린다 — 남겨 두면 표시 위치가 옛 방향으로 당겨져 튄다
  return { ...w, nodeId: targetId, focus, hold: null, phase: 'toNode', route: [], wp: 0, timer: 0, waitSince: undefined, tx: w.gx, ty: w.gy };
}

/** 유휴 일꾼 한 명을 이 노드에 배치 (없으면 reason 'no-idle') — 이미 다른 일꾼이 채취 중이어도 배치된다 (도착하면 자동 분산 또는 대기) */
export function assignWorkerToNode(state: IslandState, nodeId: string): AssignResult {
  let target = targetOf(state, nodeId);
  if (!target) return { ok: false, state, nodeId, reason: 'missing' };
  if (!isTargetConnected(state, nodeId)) return { ok: false, state, nodeId, reason: 'unreachable' };
  if (target.node && nodeRemaining(target.node) <= 0) return { ok: false, state, nodeId, reason: 'none' };
  const g = state.gather;
  const idx = g.workers.findIndex((w) => !w.nodeId);
  if (idx < 0) return { ok: false, state, nodeId, reason: 'no-idle' };
  const cur = g.workers[idx];
  // 이미 다른 일꾼이 활성 채취 중이면 빈 같은 종류 노드로 자동 분산 우선
  if (activeGathererAt(state, target.id, cur.id)) {
    const alt = nearestOpenTargetForAssignment(state, target.resource, { x: cur.gx, y: cur.gy }, undefined, cur.id);
    if (alt) target = alt;
  }
  const workers = g.workers.map((w, i) => (i === idx ? startWorkingAt(w, target.id, target.resource) : w));
  return {
    ok: true,
    state: { ...state, gather: { ...g, workers } },
    nodeId,
    workerId: workers[idx].id,
  };
}

/** 일꾼 한 명을 지정한 노드로 옮긴다 — 이미 다른 일꾼이 채취 중이어도 배치된다 (도착하면 자동 분산 또는 대기) */
export function moveWorkerToNode(state: IslandState, workerId: string, nodeId: string): AssignResult {
  let target = targetOf(state, nodeId);
  if (!target) return { ok: false, state, nodeId, reason: 'missing' };
  if (!isTargetConnected(state, nodeId)) return { ok: false, state, nodeId, reason: 'unreachable' };
  if (target.node && nodeRemaining(target.node) <= 0) return { ok: false, state, nodeId, reason: 'none' };
  const g = state.gather;
  const idx = g.workers.findIndex((w) => w.id === workerId);
  if (idx < 0) return { ok: false, state, nodeId, reason: 'missing' };
  if (g.workers[idx].nodeId === nodeId) return { ok: true, state, nodeId, workerId };
  const cur = g.workers[idx];
  // 이미 다른 일꾼이 활성 채취 중이면 빈 같은 종류 노드로 자동 분산 우선
  if (activeGathererAt(state, target.id, workerId)) {
    const alt = nearestOpenTargetForAssignment(state, target.resource, { x: cur.gx, y: cur.gy }, undefined, workerId);
    if (alt) target = alt;
  }
  const workers = g.workers.map((w, i) => (i === idx ? startWorkingAt(w, target.id, target.resource) : w));
  // 원래 노드에서 활성 채취자였으면 그 노드의 대기 1순위가 즉시 승계한다
  const nextState = promoteWaiters({ ...state, gather: { ...g, workers } });
  return { ok: true, state: nextState, nodeId, workerId };
}

/** 다른 노드에서 일꾼 1명을 데려와 이 노드에 배치 — 일꾼이 많은 노드 우선 · 같으면 이 노드에서 가까운 노드 */
export function transferWorkerToNode(state: IslandState, nodeId: string): AssignResult {
  const target = targetOf(state, nodeId);
  if (!target) return { ok: false, state, nodeId, reason: 'missing' };
  if (!isTargetConnected(state, nodeId)) return { ok: false, state, nodeId, reason: 'unreachable' };
  if (target.node && nodeRemaining(target.node) <= 0) return { ok: false, state, nodeId, reason: 'none' };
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
  const pick = candidates.find((w) => w.phase === 'wait')
    ?? candidates.find((w) => w.carry <= 0 && w.phase !== 'gather')
    ?? candidates[candidates.length - 1];
  if (!pick) return { ok: false, state, nodeId, reason: 'none' };
  let dest = target;
  if (activeGathererAt(state, target.id, pick.id)) {
    const alt = nearestOpenTargetForAssignment(state, target.resource, { x: pick.gx, y: pick.gy }, undefined, pick.id);
    if (alt) dest = alt;
  }
  const workers = g.workers.map((w) => (w.id === pick.id ? startWorkingAt(w, dest.id, dest.resource) : w));
  const nextState = promoteWaiters({ ...state, gather: { ...g, workers } });
  return { ok: true, state: nextState, nodeId, workerId: pick.id };
}

/** 이 노드에서 일꾼 1명 빼기 (유휴로 — 가장 가까운 보관소에서 대기) */
export function removeWorkerFromNode(state: IslandState, nodeId: string): AssignResult {
  const g = state.gather;
  const atNode = g.workers.filter((w) => w.nodeId === nodeId);
  if (atNode.length === 0) return { ok: false, state, nodeId, reason: 'none' };
  // 대기 중인 일꾼 → 활성이 아닌 일꾼 → 마지막 활성 일꾼 순으로 고른다 (활성이 빠지면 대기 1순위가 승계)
  const pick = atNode.find((w) => w.phase === 'wait')
    ?? atNode.find((w) => w.phase !== 'gather' && w.carry <= 0)
    ?? atNode.find((w) => w.phase === 'gather')
    ?? atNode[atNode.length - 1];
  const workers = g.workers.map((w) =>
    w.id === pick.id
      ? {
          ...w,
          focus: w.focus === 'clean' ? ('wood' as const) : w.focus,
          cleanTargetId: null,
          nodeId: null,
          hold: null,
          phase: (w.carry > 0 ? 'toWarehouse' : 'idle') as GatherWorker['phase'],
          route: [],
          wp: 0,
          timer: 0,
          waitSince: undefined,
          tx: w.gx,
          ty: w.gy,
        }
      : w,
  );
  const nextState = promoteWaiters({ ...state, gather: { ...g, workers } });
  return { ok: true, state: nextState, nodeId, workerId: pick.id };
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
          focus: w.focus === 'clean' ? ('wood' as const) : w.focus,
          cleanTargetId: null,
          nodeId: null,
          hold: null,
          phase: (w.carry > 0 ? 'toWarehouse' : 'idle') as GatherWorker['phase'],
          route: [],
          wp: 0,
          timer: 0,
          waitSince: undefined,
          tx: w.gx,
          ty: w.gy,
        }
      : w,
  );
  const nextState = promoteWaiters({ ...state, gather: { ...g, workers } });
  return { ok: true, state: nextState, nodeId: cur.nodeId ?? '', workerId };
}

/** 일꾼을 모닥불로 보낸다 — 담당 노드·땅 이동·청소를 풀면 유휴 규칙으로 모닥불 둘레 자리로 걸어간다 */
export function sendWorkerToCampfire(state: IslandState, workerId: string): AssignResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, nodeId: '', reason: 'missing' };
  if (!hasCampfire(state)) return { ok: false, state, nodeId: '', reason: 'none' };
  const workers = g.workers.map((w) =>
    w.id === workerId
      ? { ...w, focus: w.focus === 'clean' ? ('wood' as const) : w.focus, nodeId: null, hold: null, cleanTargetId: null, phase: (w.carry > 0 ? 'toWarehouse' : 'idle') as GatherWorker['phase'], route: [], wp: 0, timer: 0, tx: w.gx, ty: w.gy }
      : w,
  );
  return { ok: true, state: { ...state, gather: { ...g, workers } }, nodeId: '', workerId };
}

/** 2027-01-03 (v2.1.119) — 🧹 청소 업무 배정: 일꾼이 섬을 랜덤 순찰하며 근처 쓰레기를 발견해 치운다 */
export function assignWorkerToClean(state: IslandState, workerId: string): AssignResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, nodeId: '', reason: 'missing' };
  const workers = g.workers.map((w) =>
    w.id === workerId
      ? {
          ...w,
          focus: 'clean' as const,
          nodeId: null,
          hold: null,
          carry: 0,
          carryKind: null,
          cleanTargetId: null,
          phase: 'patrol' as const,
          route: [],
          wp: 0,
          timer: 0,
          waitSince: undefined,
          tx: w.gx,
          ty: w.gy,
        }
      : w,
  );
  const nextState = promoteWaiters({ ...state, gather: { ...g, workers } });
  return { ok: true, state: nextState, nodeId: '', workerId };
}

/** 일꾼을 지정한 땅 타일로 이동시킨다 — 도착하면 그 자리에 머문다. 갈 수 없는 땅이면 'unreachable' */
export function moveWorkerToPoint(state: IslandState, workerId: string, tile: TileXY): AssignResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, nodeId: '', reason: 'missing' };
  if (!isWalkableTile(state, tile.x, tile.y) || !homeLand(state).isHome(tile.x, tile.y)) {
    return { ok: false, state, nodeId: '', reason: 'unreachable' };
  }
  const route = routeTo(state, { x: cur.gx, y: cur.gy }, tile);
  const already = Math.hypot(cur.gx - (tile.x + 0.5), cur.gy - (tile.y + 0.5)) < 0.6;
  if (route.length === 0 && !already) return { ok: false, state, nodeId: '', reason: 'unreachable' };
  const workers = g.workers.map((w) =>
    w.id === workerId
      ? { ...w, focus: w.focus === 'clean' ? ('wood' as const) : w.focus, nodeId: null, hold: { x: tile.x, y: tile.y }, cleanTargetId: null, phase: 'toPoint' as GatherWorker['phase'], route, wp: 0, timer: 0, tx: tile.x + 0.5, ty: tile.y + 0.5 }
      : w,
  );
  return { ok: true, state: { ...state, gather: { ...g, workers } }, nodeId: '', workerId };
}

/** 일꾼 해고 — 마지막 1명은 남긴다 (전부 없으면 채취가 막힌다) */
export function fireWorker(state: IslandState, workerId: string): AssignResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur || g.workers.length <= 1) return { ok: false, state, nodeId: '', reason: 'missing' };
  const workers = g.workers.filter((w) => w.id !== workerId);
  // 해고된 일꾼이 활성 채취자였으면 같은 노드의 대기 1순위가 즉시 승계한다
  const nextState = promoteWaiters({ ...state, gather: { ...g, workers } });
  return { ok: true, state: nextState, nodeId: cur.nodeId ?? '', workerId };
}

export interface HireWorkerResult {
  ok: boolean;
  state: IslandState;
  workerId?: string;
  cost?: number;
  reason?: 'max' | 'coin' | 'occupied' | 'unreachable';
}

/**
 * 일꾼 증원 — 새 일꾼은 **모닥불 옆 빈 자리**에서 나타난다 (모닥불이 없을 때만 보관소 입구 → 섬 중앙).
 *  - `nodeId` 를 주면 그 노드에 배치 — 모닥불 옆에서 출발해(`toNode`) 걸어간 뒤 도착하면
 *    활성 채취자가 있으면 빈 같은 종류 노드로 자동 분산, 없으면 옆에서 대기한다 (이미 채취 중이어도 배치된다)
 *  - 없으면 유휴 고용 — 모닥불 옆에서 `idle` 로 기다린다(다음 분 모닥불 둘레 자리로 모여 불을 쫜다). 자원 자동 지정은 없다
 */
export function hireWorker(state: IslandState, nodeId?: string | null, campfireId?: string | null): HireWorkerResult {
  const g = state.gather;
  const cost = workerHireCost(g.workers.length);
  if (cost === null) return { ok: false, state, reason: 'max' };
  let target: GatherTarget | undefined;
  if (nodeId) {
    target = targetOf(state, nodeId);
    if (!target) return { ok: false, state, cost, reason: 'max' };
    if (!isTargetConnected(state, nodeId)) return { ok: false, state, cost, reason: 'unreachable' };
  }
  // 2027-01-02 사용자 요청 — 모닥불 유휴 8명 제한 제거: 자리가 모자라면 바깥 링으로 시계방향 계속 늘어선다
  if (state.resources.coin < cost) return { ok: false, state, cost, reason: 'coin' };
  // 스폰은 선택한 모닥불 옆 (없으면 담당 노드와 가까운 모닥불 · 시작 모닥불 · 모닥불이 없으면 보관소 입구)
  const spawnTile = workerSpawnTile(state, target ?? null, campfireId);
  const startPt = { x: spawnTile.x + 0.5, y: spawnTile.y + 0.5 };
  if (target && activeGathererAt(state, target.id)) {
    // 이미 활성 채취 중이면 빈 같은 종류 노드로 자동 분산 우선 (없으면 그 노드에서 대기)
    const alt = nearestOpenTargetForAssignment(state, target.resource, startPt, undefined, `worker-${Math.max(g.nextWorkerNo, g.workers.length + 1)}`);
    if (alt) target = alt;
  }
  const no = Math.max(g.nextWorkerNo, g.workers.length + 1);
  const worker = makeWorker(no, target ? target.resource : 'wood', startPt.x, startPt.y, target ? target.id : null);
  const funded = applyResourceDelta(state, { coin: -cost });
  // (모닥불별 유휴 cap 은 호출 전에 위에서 검사했다)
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
  reason?: 'missing' | 'no-node' | 'occupied';
}

/** 일꾼 한 명의 담당 자원을 바꾼다 — 그 자원에서 가장 가까운 노드로 고정 배치 (이미 채취 중이면 도착 후 분산·대기) */
export function setWorkerFocus(state: IslandState, workerId: string, focus: ResourceKind6): FocusResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, reason: 'missing' };
  // 텃밭(채소)·낚시터(물고기)는 자원 노드가 아니라 건설한 건물에서 일한다
  if (focus === 'veggie' || focus === 'fish') {
    const openBuilding = nearestOpenTargetForAssignment(state, focus, { x: cur.gx, y: cur.gy }, undefined, workerId)?.building;
    const building = openBuilding ?? nearestWorkBuilding(state, focus, { x: cur.gx, y: cur.gy });
    if (!building) return { ok: false, state, focus, workerId, reason: 'no-node' };
    const workers = g.workers.map((w) => (w.id === workerId ? startWorkingAt(w, building.id, focus) : w));
    return { ok: true, state: promoteWaiters({ ...state, gather: { ...g, workers } }), focus, workerId, nodeId: building.id };
  }
  const open = nearestOpenTargetForAssignment(state, focus, { x: cur.gx, y: cur.gy }, undefined, workerId);
  const home = homeLand(state);
  const connectedNodes = state.nodes.filter((n) => home.isHome(n.x, n.y));
  const node = open?.node ?? nearestNodeOfKind(connectedNodes, RESOURCE_NODE_KIND[focus], { x: cur.gx, y: cur.gy });
  if (!node) return { ok: false, state, focus, workerId, reason: 'no-node' };
  const workers = g.workers.map((w) => (w.id === workerId ? startWorking(w, node) : w));
  return { ok: true, state: promoteWaiters({ ...state, gather: { ...g, workers } }), focus, workerId, nodeId: node.id };
}

/** 일꾼 한 명을 담당 자원의 다음 자원 노드로 순환 — 그 자원에 일할 대상이 있는 곳까지 건너뛴다 */
export function cycleWorkerFocus(state: IslandState, workerId: string): FocusResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, reason: 'missing' };
  const startIdx = RESOURCE_ORDER.indexOf(cur.focus as ResourceKind6);
  for (let step = 1; step <= RESOURCE_ORDER.length; step += 1) {
    const next = RESOURCE_ORDER[(startIdx + step) % RESOURCE_ORDER.length];
    if (hasTargetOfResource(state, next)) return setWorkerFocus(state, workerId, next);
  }
  return { ok: false, state, reason: 'no-node' };
}
