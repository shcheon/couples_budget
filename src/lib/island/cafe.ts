/**
 * 봉봉 아일랜드 — 테이크아웃 카페 개편 (2027-01-02).
 *
 * 사용자 요구(2027-01-02):
 *  - 테이크아웃 카페(`takeout-cafe`) 시트에서 직원 카드는 [고용] 과 강화 2종만 —
 *    요리 숙련도 강화(음료 제작 시간 % 단축) · 고객 응대 강화(동시 주문 수 증가)
 *  - 직원이 0명이면 강화 2종은 잠금 + "직원을 먼저 고용해 주세요"
 *  - 커피머신 대수(장비) — 동시 제조 슬롯 = min(응대 동시 주문 수, 커피머신 대수)
 *  - 메뉴 4종: 아메리카노 2,500G · 카푸치노 3,500G(해금 100,000G) ·
 *    카페라떼 4,000G(해금 200,000G) · 에이드 4,000G(해금 300,000G)
 *  - 현실시간 제작 시간(1x 기준 초):
 *      직원 0명 → 기본 × 1.0 · 1명 → 기본 × 0.5 · n명(≥2) → 기본 × 0.5 × 0.8^(n-1)
 *      여기에 요리 숙련도 % 추가 단축 × (1 - cookingSkillPct)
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

/** 메뉴 4종 (확정 수치) */
export const CAFE_MENUS: CafeMenuDef[] = [
  { id: 'americano', name: '아메리카노', emoji: '☕', price: 2500, unlockCost: 0, baseSeconds: 2.0 },
  { id: 'cappuccino', name: '카푸치노', emoji: '🥛', price: 3500, unlockCost: 100000, baseSeconds: 3.0 },
  { id: 'latte', name: '카페라떼', emoji: '🍮', price: 4000, unlockCost: 200000, baseSeconds: 4.0 },
  { id: 'ade', name: '에이드', emoji: '🍹', price: 4000, unlockCost: 300000, baseSeconds: 2.0 },
];

export const CAFE_MENU_IDS: CafeMenuId[] = CAFE_MENUS.map((m) => m.id);
export const DEFAULT_CAFE_MENU: CafeMenuId = 'americano';

export function cafeMenu(id: CafeMenuId | string | undefined | null): CafeMenuDef | undefined {
  return CAFE_MENUS.find((m) => m.id === id);
}

/**
 * 요리 숙련도 강화 Lv.1~100 — 음료 제작 시간 단축 비율.
 * Lv.1~5 는 기존 확정값(0% · 15% · 28% · 40% · 50%), Lv.6~100 은 완만하게 최대 90% 로 수렴한다
 * (100 레벨에서도 제작시간이 0초가 되지 않도록 cafeSeconds 에서 최소 0.15초로 클램프).
 */
export const CAFE_COOK_PCT = [0, 0.15, 0.28, 0.4, 0.5] as const;
export const CAFE_COOK_PCT_MAX = 0.9;
export const CAFE_COOK_PCT_DECAY = 0.94;
/** 고객 응대 강화 Lv.1~5 — 동시에 주문을 받을 수 있는 개수 (Lv.6~99 는 cafeResponseSlots 공식) */
export const CAFE_RESPONSE_SLOTS = [1, 2, 3, 4, 5] as const;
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

/** 커피머신 — 기본 1대 · 최대 5대 · 추가 비용 40,000G (개편 기본값, 문서화) */
export const CAFE_MACHINE_BASE = 1;
export const CAFE_MACHINE_MAX = 5;
export const CAFE_MACHINE_COST = 40000;

/** 고용 최대 인원 — 기존 가게와 같은 가게당 3명 (shopOps.STAFF_MAX) */
export const CAFE_STAFF_MAX = 3;

/** 직원 0명 잠금 안내 문구 (i18n 키) */
export const CAFE_NEED_STAFF_KEY = '직원을 먼저 고용해 주세요';

export function defaultCafeShopState(): CafeShopState {
  return { cookLv: 1, responseLv: 1, machines: CAFE_MACHINE_BASE, unlocked: [DEFAULT_CAFE_MENU] };
}

export function createInitialCafeState(): CafeState {
  return { shops: {} };
}

function clampLevel(value: unknown, fallback = 1): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(CAFE_LEVEL_MAX, Math.max(CAFE_LEVEL_MIN, n));
}

/** 저장된 카페 상태 한 곳 — 없으면 기본값 (아메리카노만 해금 · 직원 0명 · Lv.1 · 머신 1대) */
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
    machines: Math.min(CAFE_MACHINE_MAX, Math.max(CAFE_MACHINE_BASE, Math.round(Number(raw.machines) || CAFE_MACHINE_BASE))),
    unlocked: unlocked.length > 0 ? unlocked : [DEFAULT_CAFE_MENU],
  };
}

/** 카페 상태를 바꾼 새 상태 — 원본 불변 */
export function withCafeShopState(state: IslandState, shopId: string, next: CafeShopState): IslandState {
  const cafe: CafeState = { shops: { ...(state.cafe?.shops ?? {}), [shopId]: next } };
  return { ...state, cafe };
}

/* ---------- 제작 시간 공식 (현실 초) ---------- */

/** 요리 숙련도 강화 레벨 → 단축 비율 (0 ~ 0.9) */
export function cafeCookingPct(cookLv: number): number {
  const lv = clampLevel(cookLv);
  if (lv <= CAFE_COOK_PCT.length) return CAFE_COOK_PCT[lv - 1];
  if (lv >= CAFE_LEVEL_MAX) return CAFE_COOK_PCT_MAX;
  const curve = CAFE_COOK_PCT_MAX - (CAFE_COOK_PCT_MAX - CAFE_COOK_PCT[CAFE_COOK_PCT.length - 1]) * Math.pow(CAFE_COOK_PCT_DECAY, lv - 5);
  return Math.round(Math.min(CAFE_COOK_PCT_MAX, Math.max(0, curve)) * 10000) / 10000;
}

/** 고객 응대 강화 레벨 → 동시 주문 수 (Lv.1~5 1~5건, Lv.6~99 는 4레벨마다 +1건 — 기계 대수와 함께 동시 제조 슬롯을 정한다) */
export function cafeResponseSlots(responseLv: number): number {
  const lv = clampLevel(responseLv);
  if (lv <= CAFE_RESPONSE_SLOTS.length) return CAFE_RESPONSE_SLOTS[lv - 1];
  return 5 + Math.floor((lv - 5) / 4);
}

/** 요리 숙련도 강화 다음 레벨 비용 — Lv.99 면 null (코인 전용) */
export function cafeCookUpgradeCost(cookLv: number): number | null {
  const lv = clampLevel(cookLv);
  if (lv >= CAFE_LEVEL_MAX) return null;
  return Math.round(CAFE_COOK_UPGRADE_BASE * Math.pow(lv, CAFE_COOK_UPGRADE_EXP));
}

/** 고객 응대 강화 다음 레벨 비용 — Lv.99 면 null (코인 전용) */
export function cafeResponseUpgradeCost(responseLv: number): number | null {
  const lv = clampLevel(responseLv);
  if (lv >= CAFE_LEVEL_MAX) return null;
  return Math.round(CAFE_RESPONSE_UPGRADE_BASE * Math.pow(lv, CAFE_RESPONSE_UPGRADE_EXP));
}

/**
 * 직원 수에 따른 제작 시간 배율:
 *  0명 → 1.0 · 1명 → 0.5 · n명(≥2) → 0.5 × 0.8^(n-1)  (이후 1명마다 20%씩 단축)
 */
export function cafeStaffFactor(staffCount: number): number {
  const n = Math.max(0, Math.floor(staffCount));
  if (n <= 0) return 1.0;
  if (n === 1) return 0.5;
  return 0.5 * Math.pow(0.8, n - 1);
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

/** 동시 제조 슬롯 = min(고객 응대 동시 주문 수, 커피머신 대수) */
export function cafeParallelSlots(responseLv: number, machines: number): number {
  return Math.max(1, Math.min(cafeResponseSlots(responseLv), Math.max(1, Math.round(machines))));
}

export function cafeSlotsFor(state: Pick<IslandState, 'cafe' | 'staff'>, shopId: string): number {
  const cs = cafeShopState(state as Pick<IslandState, 'cafe'>, shopId);
  return cafeParallelSlots(cs.responseLv, cs.machines);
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

/** 요리 숙련도 강화 — 직원 0명이면 잠금(no-staff) · Lv.1~5 · 비용 표 */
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

/** 고객 응대 강화 — 직원 0명이면 잠금(no-staff) · Lv.1~5 · 동시 주문 1~5건 */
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

/** 커피머신 추가 — 최대 5대 · 40,000G */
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
