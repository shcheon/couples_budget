import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * 꾹 눌러서(롱프레스) 끌어 순서 바꾸기 — 여행계획 `경비` · `일비` · `체크` 목록용. (v1.18.0)
 *
 * - 마우스 · 터치 모두 Pointer 이벤트로 받는다. 누른 채 0.4초(=`HOLD_MS`)를 넘기면 드래그 모드로 들어가고,
 *   그 전에 8px 넘게 움직이면(스크롤·탭) 롱프레스는 취소된다.
 * - 드래그가 시작되면 body 에 `.is-dnd` 를 붙이고 `touchmove` 를 막아 화면이 스크롤되지 않게 한다.
 * - 놓을 자리는 `[data-drag-list="<listId>"]` 안의 `[data-drag-key]` 줄들의 세로 가운데로 계산한다.
 * - `[data-no-drag]` 안에서 누른 경우(카드의 ✕ 삭제 등)는 끌지 않는다.
 * - 안쪽에 다른 끌기 줄(`[data-drag-key]`)이 있으면 그 줄이 맡는다 — 섹션 카드 안의 항목을 눌렀을 때 바깥 섹션이 끌리지 않는다.
 * - `handleOnly` 를 주면 그 줄 안의 `[data-drag-handle]`(손잡이)에서 시작한 눌림만 끈다 — 섹션 카드 · 분류 카드를 헤더 손잡이로 옮길 때 (v1.18.3).
 * - 놓을 자리는 `[data-drag-list="<listId>"]` 바로 아래의 `[data-drag-key]` 줄들의 세로 가운데로 계산한다(안쪽 목록 줄은 빼고).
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

export interface ReorderOptions {
  /** 이 줄 안의 `[data-drag-handle]`(손잡이)에서 시작한 눌림만 끈다 — 섹션 · 분류 카드용 */
  handleOnly?: boolean;
  /** 여러 열 격자(사진 격자 등) — 놓을 자리를 가로·세로 모두 보고 읽기 순서로 계산한다 */
  grid?: boolean;
}

export interface ReorderApi {
  /** 지금 끌고 있는 항목 키 */
  dragging: string | null;
  /** 놓을 자리로 표시된 항목 키 */
  over: string | null;
  /** 목록 한 줄에 붙일 속성 — `<li {...rowProps(listId, key, keys)}>` */
  rowProps: (listId: string, key: string, keys: string[], options?: ReorderOptions) => ReorderRowProps;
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
  const current = useRef<{ listId: string; key: string; keys: string[]; grid: boolean }>({
    listId: '',
    key: '',
    keys: [],
    grid: false,
  });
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
    /* 바로 아래 줄만 — 섹션 안의 항목 줄처럼 안쪽 목록에 속한 줄은 빼고 계산한다 */
    const rows = Array.from(container.querySelectorAll('[data-drag-key]')).filter(
      (row) => row.closest('[data-drag-list]') === container,
    );
    let at = rows.length;
    let overKey: string | null = rows.length > 0 ? rows[rows.length - 1].getAttribute('data-drag-key') : null;
    for (let i = 0; i < rows.length; i += 1) {
      const rect = rows[i].getBoundingClientRect();
      /* 격자는 읽기 순서로 — 위 줄이면 그 칸 앞, 같은 줄이면 칸 가운데보다 왼쪽일 때 그 칸 앞 */
      const before = current.current.grid
        ? event.clientY < rect.top ||
          (event.clientY < rect.bottom && event.clientX < rect.left + rect.width / 2)
        : event.clientY < rect.top + rect.height / 2;
      if (before) {
        at = i;
        overKey = rows[i].getAttribute('data-drag-key');
        break;
      }
    }
    insertAt.current = at;
    setOver(overKey);
  };

  const rowProps = (listId: string, key: string, keys: string[], options?: ReorderOptions): ReorderRowProps => ({
    'data-drag-key': key,
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      const target = event.target as HTMLElement;
      if (target.closest('[data-no-drag]')) return;
      /* 손잡이로만 끄는 줄 — 헤더의 손잡이 밖을 누르면 그냥 누른 것 */
      if (options?.handleOnly && !target.closest('[data-drag-handle]')) return;
      /* 안쪽에 끌기 줄이 있으면 그 줄이 맡는다 (섹션 안의 카드 · 분류 안의 항목) */
      const owner = target.closest('[data-drag-key]');
      if (owner && owner !== event.currentTarget) return;
      current.current = { listId, key, keys, grid: Boolean(options?.grid) };
      origin.current = { x: event.clientX, y: event.clientY };
      /* 포인터 캡처는 드래그가 시작될 때 건다 — 누르자마자 걸면 짧게 누를 때 click 이 줄(li)로 가버려
         안쪽 단추(체크 항목 토글 등)가 눌리지 않는다 (v1.18.3) */
      const row = event.currentTarget;
      const pointerId = event.pointerId;
      const beginDrag = () => {
        hold.current = null;
        active.current = true;
        insertAt.current = current.current.keys.indexOf(current.current.key);
        try {
          row.setPointerCapture(pointerId);
        } catch {
          /* 포인터 캡처를 못 해도 이벤트는 줄 위에서 계속 받는다 */
        }
        setDragging(current.current.key);
        document.addEventListener('touchmove', touchBlocker.current, { passive: false });
        document.body.classList.add('is-dnd');
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(12);
      };
      stopHold();
      /* 손잡이(점 무늬)를 잡으면 꾹 누르지 않아도 바로 끌 수 있다 —
         손잡이가 보이는 줄은 끌 수 있다는 표시이기도 하다 */
      if (target.closest('[data-drag-handle]')) beginDrag();
      else hold.current = window.setTimeout(beginDrag, HOLD_MS);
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
