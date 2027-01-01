/**
 * 봉봉 아일랜드 Phase 11 — 연출 순수 계산 (GDD §13-1 · §2-1).
 *
 * `render.ts` 가 캔버스에 그리기 전에 "지금 얼마나 / 몇 개 / 어느 진행도로" 그릴지 정한다.
 * 시간(`ambientTime`)은 Canvas 가 `prefers-reduced-motion` 이면 멈춰 두므로, 여기 값들도 함께 정지한다.
 *  - 반딧불이: 저녁 · 심야 · 새벽 가중치에 비례
 *  - 유성: 심야·새벽에만 가끔(약 6.5초 주기 · 1.15초 낙하) — 시간 0 에서는 꺼져 있다
 *  - 여름 낮 물결 반짝임(Sun glint): 여름 + 맑음/무지개 + 낮 빛일 때
 *  - 꽃잎/단풍잎 깊이: 3겹(멀리 0.55 · 중간 0.8 · 가까이 1.15)
 *  - 글로우 호흡: 0.84~1.0 사이 느린 사인파
 */
import type { Lighting, Season, WeatherKind } from './types';

export type LightingWeights = Record<Lighting, number>;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** 반딧불이 밝기(0~1) — 저녁 0.3 · 심야 1.0 · 새벽 0.55 */
export function fireflyLevel(weights: LightingWeights): number {
  return clamp01((weights.evening ?? 0) * 0.3 + (weights.night ?? 0) * 1 + (weights.dawn ?? 0) * 0.55);
}

/** 2027-01-01 사용자 요청 "반딧불이도 너무 많아" — 16마리 → 5마리 (약 1/3) */
export const FIREFLY_MAX = 5;

export function fireflyCount(weights: LightingWeights): number {
  return Math.round(FIREFLY_MAX * fireflyLevel(weights));
}

export const METEOR_LIFETIME = 1.15;
export const METEOR_CYCLE_NIGHT = 6.5;
export const METEOR_CYCLE_DAWN = 10;
/** 첫 유성이 뜨기까지의 여유(초) — 시간 0(정지 프레임)에서는 유성이 꺼져 있다 */
export const METEOR_OFFSET = 1.8;

export interface MeteorState {
  active: boolean;
  /** 0 → 1 낙하 진행도 */
  progress: number;
  cycle: number;
}

/** 가끔 흐르는 유성 — 심야·새벽에만, 주기적으로 1.15초 동안 지나간다 */
export function meteorState(ambientTime: number, weights: LightingWeights): MeteorState {
  const night = weights.night ?? 0;
  const dawn = weights.dawn ?? 0;
  if (Math.max(night, dawn * 0.75) < 0.45) return { active: false, progress: 0, cycle: 0 };
  const cycle = night >= dawn ? METEOR_CYCLE_NIGHT : METEOR_CYCLE_DAWN;
  const wrapped = ((ambientTime % cycle) + cycle) % cycle;
  const local = (wrapped - METEOR_OFFSET + cycle) % cycle;
  if (local >= METEOR_LIFETIME) return { active: false, progress: 0, cycle };
  return { active: true, progress: local / METEOR_LIFETIME, cycle };
}

export const SUMMER_GLINT_MAX = 18;

/** 여름 낮 물결 반짝임 세기(0~1) — 여름 + 맑음/무지개 + 낮(아침 포함) 빛일 때 */
export function summerGlintLevel(season: Season, weather: WeatherKind, weights: LightingWeights): number {
  if (season !== 'summer') return 0;
  if (weather !== 'sunny' && weather !== 'rainbow') return 0;
  return clamp01((weights.day ?? 0) + (weights.morning ?? 0) * 0.8);
}

export function summerGlintCount(season: Season, weather: WeatherKind, weights: LightingWeights): number {
  return Math.round(SUMMER_GLINT_MAX * summerGlintLevel(season, weather, weights));
}

/** 꽃잎·단풍잎 깊이 계수 — 0 멀리(0.55) · 1 중간(0.8) · 2 가까이(1.15) */
export function petalDepthFactor(index: number): number {
  const layer = ((Math.round(index) % 3) + 3) % 3;
  return layer === 0 ? 0.55 : layer === 1 ? 0.8 : 1.15;
}

/** 떠다니는 꽃잎(봄)·단풍잎(가을) 개수 */
export function petalCount(season: Season): number {
  return season === 'spring' ? 30 : season === 'autumn' ? 24 : 0;
}

/** 가게 창문·모닥불·가로등·등대 글로우 호흡 계수 (0.84 ~ 1.0) */
export function glowBreath(ambientTime: number, seed = 0): number {
  return 0.92 + 0.08 * Math.sin(ambientTime * 1.7 + seed);
}
