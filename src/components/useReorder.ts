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
 * - 손잡이 아이콘은 없다 — 모든 영역에서 꾹 눌러 끈다. 섹션 · 분류 카드는 항목 줄 밖(헤더 등)을 꾹 누르면 끌린다.
 * - 끄는 줄은 손가락을 따라 움직이고 다른 줄은 밀려나며 자리를 비운다(애니메이션).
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
  /* follow 애니메이션 — 끌기 시작할 때의 줄 위치를 기준으로 계산한다.
     transform 으로 밀린 뒤의 위치로 계산하면 놓을 자리가 흔들린다. */
  const followRows = useRef<{ el: HTMLElement; left: number; top: number; width: number; height: number }[]>([]);
  const followFrom = useRef(-1);

  const clearFollow = () => {
    for (const { el } of followRows.current) {
      el.style.transform = '';
      el.style.transition = '';
      el.style.willChange = '';
      el.style.zIndex = '';
    }
    followRows.current = [];
    followFrom.current = -1;
  };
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
    clearFollow();
    unlockScroll();
    setDragging(null);
    setOver(null);
  }, []);

  useEffect(
    () => () => {
      stopHold();
      clearFollow();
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
    if (followRows.current.length > 0 && followFrom.current >= 0) {
      const rows = followRows.current;
      const from = followFrom.current;
      const dx = event.clientX - origin.current.x;
      const dy = event.clientY - origin.current.y;
      /* 끄는 줄은 손가락을 그대로 따라간다 */
      rows[from].el.style.transform = current.current.grid
        ? `translate(${dx}px, ${dy}px) scale(1.03)`
        : `translateY(${dy}px) scale(1.01)`;
      let at = rows.length;
      for (let i = 0; i < rows.length; i += 1) {
        const rect = rows[i];
        const before = current.current.grid
          ? event.clientY < rect.top ||
            (event.clientY < rect.top + rect.height && event.clientX < rect.left + rect.width / 2)
          : event.clientY < rect.top + rect.height / 2;
        if (before) {
          at = i;
          break;
        }
      }
      insertAt.current = at;
      setOver(at < rows.length ? current.current.keys[at] : current.current.keys[rows.length - 1]);
      /* 놓을 자리만큼 다른 줄이 밀려나며 빈자리를 보여 준다 */
      if (current.current.grid) {
        /* 격자는 미리보기 순서의 칸 자리로 옮긴다 */
        const preview = rows.map((_, i) => i);
        preview.splice(from, 1);
        const to = at > from ? at - 1 : at;
        preview.splice(Math.max(0, Math.min(to, preview.length)), 0, from);
        preview.forEach((rowIndex, slot) => {
          if (rowIndex === from) return;
          const shiftX = rows[slot].left - rows[rowIndex].left;
          const shiftY = rows[slot].top - rows[rowIndex].top;
          rows[rowIndex].el.style.transform =
            shiftX || shiftY ? `translate(${shiftX}px, ${shiftY}px)` : '';
        });
      } else {
        const gap =
          from + 1 < rows.length
            ? rows[from + 1].top - (rows[from].top + rows[from].height)
            : from > 0
              ? rows[from].top - (rows[from - 1].top + rows[from - 1].height)
              : 0;
        const dragHeight = rows[from].height + Math.max(0, gap);
        rows.forEach(({ el }, i) => {
          if (i === from) return;
          const shift =
            at > from && i > from && i < at
              ? -dragHeight
              : at < from && i >= at && i < from
                ? dragHeight
                : 0;
          el.style.transform = shift ? `translateY(${shift}px)` : '';
        });
      }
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
        /* 애니메이션 준비 — 시작 위치를 잡아 두고, 다른 줄은 부드럽게 밀리게 한다 */
        const container = document.querySelector(`[data-drag-list="${current.current.listId}"]`);
        if (container) {
          const rowEls = Array.from(container.querySelectorAll('[data-drag-key]')).filter(
            (el) => el.closest('[data-drag-list]') === container,
          ) as HTMLElement[];
          followRows.current = rowEls.map((el) => {
            const rect = el.getBoundingClientRect();
            return { el, left: rect.left, top: rect.top, width: rect.width, height: rect.height };
          });
          followFrom.current = rowEls.indexOf(row);
          const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          followRows.current.forEach(({ el }, i) => {
            el.style.willChange = 'transform';
            el.style.transition = i === followFrom.current || reduced ? 'none' : 'transform 180ms ease';
            if (i === followFrom.current) el.style.zIndex = '5';
          });
        }
        setDragging(current.current.key);
        document.addEventListener('touchmove', touchBlocker.current, { passive: false });
        document.body.classList.add('is-dnd');
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(12);
      };
      stopHold();
      hold.current = window.setTimeout(beginDrag, HOLD_MS);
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
