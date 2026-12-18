import { useEffect, useRef, useState } from 'react';

/** 위에서 아래로 당겨 새로고침 — 맨 위에서 당기면 안내가 뜨고, 충분히 당기고 놓으면 새로고침한다 (v1.18.50) */
export default function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    const THRESHOLD = 72;
    const onStart = (event: TouchEvent) => {
      if (window.scrollY > 0 || refreshing) return;
      startY.current = event.touches[0]?.clientY ?? null;
    };
    const onMove = (event: TouchEvent) => {
      if (startY.current === null || refreshing) return;
      const dy = (event.touches[0]?.clientY ?? startY.current) - startY.current;
      if (dy <= 0) {
        pullRef.current = 0;
        setPull(0);
        return;
      }
      if (window.scrollY > 0) return;
      event.preventDefault();
      const next = Math.min(110, dy * 0.55);
      pullRef.current = next;
      setPull(next);
    };
    const onEnd = () => {
      if (startY.current === null) return;
      startY.current = null;
      if (pullRef.current >= THRESHOLD && !refreshing) {
        setRefreshing(true);
        setPull(THRESHOLD);
        window.setTimeout(() => window.location.reload(), 250);
      } else {
        pullRef.current = 0;
        setPull(0);
      }
    };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, [refreshing]);

  if (pull <= 0 && !refreshing) return null;
  const ready = pull >= 72;
  return (
    <div
      className={`ptr${refreshing ? ' is-refreshing' : ''}`}
      style={{ transform: `translate(-50%, ${pull - 52}px)` }}
      role="status"
      aria-live="polite"
    >
      <span className="ptr-spinner" aria-hidden="true" />
      {refreshing ? '새로고침 중…' : ready ? '놓으면 새로고침' : '당겨서 새로고침'}
    </div>
  );
}
