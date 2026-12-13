import EntryRow from './EntryRow';
import { IconPlus } from './Icons';
import { dayCore, formatAmount } from '../lib/format';
import { dateTone, holidayName } from '../lib/holidays';
import type { BudgetEntry } from '../types';

interface DayEntriesProps {
  /** 고른 날 (YYYY-MM-DD) */
  date: string;
  /** 그 날 내역 — 날짜가 같아 최근에 넣은 것이 위로 온다 */
  entries: readonly BudgetEntry[];
  /** 읽기 전용 — 고치기·삭제·추가를 감춘다 (viewer) */
  readOnly?: boolean;
  onSelect: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
  /** 이 날 내역 추가 — + 시트를 그 날짜로 연다 */
  onAdd: () => void;
}

/**
 * 지출 달력에서 고른 날의 세부 내역 — 달력 바로 아래에 붙는다.
 * 그 날의 지출·수입 합계와 내역 목록(누르면 수정 시트), 빈 날이면 안내 문구.
 */
export default function DayEntries({
  date,
  entries,
  readOnly = false,
  onSelect,
  onDelete,
  onAdd,
}: DayEntriesProps) {
  const expense = entries.reduce(
    (sum, entry) => (entry.tx_type === 'expense' ? sum + entry.amount : sum),
    0,
  );
  const income = entries.reduce(
    (sum, entry) => (entry.tx_type === 'income' ? sum + entry.amount : sum),
    0,
  );
  const tone = dateTone(date);
  const holiday = holidayName(date);
  const count = entries.length;

  return (
    <section className="day-panel" aria-label="고른 날 세부 내역">
      <div className="dp-head">
        <div className="dp-txt">
          <h3 className={tone ? `is-${tone}` : undefined}>
            {dayCore(date)}
            {holiday ? <span className="dp-hol">· {holiday}</span> : null}
          </h3>
          <p>
            {count ? `내역 ${count}건` : '지출·수입 없음'}
            {expense ? ` · 지출 ${formatAmount(expense)}원` : ''}
            {income ? ` · 수입 ${formatAmount(income)}원` : ''}
          </p>
        </div>
        {readOnly ? (
          <span className="view-badge">읽기 전용</span>
        ) : (
          <button className="head-pill dp-add" type="button" onClick={onAdd}>
            <IconPlus className="btn-ico" /> 이 날 추가
          </button>
        )}
      </div>

      {count === 0 ? (
        <div className="empty dp-empty">
          <div>이 날은 내역이 없어요.</div>
          <div>{readOnly ? '읽기 전용으로 보고 있어요.' : '위 버튼이나 오른쪽 아래 + 로 남겨 보세요.'}</div>
        </div>
      ) : (
        <div className="tx-group dp-list">
          {entries.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              onSelect={onSelect}
              onDelete={onDelete}
              readOnly={readOnly}
            />
          ))}
        </div>
      )}
    </section>
  );
}
