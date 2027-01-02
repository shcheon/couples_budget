/**
 * 봉봉 아일랜드 — 2027-01-03 (v2.1.119) 일반화된 5등급 정규분포 품질 시스템.
 *
 * 사용자 요청:
 *  - 카페뿐 아니라 다른 가게·업종에도 바로 재사용할 수 있는 순수 모듈 `src/lib/island/qualityGrade.ts`
 *  - 5등급 `SS · A · B · C · D` 를 정규분포(mu, sigma) 확률표로 계산 (확률 합 = 1.0)
 *  - 숙련도(lv 1~100)가 낮으면 평균 μ 가 B 부근(D 급 불량 확률 존재) → 오를수록 μ 가 B → A 쪽으로 이동하며
 *    SS 확률↑ · D 확률↓
 *  - 리뷰 점수 연동: SS → 무조건 만점(10점 · ★5) / D → 무조건 최하점(1점 · ★1)
 *    A·B·C → 기존 만족도 계산(쓰레기 비율 감점 포함) + 응대(responseLv) Lv.100 미만이면 만점(10점) 불가(Math.min(9, score))
 *
 * 모든 함수는 순수 함수다.
 */

export type QualityGrade = 'SS' | 'A' | 'B' | 'C' | 'D';

/** 등급 순서 (좋은 등급 → 나쁜 등급) */
export const QUALITY_GRADES: QualityGrade[] = ['SS', 'A', 'B', 'C', 'D'];

/** 숙련도 범위 (Lv.1 ~ Lv.100) */
export const QUALITY_LV_MIN = 1;
export const QUALITY_LV_MAX = 100;

/**
 * 잠재 품질 점수 X ~ N(mu, sigma) — 등급 경계:
 *  D: X < 0.5 · C: [0.5, 1.5) · B: [1.5, 2.5) · A: [2.5, 3.5) · SS: X >= 3.5
 *  B 중심 2.0 · A 중심 3.0
 */
export const QUALITY_SIGMA = 0.8;
/** Lv.1 평균 = B 중심 (2.0) — D 급 불량이 낮은 확률로 존재 */
export const QUALITY_MU_LOW = 2.0;
/** Lv.100 평균 = A 중심을 살짝 넘는 3.1 — SS 확률이 크게 오르고 D 는 거의 사라진다 */
export const QUALITY_MU_HIGH = 3.1;
/** 등급 경계값 (오름차순) */
export const QUALITY_BOUNDS = { c: 0.5, b: 1.5, a: 2.5, ss: 3.5 } as const;

export interface QualityGradeDistribution {
  SS: number;
  A: number;
  B: number;
  C: number;
  D: number;
  /** 이 숙련도의 정규분포 평균 μ */
  mu: number;
  /** 정규분포 표준편차 σ */
  sigma: number;
}

/** 표준정규분포 누적분포 Φ(x) — Abramowitz & Stegun 7.1.26 오차함수 근사 (|오차| < 1.5e-7) */
export function normalCdf(x: number): number {
  const z = x / Math.SQRT2;
  const sign = z < 0 ? -1 : 1;
  const a = Math.abs(z);
  const t = 1 / (1 + 0.3275911 * a);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
      Math.exp(-a * a);
  return 0.5 * (1 + sign * y);
}

function clampLv(lv: number): number {
  const n = Number.isFinite(lv) ? Math.round(lv) : QUALITY_LV_MIN;
  return Math.min(QUALITY_LV_MAX, Math.max(QUALITY_LV_MIN, n));
}

/** 숙련도 → 정규분포 평균 μ (Lv.1 = 2.0[B] → Lv.100 = 3.1[A~SS 사이]) */
export function qualityMeanForLevel(lv: number): number {
  const level = clampLv(lv);
  return QUALITY_MU_LOW + ((level - QUALITY_LV_MIN) / (QUALITY_LV_MAX - QUALITY_LV_MIN)) * (QUALITY_MU_HIGH - QUALITY_MU_LOW);
}

/** 숙련도 → 5등급 확률 분포 (정규분포 CDF 차이 · 합은 항상 1.0) */
export function qualityGradeDistribution(lv: number): QualityGradeDistribution {
  const level = clampLv(lv);
  const mu = qualityMeanForLevel(level);
  const sigma = QUALITY_SIGMA;
  const cdf = (x: number) => normalCdf((x - mu) / sigma);
  const pD = cdf(QUALITY_BOUNDS.c);
  const pC = cdf(QUALITY_BOUNDS.b) - cdf(QUALITY_BOUNDS.c);
  const pB = cdf(QUALITY_BOUNDS.a) - cdf(QUALITY_BOUNDS.b);
  const pA = cdf(QUALITY_BOUNDS.ss) - cdf(QUALITY_BOUNDS.a);
  const pSS = 1 - cdf(QUALITY_BOUNDS.ss);
  const raw: Record<QualityGrade, number> = {
    SS: Math.max(0, pSS),
    A: Math.max(0, pA),
    B: Math.max(0, pB),
    C: Math.max(0, pC),
    D: Math.max(0, pD),
  };
  // 부동소수 오차 보정 — 합을 정확히 1.0 으로 맞춘다 (가장 큰 등급에서 미세 잔차 흡수)
  const sum = raw.SS + raw.A + raw.B + raw.C + raw.D;
  const rounded: Record<QualityGrade, number> = {
    SS: Math.round(raw.SS * 1e6) / 1e6,
    A: Math.round(raw.A * 1e6) / 1e6,
    B: Math.round(raw.B * 1e6) / 1e6,
    C: Math.round(raw.C * 1e6) / 1e6,
    D: Math.round(raw.D * 1e6) / 1e6,
  };
  const diff = 1 - (rounded.SS + rounded.A + rounded.B + rounded.C + rounded.D);
  if (Math.abs(diff) > 0) rounded.B = Math.round((rounded.B + diff) * 1e6) / 1e6;
  void sum;
  return { ...rounded, mu, sigma };
}

/** 분포표에서 등급 하나를 확률대로 추첨 (rand: 0~1) */
export function rollQualityGrade(dist: QualityGradeDistribution, rand: () => number): QualityGrade {
  const r = Math.min(0.999999999, Math.max(0, rand()));
  let acc = 0;
  for (const g of QUALITY_GRADES) {
    acc += dist[g];
    if (r < acc) return g;
  }
  return 'B';
}

/** 응대(responseLv) 만점 해금 레벨 — Lv.100 에서만 A·B·C 등급도 10점(★5) 만점 가능 */
export const QUALITY_RESPONSE_FULL_LV = 100;
/** 응대 Lv.100 미만일 때 A·B·C 등급의 최대 점수 상한 */
export const QUALITY_RESPONSE_CAP = 9;

/** 10점 만족도 → 리뷰 별점 1~5 (appeal.ratingForSatisfaction 과 같은 눈금) */
export function ratingForQualityScore(score: number): number {
  if (score >= 9) return 5;
  if (score >= 7) return 4;
  if (score >= 6) return 3;
  if (score >= 4) return 2;
  return 1;
}

export interface QualityReviewResult {
  /** 리뷰에 남길 10점 만족도 (1~10 정수) */
  score: number;
  /** ★1~5 */
  rating: number;
  /** 이 결과를 만든 등급 */
  grade: QualityGrade;
  /** SS/D 강제 등급이었는지, 일반 등급 캡이 걸렸는지 */
  overridden: boolean;
  capped: boolean;
}

/**
 * 5등급 품질 → 리뷰 점수.
 *  - SS → 무조건 만점 10점 (★5)
 *  - D  → 무조건 최하점 1점 (★1)
 *  - A·B·C → 기존 만족도 점수(쓰레기 비율 감점 등 이미 반영된 값)를 그대로 쓰되,
 *    응대(responseLv)가 Lv.100 미만이면 절대 만점(10점)을 줄 수 없다 (Math.min(9, score)).
 *    응대 Lv.100 일 때만 일반 등급에서도 10점 가능.
 */
export function applyQualityGradeToReview(
  baseScore: number,
  grade: QualityGrade,
  responseLv: number,
): QualityReviewResult {
  if (grade === 'SS') return { score: 10, rating: 5, grade, overridden: true, capped: false };
  if (grade === 'D') return { score: 1, rating: 1, grade, overridden: true, capped: false };
  const base = Math.min(10, Math.max(1, Math.round(Number.isFinite(baseScore) ? baseScore : 1)));
  const fullResponse = clampLv(responseLv) >= QUALITY_RESPONSE_FULL_LV;
  const capped = !fullResponse && base >= 10;
  const score = fullResponse ? base : Math.min(QUALITY_RESPONSE_CAP, base);
  return { score, rating: ratingForQualityScore(score), grade, overridden: false, capped };
}

/** 카페 시트 미니 확률 정보용 — 숙련도 Lv. → 등급별 확률(%) 반올림 값 (표시 전용) */
export function qualityGradePercentages(lv: number): Record<QualityGrade, number> {
  const d = qualityGradeDistribution(lv);
  return { SS: Math.round(d.SS * 100), A: Math.round(d.A * 100), B: Math.round(d.B * 100), C: Math.round(d.C * 100), D: Math.round(d.D * 100) };
}
