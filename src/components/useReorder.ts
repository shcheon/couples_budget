import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * 꾹 눌러서(롱프레스) 끌어 순서 바꾸기 — 여행계획 `경비` · `일비` · `체크` 목록용. (v1.18.0)
 *
 * - 마우스 · 터치 모두 Pointer 이벤트로 받는다. 누른 채 0.4초(=`HOLD_MS`)를 넘기면 드래그 모드로 들어가고,
 *   그 전에 8px 넘게 움직이면(스크롤·탭) 롱프레스는 취소된다.
 * - 드래그가 시작되면 body 에 `.is-dnd` 를 붙이고 `touchmove` 를 막아 화면이 스크롤되지 않게 한다.
 * - 놓을 자리는 `[data-drag-list="<listId>"]` 안의 `[data-drag-key]` 줄들의 세로 가운데로 계산한다.
 * - `[data-no-drag]` 안에서 누른 경우(카드의 ✕ 삭제 등)는 끌지 않는다.
 * - 드래그가 끝난 직후의 click 은 한 번 삼켜서 수정 팝업이 같이 열리지 않게 한다.
 * - 분류 헤더를 꾹 눌러 삭제하는 `rb_trip_check_groups` 쪽 롱프레스와는 대상이 다르다(헤더 vs 항목 줄).
 */

const HOLD_MS = 400;
const MOVE_TOLERANCE = 8;

export interface ReorderRowProps {
  'data-drag-key': string;
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  onClickCapture: (event: ReactMouseEvent<HTMLElement>) => void;
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
}

export interface ReorderApi {
  /** 지금 끌고 있는 항목 키 */
  dragging: string | null;
  /** 놓을 자리로 표시된 항목 키 */
  over: string | null;
  /** 목록 한 줄에 붙일 속성 — `<li {...rowProps(listId, key, keys)}>` */
  rowProps: (listId: string, key: string, keys: string[]) => ReorderRowProps;
  /** 끌고 있는 줄 · 놓을 자리 줄의 클래스(`is-dragging` · `is-over`) */
  rowClass: (key: string) => string;
  /** 드래그 중인지 — 다른 클릭 처리를 막을 때 쓴다 */
  isDragging: boolean;
}

export default function useReorder(onReorder: (listId: string, next: string[]) => void): ReorderApi {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const hold = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const current = useRef<{ listId: string; key: string; keys: string[] }>({ listId: '', key: '', keys: [] });
  const insertAt = useRef(-1);
  const active = useRef(false);
  const blockClickUntil = useRef(0);
  const touchBlocker = useRef((event: TouchEvent) => {
    if (active.current) event.preventDefault();
  });

  const stopHold = () => {
    if (hold.current !== null) {
      window.clearTimeout(hold.current);
      hold.current = null;
    }
  };

  const unlockScroll = () => {
    document.removeEventListener('touchmove', touchBlocker.current);
    document.body.classList.remove('is-dnd');
  };

  const reset = useCallback(() => {
    active.current = false;
    stopHold();
    insertAt.current = -1;
    unlockScroll();
    setDragging(null);
    setOver(null);
  }, []);

  useEffect(
    () => () => {
      stopHold();
      unlockScroll();
    },
    [],
  );

  const finish = useCallback(() => {
    if (active.current && insertAt.current >= 0) {
      const { listId, key, keys } = current.current;
      const from = keys.indexOf(key);
      if (from >= 0) {
        const next = [...keys];
        next.splice(from, 1);
        const to = insertAt.current > from ? insertAt.current - 1 : insertAt.current;
        next.splice(Math.max(0, Math.min(to, next.length)), 0, key);
        if (next.join('|') !== keys.join('|')) onReorder(listId, next);
      }
      blockClickUntil.current = Date.now() + 500;
    }
    reset();
  }, [onReorder, reset]);

  const move = (event: ReactPointerEvent<HTMLElement>) => {
    if (!active.current) {
      const moved =
        Math.abs(event.clientX - origin.current.x) > MOVE_TOLERANCE ||
        Math.abs(event.clientY - origin.current.y) > MOVE_TOLERANCE;
      if (moved) stopHold();
      return;
    }
    const container = document.querySelector(`[data-drag-list="${current.current.listId}"]`);
    if (!container) return;
    const rows = Array.from(container.querySelectorAll('[data-drag-key]'));
    let at = rows.length;
    let overKey: string | null = rows.length > 0 ? rows[rows.length - 1].getAttribute('data-drag-key') : null;
    for (let i = 0; i < rows.length; i += 1) {
      const rect = rows[i].getBoundingClientRect();
      if (event.clientY < rect.top + rect.height / 2) {
        at = i;
        overKey = rows[i].getAttribute('data-drag-key');
        break;
      }
    }
    insertAt.current = at;
    setOver(overKey);
  };

  const rowProps = (listId: string, key: string, keys: string[]): ReorderRowProps => ({
    'data-drag-key': key,
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      if ((event.target as HTMLElement).closest('[data-no-drag]')) return;
      current.current = { listId, key, keys };
      origin.current = { x: event.clientX, y: event.clientY };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* 포인터 캡처를 못 해도 이벤트는 줄 위에서 계속 받는다 */
      }
      stopHold();
      hold.current = window.setTimeout(() => {
        hold.current = null;
        active.current = true;
        insertAt.current = current.current.keys.indexOf(current.current.key);
        setDragging(current.current.key);
        document.addEventListener('touchmove', touchBlocker.current, { passive: false });
        document.body.classList.add('is-dnd');
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(12);
      }, HOLD_MS);
    },
    onPointerMove: move,
    onPointerUp: () => finish(),
    onPointerCancel: () => finish(),
    onClickCapture: (event) => {
      if (Date.now() < blockClickUntil.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    onContextMenu: (event) => {
      if (active.current) event.preventDefault();
    },
  });

  const rowClass = (key: string) => {
    if (dragging === key) return 'is-dragging';
    if (dragging && over === key) return 'is-over';
    return '';
  };

  return { dragging, over, rowProps, rowClass, isDragging: Boolean(dragging) };
}
