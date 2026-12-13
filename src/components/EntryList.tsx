import { dayLabel, formatAmount, oneLine } from '../lib/format';
import { personColor, personInitial, type BudgetEntry } from '../types';

interface EntryListProps {
  entries: readonly BudgetEntry[];
  onSelect: (entry: BudgetEntry) => void;
}

interface DayGroup {
  date: string;
  items: BudgetEntry[];
}

function groupByDay(entries: readonly BudgetEntry[]): DayGroup[] {
  const groups = new Map<string, BudgetEntry[]>();
  entries.forEach((entry) => {
    const bucket = groups.get(entry.tx_date);
    if (bucket) bucket.push(entry);
    else groups.set(entry.tx_date, [entry]);
  });
  return [...groups.entries()].map(([date, items]) => ({ date, items }));
}

function dayNote(items: readonly BudgetEntry[]): string {
  let expense = 0;
  let income = 0;
  items.forEach((entry) => {
    if (entry.tx_type === 'income') income += entry.amount;
    else expense += entry.amount;
  });
  const parts: string[] = [];
  if (expense) parts.push(`지출 ${formatAmount(expense)}`);
  if (income) parts.push(`수입 ${formatAmount(income)}`);
  return parts.join(' · ');
}

function EntryRow({ entry, onSelect }: { entry: BudgetEntry; onSelect: (entry: BudgetEntry) => void }) {
  const income = entry.tx_type === 'income';
  const label = [
    income ? '수입' : '지출',
    `${formatAmount(entry.amount)}원`,
    entry.person,
    entry.category,
    entry.memo || null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <button className="tx" type="button" aria-label={label} onClick={() => onSelect(entry)}>
      <span className="tx-badge" style={{ background: personColor(entry.person) }}>
        {personInitial(entry.person)}
      </span>
      <div className="tx-main">
        <div className={entry.memo ? 'tx-memo' : 'tx-memo is-empty'}>
          {entry.memo ? oneLine(entry.memo, 40) : '메모 없음'}
        </div>
        <div className="tx-sub">
          {entry.category} · {entry.person}
        </div>
      </div>
      <div className={income ? 'tx-amt income' : 'tx-amt'}>
        {income ? '+' : ''}
        {formatAmount(entry.amount)}
      </div>
    </button>
  );
}

/** 내역 — 날짜별로 묶어서, 그날의 지출·수입 합계와 함께. */
export default function EntryList({ entries, onSelect }: EntryListProps) {
  return (
    <section className="list-section" aria-label="내역">
      <div className="card-head list-head">
        <h2>내역</h2>
        <span className="card-note">{entries.length ? `${entries.length}건` : ''}</span>
      </div>
      {entries.length === 0 ? (
        <div className="empty">
          <div>이 기간에는 아직 기록이 없어요.</div>
          <div>아래 &lsquo;＋ 내역 추가&rsquo;로 남겨 보세요.</div>
        </div>
      ) : (
        groupByDay(entries).map((group) => (
          <div className="tx-group" key={group.date}>
            <div className="tx-day">
              <span>{dayLabel(group.date)}</span>
              <span>{dayNote(group.items)}</span>
            </div>
            {group.items.map((entry) => (
              <EntryRow key={entry.id} entry={entry} onSelect={onSelect} />
            ))}
          </div>
        ))
      )}
    </section>
  );
}
