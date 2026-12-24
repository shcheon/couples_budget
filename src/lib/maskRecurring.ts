import { useCallback, useEffect, useState } from 'react';

/**
 * 재무결산 금액 가리기 — 재무결산 머리 오른쪽 눈 단추로 켜고 끈다.
 *
 * 켜면 재무결산 화면의 금액이 별표(***)로 보이고, 카드 영역을 누르면 그 카드의
 * 숫자가 보인다. 고른 값은 localStorage `rb_mask_recurring` 에 남는다(기본 꺼짐).
 * 계정·DB에는 저장하지 않는다 — 이 기기에서만 가리는 표시 옵션이다.
 */
export const MASK_RECURRING_STORE = 'rb_mask_recurring';
const MASK_EVENT = 'rb-mask-recurring';

/** 저장된 옵션 — 읽지 못하면 꺼짐 */
export function readMaskRecurring(): boolean {
  try {
    return localStorage.getItem(MASK_RECURRING_STORE) === '1';
  } catch {
    /* 사생활 보호 모드 등에서 localStorage 가 막힐 수 있다 — 꺼짐으로 둔다 */
    return false;
  }
}

/** 옵션을 정하고 저장한다 */
export function saveMaskRecurring(on: boolean): void {
  try {
    localStorage.setItem(MASK_RECURRING_STORE, on ? '1' : '0');
  } catch {
    /* 저장이 막혀도 이번 화면에는 적용한다 */
  }
  window.dispatchEvent(new CustomEvent<boolean>(MASK_EVENT, { detail: on }));
}

/** 옵션을 읽어 두고, 바꾸면 저장한다 (같은 화면·다른 탭 변경도 따라간다) */
export function useMaskRecurring(): [boolean, (next: boolean) => void] {
  const [on, setOnState] = useState<boolean>(readMaskRecurring);

  useEffect(() => {
    const onEvent = (event: Event) => {
      setOnState((event as CustomEvent<boolean>).detail);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== MASK_RECURRING_STORE) return;
      setOnState(event.newValue === '1');
    };
    window.addEventListener(MASK_EVENT, onEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MASK_EVENT, onEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setOn = useCallback((next: boolean) => {
    setOnState(next);
    saveMaskRecurring(next);
  }, []);

  return [on, setOn];
}
