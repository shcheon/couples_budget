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

/**
 * 가계부에서 맡는 역할.
 * - owner: 가계부를 만든 사람 — 멤버 권한 바꾸기·내보내기·내보내기(CSV)
 * - editor: 내역을 넣고 고치고 지울 수 있는 사람
 * - viewer: 보기만 하는 사람 (DB RLS 에서도 쓰기를 막는다)
 * 예전 표에는 'member' 로 들어 있으므로 읽을 때 editor 로 본다.
 */
export type MemberRole = 'owner' | 'editor' | 'viewer';
export type MemberRoleStored = MemberRole | 'member';

/** 가계부를 함께 쓰는 사람. 이메일로 초대하고, 이름이 작성자 칩의 재료가 된다. */
export interface LedgerMember {
  id: string;
  ledger_id: string;
  email: string;
  display_name: string;
  role: MemberRoleStored;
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
  /** 'HH:MM' — 시간이 있는 일정만 (없는 표에서도 앱이 돌도록 선택 값) */
  start_time?: string | null;
  end_time?: string | null;
  /** 구글 캘린더의 일정 id — 있으면 수정·삭제를 구글에 보낸다. */
  gcal_id?: string | null;
  owner_tag?: string | null;
}

/** 일정 추가·수정 창이 들고 있는 값. */
export interface EventDraft {
  title: string;
  /** YYYY-MM-DD */
  date: string;
  all_day: boolean;
  /** 'HH:MM' */
  start_time: string;
  /** 'HH:MM' */
  end_time: string;
  /** 새 일정을 넣을 구글 캘린더 id (primary 또는 공유 캘린더). 없으면 기본 캘린더. */
  calendar_id?: string;
}

/** 1시간 임시 보기 링크가 만들어 준 것. */
export interface ShareLink {
  token: string;
  /** ISO 8601 */
  expiresAt: string;
  url: string;
}

/** 비로그인 보기 링크로 열었을 때 받는 장부 한 벌. */
export interface SharedLedger {
  ledger: Ledger;
  members: LedgerMember[];
  entries: BudgetEntry[];
  events: CalendarEvent[];
  /** ISO 8601 */
  expiresAt: string;
}

/** 대화 창(모달)이 열린 화면에서 무엇을 하려는지 */
export type AppView = 'budget' | 'calendar' | 'settings' | 'baby' | 'trip' | 'recurring' | 'cookbook' | 'island';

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
