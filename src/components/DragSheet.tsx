import { useEffect, useRef, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react';

interface DragSheetProps extends HTMLAttributes<HTMLDivElement> {
  /** 끌어내려 닫을 때 부른다 — 배경·닫기 단추와 같은 닫기 동작 */
  onClose: () => void;
  children: ReactNode;
}

/** 이만큼(px) 넘게 끌어내리면 닫는다 */
const CLOSE_DISTANCE = 90;
/** 짧게 끌었어도 빠르게 튕기면 닫는다 (px/ms) */
const CLOSE_VELOCITY = 0.5;

/**
 * 아래에서 올라오는 시트(.sheet) 공용 껍데기 — 상단 손잡이(.grip)·제목 줄(.sheet-head)을
 * 아래로 끌면 시트가 손가락을 따라 내려가고, 일정 이상 끌면 닫히고 덜 끌면 제자리로 돌아온다.
 * 시트 안 스크롤·입력 터치와 부딪히지 않게 손잡이 영역에서 시작한 끌기만 받는다.
 */
export default function DragSheet({ onClose, children, ...rest }: DragSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ pointerId: number; startY: number; dy: number; lastY: number; lastT: number; velocity: number } | null>(null);
  const closeTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const setOffset = (dy: number, animate: boolean) => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transition = animate ? 'transform 0.22s ease-out' : 'none';
    sheet.style.transform = dy > 0 ? `translateY(${dy}px)` : '';
    const backdrop = sheet.parentElement?.querySelector<HTMLElement>(':scope > .backdrop');
    if (backdrop) {
      backdrop.style.transition = animate ? 'opacity 0.22s ease-out' : 'none';
      backdrop.style.opacity = dy > 0 ? String(Math.max(0, 1 - dy / 320)) : '';
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (closeTimer.current !== null) return;
    const target = event.target as HTMLElement;
    // 손잡이·제목 줄에서 시작한 끌기만 — 단추·입력칸 터치는 그대로 둔다
    if (!target.closest('.grip, .sheet-head')) return;
    if (target.closest('button, input, select, textarea, a, [role="button"]')) return;
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      dy: 0,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
    };
    sheetRef.current?.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const cur = drag.current;
    if (!cur || event.pointerId !== cur.pointerId) return;
    const dt = event.timeStamp - cur.lastT;
    if (dt > 0) cur.velocity = (event.clientY - cur.lastY) / dt;
    cur.lastY = event.clientY;
    cur.lastT = event.timeStamp;
    cur.dy = Math.max(0, event.clientY - cur.startY);
    setOffset(cur.dy, false);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const cur = drag.current;
    if (!cur || event.pointerId !== cur.pointerId) return;
    drag.current = null;
    const shouldClose = cur.dy > CLOSE_DISTANCE || (cur.dy > 30 && cur.velocity > CLOSE_VELOCITY);
    if (shouldClose) {
      const height = sheetRef.current?.offsetHeight ?? 0;
      setOffset(height, true);
      closeTimer.current = window.setTimeout(onClose, 200);
    } else {
      setOffset(0, true);
    }
  };

  return (
    <div
      {...rest}
      ref={sheetRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {children}
    </div>
  );
}
