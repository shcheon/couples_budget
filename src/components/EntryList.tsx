import EntryRow from './EntryRow';
import { IconClose } from './Icons';
import { dayCore, oneLine } from '../lib/format';
import { dateTone, holidayName } from '../lib/holidays';
import { ALL_FILTER, type BudgetEntry, type Filter } from '../types';
import { useI18n, tr } from '../lib/i18n';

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
}: EntryListProps) {
  const { t } = useI18n();
  const filters: Filter[] = [ALL_FILTER, ...people];
  const needle = query.trim();

  let emptyText = tr('이번 달 기록이 아직 없어요.');
  if (needle) emptyText = tr('‘{q}’ 에 맞는 내역이 없어요.', { q: oneLine(needle, 20) });
  else if (filter !== ALL_FILTER) emptyText = tr('{name} 님 기록이 이번 달에는 없어요.', { name: filter });

  return (
    <section className="card list-card" aria-label={t('내역')}>
      <div className="list-head">
        <h2>{entries.length ? t('내역 {n}건', { n: entries.length }) : t('내역')}</h2>
        {showExport ? (
          <button className="csv-btn" type="button" onClick={onExport} disabled={!entries.length}>
            {t('CSV 내보내기')}
          </button>
        ) : (
          <span className="view-badge">{t('읽기 전용')}</span>
        )}
      </div>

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
          placeholder={t('메모 · 카테고리 · 작성자 · 금액으로 찾기')}
          aria-label={t('내역 검색')}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {needle ? (
          <button className="search-clear" type="button" aria-label={t('검색어 지우기')} onClick={() => onQueryChange('')}>
            <IconClose />
          </button>
        ) : null}
      </div>

      <div className="filters" role="group" aria-label={t('작성자 필터')}>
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
          <div>{needle ? t('다른 말로 찾아보거나 검색어를 지워 보세요.') : t('아래 + 버튼으로 남겨 보세요.')}</div>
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
