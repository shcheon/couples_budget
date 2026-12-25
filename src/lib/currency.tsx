import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { tr } from './i18n';

/**
 * 화폐 단위 — ⚙️ 설정에서 고르는 금액 표시 단위.
 *
 * 고른 값은 localStorage `rb_currency` 에 남긴다. 계정·DB에는 저장하지 않는
 * 이 기기 표시 옵션이다. 단위를 바꿔도 저장된 금액 숫자는 그대로고 환율 변환도
 * 하지 않는다 — 숫자 뒤 단위 표기만 바뀐다.
 */
export type Currency = 'KRW' | 'USD' | 'JPY' | 'CNY' | 'EUR' | 'GBP';

export const CURRENCY_STORE = 'rb_currency';
export const DEFAULT_CURRENCY: Currency = 'KRW';

/** 설정 화폐 단위 팝업에 보여 주는 목록 — 이름은 번역 키(한국어 원문) */
export const CURRENCIES: { code: Currency; label: string; symbol: string }[] = [
  { code: 'KRW', label: '대한민국 원', symbol: '₩' },
  { code: 'USD', label: '미국 달러', symbol: '$' },
  { code: 'JPY', label: '일본 엔', symbol: '¥' },
  { code: 'CNY', label: '중국 위안', symbol: '¥' },
  { code: 'EUR', label: '유로', symbol: '€' },
  { code: 'GBP', label: '영국 파운드', symbol: '£' },
];

export function isCurrency(value: unknown): value is Currency {
  return CURRENCIES.some((item) => item.code === value);
}

/** 저장된 화폐 단위 — 없거나 읽지 못하면 원(KRW) */
export function readCurrency(): Currency {
  try {
    const saved = localStorage.getItem(CURRENCY_STORE);
    if (isCurrency(saved)) return saved;
  } catch {
    /* 사생활 보호 모드 등에서 localStorage 가 막힐 수 있다 — 원으로 둔다 */
  }
  return DEFAULT_CURRENCY;
}

/** 모듈 전역의 현재 화폐 단위 — 훅 밖(포맷 함수)에서 본다 */
let currentCurrency: Currency | null = null;

export function getCurrency(): Currency {
  if (currentCurrency === null) currentCurrency = readCurrency();
  return currentCurrency;
}

/** 화폐 단위를 정하고 저장한다 */
export function saveCurrency(currency: Currency): void {
  currentCurrency = currency;
  try {
    localStorage.setItem(CURRENCY_STORE, currency);
  } catch {
    /* 저장이 막혀도 이번 화면에는 적용한다 */
  }
}

/**
 * 숫자 뒤에 붙는 단위 표기 — 원은 고른 언어의 '원'(en KRW · ja ウォン · zh 韩元),
 * 다른 화폐는 코드(USD·JPY…)를 그대로 쓴다.
 */
export function currencyUnit(currency: Currency = getCurrency()): string {
  return currency === 'KRW' ? tr('원') : currency;
}

export interface CurrencyValue {
  currency: Currency;
  setCurrency: (next: Currency) => void;
}

const CurrencyContext = createContext<CurrencyValue>({
  currency: DEFAULT_CURRENCY,
  setCurrency: () => undefined,
});

/** 앱 전체를 감싸는 화폐 단위 안내자 — 바꾸면 아래 화면이 모두 다시 그려진다 */
export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>(() => {
    const saved = readCurrency();
    currentCurrency = saved;
    return saved;
  });

  // 다른 탭에서 바꾼 값도 따라간다.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== CURRENCY_STORE) return;
      const next = isCurrency(event.newValue) ? event.newValue : DEFAULT_CURRENCY;
      currentCurrency = next;
      setCurrencyState(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setCurrency = useCallback((next: Currency) => {
    setCurrencyState(next);
    saveCurrency(next);
  }, []);

  const value = useMemo<CurrencyValue>(
    () => ({ currency, setCurrency }),
    [currency, setCurrency],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

/** 컴포넌트에서 화폐 단위·바꾸기 함수를 꺼낸다 */
export function useCurrency(): CurrencyValue {
  return useContext(CurrencyContext);
}
