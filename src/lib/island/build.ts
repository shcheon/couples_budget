/**
 * 봉봉 아일랜드 Phase 7 — 건설·배치·철거·채집·고급 자재 구매·섬 확장 순수 로직.
 *
 * GDD 확정 규칙(§3 · §3-1 · §10-D · §10-G ②):
 *  - 자유 배치 + 겹침 검사: 물 타일·섬 밖·다른 건물/노드와 겹치면 배치 불가
 *  - 비용 차감: 건설 비용(코인·목재·돌·강철)은 `applyResourceDelta` 로 차감 (0 하한)
 *  - 배치된 항목(건물·소품·길 전부)은 이동 불가, 철거만 가능
 *  - 철거 환급: 건설 코인의 50% · 자재의 30% (소수점 버림)
 *  - 채집: 나무 1그루 목재 3 (재생 1일) · 바위 1개 돌 3 (재생 2일)
 *  - 고급 자재: 강철 12G/개 (부두 상인, 목재·돌은 구매 불가)
 *  - 땅 확장: 해안 바다 칸을 한 칸씩 사서 늘린다 (레벨 단계 없음)
 *
 * GDD 에 수치가 없는 조경·길 5종의 건설 비용은 Phase 7 기본값이다(현황 문서에 기록):
 *  돌길 5G·돌 1 / 가로등 40G·목재 2 / 벤치 30G·목재 3 / 나무 20G·목재 1 / 꽃 15G.
 */
import { SHOPS } from './dummy';
import { homeLand } from './fog';
import { baseTerrainAt, inBounds } from './layout';
import { applyResourceDelta } from './resources';
import type { Building, BuildingKind, IslandGuest, IslandState, RecoveryAction, ResourcesState } from './types';

/**
 * 건설 비용 — 2027-01-02 사용자 요청 "모든 건물은 코인, 철광석, 돌 비용만 지불하면 지을 수 있게":
 * **코인(coin) · 돌(stone) · 철광석(steel) 3종만** 쓴다. (목재 wood 는 비용에서 제거)
 * ResourcesState 의 철광석 키는 `steel` (일꾼이 캐는 철광석 iron → 보관 자원 steel) 과 같다.
 */
export interface BuildCost {
  coin?: number;
  stone?: number;
  steel?: number;
}

/** 건설 비용 단일 소스 — 코인·돌·철광석만. 2027-01-02 사용자 요청 "건설비용들 다 공짜로해놔" 로 모든 건설 비용 0 */
export function buildCost(_coin = 0, _stone = 0, _steel = 0, _legacyWood = 0): BuildCost {
  return { coin: 0, stone: 0, steel: 0 };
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
  /** 2027-01-02 — 옛 저장 호환용 항목 (건설 목록에는 새 개별 아이템만 보여 준다) */
  legacy?: true;
}

/** GDD 에 없는 조경·길 6종 건설 비용 (Phase 7 기본값 · Phase 14 자원 보관소 추가) */
export const LANDSCAPE_SPECS: BuildSpec[] = [
  // 저장고 — 자원 탭에서만 건설. 텃밭·낚시터 수확물을 반납하면 코인이 된다 (패널 기능 없음)
  { kind: 'warehouse', name: '저장고', emoji: '📦', w: 2, h: 2, cost: buildCost(200, 8, 0, 15), category: 'landscape' },
  { kind: 'vegetable-garden', name: '텃밭', emoji: '🥬', w: 2, h: 2, cost: buildCost(150, 0, 0, 10), category: 'landscape' },
  // 부두 — 초반 기본 건물 아님. 지어야 관광객 배가 들어온다 (남쪽 해안에 하나만)
  { kind: 'dock', name: '나무 부두', emoji: '⚓', w: 2, h: 1, cost: buildCost(200, 0, 0, 15), category: 'landscape' },
  // 낚시터 — 자원 노드 아님. 해안에 지으면 일꾼이 낚시해 물고기를 저장고에 반납한다
  { kind: 'fishing-spot', name: '낚시터', emoji: '🎣', w: 2, h: 2, cost: buildCost(150, 0, 0, 10), category: 'landscape' },
  { kind: 'marketing-office', name: '마케팅 오피스', emoji: '📣', w: 2, h: 2, cost: buildCost(1500, 20, 5, 30), category: 'landscape' },
  { kind: 'campfire', name: '모닥불', emoji: '🔥', w: 1, h: 1, cost: buildCost(30, 0, 0, 5), category: 'landscape' },
  { kind: 'stone-path', name: '돌길', emoji: '🪨', w: 1, h: 1, cost: buildCost(5, 1), category: 'landscape' },
  { kind: 'lamp', name: '가로등', emoji: '💡', w: 1, h: 1, cost: buildCost(40, 0, 0, 2), category: 'landscape' },
  { kind: 'bench', name: '벤치', emoji: '🪑', w: 1, h: 1, cost: buildCost(30, 0, 0, 3), category: 'landscape' },
  // 2027-01-02 — 조경 개별 아이템: "꽃 하나만 하지말고, 야자수면 야자수, 히비스커스면 히비스커스, 장미면 장미 따로 분리해"
  //  + 휴양지 조경 추가 (분수대·비치 파라솔·썬베드·꽃 아치·석등·정자) — 비용은 테스트 무료화 규칙(0) 그대로
  { kind: 'palm', name: '야자수', emoji: '🌴', w: 1, h: 1, cost: buildCost(18, 0, 0, 1), category: 'landscape' },
  { kind: 'hibiscus', name: '히비스커스', emoji: '🌺', w: 1, h: 1, cost: buildCost(14), category: 'landscape' },
  { kind: 'rose', name: '장미', emoji: '🌹', w: 1, h: 1, cost: buildCost(14), category: 'landscape' },
  { kind: 'plumeria', name: '플루메리아', emoji: '🌼', w: 1, h: 1, cost: buildCost(14), category: 'landscape' },
  { kind: 'parasol', name: '비치 파라솔', emoji: '🏖', w: 1, h: 1, cost: buildCost(60), category: 'landscape' },
  { kind: 'sunbed', name: '썬베드', emoji: '🛏', w: 1, h: 1, cost: buildCost(70), category: 'landscape' },
  { kind: 'stone-lantern', name: '석등', emoji: '🏮', w: 1, h: 1, cost: buildCost(90), category: 'landscape' },
  { kind: 'flower-arch', name: '꽃 아치', emoji: '🌸', w: 1, h: 1, cost: buildCost(220), category: 'landscape' },
  { kind: 'fountain', name: '분수대', emoji: '⛲', w: 1, h: 1, cost: buildCost(420), category: 'landscape' },
  { kind: 'gazebo', name: '정자', emoji: '🛕', w: 1, h: 1, cost: buildCost(480), category: 'landscape' },
  // 옛 저장 호환(목록에는 새 개별 아이템으로 대체)
  { kind: 'tree', name: '나무', emoji: '🌳', w: 1, h: 1, cost: buildCost(20, 0, 0, 1), category: 'landscape', legacy: true },
  { kind: 'flowers', name: '꽃', emoji: '🌸', w: 1, h: 1, cost: buildCost(15), category: 'landscape', legacy: true },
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
    cost: buildCost(shop.coin, shop.stone ?? 0, shop.steel ?? 0, shop.wood ?? 0),
    category: 'shop' as const,
  };
});

export const BUILD_SPECS: BuildSpec[] = [...SHOP_SPECS, ...LANDSCAPE_SPECS];

export function specFor(kind: BuildingKind): BuildSpec | undefined {
  return BUILD_SPECS.find((spec) => spec.kind === kind);
}

/** 코인·자재가 모두 충분한가 */
export function canAfford(resources: ResourcesState, cost: BuildCost): boolean {
  // 코인 · 돌 · 철광석(steel) 3종만 본다 (목재 wood 요구 없음)
  return (
    resources.coin >= (cost.coin ?? 0) &&
    resources.stone >= (cost.stone ?? 0) &&
    resources.steel >= (cost.steel ?? 0)
  );
}

function costDelta(cost: BuildCost, sign: 1 | -1): BuildCost {
  return {
    coin: (cost.coin ?? 0) * sign,
    stone: (cost.stone ?? 0) * sign,
    steel: (cost.steel ?? 0) * sign,
  };
}

export type PlacementError = 'bounds' | 'water' | 'overlap' | 'cost' | 'locked' | 'coast' | 'distance' | 'sand';

/**
 * 2027-01-03 (v2.1.120) — 배치 발자국 크기. 해수욕장은 기본 가로 4×2, 회전(세로)하면 2×4 로 놓는다.
 */
export function dimsFor(kind: BuildingKind, rotated = false): { w: number; h: number } {
  const spec = specFor(kind);
  if (!spec) return { w: 1, h: 1 };
  return rotated ? { w: spec.h, h: spec.w } : { w: spec.w, h: spec.h };
}

/** 발자국(x,y,w,h) 전부가 모래사장(sand) 타일인가 — 해수욕장은 모래사장 위에만 지을 수 있다 */
export function rectAllSand(island: IslandState['island'], x: number, y: number, w: number, h: number): boolean {
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      if (island.tiles[y + j]?.[x + i] !== 'sand') return false;
    }
  }
  return true;
}

/** 저장고는 자원 노드에서 이 칸 수 이상 떨어져야 한다 (2027-01-02 사용자 요청) */
export const WAREHOUSE_MIN_NODE_DISTANCE = 5;

/** 저장고 사각형과 자원 노드 사이 칸 거리 (가로·세로 중 큰 쪽, 붙어 있으면 1) */
function warehouseTooCloseToNode(state: IslandState, x: number, y: number, w: number, h: number): boolean {
  return state.nodes.some((n) => {
    const dx = n.x < x ? x - n.x : n.x >= x + w ? n.x - (x + w - 1) : 0;
    const dy = n.y < y ? y - n.y : n.y >= y + h ? n.y - (y + h - 1) : 0;
    return Math.max(dx, dy) < WAREHOUSE_MIN_NODE_DISTANCE;
  });
}

/**
 * Phase 10 — 뉴게임+ 회차 난이도 배율을 건설 비용에 곱한다 (회차마다 +10%, 최대 +50%).
 * 2027-01-02 사용자 요청 "모든 건물은 코인, 철광석, 돌 비용만 지불하면 지을 수 있게" —
 * 비용은 coin · stone · steel 3종만 돌려준다 (상위 v2.1.94 의 '전부 공짜' 를 대체).
 */
export function scaledBuildCost(_state: IslandState, _cost: BuildCost): BuildCost {
  // 2027-01-02 사용자 요청 "건설비용들 다 공짜로해놔" — 모든 건물·시설 건설 비용 0 (자원 부족 비활성 없음)
  return { coin: 0, stone: 0, steel: 0 };
}

/**
 * 직사각형(x, y, w, h)이 모두 바다(물) 타일인가 — 경계 안일 때만 true.
 * 2027-01-02 낚시터 해안 바다 건설: 물 타일 위 낚시터를 구분하는 데 쓴다.
 */
export function rectAllWater(
  state: Pick<IslandState, 'island'>,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  const { island } = state;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || y < 0 || x + w > island.width || y + h > island.height) return false;
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      if (island.tiles[y + j][x + i] !== 'water') return false;
    }
  }
  return true;
}

/** 발자국(또는 그 사방 1칸)에 본섬과 땅으로 이어진 육지 타일이 있는가 — 해안 바다 판정 */
function adjacentHomeLand(
  home: ReturnType<typeof homeLand>,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const tx = x + i;
      const ty = y + j;
      if (home.isHome(tx - 1, ty) || home.isHome(tx + 1, ty) || home.isHome(tx, ty - 1) || home.isHome(tx, ty + 1)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * 직사각형(x, y, w, h)을 놓을 수 있는지 겹침·물·경계 검사.
 * `ignoreId` 는 겹침 검사에서 자기 자신을 빼기 위한 것.
 * `opts.allowWater` 는 물 타일만으로 된 발자국을 허용한다 (해안 바다 낚시터 전용 — 땅과 섞인 발자국은 'water').
 * 통과하면 null, 아니면 이유.
 */
export function checkRect(
  state: IslandState,
  x: number,
  y: number,
  w: number,
  h: number,
  ignoreId?: string,
  opts?: { allowWater?: boolean },
): PlacementError | null {
  const { island, buildings, nodes } = state;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return 'bounds';
  if (x < 0 || y < 0 || x + w > island.width || y + h > island.height) return 'bounds';
  let sawLand = false;
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const tx = x + i;
      const ty = y + j;
      if (!inBounds(island, tx, ty)) return 'bounds';
      if (island.tiles[ty][tx] === 'water') {
        if (!opts?.allowWater) return 'water';
      } else {
        sawLand = true;
      }
    }
  }
  // 물 전용 배치인데 땅 타일이 섞였으면 불가
  if (opts?.allowWater && sawLand) return 'water';
  for (const b of buildings) {
    if (b.id === ignoreId) continue;
    if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return 'overlap';
    // 모닥불은 낮게 그려져 바로 옆 1칸에 건물을 지으면 건물이 모닥불 위로 겹쳐 그려진다 —
    // 모닥불 타일 기준 3×3(자기 칸 + 둘레 1칸) 안에는 건물을 지을 수 없다
    if (b.kind === 'campfire' && x < b.x + b.w + 1 && x + w > b.x - 1 && y < b.y + b.h + 1 && y + h > b.y - 1) {
      return 'overlap';
    }
  }
  for (const n of nodes) {
    if (n.x >= x && n.x < x + w && n.y >= y && n.y < y + h) return 'overlap';
  }
  return null;
}

/** 놓을 수 있는지 — 자재·코인까지 포함한 최종 판정 (고스트 초록/빨강) */
export function checkPlacement(state: IslandState, kind: BuildingKind, x: number, y: number, rotated = false): PlacementError | null {
  const spec = specFor(kind);
  if (!spec) return 'bounds';
  const { w, h } = dimsFor(kind, rotated);
  // 2027-01-02 사용자 요청 "낚시를 육지 바깥 바다에 지을수잇게해줘" — 낚시터(2×2)가 전부 바다이고
  // 본섬 육지에 맞닿은 해안 바다면 물 위 배치를 허용한다. 내륙·먼 바다(안개 속)는 불가.
  const waterSpot = kind === 'fishing-spot' && rectAllWater(state, x, y, w, h);
  const rect = checkRect(state, x, y, w, h, undefined, waterSpot ? { allowWater: true } : undefined);
  if (rect) return rect;
  // 전장의 안개 — 본섬과 땅으로 이어진 곳에만 지을 수 있다 (안개 속 섬은 이어져야 건설 가능)
  const home = homeLand(state);
  if (waterSpot) {
    if (!adjacentHomeLand(home, x, y, w, h)) return 'coast';
  } else {
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        if (!home.isHome(x + i, y + j)) return 'bounds';
      }
    }
  }
  // 2027-01-03 (v2.1.120) — 해수욕장은 모든 발자국 타일이 모래사장(sand)이어야만 지을 수 있다 (잔디·물 위 불가)
  if (kind === 'beach-resort' && !rectAllSand(state.island, x, y, w, h)) return 'sand';
  // 부두는 배가 남쪽 바다에서 들어오므로 남쪽이 바다인 해안에 하나만
  if (kind === 'dock') {
    if (state.buildings.some((b) => b.kind === 'dock')) return 'coast';
    for (let i = 0; i < w; i += 1) {
      const below = state.island.tiles[y + h]?.[x + i];
      if (below !== undefined && below !== 'water') return 'coast';
    }
  }
  // 낚시터(육지 배치)는 바다와 닿은 해안 타일에만 — 물 위 낚시터(waterSpot)는 이미 해안 바다 검사를 마쳤다
  if (kind === 'fishing-spot' && !waterSpot) {
    let coastal = false;
    for (let j = 0; j < h && !coastal; j += 1) {
      for (let i = 0; i < w && !coastal; i += 1) {
        const tx = x + i;
        const ty = y + j;
        if (tx === 0 || ty === 0 || tx === state.island.width - 1 || ty === state.island.height - 1) coastal = true;
        else if (
          state.island.tiles[ty - 1][tx] === 'water' || state.island.tiles[ty + 1][tx] === 'water' ||
          state.island.tiles[ty][tx - 1] === 'water' || state.island.tiles[ty][tx + 1] === 'water'
        ) coastal = true;
      }
    }
    if (!coastal) return 'coast';
  }
  // 저장고는 자원 반경 5칸 이상 떨어진 곳에만 (배치 미리보기 고스트도 빨갛게 표시)
  if (kind === 'warehouse' && warehouseTooCloseToNode(state, x, y, w, h)) return 'distance';
  if (!canAfford(state.resources, scaledBuildCost(state, spec.cost))) return 'cost';
  return null;
}

function nextBuildingId(state: IslandState, kind: BuildingKind): string {
  const base = `bld-${kind}`;
  const used = new Set(state.buildings.map((b) => b.id));
  // 시작 직원 1명·기본 식자재 30칸은 `bld-takeout-cafe` 키로 남아 있다 (initialState)
  // — 새 게임에서 처음 짓는 테이크아웃 카페가 이 키를 이어받아 그 시작 세팅을 그대로 쓴다
  if (kind === 'takeout-cafe' && !used.has(base)) return base;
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
export function tryPlaceBuilding(state: IslandState, kind: BuildingKind, x: number, y: number, rotated = false): PlaceResult {
  const spec = specFor(kind);
  if (!spec) return { ok: false, state, reason: 'bounds' };
  const err = checkPlacement(state, kind, x, y, rotated);
  if (err) return { ok: false, state, reason: err };
  const { w, h } = dimsFor(kind, rotated);

  let next = applyResourceDelta(state, costDelta(scaledBuildCost(state, spec.cost), -1));
  const building: Building = {
    id: nextBuildingId(state, kind),
    kind,
    name: spec.name,
    x,
    y,
    w,
    h,
  };
  if (spec.category === 'shop') {
    building.todaySales = 0;
    building.totalSales = 0;
    building.waiting = 0;
  }
  next = { ...next, buildings: [...next.buildings, building] };
  if (kind === 'stone-path') next = withTile(next, x, y, 'path');
  return { ok: true, state: next, building };
}

export interface DemolishResult {
  ok: boolean;
  state: IslandState;
  refund?: BuildCost;
  building?: Building;
  reason?: 'protected' | 'missing';
}

export interface MoveResult {
  ok: boolean;
  state: IslandState;
  building?: Building;
  reason?: PlacementError | 'missing';
}

/**
 * 배치된 건물을 (x, y) 로 옮길 수 있는지 검사한다 (비용 없음).
 *  - 모닥불: 기존 `checkRect(..., ignoreId)` 로 물·경계·다른 건물·자원 노드·다른 모닥불의 3×3을 막고,
 *    새 모닥불 둘레 3×3(자기 칸 + 둘레 1칸) 안에 다른 건물이 들어오면 'overlap'.
 *  - 그 외 건물: 자기 자신을 뺀 checkRect 만 적용.
 */
export function checkBuildingMove(state: IslandState, id: string, x: number, y: number): PlacementError | 'missing' | null {
  const b = state.buildings.find((it) => it.id === id);
  if (!b) return 'missing';
  const waterSpot = b.kind === 'fishing-spot' && rectAllWater(state, x, y, b.w, b.h);
  const rect = checkRect(state, x, y, b.w, b.h, id, waterSpot ? { allowWater: true } : undefined);
  if (rect) return rect;
  // 전장의 안개 — 본섬과 이어진 땅 안에서만 옮길 수 있다 (물 위 낚시터는 해안 바다만)
  const home = homeLand(state);
  if (waterSpot) {
    if (!adjacentHomeLand(home, x, y, b.w, b.h)) return 'coast';
  } else {
    for (let j = 0; j < b.h; j += 1) {
      for (let i = 0; i < b.w; i += 1) {
        if (!home.isHome(x + i, y + j)) return 'bounds';
      }
    }
  }
  if (b.kind === 'warehouse' && warehouseTooCloseToNode(state, x, y, b.w, b.h)) return 'distance';
  // 2027-01-03 (v2.1.120) — 해수욕장은 옮길 때도 발자국 전부가 모래사장이어야 한다
  if (b.kind === 'beach-resort' && !rectAllSand(state.island, x, y, b.w, b.h)) return 'sand';
  if (b.kind === 'campfire') {
    for (const other of state.buildings) {
      if (other.id === b.id) continue;
      if (x < other.x + other.w + 1 && x + b.w > other.x - 1 && y < other.y + other.h + 1 && y + b.h > other.y - 1) {
        return 'overlap';
      }
    }
  }
  return null;
}

/** 건물을 새 타일로 이동 — 모닥불을 옮기면 조명·온기·일꾼 불 쬐기 자리도 새 좌표를 따른다 */
export function tryMoveBuilding(state: IslandState, id: string, x: number, y: number): MoveResult {
  const cur = state.buildings.find((it) => it.id === id);
  if (!cur) return { ok: false, state, reason: 'missing' };
  const err = checkBuildingMove(state, id, x, y);
  if (err) return { ok: false, state, reason: err };
  if (cur.x === x && cur.y === y) return { ok: true, state, building: cur };
  const moved: Building = { ...cur, x, y };
  const buildings = state.buildings.map((b) => (b.id === id ? moved : b));
  return { ok: true, state: { ...state, buildings }, building: moved };
}

/** 가게 종류(19종)인가 — 철거 때 가게 전용 상태(직원·재고·평판 등)를 함께 정리한다 */
function isShopBuilding(kind: BuildingKind): boolean {
  return SHOPS.some((shop) => shop.id === kind);
}

/**
 * 철거 보호 판정 — 유저가 철거 버튼을 누른 건물은 **무조건 철거된다** (v2.1.66).
 *  - 테이크아웃 카페 · 부두 · 자원 보관소(시작 보관함·마지막 1채 포함) · 마케팅 사무실 · 모든 가게 · 소품 전부 철거 가능
 *  - 예외는 Lv.7 군도가 자동으로 만든 **다리(bridge) · 셔틀 정류장(shuttle-stop)** 뿐 — 다시 지을 수 없는
 *    시스템 구조물이라 보호하고, 화면에서도 철거 버튼을 아예 보여 주지 않는다 (거절 토스트 없음)
 */
export function isDemolitionProtected(_state: IslandState, building: Building): boolean {
  // 2027-01-02 사용자 요청 "모닥불 제거 가능하게 해주고" — 모닥불 철거 보호 해제. 군도 다리·셔틀 정류장만 보호
  return building.kind === 'bridge' || building.kind === 'shuttle-stop';
}

/** 철거한 가게를 가리키던 손님 정리 — 걷던 손님은 새 가게를 고르거나 떠나고, 대기·체류 중이던 손님도
 *  다음 게임분부터 안전하게 다시 길을 잡는다 */
function releaseGuestsFromShop(guests: IslandGuest[], shopId: string): IslandGuest[] {
  return guests.map((guest) => {
    if (guest.shopId !== shopId) return guest;
    if (guest.phase === 'stay') {
      // 펜션 1박 중이었으면 체크아웃하고 돌아간다
      return { ...guest, shopId: undefined, phase: 'leave', wp: 0, route: undefined, routeGoal: undefined, tx: guest.gx, ty: guest.gy };
    }
    if (guest.phase === 'inside' || guest.phase === 'react') {
      // 반응 중이면 반응이 끝난 뒤 다음 가게를 고르거나 떠난다
      return { ...guest, shopId: undefined };
    }
    // walk · queue(· shuttle) — 가게 없이 걷기: 다음 게임분에 새 가게를 고르거나 떠난다
    return {
      ...guest,
      shopId: undefined,
      phase: 'walk',
      slot: undefined,
      waited: undefined,
      route: undefined,
      routeGoal: undefined,
      wp: 0,
    } as IslandGuest;
  });
}

function clearShopFromRecovery(action: RecoveryAction, shopId: string): RecoveryAction {
  if (action.shopId !== shopId) return action;
  return { ...action, shopId: null, floorShop: null };
}

/**
 * 철거 뒤 뒷정리 — 철거한 건물을 가리키던 상태가 남아 새로 지은 건물에 붙거나(직원·재고·평판·홍보)
 * 일꾼·손님이 사라진 건물에 매달리지 않게 한다.
 */
function cleanupAfterDemolish(state: IslandState, building: Building): IslandState {
  const id = building.id;
  let next = state;

  // ① 돌길은 타일을 원래 지형으로 되돌린다 (바로 그 자리에 다시 지을 수 있게)
  if (building.kind === 'stone-path') {
    const base = baseTerrainAt(building.x, building.y, state.island.width, state.island.height);
    next = withTile(next, building.x, building.y, base === 'water' ? 'grass' : base);
  }

  // ② 가게 전용 상태 — 이 가게 id 로 묶인 직원 · 재고 · 평판 · 홍보 · 회복 액션을 함께 지운다
  if (isShopBuilding(building.kind)) {
    if (next.staff.some((member) => member.shopId === id)) {
      next = { ...next, staff: next.staff.filter((member) => member.shopId !== id) };
    }
    if (id in next.inventory.shops) {
      const shops = { ...next.inventory.shops };
      delete shops[id];
      next = { ...next, inventory: { shops } };
    }
    if (id in next.reputation.shops) {
      const shops = { ...next.reputation.shops };
      delete shops[id];
      next = { ...next, reputation: { ...next.reputation, shops } };
    }
    if ((next.marketing.shopAds ?? []).some((ad) => ad.shopId === id)) {
      next = {
        ...next,
        marketing: { ...next.marketing, shopAds: (next.marketing.shopAds ?? []).filter((ad) => ad.shopId !== id) },
      };
    }
    const apology = clearShopFromRecovery(next.recovery.apology, id);
    const remodeling = clearShopFromRecovery(next.recovery.remodeling, id);
    if (apology !== next.recovery.apology || remodeling !== next.recovery.remodeling) {
      next = { ...next, recovery: { ...next.recovery, apology, remodeling } };
    }
    // 2027-01-03 (v2.1.119) — 사용자 버그 신고 "카페를 철거했다가 다시 지었는데 남아 있던데?":
    //  카페 운영 상태(state.cafe.shops[id] — 강화 Lv·해금 메뉴·메뉴별 누적 매출 menuSales)와
    //  그 가게에 붙은 리뷰 기록까지 철거 시 완전히 삭제한다 (재건설하면 Lv.1 · 빈 menuSales 로 새로 시작)
    if (next.cafe?.shops && id in next.cafe.shops) {
      const shops = { ...next.cafe.shops };
      delete shops[id];
      next = { ...next, cafe: { ...next.cafe, shops } };
    }
    if ((next.reviews ?? []).some((r) => r.shopId === id)) {
      next = { ...next, reviews: next.reviews.filter((r) => r.shopId !== id) };
    }
    if ((next.reputation.log ?? []).some((e) => e.shopId === id)) {
      next = { ...next, reputation: { ...next.reputation, log: next.reputation.log.filter((e) => e.shopId !== id) } };
    }
  }

  // ③ 텃밭 · 낚시터에서 일하던 일꾼 — 담당 건물이 사라졌으니 유휴로 (들고 있으면 먼저 납품)
  const workers = next.gather?.workers ?? [];
  if (workers.some((w) => w.nodeId === id)) {
    next = {
      ...next,
      gather: {
        ...next.gather,
        workers: workers.map((w) => {
          if (w.nodeId !== id) return w;
          if (w.phase === 'toWarehouse' || w.phase === 'deposit') return { ...w, nodeId: null };
          return {
            ...w,
            nodeId: null,
            phase: w.carry > 0 ? 'toWarehouse' : 'idle',
            route: [],
            wp: 0,
            timer: 0,
          };
        }),
      },
    };
  }

  // ④ 이 가게를 목표로 하던 손님 — 새 가게를 고르거나 떠나도록
  if (next.sim.guests.some((g) => g.shopId === id)) {
    next = {
      ...next,
      sim: {
        ...next.sim,
        guests: releaseGuestsFromShop(next.sim.guests, id).map((g) => {
          if (!g.shopCooldowns || !(id in g.shopCooldowns)) return g;
          const cd = { ...g.shopCooldowns };
          delete cd[id];
          return { ...g, shopCooldowns: cd };
        }),
      },
    };
  }

  return next;
}

/** 철거 — 코인 50% · 자재 30% 환급 (소수점 버림). 누를 수 있는 건물은 무조건 철거된다 */
export function tryDemolishBuilding(state: IslandState, id: string): DemolishResult {
  const building = state.buildings.find((b) => b.id === id);
  if (!building) return { ok: false, state, reason: 'missing' };
  if (isDemolitionProtected(state, building)) {
    return { ok: false, state, building, reason: 'protected' };
  }
  const spec = specFor(building.kind);
  const paid = spec ? scaledBuildCost(state, spec.cost) : {};
  const refundOf = (value: number | undefined, rate: number) => Math.max(0, Math.floor((value ?? 0) * rate));
  const refund: BuildCost = {
    coin: refundOf(paid.coin, 0.5),
    stone: refundOf(paid.stone, 0.3),
    steel: refundOf(paid.steel, 0.3),
  };
  let next = applyResourceDelta(state, refund);
  next = { ...next, buildings: next.buildings.filter((b) => b.id !== id) };
  next = cleanupAfterDemolish(next, building);
  return { ok: true, state: next, refund, building };
}

/* ---------- 자재 채집 · 부두 상인 고급 자재 ---------- */

/** 고급 자재 단가 — 강철 12G */
export const MATERIAL_PRICES = { steel: 12 } as const;
export type MaterialKey = keyof typeof MATERIAL_PRICES;

export interface BuyResult {
  ok: boolean;
  state: IslandState;
  material?: MaterialKey;
  price?: number;
  reason?: 'coin';
}

/** 부두 상인에게 강철(12G) 1개 구매 */
export function tryBuyMaterial(state: IslandState, material: MaterialKey): BuyResult {
  const price = MATERIAL_PRICES[material];
  if (state.resources.coin < price) return { ok: false, state, material, price, reason: 'coin' };
  const next = applyResourceDelta(state, { coin: -price, [material]: 1 });
  return { ok: true, state: next, material, price };
}


/* ---------- 한 칸씩 땅 사기 (매립) ---------- */

/** 격자 최대 크기 — 저장 정규화 상한(80)과 같게 둔다 (Phase 14: 24×24 시작 섬 + 한 칸씩 사기 여유 · 68×68+ 까지) */
export const MAX_GRID = 80;

export interface LandTile { x: number; y: number; price: number }

/**
 * 한 칸 땅 가격 — 산 칸 수가 늘수록 비싸진다.
 * 첫 칸 70G, 칸마다 ×1.15, 10G 단위 반올림.
 * 뉴게임+ 회차 배율도 함께 적용한다.
 */
export function landTilePrice(_state: IslandState): number {
  // 2027-01-02 사용자 요청: 건설 탭 땅 사기도 공짜
  return 0;
}

function isLandTile(state: IslandState, x: number, y: number): boolean {
  const { island } = state;
  return x >= 0 && y >= 0 && x < island.width && y < island.height && island.tiles[y][x] !== 'water';
}

/**
 * 지금 살 수 있는 칸 — **본섬과 이어진 땅**에 4방향으로 붙은 바다 칸.
 * 안개 속 섬 둘레는 살 수 없다 — 본섬에서 다리를 이어 닿아야 그 섬이 밝혀진다.
 * 부두가 있는 칸은 땅으로 치지 않아 부두 앞바다를 막지 않는다.
 */
export function buyableLandTiles(state: IslandState): LandTile[] {
  const { island, buildings } = state;
  const home = homeLand(state);
  const price = landTilePrice(state);
  const dockCells = new Set<string>();
  for (const b of buildings) {
    if (b.kind !== 'dock') continue;
    for (let j = 0; j < b.h; j += 1) for (let i = 0; i < b.w; i += 1) dockCells.add(`${b.x + i},${b.y + j}`);
  }
  // 물 위에 지은 건물(낚시터)이 차지한 바다 칸은 살 수 없다 — 물 타일을 땅으로 바꾸면 건물 밑이 뒤집힌다
  const buildingCells = new Set<string>();
  for (const b of buildings) {
    for (let j = 0; j < b.h; j += 1) for (let i = 0; i < b.w; i += 1) buildingCells.add(`${b.x + i},${b.y + j}`);
  }
  const seen = new Set<string>();
  const out: LandTile[] = [];
  for (let y = -1; y <= island.height; y += 1) {
    for (let x = -1; x <= island.width; x += 1) {
      if (isLandTile(state, x, y)) continue;
      if (dockCells.has(`${x},${y}`)) continue;
      if (buildingCells.has(`${x},${y}`)) continue;
      const adjacent =
        (home.isHome(x - 1, y) && !dockCells.has(`${x - 1},${y}`)) ||
        (home.isHome(x + 1, y) && !dockCells.has(`${x + 1},${y}`)) ||
        (home.isHome(x, y - 1) && !dockCells.has(`${x},${y - 1}`)) ||
        (home.isHome(x, y + 1) && !dockCells.has(`${x},${y + 1}`));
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
      // 패턴 원점을 반대로 밀어 기존 잔디 텍스처가 그대로 유지되게 한다
      originX: (island.originX ?? 0) - dx,
      originY: (island.originY ?? 0) - dy,
      reclaimedTiles: (island.reclaimedTiles ?? []).map((k) => { const [x, y] = k.split(',').map(Number); return `${x + dx},${y + dy}`; }),
    },
    buildings: state.buildings.map(shiftPt),
    nodes: state.nodes.map(shiftPt),
    trash: state.trash.map(shiftPt),
    // 일꾼도 함께 밀지 않으면 격자가 넓어진 뒤 엉뚱한 곳에서 걷는다 (위치·목적지·경로 전부)
    gather: {
      ...state.gather,
      workers: state.gather.workers.map((w) => ({
        ...w,
        gx: w.gx + dx,
        gy: w.gy + dy,
        tx: w.tx + dx,
        ty: w.ty + dy,
        route: w.route.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      })),
    },
    sim: {
      ...state.sim,
      guests: state.sim.guests.map((g) => ({
        ...g,
        gx: g.gx + dx, gy: g.gy + dy, tx: g.tx + dx, ty: g.ty + dy,
        // 경로 좌표도 함께 밀지 않으면 손님이 옛 자리로 되돌아 걷는다
        ...(g.route ? { route: g.route.map((p) => ({ x: p.x + dx, y: p.y + dy })) } : {}),
      })),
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

/** 바다 한 칸을 사서 잔디 땅으로 만든다 — 산 칸은 건물 배치가 가능하다 */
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

/* ---------- 2027-01-03 (v2.1.119) — 🏖 모래사장 만들기 / 모래사장 지우기 (지형 카테고리) ---------- */

/** 모래사장으로 칠할 수 있는 칸 — 본섬과 이어진 육지 중 아직 일반 잔디('grass')인 칸 */
export function beachPaintableTiles(state: IslandState): { x: number; y: number }[] {
  const { island } = state;
  const home = homeLand(state);
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < island.height; y += 1) {
    for (let x = 0; x < island.width; x += 1) {
      if (island.tiles[y][x] !== 'grass') continue;
      if (!home.isHome(x, y)) continue;
      out.push({ x, y });
    }
  }
  return out;
}

/** 모래사장을 지워 일반 잔디('grass')로 되돌릴 수 있는 칸 — 본섬 육지 중 'sand' 타일 */
export function beachEraseTiles(state: IslandState): { x: number; y: number }[] {
  const { island } = state;
  const home = homeLand(state);
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < island.height; y += 1) {
    for (let x = 0; x < island.width; x += 1) {
      if (island.tiles[y][x] !== 'sand') continue;
      if (!home.isHome(x, y)) continue;
      out.push({ x, y });
    }
  }
  return out;
}

export interface PaintTerrainResult {
  ok: boolean;
  state: IslandState;
  reason?: 'invalid';
}

/** 한 칸을 모래사장('sand') 또는 잔디('grass')로 칠한다 — 비용 0 · 실패하면 원래 상태 그대로 */
export function tryPaintTerrainTile(state: IslandState, x: number, y: number, target: 'sand' | 'grass'): PaintTerrainResult {
  const list = target === 'sand' ? beachPaintableTiles(state) : beachEraseTiles(state);
  if (!list.some((t) => t.x === x && t.y === y)) return { ok: false, state, reason: 'invalid' };
  return { ok: true, state: withTile(state, x, y, target) };
}
