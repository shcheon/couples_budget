import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';

interface EdgeSwipeBackProps {
  className?: string;
  /** 충분히 밀었을 때 부른다 — 목록으로 돌아가기 등 뒤로가기 동작 */
  onBack: () => void;
  children: ReactNode;
}

/** 이만큼(px) 넘게 밀면 뒤로 간다 */
const BACK_DISTANCE = 64;
/** 짧게 밀었어도 빠르게 튕기면 뒤로 간다 (px/ms) */
const BACK_VELOCITY = 0.5;

/**
 * iOS 뒤로가기 제스처처럼 화면 왼쪽 가장자리에서 오른쪽으로 밀면 뒤로 가는 껍데기.
 * 왼쪽 가장자리 띠(.edge-swipe)에서 시작한 끌기만 받으므로 시트 드래그·탭 전환·
 * 가로 스크롤 줄과 부딪히지 않고, 띠에 `touch-action: pan-y`를 걸어 세로 스크롤은
 * 브라우저가 그대로 맡는다. 미는 동안 화면이 손가락을 따라 움직이고,
 * 덜 밀면 제자리로 돌아온다.
 */
export default function EdgeSwipeBack({ className, onBack, children }: EdgeSwipeBackProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    dx: number;
    lastX: number;
    lastT: number;
    velocity: number;
    /** 세로 움직임이 먼저 커지면 스크롤로 보고 제스처를 놓는다 */
    aborted: boolean;
  } | null>(null);
  const backTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (backTimer.current !== null) window.clearTimeout(backTimer.current);
    },
    [],
  );

  const setOffset = (dx: number, animate: boolean) => {
    const root = rootRef.current;
    if (!root) return;
    root.style.transition = animate ? 'transform 0.22s ease-out' : 'none';
    root.style.transform = dx > 0 ? `translateX(${dx}px)` : '';
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (backTimer.current !== null || drag.current) return;
    // 시트·확인 창이 열려 있으면 그쪽 조작을 우선한다 (띠보다 위에 떠 있어 보통은 닿지 않는다)
    if (document.querySelector('[aria-modal="true"]')) return;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      lastX: event.clientX,
      lastT: event.timeStamp,
      velocity: 0,
      aborted: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const cur = drag.current;
    if (!cur || event.pointerId !== cur.pointerId || cur.aborted) return;
    const dt = event.timeStamp - cur.lastT;
    if (dt > 0) cur.velocity = (event.clientX - cur.lastX) / dt;
    cur.lastX = event.clientX;
    cur.lastT = event.timeStamp;
    const dx = event.clientX - cur.startX;
    const dy = event.clientY - cur.startY;
    // 세로로 먼저 움직이면 스크롤이다 — 화면을 움직이지 않고 놓는다
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
      cur.aborted = true;
      setOffset(0, true);
      return;
    }
    cur.dx = Math.max(0, dx);
    setOffset(cur.dx, false);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const cur = drag.current;
    if (!cur || event.pointerId !== cur.pointerId) return;
    drag.current = null;
    if (cur.aborted) return;
    const shouldBack = cur.dx > BACK_DISTANCE || (cur.dx > 32 && cur.velocity > BACK_VELOCITY);
    if (shouldBack) {
      // 화면 너비만큼 밀어낸 뒤 목록으로 바꾼다
      setOffset(window.innerWidth, true);
      backTimer.current = window.setTimeout(() => {
        backTimer.current = null;
        onBack();
        window.scrollTo(0, 0);
      }, 200);
    } else {
      setOffset(0, true);
    }
  };

  return (
    <div ref={rootRef} className={className}>
      <div
        className="edge-swipe"
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
      {children}
    </div>
  );
}
