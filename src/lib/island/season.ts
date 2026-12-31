/**
 * 봉봉 아일랜드 Phase 9 — 날씨 · 4계절 구간(비수기/평수기/성수기/축제) · 러시/급감 (GDD §2-2 · §6-4 · §10-C · §10-G ①).
 *
 * 게임 상태를 바꾸지 않는 순수 함수 모음이다. 수치 규칙은 GDD §10-G ① 확정값을 그대로 쓴다:
 *  - 날씨 확률(절대 일차 시드로 결정): 맑음 55% · 흐림 20% · 비 15% · 바람 7% · 무지개(비 다음 날) 3%
 *    · 겨울의 '비'는 '눈'으로 바뀐다(확률·효과는 비와 같되 유입 ×0.8 — 눈 효과는 GDD에 없어 Phase 9 기본값, 문서화)
 *  - 날씨 효과: 비 유입 ×0.75 · 바람 유입 ×0.9 · 무지개 유입 ×1.2 · 눈 유입 ×0.8 · 맑음/흐림 ×1.0
 *  - 구간 배율: 1~10일 비수기(유입 ×0.7 · 식자재 시세 ×0.6 특가) · 11~20일 평수기(×1.0) ·
 *    21~28일 성수기(×1.4) · 21~22일 축제 2일(유입 ×2.2 · 매출 ×1.3)
 *  - 러시/급감: ★4.5+ 2일간 유입 ×1.8 · ★2.5 이하 2일간 유입 ×0.4 · 재진입 쿨다운 3일
 *  - 수시 선박 간격: 평판 ★4.0+ 이면 60게임분마다(아니면 90) (GDD §10-G ③)
 *
 * Phase 9 — 계절 축제(GDD §10-C): 매 계절 21~22일 2일간 자동 개최
 *  봄 🌸 벚꽃야시장 · 여름 🎆 불꽃축제 · 가을 🍁 수확제 · 겨울 ❄️ 눈꽃마켓
 */
import { mulberry32 } from './iso';
import { absoluteDay } from './layout';
import type {
  FestivalKey,
  FlowState,
  IslandState,
  Season,
  SeasonBand,
  TimeState,
  WeatherKind,
  WeatherState,
} from './types';

/* ---------- 구간 · 축제 (GDD §10-C · §10-G ①) ---------- */

/** 비수기 마지막 날 (1~10일) */
export const OFF_SEASON_END_DAY = 10;
/** 평수기 마지막 날 (11~20일) */
export const MID_SEASON_END_DAY = 20;
/** 계절 축제 날 (21~22일) */
export const FESTIVAL_DAYS: readonly number[] = [21, 22];

/** 비수기 식자재 시세 배율 — 변동 후 0.6배 특가 (GDD §10-G ④) */
export const OFF_SEASON_MARKET_MULT = 0.6;

/** 구간별 관광객 유입 배율 */
export const INFLOW_BAND_MULT: Record<SeasonBand, number> = { off: 0.7, mid: 1.0, peak: 1.4 };
/** 축제 2일 유입 배율 (성수기 ×1.4 대신 적용) */
export const FESTIVAL_INFLOW_MULT = 2.2;
/** 축제 2일 매출 배율 */
export const FESTIVAL_SALES_MULT = 1.3;

export function seasonBandForDay(day: number): SeasonBand {
  if (day <= OFF_SEASON_END_DAY) return 'off';
  if (day <= MID_SEASON_END_DAY) return 'mid';
  return 'peak';
}

export function seasonBandOf(time: Pick<TimeState, 'day'>): SeasonBand {
  return seasonBandForDay(time.day);
}

export function isFestivalDay(day: number): boolean {
  return FESTIVAL_DAYS.includes(day);
}

export interface FestivalDef {
  key: FestivalKey;
  emoji: string;
  /** i18n 키 (한국어 이름) */
  name: string;
}

export const FESTIVAL_BY_SEASON: Record<Season, FestivalDef> = {
  spring: { key: 'blossom', emoji: '🌸', name: '벚꽃야시장' },
  summer: { key: 'fireworks', emoji: '🎆', name: '불꽃축제' },
  autumn: { key: 'harvest', emoji: '🍁', name: '수확제' },
  winter: { key: 'snowflake', emoji: '❄️', name: '눈꽃마켓' },
};

export function festivalForSeason(season: Season): FestivalDef {
  return FESTIVAL_BY_SEASON[season] ?? FESTIVAL_BY_SEASON.spring;
}

export interface FestivalStatus {
  def: FestivalDef;
  /** 오늘이 축제일(21~22일)인지 */
  active: boolean;
  /** 축제 시작(21일)까지 남은 날 — 축제 중이면 0 */
  daysUntil: number;
  /** 축제 며칠째인지 (21일 = 1, 22일 = 2, 아니면 0) */
  dayOfFestival: number;
}

/** 지금 계절의 축제 상태 — 배너·유입·매출에 쓴다 */
export function festivalStatusFor(time: Pick<TimeState, 'season' | 'day'>): FestivalStatus {
  const def = festivalForSeason(time.season);
  const active = isFestivalDay(time.day);
  const daysUntil = active ? 0 : Math.max(0, FESTIVAL_DAYS[0] - time.day);
  const dayOfFestival = active ? (time.day === 21 ? 1 : 2) : 0;
  return { def, active, daysUntil, dayOfFestival };
}

/** 구간·축제를 합친 관광객 유입 배율 — 축제일은 성수기 ×1.4 대신 ×2.2 */
export function seasonInflowMult(time: Pick<TimeState, 'day'>): number {
  if (isFestivalDay(time.day)) return FESTIVAL_INFLOW_MULT;
  return INFLOW_BAND_MULT[seasonBandForDay(time.day)];
}

/** 비수기(1~10일) 식자재 시세 0.6배 특가 배율 */
export function offSeasonMarketMult(time: Pick<TimeState, 'day'>): number {
  return seasonBandForDay(time.day) === 'off' ? OFF_SEASON_MARKET_MULT : 1;
}

/** 하루 전 날짜 (계절 28일 순환) — 어제 시세의 비수기 여부를 따질 때 */
export function prevSeasonDate(season: Season, day: number): { season: Season; day: number } {
  if (day > 1) return { season, day: day - 1 };
  const order: Season[] = ['spring', 'summer', 'autumn', 'winter'];
  const index = Math.max(0, order.indexOf(season));
  return { season: order[(index + order.length - 1) % order.length], day: 28 };
}

/* ---------- 날씨 (GDD §2-2 · §10-G ①) ---------- */

/** 날씨별 관광객 유입 배율 (GDD §10-G ① + 눈은 Phase 9 기본값) */
export const WEATHER_INFLOW_MULT: Record<WeatherKind, number> = {
  sunny: 1.0,
  cloudy: 1.0,
  rain: 0.75,
  wind: 0.9,
  rainbow: 1.2,
  snow: 0.8,
};

/** 날씨 확률 경계 — 맑음 55% · 흐림 20% · 비(겨울엔 눈) 15% · 바람 7% · 무지개 3% */
export const WEATHER_THRESHOLDS = { sunny: 0.55, cloudy: 0.75, rain: 0.9, wind: 0.97 } as const;

export function weatherInflowMult(weather: WeatherKind): number {
  return WEATHER_INFLOW_MULT[weather] ?? 1;
}

/**
 * 절대 일차 하나의 날씨 — 시드 고정이라 같은 날은 늘 같은 날씨다.
 * 무지개는 어제가 비였을 때만 나오고, 아니면 맑음이 된다. 겨울의 비는 눈이 된다.
 */
export function rollWeatherForDay(dayIndex: number, season: Season, prevWeather: WeatherKind | null): WeatherKind {
  const seed = ((Math.imul(dayIndex + 911, 2654435761) >>> 0) ^ 0x51f15e3d) >>> 0;
  const rng = mulberry32(seed);
  const r = rng();
  let weather: WeatherKind;
  if (r < WEATHER_THRESHOLDS.sunny) weather = 'sunny';
  else if (r < WEATHER_THRESHOLDS.cloudy) weather = 'cloudy';
  else if (r < WEATHER_THRESHOLDS.rain) weather = 'rain';
  else if (r < WEATHER_THRESHOLDS.wind) weather = 'wind';
  else weather = 'rainbow';
  if (weather === 'rainbow' && prevWeather !== 'rain') weather = 'sunny';
  if (season === 'winter' && weather === 'rain') weather = 'snow';
  if (season !== 'winter' && weather === 'snow') weather = 'rain';
  return weather;
}

/** 새 게임(또는 v5→v6 마이그레이션)의 오늘 날씨 — 어제는 전날 굴림에서 채운다 */
export function createInitialWeather(time: Pick<TimeState, 'season' | 'day' | 'year'>, dayIndex?: number): WeatherState {
  const abs = dayIndex ?? absoluteDay(time);
  const prevDate = prevSeasonDate(time.season, time.day);
  const prev = rollWeatherForDay(abs - 1, prevDate.season, null);
  return { dayIndex: abs, today: rollWeatherForDay(abs, time.season, prev), prev };
}

/* ---------- 러시 모드 / 손님 급감 (GDD §6-4 · §10-G ①) ---------- */

export const RUSH_THRESHOLD = 4.5;
export const SLUMP_THRESHOLD = 2.5;
export const RUSH_INFLOW_MULT = 1.8;
export const SLUMP_INFLOW_MULT = 0.4;
/** 진입하면 2일간 (오늘 포함) */
export const FLOW_DURATION_DAYS = 2;
/** 끝난 뒤 재진입 쿨다운 3일 */
export const FLOW_COOLDOWN_DAYS = 3;
/** 평판이 이 이상이면 수시 선박 간격 60게임분 (아니면 90) — GDD §10-G ③ */
export const HIGH_REPUTATION_INTERVAL_THRESHOLD = 4.0;
export const OCCASIONAL_INTERVAL_LOW = 90;
export const OCCASIONAL_INTERVAL_HIGH = 60;

export function createInitialFlow(): FlowState {
  return { mode: 'none', activeUntilDay: 0, cooldownUntilDay: 0, startedOnDay: null };
}

/** 지금(절대 일차 today) 적용 중인 유입 모드 */
export function activeFlowMode(flow: FlowState, today: number): 'none' | 'rush' | 'slump' {
  if (flow.mode === 'none') return 'none';
  return today <= flow.activeUntilDay ? flow.mode : 'none';
}

export function flowInflowMult(flow: FlowState, today: number): number {
  const mode = activeFlowMode(flow, today);
  if (mode === 'rush') return RUSH_INFLOW_MULT;
  if (mode === 'slump') return SLUMP_INFLOW_MULT;
  return 1;
}

/**
 * 평판 문턱으로 러시/급감 진입·종료를 판정한다 (순수 함수).
 *  - 효과가 끝난 날이 지나면 mode 'none' 으로 돌아가고, 그 뒤 3일은 재진입 쿨다운
 *  - 쿨다운이 끝났고 mode 가 없을 때 평판 ★4.5+ → rush · ★2.5 이하 → slump (2일간)
 */
export function evaluateFlowMode(
  flow: FlowState,
  reputation: number,
  today: number,
  rushThreshold: number = RUSH_THRESHOLD,
): FlowState {
  let next = flow;
  if (next.mode !== 'none' && today > next.activeUntilDay) {
    next = { ...next, mode: 'none' };
  }
  if (next.mode === 'none' && today >= next.cooldownUntilDay) {
    let mode: 'none' | 'rush' | 'slump' = 'none';
    // Phase 10 — ⭐6 섬의 전설: 러시 문턱 완화 (기본 ★4.5 · Lv.1 ★4.3 · Lv.2 ★4.1)
    if (reputation >= rushThreshold) mode = 'rush';
    else if (reputation <= SLUMP_THRESHOLD) mode = 'slump';
    if (mode !== 'none') {
      const activeUntilDay = today + FLOW_DURATION_DAYS - 1;
      next = {
        mode,
        activeUntilDay,
        cooldownUntilDay: activeUntilDay + 1 + FLOW_COOLDOWN_DAYS,
        startedOnDay: today,
      };
    }
  }
  return next;
}

/** 수시 선박 간격 — 평판 ★4.0+ 이면 60게임분, 아니면 90게임분 (GDD §10-G ③) */
export function occasionalIntervalFor(state: Pick<IslandState, 'resources'>): number {
  return state.resources.reputation >= HIGH_REPUTATION_INTERVAL_THRESHOLD
    ? OCCASIONAL_INTERVAL_HIGH
    : OCCASIONAL_INTERVAL_LOW;
}

/* ---------- 화면 표시용 ---------- */

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  sunny: '맑음',
  cloudy: '흐림',
  rain: '비',
  wind: '바람',
  rainbow: '무지개',
  snow: '눈',
};

export const WEATHER_EMOJI: Record<WeatherKind, string> = {
  sunny: '☀️',
  cloudy: '☁️',
  rain: '🌧️',
  wind: '🌬️',
  rainbow: '🌈',
  snow: '❄️',
};

export const SEASON_BAND_LABEL: Record<SeasonBand, string> = {
  off: '비수기',
  mid: '평수기',
  peak: '성수기',
};
