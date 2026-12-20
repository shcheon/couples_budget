import { useCallback, useEffect, useState } from 'react';

/**
 * 숫자 폰트 크기 — ⚙️ 설정에서 고르는 표시 숫자 크기 단계.
 *
 * v1.19.50 에서 모든 화면 표시 숫자를 11.5px(--num-size)로 통일했고,
 * 그 크기를 '보통'으로 두고 단계별로 조절한다. 고른 값은 localStorage
 * `rb_num_size` 에 남기고 <html> 의 --num-size 변수로 바로 적용한다.
 * 계정·DB에는 저장하지 않는다 — 이 기기에서만 쓰는 표시 옵션이다.
 */
export type NumSize = 'small' | 'normal' | 'large' | 'xlarge';

export const NUM_SIZE_STORE = 'rb_num_size';

/** 단계별 크기(px)와 이름 — 보통이 기존 11.5px */
export const NUM_SIZES: { key: NumSize; label: string; px: number }[] = [
  { key: 'small', label: '작게', px: 10.5 },
  { key: 'normal', label: '보통', px: 11.5 },
  { key: 'large', label: '크게', px: 13 },
  { key: 'xlarge', label: '더 크게', px: 14.5 },
];

function isNumSize(value: string | null): value is NumSize {
  return NUM_SIZES.some((size) => size.key === value);
}

/** 저장된 단계 — 읽지 못하면 보통 */
export function readNumSize(): NumSize {
  try {
    const saved = localStorage.getItem(NUM_SIZE_STORE);
    if (isNumSize(saved)) return saved;
  } catch {
    /* 사생활 보호 모드 등에서 localStorage 가 막힐 수 있다 — 보통으로 둔다 */
  }
  return 'normal';
}

/** --num-size 변수만 바꾼다 (저장은 saveNumSize 가 한다) */
export function applyNumSize(size: NumSize): void {
  const px = NUM_SIZES.find((item) => item.key === size)?.px ?? 11.5;
  document.documentElement.style.setProperty('--num-size', `${px}px`);
}

/** 단계를 정하고 저장한다 */
export function saveNumSize(size: NumSize): void {
  try {
    localStorage.setItem(NUM_SIZE_STORE, size);
  } catch {
    /* 저장이 막혀도 이번 화면에는 적용한다 */
  }
  applyNumSize(size);
}

/** 단계를 읽어 두고, 바꾸면 <html> 에 바로 적용한다 */
export function useNumSize(): [NumSize, (next: NumSize) => void] {
  const [size, setSizeState] = useState<NumSize>(readNumSize);

  useEffect(() => {
    applyNumSize(size);
  }, [size]);

  // 다른 탭에서 바꾼 값도 따라간다.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== NUM_SIZE_STORE) return;
      setSizeState(isNumSize(event.newValue) ? event.newValue : 'normal');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setSize = useCallback((next: NumSize) => {
    setSizeState(next);
    saveNumSize(next);
  }, []);

  return [size, setSize];
}
