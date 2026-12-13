import type { ReactNode } from 'react';
import { formatAmount, won } from '../lib/format';
import { personTone } from '../lib/people';
import type { Totals } from '../types';
import CategoryBar from './CategoryBar';

interface SummaryCardProps {
  totals: Totals;
  /** 개인별 칸에 보여 줄 이름들 (가계부 멤버 + 기록의 이름) */
  people: readonly string[];
  /** 개인별 지출과 카테고리 사이에 들어갈 것 (지출 달력) */
  children?: ReactNode;
}

/**
 * 이번 달 대시보드 — 수입·지출·잔액 → 수입 대비 지출 진행률 → 개인별 지출 → 카테고리별 도넛까지
 * 한 카드 안에 담고, 사이는 얇은 점선으로만 나눈다.
 */
export default function SummaryCard({ totals, people, children }: SummaryCardProps) {
  const used = totals.expense;
  const left = totals.income - used;
  const percent = totals.income > 0 ? Math.round((used / totals.income) * 100) : 0;
  const barWidth = totals.income > 0 ? Math.min(100, Math.max(used > 0 ? 2 : 0, percent)) : 0;
  const over = totals.income > 0 && used > totals.income;

  let leftText: string;
  if (totals.income <= 0) leftText = '수입을 넣으면 지출 비율이 보여요';
  else if (left >= 0) leftText = `${won(left)} 남음 · ${percent}% 사용`;
  else leftText = `${won(-left)} 초과 · ${percent}% 사용`;

  return (
    <section className="card dash" aria-label="이번 달 현황">
      <div className="metrics">
        <div className="metric">
          <span className="m-label">수입</span>
          <span className="m-value inc">
            <b>{formatAmount(totals.income)}</b>
            <i>원</i>
          </span>
        </div>
        <div className="metric">
          <span className="m-label">지출</span>
          <span className="m-value exp">
            <b>{formatAmount(totals.expense)}</b>
            <i>원</i>
          </span>
        </div>
        <div className={totals.balance < 0 ? 'metric is-neg' : 'metric'}>
          <span className="m-label">잔액</span>
          <span className="m-value inc">
            <b>{formatAmount(totals.balance)}</b>
            <i>원</i>
          </span>
        </div>
      </div>

      <div className="budget">
        <div className="bar">
          <span className={over ? 'is-over' : undefined} style={{ width: `${barWidth}%` }} />
        </div>
        <div className="budget-row2">
          <span className="budget-left">{leftText}</span>
        </div>
      </div>

      {people.length > 0 ? (
        <div className="mine">
          <div className="mine-head">
            <span>개인별 지출</span>
          </div>
          <div className={people.length > 2 ? 'mine-grid is-many' : 'mine-grid'}>
            {people.map((name) => (
              <div className="mine-cell" key={name}>
                <span className="mine-who">
                  <span className={`dot ${personTone(name)}`} />
                  {name}
                </span>
                <b className="mine-amt">{won(totals.byPerson[name]?.expense ?? 0)}</b>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {children ? <div className="dash-extra">{children}</div> : null}

      <div className="cat-sec">
        <CategoryBar items={totals.byCategory} total={totals.expense} />
      </div>
    </section>
  );
}
