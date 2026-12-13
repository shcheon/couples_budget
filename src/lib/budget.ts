/**
 * 달마다 따로 정하는 예산.
 *
 * 화면은 이번 달에 정한 예산 + 이번 달 수입을 한 덩어리로 보고,
 * 그중 얼마를 썼는지 보여 준다. 예산만 기기에 저장하고(localStorage),
 * 내역은 여전히 공용 DB 에 있다. 달마다 키를 따로 둔다.
 */

const KEY_PREFIX = 'cb_budget_';

export function readBudget(month: string): number {
  try {
    const value = Math.round(Number(window.localStorage.getItem(KEY_PREFIX + month)));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function writeBudget(month: string, value: number): void {
  try {
    if (value > 0) window.localStorage.setItem(KEY_PREFIX + month, String(Math.round(value)));
    else window.localStorage.removeItem(KEY_PREFIX + month);
  } catch {
    /* 저장하지 못해도 화면은 그대로 돈다 */
  }
}
