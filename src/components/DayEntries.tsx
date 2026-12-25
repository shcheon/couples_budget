import EntryRow from './EntryRow';
import { dayCore, formatAmount } from '../lib/format';
import { dateTone, holidayName } from '../lib/holidays';
import type { BudgetEntry } from '../types';
import { useI18n } from '../lib/i18n';

interface DayEntriesProps {
  /** 고른 날 (YYYY-MM-DD) */
  date: string;
  /** 그 날 내역 — 날짜가 같아 최근에 넣은 것이 위로 온다 */
  entries: readonly BudgetEntry[];
  /** 읽기 전용 — 고치기·삭제를 감춘다 (viewer) */
  readOnly?: boolean;
  onSelect: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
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
}: DayEntriesProps) {
  const { t } = useI18n();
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
    <section className="day-panel" aria-label={t('고른 날 세부 내역')}>
      <div className="dp-head">
        <div className="dp-txt">
          <h3 className={tone ? `is-${tone}` : undefined}>
            {dayCore(date)}
            {holiday ? <span className="dp-hol">· {holiday}</span> : null}
          </h3>
          <p>
            {count ? t('내역 {n}건', { n: count }) : t('지출·수입 없음')}
            {expense ? t(' · 지출 {amount}원', { amount: formatAmount(expense) }) : ''}
            {income ? t(' · 수입 {amount}원', { amount: formatAmount(income) }) : ''}
          </p>
        </div>
        {readOnly ? <span className="view-badge">{t('읽기 전용')}</span> : null}
      </div>

      {count === 0 ? (
        <div className="empty dp-empty">
          <div>{t('이 날은 내역이 없어요.')}</div>
          <div>{readOnly ? t('읽기 전용으로 보고 있어요.') : t('오른쪽 아래 + 로 남겨 보세요.')}</div>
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
