import type { ReactNode } from 'react';
import { currencyUnit, formatAmount, won } from '../lib/format';
import { personTone } from '../lib/people';
import type { BudgetEntry, Totals } from '../types';
import CategoryBar from './CategoryBar';
import { useI18n } from '../lib/i18n';

interface SummaryCardProps {
  totals: Totals;
  /** 개인별 칸에 보여 줄 이름들 (가계부 멤버 + 기록의 이름) */
  people: readonly string[];
  /** 개인별 지출과 카테고리 사이에 들어갈 것 (지출 달력) */
  children?: ReactNode;
  /** 보고 있는 달 (YYYY-MM) — 카테고리 펼침을 달마다 닫는다 */
  month?: string;
  /** 이 달 내역 — 카테고리를 누르면 그 카테고리 내역을 펼친다 */
  entries?: readonly BudgetEntry[];
  /** 읽기 전용 — 펼친 내역의 수정·삭제를 감춘다 */
  readOnly?: boolean;
  onSelectEntry?: (entry: BudgetEntry) => void;
  onDeleteEntry?: (entry: BudgetEntry) => void;
}

/**
 * 이번 달 대시보드 — 수입·지출·잔액 → 수입 대비 지출 진행률 → 개인별 지출 → 카테고리별 도넛까지
 * 한 카드 안에 담고, 사이는 얇은 점선으로만 나눈다.
 */
export default function SummaryCard({
  totals,
  people,
  children,
  month,
  entries,
  readOnly,
  onSelectEntry,
  onDeleteEntry,
}: SummaryCardProps) {
  const { t } = useI18n();
  const used = totals.expense;
  const left = totals.income - used;
  const percent = totals.income > 0 ? Math.round((used / totals.income) * 100) : 0;
  const barWidth = totals.income > 0 ? Math.min(100, Math.max(used > 0 ? 2 : 0, percent)) : 0;
  const over = totals.income > 0 && used > totals.income;

  let leftText: string;
  if (totals.income <= 0) leftText = t('수입을 넣으면 지출 비율이 보여요');
  else if (left >= 0) leftText = t('{amount} 남음 · {pct}% 사용', { amount: won(left), pct: percent });
  else leftText = t('{amount} 초과 · {pct}% 사용', { amount: won(-left), pct: percent });

  return (
    <section className="card dash" aria-label={t('이번 달 현황')}>
      <div className="metrics">
        <div className="metric">
          <span className="m-label">{t('수입')}</span>
          <span className="m-value inc">
            <b>{formatAmount(totals.income)}</b>
            <i>{currencyUnit()}</i>
          </span>
        </div>
        <div className="metric">
          <span className="m-label">{t('지출')}</span>
          <span className="m-value exp">
            <b>{formatAmount(totals.expense)}</b>
            <i>{currencyUnit()}</i>
          </span>
        </div>
        <div className={totals.balance < 0 ? 'metric is-neg' : 'metric'}>
          <span className="m-label">{t('잔액')}</span>
          <span className="m-value inc">
            <b>{formatAmount(totals.balance)}</b>
            <i>{currencyUnit()}</i>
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
          <div className={people.length > 2 ? 'mine-grid is-many' : 'mine-grid'}>
            {people.map((name) => {
              const person = totals.byPerson[name] ?? { income: 0, expense: 0 };
              const balance = person.income - person.expense;
              return (
                <div className="mine-cell" key={name}>
                  <span className="mine-who">
                    <span className={`dot ${personTone(name)}`} />
                    {name}
                  </span>
                  <span className="mine-row">
                    <span>{t('지출')}</span>
                    <b className="mine-amt">{won(person.expense)}</b>
                  </span>
                  <span className="mine-row">
                    <span>{t('잔액')}</span>
                    <b className={`mine-amt${balance < 0 ? ' is-neg' : ''}`}>{won(balance)}</b>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {children ? <div className="dash-extra">{children}</div> : null}

      <div className="cat-sec">
        <CategoryBar
          items={totals.byCategory}
          total={totals.expense}
          month={month}
          entries={entries}
          readOnly={readOnly}
          onSelectEntry={onSelectEntry}
          onDeleteEntry={onDeleteEntry}
        />
      </div>
    </section>
  );
}
