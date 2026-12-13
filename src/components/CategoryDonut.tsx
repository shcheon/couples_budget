import { categoryMeta } from '../lib/categories';
import { won } from '../lib/format';
import type { CategoryTotal } from '../types';

interface CategoryDonutProps {
  /** 금액 큰 순서로 정렬된 카테고리 합계 */
  items: CategoryTotal[];
  /** 이 달 지출 합계 (비율 계산용) */
  total: number;
}

const RADIUS = 47;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** 카테고리별 지출 — 가운데 금액이 있는 도넛과 아래 범례. */
export default function CategoryDonut({ items, total }: CategoryDonutProps) {
  let offset = 0;

  return (
    <section className="cat-inner" aria-label="카테고리별 지출">
      <div className="card-head">
        <h2>카테고리별 지출</h2>
        <span className="note">{items.length ? `${items.length}개 카테고리` : ''}</span>
      </div>

      <div className="donut-wrap">
        <svg className="donut" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="var(--line)" strokeWidth="15" />
          <g transform="rotate(-90 60 60)">
            {items.map((item) => {
              const meta = categoryMeta(item.name);
              const fraction = total > 0 ? item.amount / total : 0;
              const length = Math.max(0, fraction * CIRCUMFERENCE);
              const dashOffset = -offset;
              offset += length;
              return (
                <circle
                  key={item.name}
                  cx="60"
                  cy="60"
                  r={RADIUS}
                  fill="none"
                  stroke={meta.color}
                  strokeWidth="15"
                  strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
          </g>
        </svg>
        <div className="donut-center">
          <span>지출</span>
          <b>{won(total)}</b>
        </div>
      </div>

      <ul className="legend">
        {items.length === 0 ? (
          <li className="legend-empty">이번 달 지출이 아직 없어요</li>
        ) : (
          items.map((item) => {
            const meta = categoryMeta(item.name);
            const percent = total > 0 ? Math.round((item.amount / total) * 100) : 0;
            return (
              <li key={item.name}>
                <span className="dot" style={{ background: meta.color }} />
                <span className="emoji">{meta.emoji}</span>
                <span className="cname">{item.name}</span>
                <span className="camt">{won(item.amount)}</span>
                <span className="cpct">{percent}%</span>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}
