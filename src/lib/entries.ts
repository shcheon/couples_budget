/**
 * 장부 한 건을 다루는 순수 함수들.
 * DB(row) 모양 <-> 화면 모양을 맞추고, 검증·정렬·집계·검색을 맡는다.
 */

import { categoryMeta, categoryNames } from './categories';
import { currentMonth, monthOf } from './format';
import type {
  BudgetEntry,
  CategoryTotal,
  EntryDraft,
  PersonTotalsMap,
  Totals,
  TxType,
} from '../types';

/** 원 단위 금액의 최대값 (int4 범위 안에서 넉넉하게) */
export const MAX_AMOUNT = 999_999_999_999;
/** 금액 입력 자리수 제한 */
export const MAX_AMOUNT_DIGITS = 12;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 'YYYY-MM-DD' 이면서 달력에 실제로 있는 날짜인지. */
export function isDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return false;
  if (year < 2000 || year > 2100) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** 입력값에서 숫자만 남긴다. */
export function digitsOnly(value: string, maxDigits: number = MAX_AMOUNT_DIGITS): string {
  return value.replace(/[^\d]/g, '').slice(0, maxDigits);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asIsoString(value: unknown): string {
  const raw = asString(value).trim();
  if (!raw) return new Date().toISOString();
  const ms = Date.parse(raw.replace(' ', 'T'));
  return Number.isFinite(ms) ? new Date(ms).toISOString() : new Date().toISOString();
}

/** 이름은 이제 자유 문자열 — 공백만 정리한다. */
export function cleanPerson(value: unknown): string {
  return asString(value).replace(/\s+/g, ' ').trim().slice(0, 20);
}

/** 메모 최대 글자 수 — 줄바꿈을 살려 이만큼까지 (v1.18.0) */
export const MAX_MEMO_LENGTH = 500;

/**
 * 메모 — 줄바꿈(\n)은 그대로 두고 줄 끝 공백만 지운다. 앞뒤 공백을 정리한 뒤 500자까지.
 * 예전에는 공백을 모두 한 칸으로 접어 여러 줄 메모가 한 줄이 됐다 (v1.18.0 에서 바뀜).
 */
export function cleanMemo(value: unknown): string {
  return asString(value)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trim()
    .slice(0, MAX_MEMO_LENGTH);
}

/**
 * Supabase 가 돌려준 행 하나를 BudgetEntry 로. 값이 깨졌으면 null.
 * (다른 사람이 넣은 값도 화면을 깨뜨리지 않도록 여기서 한 번 거른다)
 */
export function normalizeRow(input: unknown): BudgetEntry | null {
  if (!input || typeof input !== 'object') return null;
  const row = input as Record<string, unknown>;

  const id = asString(row.id).trim();
  if (!id) return null;

  const amount = Math.round(Number(row.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;

  const txDate = asString(row.tx_date).slice(0, 10);
  if (!isDateString(txDate)) return null;

  const txType: TxType = row.tx_type === 'income' ? 'income' : 'expense';

  const person = cleanPerson(row.person) || '작성자';

  const category =
    asString(row.category).replace(/\s+/g, ' ').trim().slice(0, 20) ||
    (txType === 'income' ? '급여' : '기타');

  const memo = cleanMemo(row.memo);

  return {
    id,
    ledger_id: asString(row.ledger_id).trim(),
    tx_type: txType,
    amount,
    tx_date: txDate,
    person,
    category,
    memo,
    created_at: asIsoString(row.created_at),
  };
}

/** 편집 시트를 열 때 장부 한 건을 입력값으로 옮긴다. */
export function toDraft(entry: BudgetEntry): EntryDraft {
  return {
    tx_type: entry.tx_type,
    amount: String(entry.amount),
    tx_date: entry.tx_date,
    person: entry.person,
    category: entry.category,
    memo: entry.memo,
  };
}

/** 저장 전 검사. 문제가 있으면 그대로 보여 줄 문구를 돌려준다. */
export function validateDraft(draft: EntryDraft): string | null {
  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) return '금액을 입력해 주세요.';
  if (amount > MAX_AMOUNT) return '금액이 너무 커요.';
  if (!isDateString(draft.tx_date)) return '날짜를 골라 주세요.';
  if (!cleanPerson(draft.person)) return '작성자를 골라 주세요.';
  return null;
}

export function newEntryId(): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `tx_${Date.now()}_${random}`;
}

/**
 * 입력값 -> 저장할 행.
 * base 를 주면(수정) 그 건의 id·created_at·가계부를 그대로 이어 쓴다.
 */
export function buildEntry(draft: EntryDraft, ledgerId: string, base?: BudgetEntry | null): BudgetEntry {
  const amount = Math.min(Math.round(Number(draft.amount) || 0), MAX_AMOUNT);
  const fallbackCategory = draft.tx_type === 'income' ? '급여' : '기타';
  return {
    id: base ? base.id : newEntryId(),
    ledger_id: base ? base.ledger_id : ledgerId,
    tx_type: draft.tx_type,
    amount,
    tx_date: draft.tx_date,
    person: cleanPerson(draft.person) || '작성자',
    category: categoryMeta(draft.category).name.replace(/\s+/g, ' ').trim().slice(0, 20) || fallbackCategory,
    memo: cleanMemo(draft.memo),
    created_at: base ? base.created_at : new Date().toISOString(),
  };
}

/** 최신 날짜 먼저, 같은 날은 나중에 넣은 것 먼저, 그래도 같으면 id 순. */
export function sortEntries(list: readonly BudgetEntry[]): BudgetEntry[] {
  return [...list].sort((a, b) => {
    if (a.tx_date !== b.tx_date) return a.tx_date < b.tx_date ? 1 : -1;
    const aCreated = Date.parse(a.created_at);
    const bCreated = Date.parse(b.created_at);
    if (aCreated !== bCreated) return bCreated - aCreated;
    if (a.id === b.id) return 0;
    return a.id < b.id ? -1 : 1;
  });
}

/** 그 달에 보이는 내역만. */
export function filterByMonth(entries: readonly BudgetEntry[], month: string): BudgetEntry[] {
  return entries.filter((entry) => monthOf(entry.tx_date) === month);
}

/**
 * 검색어로 내역을 거른다 — 메모·카테고리·작성자·금액.
 * '12/25', '12월 25일' 같은 날짜 표기도 받는다.
 */
export function searchEntries(entries: readonly BudgetEntry[], query: string): BudgetEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...entries];
  const digits = needle.replace(/[^\d]/g, '');
  return entries.filter((entry) => {
    if (entry.memo.toLowerCase().includes(needle)) return true;
    if (entry.category.toLowerCase().includes(needle)) return true;
    if (entry.person.toLowerCase().includes(needle)) return true;
    if (entry.tx_type === 'income' && '수입'.includes(needle)) return true;
    if (entry.tx_type === 'expense' && '지출'.includes(needle)) return true;
    if (String(entry.amount).includes(digits || needle)) return true;
    if (entry.amount.toLocaleString('ko-KR').includes(needle)) return true;
    return false;
  });
}

/** 수입·지출·사람별·카테고리별 합계를 한 번에. */
export function totalsOf(list: readonly BudgetEntry[], people: readonly string[] = []): Totals {
  const byPerson: PersonTotalsMap = {};
  people.forEach((name) => {
    if (name && !byPerson[name]) byPerson[name] = { income: 0, expense: 0 };
  });
  const categoryMap = new Map<string, number>();
  let income = 0;
  let expense = 0;

  list.forEach((entry) => {
    const bucket = byPerson[entry.person] ?? (byPerson[entry.person] = { income: 0, expense: 0 });
    if (entry.tx_type === 'income') {
      income += entry.amount;
      bucket.income += entry.amount;
    } else {
      expense += entry.amount;
      bucket.expense += entry.amount;
      categoryMap.set(entry.category, (categoryMap.get(entry.category) ?? 0) + entry.amount);
    }
  });

  const byCategory: CategoryTotal[] = [...categoryMap.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount || (a.name < b.name ? -1 : 1));

  return { income, expense, balance: income - expense, byPerson, byCategory };
}

/** 카테고리 칩 후보: 기본 목록 + 지난 기록에서 쓰인 이름. */
export function categoryOptions(type: TxType, entries: readonly BudgetEntry[]): string[] {
  const options = categoryNames(type);
  entries.forEach((entry) => {
    if (entry.tx_type === type && !options.includes(entry.category)) options.push(entry.category);
  });
  return options;
}

/** 메모 자동완성 후보. 최근에 쓴 메모부터, 중복 없이. */
export function memoPool(entries: readonly BudgetEntry[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  entries.forEach((entry) => {
    const memo = entry.memo.trim();
    if (!memo || seen.has(memo)) return;
    seen.add(memo);
    out.push(memo);
  });
  return out;
}

/** 입력 중인 글자로 추리는 메모 후보. 비어 있으면 최근 것 몇 개. */
export function memoSuggestions(entries: readonly BudgetEntry[], query: string, limit = 5): string[] {
  const pool = memoPool(entries);
  const needle = query.trim().toLowerCase();
  if (!needle) return pool.slice(0, 4);
  return pool
    .filter((memo) => memo.toLowerCase().includes(needle) && memo.toLowerCase() !== needle)
    .slice(0, limit);
}

/** 같은 내용인지 비교할 때 쓰는 지문 (불필요한 다시 그리기를 줄인다). */
export function entrySignature(entry: BudgetEntry): string {
  return [
    entry.id,
    entry.ledger_id,
    entry.tx_type,
    entry.amount,
    entry.tx_date,
    entry.person,
    entry.category,
    entry.memo,
  ].join('|');
}

export function isCurrentMonth(month: string): boolean {
  return month === currentMonth();
}
