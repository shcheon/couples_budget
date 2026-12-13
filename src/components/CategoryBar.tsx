import { useState } from 'react';
import { CategoryIcon } from './Icons';
import { categoryMeta } from '../lib/categories';
import { won } from '../lib/format';
import type { CategoryTotal } from '../types';

interface CategoryBarProps {
  /** 금액 큰 순서로 정렬된 카테고리 합계 */
  items: CategoryTotal[];
  /** 이 달 지출 합계 (비율 계산용) */
  total: number;
}

/**
 * 카테고리별 지출 — 한 줄 스택 비율 막대 + 아래 범례.
 * 도넛 대신 얇은 막대 하나로 바꿔 세로 공간을 아끼고 한눈에 비율이 보이게.
 * 제목 옆 '접기/펼치기' 로 막대와 목록을 접을 수 있다.
 */
export default function CategoryBar({ items, total }: CategoryBarProps) {
  const sum = total > 0 ? total : items.reduce((acc, item) => acc + item.amount, 0);
  const [open, setOpen] = useState(true);

  return (
    <section className="cat-inner" aria-label="카테고리별 지출">
      <div className="card-head">
        <h2>카테고리별 지출</h2>
        <div className="cat-head-right">
          <span className="note">{items.length ? `${items.length}개 카테고리` : ''}</span>
          <button
            className="cat-toggle"
            type="button"
            aria-expanded={open}
            aria-controls="catBody"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? '접기' : '펼치기'}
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
          <li className="legend-empty">이번 달 지출이 아직 없어요</li>
        ) : (
          items.map((item) => {
            const meta = categoryMeta(item.name);
            const percent = sum > 0 ? Math.round((item.amount / sum) * 100) : 0;
            return (
              <li key={item.name}>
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
              </li>
            );
          })
        )}
      </ul>
      </div>
    </section>
  );
}
