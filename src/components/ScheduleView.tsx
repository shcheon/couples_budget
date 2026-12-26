import { useEffect, useMemo, useRef, useState } from 'react';
import { IconCalendar, IconChevron } from './Icons';
import DDaySection from './DDaySection';
import { dayCore, dayLabel, monthText, pad2, todayISO, weekdayNames } from '../lib/format';
import { tr, useI18n } from '../lib/i18n';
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
  onEdit: (event: CalendarEvent) => void;
  onConnectGoogle: () => void;
}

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
  if (event.is_all_day) return tr('종일');
  if (event.start_time && event.end_time) return `${event.start_time}~${event.end_time}`;
  return event.start_time ?? tr('시간');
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

/** 목록 첫 줄에 붙일 날짜 — '12.23 (수)', 해가 다르면 '2027.01.02 (토)' */
function dateChip(date: string): string {
  const [year, m, d] = date.split('-').map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(m) || !Number.isFinite(d)) return date;
  const weekday = weekdayNames()[new Date(year, m - 1, d).getDay()];
  const head = year === new Date().getFullYear() ? '' : `${year}.`;
  return `${head}${m}.${d} (${weekday})`;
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
  needsReconnect,
  onPrev,
  onNext,
  onSelectDate,
  onEdit,
  onConnectGoogle,
}: ScheduleViewProps) {
  const { t } = useI18n();
  const cells = useMemo(() => cellsOf(month), [month]);
  const monthEvents = useMemo(() => eventsInMonth(events, month), [events, month]);
  const today = todayISO();
  const dayEvents = selected ? eventsOn(events, selected) : [];
  const holiday = selected ? holidayName(selected) : '';
  /** 이 달 전체일 때 목록에 올릴 일정 */
  const listed = selected ? dayEvents : monthEvents;
  const monthTitle = t('{m}월 전체', { m: Number(month.split('-')[1]) });
  /** 오늘 · 남은 일정 — 히어로 요약에 쓰는 숫자 */
  const todayCount = eventsOn(events, today).length;
  const leftCount = monthEvents.filter((event) => event.end_date >= today).length;

  /* 달력 스와이프 애니메이션 — 가계부·요리일지 달력과 같은 방식.
     손가락을 따라 달력이 움직이고, 놓으면 다음/이전 달이 밀려 들어오거나 제자리로 돌아온다. */
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  /* 이번 터치에서 가로로 가장 멀리 움직인 거리 — 짧은 누름의 손가락 흔들림과
     스와이프를 가르는 기준. 흔들림까지 스와이프로 보면 날짜 누름이 먹힌다. */
  const touchMaxDx = useRef(0);
  const swipedAt = useRef(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const animTimer = useRef<number | null>(null);
  const animating = useRef(false);
  const [slide, setSlide] = useState<{ x: number; animate: boolean }>({ x: 0, animate: false });

  useEffect(
    () => () => {
      if (animTimer.current) window.clearTimeout(animTimer.current);
    },
    [],
  );

  const slideBack = () => {
    setSlide({ x: 0, animate: true });
  };

  const finishSwipe = (dir: 1 | -1) => {
    const width = viewportRef.current?.clientWidth ?? 320;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setSlide({ x: 0, animate: false });
      if (dir === 1) onNext();
      else onPrev();
      return;
    }
    animating.current = true;
    /* 지금 달이 밀려 나가고, 새 달이 반대쪽에서 들어온다 */
    setSlide({ x: dir === 1 ? -width : width, animate: true });
    animTimer.current = window.setTimeout(() => {
      if (dir === 1) onNext();
      else onPrev();
      setSlide({ x: dir === 1 ? width : -width, animate: false });
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setSlide({ x: 0, animate: true });
          animTimer.current = window.setTimeout(() => {
            animating.current = false;
          }, 240);
        });
      });
    }, 205);
  };

  return (
    <>
      {/* 일정관리 전용 머리 — 가계부(흰 카드·블루)와 한눈에 갈라지는 보라 요약 */}
      <section className="sched-hero" aria-label={t('일정관리 요약')}>
        <div className="sched-hero-top">
          {!googleConnected || needsReconnect ? (
            <button className="sched-gcal-link" type="button" onClick={onConnectGoogle}>
              {t('Google Calendar 연결하기')}
            </button>
          ) : null}
        </div>
        <div className="sched-hero-monthrow">
          <button className="sched-nav" type="button" aria-label={t('이전 달')} onClick={onPrev}>
            <IconChevron className="flip" />
          </button>
          <b className="sched-hero-month">{monthText(month)}</b>
          <button className="sched-nav" type="button" aria-label={t('다음 달')} onClick={onNext}>
            <IconChevron />
          </button>
        </div>
        <div className="sched-hero-nums">
          <div>
            <b>{monthEvents.length}</b>
            <span>{t('이 달 일정')}</span>
          </div>
          <div>
            <b>{leftCount}</b>
            <span>{t('남은 일정')}</span>
          </div>
          <div>
            <b>{todayCount}</b>
            <span>{t('오늘')}</span>
          </div>
        </div>

        {/* 일정관리 대시보드 안 D-day — 작은 태그로 나열, + D-day 로 팝업 추가 (localStorage rb_ddays) */}
        <DDaySection />
      </section>

      {syncNote ? <p className="sync warn">{syncNote}</p> : null}

      <section
        className="card sched"
        aria-label={t('일정 달력')}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          /* 왼쪽 가장자리 36px는 사이드 메뉴 스와이프 자리라 달 넘기기가 겹치지 않게 비운다 */
          touchMaxDx.current = 0;
          touchStart.current =
            touch && event.touches.length === 1 && touch.clientX > 36 && !animating.current
              ? { x: touch.clientX, y: touch.clientY }
              : null;
        }}
        onTouchMove={(event) => {
          /* 손가락을 따라 달력이 함께 움직인다. 세로 스크롤이면 따라가지 않고,
             누를 때의 작은 흔들림(10px 이하)에는 달력이 움직이지 않는다. */
          const start = touchStart.current;
          if (!start) return;
          const touch = event.touches[0];
          if (!touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) <= Math.abs(dy)) {
            if (slide.x !== 0) slideBack();
            return;
          }
          touchMaxDx.current = Math.max(touchMaxDx.current, Math.abs(dx));
          if (Math.abs(dx) <= 10) return;
          setSlide({ x: dx - Math.sign(dx) * 10, animate: false });
        }}
        onTouchCancel={() => {
          touchStart.current = null;
          touchMaxDx.current = 0;
          slideBack();
        }}
        onTouchEnd={(event) => {
          /* 좌우 스와이프 — 왼쪽으로 밀면 다음 달, 오른쪽으로 밀면 이전 달.
             세로 스크롤과 헷갈리지 않게 가로 움직임이 더 클 때만 넘긴다. */
          const start = touchStart.current;
          touchStart.current = null;
          const maxDx = touchMaxDx.current;
          touchMaxDx.current = 0;
          if (!start) return;
          const touch = event.changedTouches[0];
          if (!touch) {
            slideBack();
            return;
          }
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) {
            /* 달을 넘기지 않은 짧은 끌기(24px 이상) 뒤에 따라오는 누름만 막고,
               그보다 작은 흔들림은 날짜 누름으로 그대로 통과시킨다. */
            if (maxDx >= 24) swipedAt.current = Date.now();
            if (slide.x !== 0) slideBack();
            return;
          }
          swipedAt.current = Date.now();
          finishSwipe(dx < 0 ? 1 : -1);
        }}
        onClickCapture={(event) => {
          /* 스와이프 직후 따라오는 누름은 날짜 선택으로 실행하지 않는다.
             한 번 막으면 표시를 지워, 바로 이어지는 다음 날짜 누름까지 먹지 않는다. */
          if (Date.now() - swipedAt.current < 350) {
            swipedAt.current = 0;
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <div className="sched-head">
          <h2>
            <IconCalendar className="sched-ico" />
            {t('일정 달력')}
          </h2>
          <div className="sched-actions">
            {googleConnected && !needsReconnect ? <span className="sched-gcal is-on">{t('Google 연결됨')}</span> : null}
          </div>
        </div>

        <div className="ec-viewport" ref={viewportRef}>
          <div
            className={slide.animate ? 'ec-slide is-animating' : 'ec-slide'}
            style={{ transform: `translateX(${slide.x}px)` }}
          >
        <div className="sc-wd" aria-hidden="true">
          {weekdayNames().map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>

        <div className="sc-grid" role="grid" aria-label={t('{month} 일정 달력', { month: monthText(month) })}>
          {cells.map((cell) => {
            const tone = dateTone(cell.date);
            const hol = holidayName(cell.date);
            const list = eventsOn(events, cell.date);
            const isToday = cell.date === today;
            const isOn = cell.date === selected;
            const label = `${dayLabel(cell.date)}${list.length ? t(' · 일정 {n}개', { n: list.length }) : ''}`;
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
          </div>
        </div>
      </section>

      <section className="card day-card" aria-label={t('일정 목록')}>
        <div className="day-head">
          <div>
            <h2>{selected ? dayCore(selected) : monthTitle}</h2>
            <p>
              {selected
                ? holiday
                  ? `· ${holiday}`
                  : t('일정을 눌러 고치거나 지울 수 있어요')
                : listed.length
                  ? t('일정 {n}개 · 날짜를 누르면 그 날 일정만 보여요', { n: listed.length })
                  : t('날짜를 누르면 그 날 일정만 보여요')}
            </p>
          </div>
          <div className="day-head-btns">
            {selected ? (
              <button className="head-pill" type="button" onClick={() => onSelectDate(null)}>
                {t('전체 보기')}
              </button>
            ) : null}
            {!canEdit ? <span className="view-badge">{t('읽기 전용')}</span> : null}
          </div>
        </div>

        {googleNote ? <p className="sched-note">{googleNote}</p> : null}

        {listed.length === 0 ? (
          <div className="empty">
            <div>
              {selected
                ? holiday
                  ? `${holiday}이에요.`
                  : t('이 날은 일정이 없어요.')
                : t('이 달에는 일정이 없어요.')}
            </div>
            <div>{canEdit ? t('오른쪽 아래 + 로 일정을 남겨 보세요.') : t('읽기 전용으로 보고 있어요.')}</div>
          </div>
        ) : (
          <ul className="day-list">
            {listed.map((event) => {
              const multi = event.end_date !== event.start_date;
              const tone = dateTone(event.start_date);
              /* 두 줄 — ① 날짜 · 종일/시간 ② 일정제목 (제목이 길면 줄바꿈해 자르지 않는다) */
              const body = (
                <>
                  <span className="day-line1">
                    {selected ? null : (
                      <span className={tone ? `day-date is-${tone}` : 'day-date'}>
                        {dateChip(event.start_date)}
                      </span>
                    )}
                    {selected ? null : (
                      <i className="day-dot" aria-hidden="true">
                        ·
                      </i>
                    )}
                    <span className={event.is_all_day ? 'day-time is-all' : 'day-time'}>{timeText(event)}</span>
                  </span>
                  <span className="day-when">
                    <span className="day-title">{event.title}</span>
                    {multi ? <i className="day-multi">~{dayCore(event.end_date)}</i> : null}
                  </span>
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
