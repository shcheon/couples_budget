import { dayCore } from '../lib/format';
import { dateTone } from '../lib/holidays';
import type { CalendarEvent } from '../types';

interface CalendarCardProps {
  /** 'YYYY-MM' */
  month: string;
  /** 이 가계부에 동기화된 일정 (앞뒤 달 포함) */
  events: readonly CalendarEvent[];
}

function monthBounds(month: string): { first: string; last: string } {
  const [year, m] = month.split('-').map(Number);
  const lastDay = new Date(year, m, 0).getDate();
  return { first: `${month}-01`, last: `${month}-${String(lastDay).padStart(2, '0')}` };
}

/**
 * 이번 달 가족 일정 — 구글 캘린더에서 가져와 calendar_events 에 쌓인 일정을
 * 날짜 순서로 짧게 보여 준다. 일정이 없는 달에는 카드 자체를 그리지 않는다.
 */
export default function CalendarCard({ month, events }: CalendarCardProps) {
  const { first, last } = monthBounds(month);
  const list = events
    .filter((event) => event.start_date <= last && event.end_date >= first)
    .slice()
    .sort((a, b) => (a.start_date < b.start_date ? -1 : a.start_date > b.start_date ? 1 : a.title.localeCompare(b.title)));

  if (!list.length) return null;
  const shown = list.slice(0, 6);

  return (
    <section className="card cal-card" aria-label="이번 달 가족 일정">
      <div className="card-head">
        <h2>가족 일정</h2>
        <span className="note">구글 캘린더</span>
      </div>
      <ul className="cv-list">
        {shown.map((event) => {
          const tone = dateTone(event.start_date);
          const multi = event.end_date !== event.start_date;
          return (
            <li className="cv-row" key={event.id}>
              <span className={`cv-date${tone ? ` is-${tone}` : ''}`}>{dayCore(event.start_date)}</span>
              <span className="cv-title">
                {event.title}
                {multi ? <i className="cv-multi">~{dayCore(event.end_date)}</i> : null}
              </span>
            </li>
          );
        })}
      </ul>
      {list.length > shown.length ? <p className="cv-more">외 {list.length - shown.length}개 일정 더 있어요</p> : null}
    </section>
  );
}
