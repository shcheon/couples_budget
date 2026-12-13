import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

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
    <App />
  </StrictMode>,
);
