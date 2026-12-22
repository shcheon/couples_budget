/** Gemini API 키와 모델 — 이 기기 localStorage 에만 저장한다 (서버로 보내지 않음) */
const GEMINI_KEY = 'rb_gemini_api_key';
const GEMINI_MODEL_KEY = 'rb_gemini_model';

export interface GeminiModelOption {
  id: string;
  label: string;
  note: string;
  /** 모델마다 지원하는 가장 낮은 thinking 단계 (REST enum) */
  thinkingLevel: 'MINIMAL' | 'LOW';
}

/*
 * 고를 수 있는 모델 목록. 기본값은 gemini-2.5-flash 의 공식 교체 모델이다
 * (2.5 Flash 는 신규 사용자에게 404 "no longer available to new users").
 * thinking 단계는 모델마다 달라서(3.8 Flash 는 minimal 미지원) 함께 적어 둔다.
 */
export const GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite (기본)',
    note: '가장 빠르고 저렴해요',
    thinkingLevel: 'MINIMAL',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    note: '답 품질이 더 좋아요',
    thinkingLevel: 'LOW',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    note: '속도와 품질의 중간이에요',
    thinkingLevel: 'MINIMAL',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    note: '가볍고 저렴해요',
    thinkingLevel: 'MINIMAL',
  },
];

export const DEFAULT_GEMINI_MODEL = GEMINI_MODELS[0];

export function readGeminiModel(): GeminiModelOption {
  try {
    const saved = window.localStorage.getItem(GEMINI_MODEL_KEY) ?? '';
    return GEMINI_MODELS.find((model) => model.id === saved) ?? DEFAULT_GEMINI_MODEL;
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export function saveGeminiModel(id: string): void {
  try {
    if (GEMINI_MODELS.some((model) => model.id === id)) {
      window.localStorage.setItem(GEMINI_MODEL_KEY, id);
    }
  } catch {
    /* 저장 실패 시 무시 */
  }
}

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
