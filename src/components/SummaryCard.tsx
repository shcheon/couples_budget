import { formatAmount } from '../lib/format';

interface SummaryCardProps {
  income: number;
  expense: number;
  /** 기간 이름: '전체 기간' 또는 '12월' */
  periodLabel: string;
}

/** 총 수입·총 지출·남은 잔액 (수입 − 지출). */
export default function SummaryCard({ income, expense, periodLabel }: SummaryCardProps) {
  const balance = income - expense;
  const negative = balance < 0;

  return (
    <section
      className={negative ? 'card balance is-negative' : 'card balance'}
      aria-label={`남은 잔액 ${formatAmount(balance)}원`}
    >
      <div className="balance-label">
        <span>{negative ? '초과 지출' : '남은 잔액'}</span> <em>{periodLabel}</em>
      </div>
      <div className="balance-amount">
        <span>{formatAmount(balance)}</span>
        <span className="unit">원</span>
      </div>
      <div className="balance-split">
        <div className="split-item">
          <span className="split-key income-key">수입</span>
          <span className="split-val">{formatAmount(income)}</span>
        </div>
        <div className="split-item">
          <span className="split-key expense-key">지출</span>
          <span className="split-val">{formatAmount(expense)}</span>
        </div>
      </div>
    </section>
  );
}
