import { formatAmount } from '../lib/format';
import type { CategoryTotal } from '../types';

interface CategoryBreakdownProps {
  /** 금액 큰 순서로 정렬된 카테고리 합계 */
  items: CategoryTotal[];
  /** 이 기간 지출 합계 (비율 계산용) */
  total: number;
}

/** 카테고리별 지출 — 금액·비율·막대. */
export default function CategoryBreakdown({ items, total }: CategoryBreakdownProps) {
  const max = items.length > 0 ? items[0].amount : 0;

  return (
    <section className="card" aria-label="카테고리별 지출">
      <div className="card-head">
        <h2>카테고리별 지출</h2>
        <span className="card-note">{total > 0 ? `합계 ${formatAmount(total)}` : ''}</span>
      </div>
      {items.length === 0 ? (
        <p className="empty">지출 기록이 없어요</p>
      ) : (
        items.map((item) => {
          const percent = total > 0 ? Math.round((item.amount / total) * 100) : 0;
          const width = max > 0 ? Math.max(2, Math.round((item.amount / max) * 100)) : 0;
          return (
            <div className="cat" key={item.name}>
              <div className="cat-top">
                <span className="cat-name">{item.name}</span>
                <span className="cat-amt">
                  {formatAmount(item.amount)} · {percent}%
                </span>
              </div>
              <div className="cat-track">
                <div className="cat-fill" style={{ width: `${width}%` }} />
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
