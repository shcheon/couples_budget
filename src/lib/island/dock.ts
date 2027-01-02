/**
 * 봉봉 아일랜드 — 나무 부두(`dock`) 업그레이드 (2027-01-02 사용자 요청).
 *
 * "나무 부두를 업그레이드 할 수 있게 해줘" / "업그레이드는 최대 5번 가능하게"
 *  - 기본 Lv.1 + 업그레이드 최대 5회 → 최대 Lv.6 `MAX` (UI: 업그레이드 0/5 ~ 5/5 MAX)
 *  - 효과: 여객선(`simFerry`) 1회 최대 탑승 인원 +1명/레벨 — Lv.1 4명 → Lv.6 9명
 *  - 비용: 코인(`G`) 단일 비용 (K/M 축약 표시는 format.ts `compactNumber`)
 *  - 저장: `state.dockUpgradeLv` (없으면 1 — 옛 세이브 호환)
 */
import type { IslandState, ReviewEntry } from './types';

/**
 * 2027-01-02 최종 확정 — 부두·채취·인력 전부 Lv.100 MAX 로 통일.
 * 기본 Lv.1 + 업그레이드 최대 99회 = Lv.100 MAX (UI: 업그레이드 0/99 ~ 99/99 MAX).
 */
export const DOCK_LEVEL_MIN = 1;
/** 업그레이드 최대 횟수 — 99회 */
export const DOCK_UPGRADE_MAX_COUNT = 99;
/** 최대 레벨 = Lv.1 + 99회 = Lv.100 */
export const DOCK_LEVEL_MAX = DOCK_LEVEL_MIN + DOCK_UPGRADE_MAX_COUNT;
/** Lv.1 여객선 1회 최대 탑승 인원 */
export const FERRY_BASE_CAPACITY = 4;
/** 업그레이드 1회당 늘어나는 탑승 인원 */
export const FERRY_CAPACITY_PER_UPGRADE = 1;
/** Lv.100 최대 정원 — 4 + 99 = 103명 (안전 상한 겸 최대값) */
export const FERRY_CAPACITY_MAX = FERRY_BASE_CAPACITY + FERRY_CAPACITY_PER_UPGRADE * DOCK_UPGRADE_MAX_COUNT;
/** 업그레이드 비용 곡선 — Lv.n → n+1: round(2500 × n^1.8) 코인 단일 비용 (99단계, 최대 약 9.8M) */
export const DOCK_UPGRADE_COST_BASE = 2500;
export const DOCK_UPGRADE_COST_EXP = 1.8;
export const DOCK_UPGRADE_COSTS: readonly number[] = Array.from({ length: DOCK_UPGRADE_MAX_COUNT }, (_, i) =>
  Math.round(DOCK_UPGRADE_COST_BASE * Math.pow(i + 1, DOCK_UPGRADE_COST_EXP)),
);
/** 본토 선착장 대기줄에 실제로 표시하는 최대 관광객 수 — 그 이상은 성능을 위해 생략 (탑승 인원은 배 위 숫자 배지) */
export const MAINLAND_VISIBLE_MAX = 12;

function clampLevel(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : DOCK_LEVEL_MIN;
  return Math.min(DOCK_LEVEL_MAX, Math.max(DOCK_LEVEL_MIN, n));
}

/** 부두 외형 단계 1~6 — Lv.1~19 → 1 · 20~39 → 2 · 40~59 → 3 · 60~79 → 4 · 80~99 → 5 · Lv.100 → 6 */
export function dockVisualTier(level: number): number {
  const lv = clampLevel(level);
  if (lv >= DOCK_LEVEL_MAX) return 6;
  return Math.min(5, Math.floor(lv / 20) + 1);
}

/** 지금 부두 레벨 (Lv.1~6, 없으면 Lv.1) */
export function dockUpgradeLevel(state: Pick<IslandState, 'dockUpgradeLv'>): number {
  return clampLevel(state.dockUpgradeLv);
}

/** 끝낸 업그레이드 횟수 (0~5) */
export function dockUpgradesDone(state: Pick<IslandState, 'dockUpgradeLv'>): number {
  return dockUpgradeLevel(state) - DOCK_LEVEL_MIN;
}

/** 그 레벨의 여객선 최대 탑승 인원 — Lv.1 4명 … Lv.100 103명 (4 + (lv - 1)) */
export function ferryCapacityForLevel(level: number): number {
  return Math.min(FERRY_CAPACITY_MAX, FERRY_BASE_CAPACITY + FERRY_CAPACITY_PER_UPGRADE * (clampLevel(level) - DOCK_LEVEL_MIN));
}

/** 지금 부두의 여객선 최대 탑승 인원 */
export function ferryCapacity(state: Pick<IslandState, 'dockUpgradeLv'>): number {
  return ferryCapacityForLevel(dockUpgradeLevel(state));
}

/** 다음 업그레이드 비용 — 최대 레벨이면 null */
export function dockUpgradeCostFor(state: Pick<IslandState, 'dockUpgradeLv'>): number | null {
  const lv = dockUpgradeLevel(state);
  if (lv >= DOCK_LEVEL_MAX) return null;
  return DOCK_UPGRADE_COSTS[lv - DOCK_LEVEL_MIN];
}

/* ---------- 2027-01-02 — 부두 레벨별 승객 구간 [min, max] · 섬 매력도 연동 ---------- */

/** 섬 매력도 점수 0~100 — 관광객이 남긴 실제 리뷰 평균(★1~5)을 100점 만점으로 환산. 리뷰 0건이면 0점 */
export const ISLAND_APPEAL_MAX = 100;
/** 탑승 구간 기준 최소 비율 — baseMin = max(1, floor(max × 0.25)) */
export const DOCK_MIN_PASSENGER_RATIO = 0.25;

export interface IslandAppealStats {
  /** 실제 리뷰 건수 */
  count: number;
  /** 실제 리뷰 평균 (★1~5, 리뷰 없으면 0) */
  average: number;
  /** 섬 매력도 점수 (0~100, 리뷰 없으면 0) */
  score: number;
}

/** 최근 25개 실제 리뷰로 섬 매력도를 계산한다 (초기 0건 → 0점) */
export function islandAppealStats(state: Pick<IslandState, 'reviews'>): IslandAppealStats {
  const list: ReviewEntry[] = (state.reviews ?? []).slice(0, 25);
  if (list.length === 0) return { count: 0, average: 0, score: 0 };
  const sum = list.reduce((acc, r) => acc + r.rating, 0);
  const average = Math.round((sum / list.length) * 100) / 100;
  const score = Math.round((average / 5) * ISLAND_APPEAL_MAX * 10) / 10;
  return { count: list.length, average, score: Math.max(0, Math.min(ISLAND_APPEAL_MAX, score)) };
}

/** 섬 매력도 점수 (0~100) */
export function islandAppealScore(state: Pick<IslandState, 'reviews'>): number {
  return islandAppealStats(state).score;
}

export interface DockPassengerRange {
  /** 이 부두 레벨의 최대 탑승 인원 = 4 + (lv - 1) */
  max: number;
  /** 매력도 0일 때 최소 인원 = max(1, floor(max × 0.25)) */
  baseMin: number;
  /** 매력도 반영 실효 최소 인원 = lerp(baseMin, max, appealFactor) */
  min: number;
  /** 기대 탑승 인원 = (min + max) / 2 (반올림) */
  expected: number;
  appealScore: number;
  /** 0~1 */
  appealFactor: number;
}

/** 부두 레벨 + 섬 매력도로 정해지는 여객선 탑승 인원 구간 [min, max] */
export function dockPassengerRange(state: Pick<IslandState, 'dockUpgradeLv' | 'reviews'>): DockPassengerRange {
  const max = ferryCapacity(state);
  const baseMin = Math.max(1, Math.floor(max * DOCK_MIN_PASSENGER_RATIO));
  const appealScore = islandAppealScore(state);
  const appealFactor = Math.max(0, Math.min(1, appealScore / ISLAND_APPEAL_MAX));
  const min = Math.max(baseMin, Math.min(max, Math.round(baseMin + (max - baseMin) * appealFactor)));
  const expected = Math.round((min + max) / 2);
  return { max, baseMin, min, expected, appealScore, appealFactor };
}

/** 날짜·시드로 정해지는 그날의 목표 탑승 인원 — [min, max] 구간 안에서 결정적 추첨 */
export function rollFerryPassengerTarget(state: Pick<IslandState, 'dockUpgradeLv' | 'reviews'>, seed: number): number {
  const r = dockPassengerRange(state);
  const span = Math.max(0, r.max - r.min);
  if (span <= 0) return r.max;
  const h = Math.abs(Math.imul((seed >>> 0) || 1, 2654435761) >>> 0) % (span + 1);
  return r.min + h;
}

/** 본토 대기줄에 실제로 띄울 관광객 수 — 목표 탑승 인원을 시각 표시 상한(12명)으로 자른다 */
export function ferrySpawnCount(state: Pick<IslandState, 'dockUpgradeLv' | 'reviews'>, seed: number): number {
  return Math.max(1, Math.min(MAINLAND_VISIBLE_MAX, rollFerryPassengerTarget(state, seed)));
}

export interface DockUpgradeResult {
  ok: boolean;
  state: IslandState;
  reason?: 'missing' | 'max' | 'coin';
  cost?: number;
  level?: number;
}

/** 나무 부두 1회 업그레이드 — 부두 건물이 있어야 하고, 코인이 모자라거나 Lv.6 이면 실패 */
export function upgradeDock(state: IslandState, dockId: string): DockUpgradeResult {
  const dock = state.buildings.find((b) => b.id === dockId && b.kind === 'dock');
  if (!dock) return { ok: false, state, reason: 'missing' };
  const lv = dockUpgradeLevel(state);
  if (lv >= DOCK_LEVEL_MAX) return { ok: false, state, reason: 'max' };
  const cost = DOCK_UPGRADE_COSTS[lv - DOCK_LEVEL_MIN];
  if (state.resources.coin < cost) return { ok: false, state, reason: 'coin', cost };
  const nextLevel = lv + 1;
  return {
    ok: true,
    state: {
      ...state,
      dockUpgradeLv: nextLevel,
      resources: { ...state.resources, coin: Math.max(0, state.resources.coin - cost) },
    },
    cost,
    level: nextLevel,
  };
}
