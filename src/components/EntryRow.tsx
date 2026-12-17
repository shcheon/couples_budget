import { CategoryIcon, IconTrash } from './Icons';
import { categoryMeta } from '../lib/categories';
import { oneLine, won } from '../lib/format';
import { personTone } from '../lib/people';
import type { BudgetEntry } from '../types';

interface EntryRowProps {
  entry: BudgetEntry;
  onSelect: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
  /** 읽기 전용 — 누르기·삭제를 감춘다 (viewer·공유 링크) */
  readOnly?: boolean;
}

/** 내역 한 줄 — 카테고리 아이콘·이름, 작성자, 메모, 금액, 삭제. 목록과 그 날 세부 내역이 함께 쓴다. */
export default function EntryRow({ entry, onSelect, onDelete, readOnly }: EntryRowProps) {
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
            className="tx-del tx-del-ico"
            type="button"
            aria-label="삭제"
            title="삭제"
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
