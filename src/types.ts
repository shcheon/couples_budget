/**
 * 장부의 자료 모양.
 *
 * 화면에서 쓰는 값은 모두 Supabase `budget_entries` 테이블의 행과 1:1로 맞췄다.
 * (id, tx_type, amount, tx_date, person, category, memo, created_at)
 */

/** 작성자 칩 순서 — 세린 · 승현 · 공용 */
export const PEOPLE = ['세린', '승현', '공용'] as const;
export type Person = (typeof PEOPLE)[number];

export type TxType = 'income' | 'expense';

/** 장부 한 건 = 테이블의 행 하나. */
export interface BudgetEntry {
  /** 기본 키. 같은 id로 다시 저장하면 새 줄이 생기지 않고 덮어쓴다(upsert). */
  id: string;
  tx_type: TxType;
  /** 원 단위 정수 */
  amount: number;
  /** YYYY-MM-DD */
  tx_date: string;
  person: Person;
  category: string;
  memo: string;
  /** ISO 8601 문자열 (timestamptz) */
  created_at: string;
}

/** 추가·수정 폼이 들고 있는 값. 저장 직전에 BudgetEntry 로 바뀐다. */
export interface EntryDraft {
  tx_type: TxType;
  /** 입력 중인 숫자 문자열 (쉼표 없음) */
  amount: string;
  tx_date: string;
  person: Person;
  category: string;
  memo: string;
}

export interface PersonTotals {
  income: number;
  expense: number;
}

export type PersonTotalsMap = Record<Person, PersonTotals>;

export interface CategoryTotal {
  name: string;
  amount: number;
}

/** 한 기간의 합계. 화면의 요약·도넛·목록이 모두 이 값에서 나온다. */
export interface Totals {
  income: number;
  expense: number;
  /** income - expense (음수면 초과 지출) */
  balance: number;
  byPerson: PersonTotalsMap;
  /** 금액 큰 순서 */
  byCategory: CategoryTotal[];
}

export type Filter = '전체' | Person;

/** 작성자 배지 색 (CSS 클래스 이름). */
export function personClass(person: Person): string {
  if (person === '승현') return 'hyun';
  if (person === '공용') return 'shared';
  return 'serin';
}
