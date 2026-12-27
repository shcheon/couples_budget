import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { applyTheme, readTheme } from './lib/theme';
import { applyLang, I18nProvider, readLang } from './lib/i18n';
import { watchNumSize } from './lib/numSize';
import { CurrencyProvider } from './lib/currency';
import { watchModalScrollLock } from './lib/scrollLock';

// index.html 부트 스크립트가 이미 붙였지만, 저장된 값과 <html> 이 어긋나 있으면 여기서 맞춘다.
applyTheme(readTheme());
// 언어 — index.html 부트 스크립트가 이미 붙였지만, 저장된 값과 <html lang> 이 어긋나 있으면 여기서 맞춘다.
applyLang(readLang());
// 숫자 크기 — 자동이면 창 너비가 바뀔 때 모바일 '크게'·PC '더 크게'로 따라간다.
watchNumSize();
// 팝업·시트가 열리면 바깥 화면 스크롤을 잠근다 (모든 팝업 공통).
watchModalScrollLock();

const container = document.getElementById('root');
if (!container) {
  throw new Error('#root 요소를 찾지 못했습니다.');
}

// 웹 푸시를 받으려면 서비스 워커가 있어야 한다. 없으면 조용히 넘어간다.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* 파일이 없거나 막힌 곳(일부 인앱 브라우저)에서는 그냥 둔다 */
    });
  });
}

createRoot(container).render(
  <StrictMode>
    <I18nProvider>
      <CurrencyProvider>
        <App />
      </CurrencyProvider>
    </I18nProvider>
  </StrictMode>,
);
