import { Component, Suspense, lazy, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { useI18n, tr } from '../lib/i18n';

/**
 * 따로 받는 화면(설정·여행·일정·아기·공유)의 로딩 복구.
 *
 * 배포 직후 옛 index가 캐시돼 있으면 청크 해시가 바뀌어 import가 실패하는데,
 * 에러 경계가 없으면 그 오류가 앱 전체를 빈 화면으로 만든다.
 * 그래서 실패하면 한 번만 자동 새로고침해 새 index를 받아 오고,
 * 그래도 실패하면 새로고침 버튼이 있는 안내 카드를 보여 준다.
 */
const RELOAD_KEY = 'rb_chunk_reload';

function reloadOnce(): boolean {
  try {
    if (sessionStorage.getItem(RELOAD_KEY)) return false;
    sessionStorage.setItem(RELOAD_KEY, '1');
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      const mod = await factory();
      try {
        sessionStorage.removeItem(RELOAD_KEY);
      } catch {
        /* 무시 */
      }
      return mod;
    } catch (error) {
      if (reloadOnce()) {
        // 새로고침이 진행되는 동안 로딩 표시를 유지한다
        return new Promise<{ default: T }>(() => undefined);
      }
      throw error;
    }
  });
}

interface ViewBoundaryState {
  failed: boolean;
}

class ViewBoundary extends Component<{ children: ReactNode }, ViewBoundaryState> {
  override state: ViewBoundaryState = { failed: false };

  static getDerivedStateFromError(): ViewBoundaryState {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    // 청크 로드 실패면 한 번 자동 새로고침으로 복구 시도
    console.error('[LazyView]', error);
    reloadOnce();
  }

  override render() {
    if (this.state.failed) {
      return (
        <section className="card empty-book" aria-label={tr('화면 로딩 실패')}>
          <h2>{tr('화면을 불러오지 못했어요')}</h2>
          <p>{tr('새 버전이 배포된 직후일 수 있어요. 새로고침하면 대부분 해결돼요.')}</p>
          <button
            className="save-btn"
            type="button"
            onClick={() => {
              try {
                sessionStorage.removeItem(RELOAD_KEY);
              } catch {
                /* 무시 */
              }
              window.location.reload();
            }}
          >
            {tr('새로고침')}
          </button>
        </section>
      );
    }
    return this.props.children;
  }
}

/**
 * 로딩 중 빈 화면 대신 보여 주는 카드.
 * 청크가 금방 오면 카드가 한순간 떴다 사라져 화면이 깜빡여 보이므로,
 * 0.35초 넘게 걸릴 때만 보여 준다 (v1.18.89).
 */
function ViewLoading() {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShow(true), 350);
    return () => window.clearTimeout(timer);
  }, []);
  if (!show) return null;
  return (
    <section className="card empty-book" role="status" aria-live="polite">
      <p>{t('로딩중')}</p>
    </section>
  );
}

/** lazy 화면 공통 래퍼 — 로딩 표시 + 실패 복구 */
export default function LazyView({ children }: { children: ReactNode }) {
  return (
    <ViewBoundary>
      <Suspense fallback={<ViewLoading />}>{children}</Suspense>
    </ViewBoundary>
  );
}
