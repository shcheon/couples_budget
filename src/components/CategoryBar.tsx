import { useEffect, useState } from 'react';
import { CategoryIcon, IconChevron } from './Icons';
import EntryRow from './EntryRow';
import { categoryMeta } from '../lib/categories';
import { won } from '../lib/format';
import type { BudgetEntry, CategoryTotal } from '../types';
import { useI18n } from '../lib/i18n';

interface CategoryBarProps {
  /** 금액 큰 순서로 정렬된 카테고리 합계 */
  items: CategoryTotal[];
  /** 이 달 지출 합계 (비율 계산용) */
  total: number;
  /** 보고 있는 달 (YYYY-MM) — 달이 바뀌면 펼친 카테고리를 닫는다 */
  month?: string;
  /** 이 달 내역 — 카테고리를 누르면 그 카테고리 지출만 골라 보여 준다 */
  entries?: readonly BudgetEntry[];
  /** 읽기 전용 — 펼친 내역의 수정·삭제를 감춘다 (viewer·공유 링크) */
  readOnly?: boolean;
  onSelectEntry?: (entry: BudgetEntry) => void;
  onDeleteEntry?: (entry: BudgetEntry) => void;
}

/**
 * 카테고리별 지출 — 한 줄 스택 비율 막대 + 아래 범례.
 * 도넛 대신 얇은 막대 하나로 바꿔 세로 공간을 아끼고 한눈에 비율이 보이게.
 * 제목 옆 '접기/펼치기' 로 막대와 목록을 접을 수 있다.
 * 카테고리 줄을 누르면 그 아래에 이번 달 그 카테고리 내역이 펼쳐지고,
 * 내역을 누르면 수정 시트로 이어진다.
 */
export default function CategoryBar({
  items,
  total,
  month,
  entries,
  readOnly = false,
  onSelectEntry,
  onDeleteEntry,
}: CategoryBarProps) {
  const { t } = useI18n();
  const sum = total > 0 ? total : items.reduce((acc, item) => acc + item.amount, 0);
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);

  // 달을 바꾸면 펼쳤던 카테고리는 닫는다 (다른 달 내역이 갑자기 보이지 않게)
  useEffect(() => {
    setPicked(null);
  }, [month]);

  const entriesOf = (name: string): BudgetEntry[] =>
    (entries ?? [])
      .filter((entry) => entry.tx_type === 'expense' && entry.category === name)
      .sort((a, b) => (a.tx_date < b.tx_date ? 1 : a.tx_date > b.tx_date ? -1 : 0));

  return (
    <section className="cat-inner" aria-label={t('카테고리별 지출')}>
      <div className="card-head">
        <h2>{t('카테고리별 지출')}</h2>
        <div className="cat-head-right">
          <span className="note">{items.length ? t('{n}개 카테고리', { n: items.length }) : ''}</span>
          <button
            className="cat-toggle"
            type="button"
            aria-expanded={open}
            aria-controls="catBody"
            aria-label={open ? t('접기') : t('펼치기')}
            onClick={() => setOpen((value) => !value)}
          >
            <IconChevron className={open ? 'cat-toggle-chev is-open' : 'cat-toggle-chev'} />
          </button>
        </div>
      </div>

      <div id="catBody" hidden={!open}>
        {items.length ? (
        <div
          className="cat-bar"
          role="img"
          aria-label={items
            .map((item) => {
              const percent = sum > 0 ? Math.round((item.amount / sum) * 100) : 0;
              return `${item.name} ${percent}%`;
            })
            .join(', ')}
        >
          {items.map((item) => (
            <span
              key={item.name}
              className="cat-bar-seg"
              style={{
                background: categoryMeta(item.name).color,
                flexGrow: Math.max(item.amount, 1),
              }}
            />
          ))}
        </div>
      ) : null}

      <ul className="legend">
        {items.length === 0 ? (
          <li className="legend-empty">{t('이번 달 지출이 아직 없어요')}</li>
        ) : (
          items.map((item) => {
            const meta = categoryMeta(item.name);
            const percent = sum > 0 ? Math.round((item.amount / sum) * 100) : 0;
            const expanded = picked === item.name;
            const rows = expanded ? entriesOf(item.name) : [];
            return (
              <li key={item.name} className="cat-item">
                <button
                  className={expanded ? 'cat-row is-open' : 'cat-row'}
                  type="button"
                  aria-expanded={expanded}
                  aria-label={t('{name} {amount}, {pct}%, 눌러서 내역 {action}', { name: item.name, amount: won(item.amount), pct: percent, action: expanded ? t('접기') : t('보기') })}
                  onClick={() => setPicked(expanded ? null : item.name)}
                >
                  <span
                    className="cat-ico"
                    aria-hidden="true"
                    style={{ color: meta.color, background: `${meta.color}1f` }}
                  >
                    <CategoryIcon name={item.name} />
                  </span>
                  <span className="cname">{item.name}</span>
                  <span className="camt">{won(item.amount)}</span>
                  <span className="cpct">{percent}%</span>
                  <IconChevron className="cat-chev" />
                </button>
                {expanded ? (
                  <div className="cat-entries tx-group" aria-label={t('{name} 내역', { name: item.name })}>
                    {rows.length === 0 ? (
                      <p className="cat-entries-empty">{t('이 카테고리 내역이 없어요')}</p>
                    ) : (
                      rows.map((entry) => (
                        <EntryRow
                          key={entry.id}
                          entry={entry}
                          showDate
                          readOnly={readOnly}
                          onSelect={(pickedEntry) => onSelectEntry?.(pickedEntry)}
                          onDelete={(pickedEntry) => onDeleteEntry?.(pickedEntry)}
                        />
                      ))
                    )}
                  </div>
                ) : null}
              </li>
            );
          })
        )}
      </ul>
      </div>
    </section>
  );
}
