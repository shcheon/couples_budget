/**
 * 봉봉 아일랜드 Phase 8 — 가게 운영 (GDD §6 · §7 · §8 · §10-F ①②⑥ · §10-G ①④).
 *
 * 게임 상태를 바꾸지 않는 순수 함수 모음이다. 손님 시뮬레이션(guests.ts) · 시트 UI ·
 * 다음 날 전환(world.ts) · 저장 정규화(storage.ts)가 모두 여기 규칙을 쓴다.
 *
 *  - 직원 고용: 가게당 최대 3명 · 고용비 1번째 300G · 2번째 800G · 3번째 1,800G · 인원당 처리 슬롯 +1
 *  - 스킬 3축(조리/속도/서비스) Lv.1~10 · 스킬업 `80 × n^1.6 G`(반올림, 축별 독립 · dummy.ts skillUpCost)
 *    · 조리 +1.2%p/Lv · 속도 처리시간 -3%/Lv · 서비스 +0.8%p/Lv · 팁 +2%/Lv · 주력 축 ×1.5
 *  - 가게의 축별 스킬 레벨 = 소속 직원 중 그 축의 최고 레벨 (최고 직원이 그 축을 맡는다)
 *  - 식자재 4등급: 기본 8G · 로컬 14G · 프리미엄 28G · 특산 55G (기준가, 시세 배율 0.8~1.3)
 *    · 판매가 배율 기본 ×1.0 · 로컬 ×1.25 · 프리미엄 ×1.7 · 특산 ×2.4 (신선도 6일차는 가산분 절반)
 *    · 만족 보정 기본 0%p · 로컬 +5%p · 프리미엄 +12%p · 특산 +18%p (신선도 6일차는 절반)
 *  - 신선도(프리미엄 · 특산만): 구매일 `freshDaysLeft 7` → 하루마다 -1 → 2 이상 최상 · 1 하락 · 0 폐기
 *  - 재고 소모: 손님 1명당 1칸 (가장 높은 등급 우선, 같은 등급이면 먼저 상하는 묶음부터)
 *  - 품절: 재고 0 → 품절 팻말 · 손님이 오면 헛걸음 악평 1점 (매출 없음)
 *  - 만족 확률: 시설 기본 + 직원 스킬 + 식자재 보정 - 대기줄 - 쓰레기 + 회복 액션 → 5%~98% 클램프
 *  - 쓰레기: 손님 10명 퇴장당 1개 · 방치 5개부터 -2%p/개(최대 -10%p) · 직접 청소 +2G · 온기 +1
 *  - 사과 할인 1,500G (+15%p · 단가 -20% · 쿨다운 7일) · 리모델링 데이 4,000G (+25%p · 평판 하한 +0.2 · 쿨다운 14일)
 *
 * Phase 9+ (마케팅 · 날씨 · 계절 비수기 0.6배 특가 · 특별 손님 · 미식가 팁) 은 여기에 없다.
 */
import { GRADES, SHOPS, skillUpCost, type DummyShop } from './dummy';
import {
  addReputationBonus,
  baseSatPerkBonus,
  diversityInfo,
  freshPurchaseDaysFor,
  isShopOpen,
  shopNeedsStock,
  skillUpDiscountFor,
} from './catalog';
import { mulberry32, tileCenter } from './iso';
import { absoluteDay } from './layout';
import { isShopPromoted, SHOP_AD_SALES_MULT } from './marketing';
import { applyMissionEvent, resetTouchDay, syncReputationMission } from './missions';
import { applyResourceDelta, REPUTATION_MAX, REPUTATION_MIN } from './resources';
import {
  FESTIVAL_SALES_MULT,
  isFestivalDay,
  offSeasonMarketMult,
  prevSeasonDate,
  rollWeatherForDay,
} from './season';
import type {
  Building,
  FreshState,
  IngredientGrade,
  InventoryState,
  IslandState,
  MarketState,
  RecoveryAction,
  RecoveryKey,
  RecoveryState,
  ReviewCause,
  ReviewEntry,
  ReviewMood,
  Season,
  ShopBuildingKind,
  SkillAxis,
  SpecialGuestKind,
  StaffMember,
  StockLot,
  TrashItem,
  WeatherState,
} from './types';

/* ---------- 가게 · 등급 기본값 ---------- */

/** 19종 가게·시설 (GDD §8-7 · §8-12) — Phase 10 부터 전부 */
export const SHOP_KINDS: ShopBuildingKind[] = SHOPS.map((shop) => shop.id) as ShopBuildingKind[];

export function isShopKind(kind: Building['kind']): kind is ShopBuildingKind {
  return (SHOP_KINDS as string[]).includes(kind);
}

export function shopDef(kind: Building['kind']): DummyShop | undefined {
  return SHOPS.find((shop) => shop.id === kind);
}

export function shopEmoji(kind: Building['kind']): string {
  return shopDef(kind)?.emoji ?? '🏪';
}

/** 가게 주력 스킬 축 (GDD §8-12) */
export function shopMainSkills(kind: Building['kind']): SkillAxis[] {
  return (shopDef(kind)?.skill ?? []) as SkillAxis[];
}

/** 가게 기본 단가 (GDD §8-12 — 등급 배율 전) */
export function shopBasePrice(kind: Building['kind']): number {
  return shopDef(kind)?.price ?? 25;
}

/** 가게 기본 처리시간(게임 분 = 1x 초) — 레벨·속도 스킬 보정 전 */
export function shopBaseServiceMinutes(kind: Building['kind']): number {
  return shopDef(kind)?.sec ?? 4;
}

export const GRADE_ORDER: IngredientGrade[] = ['basic', 'local', 'premium', 'rare'];

/** 기준가 (칸당 G) — GDD §10-G ④ */
export const GRADE_BASE_PRICE: Record<IngredientGrade, number> = { basic: 8, local: 14, premium: 28, rare: 55 };

/** 식자재 등급별 판매가 배율 (GDD §10-F ②) */
export const GRADE_PRICE_MULT: Record<IngredientGrade, number> = { basic: 1.0, local: 1.25, premium: 1.7, rare: 2.4 };

/** 식자재 등급별 만족 보정 (decimal, GDD §10-G ④) */
export const GRADE_SAT_BONUS: Record<IngredientGrade, number> = { basic: 0, local: 0.05, premium: 0.12, rare: 0.18 };

/** 신선도가 있는 등급 — 프리미엄 · 특산만 (GDD §8-2) */
export function hasExpiry(grade: IngredientGrade): boolean {
  return grade === 'premium' || grade === 'rare';
}

/** 구매 당일 신선도 칸 수 — 7 이면 6일 뒤 하락(1), 7일 뒤 폐기(0) */
export const FRESH_PURCHASE_DAYS = 7;
/** 신선도 하락 기준 — 남은 일수 1 이면 6일차(하락) */
export const FRESH_DEGRADED_AT = 1;

export function gradeName(grade: IngredientGrade): string {
  return GRADES.find((g) => g.id === grade)?.name ?? grade;
}

export function gradeEmoji(grade: IngredientGrade): string {
  return GRADES.find((g) => g.id === grade)?.emoji ?? '🌱';
}

/* ---------- 스킬 · 직원 ---------- */

/** 가게당 최대 직원 3명 (GDD §10-G ④) */
export const STAFF_MAX = 3;
/** n번째 고용비 — 지금 직원 수가 인덱스 (1번째 300G · 2번째 800G · 3번째 1,800G) */
export const HIRE_COSTS = [300, 800, 1800] as const;
/** 스킬 축별 1레벨당 보정 (GDD §10-G ④) */
export const SKILL_COOK_PER_LEVEL = 0.012;
export const SKILL_SPEED_PER_LEVEL = 0.03;
export const SKILL_SERVICE_PER_LEVEL = 0.008;
export const SKILL_TIP_PER_LEVEL = 0.02;
/** 주력 스킬 축 보정 ×1.5 */
export const MAIN_SKILL_MULT = 1.5;
/** 대만족 서비스 팁 기본 비율 — 20% (Phase 6 기본값) */
export const BASE_TIP_RATE = 0.2;

export function hireCostFor(staffCount: number): number | null {
  return staffCount >= 0 && staffCount < HIRE_COSTS.length ? HIRE_COSTS[staffCount] : null;
}

/**
 * 가게의 축별 스킬 레벨 — 소속 직원 중 그 축의 최고 레벨(없으면 1 = 기본값).
 * 새 직원을 고용해도 기존 직원의 스킬이 희석되지 않고, 축을 올린 직원이 그 축을 맡는다.
 */
export function shopSkillLevel(state: IslandState, shopId: string, axis: SkillAxis): number {
  let best = 0;
  for (const member of state.staff) {
    if (member.shopId !== shopId) continue;
    best = Math.max(best, member.skills[axis] ?? 1);
  }
  return best > 0 ? Math.min(10, best) : 1;
}

/** 축별 스킬 보정 (decimal) — (레벨-1) × 1레벨당 보정 × (주력 축 ? 1.5 : 1) */
export function skillAxisBonus(state: IslandState, building: Building, axis: SkillAxis): number {
  const lv = shopSkillLevel(state, building.id, axis);
  const main = shopMainSkills(building.kind).includes(axis);
  const mult = main ? MAIN_SKILL_MULT : 1;
  if (axis === 'cook') return (lv - 1) * SKILL_COOK_PER_LEVEL * mult;
  if (axis === 'service') return (lv - 1) * SKILL_SERVICE_PER_LEVEL * mult;
  return 0;
}

/** 만족 확률에 더해지는 직원 스킬 보정 — 조리 + 서비스 */
export function skillSatisfactionBonus(state: IslandState, building: Building): number {
  return skillAxisBonus(state, building, 'cook') + skillAxisBonus(state, building, 'service');
}

/** 대만족 팁 비율 — 기본 20% + 서비스 스킬 +2%/Lv (주력 ×1.5) */
export function tipRateFor(state: IslandState, building: Building): number {
  const lv = shopSkillLevel(state, building.id, 'service');
  const main = shopMainSkills(building.kind).includes('service');
  const mult = main ? MAIN_SKILL_MULT : 1;
  return BASE_TIP_RATE + (lv - 1) * SKILL_TIP_PER_LEVEL * mult;
}

/** 속도 스킬 처리시간 배율 — 0.97^((레벨-1) × 주력 보정) */
export function speedFactorFor(state: IslandState, building: Building): number {
  const lv = shopSkillLevel(state, building.id, 'speed');
  const main = shopMainSkills(building.kind).includes('speed');
  const steps = (lv - 1) * (main ? MAIN_SKILL_MULT : 1);
  return Math.pow(1 - SKILL_SPEED_PER_LEVEL, steps);
}

/**
 * 손님 한 명 처리시간 (게임 분) — 기본 처리시간 × 0.95^(레벨-1) × 속도 스킬 배율, 최소 1분.
 * Lv.1 · 스킬 Lv.1 이면 기본값 그대로(카페 4게임분 = 1x 4초).
 */
export function serviceMinutesFor(state: IslandState, building: Building): number {
  const minutes =
    shopBaseServiceMinutes(building.kind) *
    Math.pow(0.95, Math.max(0, building.level - 1)) *
    speedFactorFor(state, building);
  return Math.max(1, Math.round(minutes));
}

/** Phase 10 — 펜션 체류 정원 (팀) — 수용 4팀 · 레벨당 +1팀 */
export function stayCapacityFor(building: Building): number {
  return (shopDef(building.kind)?.capacity ?? 4) + Math.max(0, building.level - 1);
}

/* ---------- 신선도 · 등급 효과 ---------- */

export function freshStateOf(grade: IngredientGrade, freshDaysLeft: number | null): FreshState {
  if (!hasExpiry(grade)) return 'none';
  if (freshDaysLeft === null) return 'best';
  if (freshDaysLeft <= 0) return 'expired';
  if (freshDaysLeft <= FRESH_DEGRADED_AT) return 'degraded';
  return 'best';
}

/** 등급 판매가 배율 — 신선도 하락(6일차)이면 가산분 절반 (프리미엄 1.7 → 1.35 · 특산 2.4 → 1.7) */
export function gradePriceMult(grade: IngredientGrade, fresh: FreshState): number {
  const mult = GRADE_PRICE_MULT[grade];
  if (fresh === 'expired') return 0;
  if (fresh === 'degraded') return 1 + (mult - 1) * 0.5;
  return mult;
}

/** 등급 만족 보정 — 신선도 하락(6일차)이면 절반 (프리미엄 +12%p → +6%p) */
export function gradeSatBonus(grade: IngredientGrade, fresh: FreshState): number {
  const bonus = GRADE_SAT_BONUS[grade];
  if (fresh === 'expired') return 0;
  if (fresh === 'degraded') return bonus * 0.5;
  return bonus;
}

/* ---------- 재고 ---------- */

/** 재고 용량 — 가게 Lv.1 30칸 · 레벨당 +15칸 (GDD §10-G ④) */
export const STOCK_CAP_BASE = 30;
export const STOCK_CAP_PER_LEVEL = 15;

export function stockCapacityFor(level: number): number {
  return STOCK_CAP_BASE + Math.max(0, level - 1) * STOCK_CAP_PER_LEVEL;
}

export function shopStockTotal(state: IslandState, shopId: string): number {
  return (state.inventory.shops[shopId]?.lots ?? []).reduce((sum, lot) => sum + lot.qty, 0);
}

/** 쓸 수 있는 묶음 — 수량 > 0 이고 신선도가 폐기(0)가 아닌 것 */
export function isLotUsable(lot: StockLot): boolean {
  if (lot.qty <= 0) return false;
  return freshStateOf(lot.grade, lot.freshDaysLeft) !== 'expired';
}

const GRADE_RANK: Record<IngredientGrade, number> = { basic: 1, local: 2, premium: 3, rare: 4 };

/**
 * 손님 1명에게 쓸 식자재 묶음 — 최상 등급 우선(특산 > 프리미엄 > 로컬 > 기본),
 * 같은 등급이면 먼저 상하는 묶음(신선도 남은 일수 적은 것)부터 쓴다.
 */
export function pickStockLot(state: IslandState, shopId: string): StockLot | null {
  return pickStockLotFromLots(state.inventory.shops[shopId]?.lots ?? []);
}

export function pickStockLotFromLots(lots: StockLot[]): StockLot | null {
  const usable = lots.filter(isLotUsable);
  if (usable.length === 0) return null;
  usable.sort((a, b) => {
    const r = GRADE_RANK[b.grade] - GRADE_RANK[a.grade];
    if (r !== 0) return r;
    const fa = a.freshDaysLeft === null ? Number.MAX_SAFE_INTEGER : a.freshDaysLeft;
    const fb = b.freshDaysLeft === null ? Number.MAX_SAFE_INTEGER : b.freshDaysLeft;
    return fa - fb;
  });
  return usable[0];
}

/** 가게 재고가 0인가 — 품절 (GDD §8-4). 식자재 없이 운영되는 시설(소모 0)은 품절이 없다 */
export function isShopSoldOut(state: IslandState, shopId: string): boolean {
  const building = state.buildings.find((b) => b.id === shopId);
  if (!building || !shopNeedsStock(building.kind)) return false;
  return pickStockLot(state, shopId) === null;
}

/** 품절 상태인 가게 건물 id 목록 — 캔버스 품절 팻말 (비시즌 휴업 시설은 빼고) */
export function soldOutShopIds(state: IslandState): string[] {
  const ids: string[] = [];
  for (const building of state.buildings) {
    if (!isShopKind(building.kind)) continue;
    if (!isShopOpen(building, state.time.season)) continue;
    if (!shopNeedsStock(building.kind)) continue;
    if (isShopSoldOut(state, building.id)) ids.push(building.id);
  }
  return ids;
}

export interface ConsumeStockResult {
  inventory: InventoryState;
  grade: IngredientGrade;
  fresh: FreshState;
  lotId: string | null;
}

/** 재고에서 1칸 소모 — 쓸 묶음이 없으면 lotId null (품절) */
export function consumeStockOne(inventory: InventoryState, shopId: string): ConsumeStockResult {
  const shop = inventory.shops[shopId];
  const lots = shop?.lots ?? [];
  const pick = pickStockLotFromLots(lots);
  if (!pick) {
    return { inventory, grade: 'basic', fresh: 'none', lotId: null };
  }
  const grade = pick.grade;
  const fresh = freshStateOf(pick.grade, pick.freshDaysLeft);
  const nextLots: StockLot[] = [];
  for (const lot of lots) {
    if (lot.id !== pick.id) {
      nextLots.push(lot);
      continue;
    }
    const qty = lot.qty - 1;
    if (qty > 0) nextLots.push({ ...lot, qty });
  }
  const nextInventory: InventoryState = {
    shops: { ...inventory.shops, [shopId]: { lots: nextLots } },
  };
  return { inventory: nextInventory, grade, fresh, lotId: pick.id };
}

/** 가게 로컬 재고(lots)에서 1칸 소모 — guests.ts 가 한 게임 분 안에서 재고를 넘겨 쓸 때 */
export function consumeStockOneFromLots(lots: StockLot[]): { lots: StockLot[]; grade: IngredientGrade; fresh: FreshState; soldOut: boolean } {
  const pick = pickStockLotFromLots(lots);
  if (!pick) return { lots, grade: 'basic', fresh: 'none', soldOut: true };
  const grade = pick.grade;
  const fresh = freshStateOf(pick.grade, pick.freshDaysLeft);
  const next: StockLot[] = [];
  for (const lot of lots) {
    if (lot.id !== pick.id) {
      next.push(lot);
      continue;
    }
    if (lot.qty - 1 > 0) next.push({ ...lot, qty: lot.qty - 1 });
  }
  return { lots: next, grade, fresh, soldOut: false };
}

/** Phase 10 — 손님 1명에게 n칸(소고기집·일식집 2칸) 소모 — 모자라면 부족으로 실패(품절) */
export function consumeStockFromLots(
  lots: StockLot[],
  qty: number,
): { lots: StockLot[]; grade: IngredientGrade; fresh: FreshState; ok: boolean } {
  // 1칸을 여러 번 소모하되, 중간에 떨어지면 원래 lots 를 돌려주고 실패
  let cur = lots;
  let grade: IngredientGrade = 'basic';
  let fresh: FreshState = 'none';
  for (let k = 0; k < Math.max(1, qty); k += 1) {
    const taken = consumeStockOneFromLots(cur);
    if (taken.soldOut) return { lots, grade: 'basic', fresh: 'none', ok: false };
    cur = taken.lots;
    if (k === 0) {
      grade = taken.grade;
      fresh = taken.fresh;
    }
  }
  return { lots: cur, grade, fresh, ok: true };
}

export function pickStockLotFromInventory(inventory: InventoryState, shopId: string): StockLot | null {
  return pickStockLotFromLots(inventory.shops[shopId]?.lots ?? []);
}

/* ---------- 시세 (GDD §8-3 · §10-G ④: 매일 기준가 ×0.8~1.3 균일 변동) ---------- */

export const MARKET_MIN = 0.8;
export const MARKET_MAX = 1.3;

/** 절대 일차 하나에 대해 결정적으로 정해지는 등급별 시세 배율 (0.8~1.3, 소수 둘째 자리) */
export function marketRollForDay(dayIndex: number): Record<IngredientGrade, number> {
  const seed = ((Math.imul(dayIndex + 373, 2654435761) >>> 0) ^ 0x9e3779b9) >>> 0;
  const rng = mulberry32(seed);
  const out = {} as Record<IngredientGrade, number>;
  for (const grade of GRADE_ORDER) {
    out[grade] = Math.round((MARKET_MIN + rng() * (MARKET_MAX - MARKET_MIN)) * 100) / 100;
  }
  return out;
}

/** 새 게임(또는 마이그레이션)의 오늘 시세 — 어제 배율은 전날 굴림으로 채운다 */
export function createInitialMarket(time: { season: Season; day: number; year: number }): MarketState {
  const dayIndex = absoluteDay(time);
  return { dayIndex, prices: marketRollForDay(dayIndex), prev: marketRollForDay(dayIndex - 1) };
}

export function marketPrice(base: number, mult: number): number {
  return Math.max(1, Math.round(base * mult));
}

/**
 * 오늘 그 등급의 구매 단가 (G) — 매일 시세 × 비수기(1~10일) 0.6배 특가 (GDD §10-G ④)
 */
export function marketPriceFor(state: IslandState, grade: IngredientGrade): number {
  const mult = (state.market.prices[grade] ?? 1) * offSeasonMarketMult(state.time);
  return marketPrice(GRADE_BASE_PRICE[grade], mult);
}

/** 어제 그 등급의 구매 단가 (G) — 시세 화살표 기준 (어제가 비수기였으면 어제도 0.6배) */
export function prevMarketPriceFor(state: IslandState, grade: IngredientGrade): number {
  const prevDate = prevSeasonDate(state.time.season, state.time.day);
  const mult = (state.market.prev[grade] ?? state.market.prices[grade] ?? 1) * offSeasonMarketMult(prevDate);
  return marketPrice(GRADE_BASE_PRICE[grade], mult);
}

export type MarketTrend = 'up' | 'down' | 'same';

export function marketTrendFor(state: IslandState, grade: IngredientGrade): MarketTrend {
  const today = marketPriceFor(state, grade);
  const prev = prevMarketPriceFor(state, grade);
  if (today > prev) return 'up';
  if (today < prev) return 'down';
  return 'same';
}

/* ---------- 회복 액션 ---------- */

export const RECOVERY_SPEC: Record<
  RecoveryKey,
  { cost: number; satBonus: number; priceMult: number; cooldownDays: number; floorBonus: number }
> = {
  apology: { cost: 1500, satBonus: 0.15, priceMult: 0.8, cooldownDays: 7, floorBonus: 0 },
  remodeling: { cost: 4000, satBonus: 0.25, priceMult: 1, cooldownDays: 14, floorBonus: 0.2 },
};

function emptyAction(): RecoveryAction {
  return { activeOnDay: null, cooldownUntilDay: 0, shopId: null, floorShop: null, floorIsland: null };
}

export function createInitialRecovery(): RecoveryState {
  return { apology: emptyAction(), remodeling: emptyAction() };
}

export interface RecoveryStatus {
  active: boolean;
  cooldownLeft: number;
  canBuy: boolean;
  cost: number;
}

export function recoveryStatus(state: IslandState, key: RecoveryKey): RecoveryStatus {
  const today = absoluteDay(state.time);
  const action = state.recovery[key];
  const active = action.activeOnDay === today;
  const cooldownLeft = Math.max(0, action.cooldownUntilDay - today);
  return {
    active,
    cooldownLeft,
    canBuy: !active && cooldownLeft === 0,
    cost: RECOVERY_SPEC[key].cost,
  };
}

/* ---------- 만족 확률 · 매출 (GDD §10-G ④) ---------- */

/** 시설 기본 만족 확률 — Lv.1 45% · Lv.2 58% · Lv.3 70% · Lv.4 82% · Lv.5 92% */
export const LEVEL_SATISFACTION = [0.45, 0.58, 0.7, 0.82, 0.92];
/** 시설 레벨 보정 단가 배율 — Lv.1 ×1.0 … Lv.5 ×1.52 */
export const LEVEL_PRICE_MULT = [1.0, 1.1, 1.22, 1.36, 1.52];

export function facilitySatisfactionChance(level: number): number {
  const index = Math.min(LEVEL_SATISFACTION.length - 1, Math.max(0, Math.round(level) - 1));
  return LEVEL_SATISFACTION[index];
}

export function levelPriceMult(level: number): number {
  const index = Math.min(LEVEL_PRICE_MULT.length - 1, Math.max(0, Math.round(level) - 1));
  return LEVEL_PRICE_MULT[index];
}

export const SATISFACTION_MIN = 0.05;
export const SATISFACTION_MAX = 0.98;
/** Phase 12 — 만족 시 대만족 비중: 기본 60% (만족 확률 45%) → 최대 95% (98%) */
export const LOVE_SHARE_BASE = 0.6;
export const LOVE_SHARE_MAX = 0.95;
/** 대기줄 4명부터 -4%p/명 (최대 -24%p) */
export const QUEUE_PENALTY_FROM = 4;
export const QUEUE_PENALTY_PER = 0.04;
export const QUEUE_PENALTY_MAX_COUNT = 6;

export interface SatisfactionBreakdown {
  /** 시설 기본 확률 */
  base: number;
  /** 직원 스킬(조리 + 서비스) 보정 */
  skill: number;
  /** 식자재 등급·신선도 보정 */
  ingredient: number;
  /** 대기줄 감점 (0 이하) */
  queuePenalty: number;
  /** 쓰레기 감점 (0 이하) */
  trashPenalty: number;
  /** 사과 할인 · 리모델링 데이 보정 */
  recovery: number;
  /** Phase 9 — 특별 손님(미식가) 보정 */
  special: number;
  /** Phase 10 — ⭐2 황금 단골 특전 보정 (+5%p/레벨) */
  perk: number;
  /** Phase 10 — 열기구 VIP 손님 보정 (+10%p) */
  vip: number;
  /** 합산 (클램프 전) */
  raw: number;
  /** 5%~98% 클램프 후 최종 만족 확률 */
  chance: number;
  /** 품절이면 만족 판정 없이 헛걸음 악평 */
  soldOut: boolean;
}

export interface SatisfactionOpts {
  queueLength: number;
  grade: IngredientGrade;
  fresh: FreshState;
  soldOut?: boolean;
  /** Phase 9 — 특별 손님 종류 */
  special?: SpecialGuestKind;
  /** Phase 10 — 열기구 VIP 손님 */
  vip?: boolean;
}

/** Phase 9 — 미식가 만족 보정: 프리미엄·특산 식자재면 +10%p (GDD에 수치가 없어 Phase 9 기본값, 문서화) */
export const CRITIC_PREF_BONUS = 0.1;
/** Phase 10 — 열기구 VIP 손님 만족 +10%p · 대만족 팁 +30% (GDD에 수치가 없어 Phase 10 기본값, 문서화) */
export const VIP_SAT_BONUS = 0.1;
export const VIP_TIP_BONUS = 0.3;

/** 쓰레기 방치 감점 — 5개부터 -2%p/개 · 최대 -10%p (GDD §10-G ④) */
export function trashPenaltyFor(trashCount: number): number {
  return -Math.min(0.1, Math.max(0, trashCount - 4) * 0.02);
}

export function satisfactionBreakdown(
  state: IslandState,
  building: Building,
  opts: SatisfactionOpts,
): SatisfactionBreakdown {
  const base = facilitySatisfactionChance(building.level);
  const skill = skillSatisfactionBonus(state, building);
  const ingredient = gradeSatBonus(opts.grade, opts.fresh);
  const queuePenalty =
    opts.queueLength >= QUEUE_PENALTY_FROM
      ? -QUEUE_PENALTY_PER * Math.min(QUEUE_PENALTY_MAX_COUNT, opts.queueLength - QUEUE_PENALTY_FROM + 1)
      : 0;
  const trashPenalty = trashPenaltyFor(state.trash.length);
  const today = absoluteDay(state.time);
  let recovery = 0;
  if (state.recovery.apology.activeOnDay === today) recovery += RECOVERY_SPEC.apology.satBonus;
  if (state.recovery.remodeling.activeOnDay === today) recovery += RECOVERY_SPEC.remodeling.satBonus;
  // Phase 9 — 미식가는 프리미엄·특산 식자재를 좋아한다 (+10%p)
  const special =
    opts.special === 'critic' && (opts.grade === 'premium' || opts.grade === 'rare') ? CRITIC_PREF_BONUS : 0;
  // Phase 10 — ⭐2 황금 단골 기본 만족 +5%p/레벨 · 열기구 VIP +10%p (Phase 10 기본값)
  const perk = baseSatPerkBonus(state.meta);
  const vip = opts.vip ? VIP_SAT_BONUS : 0;
  const raw = base + skill + ingredient + queuePenalty + trashPenalty + recovery + special + perk + vip;
  const chance = Math.min(SATISFACTION_MAX, Math.max(SATISFACTION_MIN, raw));
  return {
    base,
    skill,
    ingredient,
    queuePenalty,
    trashPenalty,
    recovery,
    special,
    perk,
    vip,
    raw,
    chance,
    soldOut: !!opts.soldOut,
  };
}

/**
 * Phase 12 — 만족했을 때의 대만족(😍) 비율. GDD §10-G ④ 는 "60%/30%/10% 분할을 기본으로" 이며,
 * 시설·스킬·식자재로 만족 확률이 높아질수록 대만족 비중이 60% → 95% 로 커진다:
 *   loveShare = 60% + 35% × clamp((chance − 0.45) / (0.98 − 0.45), 0, 1)
 * 만족했을 때는 보통·별로 없이 나머지가 모두 보통이고, 만족 실패는 그대로 보통 70% · 별로 30%.
 * 이 보정이 없으면 😍(5)·😐(3)·😤(1) 평균이 만족 확률 98% 에서도 ★3.87 을 넘지 못해
 * GDD 의 러시 문턱 ★4.5+ 와 엔딩 ★4.7+ 에 도달할 수 없다 (Phase 12 검수에서 확인).
 */
export function loveShareFor(chance: number): number {
  const t = Math.min(1, Math.max(0, (chance - LEVEL_SATISFACTION[0]) / (SATISFACTION_MAX - LEVEL_SATISFACTION[0])));
  return LOVE_SHARE_BASE + (LOVE_SHARE_MAX - LOVE_SHARE_BASE) * t;
}

/** 주사위 하나(0~1)로 반응 가르기 — 만족 시 대만족 loveShare · 나머지 보통, 실패 70/30 (GDD §10-G ④) */
export function rollMood(roll: number, chance: number): ReviewMood {
  const share = loveShareFor(chance);
  const love = chance * share;
  const ok = chance * (1 - share) + (1 - chance) * 0.7;
  if (roll < love) return 'love';
  if (roll < love + ok) return 'ok';
  return 'bad';
}

export interface SaleBreakdown {
  /** 등급·레벨·할인 배율을 곱한 뒤 반올림한 판매가 */
  base: number;
  /** 서비스 팁 (대만족일 때만) */
  tip: number;
  /** Phase 9 — 미식가 고액 팁 보너스 (프리미엄·특산 대만족) */
  criticBonus: number;
  /** 손님 1명이 내는 총액 */
  total: number;
  gradeMult: number;
  tipRate: number;
  apology: boolean;
  /** Phase 9 — 계절 축제일(21~22일) 매출 ×1.3 적용 여부 */
  festival: boolean;
  /** Phase 10 — 다양성 시너지 객단가 배율 (1 · 1.05 · 1.1) */
  diversityMult: number;
  /** Phase 10 — 열기구 VIP 대만족 팁 보너스 */
  vipBonus: number;
  /** Phase 13 — 마케팅 사무실 가게별 홍보 배율 (1 또는 1.15) */
  shopAdMult: number;
}

/** Phase 9 — 미식가 고액 팁 보너스: 프리미엄·특산 대만족 시 판매가의 +50% (GDD에 수치가 없어 Phase 9 기본값, 문서화) */
export const CRITIC_TIP_BONUS = 0.5;

/**
 * 매출 = 기본 단가 × 시설 레벨 보정 × 식자재 등급 배율 × (사과 할인 ? 0.8 : 1) × (축제일 ? 1.3 : 1) + 서비스 팁 (GDD §10-F ①).
 * 팁은 대만족(😍)일 때만 — 기본 20% + 서비스 스킬 보정. 미식가가 프리미엄·특산에 대만족하면 고액 팁이 붙는다.
 */
export function saleBreakdown(
  state: IslandState,
  building: Building,
  opts: { mood: ReviewMood; grade: IngredientGrade; fresh: FreshState; special?: SpecialGuestKind; vip?: boolean },
): SaleBreakdown {
  const gradeMult = gradePriceMult(opts.grade, opts.fresh);
  const today = absoluteDay(state.time);
  const apology = state.recovery.apology.activeOnDay === today;
  const priceMult = apology ? RECOVERY_SPEC.apology.priceMult : 1;
  const festival = isFestivalDay(state.time.day);
  const festivalMult = festival ? FESTIVAL_SALES_MULT : 1;
  // Phase 10 — 다양성 시너지: 영업 카테고리 3종+ ×1.05 · 4종 ×1.1 (GDD §10-G ④)
  const diversityMult = diversityInfo(state).priceMult;
  const shopAdMult = isShopPromoted(state, building.id, today) ? SHOP_AD_SALES_MULT : 1;
  const base = Math.round(
    shopBasePrice(building.kind) * levelPriceMult(building.level) * gradeMult * priceMult * festivalMult * diversityMult * shopAdMult,
  );
  const tipRate = tipRateFor(state, building);
  const tip = opts.mood === 'love' ? Math.round(base * tipRate) : 0;
  const criticBonus =
    opts.special === 'critic' && opts.mood === 'love' && (opts.grade === 'premium' || opts.grade === 'rare')
      ? Math.round(base * CRITIC_TIP_BONUS)
      : 0;
  const vipBonus = opts.vip && opts.mood === 'love' ? Math.round(base * VIP_TIP_BONUS) : 0;
  return {
    base,
    tip,
    criticBonus,
    vipBonus,
    total: base + tip + criticBonus + vipBonus,
    gradeMult,
    tipRate,
    apology,
    festival,
    diversityMult,
    shopAdMult,
  };
}

/** 악평 원인 분류 (GDD §6-3) — 가장 큰 감점 요소를 하나 고른다 */
export function classifyBadCause(b: SatisfactionBreakdown): ReviewCause {
  if (b.soldOut) return 'soldout';
  const queue = -b.queuePenalty;
  const trash = -b.trashPenalty;
  const ingredientDeficit = Math.max(0, 0.04 - b.ingredient);
  const skillDeficit = Math.max(0, 0.04 - b.skill);
  let best: ReviewCause = 'other';
  let bestValue = 0;
  const consider = (cause: ReviewCause, value: number) => {
    if (value > bestValue) {
      bestValue = value;
      best = cause;
    }
  };
  consider('queue', queue);
  consider('trash', trash);
  consider('ingredient', ingredientDeficit);
  consider('skill', skillDeficit);
  return best;
}

export interface CauseShare {
  cause: ReviewCause;
  count: number;
  /** 반올림한 비율 (%) */
  pct: number;
}

/** 최근 25개 리뷰 창 안의 악평을 원인별로 묶어 비율로 보여 준다 */
export function rootCauseSummary(state: IslandState, shopId: string): CauseShare[] {
  const bad = state.reviews
    .filter((review) => review.shopId === shopId)
    .slice(0, 25)
    .filter((review) => review.mood === 'bad');
  if (bad.length === 0) return [];
  const counts = new Map<ReviewCause, number>();
  for (const review of bad) {
    const cause: ReviewCause = review.cause ?? 'other';
    counts.set(cause, (counts.get(cause) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([cause, count]) => ({ cause, count, pct: Math.round((count / bad.length) * 100) }))
    .sort((a, b) => b.count - a.count);
}

/* ---------- 최근 25개 리뷰 슬라이딩 평균 (GDD §6-5) ---------- */

export const REPUTATION_WINDOW = 25;

/**
 * Phase 12 — 리뷰 창이 차기 전 평판 보정 (초기 평판 ★3.0 을 창 크기만큼 채워 넣는다).
 * 리뷰 1~2건만으로 평판이 ★1.0/★5.0 으로 튀어 첫날부터 러시·급감이 요동치던 문제를 막는다.
 * 리뷰가 25개가 되면 보정이 사라지고 순수한 최근 25개 슬라이딩 평균이 된다.
 */
export const REPUTATION_PRIOR = 3.0;

/** 최근 25개 리뷰 슬라이딩 평균 — 리뷰가 없으면 fallback */
export function recentAverageRating(reviews: ReviewEntry[], shopId: string | null, fallback: number): number {
  const list = reviews.filter((review) => shopId === null || review.shopId === shopId).slice(0, REPUTATION_WINDOW);
  if (list.length === 0) return fallback;
  const sum = list.reduce((acc, review) => acc + review.rating, 0);
  const n = list.length;
  const avg =
    n >= REPUTATION_WINDOW ? sum / n : (sum + REPUTATION_PRIOR * (REPUTATION_WINDOW - n)) / REPUTATION_WINDOW;
  return Math.round(Math.min(REPUTATION_MAX, Math.max(REPUTATION_MIN, avg)) * 100) / 100;
}

/* ---------- 구매 · 고용 · 스킬업 (상태를 바꾸는 순수 함수) ---------- */

export interface OpResult {
  ok: boolean;
  state: IslandState;
  reason?: 'coin' | 'capacity' | 'max' | 'missing' | 'cooldown' | 'active';
  cost?: number;
  price?: number;
  level?: number;
  staff?: StaffMember;
}

function nextLotId(lots: StockLot[], shopId: string, grade: IngredientGrade): string {
  const ids = new Set(lots.map((lot) => lot.id));
  let n = 1;
  while (ids.has(`lot-${shopId}-${grade}-${n}`)) n += 1;
  return `lot-${shopId}-${grade}-${n}`;
}

/**
 * 식자재 1칸 구매 — 오늘 시세 단가로 코인 차감 + 재고 추가 (가게 관리 시트의 등급 버튼).
 * 기본·로컬은 유통기한 없는 묶음에 합쳐지고, 프리미엄·특산은 오늘 산 새 묶음(freshDaysLeft 7)이 된다.
 */
export function buyIngredient(state: IslandState, shopId: string, grade: IngredientGrade): OpResult {
  const building = state.buildings.find((b) => b.id === shopId);
  if (!building || !isShopKind(building.kind)) return { ok: false, state, reason: 'missing' };
  const price = marketPriceFor(state, grade);
  if (state.resources.coin < price) return { ok: false, state, reason: 'coin', price };
  const capacity = stockCapacityFor(building.level);
  if (shopStockTotal(state, shopId) >= capacity) return { ok: false, state, reason: 'capacity', price };
  const funded = applyResourceDelta(state, { coin: -price });
  const prevLots = funded.inventory.shops[shopId]?.lots ?? [];
  let lots: StockLot[];
  if (!hasExpiry(grade)) {
    const existing = prevLots.find((lot) => lot.grade === grade && lot.freshDaysLeft === null);
    lots = existing
      ? prevLots.map((lot) => (lot.id === existing.id ? { ...lot, qty: lot.qty + 1 } : lot))
      : [...prevLots, { id: nextLotId(prevLots, shopId, grade), grade, qty: 1, freshDaysLeft: null }];
  } else {
    // Phase 10 — ⭐3 냉장 보관 기술: 구매일 신선도 칸 수 7 + 2×레벨 (최상 7일·하락 8일·폐기 9일)
    lots = [
      ...prevLots,
      { id: nextLotId(prevLots, shopId, grade), grade, qty: 1, freshDaysLeft: freshPurchaseDaysFor(state.meta) },
    ];
  }
  const inventory: InventoryState = {
    shops: { ...funded.inventory.shops, [shopId]: { lots } },
  };
  const bought: IslandState = { ...funded, inventory };
  // Phase 9 — 6일차 미션(로컬 식자재 10칸 구매) 진행
  return { ok: true, state: applyMissionEvent(bought, { type: 'boughtIngredient', grade }), price };
}

/** 직원 고용 — 가게당 최대 3명 · 고용비 300 / 800 / 1,800G · 새 직원 스킬 Lv.1 */
export function hireStaff(state: IslandState, shopId: string): OpResult {
  const building = state.buildings.find((b) => b.id === shopId);
  if (!building || !isShopKind(building.kind)) return { ok: false, state, reason: 'missing' };
  const count = state.staff.filter((member) => member.shopId === shopId).length;
  const cost = hireCostFor(count);
  if (cost === null) return { ok: false, state, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, reason: 'coin', cost };
  const funded = applyResourceDelta(state, { coin: -cost });
  const usedIds = new Set(funded.staff.map((member) => member.id));
  let n = funded.staff.length + 1;
  while (usedIds.has(`staff-${n}`)) n += 1;
  const staff: StaffMember = {
    id: `staff-${n}`,
    shopId,
    name: `직원 ${count + 1}`,
    skills: { cook: 1, speed: 1, service: 1 },
  };
  return { ok: true, state: { ...funded, staff: [...funded.staff, staff] }, cost, staff };
}

/** 스킬업 — 다음 레벨 n 기준 80 × n^1.6 G (반올림) · 축별 독립 · 최고 Lv.10 */
export function skillUpStaff(state: IslandState, staffId: string, axis: SkillAxis): OpResult {
  const member = state.staff.find((s) => s.id === staffId);
  if (!member) return { ok: false, state, reason: 'missing' };
  const current = member.skills[axis] ?? 1;
  if (current >= 10) return { ok: false, state, reason: 'max' };
  // Phase 10 — ⭐4 마스터 오너: 스킬업 비용 -20%/레벨
  const discount = skillUpDiscountFor(state.meta);
  const cost = discount > 0 ? Math.round(skillUpCost(current) * (1 - discount)) : skillUpCost(current);
  if (state.resources.coin < cost) return { ok: false, state, reason: 'coin', cost };
  const funded = applyResourceDelta(state, { coin: -cost });
  const level = current + 1;
  const staff = funded.staff.map((s) => (s.id === staffId ? { ...s, skills: { ...s.skills, [axis]: level } } : s));
  return { ok: true, state: { ...funded, staff }, cost, level };
}

/** 사과 할인 / 리모델링 데이 구매 — 코인 차감 · 오늘 하루 효과 · 쿨다운 설정 */
export function buyRecovery(state: IslandState, key: RecoveryKey, shopId: string): OpResult {
  const today = absoluteDay(state.time);
  const action = state.recovery[key];
  if (action.activeOnDay === today) return { ok: false, state, reason: 'active' };
  if (today < action.cooldownUntilDay) return { ok: false, state, reason: 'cooldown' };
  const spec = RECOVERY_SPEC[key];
  if (state.resources.coin < spec.cost) return { ok: false, state, reason: 'coin', cost: spec.cost };
  const funded = applyResourceDelta(state, { coin: -spec.cost });
  const building = state.buildings.find((b) => b.id === shopId && isShopKind(b.kind));
  const shopRating = funded.reputation.shops[shopId] ?? funded.resources.reputation;
  const floorShop = spec.floorBonus > 0 ? Math.min(5, Math.round((shopRating + spec.floorBonus) * 100) / 100) : null;
  const floorIsland =
    spec.floorBonus > 0 ? Math.min(5, Math.round((funded.resources.reputation + spec.floorBonus) * 100) / 100) : null;
  const nextAction: RecoveryAction = {
    activeOnDay: today,
    cooldownUntilDay: today + spec.cooldownDays,
    shopId: building ? shopId : null,
    floorShop,
    floorIsland,
  };
  return {
    ok: true,
    state: { ...funded, recovery: { ...funded.recovery, [key]: nextAction } },
    cost: spec.cost,
  };
}

/* ---------- 쓰레기 (GDD §8-9 · §10-G ④) ---------- */

/** 손님 10명 퇴장당 쓰레기 1개 발생 */
export const TRASH_PER_EXITS = 10;
/** 방치 5개부터 -2%p/개 · 최대 -10%p */
export const TRASH_PENALTY_FREE = 4;
export const TRASH_CLEAN_COIN = 2;
export const TRASH_CLEAN_WARMTH = 1;
export const MAX_TRASH = 40;

/** 쓰레기 하나를 톡 눌러 청소 — 제거 + 2G + 온기 1 */
export function cleanTrash(state: IslandState, trashId: string): OpResult {
  const target = state.trash.find((item) => item.id === trashId);
  if (!target) return { ok: false, state, reason: 'missing' };
  const funded = applyResourceDelta(state, { coin: TRASH_CLEAN_COIN, warmth: TRASH_CLEAN_WARMTH });
  return { ok: true, state: { ...funded, trash: funded.trash.filter((item) => item.id !== trashId) }, cost: TRASH_CLEAN_COIN };
}

/** 쓰레기가 놓일 수 있는 자리 — 길(돌길) 옆 땅 · 건물(돌길 제외)·노드·물·기존 쓰레기 제외 */
function trashCandidates(state: IslandState, existing: TrashItem[]): { x: number; y: number }[] {
  const { width: W, height: H, tiles } = state.island;
  const blocked = new Set<string>();
  for (const b of state.buildings) {
    if (b.kind === 'stone-path') continue;
    for (let j = 0; j < b.h; j += 1) for (let i = 0; i < b.w; i += 1) blocked.add(`${b.x + i},${b.y + j}`);
  }
  for (const n of state.nodes) blocked.add(`${n.x},${n.y}`);
  for (const t of existing) blocked.add(`${t.x},${t.y}`);
  const isPath = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    if (tiles[y][x] === 'path') return true;
    return state.buildings.some((b) => b.kind === 'stone-path' && b.x === x && b.y === y);
  };
  const nearPath: { x: number; y: number }[] = [];
  const anywhere: { x: number; y: number }[] = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (tiles[y][x] === 'water' || blocked.has(`${x},${y}`)) continue;
      anywhere.push({ x, y });
      const adjacent = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isPath(x + dx, y + dy));
      if (adjacent) nearPath.push({ x, y });
    }
  }
  return nearPath.length > 0 ? nearPath : anywhere;
}

/** 쓰레기 1개 추가한 새 목록 — 길 옆 땅에 결정적으로 떨어진다 (실패 시 그대로) */
export function addTrashItem(state: IslandState, existing: TrashItem[]): TrashItem[] {
  if (existing.length >= MAX_TRASH) return existing;
  const candidates = trashCandidates(state, existing);
  if (candidates.length === 0) return existing;
  const dayIndex = absoluteDay(state.time);
  const seed = ((Math.imul(existing.length + 7, 7919) + Math.imul(dayIndex + 1, 131) + state.island.width * 17) >>> 0) >>> 0;
  const rng = mulberry32(seed);
  const spot = candidates[Math.floor(rng() * candidates.length)];
  const ids = new Set(existing.map((t) => t.id));
  let n = 1;
  while (ids.has(`trash-${n}`)) n += 1;
  return [...existing, { id: `trash-${n}`, x: spot.x, y: spot.y, variant: (n - 1) % 3, bornDay: dayIndex }];
}

/* ---------- 다음 날 전환 (시세 갱신 · 신선도 하락/폐기 · 평판 재계산) ---------- */

export interface FreshnessDecayResult {
  inventory: InventoryState;
  discarded: { shopId: string; grade: IngredientGrade; qty: number }[];
}

/**
 * 하루가 바뀔 때 신선도 -1 — 프리미엄·특산만.
 * 남은 일수가 0 이 되면(구매 후 7일차) 묶음을 통째로 폐기한다.
 */
export function decayFreshness(inventory: InventoryState): FreshnessDecayResult {
  const discarded: FreshnessDecayResult['discarded'] = [];
  const shops: InventoryState['shops'] = {};
  for (const [shopId, shop] of Object.entries(inventory.shops)) {
    const kept: StockLot[] = [];
    for (const lot of shop.lots) {
      if (!hasExpiry(lot.grade) || lot.freshDaysLeft === null) {
        kept.push(lot);
        continue;
      }
      const next = lot.freshDaysLeft - 1;
      if (next <= 0) {
        discarded.push({ shopId, grade: lot.grade, qty: lot.qty });
      } else {
        kept.push({ ...lot, freshDaysLeft: next });
      }
    }
    shops[shopId] = { lots: kept };
  }
  return { inventory: { shops }, discarded };
}

function nextOpsLogId(log: IslandState['opsLog']): { id: string; counter: number } {
  let max = 0;
  for (const entry of log) {
    const m = /^op-(\d+)$/.exec(entry.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return { id: `op-${max + 1}`, counter: max + 1 };
}

/** 하루가 바뀐 직후(06:00 · 날짜 +1) 상태 — 시세 갱신 · 신선도 하락/폐기 · 평판 재계산
 * + Phase 9: 오늘 날씨 굴림 · 광고비/추가 매출 일일 리셋 · 30초 터치 이벤트 리셋 */
export function rollDayChange(state: IslandState): IslandState {
  const dayIndex = absoluteDay(state.time);
  const decayed = decayFreshness(state.inventory);
  let opsLog = state.opsLog;
  if (decayed.discarded.length > 0) {
    const counter = nextOpsLogId(opsLog).counter;
    const entries = decayed.discarded.map((d, index) => ({
      id: `op-${counter + index}`,
      kind: 'freshDiscard' as const,
      at: {
        season: state.time.season,
        day: state.time.day,
        year: state.time.year,
        minute: state.time.minute,
      },
      shopId: d.shopId,
      grade: d.grade,
      qty: d.qty,
    }));
    opsLog = [...entries, ...opsLog].slice(0, 20);
  }
  const market: MarketState = {
    dayIndex,
    prices: marketRollForDay(dayIndex),
    prev: state.market.prices,
  };
  // 어제의 리모델링 데이 평판 하한은 하루가 지나면 풀린다 — 리뷰 창 평균으로 다시 계산
  const shops: Record<string, number> = {};
  for (const [shopId, rating] of Object.entries(state.reputation.shops)) {
    shops[shopId] = recentAverageRating(state.reviews, shopId, rating);
  }
  const islandRep = recentAverageRating(state.reviews, null, state.resources.reputation);
  let resources =
    islandRep === state.resources.reputation
      ? state.resources
      : applyResourceDelta(state, { reputation: Math.round((islandRep - state.resources.reputation) * 100) / 100 }).resources;
  // Phase 10 — 다양성 시너지: 카테고리 4종 전부 운영 시 하루 평판 +0.1 (GDD §10-G ④)
  const diversityBonus = diversityInfo(state).reputationBonus;
  if (diversityBonus > 0) {
    const boosted = addReputationBonus(resources.reputation, diversityBonus);
    if (boosted !== resources.reputation) resources = { ...resources, reputation: boosted };
  }
  const weather: WeatherState = {
    dayIndex,
    today: rollWeatherForDay(dayIndex, state.time.season, state.weather.today),
    prev: state.weather.today,
  };
  const marketing = {
    ...state.marketing,
    todayAdSpend: 0,
    todayExtraSales: 0,
  };
  return syncReputationMission({
    ...state,
    inventory: decayed.inventory,
    opsLog,
    market,
    resources,
    reputation: { ...state.reputation, shops },
    weather,
    marketing,
    touch: resetTouchDay(state.time.minute),
  });
}

/* ---------- 화면 표시용 요약 ---------- */

export interface FreshLotSummary {
  grade: IngredientGrade;
  /** 그 등급에서 가장 급한 신선도 남은 일수 */
  freshDaysLeft: number;
  qty: number;
  state: FreshState;
}

/** 프리미엄·특산 묶음의 신선도 요약 (가게 관리 시트) */
export function freshLotsSummary(state: IslandState, shopId: string): FreshLotSummary[] {
  const lots = (state.inventory.shops[shopId]?.lots ?? []).filter((lot) => lot.qty > 0 && hasExpiry(lot.grade));
  const byGrade = new Map<IngredientGrade, FreshLotSummary>();
  for (const lot of lots) {
    const left = lot.freshDaysLeft ?? FRESH_PURCHASE_DAYS;
    const existing = byGrade.get(lot.grade);
    if (!existing) {
      byGrade.set(lot.grade, { grade: lot.grade, freshDaysLeft: left, qty: lot.qty, state: freshStateOf(lot.grade, left) });
    } else {
      existing.qty += lot.qty;
      if (left < existing.freshDaysLeft) {
        existing.freshDaysLeft = left;
        existing.state = freshStateOf(lot.grade, left);
      }
    }
  }
  return GRADE_ORDER.filter((g) => byGrade.has(g)).map((g) => byGrade.get(g)!);
}

/** 등급별 재고 수 (가게 관리 시트 구매 버튼 표시용) */
export function stockByGrade(state: IslandState, shopId: string): Record<IngredientGrade, number> {
  const out: Record<IngredientGrade, number> = { basic: 0, local: 0, premium: 0, rare: 0 };
  for (const lot of state.inventory.shops[shopId]?.lots ?? []) {
    out[lot.grade] += lot.qty;
  }
  return out;
}

/** 패널티·보너스를 사람이 읽는 %p 표기로 — 예: +12%p, -8%p */
export function pctPoint(value: number): string {
  const n = Math.round(value * 1000) / 10;
  if (n === 0) return '0%p';
  return `${n > 0 ? '+' : ''}${n}%p`;
}

/** trashTileCenterWorld — 쓰레기 그림·탭 판정 기준 (격자 → 월드). iso 가 지금 섬 크기로 맞춰져 있어야 한다 */
export function trashWorldPos(item: Pick<TrashItem, 'x' | 'y'>): { x: number; y: number } {
  return tileCenter(item.x, item.y);
}

export type { RecoveryKey };
export type { ReviewMood };
