/**
 * 봉봉 아일랜드 Phase 13 — 섬 매력도(app) · 관광객 10점 만점 만족도.
 *
 * 사용자 요구(2026-12-31):
 *  - 섬에 대한 매력도가 높아질수록 사람이 많이 모인다 — 매력도(0~100)가 배 인원·배 크기 스케일을 키운다
 *  - 초반(Day 1)은 낮은 매력도(10)로 시작 → 한산하고 작은 배(1~4명) 위주
 *  - 관광객마다 10점 만점 만족도를 실제 경험(웨이팅·속도 / 음식·서비스 품질 / 유흥·즐길 거리)으로 산출
 *  - 만족도 ≥ 6 → 매력도 상승 ↑ (높을수록 상승폭이 조금 더 크다) · < 6 → 하락 ↓ (0 하한)
 *  - 기존 평판 ★1~5 와도 일관되게 연동 (리뷰 rating · mood 를 만족도에서 뽑는다)
 *
 * 모든 함수는 순수 함수다.
 */
import { isShopOpen } from './catalog';
import { absoluteDay } from './layout';
import { festivalStatusFor } from './season';
import { cafeMenu, cafeSecondsFor } from './cafe';
import {
  shopBaseServiceMinutes,
  shopMainSkills,
  shopSkillLevel,
  speedFactorFor,
} from './shopOps';
import type { Building, CafeMenuId, FreshState, IngredientGrade, IslandState, ReviewMood } from './types';

/* ---------- 매력도 ---------- */

/** 시작 매력도 — Day 1 은 낮게 시작한다 */
export const APPEAL_START = 10;
export const APPEAL_MIN = 0;
export const APPEAL_MAX = 100;
/** 만족도 10점 만점 기준선 — 이 점수 이상이면 매력도 상승 */
export const APPEAL_THRESHOLD = 6;

/** 매력도 → 관광객 유입 배율 (매력도 0 → ×0.5 · 10 → ×0.67 · 50 → ×1.35 · 100 → ×2.2) */
export function appealInflowMult(appeal: number): number {
  const a = Math.min(APPEAL_MAX, Math.max(APPEAL_MIN, Number.isFinite(appeal) ? appeal : 0));
  return 0.5 + (a / APPEAL_MAX) * 1.7;
}

/** 매력도 1명 떠날 때 변화량 — ≥6 상승(점수 높을수록 큼) · <6 하락 */
export const APPEAL_DELTA_TABLE: Record<number, number> = {
  1: -0.8,
  2: -0.55,
  3: -0.35,
  4: -0.2,
  5: -0.1,
  6: 0.1,
  7: 0.2,
  8: 0.35,
  9: 0.55,
  10: 0.8,
};

export function appealDeltaFor(satisfaction: number): number {
  const s = Math.min(10, Math.max(1, Math.round(satisfaction)));
  return APPEAL_DELTA_TABLE[s] ?? 0;
}

export function clampAppeal(value: number): number {
  const v = Math.min(APPEAL_MAX, Math.max(APPEAL_MIN, Number.isFinite(value) ? value : APPEAL_START));
  return Math.round(v * 100) / 100;
}

/* ---------- 유흥 · 즐길 거리 점수 (0~10) ---------- */

/** 유흥·즐길 거리 기본 점수 — 아무것도 없으면 2점 */
export const FUN_BASE = 2;
/** 시설별 유흥 가중치 (액티비티·체험 시설) */
export const FUN_BUILDING_WEIGHTS: Partial<Record<Building['kind'], number>> = {
  museum: 2.5,
  pool: 2.5,
  garden: 2.5,
  ski: 2.5,
  onsen: 2.0,
  observatory: 2.0,
  bathhouse: 1.5,
  pension: 1.0,
};
/** 조경·소품 가중치와 상한 (벤치·가로등·꽃·나무·모닥불) */
export const FUN_LANDSCAPE: { kind: Building['kind']; weight: number; cap: number }[] = [
  { kind: 'bench', weight: 0.35, cap: 1.4 },
  { kind: 'lamp', weight: 0.25, cap: 1.0 },
  { kind: 'flowers', weight: 0.2, cap: 1.0 },
  { kind: 'tree', weight: 0.15, cap: 0.6 },
  { kind: 'campfire', weight: 0.25, cap: 0.5 },
];
/** 축제일 보너스 */
export const FUN_FESTIVAL_BONUS = 1.5;

/** 섬의 유흥·즐길 거리 점수 (2~10) — 지어진 액티비티·체험 시설과 조경 다양성 */
export function entertainmentScore(state: IslandState): number {
  let sum = FUN_BASE;
  for (const b of state.buildings) {
    const w = FUN_BUILDING_WEIGHTS[b.kind];
    if (w === undefined) continue;
    // 시즌 한정 시설(빠지·식물원·스키장)은 그 계절에만 즐길 수 있다
    if (!isShopOpen(b, state.time.season)) continue;
    sum += w;
  }
  for (const item of FUN_LANDSCAPE) {
    const count = state.buildings.filter((b) => b.kind === item.kind).length;
    sum += Math.min(item.cap, count * item.weight);
  }
  if (festivalStatusFor(state.time).active) sum += FUN_FESTIVAL_BONUS;
  return Math.min(10, Math.max(0, Math.round(sum * 100) / 100));
}

/* ---------- 관광객 10점 만점 만족도 ---------- */

/** 등급별 품질 점수 (10점 만점) — 기본 6.0 · 로컬 6.5 · 프리미엄 8.2 · 특산 9.6 */
export const QUALITY_BY_GRADE: Record<IngredientGrade, number> = {
  basic: 6.0,
  local: 6.5,
  premium: 8.2,
  rare: 9.6,
};
/** 신선도 하락(6일차) 감점 */
export const QUALITY_DEGRADED_PENALTY = 1.5;
/** 품절 헛걸음 품질 점수 */
export const QUALITY_SOLD_OUT = 1.0;
/** 직원 스킬 1레벨당 품질 가점 — 조리 · 서비스 */
export const QUALITY_COOK_PER_LEVEL = 0.45;
export const QUALITY_SERVICE_PER_LEVEL = 0.3;
/** 가게 레벨 1레벨당 품질 가점 */
export const QUALITY_LEVEL_BONUS = 0.6;
/** 회복 액션 품질 가점 */
export const QUALITY_APOLOGY_BONUS = 0.5;
export const QUALITY_REMODELING_BONUS = 1.0;

/** 가중치 */
export const SAT_W_WAITSPEED = 0.32;
export const SAT_W_QUALITY = 0.43;
export const SAT_W_FUN = 0.25;
/** 웨이팅 점수: 기다린 게임 분 × 0.22 감점 */
export const WAIT_PENALTY_PER_MINUTE = 0.22;
/** 속도 점수: 기본 처리시간이면 6점, 그보다 빠를수록 ↑ (base/actual 비율) */
export const SPEED_SCORE_BASE = 6;
export const SPEED_SCORE_SCALE = 10;

export interface VisitSatisfactionOpts {
  /** 대기줄에선 뒤 입장까지 기다린 게임 분 */
  waitedMinutes: number;
  grade: IngredientGrade;
  fresh: FreshState;
  /** 품절 헛걸음이면 true */
  soldOut?: boolean;
  /** 2027-01-02 — 테이크아웃 카페: 주문한 메뉴 (제작 속도 점수는 메뉴 기본 시간 × 직원 배율 × 요리 숙련도로 계산) */
  menu?: CafeMenuId;
}

export interface VisitSatisfaction {
  /** 10점 만점 최종 점수 (1~10 정수) */
  score: number;
  /** 웨이팅 점수 (0~10) */
  waitScore: number;
  /** 처리 속도 점수 (0~10) */
  speedScore: number;
  /** 웨이팅·속도 합산 점수 (0~10) */
  waitSpeedScore: number;
  /** 음식·서비스 품질 점수 (0~10) */
  qualityScore: number;
  /** 유흥·즐길 거리 점수 (0~10) */
  funScore: number;
  /** 가중 합산 (반올림 전) */
  raw: number;
}

const clamp10 = (v: number) => Math.min(10, Math.max(0, v));
/** 정확한 처리시간 (반올림 전) — 속도 스킬·레벨을 그대로 반영 */
function serviceMinutesExact(state: IslandState, building: Building): number {
  const base = shopBaseServiceMinutes(building.kind);
  return base * speedFactorFor(state, building);
}

/** 방문 1곳의 10점 만점 만족도 — 웨이팅·속도 / 음식·서비스 품질 / 유흥·즐길 거리 */
export function visitSatisfaction(
  state: IslandState,
  building: Building,
  opts: VisitSatisfactionOpts,
): VisitSatisfaction {
  const funScore = entertainmentScore(state);
  const waited = Math.max(0, opts.waitedMinutes);
  const waitScore = clamp10(10 - waited * WAIT_PENALTY_PER_MINUTE);
  let base = shopBaseServiceMinutes(building.kind);
  let actual = Math.max(0.5, serviceMinutesExact(state, building));
  // 2027-01-02 — 테이크아웃 카페는 현실 초 단위 제작 시간(기본 × 직원 배율 × (1 - 요리 숙련도 %))
  if (building.kind === 'takeout-cafe' && opts.menu) {
    base = cafeMenu(opts.menu)?.baseSeconds ?? base;
    actual = Math.max(0.1, cafeSecondsFor(state, building.id, opts.menu));
  }
  const speedScore = clamp10(SPEED_SCORE_BASE + SPEED_SCORE_SCALE * (base / actual - 1));
  const waitSpeedScore = 0.55 * waitScore + 0.45 * speedScore;

  let qualityScore: number;
  if (opts.soldOut) {
    qualityScore = QUALITY_SOLD_OUT;
  } else {
    const gradeScore = QUALITY_BY_GRADE[opts.grade] ?? QUALITY_BY_GRADE.basic;
    const degraded = opts.fresh === 'degraded' ? QUALITY_DEGRADED_PENALTY : 0;
    const cookLv = shopSkillLevel(state, building.id, 'cook');
    const serviceLv = shopSkillLevel(state, building.id, 'service');
    const mainCook = shopMainSkills(building.kind).includes('cook') ? 1.5 : 1;
    const mainService = shopMainSkills(building.kind).includes('service') ? 1.5 : 1;
    const today = absoluteDay(state.time);
    let recovery = 0;
    if (state.recovery.apology.activeOnDay === today) recovery += QUALITY_APOLOGY_BONUS;
    if (state.recovery.remodeling.activeOnDay === today) recovery += QUALITY_REMODELING_BONUS;
    qualityScore = clamp10(
      gradeScore -
        degraded +
        (cookLv - 1) * QUALITY_COOK_PER_LEVEL * mainCook +
        (serviceLv - 1) * QUALITY_SERVICE_PER_LEVEL * mainService +
        recovery,
    );
  }
  const raw = SAT_W_WAITSPEED * waitSpeedScore + SAT_W_QUALITY * qualityScore + SAT_W_FUN * funScore;
  const score = Math.min(10, Math.max(1, Math.round(raw)));
  return { score, waitScore, speedScore, waitSpeedScore, qualityScore, funScore, raw };
}

/** 방문 점수들을 묶어 관광객 한 명의 최종 10점 만족도 — 방문이 없으면 1점 */
export function guestFinalSatisfaction(satSum: number, satCount: number, _soldOutHit = false): number {
  if (satCount <= 0) return 1;
  return Math.min(10, Math.max(1, Math.round(satSum / satCount)));
}

/** 10점 만족도 → 기존 반응(mood) — 8+ 😍 · 6~7 😐 · 5 이하 😤 */
export function moodForSatisfaction(sat: number): ReviewMood {
  if (sat >= 8) return 'love';
  if (sat >= 6) return 'ok';
  return 'bad';
}

/** 10점 만족도 → 리뷰 별점 1~5 (기존 평판 ★1~5 와 일관) */
export function ratingForSatisfaction(sat: number): number {
  if (sat >= 9) return 5;
  if (sat >= 7) return 4;
  if (sat >= 6) return 3;
  if (sat >= 4) return 2;
  return 1;
}

/** 10점 만족도 → 매력도 변화 방향 표시 */
export function appealDirection(sat: number): 'up' | 'down' {
  return sat >= APPEAL_THRESHOLD ? 'up' : 'down';
}

/* ---------- 소비되지 않는 참조 경고 방지용 (등급별 단가 배율 등은 shopOps 가 담당) ---------- */
