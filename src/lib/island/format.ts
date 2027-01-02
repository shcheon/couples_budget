/**
 * 봉봉 아일랜드 숫자 축약 — 4개 언어 공통 (2027-01-02 단위 통일 개편).
 *  - 1,000 미만: 쉼표 숫자 그대로 (0 · 999)
 *  - 1,000 이상 1,000,000 미만: K 단위 (1K · 2.5K · 12.3K · 100K · 999K)
 *  - 1,000,000 이상: M 단위 (1M · 1.2M · 100M)
 * 소수는 첫째 자리까지 내림(과장하지 않게)하고 `.0` 은 뗀다.
 *  - 999 → 999 · 1,000 → 1K · 2,500 → 2.5K · 100,000 → 100K · 1,000,000 → 1M
 *
 * 2027-01-02 사용자 요청: "카페 메뉴 해금에서 숫자 단위 1000넘어가면 K로 해야지", "백만 넘으면 M"
 */
import { formatNumber } from './selectors';

function trimDecimal(value: number, digits: number): string {
  const factor = 10 ** digits;
  const floored = Math.floor(value * factor) / factor;
  return String(floored).replace(/\.0+$/, '');
}

export function compactNumber(value: number): string {
  const v = Math.round(Number.isFinite(value) ? value : 0);
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    if (m >= 100) return `${sign}${Math.floor(m)}M`;
    return `${sign}${trimDecimal(m, 1)}M`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    if (k >= 100) return `${sign}${Math.floor(k)}K`;
    return `${sign}${trimDecimal(k, 1)}K`;
  }
  return formatNumber(v);
}

/** 예전 이름 — 상단 HUD · 기존 코드가 그대로 쓴다 */
export function compactResourceNumber(value: number): string {
  return compactNumber(value);
}
