import { categoryMeta } from '../lib/categories';
import { dayCore, oneLine, won } from '../lib/format';
import { dateTone, holidayName } from '../lib/holidays';
import { PEOPLE, personClass, type BudgetEntry, type Filter } from '../types';

interface EntryListProps {
  /** 작성자 필터까지 적용된 내역 */
  entries: readonly BudgetEntry[];
  filter: Filter;
  onFilterChange: (filter: Filter) => void;
  onSelect: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
  onExport: () => void;
}

function groupByDay(entries: readonly BudgetEntry[]): { date: string; items: BudgetEntry[] }[] {
  const groups = new Map<string, BudgetEntry[]>();
  entries.forEach((entry) => {
    const bucket = groups.get(entry.tx_date);
    if (bucket) bucket.push(entry);
    else groups.set(entry.tx_date, [entry]);
  });
  return [...groups.entries()].map(([date, items]) => ({ date, items }));
}

function EntryRow({
  entry,
  onSelect,
  onDelete,
}: {
  entry: BudgetEntry;
  onSelect: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
}) {
  const income = entry.tx_type === 'income';
  const meta = categoryMeta(entry.category);
  const label = [
    income ? '수입' : '지출',
    won(entry.amount),
    entry.person,
    entry.category,
    entry.memo || null,
    '눌러서 수정',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div
      className="tx"
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={() => onSelect(entry)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(entry);
        }
      }}
    >
      <span className="tx-emoji" aria-hidden="true">
        {meta.emoji}
      </span>
      <div className="tx-main">
        <div className="tx-top">
          <span className="tx-cat">{entry.category}</span>
          <span className={`badge ${personClass(entry.person)}`}>{entry.person}</span>
        </div>
        <div className={entry.memo ? 'tx-memo' : 'tx-memo is-empty'}>
          {entry.memo ? oneLine(entry.memo, 44) : '메모 없음'}
        </div>
      </div>
      <div className="tx-side">
        <span className={income ? 'tx-amt income' : 'tx-amt'}>
          {income ? '+' : '-'}
          {won(entry.amount)}
        </span>
        <button
          className="tx-del"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onDelete(entry);
          }}
        >
          삭제
        </button>
      </div>
    </div>
  );
}

/** 내역 — 작성자 필터, 날짜별 구분선, CSV 내보내기. */
export default function EntryList({ entries, filter, onFilterChange, onSelect, onDelete, onExport }: EntryListProps) {
  const filters: Filter[] = ['전체', ...PEOPLE];

  return (
    <section className="card list-card" aria-label="내역">
      <div className="list-head">
        <h2>{entries.length ? `내역 ${entries.length}건` : '내역'}</h2>
        <button className="csv-btn" type="button" onClick={onExport}>
          CSV 내보내기
        </button>
      </div>

      <div className="filters" role="group" aria-label="작성자 필터">
        {filters.map((name) => (
          <button
            key={name}
            type="button"
            className={filter === name ? 'f-chip is-on' : 'f-chip'}
            aria-pressed={filter === name}
            onClick={() => onFilterChange(name)}
          >
            {name}
          </button>
        ))}
      </div>

      {entries.length === 0 ? (
        <div className="empty">
          <div>{filter === '전체' ? '이번 달 기록이 아직 없어요.' : `${filter} 님 기록이 이번 달에는 없어요.`}</div>
          <div>아래 + 버튼으로 남겨 보세요.</div>
        </div>
      ) : (
        groupByDay(entries).map((group) => {
          const tone = dateTone(group.date);
          const holiday = holidayName(group.date);
          return (
            <div className="tx-group" key={group.date}>
              <div className={`tx-day${tone ? ` is-${tone}` : ''}`}>
                <span className="tx-day-main">{dayCore(group.date)}</span>
                {holiday ? <span className="tx-hol">· {holiday}</span> : null}
              </div>
              {group.items.map((entry) => (
                <EntryRow key={entry.id} entry={entry} onSelect={onSelect} onDelete={onDelete} />
              ))}
            </div>
          );
        })
      )}
    </section>
  );
}
