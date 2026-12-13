/**
 * 처음 로그인한 사람에게 한 번만 보여 주는 사용 안내(툴팁).
 * 계정(이메일)마다 이 기기의 localStorage 에 봤는지를 남긴다.
 */

const KEY = 'cb_onboarded_v1';

function readAll(): Record<string, string> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function hasOnboarded(email: string): boolean {
  const key = email.trim().toLowerCase();
  if (!key) return true;
  return Boolean(readAll()[key]);
}

export function saveOnboarded(email: string): void {
  const key = email.trim().toLowerCase();
  if (!key) return;
  try {
    const all = readAll();
    all[key] = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* 저장 못 하면 다음에 한 번 더 보여 준다 */
  }
}
