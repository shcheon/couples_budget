import { formatAmount, won } from '../lib/format';
import type { Totals } from '../types';

interface SummaryCardProps {
  totals: Totals;
  /** 이번 달에 따로 정한 예산 (수입은 여기에 더해진다) */
  budget: number;
  onEditBudget: () => void;
}

/**
 * 이번 달 요약.
 * 지출·수입·잔액 → 예산 진행률 → 개인별 지출(승현·세린·공용).
 */
export default function SummaryCard({ totals, budget, onEditBudget }: SummaryCardProps) {
  const total = budget + totals.income;
  const used = totals.expense;
  const left = total - used;
  const percent = total > 0 ? Math.round((used / total) * 100) : 0;
  const barWidth = total > 0 ? Math.min(100, Math.max(used > 0 ? 2 : 0, percent)) : 0;
  const over = total > 0 && used > total;

  let leftText: string;
  if (total <= 0) leftText = '예산을 설정해 보세요';
  else if (left >= 0) leftText = `${won(left)} 남음 · ${percent}% 사용`;
  else leftText = `${won(-left)} 초과 · ${percent}% 사용`;

  let banner = '';
  if (budget > 0 && totals.income > 0) {
    banner = `이번 달 수입 ${won(totals.income)}과 예산 ${won(budget)}을 합쳐 ${won(total)}으로 봐요`;
  } else if (totals.income > 0) {
    banner = `이번 달 수입 ${won(totals.income)}을 예산에 반영했어요`;
  } else if (budget > 0) {
    banner = `이번 달 예산 ${won(budget)}으로 보고 있어요`;
  }

  return (
    <section className="card summary" aria-label="이번 달 요약">
      <div className="metrics">
        <div className="metric">
          <span className="m-label">지출</span>
          <span className="m-value exp">
            <b>{formatAmount(totals.expense)}</b>
            <i>원</i>
          </span>
        </div>
        <div className="metric">
          <span className="m-label">수입</span>
          <span className="m-value inc">
            <b>{formatAmount(totals.income)}</b>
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
        <div className="budget-row">
          <span className="budget-cap">월 예산 + 수입 · 전체 지출 기준</span>
          <span className="budget-total">
            총 {won(total)} 중 {won(used)}
          </span>
        </div>
        <div className="bar">
          <span className={over ? 'is-over' : undefined} style={{ width: `${barWidth}%` }} />
        </div>
        <div className="budget-row2">
          <span className="budget-left">{leftText}</span>
          <button className="link" type="button" onClick={onEditBudget}>
            예산 설정
          </button>
        </div>
        {banner ? <p className="banner">{banner}</p> : null}
      </div>

      <div className="mine">
        <div className="mine-head">
          <span>개인별 지출</span>
          <span>{totals.expense > 0 ? `합계 ${won(totals.expense)}` : ''}</span>
        </div>
        <div className="mine-grid">
          <div className="mine-cell">
            <span className="mine-who">
              <span className="dot hyun" />
              승현
            </span>
            <b className="mine-amt">{won(totals.byPerson['승현'].expense)}</b>
          </div>
          <div className="mine-cell">
            <span className="mine-who">
              <span className="dot serin" />
              세린
            </span>
            <b className="mine-amt">{won(totals.byPerson['세린'].expense)}</b>
          </div>
          <div className="mine-cell">
            <span className="mine-who">
              <span className="dot shared" />
              공용
            </span>
            <b className="mine-amt">{won(totals.byPerson['공용'].expense)}</b>
          </div>
        </div>
      </div>
    </section>
  );
}
