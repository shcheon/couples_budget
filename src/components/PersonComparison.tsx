import { formatAmount } from '../lib/format';
import { PEOPLE, personColor, type Person, type Totals } from '../types';

interface PersonComparisonProps {
  totals: Totals;
}

function barWidth(amount: number, max: number): string {
  if (max <= 0) return '0%';
  return `${Math.max(2, Math.round((amount / max) * 100))}%`;
}

function PersonRow({ person, amount, max }: { person: Person; amount: number; max: number }) {
  return (
    <div className="person">
      <div className="person-name">
        <span className="dot" style={{ background: personColor(person) }} />
        {person}
      </div>
      <div className="track">
        <div className="fill" style={{ width: barWidth(amount, max), background: personColor(person) }} />
      </div>
      <div className="person-amt">{formatAmount(amount)}</div>
    </div>
  );
}

/** 승현 vs 세린 — 이 기간에 누가 얼마나 썼는지. */
export default function PersonComparison({ totals }: PersonComparisonProps) {
  const him = totals.byPerson[PEOPLE[0]].expense;
  const her = totals.byPerson[PEOPLE[1]].expense;
  const max = Math.max(him, her);

  let foot: string;
  if (totals.expense <= 0) {
    foot = '이 기간에는 지출 기록이 없어요';
  } else if (him === her) {
    foot = `두 분이 똑같이 ${formatAmount(him)}원씩 썼어요`;
  } else {
    const more = him > her ? PEOPLE[0] : PEOPLE[1];
    const diff = Math.abs(him - her);
    const percent = Math.round((diff / totals.expense) * 100);
    foot = `${more} 님이 ${formatAmount(diff)}원 더 썼어요 (전체 지출의 ${percent}%)`;
  }

  const incomeHim = totals.byPerson[PEOPLE[0]].income;
  const incomeHer = totals.byPerson[PEOPLE[1]].income;
  const incomeFoot =
    totals.income > 0
      ? `수입은 ${PEOPLE[0]} ${formatAmount(incomeHim)}원 · ${PEOPLE[1]} ${formatAmount(incomeHer)}원`
      : '';

  return (
    <section className="card" aria-label="개인별 지출">
      <div className="card-head">
        <h2>누가 얼마나 썼어요</h2>
        <span className="card-note">지출 기준</span>
      </div>
      <PersonRow person={PEOPLE[0]} amount={him} max={max} />
      <PersonRow person={PEOPLE[1]} amount={her} max={max} />
      <p className="card-foot">{foot}</p>
      {incomeFoot ? <p className="card-foot">{incomeFoot}</p> : null}
    </section>
  );
}
