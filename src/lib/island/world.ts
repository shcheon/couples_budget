/**
 * 봉봉 아일랜드 Phase 6 — 한 게임 분을 함께 진행하는 진입점.
 *
 * 게임 시계(`advanceClock`, Phase 5)와 손님 시뮬레이션(`advanceGuests`, Phase 6)을
 * 한 번에 움직인다. `useIslandGame` 의 rAF 루프는 매 틱 이 함수 하나만 부르면 된다.
 *  - 배속 1x/2x/4x 는 흘러가는 게임 분으로 그대로 반영된다
 *  - 일시정지(time.paused) · 02:00 정지 상태면 아무것도 흐르지 않는다
 *  - 하루가 끝나는 분(02:00)에서는 02:00 에서 멈춰 그날 마지막 1분까지만 진행한다
 */
import { advanceClock, DAY_END_MINUTE, isDayEnd, startNextDay } from './clock';
import { advanceGuests, resetGuestDay } from './guests';
import { rollDayChange } from './shopOps';
import type { IslandState } from './types';

/** 게임 분 `gameMinutes` 만큼 시계와 손님을 함께 진행한다 */
export function advanceWorld(state: IslandState, gameMinutes: number): IslandState {
  if (gameMinutes <= 0 || state.time.paused || isDayEnd(state.time.minute)) return state;
  const from = state.time.minute;
  const to = Math.min(DAY_END_MINUTE, from + gameMinutes);
  const next = advanceClock(state, gameMinutes);
  if (to <= from) return next;
  return advanceGuests(next, from, to);
}

/**
 * 다음 날 시작 — 날짜·시계(06:00)를 넘기고 오늘 손님·방문객·배 시간표를 리셋한다.
 * Phase 8 — 새 날의 식자재 시세 갱신 · 프리미엄/특산 신선도 -1(0 이면 폐기) · 평판 재계산을 함께 한다.
 */
export function startNextDayWorld(state: IslandState): IslandState {
  return rollDayChange(resetGuestDay(startNextDay(state)));
}
