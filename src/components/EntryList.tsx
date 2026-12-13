import { CategoryIcon, IconClose } from './Icons';
import { categoryMeta } from '../lib/categories';
import { dayCore, oneLine, won } from '../lib/format';
import { dateTone, holidayName } from '../lib/holidays';
import { personTone } from '../lib/people';
import { ALL_FILTER, type BudgetEntry, type Filter } from '../types';

interface EntryListProps {
  /** 작성자 필터와 검색어까지 적용된 내역 */
  entries: readonly BudgetEntry[];
  /** 필터 칩에 쓸 이름 (가계부 멤버 + 예전 기록의 이름) */
  people: readonly string[];
  filter: Filter;
  onFilterChange: (filter: Filter) => void;
  /** 검색어 */
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
  onExport: () => void;
  /** 읽기 전용 — 고치기·삭제를 감춘다 (viewer·공유 링크) */
  readOnly?: boolean;
  /** CSV 내보내기 단추를 보일지 (주인장만) */
  showExport?: boolean;
  /** 지출 달력에서 고른 날 (YYYY-MM-DD) */
  dayFilter?: string | null;
  onClearDay?: () => void;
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
  readOnly,
}: {
  entry: BudgetEntry;
  onSelect: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
  readOnly?: boolean;
}) {
  const income = entry.tx_type === 'income';
  const meta = categoryMeta(entry.category);
  const tone = personTone(entry.person);
  const label = [
    income ? '수입' : '지출',
    won(entry.amount),
    entry.person,
    entry.category,
    entry.memo || null,
    readOnly ? null : '눌러서 수정',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div
      className="tx"
      role={readOnly ? undefined : 'button'}
      tabIndex={readOnly ? undefined : 0}
      aria-label={label}
      onClick={readOnly ? undefined : () => onSelect(entry)}
      onKeyDown={
        readOnly
          ? undefined
          : (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(entry);
              }
            }
      }
    >
      <span
        className="tx-ico"
        aria-hidden="true"
        style={{ color: meta.color, background: `${meta.color}1f` }}
      >
        <CategoryIcon name={entry.category} />
      </span>
      <div className="tx-main">
        <div className="tx-top">
          <span className="tx-cat">{entry.category}</span>
          <span className={`badge ${tone}`}>{entry.person}</span>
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
        {readOnly ? null : (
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
        )}
      </div>
    </div>
  );
}

/** 내역 — 검색, 작성자 필터, 날짜별 구분선, CSV 내보내기. */
export default function EntryList({
  entries,
  people,
  filter,
  onFilterChange,
  query,
  onQueryChange,
  onSelect,
  onDelete,
  onExport,
  readOnly = false,
  showExport = true,
  dayFilter = null,
  onClearDay,
}: EntryListProps) {
  const filters: Filter[] = [ALL_FILTER, ...people];
  const needle = query.trim();

  let emptyText = '이번 달 기록이 아직 없어요.';
  if (needle) emptyText = `‘${oneLine(needle, 20)}’ 에 맞는 내역이 없어요.`;
  else if (filter !== ALL_FILTER) emptyText = `${filter} 님 기록이 이번 달에는 없어요.`;

  return (
    <section className="card list-card" aria-label="내역">
      <div className="list-head">
        <h2>{entries.length ? `내역 ${entries.length}건` : '내역'}</h2>
        {showExport ? (
          <button className="csv-btn" type="button" onClick={onExport} disabled={!entries.length}>
            CSV 내보내기
          </button>
        ) : (
          <span className="view-badge">읽기 전용</span>
        )}
      </div>

      {dayFilter ? (
        <button className="day-chip" type="button" onClick={onClearDay}>
          <b>{dayFilter.slice(5).replace('-', '월 ')}일</b> 내역만 보는 중 · 전체 보기
          <IconClose className="chip-x" />
        </button>
      ) : null}

      <div className="search">
        <svg className="search-ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="9" cy="9" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="M13 13.2 17 17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        </svg>
        <input
          className="search-input"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="메모 · 카테고리 · 작성자 · 금액으로 찾기"
          aria-label="내역 검색"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {needle ? (
          <button className="search-clear" type="button" aria-label="검색어 지우기" onClick={() => onQueryChange('')}>
            <IconClose />
          </button>
        ) : null}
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
          <div>{emptyText}</div>
          <div>{needle ? '다른 말로 찾아보거나 검색어를 지워 보세요.' : '아래 + 버튼으로 남겨 보세요.'}</div>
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
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  onSelect={onSelect}
                  onDelete={onDelete}
                  readOnly={readOnly}
                />
              ))}
            </div>
          );
        })
      )}
    </section>
  );
}
