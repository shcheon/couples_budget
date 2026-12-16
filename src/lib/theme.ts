import { useCallback, useEffect, useState } from 'react';

/**
 * 화면 모드 — ⚙️ 설정에서 고르는 라이트/다크.
 *
 * 기기 설정(prefers-color-scheme)은 보지 않는다. 고른 값이 없으면 늘 라이트다.
 * 고른 값은 localStorage `rb_theme` 에 남기고 `<html data-theme="light|dark">` 로 붙인다.
 * 첫 화면이 어두운 톤으로 깜빡이지 않도록 같은 키를 index.html 부트 스크립트가
 * 먼저 읽어 data-theme 을 붙인다 (그 키 이름을 바꾸면 index.html 도 같이 고친다).
 */
export type Theme = 'light' | 'dark';

export const THEME_STORE = 'rb_theme';

/** 위쪽 상태바·주소창 색 — index.html·manifest.json 의 theme-color 와 같은 값 */
const THEME_COLOR: Record<Theme, string> = {
  light: '#FCE9F5',
  dark: '#17171C',
};

/** 저장된 화면 모드 — 읽지 못하면 라이트 */
export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORE);
    if (saved === 'dark') return 'dark';
    if (saved === 'light') return 'light';
  } catch {
    /* 사생활 보호 모드 등에서 localStorage 가 막힐 수 있다 — 라이트로 둔다 */
  }
  return 'light';
}

/** <html data-theme> 과 theme-color 만 바꾼다 (저장은 setTheme 이 한다) */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLOR[theme]);
}

/** 화면 모드를 정하고 저장한다 */
export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_STORE, theme);
  } catch {
    /* 저장이 막혀도 이번 화면에는 적용한다 */
  }
  applyTheme(theme);
}

/** 화면 모드를 읽어 두고, 바꾸면 <html> 에 바로 적용한다 */
export function useTheme(): [Theme, (next: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>(readTheme);

  // 앱을 다시 그려도 저장된 값과 실제 <html> 이 어긋나지 않게 맞춘다.
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // 다른 탭에서 바꾼 값도 따라간다.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORE) return;
      const next: Theme = event.newValue === 'dark' ? 'dark' : 'light';
      setThemeState(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    saveTheme(next);
  }, []);

  return [theme, setTheme];
}
