/**
 * 봉봉 아일랜드 Phase 5 — 자원 증감 헬퍼 (GDD §4 · §10-B · §10-G).
 *
 *   applyResourceDelta(state, delta) — 순수 함수. 새 상태를 돌려주고 원래 상태는 건드리지 않는다.
 *
 * 규칙:
 *  - 코인 · 목재 · 돌 · 강철 · 유리 · 온기는 **0 하한** — 파산·빚·게임오버 없음 (GDD §10-B)
 *  - 섬 전체 평판은 **★1.0 ~ ★5.0** 으로 클램프
 *  - 재화는 정수로 맞춘다 (소수점 버림) — 평판만 소수점을 남긴다
 *  - 빼는 양이 가진 양보다 커도 0 에서 멈춘다 (음수 불가)
 *
 * 구매·고용·건설·매출 같은 실제 사용처는 Phase 6 이후에 이 함수를 거쳐 자원을 바꾼다.
 */
import type { IslandState, ResourcesState } from './types';

/** 자원 증감량 — 적을 칸만 적는다 (빠진 칸은 0) */
export interface ResourceDelta {
  coin?: number;
  wood?: number;
  stone?: number;
  steel?: number;
  glass?: number;
  warmth?: number;
  /** 섬 전체 평판 변화 (±) */
  reputation?: number;
}

/** 평판 하한 (★) */
export const REPUTATION_MIN = 1.0;
/** 평판 상한 (★) */
export const REPUTATION_MAX = 5.0;

function addClamped(current: number, delta: number | undefined, min: number, max: number): number {
  const d = typeof delta === 'number' && Number.isFinite(delta) ? delta : 0;
  const next = current + d;
  const clamped = Math.min(max, Math.max(min, next));
  return Number.isFinite(clamped) ? clamped : min;
}

/** 자원 하나를 클램프 규칙으로 더한다 — 코인 등 6종은 0 하한, 평판은 1.0~5.0 */
export function addResource(current: number, delta: number | undefined, kind: keyof ResourcesState): number {
  if (kind === 'reputation') {
    // 평판은 소수 둘째 자리에서 반올림해 들뜬 오차를 막는다
    const next = addClamped(current, delta, REPUTATION_MIN, REPUTATION_MAX);
    return Math.round(next * 100) / 100;
  }
  return Math.floor(addClamped(current, delta, 0, Number.MAX_SAFE_INTEGER));
}

/** 자원 묶음 하나를 증감한다 — 0 하한(코인·자재·온기), 1.0~5.0 클램프(평판) */
export function applyResourceDeltaToResources(resources: ResourcesState, delta: ResourceDelta): ResourcesState {
  return {
    coin: addResource(resources.coin, delta.coin, 'coin'),
    wood: addResource(resources.wood, delta.wood, 'wood'),
    stone: addResource(resources.stone, delta.stone, 'stone'),
    steel: addResource(resources.steel, delta.steel, 'steel'),
    glass: addResource(resources.glass, delta.glass, 'glass'),
    warmth: addResource(resources.warmth, delta.warmth, 'warmth'),
    reputation: addResource(resources.reputation, delta.reputation, 'reputation'),
  };
}

/**
 * 게임 상태의 자원을 증감한 새 상태를 돌려준다 (순수 함수).
 * 코인·목재·돌·강철·유리·온기는 0 아래로 내려가지 않고, 평판은 ★1.0~★5.0 을 벗어나지 않는다.
 */
export function applyResourceDelta(state: IslandState, delta: ResourceDelta): IslandState {
  const next = applyResourceDeltaToResources(state.resources, delta);
  const same =
    next.coin === state.resources.coin &&
    next.wood === state.resources.wood &&
    next.stone === state.resources.stone &&
    next.steel === state.resources.steel &&
    next.glass === state.resources.glass &&
    next.warmth === state.resources.warmth &&
    next.reputation === state.resources.reputation;
  if (same) return state;
  return { ...state, resources: next };
}
