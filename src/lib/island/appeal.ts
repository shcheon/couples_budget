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
import { isShopOpen, shopDefAny } from './catalog';
import { absoluteDay } from './layout';
import { festivalStatusFor } from './season';
import { cafeMenu, cafeResponseBonus, cafeSecondsFor, cafeShopState } from './cafe';
import {
  shopBaseServiceMinutes,
  shopMainSkills,
  shopSkillLevel,
  speedFactorFor,
  trashReviewPenalty,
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
  'beach-resort': 2.4,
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
  // 2027-01-02 — 조경·휴식 개별 아이템 (꽃 3종 · 야자수 · 파라솔 · 썬베드 · 석등 · 꽃 아치 · 분수대 · 정자)
  { kind: 'hibiscus', weight: 0.2, cap: 0.8 },
  { kind: 'rose', weight: 0.2, cap: 0.8 },
  { kind: 'plumeria', weight: 0.2, cap: 0.8 },
  { kind: 'palm', weight: 0.2, cap: 0.8 },
  { kind: 'parasol', weight: 0.3, cap: 1.0 },
  { kind: 'sunbed', weight: 0.3, cap: 1.0 },
  { kind: 'stone-lantern', weight: 0.25, cap: 0.8 },
  { kind: 'flower-arch', weight: 0.4, cap: 1.2 },
  { kind: 'fountain', weight: 0.5, cap: 1.5 },
  { kind: 'gazebo', weight: 0.5, cap: 1.5 },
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

/** 2027-01-02 — 리뷰 기본 출발점: ★5 (10점 만점의 10점). 여기서 부정 경험만큼 감점한다 */
export const REVIEW_BASE_SCORE = 10;
/** 즐길 거리 기준선 — 이보다 낮으면 소폭 감점, 높으면 보너스 */
export const REVIEW_FUN_BASE = 5;
/** 가중치 (옛 혼합식 — 호환용으로 남김) */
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
  /** 2027-01-02 — 이 관광객이 섬을 걸으며 조경을 감상한 가점 (유흥·즐길 거리 점수에 더한다) */
  decorBonus?: number;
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
  const funScore = clamp10(entertainmentScore(state) + (opts.decorBonus ?? 0));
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
    // 2027-01-02 — 테이크아웃 카페 "고객 응대 강화"(responseLv)는 리뷰 만족도(품질) 보너스다
    const cafeResponse = building.kind === 'takeout-cafe' ? cafeResponseBonus(cafeShopState(state, building.id).responseLv) : 0;
    qualityScore = clamp10(
      gradeScore -
        degraded +
        (cookLv - 1) * QUALITY_COOK_PER_LEVEL * mainCook +
        (serviceLv - 1) * QUALITY_SERVICE_PER_LEVEL * mainService +
        recovery +
        cafeResponse,
    );
  }
  // 2027-01-02 — "관광객들 리뷰는 기본 5점부터 시작이야": 쾌적한 방문은 ★5(10점)에서 출발해
  //  대기 지연 · 느린 속도 · 낮은 품질 · 즐길거리 부족만큼 감점하고, 응대·속도·조경 감상 보너스가 감점을 상쇄한다.
  const waitDeduct = Math.min(4, Math.max(0, 10 - waitScore) * 0.5);
  const speedDeduct = Math.min(4, Math.max(0, SPEED_SCORE_BASE - speedScore) * 0.35);
  const qualityDeduct = Math.min(5, Math.max(0, QUALITY_BY_GRADE.basic - qualityScore) * 0.45) + (opts.soldOut ? 2 : 0);
  const funDeduct = Math.min(2, Math.max(0, REVIEW_FUN_BASE - funScore) * 0.18);
  const qualityBonus = Math.max(0, qualityScore - QUALITY_BY_GRADE.basic) * 0.5;
  const speedBonus = Math.max(0, speedScore - SPEED_SCORE_BASE) * 0.2;
  const funBonus = Math.max(0, funScore - REVIEW_FUN_BASE) * 0.15;
  const decorBonus = Math.max(0, opts.decorBonus ?? 0);
  const raw = REVIEW_BASE_SCORE - waitDeduct - speedDeduct - qualityDeduct - funDeduct + qualityBonus + speedBonus + funBonus + decorBonus;
  // 2027-01-03 (v2.1.119) — 섬에 쌓인 쓰레기 비율만큼 관광객 전체의 리뷰 점수가 비율로 하락
  //  0개 0% · min(0.6, trashCount / MAX_TRASH) — 쓰레기 0 이면 예전과 똑같다
  const trashPenalty = trashReviewPenalty(state.trash?.length ?? 0);
  const penalized = raw * (1 - trashPenalty);
  const score = Math.min(10, Math.max(1, Math.round(penalized)));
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

/**
 * 10점 만족도 → 리뷰 별점 1~5 (기존 평판 ★1~5 와 일관)
 * 2027-01-02 — 기본 ★5 출발: 9~10 → ★5 · 7~8 → ★4 · 6 → ★3 · 4~5 → ★2 · 1~3 → ★1
 */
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

/* ==========================================================================
   2027-01-02 — 섬 만족도 3축(휴식 · 식사 · 관광) → 섬 매력도(0~100 %)

   사용자 지시: "관광객들이 섬에 대한 만족도는 휴식, 식사, 관광과 같은 점수로 섬에 대한 만족도가
   반영되어야 해"
     - 식사(dining)      : 식음료 가게 방문 만족도 — 실제 식음료 리뷰의 만족도(sat 1~10) 평균 ×10.
                            리뷰가 없으면(미이용) 0. 요리 숙련도(제작 속도)·고객 응대(품질 보너스)·
                            대기 시간이 `visitSatisfaction` 을 거쳐 이 점수에 그대로 반영된다.
     - 휴식(rest)        : 펜션·온천·목욕탕·벤치·모닥불 등 휴식 시설 보유/이용 만족도 (0~100)
     - 관광(sightseeing) : 박물관·체험 시설·축제·조경 등 볼거리·즐길 거리 점수 (0~100)
     - 섬 매력도 = 세 축의 평균(반올림, 0~100) — 부두 레벨별 탑승 인원 [min, max] 연동 그대로
   ========================================================================== */

/** 식사 축(식음료 가게) 종류 */
export const DINING_KINDS: readonly string[] = [
  'takeout-cafe',
  'drip-coffee',
  'bakery',
  'sandwich',
  'korean',
  'pork',
  'chinese',
  'sushi',
  'western',
  'beef',
  'pojangmacha',
  'izakaya',
  'bar',
  'hof',
];

/** 휴식 시설 가중치 (0~100) — 펜션·온천·목욕탕 + 쉼터(벤치·모닥불) */
export const REST_FACILITY_WEIGHTS: { kind: Building['kind']; weight: number; cap: number }[] = [
  { kind: 'pension', weight: 30, cap: 30 },
  { kind: 'beach-resort', weight: 18, cap: 18 },
  { kind: 'onsen', weight: 25, cap: 25 },
  { kind: 'bathhouse', weight: 18, cap: 18 },
  { kind: 'bench', weight: 6, cap: 18 },
  { kind: 'campfire', weight: 5, cap: 10 },
];

/** 관광(볼거리·즐길 거리) 시설 가중치 (0~100) — 체험 시설 · 조경 · 축제 */
export const SIGHTSEEING_FACILITY_WEIGHTS: { kind: Building['kind']; weight: number; cap: number }[] = [
  { kind: 'museum', weight: 25, cap: 25 },
  { kind: 'observatory', weight: 20, cap: 20 },
  { kind: 'pool', weight: 22, cap: 22 },
  { kind: 'garden', weight: 22, cap: 22 },
  { kind: 'ski', weight: 22, cap: 22 },
  { kind: 'beach-resort', weight: 24, cap: 24 },
  { kind: 'souvenir', weight: 8, cap: 16 },
  { kind: 'flowers', weight: 4, cap: 8 },
  { kind: 'tree', weight: 3, cap: 6 },
  { kind: 'lamp', weight: 2, cap: 4 },
  // 2027-01-02 — 조경·휴식 개별 아이템 (작은 꽃·나무 < 중형 파라솔·썬베드·석등 < 대형 분수대·정자·꽃 아치)
  { kind: 'hibiscus', weight: 3, cap: 6 },
  { kind: 'rose', weight: 3, cap: 6 },
  { kind: 'plumeria', weight: 3, cap: 6 },
  { kind: 'palm', weight: 3, cap: 6 },
  { kind: 'parasol', weight: 4, cap: 8 },
  { kind: 'sunbed', weight: 4, cap: 8 },
  { kind: 'stone-lantern', weight: 4, cap: 8 },
  { kind: 'flower-arch', weight: 6, cap: 12 },
  { kind: 'fountain', weight: 8, cap: 16 },
  { kind: 'gazebo', weight: 8, cap: 16 },
];

/**
 * 2027-01-02 — 조경 감상(decorScore): 관광객이 조경 옆을 지나가면 감상한 것으로 기록하고,
 * 그 점수만큼 관광객 만족도(유흥·즐길 거리)와 섬 관광 점수가 오른다. 값이 클수록(비쌀수록) 더 올라간다.
 *  소형(꽃 3종·야자수·벤치·가로등) 1 · 중형(비치 파라솔·썬베드·석등) 2 · 대형(꽃 아치 3 · 분수대·정자 4)
 */
export const DECOR_VIEW_SCORE: Partial<Record<Building['kind'], number>> = {
  hibiscus: 1,
  rose: 1,
  plumeria: 1,
  palm: 1,
  tree: 1,
  flowers: 1,
  bench: 1,
  lamp: 1,
  parasol: 2,
  sunbed: 2,
  'stone-lantern': 2,
  'flower-arch': 3,
  fountain: 4,
  gazebo: 4,
};
/** 조경을 감상한 것으로 보는 거리 (칸) — 아이템 중심에서 이 반경 안을 지나가면 */
export const DECOR_VIEW_RADIUS = 2.6;
/** 조경 감상 누적으로 관광 점수에 더하는 최대 가산점 */
export const SIGHTSEEING_VIEW_BONUS_CAP = 18;
/** 조경 하나의 감상 가치 (0=감상 대상 아님) */
export function decorViewScore(kind: Building['kind'] | string): number {
  return DECOR_VIEW_SCORE[kind as Building['kind']] ?? 0;
}
/** 관광객들이 조경을 지나가며 감상한 누적 점수 → 관광 점수 가산 (비례, 상한 있음) */
export function sightseeingViewBonus(state: Pick<IslandState, 'decorViewed'>): number {
  return Math.min(SIGHTSEEING_VIEW_BONUS_CAP, Math.max(0, state.decorViewed ?? 0) * 0.5);
}
/** 축제일 관광 가산점 */
export const SIGHTSEEING_FESTIVAL_BONUS = 10;

export interface AppealAxes {
  /** 식사 (0~100) — 식음료 방문 만족도 (미이용/리뷰 0 이면 0) */
  dining: number;
  /** 휴식 (0~100) — 숙박·쉼터 등 휴식 시설 */
  rest: number;
  /** 관광 (0~100) — 볼거리·즐길 거리 시설 · 축제 */
  sightseeing: number;
  /** 섬 매력도 (0~100) = 세 축 평균 (반올림) */
  total: number;
}

const clamp100 = (v: number) => Math.min(APPEAL_MAX, Math.max(APPEAL_MIN, Math.round(Number.isFinite(v) ? v : 0)));

/** 건물 하나가 지금 영업 중인가 — 조경·소품은 계절과 무관하게 늘 있고, 가게는 시즌 한정을 따른다 */
function facilityOpen(state: IslandState, b: Building): boolean {
  return shopDefAny(b.kind) === undefined ? true : isShopOpen(b, state.time.season);
}

/** 식사 축 — 식음료 가게의 실제 방문 리뷰 만족도 평균 (0~100, 리뷰 없으면 0) */
export function diningScore(state: IslandState): number {
  const kindOf = new Map<string, string>();
  for (const b of state.buildings) kindOf.set(b.id, b.kind);
  let sum = 0;
  let count = 0;
  for (const r of state.reviews ?? []) {
    const kind = kindOf.get(r.shopId);
    if (!kind || !DINING_KINDS.includes(kind)) continue;
    // sat(1~10) 이 있으면 그대로, 없는 옛 리뷰는 별점(1~5)을 10점 만점으로 환산
    const sat = r.sat !== undefined ? r.sat : r.rating * 2;
    sum += Math.min(10, Math.max(1, sat));
    count += 1;
    if (count >= 25) break;
  }
  if (count === 0) return 0;
  return clamp100(Math.round((sum / count) * 10));
}

/** 휴식 축 — 휴식 시설 보유/이용 만족도 (0~100) */
export function restScore(state: IslandState): number {
  let sum = 0;
  for (const item of REST_FACILITY_WEIGHTS) {
    const n = state.buildings.filter((b) => b.kind === item.kind).length;
    sum += Math.min(item.cap, n * item.weight);
  }
  return clamp100(sum);
}

/** 관광 축 — 볼거리·즐길 거리 시설과 축제 (0~100) */
export function sightseeingScore(state: IslandState): number {
  let sum = 0;
  for (const item of SIGHTSEEING_FACILITY_WEIGHTS) {
    const n = state.buildings.filter((b) => b.kind === item.kind && facilityOpen(state, b)).length;
    sum += Math.min(item.cap, n * item.weight);
  }
  if (festivalStatusFor(state.time).active) sum += SIGHTSEEING_FESTIVAL_BONUS;
  // 2027-01-02 — 관광객이 조경을 지나가며 감상한 점수만큼 관광 점수가 오른다 (비례 · 상한)
  sum += sightseeingViewBonus(state);
  return clamp100(sum);
}

/** 섬 만족도 3축 + 섬 매력도(평균) */
export function appealAxes(state: IslandState): AppealAxes {
  const dining = diningScore(state);
  const rest = restScore(state);
  const sightseeing = sightseeingScore(state);
  const total = clamp100((dining + rest + sightseeing) / 3);
  return { dining, rest, sightseeing, total };
}

/* ---------- 소비되지 않는 참조 경고 방지용 (등급별 단가 배율 등은 shopOps 가 담당) ---------- */
