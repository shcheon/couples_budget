import { useCallback, useEffect, useState } from 'react';

/**
 * 숫자 폰트 크기 — ⚙️ 설정에서 고르는 표시 숫자 크기 단계.
 *
 * v1.19.50 에서 모든 화면 표시 숫자를 11.5px(--num-size)로 통일했고,
 * 그 크기를 '보통'으로 두고 단계별로 조절한다. 고른 값은 localStorage
 * `rb_num_size` 에 남기고 <html> 의 --num-size 변수로 바로 적용한다.
 * 계정·DB에는 저장하지 않는다 — 이 기기에서만 쓰는 표시 옵션이다.
 *
 * 기본값은 '자동'이다 (v1.19.103): 화면 너비가 넓으면(PC) '더 크게',
 * 좁으면(모바일) '크게'로 자동 적용하고, 창 크기가 바뀌면 따라간다.
 * 사용자가 설정에서 단계를 직접 고르면 그 값을 존중해 자동 전환하지 않는다.
 * index.html 부트 스크립트도 같은 규칙으로 --num-size 를 먼저 붙인다
 * (단계·너비 기준을 바꾸면 index.html 도 같이 고친다).
 */
export type NumSize = 'auto' | 'small' | 'normal' | 'large' | 'xlarge';

/** 자동이 아닌 실제 크기 단계 */
export type ConcreteNumSize = Exclude<NumSize, 'auto'>;

export const NUM_SIZE_STORE = 'rb_num_size';

/** 이 너비(px) 이상이면 PC(넓은 화면)로 보고 자동 크기를 '더 크게'로 한다 — index.css 넓은 화면 기준과 같다 */
export const NUM_SIZE_WIDE_MIN_WIDTH = 600;

/** 단계별 크기(px)와 이름 — 보통이 기존 11.5px, 자동은 너비에 따라 정해진다 */
export const NUM_SIZES: { key: NumSize; label: string; px: number | null }[] = [
  { key: 'auto', label: '자동', px: null },
  { key: 'small', label: '작게', px: 10.5 },
  { key: 'normal', label: '보통', px: 11.5 },
  { key: 'large', label: '크게', px: 13 },
  { key: 'xlarge', label: '더 크게', px: 14.5 },
];

function isNumSize(value: string | null): value is NumSize {
  return NUM_SIZES.some((size) => size.key === value);
}

/** 지금 화면 너비에서 '자동'이 되는 단계 — 모바일 크게, PC 더 크게 */
export function autoNumSize(): ConcreteNumSize {
  return window.innerWidth >= NUM_SIZE_WIDE_MIN_WIDTH ? 'xlarge' : 'large';
}

/** 자동을 지금 너비의 실제 단계로 풀어 준다 (직접 고른 단계는 그대로) */
export function resolveNumSize(size: NumSize): ConcreteNumSize {
  return size === 'auto' ? autoNumSize() : size;
}

/** 단계의 px — 자동은 지금 너비 기준으로 푼다 */
export function numSizePx(size: NumSize): number {
  const resolved = resolveNumSize(size);
  return NUM_SIZES.find((item) => item.key === resolved)?.px ?? 13;
}

/** 저장된 단계 — 없거나 읽지 못하면 자동 */
export function readNumSize(): NumSize {
  try {
    const saved = localStorage.getItem(NUM_SIZE_STORE);
    if (isNumSize(saved)) return saved;
  } catch {
    /* 사생활 보호 모드 등에서 localStorage 가 막힐 수 있다 — 자동으로 둔다 */
  }
  return 'auto';
}

/** --num-size 변수만 바꾼다 (저장은 saveNumSize 가 한다) */
export function applyNumSize(size: NumSize): void {
  document.documentElement.style.setProperty('--num-size', `${numSizePx(size)}px`);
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

/**
 * 처음 적용하고, 창 너비가 바뀌면 자동 단계만 다시 맞춘다.
 * 직접 고른 단계는 너비가 바뀌어도 그대로 둔다.
 */
export function watchNumSize(): void {
  applyNumSize(readNumSize());
  window.addEventListener('resize', () => applyNumSize(readNumSize()));
}

/** 단계를 읽어 두고, 바꾸면 <html> 에 바로 적용한다 */
export function useNumSize(): [NumSize, (next: NumSize) => void] {
  const [size, setSizeState] = useState<NumSize>(readNumSize);
  // 자동일 때 너비가 바뀌면 설정 화면의 현재 단계 표시도 따라가게 다시 그린다.
  const [, setWidthTick] = useState(0);

  useEffect(() => {
    applyNumSize(size);
  }, [size]);

  useEffect(() => {
    const onResize = () => {
      applyNumSize(readNumSize());
      setWidthTick((tick) => tick + 1);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 다른 탭에서 바꾼 값도 따라간다.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== NUM_SIZE_STORE) return;
      setSizeState(isNumSize(event.newValue) ? event.newValue : 'auto');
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
