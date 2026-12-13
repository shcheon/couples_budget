/** 숫자·날짜를 화면에 쓰는 모양으로 바꾸는 함수들. */

import { holidayName } from './holidays';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** 1234567 -> "1,234,567". Intl 없이 직접 계산한다(구형 브라우저·숫자 자리수 고정). */
export function formatAmount(value: number): string {
  const num = Math.round(Number(value) || 0);
  const negative = num < 0;
  const digits = String(Math.abs(num));
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return negative ? `-${out}` : out;
}

/** 1234567 -> "1,234,567원" */
export function won(value: number): string {
  return `${formatAmount(value)}원`;
}

/** 오늘 날짜 YYYY-MM-DD (기기 시간대 기준). */
export function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/** 'YYYY-MM-DD' -> 'YYYY-MM' */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function currentMonth(): string {
  return todayISO().slice(0, 7);
}

/** '2026-12' -> '2026년 12월' */
export function monthText(month: string): string {
  const [year, m] = month.split('-').map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(m)) return month;
  return `${year}년 ${m}월`;
}

/** '2026-12' 에 1을 더하면 '2027-01'. */
export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split('-').map(Number);
  const base = new Date(year, m - 1 + delta, 1);
  return `${base.getFullYear()}-${pad2(base.getMonth() + 1)}`;
}

function parseDateParts(date: string): [number, number, number] | null {
  const parts = date.split('-');
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  return [year, month, day];
}

/** 'YYYY-MM-DD' -> '12월 13일 (일)' — 요일까지만 */
export function dayCore(date: string): string {
  const parsed = parseDateParts(date);
  if (!parsed) return date;
  const [year, month, day] = parsed;
  const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
  const head = year === new Date().getFullYear() ? '' : `${year}년 `;
  return `${head}${month}월 ${day}일 (${weekday})`;
}

/** 'YYYY-MM-DD' -> '12월 13일 (일)' — 공휴일이면 ' · 성탄절'을 붙인다. */
export function dayLabel(date: string): string {
  const holiday = holidayName(date);
  const core = dayCore(date);
  return holiday ? `${core} · ${holiday}` : core;
}

/** 밀리초 -> 'HH:MM' */
export function clockLabel(ms: number): string {
  const date = new Date(ms);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** 여러 줄·긴 글자를 한 줄로 줄인다. */
export function oneLine(text: string, max: number): string {
  const value = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  return value.length > max ? `${value.slice(0, max)}…` : value;
}
