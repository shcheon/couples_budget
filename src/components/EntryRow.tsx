import { CategoryIcon, IconTrash } from './Icons';
import { categoryMeta } from '../lib/categories';
import { dayCore, oneLine, won } from '../lib/format';
import { personTone } from '../lib/people';
import type { BudgetEntry } from '../types';
import { useI18n } from '../lib/i18n';

interface EntryRowProps {
  entry: BudgetEntry;
  onSelect: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
  /** 읽기 전용 — 누르기·삭제를 감춘다 (viewer·공유 링크) */
  readOnly?: boolean;
  /** 메모 앞에 날짜를 붙인다 — 카테고리별 내역처럼 날짜가 섞인 목록용 */
  showDate?: boolean;
}

/** 내역 한 줄 — 카테고리 아이콘·이름, 작성자, 메모, 금액, 삭제. 목록과 그 날 세부 내역이 함께 쓴다. */
export default function EntryRow({ entry, onSelect, onDelete, readOnly, showDate }: EntryRowProps) {
  const { t } = useI18n();
  const income = entry.tx_type === 'income';
  const meta = categoryMeta(entry.category);
  const tone = personTone(entry.person);
  const label = [
    income ? t('수입') : t('지출'),
    won(entry.amount),
    entry.person,
    entry.category,
    showDate ? dayCore(entry.tx_date) : null,
    entry.memo || null,
    readOnly ? null : t('눌러서 수정'),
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
        <div className={entry.memo || showDate ? 'tx-memo' : 'tx-memo is-empty'}>
          {showDate ? `${dayCore(entry.tx_date)}${entry.memo ? ` · ${oneLine(entry.memo, 36)}` : ''}` : entry.memo ? oneLine(entry.memo, 44) : t('메모 없음')}
        </div>
      </div>
      <div className="tx-side">
        <span className={income ? 'tx-amt income' : 'tx-amt'}>
          {income ? '+' : '-'}
          {won(entry.amount)}
        </span>
        {readOnly ? null : (
          <button
            className="tx-del tx-del-ico"
            type="button"
            aria-label={t('삭제')}
            title={t('삭제')}
            onClick={(event) => {
              event.stopPropagation();
              onDelete(entry);
            }}
          >
            <IconTrash />
          </button>
        )}
      </div>
    </div>
  );
}
