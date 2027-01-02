/**
 * 봉봉 아일랜드 Phase 5 — 게임 시계 · 하루 정산 전환 (GDD §2 · §10-G ①).
 *
 * 확정 규칙:
 *  - 현실 1초 = 게임 10분 (2027-01-01 변경 — 이전 현실 10초 = 게임 10분의 10배 빠른 흐름)
 *  - 하루는 06:00 → 02:00 (게임 20시간 = 1,200게임분 = 현실 120초(2분))
 *  - 시계 표시는 10분 단위로 뚝딱뚝딱 (`displayMinute`)
 *  - 배속 없음 — 항상 1x, 일시정지만 있다
 *  - 02:00 에 닿으면 시계를 멈추고(`paused = true`) 하루 정산을 연다
 *  - `다음 날 시작` → 다음 날 06:00, 일일 카운터 리셋, 시계 재개
 *  - 한 계절 28일 — 겨울 28일 다음 날은 다음 해 봄 1일, 연도 +1 (GDD §10-G ①)
 *
 * 시각(`minute`)은 자정 기준 분이지만 하루가 06:00 → 02:00 로 이어지므로
 * 00:00~02:00 은 1440~1560 으로 이어서 센다. 표시할 때만 1440 으로 나눈 나머지를 쓴다.
 */
import { effectiveLighting } from './lighting';
import type { GameSpeed, IslandState, Season } from './types';

/** 하루 시작 06:00 (분) */
export const DAY_START_MINUTE = 6 * 60;
/** 하루 끝 02:00 — 다음 날 자정 기준 2시 (분, 24:00 을 넘겨 이어서 센다) */
export const DAY_END_MINUTE = 26 * 60;
/** 하루 길이 — 06:00 → 02:00 = 게임 1,200분 (현실 120초) */
export const DAY_LENGTH_MINUTES = DAY_END_MINUTE - DAY_START_MINUTE;
/** 현실 1초에 흐르는 게임 분 — 1초 = 10분 (하루 120초) */
export const GAME_MINUTES_PER_REAL_SECOND = 10;
/** 게임 1분이 흐르는 현실 시간 (ms) — 현실 1초 = 게임 10분 (100ms/게임분) */
export const REAL_MS_PER_GAME_MINUTE = 1000 / GAME_MINUTES_PER_REAL_SECOND;
/** 시계 표시 단위 (게임 분) — 10분 단위로 뚝딱뚝딱 */
export const CLOCK_DISPLAY_STEP = 10;
/** 한 계절의 길이 (일) */
export const SEASON_DAYS = 28;
/** 계절 순환 순서 */
export const SEASON_CYCLE: Season[] = ['spring', 'summer', 'autumn', 'winter'];

/** 하루가 끝났는지 — 02:00 에 닿았는가 */
export function isDayEnd(minute: number): boolean {
  return minute >= DAY_END_MINUTE;
}

/** 화면에 보여 줄 시각 — 10분 단위로 내림 */
export function displayMinute(minute: number): number {
  return Math.floor(minute / CLOCK_DISPLAY_STEP) * CLOCK_DISPLAY_STEP;
}

/** 현실 경과(ms) → 흘러야 할 게임 분 (소수 포함) — 배속(speed)을 곱해 그만큼 빠르게 흐른다 (기본 1x) */
export function gameMinutesForRealMs(realMs: number, speed: GameSpeed = 1): number {
  if (realMs <= 0) return 0;
  return (realMs / REAL_MS_PER_GAME_MINUTE) * Math.max(1, speed);
}

/** 2027-01-02 사용자 요청 "우측에 배속 아이콘도 추가해줘 테스트좀 하게" — 탭할 때마다 1× → 2× → 4× → 10× 순환 */
export const GAME_SPEEDS: readonly GameSpeed[] = [1, 2, 4, 10];

/** 다음 배속 — 1× → 2× → 4× → 10× → 1× */
export function nextGameSpeed(current: GameSpeed): GameSpeed {
  const index = GAME_SPEEDS.indexOf(current);
  return GAME_SPEEDS[(index + 1) % GAME_SPEEDS.length];
}

/** 배속 변경 — 같은 배속이면 그대로 둔다 */
export function withSpeed(state: IslandState, speed: GameSpeed): IslandState {
  if (state.time.speed === speed) return state;
  return { ...state, time: { ...state.time, speed } };
}

/**
 * 게임 상태 전체에서 시계를 진행한다.
 * `settings.lightingOverride` 가 있으면 그 미리보기 조명을 유지하고, 없으면 새 시각의
 * 시간대 조명으로 바꾼다. 02:00 에 닿으면 시계를 멈춘다 (`paused = true`).
 */
export function advanceClock(state: IslandState, gameMinutes: number): IslandState {
  if (gameMinutes <= 0 || state.time.paused || isDayEnd(state.time.minute)) return state;
  const nextMinute = Math.min(DAY_END_MINUTE, state.time.minute + gameMinutes);
  const reachedEnd = isDayEnd(nextMinute);
  const lighting = effectiveLighting(nextMinute, null);
  if (nextMinute === state.time.minute && lighting === state.time.lighting) return state;
  return {
    ...state,
    time: {
      ...state.time,
      minute: nextMinute,
      paused: reachedEnd ? true : state.time.paused,
      lighting,
    },
  };
}

/** 시간 조회를 진행한 새 상태 — 시각이 바뀌면 그 시간대 조명으로 (`time.lighting`) */
export function withEffectiveLighting(state: IslandState): IslandState {
  const lighting = effectiveLighting(state.time.minute, null);
  if (state.time.lighting === lighting) return state;
  return { ...state, time: { ...state.time, lighting } };
}

/** 수동 미리보기 조명 설정 — null 이면 자동 시간대 조명으로 돌아간다 */
export function withLightingOverride(state: IslandState, override: IslandState['settings']['lightingOverride']): IslandState {
  if (state.settings.lightingOverride === override) return state;
  const settings = { ...state.settings, lightingOverride: override };
  const lighting = effectiveLighting(state.time.minute, override);
  return {
    ...state,
    settings,
    time: { ...state.time, lighting },
  };
}

/** 재생 / 일시정지 — 02:00 에서는 재생해도 흐르지 않는다 (정산을 먼저 마쳐야 한다).
 *  사용자가 직접 누른 일시정지는 `manualPaused` 로 표시해 자동 일시정지(백그라운드 이탈)와 구분한다. */
export function withPaused(state: IslandState, paused: boolean): IslandState {
  if (isDayEnd(state.time.minute)) {
    if (state.time.paused) return state;
    return { ...state, time: { ...state.time, paused: true } };
  }
  if (state.time.paused === paused) return state;
  return {
    ...state,
    time: paused
      ? { ...state.time, paused: true, manualPaused: true }
      : { ...state.time, paused: false, manualPaused: false },
  };
}

export interface SeasonDate {
  season: Season;
  day: number;
  year: number;
}

/**
 * 다음 날 날짜 — 계절은 28일마다 다음 계절로, 겨울 28일 다음 날은 다음 해 봄 1일 (연도 +1)
 */
export function nextSeasonDay(season: Season, day: number, year: number): SeasonDate {
  if (day < SEASON_DAYS) return { season, day: day + 1, year };
  const index = SEASON_CYCLE.indexOf(season);
  const nextIndex = (index + 1) % SEASON_CYCLE.length;
  return {
    season: SEASON_CYCLE[nextIndex],
    day: 1,
    year: nextIndex === 0 ? year + 1 : year,
  };
}

/**
 * 다음 날 시작 — 날짜를 넘기고 06:00 · 시계 재개 · 일일 카운터(가게 오늘 매출·대기)를 0 으로.
 * 미리보기 조명 오버라이드는 그대로 둔다.
 */
export function startNextDay(state: IslandState): IslandState {
  const next = nextSeasonDay(state.time.season, state.time.day, state.time.year);
  const minute = DAY_START_MINUTE;
  const lighting = effectiveLighting(minute, null);
  return {
    ...state,
    time: {
      ...state.time,
      season: next.season,
      day: next.day,
      year: next.year,
      minute,
      paused: false,
      manualPaused: false,
      lighting,
    },
    buildings: state.buildings.map((building) =>
      building.todaySales === undefined && building.waiting === undefined
        ? building
        : {
            ...building,
            ...(building.todaySales !== undefined ? { todaySales: 0 } : {}),
            ...(building.waiting !== undefined ? { waiting: 0 } : {}),
          },
    ),
  };
}
