/** Gemini API 키 — 이 기기 localStorage 에만 저장한다 (서버로 보내지 않음) */
const GEMINI_KEY = 'rb_gemini_api_key';

export function readGeminiKey(): string {
  try {
    return window.localStorage.getItem(GEMINI_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(key: string): void {
  try {
    window.localStorage.setItem(GEMINI_KEY, key.trim());
  } catch {
    /* 저장 실패 시 무시 */
  }
}

export function clearGeminiKey(): void {
  try {
    window.localStorage.removeItem(GEMINI_KEY);
  } catch {
    /* 무시 */
  }
}
