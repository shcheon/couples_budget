import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconChevron } from './Icons';
import { currentMonth, dayLabel, monthOf, monthText, pad2, shiftMonth, todayISO, weekdayNames } from '../lib/format';
import { tr, useI18n } from '../lib/i18n';
import { dateTone, holidayName } from '../lib/holidays';

const CAL_ICON = (
  <svg className="date-ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <rect x="2.6" y="4.2" width="14.8" height="13" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M2.9 8.2h14.2M6.8 2.6v3M13.2 2.6v3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

interface DatePickerProps {
  /** YYYY-MM-DD */
  value: string;
  onChange: (date: string) => void;
  id?: string;
  /** 그 날에 일정이 있으면 달력에 점을 찍고, 고른 날의 일정 제목을 아래에 보여 준다. */
  events?: readonly PickerEvent[];
}

/** 달력에 얹을 일정 (calendar_events 의 일부) */
export interface PickerEvent {
  title: string;
  start_date: string;
  end_date: string;
}

interface Cell {
  date: string;
  day: number;
  outside: boolean;
}

/** '2026-12-13' -> '2026. 12. 13.' */
function titleOf(date: string): string {
  const [year, month, day] = date.split('-');
  if (!year || !month || !day) return date;
  return `${year}. ${month}. ${day}.`;
}

/** '2026-12-13' -> '일' */
function weekdayOf(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const found = new Date(year, month - 1, day);
  return weekdayNames()[found.getDay()] ?? '';
}

/** 달력 한 장에 들어갈 날짜들(앞뒤 달 날짜는 흐리게). */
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

/**
 * 날짜 고르기 — 평소엔 '2026. 12. 13. 일' 단추 하나로 보이고,
 * 누르면 여행 날짜 칸과 같은 가운데 팝업 달력이 뜬다(달을 넘기거나 '오늘'로 바로 고를 수 있다).
 * 날짜를 고르면 팝업이 닫히고 값이 반영된다. (v1.19.3)
 * iOS 의 <input type="date"> 가 좁은 화면을 넘어가던 문제도 이걸로 없앴다.
 */
export default function DatePicker({ value, onChange, id, events = [] }: DatePickerProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => monthOf(value) || currentMonth());
  const boxRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const cells = useMemo(() => cellsOf(month), [month]);
  const today = todayISO();
  const tone = dateTone(value);
  const holiday = holidayName(value);

  const titlesOn = useCallback(
    (date: string) =>
      events
        .filter((event) => event.start_date <= date && date <= event.end_date)
        .map((event) => event.title.trim())
        .filter(Boolean),
    [events],
  );
  const selectedTitles = useMemo(() => titlesOn(value), [titlesOn, value]);

  const close = () => {
    setOpen(false);
    btnRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    // 열려 있을 때 Esc 는 달력만 닫는다(시트까지 닫히지 않게 capture 에서 먼저 받는다).
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      btnRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const pick = (date: string) => {
    onChange(date);
    setMonth(monthOf(date) || currentMonth());
    close();
  };

  return (
    <div className="date-field" ref={boxRef}>
      <button
        ref={btnRef}
        id={id}
        className="date-btn"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('날짜 선택: {date} {weekday}요일', { date: titleOf(value), weekday: weekdayOf(value) })}
        onClick={() => {
          if (open) {
            close();
            return;
          }
          setMonth(monthOf(value) || currentMonth());
          setOpen(true);
        }}
      >
        <span className={`date-text${tone ? ` is-${tone}` : ''}`}>{titleOf(value)}</span>
        <span className={`date-wd${tone ? ` is-${tone}` : ''}`}>{weekdayOf(value)}</span>
        {holiday ? <span className="date-hol">{holiday}</span> : null}
        {CAL_ICON}
      </button>

      {open ? (
        <>
          <button
            className="tp-cal-backdrop"
            type="button"
            tabIndex={-1}
            aria-label={t('날짜 달력 닫기')}
            onClick={close}
          />
          <div className="cal tp-cal" role="dialog" aria-modal="true" aria-label={t('날짜 선택')}>
            <span className="tp-cal-title">{t('날짜')}</span>
            <div className="cal-head">
            <button className="cal-nav" type="button" aria-label={t('이전 달')} onClick={() => setMonth((m) => shiftMonth(m, -1))}>
              <IconChevron className="flip" />
            </button>
            <b>{monthText(month)}</b>
            <button className="cal-nav" type="button" aria-label={t('다음 달')} onClick={() => setMonth((m) => shiftMonth(m, 1))}>
              <IconChevron />
            </button>
          </div>
          <div className="cal-wd" aria-hidden="true">
            {weekdayNames().map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          <div className="cal-grid" aria-label={t('{month} 달력', { month: monthText(month) })}>
            {cells.map((cell) => {
              const selected = cell.date === value;
              const cellTone = dateTone(cell.date);
              const hasEvent = titlesOn(cell.date).length > 0;
              return (
                <button
                  key={cell.date}
                  type="button"
                  className={`cal-day${cell.outside ? ' is-out' : ''}${
                    cellTone ? ` is-${cellTone}` : ''
                  }${cell.date === today && !selected ? ' is-today' : ''}${selected ? ' is-on' : ''}${
                    hasEvent ? ' has-ev' : ''
                  }`}
                  aria-current={selected ? 'date' : undefined}
                  aria-label={`${dayLabel(cell.date)}${hasEvent ? tr(' · 일정 있음') : ''}`}
                  onClick={() => pick(cell.date)}
                >
                  {cell.day}
                  {hasEvent ? <i className="cal-ev-dot" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
          <div className="cal-foot">
            <span className={holiday ? 'cal-hol is-red' : 'cal-hol'}>{holiday}</span>
            <button className="cal-today" type="button" onClick={() => pick(today)}>
              {t('오늘')}
            </button>
          </div>
          {selectedTitles.length > 0 ? (
            <ul className="cal-evs" aria-label={t('이 날의 일정')}>
              {selectedTitles.slice(0, 3).map((title) => (
                <li key={title}>{title}</li>
              ))}
              {selectedTitles.length > 3 ? <li>{t('외 {n}개', { n: selectedTitles.length - 3 })}</li> : null}
            </ul>
          ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
