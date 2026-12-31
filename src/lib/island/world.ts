/**
 * 봉봉 아일랜드 Phase 6 — 한 게임 분을 함께 진행하는 진입점.
 *
 * 게임 시계(`advanceClock`, Phase 5)와 손님 시뮬레이션(`advanceGuests`, Phase 6)을
 * 한 번에 움직인다. `useIslandGame` 의 rAF 루프는 매 틱 이 함수 하나만 부르면 된다.
 *  - 배속 1x/2x/4x 는 흘러가는 게임 분으로 그대로 반영된다
 *  - 일시정지(time.paused) 상태면 아무것도 흐르지 않는다
 *  - **02:00 에 닿으면 끊지 않고 바로 다음 날 06:00 으로 자동 전환**한다 (2027-01-01) —
 *    하루 정산(식자재 신선도·시세·날씨·평판·손님 리셋)은 `rollToNextDay` 가 내부에서 처리하고
 *    게임은 그대로 이어서 흐른다 (블로킹 정산 팝업 없음)
 */
import { advanceClock, DAY_END_MINUTE, isDayEnd, startNextDay } from './clock';
import { advanceGuests, resetGuestDay } from './guests';
import { rollDayChange } from './shopOps';
import type { IslandState } from './types';

/** 02:00 → 다음 날 06:00 자동 전환 — 날짜 +1 · 일일 정산 · 손님/배 리셋을 한 번에 처리한다 */
export function rollToNextDay(state: IslandState): IslandState {
  const next = rollDayChange(resetGuestDay(startNextDay(state)));
  return { ...next, time: { ...next.time, paused: false, manualPaused: false } };
}

/** 게임 분 `gameMinutes` 만큼 시계와 손님을 함께 진행한다 */
export function advanceWorld(state: IslandState, gameMinutes: number): IslandState {
  if (gameMinutes <= 0) return state;
  let cur = state;
  // 02:00 에 멈춰 저장된 옛 상태 — 수동 일시정지가 아니면 바로 다음 날 06:00 으로 넘겨 게임이 끊기지 않게 한다
  if (isDayEnd(cur.time.minute)) {
    if (cur.time.manualPaused) return state;
    cur = rollToNextDay(cur);
  }
  // 일시정지(수동)면 아무것도 흐르지 않는다 — 단, 위에서 02:00 자동 전환을 한 경우는 다음 날부터 흐른다
  if (cur.time.paused) return cur === state ? state : cur;

  let remaining = gameMinutes;
  let moved = cur !== state;
  while (remaining > 0) {
    if (isDayEnd(cur.time.minute)) {
      cur = rollToNextDay(cur);
      moved = true;
    }
    const from = cur.time.minute;
    const step = Math.min(remaining, Math.max(0, DAY_END_MINUTE - from));
    if (step <= 0) break;
    const nextClock = advanceClock(cur, step);
    const to = nextClock.time.minute;
    cur = advanceGuests(nextClock, from, to);
    remaining -= to - from;
    moved = true;
    // 02:00 에 닿았으면 남은 분이 있든 없든 바로 다음 날로 넘긴다
    if (isDayEnd(cur.time.minute)) {
      cur = rollToNextDay(cur);
    }
  }
  return moved ? cur : state;
}

/**
 * 다음 날 시작 — 날짜를 넘기고 06:00 · 일일 카운터·식자재 시세·신선도·평판·날씨·손님을 한 번에 굴린다.
 * (수동 정산·미리보기에서도 같은 함수를 쓴다)
 */
export function startNextDayWorld(state: IslandState): IslandState {
  return rollToNextDay(state);
}
