import { useEffect, useMemo, useRef, useState } from 'react';
import { formatAmount, pad2, todayISO, weekdayNames, won } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { dateTone, holidayName } from '../lib/holidays';
import type { BudgetEntry } from '../types';

interface ExpenseCalendarProps {
  /** 'YYYY-MM' */
  month: string;
  /** 지금 보고 있는 달의 내역 (수입 포함) */
  entries: readonly BudgetEntry[];
  /** 고른 날 (YYYY-MM-DD) — null 이면 월 전체 */
  selected: string | null;
  /** 날짜를 누르면 그 날만, 한 번 더 누르면 월 전체(null) */
  onSelect: (date: string | null) => void;
  /** 좌우 스와이프로 달 넘기기 — 왼쪽으로 밀면 다음 달(1), 오른쪽이면 이전 달(-1) */
  onSwipeMonth?: (dir: 1 | -1) => void;
  /** 대시보드 카드 안에 들어갈 때는 카드 테두리 없이 */
  embedded?: boolean;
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

/** 달력 금액 — 만 단위로 줄이지 않고 숫자로 다 보여 준다. */
function compactWon(value: number, sign: '+' | '-'): string {
  return `${sign}${formatAmount(value)}`;
}

/**
 * 이번 달 수입·지출 달력 — 카테고리별 지출 바로 아래에 놓는다.
 * 수입·지출이 있는 날은 날짜 아래에 그날 합계를 작게 적고(수입은 파란 +금액),
 * 날짜를 누르면 그 날 내역만 걸러 본다.
 */
export default function ExpenseCalendar({ month, entries, selected, onSelect, onSwipeMonth, embedded }: ExpenseCalendarProps) {
  const { t } = useI18n();
  const WEEKDAYS = weekdayNames();
  const cells = useMemo(() => cellsOf(month), [month]);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  /* 이번 터치에서 가로로 가장 멀리 움직인 거리 — 짧은 누름의 손가락 흔들림과
     스와이프를 가르는 기준. 흔들림까지 스와이프로 보면 날짜 누름이 먹힌다. */
  const touchMaxDx = useRef(0);
  const swipedAt = useRef(0);
  const today = todayISO();
  /* 스와이프 애니메이션 — 달력이 손가락을 따라 움직이고, 놓으면
     다음/이전 달이 밀려 들어오거나 제자리로 돌아온다. */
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
    if (!onSwipeMonth) return;
    const width = viewportRef.current?.clientWidth ?? 320;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setSlide({ x: 0, animate: false });
      onSwipeMonth(dir);
      return;
    }
    animating.current = true;
    /* 지금 달이 밀려 나가고, 새 달이 반대쪽에서 들어온다 */
    setSlide({ x: dir === 1 ? -width : width, animate: true });
    animTimer.current = window.setTimeout(() => {
      onSwipeMonth(dir);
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

  const daily = useMemo(() => {
    const expense = new Map<string, number>();
    const income = new Map<string, number>();
    entries.forEach((entry) => {
      const map = entry.tx_type === 'income' ? income : expense;
      map.set(entry.tx_date, (map.get(entry.tx_date) ?? 0) + entry.amount);
    });
    return { expense, income };
  }, [entries]);

  const spent = useMemo(
    () => entries.reduce((sum, entry) => (entry.tx_type === 'expense' ? sum + entry.amount : sum), 0),
    [entries],
  );
  const earned = useMemo(
    () => entries.reduce((sum, entry) => (entry.tx_type === 'income' ? sum + entry.amount : sum), 0),
    [entries],
  );

  return (
    <section
      className={embedded ? 'exp-cal is-embedded' : 'card exp-cal'}
      aria-label={t('이번 달 수입·지출 달력')}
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
        /* 손가락을 따라 달력이 함께 움직인다. 세로 스크롤이면 따라가지 않는다.
           누를 때의 작은 흔들림(10px 이하)에는 달력이 꿈쩍도 하지 않는다 —
           흔들릴 때마다 달력이 밀렸다 돌아오면 날짜를 번갈아 누를 때
           누름이 스와이프로 먹혀 선택 표시가 사라진 것처럼 보인다. */
        const start = touchStart.current;
        if (!start || !onSwipeMonth) return;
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
        if (!start || !onSwipeMonth) return;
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
      <div className="card-head">
        <h2>{t('수입·지출 달력')}</h2>
      </div>

      <div className="ec-viewport" ref={viewportRef}>
        <div
          className={slide.animate ? 'ec-slide is-animating' : 'ec-slide'}
          style={{ transform: `translateX(${slide.x}px)` }}
        >
      <div className="ec-wd" aria-hidden="true">
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>

      <div className="ec-grid" role="grid" aria-label={t('이번 달 수입·지출 달력')}>
        {cells.map((cell) => {
          const tone = dateTone(cell.date);
          const amount = daily.expense.get(cell.date) ?? 0;
          const income = daily.income.get(cell.date) ?? 0;
          const isOn = cell.date === selected;
          const label = [
            t('{m}월 {d}일', { m: Number(cell.date.slice(5, 7)), d: Number(cell.date.slice(8, 10)) }),
            holidayName(cell.date),
            income ? t('수입 {amount}', { amount: won(income) }) : '',
            amount ? t('지출 {amount}', { amount: won(amount) }) : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={cell.date}
              type="button"
              role="gridcell"
              className={[
                'ec-day',
                cell.outside ? 'is-out' : '',
                tone ? `is-${tone}` : '',
                cell.date === today ? 'is-today' : '',
                isOn ? 'is-on' : '',
                amount || income ? 'has-spend' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-current={isOn ? 'date' : undefined}
              aria-label={label}
              aria-pressed={isOn}
              /* 다른 달 날짜는 안 보이게 숨겨 둔 칸이라 눌러도 안 된다 —
                 빈칸을 눌렀는데 안 보이는 날짜가 골라지면 선택이 사라진 것처럼 보인다 */
              disabled={cell.outside}
              aria-hidden={cell.outside || undefined}
              tabIndex={cell.outside ? -1 : undefined}
              onClick={() => onSelect(isOn ? null : cell.date)}
            >
              <span className="ec-num">{cell.day}</span>
              {income ? <span className="ec-amt is-income">{compactWon(income, '+')}</span> : null}
              {amount ? <span className="ec-amt">{compactWon(amount, '-')}</span> : null}
            </button>
          );
        })}
      </div>
        </div>
      </div>

      <div className="ec-foot">
        <span>{t('이번 달 수입 +{income} · 지출 {expense}', { income: won(earned), expense: won(spent) })}</span>
        {selected ? (
          <button className="ec-clear" type="button" onClick={() => onSelect(null)}>
            {t('전체 보기')}
          </button>
        ) : null}
      </div>
    </section>
  );
}
