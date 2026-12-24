/**
 * 노션 여행 기록에서 옮긴 샘플 여행 목록 (v1.18.74).
 *
 * 이탈리아(v1.17~)만 하드코딩돼 있던 구조를 일반화했다. 각 샘플 여행은
 * 고유 id 를 갖고, 여행계획 진입 동기화 때 로그인한 사용자 소유로 DB 에
 * 한 번 올라간 뒤에는 일반 여행과 같은 동기화(수정 저장·받아오기)로 돈다.
 * 이미 DB 에 있는 여행은 원격 값을 우선해 덮어쓰지 않는다.
 */

import {
  TRIP_ITALY,
  TRIP_ITALY_CHECKS,
  TRIP_ITALY_COST_ITEMS,
  TRIP_ITALY_DAILY_ITEMS,
  TRIP_ITALY_DAYS,
  TRIP_ITALY_SHOPS,
  TRIP_ITALY_STAYS,
  TRIP_ITALY_TRANSPORT,
  type TripCheckGroup,
  type TripCostItem,
  type TripDailyItem,
  type TripDay,
  type TripShopItem,
  type TripStay,
  type TripTransportGroup,
} from './tripItaly';
import { NOTION_SAMPLE_TRIPS } from './sampleTripsData';

export interface SampleTripInfo {
  id: string;
  emoji: string;
  name: string;
  start: string;
  end: string;
  route: string;
  overview?: string;
  color?: string;
  /** 여행 나라 ISO 코드 (v2.0.24) — 여러 나라를 도는 여행은 비워 둔다 */
  country?: string;
}

export interface SampleTripData {
  trip: SampleTripInfo;
  days: TripDay[];
  transport: TripTransportGroup[];
  stays: TripStay[];
  checks: TripCheckGroup[];
  shops: TripShopItem[];
  costItems: TripCostItem[];
  dailyItems: TripDailyItem[];
}

const ITALY_SAMPLE: SampleTripData = {
  trip: {
    id: TRIP_ITALY.id,
    emoji: TRIP_ITALY.emoji,
    name: TRIP_ITALY.name,
    start: TRIP_ITALY.start,
    end: TRIP_ITALY.end,
    route: TRIP_ITALY.route,
    overview: TRIP_ITALY.overview,
  },
  days: TRIP_ITALY_DAYS,
  transport: TRIP_ITALY_TRANSPORT,
  stays: TRIP_ITALY_STAYS,
  checks: TRIP_ITALY_CHECKS,
  shops: TRIP_ITALY_SHOPS,
  costItems: TRIP_ITALY_COST_ITEMS,
  dailyItems: TRIP_ITALY_DAILY_ITEMS,
};

export const SAMPLE_TRIPS: SampleTripData[] = [ITALY_SAMPLE, ...NOTION_SAMPLE_TRIPS];

/* 샘플 여행 나라 (v2.0.24) — 유럽처럼 여러 나라를 도는 여행은 비워 둔다 */
const SAMPLE_COUNTRY: Record<string, string> = {
  'ganghwa-2022': 'KR',
  'nhatrang-2023': 'VN',
  'anniversary-2024': 'KR',
  'tokyo-2024': 'JP',
  'australia-2024': 'AU',
  'fukuoka-2024': 'JP',
  'italy-2025': 'IT',
  'phuket-2025-11': 'TH',
  'jeju-2026-03': 'KR',
  'jeju-jungmun-2026-08': 'KR',
  'japan-2026-10': 'JP',
};
SAMPLE_TRIPS.forEach((sample) => {
  sample.trip.country = SAMPLE_COUNTRY[sample.trip.id];
});

/** 카드 색상 순환 순서 (TravelPlanView TRIP_COLORS 와 같은 키) */
export const SAMPLE_TRIP_COLORS = [
  'orange', 'teal', 'blue', 'purple', 'pink', 'green', 'navy', 'brown',
] as const;

/* 목록 표시 순서(시작일 최신순)대로 색상을 하나씩 순환 지정한다 (v1.18.76).
   사용자가 직접 고른 색은 호출 쪽에서 이 값보다 우선한다. */
[...SAMPLE_TRIPS]
  .sort((a, b) => b.trip.start.localeCompare(a.trip.start))
  .forEach((sample, index) => {
    sample.trip.color = SAMPLE_TRIP_COLORS[index % SAMPLE_TRIP_COLORS.length];
  });

const SAMPLE_BY_ID = new Map(SAMPLE_TRIPS.map((sample) => [sample.trip.id, sample]));

/** 로컬 id 또는 원격 id(`<id>@<이메일>`)로 샘플 여행 찾기 */
export function sampleTripOf(tripId: string): SampleTripData | undefined {
  const direct = SAMPLE_BY_ID.get(tripId);
  if (direct) return direct;
  const at = tripId.indexOf('@');
  return at > 0 ? SAMPLE_BY_ID.get(tripId.slice(0, at)) : undefined;
}

export function isSampleTripId(tripId: string): boolean {
  return Boolean(sampleTripOf(tripId));
}
