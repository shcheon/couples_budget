import { useEffect, useMemo, useRef, useState } from 'react';
import { IconCalendar, IconChevron } from './Icons';
import { currentMonth, monthOf, monthText, pad2, shiftMonth } from '../lib/format';

/**
 * 여행계획 전용 날짜 칸 — 브라우저/iOS 기본 `<input type="date">` · `datetime-local` 데이트픽커 대신
 * 가계부 화면(`DatePicker`)과 같은 달력(`.cal` · `.cal-day`)을 펼쳐서 고른다. (v1.18.0)
 *
 * - `min` ~ `max`(여행 기간) 밖의 날짜는 흐리게 보이고 눌러도 골라지지 않는다.
 * - `time` 이면 날짜 아래에 `시각`(HH:MM) 칸을 함께 두어 `YYYY-MM-DDTHH:MM` 으로 돌려준다.
 * - 달력은 2열 입력 칸 폭에 갇히지 않게 시트 위에 넓게 뜨는 가운데 창으로 그린다 (v1.18.1).
 */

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

/** `2025-06-05` → `06.05(목)` — 카드의 날짜 표기와 같은 모양 */
export function tripDayText(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '').trim());
  if (!match) return '';
  const [, year, month, day] = match;
  const weekday = WEEKDAYS[new Date(Number(year), Number(month) - 1, Number(day)).getDay()];
  return `${month}.${day}(${weekday})`;
}

/** 시간 칸 — 숫자만 받아 세 번째 숫자부터 콜론 (`0930` → `09:30`) */
export function maskClock(raw: string): string {
  const text = String(raw ?? '');
  const parts = text.split(':');
  if (parts.length === 2) {
    const hour = parts[0].replace(/\D/g, '').slice(0, 2);
    const minute = parts[1].replace(/\D/g, '').slice(0, 2);
    return minute ? `${hour}:${minute}` : hour;
  }
  const digits = text.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function datePartOf(value: string): string {
  const raw = String(value ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : '';
}

function timePartOf(value: string): string {
  const match = /T(\d{2}:\d{2})/.exec(String(value ?? ''));
  return match ? match[1] : '';
}

interface TripDateFieldProps {
  /** 날짜(`YYYY-MM-DD`) 또는 일시(`YYYY-MM-DDTHH:MM`) */
  value: string;
  onChange: (next: string) => void;
  /** 여행 기간 시작 (YYYY-MM-DD) */
  min: string;
  /** 여행 기간 끝 (YYYY-MM-DD) */
  max: string;
  /** 시간까지 고르는 칸 */
  time?: boolean;
  /** 저장을 눌렀는데 기간 밖 값이면 빨간 테두리 */
  invalid?: boolean;
  ariaLabel?: string;
}

export default function TripDateField({ value, onChange, min, max, time, invalid, ariaLabel }: TripDateFieldProps) {
  const date = datePartOf(value);
  const clock = timePartOf(value);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => monthOf(date || min) || currentMonth());
  const boxRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const cells = useMemo(() => cellsOf(month), [month]);
  const from = min.slice(0, 10);
  const to = max.slice(0, 10);

  const close = () => {
    setOpen(false);
    btnRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    /* 달력이 열려 있을 때 Esc 는 달력만 닫는다 — 시트까지 닫히지 않게 capture 에서 먼저 받는다 */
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

  const emit = (nextDate: string, nextClock: string) => {
    if (!time) {
      onChange(nextDate);
      return;
    }
    if (!nextDate) {
      onChange('');
      return;
    }
    onChange(nextClock ? `${nextDate}T${nextClock}` : nextDate);
  };

  const pick = (nextDate: string) => {
    if (nextDate < from || nextDate > to) return;
    emit(nextDate, clock);
    setMonth(monthOf(nextDate) || month);
    close();
  };

  const label = date ? `${tripDayText(date)}${time && clock ? ` ${clock}` : ''}` : '날짜 선택';
  const outOfRange = Boolean(date) && (date < from || date > to);

  return (
    <div className="date-field tp-date-field" ref={boxRef}>
      <button
        ref={btnRef}
        className={`date-btn tp-date-btn${invalid || outOfRange ? ' is-invalid' : ''}`}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${ariaLabel ?? '날짜'} 선택: ${date ? label : '아직 고르지 않음'}`}
        onClick={() => {
          if (open) {
            close();
            return;
          }
          setMonth(monthOf(date || min) || currentMonth());
          setOpen(true);
        }}
      >
        <span className={`date-text${date ? '' : ' is-empty'}`}>{label}</span>
        <IconCalendar className="date-ico" />
      </button>

      {time ? (
        <label className="tp-date-time">
          <span>시각</span>
          <input
            className="tp-input"
            type="text"
            inputMode="numeric"
            maxLength={5}
            placeholder="--:--"
            value={clock}
            onChange={(event) => emit(date, maskClock(event.target.value))}
          />
        </label>
      ) : null}

      {open ? (
        <>
          {/* v1.18.1 — 2열 칸 안에 갇혀 좁게 보이지 않게, 시트 위에 넓게 뜨는 가운데 창으로 띄운다 */}
          <button
            className="tp-cal-backdrop"
            type="button"
            tabIndex={-1}
            aria-label={`${ariaLabel ?? '날짜'} 달력 닫기`}
            onClick={close}
          />
          <div className="cal tp-cal" role="dialog" aria-modal="true" aria-label={`${ariaLabel ?? '날짜'} 달력`}>
            <span className="tp-cal-title">{ariaLabel ?? '날짜'}</span>
            <div className="cal-head">
              <button className="cal-nav" type="button" aria-label="이전 달" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
                <IconChevron className="flip" />
              </button>
              <b>{monthText(month)}</b>
              <button className="cal-nav" type="button" aria-label="다음 달" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
                <IconChevron />
              </button>
            </div>
            <div className="cal-wd" aria-hidden="true">
              {WEEKDAYS.map((name) => (
                <span key={name}>{name}</span>
              ))}
            </div>
            <div className="cal-grid" aria-label={`${monthText(month)} 달력`}>
              {cells.map((cell) => {
                const selected = cell.date === date;
                const off = cell.date < from || cell.date > to;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    disabled={off}
                    className={`cal-day${cell.outside ? ' is-out' : ''}${off ? ' is-off' : ''}${selected ? ' is-on' : ''}`}
                    aria-current={selected ? 'date' : undefined}
                    aria-label={`${tripDayText(cell.date)}${off ? ' · 여행 기간 아님' : ''}`}
                    aria-disabled={off}
                    onClick={() => pick(cell.date)}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>
            <div className="cal-foot">
              <span className="tp-cal-range">
                여행 기간 {tripDayText(from)} ~ {tripDayText(to)}
              </span>
              <button className="cal-today" type="button" onClick={close}>
                닫기
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
