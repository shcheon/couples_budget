/**
 * 봉봉 아일랜드 — 테이크아웃 카페 개편 (2027-01-02).
 *
 * 사용자 요구(2027-01-02):
 *  - 테이크아웃 카페(`takeout-cafe`) 시트에서 직원 카드는 [고용] 과 강화 2종만 —
 *    요리 숙련도 강화(음료 제작 시간 % 단축) · 고객 응대 강화(리뷰 만족도 ↑)
 *  - 직원이 0명이면 강화 2종은 잠금 + "직원을 먼저 고용해 주세요"
 *  - 2027-01-02 지시 "응대는 리뷰 점수를 높이기 위한 걸로 해줘" / "커피머신은 빼자":
 *      응대 강화 Lv.1~100 = 리뷰 만족도(음식·서비스 품질 점수) 보너스 (cafeResponseBonus)
 *      동시 제조 슬롯 = 직원 수만큼 (Math.max(1, staffCount)) — `machines` 필드는 옛 저장 호환용으로만 남긴다
 *  - 메뉴 4종: 아메리카노 2,500G · 카푸치노 3,500G(해금 100,000G) ·
 *    카페라떼 4,000G(해금 200,000G) · 에이드 4,000G(해금 300,000G)
 *  - 현실시간 제작 시간(1x 기준 초):
 *      직원 0명 → 기본 × 1.0 · 1명 → 기본 × 0.5 · n명(≥2) → 기본 × 0.5 × 0.8^(n-1)
 *      여기에 요리 숙련도 % 추가 단축 × (1 - cookingSkillPct)
 *
 *  - 2027-01-02 (v2.1.118) 사용자 요청 9건:
 *      · 웨이팅 강화 Lv.1~20 (`waitingLv`) — 대기 정원 `waitingCap` = Lv. (기본 2명 → 최대 20명), 비용 0
 *      · `요리` → `숙련도`: Lv.1 0% → Lv.100 70% 를 매 레벨 고르게 배분 `((lv-1)/99) × 0.70`
 *      · 직원 최대 5명 · 직원 1명당 제작 시간 -5% (0명 1.00 → 5명 0.75)
 *      · 메뉴별 누적 매출액 `menuSales`
 *
 *  - 옛 확정값(2027-01-02 카페 개편):
 *      응대 강화 Lv.1~100 = 리뷰 만족도 보너스 (cafeResponseBonus)
 *      동시 제조 슬롯 = 직원 수만큼 (Math.max(1, staffCount)) — `machines` 필드는 옛 저장 호환용으로만 남긴다
 *      메뉴 4종: 아메리카노 2,500G · 카푸치노 3,500G · 카페라떼 4,000G · 에이드 4,000G (해금 비용 전부 0)
 *      제작 시간(현실 초, 1x 기준) = 기본 × 직원 배율 × (1 - 숙련도 %)
 *
 * 모든 함수는 순수 함수다. 상태는 `IslandState.cafe` (가게 id 별) 에 저장한다.
 */
import { GAME_MINUTES_PER_REAL_SECOND } from './clock';
import type { Building, CafeMenuId, CafeShopState, CafeState, IslandState } from './types';

export interface CafeMenuDef {
  id: CafeMenuId;
  /** i18n 키(한국어 이름) */
  name: string;
  emoji: string;
  /** 판매가 (G) */
  price: number;
  /** 해금 비용 (G) — 아메리카노는 기본 해금(0G) */
  unlockCost: number;
  /** 기본 제작 시간 (현실 초 · 1x 기준) */
  baseSeconds: number;
}

/** 메뉴 4종 (확정 수치) — 2027-01-02 사용자 요청 "지금 모든 건설 업그레이드 비용은 공짜로 해봐"(테스트용): 해금 비용 전부 0 */
export const CAFE_MENUS: CafeMenuDef[] = [
  { id: 'americano', name: '아메리카노', emoji: '☕', price: 2500, unlockCost: 0, baseSeconds: 2.0 },
  { id: 'cappuccino', name: '카푸치노', emoji: '🥛', price: 3500, unlockCost: 0, baseSeconds: 3.0 },
  { id: 'latte', name: '카페라떼', emoji: '🍮', price: 4000, unlockCost: 0, baseSeconds: 4.0 },
  { id: 'ade', name: '에이드', emoji: '🍹', price: 4000, unlockCost: 0, baseSeconds: 2.0 },
];

export const CAFE_MENU_IDS: CafeMenuId[] = CAFE_MENUS.map((m) => m.id);
export const DEFAULT_CAFE_MENU: CafeMenuId = 'americano';

export function cafeMenu(id: CafeMenuId | string | undefined | null): CafeMenuDef | undefined {
  return CAFE_MENUS.find((m) => m.id === id);
}

/**
 * 숙련도 강화 Lv.1~100 — 음료 제작 시간 단축 비율.
 * 2027-01-02 (v2.1.118) 최종: **Lv.1 = 0% → Lv.100 = 70%** 를 매 레벨 고르게 배분한다 —
 *  `((lv - 1) / 99) × 0.70` (레벨당 약 +0.71%).
 */
export const CAFE_COOK_PCT_MAX = 0.7;
/** 1레벨당 단축 배분 = 0.70 / 99 (약 0.7071%p) */
export const CAFE_COOK_PCT_PER_LEVEL = CAFE_COOK_PCT_MAX / (100 - 1);
/**
 * 고객 응대 강화 — 리뷰 만족도(품질 점수) 보너스.
 *  Lv.1 +0.0 · 1레벨마다 +0.25 · 최대 +4.0 (Lv.17 에서 도달) — `appeal.visitSatisfaction` 의 품질 점수에 더해진다.
 */
export const CAFE_RESPONSE_QUALITY_PER_LEVEL = 0.05;
/** Lv.100 최대 보너스 = (100 - 1) × 0.05 = +4.95 (2027-01-02: Lv.17 에서 멈추던 상한을 Lv.100 까지 열었다) */
export const CAFE_RESPONSE_QUALITY_MAX = 4.95;
/** 2027-01-02 최종 확정 — 부두·채취·인력 전부 Lv.100 MAX 로 통일 (Lv.1~100) */
export const CAFE_LEVEL_MAX = 100;
export const CAFE_LEVEL_MIN = 1;
/** 기존 표 (Lv.1→2 … Lv.4→5) — 코드 호환용으로 남긴다. 실제 비용은 cafeCookUpgradeCost/cafeResponseUpgradeCost */
export const CAFE_COOK_UPGRADE_COSTS = [10000, 30000, 70000, 150000] as const;
export const CAFE_RESPONSE_UPGRADE_COSTS = [15000, 45000, 100000, 200000] as const;
/** 강화 비용 곡선 — Lv.n → n+1: round(기본 × n^지수), 코인 전용 (Lv.99 에서 null) */
export const CAFE_COOK_UPGRADE_BASE = 10000;
export const CAFE_COOK_UPGRADE_EXP = 1.8;
export const CAFE_RESPONSE_UPGRADE_BASE = 15000;
export const CAFE_RESPONSE_UPGRADE_EXP = 1.7;
/** 음료 제작 시간 최소 하한 (초) — 99 레벨에서도 0초로 폭발하지 않게 */
export const CAFE_MIN_SECONDS = 0.15;

/**
 * 커피머신 — 2027-01-02 지시 "커피머신은 빼자" 로 시트에서 사라졌다.
 * 옛 저장의 `machines` 필드를 읽고 쓰는 호환용 상수만 남긴다 (동시 제조 슬롯은 직원 수 기준).
 */
export const CAFE_MACHINE_BASE = 1;
export const CAFE_MACHINE_MAX = 5;
export const CAFE_MACHINE_COST = 0;

/** 고용 최대 인원 — 2027-01-02 (v2.1.118) 사용자 요청: 테이크아웃 카페는 최대 5명 */
export const CAFE_STAFF_MAX = 5;
/** 직원 1명당 제작 시간 감소 — 0명 1.00 · 1명 0.95 · … · 5명 0.75 (최대 -25%) */
export const CAFE_STAFF_TIME_CUT_PER_STAFF = 0.05;
/** 웨이팅(대기줄) 강화 — 대기 정원 Lv.1~20 (기본 2명 · 최대 20명), 비용 0 (테스트 무료화) */
export const CAFE_WAITING_MIN = 1;
export const CAFE_WAITING_MAX = 20;
export const CAFE_WAITING_DEFAULT = 2;
export const CAFE_WAITING_UPGRADE_COST = 0;

/** 직원 0명 잠금 안내 문구 (i18n 키) */
export const CAFE_NEED_STAFF_KEY = '직원을 먼저 고용해 주세요';

export function defaultCafeShopState(): CafeShopState {
  return { cookLv: 1, responseLv: 1, waitingLv: CAFE_WAITING_DEFAULT, machines: CAFE_MACHINE_BASE, unlocked: [DEFAULT_CAFE_MENU] };
}

export function createInitialCafeState(): CafeState {
  return { shops: {} };
}

function clampLevel(value: unknown, fallback = 1): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(CAFE_LEVEL_MAX, Math.max(CAFE_LEVEL_MIN, n));
}

/** 웨이팅 강화 레벨 → 대기 정원 (1~20명) — 레벨이 곧 대기 인원 */
export function cafeWaitingCap(waitingLv: unknown): number {
  const n = typeof waitingLv === 'number' && Number.isFinite(waitingLv) ? Math.round(waitingLv) : CAFE_WAITING_DEFAULT;
  return Math.min(CAFE_WAITING_MAX, Math.max(CAFE_WAITING_MIN, n));
}

/** 저장된 메뉴별 누적 매출 — 아는 메뉴 id · 0 이상의 유한한 수만 남긴다 */
export function normalizeCafeMenuSales(raw: unknown): Partial<Record<CafeMenuId, number>> {
  const out: Partial<Record<CafeMenuId, number>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of CAFE_MENU_IDS) {
    const v = (raw as Record<string, unknown>)[id];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[id] = Math.round(v);
  }
  return out;
}

/** 저장된 카페 상태 한 곳 — 없으면 기본값 (아메리카노만 해금 · 직원 0명 · Lv.1 · 웨이팅 2명 · 머신 1대) */
export function cafeShopState(state: Pick<IslandState, 'cafe'>, shopId: string): CafeShopState {
  const raw = state.cafe?.shops?.[shopId];
  const base = defaultCafeShopState();
  if (!raw) return base;
  const unlocked = Array.isArray(raw.unlocked)
    ? CAFE_MENU_IDS.filter((id) => id === DEFAULT_CAFE_MENU || raw.unlocked.includes(id))
    : base.unlocked;
  return {
    cookLv: clampLevel(raw.cookLv),
    responseLv: clampLevel(raw.responseLv),
    waitingLv: cafeWaitingCap(raw.waitingLv),
    machines: Math.min(CAFE_MACHINE_MAX, Math.max(CAFE_MACHINE_BASE, Math.round(Number(raw.machines) || CAFE_MACHINE_BASE))),
    unlocked: unlocked.length > 0 ? unlocked : [DEFAULT_CAFE_MENU],
    menuSales: normalizeCafeMenuSales(raw.menuSales),
  };
}

/** 카페 상태를 바꾼 새 상태 — 원본 불변 */
export function withCafeShopState(state: IslandState, shopId: string, next: CafeShopState): IslandState {
  const cafe: CafeState = { shops: { ...(state.cafe?.shops ?? {}), [shopId]: next } };
  return { ...state, cafe };
}

/* ---------- 제작 시간 공식 (현실 초) ---------- */

/** 숙련도 강화 레벨 → 단축 비율 (0 ~ 0.70) — Lv.1 0% → Lv.100 70% 균등 배분 */
export function cafeCookingPct(cookLv: number): number {
  const lv = clampLevel(cookLv);
  const pct = ((lv - 1) / (CAFE_LEVEL_MAX - 1)) * CAFE_COOK_PCT_MAX;
  return Math.round(Math.min(CAFE_COOK_PCT_MAX, Math.max(0, pct)) * 10000) / 10000;
}

/**
 * 고객 응대 강화 레벨 → 리뷰 만족도(품질 점수) 보너스 (Lv.1 = 0 → Lv.100 = +4.95, 레벨마다 +0.05 씩 끝까지 오른다).
 *  관광객이 남기는 리뷰 별점(`ratingForSatisfaction`)과 섬 매력도의 `식사` 점수가 함께 오른다.
 */
export function cafeResponseBonus(responseLv: number): number {
  const lv = clampLevel(responseLv);
  return Math.round(Math.min(CAFE_RESPONSE_QUALITY_MAX, Math.max(0, (lv - 1) * CAFE_RESPONSE_QUALITY_PER_LEVEL)) * 100) / 100;
}

/** 숙련도 강화 다음 레벨 비용 — Lv.100 이면 null · 그 전엔 0 (2027-01-02 테스트용 공짜) */
export function cafeCookUpgradeCost(cookLv: number): number | null {
  const lv = clampLevel(cookLv);
  if (lv >= CAFE_LEVEL_MAX) return null;
  return 0;
}

/** 웨이팅 강화 다음 레벨 비용 — Lv.20 이면 null · 그 전엔 0 (테스트 무료화) */
export function cafeWaitingUpgradeCost(waitingLv: number): number | null {
  const lv = cafeWaitingCap(waitingLv);
  if (lv >= CAFE_WAITING_MAX) return null;
  return CAFE_WAITING_UPGRADE_COST;
}

/** 고객 응대 강화 다음 레벨 비용 — Lv.100 이면 null · 그 전엔 0 (2027-01-02 테스트용 공짜) */
export function cafeResponseUpgradeCost(responseLv: number): number | null {
  const lv = clampLevel(responseLv);
  if (lv >= CAFE_LEVEL_MAX) return null;
  return 0;
}

/**
 * 직원 수에 따른 제작 시간 배율 — 2027-01-02 (v2.1.118) 사용자 요청:
 *  **직원 1명당 -5%** — 0명 1.00 · 1명 0.95 · 2명 0.90 · 3명 0.85 · 4명 0.80 · 5명 0.75 (최대 -25%).
 */
export function cafeStaffFactor(staffCount: number): number {
  const n = Math.min(CAFE_STAFF_MAX, Math.max(0, Math.floor(staffCount)));
  return Math.round((1 - n * CAFE_STAFF_TIME_CUT_PER_STAFF) * 10000) / 10000;
}

/** 직원 수에 따른 제작 시간 단축률 (0 ~ 0.25) */
export function cafeStaffTimeCut(staffCount: number): number {
  return Math.round((1 - cafeStaffFactor(staffCount)) * 10000) / 10000;
}

/**
 * 음료 한 잔 제작 시간 (현실 초 · 1x 기준, 소수 그대로):
 *  기본 시간 × 직원 배율 × (1 - 요리 숙련도 %)
 */
export function cafeSeconds(menuId: CafeMenuId | string, staffCount: number, cookLv: number): number {
  const def = cafeMenu(menuId);
  const base = def?.baseSeconds ?? CAFE_MENUS[0].baseSeconds;
  const pct = cafeCookingPct(cookLv);
  const raw = Math.max(CAFE_MIN_SECONDS, base * cafeStaffFactor(staffCount) * (1 - pct));
  return Math.round(raw * 1e6) / 1e6;
}

/** 음료 한 잔 제작 시간 (게임 분) — 현실 1초 = 게임 10분 */
export function cafeOrderMinutes(menuId: CafeMenuId | string, staffCount: number, cookLv: number): number {
  return cafeSeconds(menuId, staffCount, cookLv) * GAME_MINUTES_PER_REAL_SECOND;
}

/** 카페 소속 직원 수 */
export function cafeStaffCount(state: Pick<IslandState, 'staff'>, shopId: string): number {
  return state.staff.filter((member) => member.shopId === shopId).length;
}

/**
 * 동시 제조 슬롯 — 2027-01-02 커피머신 제거로 "직원 수만큼 동시에 만든다" (최소 1 · 최대 직원 3명).
 * 응대 강화는 더 이상 동시 주문 수가 아니라 리뷰 만족도 보너스(cafeResponseBonus)를 올린다.
 */
export function cafeParallelSlots(staffCount: number): number {
  return Math.max(1, Math.floor(staffCount));
}

export function cafeSlotsFor(state: Pick<IslandState, 'staff'>, shopId: string): number {
  return cafeParallelSlots(cafeStaffCount(state, shopId));
}

/** 지금 카페에서 일하는 직원 기준 메뉴 제작 시간(현실 초) */
export function cafeSecondsFor(state: Pick<IslandState, 'cafe' | 'staff'>, shopId: string, menuId: CafeMenuId | string): number {
  const cs = cafeShopState(state as Pick<IslandState, 'cafe'>, shopId);
  return cafeSeconds(menuId, cafeStaffCount(state, shopId), cs.cookLv);
}

/** 지금 카페 기준 메뉴 제작 시간(게임 분) */
export function cafeOrderMinutesFor(state: Pick<IslandState, 'cafe' | 'staff'>, shopId: string, menuId: CafeMenuId | string): number {
  return cafeSecondsFor(state, shopId, menuId) * GAME_MINUTES_PER_REAL_SECOND;
}

/** 지금 카페의 웨이팅 정원 (대기줄에 설 수 있는 최대 인원, 1~20명) */
export function cafeWaitingCapFor(state: Pick<IslandState, 'cafe'>, shopId: string): number {
  return cafeWaitingCap(cafeShopState(state, shopId).waitingLv);
}

/** 지금 카페의 메뉴별 누적 매출액 */
export function cafeMenuSalesFor(state: Pick<IslandState, 'cafe'>, shopId: string): Partial<Record<CafeMenuId, number>> {
  return cafeShopState(state, shopId).menuSales ?? {};
}

/* ---------- 메뉴 해금 · 소비 ---------- */

export function cafeMenuUnlocked(state: Pick<IslandState, 'cafe'>, shopId: string, menuId: CafeMenuId): boolean {
  return cafeShopState(state, shopId).unlocked.includes(menuId);
}

/** 해금된 메뉴 목록 (메뉴판 순서) */
export function cafeUnlockedMenus(state: Pick<IslandState, 'cafe'>, shopId: string): CafeMenuDef[] {
  const cs = cafeShopState(state, shopId);
  return CAFE_MENUS.filter((m) => cs.unlocked.includes(m.id));
}

/** 해금된 메뉴 중 예산으로 살 수 있는 것들 */
export function cafeAffordableMenus(state: Pick<IslandState, 'cafe'>, shopId: string, budget: number): CafeMenuDef[] {
  return cafeUnlockedMenus(state, shopId).filter((m) => m.price <= budget);
}

/** 해금된 메뉴 중 가장 싼 판매가 — 0 이면 없음 */
export function cafeCheapestUnlockedPrice(state: Pick<IslandState, 'cafe'>, shopId: string): number {
  const menus = cafeUnlockedMenus(state, shopId);
  return menus.reduce((min, m) => Math.min(min, m.price), Number.POSITIVE_INFINITY);
}

export function cafeMenuPrice(menuId: CafeMenuId): number {
  return cafeMenu(menuId)?.price ?? CAFE_MENUS[0].price;
}

/* ---------- 상태 변경 연산 (코인 차감) ---------- */

export interface CafeOpResult {
  ok: boolean;
  state: IslandState;
  reason?: 'missing' | 'coin' | 'max' | 'no-staff' | 'locked' | 'already';
  cost?: number;
  level?: number;
}

function spend(state: IslandState, cost: number): IslandState {
  return { ...state, resources: { ...state.resources, coin: Math.max(0, state.resources.coin - cost) } };
}

function findCafe(state: IslandState, shopId: string): Building | undefined {
  return state.buildings.find((b) => b.id === shopId && b.kind === 'takeout-cafe');
}

/** 숙련도 강화 — 직원 0명이면 잠금(no-staff) · Lv.1~100 · 비용 표 */
export function upgradeCafeCook(state: IslandState, shopId: string): CafeOpResult {
  const b = findCafe(state, shopId);
  if (!b) return { ok: false, state, reason: 'missing' };
  if (cafeStaffCount(state, shopId) <= 0) return { ok: false, state, reason: 'no-staff' };
  const cs = cafeShopState(state, shopId);
  if (cs.cookLv >= CAFE_LEVEL_MAX) return { ok: false, state, reason: 'max' };
  const cost = cafeCookUpgradeCost(cs.cookLv);
  if (cost === null) return { ok: false, state, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, reason: 'coin', cost };
  const next: CafeShopState = { ...cs, cookLv: cs.cookLv + 1 };
  return { ok: true, state: withCafeShopState(spend(state, cost), shopId, next), cost, level: next.cookLv };
}

/** 고객 응대 강화 — 직원 0명이면 잠금(no-staff) · Lv.1~100 · 리뷰 만족도 보너스(cafeResponseBonus) 상승 */
export function upgradeCafeResponse(state: IslandState, shopId: string): CafeOpResult {
  const b = findCafe(state, shopId);
  if (!b) return { ok: false, state, reason: 'missing' };
  if (cafeStaffCount(state, shopId) <= 0) return { ok: false, state, reason: 'no-staff' };
  const cs = cafeShopState(state, shopId);
  if (cs.responseLv >= CAFE_LEVEL_MAX) return { ok: false, state, reason: 'max' };
  const cost = cafeResponseUpgradeCost(cs.responseLv);
  if (cost === null) return { ok: false, state, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, reason: 'coin', cost };
  const next: CafeShopState = { ...cs, responseLv: cs.responseLv + 1 };
  return { ok: true, state: withCafeShopState(spend(state, cost), shopId, next), cost, level: next.responseLv };
}

/** 웨이팅 강화 — 대기 정원 +1명 (Lv.1~20 · 최대 20명) · 직원 0명이면 잠금(no-staff) · 비용 0 */
export function upgradeCafeWaiting(state: IslandState, shopId: string): CafeOpResult {
  const b = findCafe(state, shopId);
  if (!b) return { ok: false, state, reason: 'missing' };
  if (cafeStaffCount(state, shopId) <= 0) return { ok: false, state, reason: 'no-staff' };
  const cs = cafeShopState(state, shopId);
  if (cs.waitingLv >= CAFE_WAITING_MAX) return { ok: false, state, reason: 'max' };
  const cost = cafeWaitingUpgradeCost(cs.waitingLv);
  if (cost === null) return { ok: false, state, reason: 'max' };
  if (state.resources.coin < cost) return { ok: false, state, reason: 'coin', cost };
  const next: CafeShopState = { ...cs, waitingLv: Math.min(CAFE_WAITING_MAX, cs.waitingLv + 1) };
  return { ok: true, state: withCafeShopState(spend(state, cost), shopId, next), cost, level: next.waitingLv };
}

/** 커피머신 추가 — 2027-01-02 지시로 시트에서 빠졌다 (옛 저장·호출 호환용으로만 남김) */
export function buyCafeMachine(state: IslandState, shopId: string): CafeOpResult {
  const b = findCafe(state, shopId);
  if (!b) return { ok: false, state, reason: 'missing' };
  const cs = cafeShopState(state, shopId);
  if (cs.machines >= CAFE_MACHINE_MAX) return { ok: false, state, reason: 'max' };
  if (state.resources.coin < CAFE_MACHINE_COST) return { ok: false, state, reason: 'coin', cost: CAFE_MACHINE_COST };
  const next: CafeShopState = { ...cs, machines: cs.machines + 1 };
  return { ok: true, state: withCafeShopState(spend(state, CAFE_MACHINE_COST), shopId, next), cost: CAFE_MACHINE_COST, level: next.machines };
}

/** 메뉴 해금 — 메뉴별 해금 비용 (아메리카노는 기본 해금) */
export function unlockCafeMenu(state: IslandState, shopId: string, menuId: CafeMenuId): CafeOpResult {
  const b = findCafe(state, shopId);
  if (!b) return { ok: false, state, reason: 'missing' };
  const def = cafeMenu(menuId);
  if (!def) return { ok: false, state, reason: 'missing' };
  const cs = cafeShopState(state, shopId);
  if (cs.unlocked.includes(menuId)) return { ok: false, state, reason: 'already' };
  if (state.resources.coin < def.unlockCost) return { ok: false, state, reason: 'coin', cost: def.unlockCost };
  const next: CafeShopState = { ...cs, unlocked: CAFE_MENU_IDS.filter((id) => id === DEFAULT_CAFE_MENU || cs.unlocked.includes(id) || id === menuId) };
  return { ok: true, state: withCafeShopState(spend(state, def.unlockCost), shopId, next), cost: def.unlockCost };
}
