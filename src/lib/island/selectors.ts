/**
 * 봉봉 아일랜드 Phase 4 — 게임 상태에서 화면에 보여 줄 값을 고르는 순수 함수들.
 *
 * 수치 규칙은 GDD §10-G 확정값을 그대로 쓴다:
 *  - 식자재 재고 용량: 가게 Lv.1 30칸 · 레벨당 +15칸 (④)
 *  - 신선도: 프리미엄·특산만 5일 최상 → 6일 하락 → 7일 폐기, 기본·로컬은 유통기한 없음 (§8-2)
 *  - 직원 고용비: 1번째 300G · 2번째 800G · 3번째 1,800G (④)
 */
import type {
  Building,
  GameSettings,
  IngredientGrade,
  IslandState,
  ResourcesState,
  StaffMember,
} from './types';

/** 테이크아웃 카페 고정 규칙 (GDD §8-7 ② · §10-G ④⑤) — 상태가 아니라 규칙값 */
export const CAFE_RULES = {
  /** 주력 스킬 (GDD §8-12 테이크아웃 카페 = 속도) */
  mainSkill: 'speed',
  /** 가게당 최대 직원 3명 (GDD §10-G ④) */
  staffMax: 3,
  /** n번째 고용비 — 지금 직원 수가 인덱스 (1번째 300G · 2번째 800G · 3번째 1,800G) */
  hireCosts: [300, 800, 1800] as const,
  /** 재고 용량 Lv.1 30칸 · 레벨당 +15칸 */
  stockCapBase: 30,
  stockCapPerLevel: 15,
  /** 신선도 칸 수 (5일 최상 → 6일 하락 → 7일 폐기) */
  freshnessSpan: 7,
  /** 테이크아웃 카페 다음 레벨업 표시 비용 (Lv.2 = 건설비 400G × 0.8) */
  levelUpCost: 320,
} as const;

/** 테이크아웃 카페 건물을 찾는다 */
export function findCafe(state: IslandState): Building | undefined {
  return state.buildings.find((building) => building.kind === 'takeout-cafe');
}

/** 가게에 소속된 직원 */
export function staffForShop(state: IslandState, shopId: string): StaffMember[] {
  return state.staff.filter((member) => member.shopId === shopId);
}

/** 가게 평판 — 없으면 섬 전체 평판 */
export function shopRating(state: IslandState, shopId: string): number {
  const rating = state.reputation.shops[shopId];
  return typeof rating === 'number' ? rating : state.resources.reputation;
}

/** 가게 레벨 기준 식자재 재고 용량 (Lv.1 30칸 · 레벨당 +15칸) */
export function stockCapacity(level: number): number {
  return CAFE_RULES.stockCapBase + Math.max(0, level - 1) * CAFE_RULES.stockCapPerLevel;
}

export interface StockSummary {
  /** 지금 남은 칸 합계 */
  total: number;
  /** 가게 레벨 기준 최대 칸 */
  capacity: number;
  /** 등급별 남은 칸 */
  byGrade: Record<IngredientGrade, number>;
  /** 가장 급한 신선도 남은 일수 — 유통기한 있는 등급이 없으면 null */
  freshDaysLeft: number | null;
}

/** 가게 재고를 화면 게이지·표시용으로 요약한다 */
export function stockSummary(state: IslandState, building: Building): StockSummary {
  const byGrade: Record<IngredientGrade, number> = { basic: 0, local: 0, premium: 0, rare: 0 };
  let freshDaysLeft: number | null = null;
  const lots = state.inventory.shops[building.id]?.lots ?? [];
  for (const lot of lots) {
    byGrade[lot.grade] += lot.qty;
    if (lot.qty > 0 && lot.freshDaysLeft !== null) {
      freshDaysLeft = freshDaysLeft === null ? lot.freshDaysLeft : Math.min(freshDaysLeft, lot.freshDaysLeft);
    }
  }
  const total = lots.reduce((sum, lot) => sum + lot.qty, 0);
  return { total, capacity: stockCapacity(building.level), byGrade, freshDaysLeft };
}

/** 자재 합계 — 목재 · 돌 · 강철 · 유리 */
export function totalMaterials(resources: ResourcesState): number {
  return resources.wood + resources.stone + resources.steel + resources.glass;
}

/** 세 자리 쉼표 숫자 (ko-KR) */
export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('ko-KR');
}

/** 자정 기준 분 → `HH:MM` (10분 단위 표시는 Phase 5) */
export function formatClock(minute: number): string {
  const safe = ((Math.round(minute) % 1440) + 1440) % 1440;
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** 평판 표시 — 소수 한 자리 (`4.8`) */
export function formatRating(rating: number): string {
  return rating.toFixed(1);
}

/** 조명을 바꾼 새 상태 — time.lighting 과 settings.lighting 을 함께 맞춘다 */
export function withLighting(state: IslandState, lighting: GameSettings['lighting']): IslandState {
  if (state.time.lighting === lighting && state.settings.lighting === lighting) return state;
  return {
    ...state,
    time: { ...state.time, lighting },
    settings: { ...state.settings, lighting },
  };
}
