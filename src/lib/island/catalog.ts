/**
 * 봉봉 아일랜드 Phase 10 — 19종 가게·시설 카탈로그 · 3막 해금 · 시설 레벨업 · 다양성 시너지 ·
 * 봉봉 스타 특전 · 엔딩 · 뉴게임+ (GDD §8-7 · §8-11 · §8-12 · §10-E · §10-F ③ · §10-G ④⑤⑥).
 *
 * 게임 상태를 바꾸지 않는 순수 함수 모음(각성 함수는 새 상태를 돌려준다).
 *
 *  - 해금(§10-G ⑤): 막 안 순서대로 — 이전 가게 1개 건설 + 섬 Lv.(1막 1, 2막 3, 3막 5) 충족 시 다음 가게 해금
 *  - 시즌 한정(빠지=여름 · 식물원=가을 · 스키장=겨울): 비시즌에는 자리 유지 + '시즌 휴업' — 영업에서 빠짐(유지비·평판 감점 없음)
 *  - 가게 레벨업 Lv.1→5: Lv.2 건설비 ×0.8 · Lv.3 ×1.5 · Lv.4 ×2.5 · Lv.5 ×4(자재는 건설 자재의 50%씩)
 *  - 다양성 시너지(§10-G ④): 카테고리 3종 이상 운영 시 객단가 +5% · 4종 전부 +10%와 평판 +0.1
 *  - 동일 가게 도배(§10-G ④): 2호점부터 호당 수요 -15% (최대 -45%), 단가는 그대로
 *  - 봉봉 스타 특전 6종(§10-G ⑥): 레벨 0/1/2 — 2레벨은 숫자 2배(Phase 10 기본값, 현황 문서 기록)
 *  - 엔딩: Lv.7 군도 + 섬 평판 ★4.7+ + 누적 관광객 5,000명 (GDD §10-E)
 *  - 뉴게임+: 별·특전·회차를 들고 새 섬 — 회차마다 건설·확장 비용 +10%(최대 +50%)
 */
import { PERKS, SHOPS, type DummyPerk, type DummyShop, type ShopCategory } from './dummy';
import { applyResourceDelta, REPUTATION_MAX } from './resources';
import type { Building, BuildingKind, GameMeta, IslandState, PerkId, Season } from './types';

/* ---------- 카탈로그 도우미 ---------- */

export function shopDefAny(kind: string): DummyShop | undefined {
  return SHOPS.find((shop) => shop.id === kind);
}

export function allShopKinds(): string[] {
  return SHOPS.map((shop) => shop.id);
}

/** 손님 1명당 식자재 소모 칸 (0 이면 식자재 없이 운영) */
export function shopStockUse(kind: string): number {
  return shopDefAny(kind)?.stockUse ?? 0;
}

export function shopNeedsStock(kind: string): boolean {
  return shopStockUse(kind) > 0;
}

export function shopCategoryOf(kind: string): ShopCategory | null {
  return shopDefAny(kind)?.category ?? null;
}

/** 계절 한정 시설인가 (여름 빠지 · 가을 식물원 · 겨울 스키장) */
export function shopSeason(kind: string): Season | null {
  return shopDefAny(kind)?.season ?? null;
}

/** 그 계절에 영업하는가 — 상시 시설은 늘 true, 시즌 한정 시설은 그 계절만 */
export function isShopOpenInSeason(kind: string, season: Season): boolean {
  const need = shopSeason(kind);
  return need === null || need === season;
}

/** 지금 영업 중인(계절이 맞는) 가게 건물 — 손님 배분 · 품절 팻말 · 자동 발주 대상 */
export function isShopOpen(building: Building, season: Season): boolean {
  return shopDefAny(building.kind) !== undefined && isShopOpenInSeason(building.kind, season);
}

export function openShopBuildings(state: IslandState): Building[] {
  return state.buildings.filter((b) => isShopOpen(b, state.time.season));
}

/** 비시즌 휴업 중인 시설 건물 id (시즌 휴업/준비 중 팻말 · 영업 제외) */
export function offSeasonShopIds(state: IslandState): string[] {
  return state.buildings
    .filter((b) => shopDefAny(b.kind) && !isShopOpen(b, state.time.season))
    .map((b) => b.id);
}

/* ---------- 3막 해금 로드맵 (GDD §8-11 · §10-G ⑤) ---------- */

export type ShopUnlockState = 'owned' | 'open' | 'locked-level' | 'locked-prev';

export interface ShopUnlock {
  status: ShopUnlockState;
  /** 잠긴 경우: 필요한 섬 레벨 (막 해금 레벨) */
  needLevel: number;
  /** 잠긴 경우(locked-prev): 먼저 지어야 하는 이전 가게 id */
  prevId: string | null;
}

const ACT_UNLOCK_LEVEL: Record<1 | 2 | 3, number> = { 1: 1, 2: 3, 3: 5 };

/** 막 안 순서대로 이전 가게 id (같은 막의 바로 앞 가게 · 막의 첫 가게는 null) */
export function prevShopInAct(shopId: string): string | null {
  const shop = shopDefAny(shopId);
  if (!shop) return null;
  const actShops = SHOPS.filter((s) => s.act === shop.act);
  const index = actShops.findIndex((s) => s.id === shopId);
  if (index <= 0) return null;
  return actShops[index - 1].id;
}

/**
 * 가게 하나의 해금 상태.
 *  - owned: 시작부터 영업 중(테이크아웃 카페)
 *  - locked-level: 섬 Lv. 가 막 해금 레벨(1막 1 · 2막 3 · 3막 5)보다 낮다
 *  - locked-prev: 같은 막의 이전 가게를 아직 짓지 않았다
 *  - open: 지금 지을 수 있다 (2호점 이상도 허용)
 */
export function shopUnlockFor(state: IslandState, shopId: string): ShopUnlock {
  const shop = shopDefAny(shopId);
  if (!shop) return { status: 'locked-level', needLevel: 99, prevId: null };
  if (shop.owned) return { status: 'owned', needLevel: 1, prevId: null };
  const needLevel = ACT_UNLOCK_LEVEL[shop.act];
  if (state.island.level < needLevel) return { status: 'locked-level', needLevel, prevId: null };
  const prev = prevShopInAct(shopId);
  if (prev) {
    const prevDef = shopDefAny(prev);
    // 시작부터 영업 중인 가게(테이크아웃 카페)는 처음부터 지어진 것으로 본다
    const built = prevDef?.owned || state.buildings.some((b) => b.kind === prev);
    if (!built) return { status: 'locked-prev', needLevel, prevId: prev };
  }
  return { status: 'open', needLevel, prevId: null };
}

/** 지금 지을 수 있는 다음 가게 (막 안 순서 기준) — 빌드 시트 안내용 */
export function nextLockedShop(state: IslandState): DummyShop | null {
  for (const shop of SHOPS) {
    if (shop.owned) continue;
    const st = shopUnlockFor(state, shop.id);
    if (st.status !== 'open') return shop;
  }
  return null;
}

/* ---------- 시설 레벨업 (GDD §10-G ⑤) ---------- */

/** 레벨업 비용 배율 — Lv.2 건설비 ×0.8 · Lv.3 ×1.5 · Lv.4 ×2.5 · Lv.5 ×4 */
export const LEVEL_UP_COIN_MULT = [0.8, 1.5, 2.5, 4] as const;
/** 레벨업 자재 = 건설 자재의 50%씩 */
export const LEVEL_UP_MATERIAL_RATIO = 0.5;
export const MAX_SHOP_LEVEL = 5;

export interface LevelCost {
  coin: number;
  wood: number;
  stone: number;
  steel: number;
  glass: number;
}

/** 지금 레벨에서 다음 레벨로 올리는 비용 (Lv.5 면 null) */
export function levelUpCostFor(kind: string, currentLevel: number): LevelCost | null {
  if (currentLevel >= MAX_SHOP_LEVEL) return null;
  const shop = shopDefAny(kind);
  if (!shop) return null;
  const mult = LEVEL_UP_COIN_MULT[Math.max(0, currentLevel - 1)];
  return {
    coin: Math.round(shop.coin * mult),
    wood: Math.floor((shop.wood ?? 0) * LEVEL_UP_MATERIAL_RATIO),
    stone: Math.floor((shop.stone ?? 0) * LEVEL_UP_MATERIAL_RATIO),
    steel: Math.floor((shop.steel ?? 0) * LEVEL_UP_MATERIAL_RATIO),
    glass: Math.floor((shop.glass ?? 0) * LEVEL_UP_MATERIAL_RATIO),
  };
}

export function canAffordCost(res: IslandState['resources'], cost: LevelCost): boolean {
  return (
    res.coin >= cost.coin &&
    res.wood >= cost.wood &&
    res.stone >= cost.stone &&
    res.steel >= cost.steel &&
    res.glass >= cost.glass
  );
}

export interface LevelUpResult {
  ok: boolean;
  state: IslandState;
  reason?: 'missing' | 'max' | 'cost';
  cost?: LevelCost;
  level?: number;
}

/** 가게·시설 레벨업 Lv.n → Lv.n+1 — 코인·자재 차감 · 수용 +1 · 단가 배율↑ · 처리시간 -5% */
export function tryLevelUpBuilding(state: IslandState, buildingId: string): LevelUpResult {
  const building = state.buildings.find((b) => b.id === buildingId);
  if (!building || !shopDefAny(building.kind)) return { ok: false, state, reason: 'missing' };
  const cost = levelUpCostFor(building.kind, building.level);
  if (!cost) return { ok: false, state, reason: 'max' };
  if (!canAffordCost(state.resources, cost)) return { ok: false, state, reason: 'cost', cost };
  const funded = applyResourceDelta(state, {
    coin: -cost.coin,
    wood: -cost.wood,
    stone: -cost.stone,
    steel: -cost.steel,
    glass: -cost.glass,
  });
  const level = Math.min(MAX_SHOP_LEVEL, building.level + 1);
  return {
    ok: true,
    state: { ...funded, buildings: funded.buildings.map((b) => (b.id === buildingId ? { ...b, level } : b)) },
    cost,
    level,
  };
}

/* ---------- 다양성 시너지 · 도배 방지 (GDD §10-F ③ · §10-G ④) ---------- */

export const DIVERSITY_CATEGORIES: ShopCategory[] = ['food', 'cafe', 'stay', 'activity'];
/** 카테고리 3종 이상 객단가 +5% · 4종 전부 +10% */
export const DIVERSITY_PRICE_MULT_3 = 1.05;
export const DIVERSITY_PRICE_MULT_4 = 1.1;
/** 4종 전부 운영 시 하루 평판 +0.1 (rollDayChange 에서 적용) */
export const DIVERSITY_REP_BONUS_4 = 0.1;

export interface DiversityInfo {
  /** 지금 영업 중인 카테고리 (중복 제거) */
  categories: ShopCategory[];
  count: number;
  /** 객단가 배율 (1 · 1.05 · 1.1) */
  priceMult: number;
  /** 하루 평판 보너스 (0 · 0.1) */
  reputationBonus: number;
}

/** 영업 중(시즌 포함 · 폐점 아님)인 가게들의 카테고리 조합 */
export function diversityInfo(state: IslandState): DiversityInfo {
  const set = new Set<ShopCategory>();
  for (const b of state.buildings) {
    if (!isShopOpen(b, state.time.season)) continue;
    const cat = shopCategoryOf(b.kind);
    if (cat) set.add(cat);
  }
  const categories = DIVERSITY_CATEGORIES.filter((c) => set.has(c));
  const count = categories.length;
  const priceMult = count >= 4 ? DIVERSITY_PRICE_MULT_4 : count >= 3 ? DIVERSITY_PRICE_MULT_3 : 1;
  const reputationBonus = count >= 4 ? DIVERSITY_REP_BONUS_4 : 0;
  return { categories, count, priceMult, reputationBonus };
}

/** 동일 가게 도배 — 같은 kind 건물 중 몇 번째인지 (0-based, 건설 순) → 수요 배율 1 / 0.85 / 0.7 / 0.55 */
export const BRANCH_DEMAND_STEP = 0.15;
export const BRANCH_DEMAND_FLOOR = 0.55;

export function branchDemandFactor(state: IslandState, building: Building): number {
  const same = state.buildings.filter((b) => b.kind === building.kind);
  const index = same.findIndex((b) => b.id === building.id);
  if (index <= 0) return 1;
  return Math.max(BRANCH_DEMAND_FLOOR, 1 - BRANCH_DEMAND_STEP * index);
}

/* ---------- 봉봉 스타 특전 6종 (GDD §10-E · §10-G ⑥) ---------- */

export const PERK_MAX_LEVEL = 2;
export const PERK_ORDER: PerkId[] = ['firstDig', 'goldenRegular', 'coldStorage', 'masterOwner', 'wordOfMouth', 'islandLegend'];

export function perkDef(id: PerkId): DummyPerk {
  return PERKS.find((p) => p.id === id)!;
}

export function createInitialMeta(): GameMeta {
  return {
    stars: 0,
    perks: { firstDig: 0, goldenRegular: 0, coldStorage: 0, masterOwner: 0, wordOfMouth: 0, islandLegend: 0 },
    round: 1,
    endings: 0,
    endingSeenRound: 0,
  };
}

export function perkLevel(state: Pick<IslandState, 'meta'>, id: PerkId): number {
  return Math.max(0, Math.min(PERK_MAX_LEVEL, state.meta.perks[id] ?? 0));
}

/** ⭐1 첫 삽의 축복 — 시작 코인 +1,000G/레벨 */
export const FIRST_DIG_COIN = 1000;
/** ⭐2 황금 단골 — 기본 만족 확률 +5%p/레벨 */
export const GOLDEN_REGULAR_BONUS = 0.05;
/** ⭐3 냉장 보관 기술 — 신선도 구매일 7 + 2×레벨 (Lv.1 최상 7일·하락 8일·폐기 9일) */
export const COLD_STORAGE_DAYS = 2;
/** ⭐4 마스터 오너 — 스킬업 비용 -20%/레벨 */
export const MASTER_OWNER_DISCOUNT = 0.2;
/** ⭐5 입소문 체질 — 마케팅 효과 +20%/레벨 (악평 1건당 추가 악평 확률 20%/레벨) */
export const WORD_OF_MOUTH_BONUS = 0.2;
/** ⭐6 섬의 전설 — 러시 문턱 ★4.5 - 0.2/레벨 (Lv.1 ★4.3) */
export const ISLAND_LEGEND_RUSH_STEP = 0.2;

export function startCoinFor(meta: GameMeta): number {
  return 500 + FIRST_DIG_COIN * Math.max(0, Math.min(PERK_MAX_LEVEL, meta.perks.firstDig ?? 0));
}

/** 첫 확장(Lv.1→2) 비용 할인율 — ⭐1 레벨당 30% (Lv.2 60%) */
export function firstExpandDiscount(meta: GameMeta, currentLevel: number): number {
  if (currentLevel !== 1) return 0;
  return 0.3 * Math.max(0, Math.min(PERK_MAX_LEVEL, meta.perks.firstDig ?? 0));
}

export function baseSatPerkBonus(meta: GameMeta): number {
  return GOLDEN_REGULAR_BONUS * Math.max(0, Math.min(PERK_MAX_LEVEL, meta.perks.goldenRegular ?? 0));
}

/** 프리미엄·특산 구매 시 신선도 남은 일수 — 기본 7일, 냉장 보관 특전 레벨당 +2일 */
export function freshPurchaseDaysFor(meta: GameMeta): number {
  return 7 + COLD_STORAGE_DAYS * Math.max(0, Math.min(PERK_MAX_LEVEL, meta.perks.coldStorage ?? 0));
}

export function skillUpDiscountFor(meta: GameMeta): number {
  return MASTER_OWNER_DISCOUNT * Math.max(0, Math.min(PERK_MAX_LEVEL, meta.perks.masterOwner ?? 0));
}

export function marketingPerkMultiplier(meta: GameMeta): number {
  return 1 + WORD_OF_MOUTH_BONUS * Math.max(0, Math.min(PERK_MAX_LEVEL, meta.perks.wordOfMouth ?? 0));
}

export function rushThresholdFor(meta: GameMeta): number {
  return 4.5 - ISLAND_LEGEND_RUSH_STEP * Math.max(0, Math.min(PERK_MAX_LEVEL, meta.perks.islandLegend ?? 0));
}

/** 뉴게임+ 회차 난이도 — 회차마다 건설·확장 비용 +10%, 최대 +50% (round 1 = 1.0) */
export const ROUND_COST_STEP = 0.1;
export const ROUND_COST_MAX = 0.5;

export function roundCostMult(meta: GameMeta): number {
  return 1 + Math.min(ROUND_COST_MAX, ROUND_COST_STEP * Math.max(0, meta.round - 1));
}

export interface PerkSpendResult {
  ok: boolean;
  state: IslandState;
  reason?: 'stars' | 'max' | 'missing';
  level?: number;
}

/** 봉봉 스타 1개로 특전 강화 (0→1 또는 1→2) */
export function spendStarOnPerk(state: IslandState, perkId: PerkId): PerkSpendResult {
  if (!PERK_ORDER.includes(perkId)) return { ok: false, state, reason: 'missing' };
  if (state.meta.stars <= 0) return { ok: false, state, reason: 'stars' };
  const lv = perkLevel(state, perkId);
  if (lv >= PERK_MAX_LEVEL) return { ok: false, state, reason: 'max' };
  const meta: GameMeta = {
    ...state.meta,
    stars: state.meta.stars - 1,
    perks: { ...state.meta.perks, [perkId]: lv + 1 },
  };
  return { ok: true, state: { ...state, meta }, level: lv + 1 };
}

/* ---------- 1회차 엔딩 (GDD §10-E) ---------- */

export const ENDING_LEVEL = 7;
export const ENDING_RATING = 4.7;
export const ENDING_GUESTS = 5000;

export interface EndingGoal {
  key: 'level' | 'rating' | 'guests';
  /** i18n 키 */
  label: string;
  done: boolean;
  value: number;
  target: number;
}

export interface EndingStatus {
  goals: EndingGoal[];
  achieved: boolean;
  /** 이번 회차 엔딩 연출을 아직 안 봤는지 */
  fresh: boolean;
}

export function endingStatus(state: IslandState): EndingStatus {
  const goals: EndingGoal[] = [
    { key: 'level', label: 'Lv.7 군도 도달', done: state.island.level >= ENDING_LEVEL, value: state.island.level, target: ENDING_LEVEL },
    { key: 'rating', label: '섬 평판 ★4.7 이상', done: state.resources.reputation >= ENDING_RATING, value: state.resources.reputation, target: ENDING_RATING },
    { key: 'guests', label: '누적 관광객 5,000명', done: state.sim.totalGuests >= ENDING_GUESTS, value: state.sim.totalGuests, target: ENDING_GUESTS },
  ];
  const achieved = goals.every((g) => g.done);
  return { goals, achieved, fresh: achieved && state.meta.endingSeenRound !== state.meta.round };
}

/**
 * 엔딩 조건을 채웠으면 딱 한 번 기록한다 — endings +1 · 봉봉 스타 ⭐ +1 · endingSeenRound = round.
 * 조건이 안 찼거나 이번 회차에 이미 기록했으면 같은 상태 참조를 돌려준다.
 */
export function evaluateEnding(state: IslandState): IslandState {
  const status = endingStatus(state);
  if (!status.fresh) return state;
  return {
    ...state,
    meta: {
      ...state.meta,
      stars: state.meta.stars + 1,
      endings: state.meta.endings + 1,
      endingSeenRound: state.meta.round,
    },
  };
}

/** 뉴게임+ — 별·특전·회차만 계승하고 새 섬의 초기 상태를 만든다 (엔딩 조건은 동일) */
export function nextRoundMeta(meta: GameMeta): GameMeta {
  return {
    stars: meta.stars,
    perks: { ...meta.perks },
    round: meta.round + 1,
    endings: meta.endings,
    endingSeenRound: 0,
  };
}

/** 평판 +0.1 클램프 도우미 (다양성 시너지) */
export function addReputationBonus(reputation: number, bonus: number): number {
  return Math.min(REPUTATION_MAX, Math.round((reputation + bonus) * 100) / 100);
}

/** 건물 kind 가 19종 가게·시설 중 하나인지 (문자열 기준) */
export function isCatalogShopKind(kind: BuildingKind | string): boolean {
  return shopDefAny(kind) !== undefined;
}
