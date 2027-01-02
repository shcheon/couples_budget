/**
 * 봉봉 아일랜드 — 공통 건물 시트 템플릿(`ShopSheetTemplate`)에 넘길 순수 모델 (2027-01-02).
 *
 * 이번 브랜치에서는 `테이크아웃 카페`(`takeout-cafe`)에만 연결하지만, 모델은 화면과 분리된
 * 순수 함수라 다른 건물도 같은 템플릿에 맞는 모델만 만들면 그대로 쓸 수 있다.
 *
 * 카페 시트 구성 (위→아래):
 *  - 헤더: 아이콘 · 이름 · 철거 / 닫기
 *  - 생산 능력 헤더: 카페 누적 매출 (K/M · 2027-01-02 v2.1.118 에서 🧑‍🍳 N 자리로 이동)
 *  - 생산 능력: 해금된 메뉴만 활성 카드 (제작 시간(초) — 직원 수·숙련도 반영 + 메뉴별 누적 매출 K/M)
 *  - 직원 · 강화: 직원 고용(최대 5명 · 얼굴 아이콘) · 숙련도 강화(Lv.1~100 · Lv.100 -70%) · 고객 응대 강화(Lv.1~100, 리뷰 만족도 ★ 보너스) · 웨이팅 강화(Lv.1~20 · 최대 20명)
 *    — 2027-01-02 지시 "커피머신은 빼자" 로 커피머신 행은 없다 (동시 제조 슬롯 = 직원 수)
 *  - 미해금 메뉴: 해금 안 된 메뉴만 잠금 카드 + 해금 비용(K/M) + 해금 버튼 (모두 해금되면 빈 목록)
 *  - 리뷰: 실제 방문 리뷰만 (0건이면 평점 `—`)
 * 재고(원두·음료·재료)·온기·대기 인원·동시 제조 표시는 없다.
 */
import {
  CAFE_LEVEL_MAX,
  CAFE_MENUS,
  CAFE_STAFF_MAX,
  CAFE_WAITING_MAX,
  cafeCookUpgradeCost,
  cafeCookingPct,
  cafeMenuUnlocked,
  cafeResponseBonus,
  cafeResponseUpgradeCost,
  cafeSeconds,
  cafeShopState,
  cafeStaffCount,
  cafeWaitingUpgradeCost,
  type CafeMenuDef,
} from './cafe';
import { compactNumber } from './format';
import { hireCostFor } from './shopOps';
import { shopReviewStats } from './selectors';
import type { CafeMenuId, IslandState, ReviewCause, ReviewEntry, ReviewMood } from './types';

export interface ShopSheetProductionItem {
  id: string;
  emoji: string;
  name: string;
  /** 실제 제작 시간 (현실 초 · 직원 수 + 요리 숙련도 반영) */
  seconds: number;
  /** 화면 표시용 — 소수 둘째 자리까지, 끝 `.0` 제거 (예: 2 · 1.5) */
  secondsText: string;
  /** 판매가 (G) */
  price: number;
  priceText: string;
  /** 2027-01-02 (v2.1.118) — 이 메뉴의 누적 매출액 (G) + K/M 표기 */
  sales: number;
  salesText: string;
}

export interface ShopSheetLockedMenu {
  id: CafeMenuId;
  emoji: string;
  name: string;
  unlockCost: number;
  /** K/M 축약 (0 · 100K · 200K · 300K) */
  unlockCostText: string;
  canAfford: boolean;
}

export interface ShopSheetUpgradeModel {
  id: 'cook' | 'response' | 'waiting';
  emoji: string;
  /** i18n 키: '숙련도 강화' | '고객 응대 강화' | '웨이팅 강화' */
  nameKey: string;
  level: number;
  maxLevel: number;
  isMax: boolean;
  /** 지금 효과 값 (단축 % 또는 리뷰 만족도 보너스) */
  value: number;
  /** 다음 레벨 효과 값 — 최고 레벨이면 null */
  nextValue: number | null;
  cost: number | null;
  costText: string | null;
  /** 직원 0명이라 잠김 */
  locked: boolean;
  canBuy: boolean;
}

export interface ShopSheetCafeModel {
  buildingId: string;
  icon: string;
  name: string;
  staffCount: number;
  staffMax: number;
  /** 웨이팅 강화 Lv.1~20 · 대기 정원 (명) */
  waitingLv: number;
  waitingCap: number;
  waitingMax: number;
  totalSales: number;
  totalSalesText: string;
  production: ShopSheetProductionItem[];
  lockedMenus: ShopSheetLockedMenu[];
  hire: {
    cost: number | null;
    costText: string | null;
    canHire: boolean;
    full: boolean;
    locked: boolean;
  };
  upgrades: ShopSheetUpgradeModel[];
  reviews: {
    count: number;
    rating: number;
    ratingText: string;
  };
}

export function formatSecondsText(seconds: number): string {
  const rounded = Math.round(seconds * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function formatMoney(value: number): string {
  return compactNumber(value);
}

function productionItem(menu: CafeMenuDef, staffCount: number, cookLv: number, menuSales: Partial<Record<CafeMenuId, number>>): ShopSheetProductionItem {
  const seconds = cafeSeconds(menu.id, staffCount, cookLv);
  const sales = Math.max(0, Math.round(menuSales[menu.id] ?? 0));
  return {
    id: menu.id,
    emoji: menu.emoji,
    name: menu.name,
    seconds,
    secondsText: formatSecondsText(seconds),
    price: menu.price,
    priceText: formatMoney(menu.price),
    sales,
    salesText: formatMoney(sales),
  };
}

/**
 * 테이크아웃 카페 시트 모델 — 상태에서 바로 계산한다 (순수 함수).
 * 해금되는 순간 그 메뉴는 `lockedMenus` 에서 빠지고 `production` 에 바로 나타난다.
 */
export function buildCafeShopSheetModel(state: IslandState, shopId: string): ShopSheetCafeModel {
  const building = state.buildings.find((b) => b.id === shopId) ?? {
    id: shopId,
    kind: 'takeout-cafe' as const,
    name: '테이크아웃 카페',
    totalSales: 0,
    todaySales: 0,
  };
  const cs = cafeShopState(state, shopId);
  const staffCount = cafeStaffCount(state, shopId);
  const locked = staffCount <= 0;
  const totalSales = building.totalSales ?? building.todaySales ?? 0;
  const stats = shopReviewStats(state, shopId);
  const hireCost = hireCostFor(staffCount, CAFE_STAFF_MAX);
  const cookCost = cafeCookUpgradeCost(cs.cookLv);
  const responseCost = cafeResponseUpgradeCost(cs.responseLv);
  const waitingCost = cafeWaitingUpgradeCost(cs.waitingLv);
  const waitingCap = cs.waitingLv;
  // 숙련도 단축률 (%) — 소수 첫째 자리까지 (레벨당 약 +0.7%) · Lv.1 0 → Lv.100 70
  const cookPct = Math.round(cafeCookingPct(cs.cookLv) * 1000) / 10;
  const nextCookPct = cs.cookLv < CAFE_LEVEL_MAX ? Math.round(cafeCookingPct(cs.cookLv + 1) * 1000) / 10 : null;
  // 2027-01-02 — 고객 응대 강화는 리뷰 만족도(★ 별점) 보너스 (0 ~ 4.95)
  const responseBonus = cafeResponseBonus(cs.responseLv);
  const nextResponseBonus = cs.responseLv < CAFE_LEVEL_MAX ? cafeResponseBonus(cs.responseLv + 1) : null;
  const menuSales = cs.menuSales ?? {};

  const unlockedMenus = CAFE_MENUS.filter((menu) => cafeMenuUnlocked(state, shopId, menu.id));
  const lockedMenus = CAFE_MENUS.filter((menu) => !cafeMenuUnlocked(state, shopId, menu.id));

  return {
    buildingId: shopId,
    icon: '🥤',
    name: building.name,
    staffCount,
    staffMax: CAFE_STAFF_MAX,
    waitingLv: cs.waitingLv,
    waitingCap,
    waitingMax: CAFE_WAITING_MAX,
    totalSales,
    totalSalesText: formatMoney(totalSales),
    production: unlockedMenus.map((menu) => productionItem(menu, staffCount, cs.cookLv, menuSales)),
    lockedMenus: lockedMenus.map((menu) => ({
      id: menu.id,
      emoji: menu.emoji,
      name: menu.name,
      unlockCost: menu.unlockCost,
      unlockCostText: formatMoney(menu.unlockCost),
      canAfford: state.resources.coin >= menu.unlockCost,
    })),
    hire: {
      cost: hireCost,
      costText: hireCost === null ? null : formatMoney(hireCost),
      canHire: hireCost !== null && state.resources.coin >= hireCost,
      full: hireCost === null,
      locked,
    },
    upgrades: [
      {
        id: 'cook',
        emoji: '🍳',
        nameKey: '숙련도 강화',
        level: cs.cookLv,
        maxLevel: CAFE_LEVEL_MAX,
        isMax: cs.cookLv >= CAFE_LEVEL_MAX,
        value: cookPct,
        nextValue: nextCookPct,
        cost: cookCost,
        costText: cookCost === null ? null : formatMoney(cookCost),
        locked,
        canBuy: !locked && cookCost !== null && state.resources.coin >= cookCost,
      },
      {
        id: 'response',
        emoji: '💬',
        nameKey: '고객 응대 강화',
        level: cs.responseLv,
        maxLevel: CAFE_LEVEL_MAX,
        isMax: cs.responseLv >= CAFE_LEVEL_MAX,
        value: responseBonus,
        nextValue: nextResponseBonus,
        cost: responseCost,
        costText: responseCost === null ? null : formatMoney(responseCost),
        locked,
        canBuy: !locked && responseCost !== null && state.resources.coin >= responseCost,
      },
      {
        id: 'waiting',
        emoji: '⏳',
        nameKey: '웨이팅 강화',
        level: cs.waitingLv,
        maxLevel: CAFE_WAITING_MAX,
        isMax: cs.waitingLv >= CAFE_WAITING_MAX,
        value: waitingCap,
        nextValue: cs.waitingLv < CAFE_WAITING_MAX ? cs.waitingLv + 1 : null,
        cost: waitingCost,
        costText: waitingCost === null ? null : formatMoney(waitingCost),
        locked,
        canBuy: !locked && waitingCost !== null && state.resources.coin >= waitingCost,
      },
    ],
    reviews: {
      count: stats.count,
      rating: stats.rating,
      ratingText: stats.rating > 0 ? stats.rating.toFixed(1) : '—',
    },
  };
}

export interface ShopSheetReviewItem {
  mood: ReviewMood;
  text: string;
  cause?: ReviewCause;
  sat?: number;
}

/** 최근 리뷰 목록 (최신순 · 최대 limit 건) */
export function shopSheetReviews(state: Pick<IslandState, 'reviews'>, shopId: string, limit = 10): ShopSheetReviewItem[] {
  return state.reviews
    .filter((review: ReviewEntry) => review.shopId === shopId)
    .slice(0, limit)
    .map((review) => ({
      mood: review.mood,
      text: review.text,
      ...(review.cause ? { cause: review.cause } : {}),
      ...(review.sat !== undefined ? { sat: review.sat } : {}),
    }));
}
