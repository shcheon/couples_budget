/**
 * 로그인한 사람마다 개인정보처리방침·이용약관 동의를 한 번 받아 둔다.
 * (기기별 localStorage — 같은 계정으로 다시 들어오면 다시 묻지 않는다.)
 */

export const PRIVACY_URL = './privacy.html';
export const TERMS_URL = './terms.html';
/** 방침·약관이 크게 바뀌면 이 값을 올려 모두에게 다시 묻는다. */
export const CONSENT_VERSION = '2026-12-13';

const KEY = 'cb_consent_v1';

interface ConsentRecord {
  version: string;
  at: string;
}

function readAll(): Record<string, ConsentRecord> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ConsentRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** 이 사람이 지금 방침·약관에 동의한 기록이 있는지. */
export function hasConsent(email: string): boolean {
  const key = email.trim().toLowerCase();
  if (!key) return false;
  const record = readAll()[key];
  return Boolean(record && record.version === CONSENT_VERSION);
}

/** 동의를 남긴다. 저장하지 못하면 false (그때는 다음에 또 묻는다). */
export function saveConsent(email: string): boolean {
  const key = email.trim().toLowerCase();
  if (!key) return false;
  try {
    const all = readAll();
    all[key] = { version: CONSENT_VERSION, at: new Date().toISOString() };
    localStorage.setItem(KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
