/**
 * 봉봉 아일랜드 Phase 13 — 스타크래프트식 자원 채취 · 자원 보관함 · 시장 판매 · 전환 · 업그레이드.
 *
 * 사용자 요구(2026-12-31):
 *  - 자원 6종(나무·돌·철광석·금광석·텃밭 채소·해안 물고기)을 Day 1 / Lv.1 부터 레벨 제한 없이 해금
 *  - 일꾼이 노드 ↔ 자원 보관함을 물리적으로 왕복하며 자동 채취·보관 (시작 일꾼 2명)
 *  - 보관함 용량(warehouseCap) 안에 6종 자원을 통합 보관 · 보관함이 가득 차면 일꾼이 멈춘다
 *  - 노드 탭 = 퀵 보너스 +1 (자동 채취를 막지 않는다 — 노드를 고갈시키지 않고 20게임분 쿨다운만)
 *  - 시장 판매(코인) · 채소/물고기 → 식자재 전환 · 목재/돌/철광석 → 건설 자재 전환
 *  - 업그레이드: 도구 강화(채취 주기 ↓) · 운반량 확장 · 보관함 확장 · 일꾼 증원
 *
 * 여기 있는 함수는 모두 순수 함수다 (원래 상태를 건드리지 않고 새 상태를 돌려준다).
 */
import { absoluteDay, findEntranceTile, findRoute, type Pt, type TileXY } from './layout';
import { applyResourceDelta } from './resources';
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

/* ---------- 수치 (Phase 13 기본값 — 현황 문서에 기록) ---------- */

/** 시작 일꾼 수 */
export const START_WORKERS = 2;
/** 최대 일꾼 수 */
export const MAX_WORKERS = 8;
/** 자원 보관함 시작 용량 150칸 · 확장 Lv.1~5 */
export const WAREHOUSE_CAPS = [150, 250, 400, 600, 900] as const;
/** 운반량 Lv.1~5 (한 번 왕복에 나르는 양) */
export const CARRY_CAPS = [5, 8, 11, 14, 17] as const;
/** 도구 강화 Lv.1~5 — 노드에서 캐는 시간(게임 분) */
export const GATHER_MINUTES = [8, 7, 6, 5, 4] as const;
/** 최대 업그레이드 레벨 */
export const MAX_GATHER_LEVEL = 5;
/** 업그레이드 비용 — Lv.n → n+1 (인덱스 n-1) */
export const GATHER_UPGRADE_COSTS: Record<'speed' | 'carry' | 'warehouse', readonly number[]> = {
  speed: [150, 350, 700, 1400],
  carry: [180, 400, 800, 1600],
  warehouse: [200, 500, 1000, 2000],
};
/** 일꾼 증원 비용 — 3번째부터 [250, 500, 1000, 2000, 3500, 5000] */
export const WORKER_HIRE_COSTS = [250, 500, 1000, 2000, 3500, 5000] as const;
/** 일꾼 이동 속도 (칸 / 게임 분) */
export const WORKER_SPEED = 0.8;
/** 퀵 탭 보너스 쿨다운 (게임 분) */
export const TAP_COOLDOWN_MINUTES = 20;
/** 퀵 탭 보너스 양 */
export const TAP_BONUS = 1;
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

export type UpgradeKey = 'speed' | 'carry' | 'warehouse';

/* ---------- 초기 상태 · 값 계산 ---------- */

function emptyStore(): Record<ResourceKind6, number> {
  return { wood: 0, stone: 0, iron: 0, gold: 0, veggie: 0, fish: 0 };
}

function makeWorker(no: number, focus: ResourceKind6, x: number, y: number): GatherWorker {
  return {
    id: `worker-${no}`,
    focus,
    phase: 'toNode',
    gx: x,
    gy: y,
    tx: x,
    ty: y,
    route: [],
    wp: 0,
    timer: 0,
    carryKind: null,
    carry: 0,
    nodeId: null,
  };
}

/** 새 게임의 자원 보관함 상태 — 일꾼 2명(목재 집중 · 돌 집중)이 보관함 앞에서 출발한다 */
export function createInitialGather(start: Pt = { x: 10.5, y: 11.5 }): GatherState {
  return {
    store: emptyStore(),
    gatherSpeedLv: 1,
    carryLv: 1,
    warehouseLv: 1,
    workers: [makeWorker(1, 'wood', start.x, start.y), makeWorker(2, 'stone', start.x, start.y)],
    nextWorkerNo: 3,
    totalGathered: emptyStore(),
  };
}

const clampLv = (lv: number) => Math.min(MAX_GATHER_LEVEL, Math.max(1, Math.round(lv)));

/** 자원 보관함 최대 용량 */
export function warehouseCap(g: Pick<GatherState, 'warehouseLv'>): number {
  return WAREHOUSE_CAPS[clampLv(g.warehouseLv) - 1];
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

/** 지금 자원 종류별로 몇 명의 일꾼이 집중하는지 */
export function workersByFocus(g: Pick<GatherState, 'workers'>): Record<ResourceKind6, number> {
  const out = emptyStore();
  for (const w of g.workers) out[w.focus] = (out[w.focus] ?? 0) + 1;
  return out;
}

/** 다음 일꾼 증원 비용 — 최대면 null */
export function workerHireCost(workerCount: number): number | null {
  if (workerCount >= MAX_WORKERS) return null;
  if (workerCount < START_WORKERS) return 0;
  return WORKER_HIRE_COSTS[Math.min(WORKER_HIRE_COSTS.length - 1, workerCount - START_WORKERS)];
}

/** 업그레이드 다음 단계 비용 — 만렙이면 null */
export function upgradeCostFor(g: GatherState, which: UpgradeKey): number | null {
  const lv = which === 'speed' ? g.gatherSpeedLv : which === 'carry' ? g.carryLv : g.warehouseLv;
  if (lv >= MAX_GATHER_LEVEL) return null;
  return GATHER_UPGRADE_COSTS[which][clampLv(lv) - 1];
}

/** 지금 절대 게임 분 — 퀵 탭 쿨다운 계산 */
export function absoluteGameMinute(state: Pick<IslandState, 'time'>): number {
  return absoluteDay(state.time) * 1440 + state.time.minute;
}

/* ---------- 경로 · 이동 ---------- */

function nodeOf(state: IslandState, nodeId: string | null): ResourceNode | undefined {
  if (!nodeId) return undefined;
  return state.nodes.find((n) => n.id === nodeId);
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

function findWarehouse(state: IslandState): Building | undefined {
  return state.buildings.find((b) => b.kind === 'warehouse');
}

/** 보관함 앞에 서는 타일 */
export function warehouseStandTile(state: IslandState): TileXY {
  const wh = findWarehouse(state);
  if (!wh) return { x: Math.floor(state.island.width / 2), y: Math.floor(state.island.height / 2) };
  return findEntranceTile(state, wh);
}

/** 가장 가까운(일꾼 위치 기준) 그 자원 노드 */
function pickNodeFor(state: IslandState, focus: ResourceKind6, from: Pt): ResourceNode | null {
  const kind = RESOURCE_NODE_KIND[focus];
  let best: ResourceNode | null = null;
  let bestD = Infinity;
  for (const n of state.nodes) {
    if (n.kind !== kind) continue;
    const d = Math.abs(n.x + 0.5 - from.x) + Math.abs(n.y + 0.5 - from.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

function routeTo(state: IslandState, from: Pt, goal: TileXY): Pt[] {
  return findRoute(state, from, goal);
}

function moveAlongRoute(
  w: GatherWorker,
  route: Pt[],
  dist: number,
): boolean {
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

/* ---------- 1게임분 진행 ---------- */

/** 일꾼들을 1게임분 움직인다 — 변화가 없으면 같은 상태 참조를 돌려준다 */
export function advanceGather(state: IslandState, _minute: number): IslandState {
  const g = state.gather;
  if (!g || !Array.isArray(g.workers)) return state;
  const cap = warehouseCap(g);
  const carryMax = carryCap(g);
  const gatherMins = gatherMinutes(g);
  const whTile = warehouseStandTile(state);

  let store = g.store;
  let storeChanged = false;
  let total = g.totalGathered;
  let totalChanged = false;
  let workers: GatherWorker[] | null = null;

  const ensure = (i: number): GatherWorker => {
    if (!workers) workers = g.workers.map((w) => ({ ...w, route: w.route.map((p) => ({ ...p })) }));
    return workers[i];
  };

  for (let i = 0; i < g.workers.length; i += 1) {
    const orig = g.workers[i];
    const holder: { w: GatherWorker | null } = { w: null };
    const touch = (): GatherWorker => {
      if (!holder.w) holder.w = ensure(i);
      return holder.w;
    };

    if (orig.phase === 'toNode') {
      let node = nodeOf(state, orig.nodeId);
      if (!node || NODE_KIND_RESOURCE[node.kind] !== orig.focus) {
        const picked = pickNodeFor(state, orig.focus, { x: orig.gx, y: orig.gy });
        if (!picked) continue; // 그 자원 노드가 없으면 보관함 앞에서 대기
        const ww = touch();
        ww.nodeId = picked.id;
        node = picked;
        ww.route = routeTo(state, { x: ww.gx, y: ww.gy }, nodeStandTile(state, picked));
        ww.wp = 0;
      }
      if (!node) continue;
      const ww = touch();
      if (ww.route.length === 0) {
        ww.route = routeTo(state, { x: ww.gx, y: ww.gy }, nodeStandTile(state, node));
        ww.wp = 0;
      }
      const done = ww.route.length === 0 || moveAlongRoute(ww, ww.route, WORKER_SPEED);
      if (done) {
        ww.phase = 'gather';
        ww.timer = gatherMins;
        ww.tx = ww.gx;
        ww.ty = ww.gy;
      }
    } else if (orig.phase === 'gather') {
      const ww = touch();
      ww.timer -= 1;
      if (ww.timer <= 0) {
        ww.carryKind = ww.focus;
        ww.carry = carryMax;
        ww.phase = 'toWarehouse';
        ww.route = routeTo(state, { x: ww.gx, y: ww.gy }, whTile);
        ww.wp = 0;
        if (ww.route.length === 0) ww.phase = 'deposit';
      }
    } else if (orig.phase === 'toWarehouse') {
      const ww = touch();
      if (ww.route.length === 0) {
        ww.route = routeTo(state, { x: ww.gx, y: ww.gy }, whTile);
        ww.wp = 0;
      }
      const done = ww.route.length === 0 || moveAlongRoute(ww, ww.route, WORKER_SPEED);
      if (done) {
        ww.phase = 'deposit';
        ww.tx = ww.gx;
        ww.ty = ww.gy;
      }
    }
    if (orig.phase === 'deposit' || (holder.w !== null && holder.w.phase === 'deposit')) {
      const ww = touch();
      const space = Math.max(0, cap - totalStored({ store }));
      if (space > 0 && ww.carry > 0 && ww.carryKind) {
        const deposit = Math.min(ww.carry, space);
        if (!storeChanged) {
          store = { ...store };
          storeChanged = true;
        }
        store[ww.carryKind] += deposit;
        if (!totalChanged) {
          total = { ...total };
          totalChanged = true;
        }
        total[ww.carryKind] += deposit;
        ww.carry -= deposit;
      }
      if (ww.carry <= 0) {
        ww.carry = 0;
        ww.carryKind = null;
        ww.phase = 'toNode';
        ww.nodeId = null;
        ww.route = [];
        ww.wp = 0;
      }
    }
  }

  if (!workers) return state;
  return {
    ...state,
    gather: {
      ...g,
      store,
      totalGathered: total,
      workers,
    },
  };
}

/* ---------- 퀵 탭 보너스 ---------- */

export interface TapNodeResult {
  ok: boolean;
  state: IslandState;
  resource?: ResourceKind6;
  amount?: number;
  reason?: 'missing' | 'depleted' | 'full';
  minutesLeft?: number;
}

/** 노드를 톡 탭 — 퀵 보너스 +1 (자동 채취를 막지 않는다 · 20게임분 쿨다운만) */
export function tapNode(state: IslandState, nodeId: string): TapNodeResult {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return { ok: false, state, reason: 'missing' };
  const now = absoluteGameMinute(state);
  if (node.tapReadyAt !== undefined && node.tapReadyAt > now) {
    return { ok: false, state, reason: 'depleted', minutesLeft: node.tapReadyAt - now };
  }
  const resource = NODE_KIND_RESOURCE[node.kind];
  const g = state.gather;
  if (freeSpace(g) <= 0) return { ok: false, state, reason: 'full' };
  const next: IslandState = {
    ...state,
    nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, tapReadyAt: now + TAP_COOLDOWN_MINUTES } : n)),
    gather: {
      ...g,
      store: { ...g.store, [resource]: (g.store[resource] ?? 0) + TAP_BONUS },
      totalGathered: { ...g.totalGathered, [resource]: (g.totalGathered[resource] ?? 0) + TAP_BONUS },
    },
  };
  return { ok: true, state: next, resource, amount: TAP_BONUS };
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
function findIngredientTarget(state: IslandState): Building | null {
  const shops = state.buildings.filter((b) => isShopKind(b.kind));
  const ordered = [...shops.filter((b) => b.kind === 'takeout-cafe'), ...shops.filter((b) => b.kind !== 'takeout-cafe')];
  for (const shop of ordered) {
    const lots = state.inventory.shops[shop.id]?.lots ?? [];
    const total = lots.reduce((sum, lot) => sum + lot.qty, 0);
    if (total < stockCapacityFor(shop.level)) return shop;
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

/* ---------- 업그레이드 · 일꾼 증원 · 집중 변경 ---------- */

export interface UpgradeResult {
  ok: boolean;
  state: IslandState;
  which: UpgradeKey;
  level?: number;
  cost?: number;
  reason?: 'max' | 'coin';
}

/** 도구 강화 · 운반량 확장 · 보관함 확장 */
export function upgradeGather(state: IslandState, which: UpgradeKey): UpgradeResult {
  const g = state.gather;
  const cost = upgradeCostFor(g, which);
  if (cost === null) return { ok: false, state, which, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, which, cost, reason: 'coin' };
  const funded = applyResourceDelta(state, { coin: -cost });
  const nextGather: GatherState = {
    ...g,
    ...(which === 'speed' ? { gatherSpeedLv: g.gatherSpeedLv + 1 } : {}),
    ...(which === 'carry' ? { carryLv: g.carryLv + 1 } : {}),
    ...(which === 'warehouse' ? { warehouseLv: g.warehouseLv + 1 } : {}),
  };
  const level = which === 'speed' ? nextGather.gatherSpeedLv : which === 'carry' ? nextGather.carryLv : nextGather.warehouseLv;
  return { ok: true, state: { ...funded, gather: nextGather }, which, level, cost };
}

export interface HireWorkerResult {
  ok: boolean;
  state: IslandState;
  workerId?: string;
  cost?: number;
  reason?: 'max' | 'coin';
}

/** 일꾼 증원 — 가장 적게 맡은 자원에 집중하도록 새 일꾼을 보관함 앞에 배치 */
export function hireWorker(state: IslandState): HireWorkerResult {
  const g = state.gather;
  const cost = workerHireCost(g.workers.length);
  if (cost === null) return { ok: false, state, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, cost, reason: 'coin' };
  const counts = workersByFocus(g);
  let focus: ResourceKind6 = 'gold';
  let least = Infinity;
  for (const k of RESOURCE_ORDER) {
    if ((counts[k] ?? 0) < least) {
      least = counts[k] ?? 0;
      focus = k;
    }
  }
  const wh = warehouseStandTile(state);
  const no = Math.max(g.nextWorkerNo, g.workers.length + 1);
  const worker = makeWorker(no, focus, wh.x + 0.5, wh.y + 0.5);
  const funded = applyResourceDelta(state, { coin: -cost });
  return {
    ok: true,
    state: {
      ...funded,
      gather: {
        ...g,
        workers: [...g.workers, worker],
        nextWorkerNo: no + 1,
      },
    },
    workerId: worker.id,
    cost,
  };
}

export interface FocusResult {
  ok: boolean;
  state: IslandState;
  focus?: ResourceKind6;
  reason?: 'missing';
}

/** 일꾼 한 명의 집중 자원을 바꾼다 — 노드로 다시 출발 */
export function setWorkerFocus(state: IslandState, workerId: string, focus: ResourceKind6): FocusResult {
  const g = state.gather;
  const idx = g.workers.findIndex((w) => w.id === workerId);
  if (idx < 0) return { ok: false, state, reason: 'missing' };
  const cur = g.workers[idx];
  if (cur.focus === focus) return { ok: true, state, focus };
  const updated: GatherWorker = cur.carry > 0
    ? { ...cur, focus }
    : { ...cur, focus, phase: 'toNode', nodeId: null, route: [], wp: 0, timer: 0 };
  const workers = g.workers.map((w, i) => (i === idx ? updated : w));
  return { ok: true, state: { ...state, gather: { ...g, workers } }, focus };
}

/** 일꾼 한 명의 집중 자원을 다음 자원으로 순환 (UI 원탭용) */
export function cycleWorkerFocus(state: IslandState, workerId: string): FocusResult {
  const g = state.gather;
  const cur = g.workers.find((w) => w.id === workerId);
  if (!cur) return { ok: false, state, reason: 'missing' };
  const next = RESOURCE_ORDER[(RESOURCE_ORDER.indexOf(cur.focus) + 1) % RESOURCE_ORDER.length];
  return setWorkerFocus(state, workerId, next);
}
