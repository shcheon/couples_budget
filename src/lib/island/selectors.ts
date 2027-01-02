/**
 * 봉봉 아일랜드 Phase 4 — 게임 상태에서 화면에 보여 줄 값을 고르는 순수 함수들.
 *
 * 수치 규칙은 GDD §10-G 확정값을 그대로 쓴다:
 *  - 식자재 재고 용량: 가게당 30칸 고정 (건물 레벨 없음)
 *  - 신선도: 프리미엄·특산만 5일 최상 → 6일 하락 → 7일 폐기, 기본·로컬은 유통기한 없음 (§8-2)
 *  - 직원 고용비: 1번째 300G · 2번째 800G · 3번째 1,800G (④)
 */
import type {
  Building,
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
  /** 재고 용량 30칸 고정 */
  stockCapBase: 30,
  /** 신선도 칸 수 (5일 최상 → 6일 하락 → 7일 폐기) */
  freshnessSpan: 7,
} as const;

/** 테이크아웃 카페 건물을 찾는다 */
export function findCafe(state: IslandState): Building | undefined {
  return state.buildings.find((building) => building.kind === 'takeout-cafe');
}

/** 가게에 소속된 직원 */
export function staffForShop(state: IslandState, shopId: string): StaffMember[] {
  return state.staff.filter((member) => member.shopId === shopId);
}

/**
 * 2027-01-02 사용자 요청 "건물의 초기 리뷰는 0이야 사람들이 리뷰 주는 만큼 계속 갱신되는거야":
 * 건물 평점·리뷰 건수는 실제 방문 리뷰(`state.reviews`)만으로 계산한다. 새 건물·새 게임은
 * 리뷰 0건 → 평점 0 (`—`) 으로 시작하고, 손님이 다녀가 리뷰를 남길 때마다 건수·평균이 갱신된다.
 * (옛 저장의 `reputation.shops` 초기 3.0 값은 더 이상 건물 평점에 쓰지 않는다)
 */
export const SHOP_REVIEW_WINDOW = 25;

export interface ShopReviewStats {
  /** 이 가게에 남겨진 실제 리뷰 건수 (0 이면 아직 리뷰 없음) */
  count: number;
  /** 실제 리뷰만의 평균 평점 (0 이면 리뷰 없음 → — 표시) */
  rating: number;
}

export function shopReviewStats(state: Pick<IslandState, 'reviews'>, shopId: string): ShopReviewStats {
  const list = state.reviews.filter((review) => review.shopId === shopId);
  if (list.length === 0) return { count: 0, rating: 0 };
  const window = list.slice(0, SHOP_REVIEW_WINDOW);
  const sum = window.reduce((acc, review) => acc + review.rating, 0);
  return {
    count: list.length,
    rating: Math.round((sum / window.length) * 100) / 100,
  };
}

/** 가게 평점 — 실제 리뷰 평균만 (리뷰 0건이면 0 → 화면은 `—`) */
export function shopRating(state: IslandState, shopId: string): number {
  return shopReviewStats(state, shopId).rating;
}

/** 식자재 재고 용량 — 가게당 30칸 고정 */
export function stockCapacity(): number {
  return CAFE_RULES.stockCapBase;
}

export interface StockSummary {
  /** 지금 남은 칸 합계 */
  total: number;
  /** 최대 칸 (30 고정) */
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
  return { total, capacity: stockCapacity(), byGrade, freshDaysLeft };
}

/** 자재 합계 — 목재 · 돌 · 강철 */
export function totalMaterials(resources: ResourcesState): number {
  return resources.wood + resources.stone + resources.steel;
}

/** 세 자리 쉼표 숫자 (ko-KR) */
export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('ko-KR');
}

/** 자정 기준 분 → `HH:MM` — 화면 표시는 `clock.ts` 의 `displayMinute` 로 10분 단위 내림 */
export function formatClock(minute: number): string {
  const safe = ((Math.round(minute) % 1440) + 1440) % 1440;
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** 평판 표시 — 소수 한 자리 (`4.8`), 리뷰가 없으면(0) `—` */
export function formatRating(rating: number): string {
  if (!Number.isFinite(rating) || rating <= 0) return '—';
  return rating.toFixed(1);
}

/** 가게 오늘 매출 합계 (G) — 아직 매출 로직(Phase 6)이 없으면 0 */
export function totalTodaySales(state: IslandState): number {
  return state.buildings.reduce((sum, building) => sum + (building.todaySales ?? 0), 0);
}
