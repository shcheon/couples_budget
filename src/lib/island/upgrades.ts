/** 강화 효과 배율 — 일꾼 속도 외 가게·마케팅·배 운송 강화 (레벨은 GatherState에 저장) */
import type { GatherState } from './types';

/**
 * 강화 종류 — 채취 강화(도구)는 2027-01-01 부터 자원 6종별 `resourceLv` 로 따로 오른다
 * ('채취강화는 자원별로 할 수 있게 해줘' — `resourceLevel` · `upgradeResourceGather` in gather.ts).
 * 2027-01-02 — 모든 강화 상한 Lv.5 → Lv.100 (MAX_GATHER_LEVEL 과 같은 값).
 */
export type UpgradeKey = 'carry' | 'workerSpeed' | 'shopSpeed' | 'shopRevenue' | 'marketing' | 'boat';

export const UPGRADE_LEVEL_MAX = 100;

export const UPGRADE_FIELD: Record<UpgradeKey, 'carryLv'|'workerSpeedLv'|'shopSpeedLv'|'shopRevenueLv'|'marketingLv'|'boatLv'> = {
  carry: 'carryLv', workerSpeed: 'workerSpeedLv',
  shopSpeed: 'shopSpeedLv', shopRevenue: 'shopRevenueLv', marketing: 'marketingLv', boat: 'boatLv',
};

export function upgradeLevel(g: GatherState, which: UpgradeKey): number {
  return Math.min(UPGRADE_LEVEL_MAX, Math.max(1, Math.round(g[UPGRADE_FIELD[which]] ?? 1)));
}
/** 가게 처리시간 배율 (강화할수록 짧아짐) — 99 레벨에서도 0 이하로 떨어지지 않게 하한 0.3 */
export function shopSpeedMult(g: GatherState): number { return Math.max(0.3, 1 - 0.08 * (upgradeLevel(g, 'shopSpeed') - 1)); }
/** 가게 수익 배율 — 과도한 폭주를 막게 상한 2.0 */
export function shopRevenueMult(g: GatherState): number { return Math.min(2, 1 + 0.1 * (upgradeLevel(g, 'shopRevenue') - 1)); }
/** 마케팅 캠페인 효과 배율 (유입 증가분에 곱함) — 상한 3.0 */
export function marketingEffectMult(g: GatherState): number { return Math.min(3, 1 + 0.25 * (upgradeLevel(g, 'marketing') - 1)); }
/** 배 운송 인원 배율 — 상한 3.0 */
export function boatTransportMult(g: GatherState): number { return Math.min(3, 1 + 0.15 * (upgradeLevel(g, 'boat') - 1)); }
