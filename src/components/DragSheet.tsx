import { useEffect, useRef, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react';

interface DragSheetProps extends HTMLAttributes<HTMLDivElement> {
  /** 끌어내려 닫을 때 부른다 — 배경·닫기 단추와 같은 닫기 동작 */
  onClose: () => void;
  /**
   * true면 손잡이·제목 줄뿐 아니라 화면 어디서든(단추·입력칸 제외) 아래로 쓸어 닫을 수 있다.
   * 내용이 맨 위에 있을 때 아래로 끄는 경우만 잡아서, 안쪽 스크롤과 부딪히지 않는다.
   */
  swipeDownAnywhere?: boolean;
  children: ReactNode;
}

/** 이만큼(px) 넘게 끌어내리면 닫는다 */
const CLOSE_DISTANCE = 90;
/** 짧게 끌었어도 빠르게 튕기면 닫는다 (px/ms) */
const CLOSE_VELOCITY = 0.5;
/** 이만큼(px) 넘게 움직여야 끌기로 본다 — 그 전에는 스크롤·탭에 양보한다 */
const ENGAGE_DISTANCE = 8;

interface DragState {
  pointerId: number;
  startY: number;
  dy: number;
  lastY: number;
  lastT: number;
  velocity: number;
}

/**
 * 아래에서 올라오는 시트(.sheet) 공용 껍데기 — 상단 손잡이(.grip)·제목 줄(.sheet-head)을
 * 아래로 끌면 시트가 손가락을 따라 내려가고, 일정 이상 끌면 닫히고 덜 끌면 제자리로 돌아온다.
 * 시트 안 스크롤·입력 터치와 부딪히지 않게 손잡이 영역에서 시작한 끌기만 받는다.
 * swipeDownAnywhere면 스크롤이 맨 위에 있을 때 화면 어디서든 아래로 쓸어 닫을 수 있다.
 */
export default function DragSheet({ onClose, swipeDownAnywhere, children, ...rest }: DragSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<DragState | null>(null);
  const closeTimer = useRef<number | null>(null);
  /** 끌어서 닫은 직후 따라오는 클릭(사진 고르기 등)이 실행되지 않게 막는 시각 */
  const suppressClickUntil = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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

  const finishDrag = (dy: number, velocity: number) => {
    const shouldClose = dy > CLOSE_DISTANCE || (dy > 30 && velocity > CLOSE_VELOCITY);
    if (shouldClose) {
      suppressClickUntil.current = Date.now() + 400;
      const height = sheetRef.current?.offsetHeight ?? 0;
      setOffset(height, true);
      closeTimer.current = window.setTimeout(() => onCloseRef.current(), 200);
    } else {
      setOffset(0, true);
    }
  };

  /* 아이콘(SVG) 위를 눌러도 단추로 본다 — SVG 요소는 HTMLElement 가 아니라서
     예전에는 휴지통·× 아이콘을 누르면 끌기로 잡아 클릭을 삼켰다 (v1.19.109) */
  const isInteractive = (target: EventTarget | null) =>
    target instanceof Element &&
    Boolean(target.closest('button, input, select, textarea, a, [role="button"]'));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (closeTimer.current !== null) return;
    // 터치는 아래 touch 핸들러가 맡는다 (스크롤과 가려야 해서 passive 아님으로 받음)
    if (swipeDownAnywhere && event.pointerType === 'touch') return;
    const target = event.target as HTMLElement;
    if (isInteractive(target)) return;
    // 손잡이·제목 줄에서 시작한 끌기만 — 단추·입력칸 터치는 그대로 둔다
    if (!swipeDownAnywhere && !target.closest('.grip, .sheet-head')) return;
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
    finishDrag(cur.dy, cur.velocity);
  };

  // 화면 어디서든 아래로 쓸어 닫기 — 내용이 맨 위에 있을 때만 끌기를 잡고,
  // 그 외에는 평소 스크롤이 그대로 동작하게 둔다. preventDefault가 필요해
  // React 터치 핸들러(passive) 대신 직접 non-passive로 붙인다.
  useEffect(() => {
    if (!swipeDownAnywhere) return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    let touch: (DragState & { startX: number; engaged: boolean; cancelled: boolean }) | null = null;

    const onTouchStart = (event: TouchEvent) => {
      if (closeTimer.current !== null || event.touches.length !== 1) return;
      if (isInteractive(event.target)) return;
      const t = event.touches[0];
      touch = {
        pointerId: t.identifier,
        startX: t.clientX,
        startY: t.clientY,
        dy: 0,
        lastY: t.clientY,
        lastT: event.timeStamp,
        velocity: 0,
        engaged: false,
        cancelled: false,
      };
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!touch || touch.cancelled) return;
      const t = Array.from(event.touches).find((item) => item.identifier === touch?.pointerId);
      if (!t) return;
      const dy = t.clientY - touch.startY;
      const dx = t.clientX - touch.startX;
      if (!touch.engaged) {
        // 스크롤이 내려가 있으면 스크롤에 양보, 위·옆으로 끄는 것도 양보
        if (sheet.scrollTop > 0 || dy < -ENGAGE_DISTANCE || Math.abs(dx) > Math.abs(dy)) {
          if (Math.abs(dy) > ENGAGE_DISTANCE || Math.abs(dx) > ENGAGE_DISTANCE) touch.cancelled = true;
          return;
        }
        if (dy <= ENGAGE_DISTANCE) return;
        touch.engaged = true;
      }
      event.preventDefault();
      const dt = event.timeStamp - touch.lastT;
      if (dt > 0) touch.velocity = (t.clientY - touch.lastY) / dt;
      touch.lastY = t.clientY;
      touch.lastT = event.timeStamp;
      touch.dy = Math.max(0, dy);
      setOffset(touch.dy, false);
    };

    const onTouchEnd = () => {
      if (!touch) return;
      const cur = touch;
      touch = null;
      if (cur.engaged) finishDrag(cur.dy, cur.velocity);
    };

    sheet.addEventListener('touchstart', onTouchStart, { passive: true });
    sheet.addEventListener('touchmove', onTouchMove, { passive: false });
    sheet.addEventListener('touchend', onTouchEnd);
    sheet.addEventListener('touchcancel', onTouchEnd);
    return () => {
      sheet.removeEventListener('touchstart', onTouchStart);
      sheet.removeEventListener('touchmove', onTouchMove);
      sheet.removeEventListener('touchend', onTouchEnd);
      sheet.removeEventListener('touchcancel', onTouchEnd);
    };
    // setOffset·finishDrag는 ref만 읽어 매번 같으므로 한 번만 붙인다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swipeDownAnywhere]);

  return (
    <div
      {...rest}
      ref={sheetRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={(event) => {
        if (Date.now() < suppressClickUntil.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      {children}
    </div>
  );
}
