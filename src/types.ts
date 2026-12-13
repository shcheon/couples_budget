/**
 * 장부의 자료 모양.
 *
 * 화면에서 쓰는 값은 Supabase 테이블의 행과 1:1로 맞췄다.
 * - budget_entries: id, ledger_id, tx_type, amount, tx_date, person, category, memo, created_at
 * - ledgers: id, name, owner_email, created_at
 * - ledger_members: id, ledger_id, email, display_name, role, created_at
 * - calendar_events: id, ledger_id, title, start_date, end_date, is_all_day, owner_tag
 *
 * 작성자(person)·멤버 이름은 고정 목록이 아니라 가계부의 ledger_members.display_name 에서 온다.
 */

export type TxType = 'income' | 'expense';

/** 장부 한 건 = 테이블의 행 하나. */
export interface BudgetEntry {
  /** 기본 키. 같은 id로 다시 저장하면 새 줄이 생기지 않고 덮어쓴다(upsert). */
  id: string;
  /** 어느 가계부에 속한 내역인지 */
  ledger_id: string;
  tx_type: TxType;
  /** 원 단위 정수 */
  amount: number;
  /** YYYY-MM-DD */
  tx_date: string;
  /** 작성자 표시 이름 (ledger_members.display_name) */
  person: string;
  category: string;
  memo: string;
  /** ISO 8601 문자열 (timestamptz) */
  created_at: string;
}

/** 가계부 하나. */
export interface Ledger {
  id: string;
  name: string;
  /** 만든 사람 이메일 — 이 사람만 가계부를 지울 수 있다. */
  owner_email: string;
  created_at: string;
}

/** 가계부를 함께 쓰는 사람. 이메일로 초대하고, 이름이 작성자 칩의 재료가 된다. */
export interface LedgerMember {
  id: string;
  ledger_id: string;
  email: string;
  display_name: string;
  role: 'owner' | 'member';
  created_at: string;
}

/** 구글 캘린더에서 가져온 일정 한 건 (백엔드가 동기화). */
export interface CalendarEvent {
  id: string;
  ledger_id: string;
  title: string;
  /** YYYY-MM-DD */
  start_date: string;
  /** YYYY-MM-DD (종일 일정은 마지막 날까지) */
  end_date: string;
  is_all_day: boolean;
}

/** 추가·수정 폼이 들고 있는 값. 저장 직전에 BudgetEntry 로 바뀐다. */
export interface EntryDraft {
  tx_type: TxType;
  /** 입력 중인 숫자 문자열 (쉼표 없음) */
  amount: string;
  tx_date: string;
  person: string;
  category: string;
  memo: string;
}

export interface PersonTotals {
  income: number;
  expense: number;
}

export type PersonTotalsMap = Record<string, PersonTotals>;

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

/** 작성자 필터. '전체' 또는 사람 이름. */
export type Filter = string;

export const ALL_FILTER = '전체';
