import { useMemo } from 'react';
import { IconCalendar, IconChevron, IconPlus } from './Icons';
import DDaySection from './DDaySection';
import { dayCore, dayLabel, monthText, pad2, todayISO } from '../lib/format';
import { dateTone, holidayName } from '../lib/holidays';
import { type GcalCalendar } from '../lib/gcal';
import type { CalendarEvent } from '../types';

interface ScheduleViewProps {
  /** 'YYYY-MM' */
  month: string;
  /** 앞뒤 달까지 받아 둔 일정 */
  events: readonly CalendarEvent[];
  /** 고른 날 (YYYY-MM-DD) — null 이면 이 달 전체 일정을 보여 준다 */
  selected: string | null;
  canEdit: boolean;
  googleConnected: boolean;
  /** 구글 연결 상태 한 줄 (없으면 null) */
  googleNote: string | null;
  syncNote: string | null;
  /** 함께 보는 구글 캘린더 목록 (내 캘린더 + 공유 캘린더) */
  calendars: readonly GcalCalendar[];
  /** 권한이 없어 다시 연결해야 하는 상태 */
  needsReconnect: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** 날짜를 누르면 그 날, null 이면 이 달 전체 */
  onSelectDate: (date: string | null) => void;
  onAdd: () => void;
  onEdit: (event: CalendarEvent) => void;
  onConnectGoogle: () => void;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

interface Cell {
  date: string;
  day: number;
  outside: boolean;
}

function cellsOf(month: string): Cell[] {
  const [year, m] = month.split('-').map(Number);
  const lead = new Date(year, m - 1, 1).getDay();
  const last = new Date(year, m, 0).getDate();
  const total = Math.ceil((lead + last) / 7) * 7;
  const out: Cell[] = [];
  for (let i = 0; i < total; i += 1) {
    const day = new Date(year, m - 1, 1 - lead + i);
    out.push({
      date: `${day.getFullYear()}-${pad2(day.getMonth() + 1)}-${pad2(day.getDate())}`,
      day: day.getDate(),
      outside: day.getMonth() !== m - 1,
    });
  }
  return out;
}

function timeText(event: CalendarEvent): string {
  if (event.is_all_day) return '종일';
  if (event.start_time && event.end_time) return `${event.start_time}~${event.end_time}`;
  return event.start_time ?? '시간';
}

function eventsOn(events: readonly CalendarEvent[], date: string): CalendarEvent[] {
  return events
    .filter((event) => event.start_date <= date && date <= event.end_date)
    .slice()
    .sort((a, b) => {
      const aKey = a.is_all_day ? '' : (a.start_time ?? '');
      const bKey = b.is_all_day ? '' : (b.start_time ?? '');
      if (aKey !== bKey) return aKey < bKey ? -1 : 1;
      return a.title.localeCompare(b.title, 'ko');
    });
}

/** 'YYYY-MM' 의 마지막 날 (YYYY-MM-DD) */
function monthEndOf(month: string): string {
  const [year, m] = month.split('-').map(Number);
  const last = new Date(year, m, 0).getDate();
  return `${month}-${pad2(last)}`;
}

/** 이 달과 겹치는 일정 — 날짜·시간 순 */
function eventsInMonth(events: readonly CalendarEvent[], month: string): CalendarEvent[] {
  const from = `${month}-01`;
  const to = monthEndOf(month);
  return events
    .filter((event) => event.start_date <= to && from <= event.end_date)
    .slice()
    .sort((a, b) => {
      if (a.start_date !== b.start_date) return a.start_date < b.start_date ? -1 : 1;
      const aKey = a.is_all_day ? '' : (a.start_time ?? '');
      const bKey = b.is_all_day ? '' : (b.start_time ?? '');
      if (aKey !== bKey) return aKey < bKey ? -1 : 1;
      return a.title.localeCompare(b.title, 'ko');
    });
}

/** 목록 한 줄에 붙일 날짜 — '12/25 (금)' */
function dateChip(date: string): string {
  const [year, m, d] = date.split('-').map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(m) || !Number.isFinite(d)) return date;
  return `${m}/${d} (${WEEKDAYS[new Date(year, m - 1, d).getDay()]})`;
}

/** 일정 이름을 3글자쯤으로 — 좁은 칸에서도 겹치지 않게. */
function shortHoliday(name: string): string {
  return name.length > 5 ? `${name.slice(0, 4)}…` : name;
}

/**
 * 일정관리 — 한 달 달력(토 파랑·일/공휴일 빨강 + 공휴일명)과
 * 아래 일정 목록(날짜를 고르면 그 날만, 안 골랐으면 이 달 전체), 일정 추가·수정·지우기.
 */
export default function ScheduleView({
  month,
  events,
  selected,
  canEdit,
  googleConnected,
  googleNote,
  syncNote,
  calendars,
  needsReconnect,
  onPrev,
  onNext,
  onSelectDate,
  onAdd,
  onEdit,
  onConnectGoogle,
}: ScheduleViewProps) {
  const cells = useMemo(() => cellsOf(month), [month]);
  const monthEvents = useMemo(() => eventsInMonth(events, month), [events, month]);
  const today = todayISO();
  const dayEvents = selected ? eventsOn(events, selected) : [];
  const holiday = selected ? holidayName(selected) : '';
  /** 이 달 전체일 때 목록에 올릴 일정 */
  const listed = selected ? dayEvents : monthEvents;
  const monthTitle = `${Number(month.split('-')[1])}월 전체`;
  /** 오늘 · 남은 일정 — 히어로 요약에 쓰는 숫자 */
  const todayCount = eventsOn(events, today).length;
  const leftCount = monthEvents.filter((event) => event.end_date >= today).length;

  return (
    <>
      {/* 일정관리 전용 머리 — 가계부(흰 카드·블루)와 한눈에 갈라지는 보라 요약 */}
      <section className="sched-hero" aria-label="일정관리 요약">
        <span className="sched-hero-badge">
          <IconCalendar className="sched-hero-ico" />
          일정관리
        </span>
        <div className="sched-hero-monthrow">
          <b className="sched-hero-month">{monthText(month)}</b>
          <div className="sched-hero-nav">
            <button className="sched-nav" type="button" aria-label="이전 달" onClick={onPrev}>
              <IconChevron className="flip" />
            </button>
            <button className="sched-nav" type="button" aria-label="다음 달" onClick={onNext}>
              <IconChevron />
            </button>
          </div>
        </div>
        <div className="sched-hero-nums">
          <div>
            <b>{monthEvents.length}</b>
            <span>이 달 일정</span>
          </div>
          <div>
            <b>{leftCount}</b>
            <span>남은 일정</span>
          </div>
          <div>
            <b>{todayCount}</b>
            <span>오늘</span>
          </div>
        </div>
      </section>

      {syncNote ? <p className="sync warn">{syncNote}</p> : null}

      {/* 일정관리 상단 D-day — 목표 날짜까지 남은 날(localStorage rb_ddays, 달력 스키마 변경 없음) */}
      <DDaySection />

      <section className="card sched" aria-label="일정 달력">
        <div className="sched-head">
          <h2>
            <IconCalendar className="sched-ico" />
            일정 달력
          </h2>
          <div className="sched-actions">
            <span className={googleConnected && !needsReconnect ? 'sched-gcal is-on' : 'sched-gcal'}>
              {googleConnected ? (needsReconnect ? 'Google 권한 필요' : 'Google 연결됨') : 'Google 미연결'}
            </span>
            {canEdit ? (
              <button className="sched-add" type="button" onClick={onAdd}>
                <IconPlus className="btn-ico" /> 일정
              </button>
            ) : null}
          </div>
        </div>

        {/* 연동 전·토큰 만료·권한 부족 — 언제든 눈에 띄는 곳에서 바로 연결할 수 있게 */}
        {!googleConnected || needsReconnect ? (
          <div className="gcal-banner" role="group" aria-label="구글 캘린더 연결">
            <div className="gcal-banner-txt">
              <b>
                {googleConnected
                  ? '가족 캘린더까지 함께 보려면'
                  : needsReconnect
                    ? '구글 캘린더 연결이 끊겼어요'
                    : '구글 캘린더를 연동해 보세요'}
              </b>
              <span>
                {googleConnected
                  ? '다시 연결하면 공유받은 캘린더의 일정도 함께 보여요.'
                  : needsReconnect
                    ? '다시 연결하면 최신 일정을 다시 가져와요.'
                    : '구글 일정이 여기 함께 보이고, 여기서 넣은 일정이 구글에도 저장돼요.'}
              </span>
            </div>
            <button className="gcal-banner-btn" type="button" onClick={onConnectGoogle}>
              {googleConnected || needsReconnect ? '다시 연결' : '연동하기'}
            </button>
          </div>
        ) : null}

        {googleConnected && calendars.length > 1 ? (
          <div className="sched-cals" aria-label="함께 보는 캘린더">
            {calendars.slice(0, 6).map((calendar) => (
              <span key={calendar.id} className={calendar.primary ? 'sched-cal is-mine' : 'sched-cal'}>
                {calendar.primary ? '내 캘린더' : calendar.summary}
              </span>
            ))}
          </div>
        ) : null}

        <div className="sc-wd" aria-hidden="true">
          {WEEKDAYS.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>

        <div className="sc-grid" role="grid" aria-label={`${monthText(month)} 일정 달력`}>
          {cells.map((cell) => {
            const tone = dateTone(cell.date);
            const hol = holidayName(cell.date);
            const list = eventsOn(events, cell.date);
            const isToday = cell.date === today;
            const isOn = cell.date === selected;
            const label = `${dayLabel(cell.date)}${list.length ? ` · 일정 ${list.length}개` : ''}`;
            return (
              <button
                key={cell.date}
                type="button"
                role="gridcell"
                className={[
                  'sc-day',
                  cell.outside ? 'is-out' : '',
                  tone ? `is-${tone}` : '',
                  isToday ? 'is-today' : '',
                  isOn ? 'is-on' : '',
                  list.length ? 'has-ev' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={isOn ? 'date' : undefined}
                aria-label={label}
                onClick={() => onSelectDate(cell.date)}
              >
                <span className="sc-num">{cell.day}</span>
                {hol ? <span className="sc-hol">{shortHoliday(hol)}</span> : null}
                {list.length ? (
                  <span className="sc-dots" aria-hidden="true">
                    {list.slice(0, 3).map((event, index) => (
                      <i key={`${event.id}-${index}`} className={event.is_all_day ? 'dot-all' : 'dot-time'} />
                    ))}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      <section className="card day-card" aria-label="일정 목록">
        <div className="day-head">
          <div>
            <h2>{selected ? dayCore(selected) : monthTitle}</h2>
            <p>
              {selected
                ? holiday
                  ? `· ${holiday}`
                  : '일정을 눌러 고치거나 지울 수 있어요'
                : listed.length
                  ? `일정 ${listed.length}개 · 날짜를 누르면 그 날 일정만 보여요`
                  : '날짜를 누르면 그 날 일정만 보여요'}
            </p>
          </div>
          <div className="day-head-btns">
            {selected ? (
              <button className="head-pill" type="button" onClick={() => onSelectDate(null)}>
                전체 보기
              </button>
            ) : null}
            {canEdit ? (
              <button className="head-pill" type="button" onClick={onAdd}>
                <IconPlus className="btn-ico" /> 일정 추가
              </button>
            ) : (
              <span className="view-badge">읽기 전용</span>
            )}
          </div>
        </div>

        {googleNote ? <p className="sched-note">{googleNote}</p> : null}

        {listed.length === 0 ? (
          <div className="empty">
            <div>
              {selected
                ? holiday
                  ? `${holiday}이에요.`
                  : '이 날은 일정이 없어요.'
                : '이 달에는 일정이 없어요.'}
            </div>
            <div>{canEdit ? '오른쪽 아래 + 로 일정을 남겨 보세요.' : '읽기 전용으로 보고 있어요.'}</div>
          </div>
        ) : (
          <ul className="day-list">
            {listed.map((event) => {
              const multi = event.end_date !== event.start_date;
              const tone = dateTone(event.start_date);
              const body = (
                <>
                  {selected ? null : (
                    <span className={tone ? `day-date is-${tone}` : 'day-date'}>
                      {dateChip(event.start_date)}
                    </span>
                  )}
                  <span className={event.is_all_day ? 'day-time is-all' : 'day-time'}>{timeText(event)}</span>
                  <span className="day-title">
                    {event.title}
                    {multi ? <i className="day-multi">~{dayCore(event.end_date)}</i> : null}
                  </span>
                  {event.gcal_id ? (
                    <span className="day-src">
                      {event.owner_tag?.startsWith('Google') ? event.owner_tag : 'Google'}
                    </span>
                  ) : null}
                </>
              );
              return (
                <li key={event.id}>
                  {canEdit ? (
                    <button className="day-row" type="button" onClick={() => onEdit(event)}>
                      {body}
                    </button>
                  ) : (
                    <div className="day-row">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
