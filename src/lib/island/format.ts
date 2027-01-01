/**
 * 봉봉 아일랜드 상단 HUD 숫자 축약 — 4개 언어 공통.
 *  - 100,000 미만: 쉼표 숫자 그대로 (9,999 · 99,999)
 *  - 100,000 이상 1,000,000 미만: K 단위 내림 (100K · 125K · 999K)
 *  - 1,000,000 이상: M 단위 (1M · 1.2M) — 소수 첫째 자리까지, .0 은 버림
 * 2027-01-01 사용자 요청: "자원은 100,000이 넘어가면 K를 붙혀서 10K(→10K 단위)로 단위 바꿔주면 돼"
 */
import { formatNumber } from './selectors';

export function compactResourceNumber(value: number): string {
  const v = Math.round(Number.isFinite(value) ? value : 0);
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    if (m >= 100) return `${sign}${Math.floor(m)}M`;
    const text = String(Math.floor(m * 10) / 10);
    return `${sign}${text.replace(/\.0$/, '')}M`;
  }
  if (abs >= 100_000) return `${sign}${Math.floor(abs / 1000)}K`;
  return formatNumber(v);
}
