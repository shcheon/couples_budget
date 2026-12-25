import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { en } from './i18n/en';
import { ja } from './i18n/ja';
import { zh } from './i18n/zh';

/**
 * 앱 다국어(i18n) — 한국어 · English · 日本語 · 简体中文 네 언어만 지원한다.
 *
 * - 고른 언어는 localStorage `rb_lang` 에 남기고, `<html lang>` 도 맞춘다 (zh 는 zh-Hans).
 * - 번역 키는 한국어 원문 그대로다. `en`·`ja`·`zh` 사전에 없으면 한국어 원문을 그대로 보여 준다.
 *   그래서 아직 번역하지 않은 문구가 있어도 빈칸이 되지 않고, 화면이 깨지지 않는다.
 * - 외부 라이브러리 없이 이 모듈 하나와 언어별 사전 세 개로만 돈다.
 * - `{이름}` 자리표시자는 `t('... {name} ...', { name })` 로 채운다.
 */
export type Lang = 'ko' | 'en' | 'ja' | 'zh';

export const LANG_STORE = 'rb_lang';
export const DEFAULT_LANG: Lang = 'ko';

/** 설정 언어 팝업에 보여 주는 네 언어 — 각 언어를 그 언어로 적는다 */
export const LANG_OPTIONS: { code: Lang; label: string; sub: string }[] = [
  { code: 'ko', label: '한국어', sub: 'Korean' },
  { code: 'en', label: 'English', sub: 'English' },
  { code: 'ja', label: '日本語', sub: 'Japanese' },
  { code: 'zh', label: '简体中文', sub: 'Chinese (Simplified)' },
];

/** `<html lang>` 값 — 중국어 간체는 zh-Hans */
export const HTML_LANG: Record<Lang, string> = {
  ko: 'ko',
  en: 'en',
  ja: 'ja',
  zh: 'zh-Hans',
};

export type Dict = Record<string, string>;

/** ko 는 키가 곧 원문이라 빈 사전이다 (원문을 그대로 쓴다) */
const DICTS: Record<Lang, Dict> = { ko: {}, en, ja, zh };

export type TransParams = Record<string, string | number>;

export function isLang(value: unknown): value is Lang {
  return value === 'ko' || value === 'en' || value === 'ja' || value === 'zh';
}

/** 저장된 언어 — 없거나 읽지 못하면 한국어 */
export function readLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_STORE);
    if (isLang(saved)) return saved;
  } catch {
    /* 사생활 보호 모드 등에서 localStorage 가 막힐 수 있다 — 한국어로 둔다 */
  }
  return DEFAULT_LANG;
}

/** 모듈 전역의 현재 언어 — 훅 밖(포맷 함수·이벤트 콜백)에서 `tr()` 로 쓸 때 본다 */
let currentLang: Lang | null = null;

export function getLang(): Lang {
  if (currentLang === null) currentLang = readLang();
  return currentLang;
}

/** `<html lang="...">` 와 `data-lang` 을 맞춘다 (저장은 saveLang 이 한다) */
export function applyLang(lang: Lang): void {
  currentLang = lang;
  const root = document.documentElement;
  root.setAttribute('lang', HTML_LANG[lang]);
  root.setAttribute('data-lang', lang);
}

/** 언어를 정하고 저장한다 */
export function saveLang(lang: Lang): void {
  currentLang = lang;
  try {
    localStorage.setItem(LANG_STORE, lang);
  } catch {
    /* 저장이 막혀도 이번 화면에는 적용한다 */
  }
  applyLang(lang);
}

/** 언어·자리표시자를 넣어 번역문을 만든다. 사전에 없으면 한국어 원문. */
export function translate(lang: Lang, key: string, params?: TransParams): string {
  let text = lang === DEFAULT_LANG ? key : (DICTS[lang][key] ?? key);
  if (params) {
    for (const name of Object.keys(params)) {
      text = text.split(`{${name}}`).join(String(params[name]));
    }
  }
  return text;
}

/** 훅 밖에서 쓰는 번역 — 지금 고른 언어로 번역한다 (App 이 언어가 바뀔 때 다시 그리므로 함께 갱신된다) */
export function tr(key: string, params?: TransParams): string {
  return translate(getLang(), key, params);
}

export interface I18nValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  t: (key: string, params?: TransParams) => string;
}

const I18nContext = createContext<I18nValue>({
  lang: DEFAULT_LANG,
  setLang: () => undefined,
  t: (key, params) => translate(DEFAULT_LANG, key, params),
});

/** 앱 전체를 감싸는 언어 안내자 — 언어를 바꾸면 아래 화면이 모두 다시 그려진다 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = readLang();
    currentLang = saved;
    return saved;
  });

  // 앱을 다시 그려도 저장된 값과 실제 <html lang> 이 어긋나지 않게 맞춘다.
  useEffect(() => {
    applyLang(lang);
  }, [lang]);

  // 다른 탭에서 바꾼 언어도 따라간다.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LANG_STORE) return;
      setLangState(isLang(event.newValue) ? event.newValue : DEFAULT_LANG);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    saveLang(next);
  }, []);

  const t = useCallback((key: string, params?: TransParams) => translate(lang, key, params), [lang]);

  const value = useMemo<I18nValue>(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** 컴포넌트에서 언어·언어 바꾸기·번역 함수를 꺼낸다 */
export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
