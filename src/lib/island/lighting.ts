/**
 * 봉봉 아일랜드 Phase 5 — 시간대별 조명 (GDD §2-1 확정 · Phase 5 구간).
 *
 * 하루를 다섯 시간대로 나눠 지금 시각의 조명을 정한다. 시계가 흐르다 시간대 경계를
 * 넘으면 `IslandView` 가 `time.lighting` 을 새 시간대로 바꿔 저장하고, 캔버스는 그 조명을
 * 부드럽게 섞어 그린다.
 *
 *  - 아침  06:00~08:50 (360 ~ 539)   복숭아빛
 *  - 낮    09:00~16:50 (540 ~ 1019)  맑은 하늘
 *  - 저녁  17:00~19:50 (1020 ~ 1199) 노을 + 점등
 *  - 심야  20:00~23:50 (1200 ~ 1439) 별밤
 *  - 새벽  00:00~01:50 (1440 ~ 1550) 은하수 하늘 (02:00 은 하루 끝)
 *
 * 시각(`minute`)은 자정 기준 분이지만 하루가 06:00 → 02:00 로 이어지므로 00:00~02:00 은
 * 1440 ~ 1560 의 값으로 둔다 (clock.ts 의 `DAY_START_MINUTE` · `DAY_END_MINUTE`).
 */
import type { Lighting, LightingOverride } from './types';

export const LIGHTING_BANDS: Lighting[] = ['morning', 'day', 'evening', 'night', 'dawn'];

/** 시간대 이름 i18n 키 */
export const BAND_LABEL_KEYS: Record<Lighting, string> = {
  morning: '아침',
  day: '낮',
  evening: '저녁',
  night: '심야',
  dawn: '새벽',
};

/** 시간대 경계 (분) — 이 값부터 다음 시간대 */
export const BAND_STARTS = {
  morning: 6 * 60, // 06:00
  day: 9 * 60, // 09:00
  evening: 17 * 60, // 17:00
  night: 20 * 60, // 20:00
  dawn: 24 * 60, // 00:00 (다음 날)
} as const;

export function isLightingBand(value: unknown): value is Lighting {
  return value === 'morning' || value === 'day' || value === 'evening' || value === 'night' || value === 'dawn';
}

export function isLightingOverride(value: unknown): value is LightingOverride {
  return value === 'day' || value === 'evening';
}

/** 시각(분) → 시간대 조명 */
export function bandForMinute(minute: number): Lighting {
  const m = Math.max(BAND_STARTS.morning, Math.floor(minute));
  if (m < BAND_STARTS.day) return 'morning';
  if (m < BAND_STARTS.evening) return 'day';
  if (m < BAND_STARTS.night) return 'evening';
  if (m < BAND_STARTS.dawn) return 'night';
  return 'dawn';
}

/** 지금 보일 조명 — 미리보기 오버라이드가 있으면 그것, 없으면 시각의 시간대 */
export function effectiveLighting(minute: number, override: LightingOverride | null): Lighting {
  return override ?? bandForMinute(minute);
}
