/** 숫자·날짜를 화면에 쓰는 모양으로 바꾸는 함수들. */

import { holidayName } from './holidays';
import { getLang, type Lang } from './i18n';
import { currencyUnit, getCurrency, type Currency } from './currency';

export { currencyUnit };

/** 요일 이름 — 고른 언어에 맞춰 보여 준다 (사전 kr·en·ja·zh) */
const WEEKDAYS: Record<Lang, readonly string[]> = {
  ko: ['일', '월', '화', '수', '목', '금', '토'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
};

const MONTHS_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** 지금 고른 언어의 요일 이름 7개 (일~토) */
export function weekdayNames(): readonly string[] {
  return WEEKDAYS[getLang()];
}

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

/**
 * 금액 + 화폐 단위 — 기본은 "1,234,567원" (en: "1,234,567 KRW" · ja: "1,234,567ウォン" ·
 * zh: "1,234,567韩元"), 설정에서 다른 화폐를 고르면 "1,234,567 USD"처럼 코드가 붙는다.
 * 숫자는 저장된 값 그대로다 (환율 변환 없음).
 */
export function moneyText(value: number, currency: Currency = getCurrency()): string {
  const unit = currencyUnit(currency);
  const gap = currency !== 'KRW' || getLang() === 'en' ? ' ' : '';
  return `${formatAmount(value)}${gap}${unit}`;
}

export function won(value: number): string {
  return moneyText(value);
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

/** '2026-12' -> '2026년 12월' (en: 'Dec 2026' · ja/zh: '2026年12月') */
export function monthText(month: string): string {
  const [year, m] = month.split('-').map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(m)) return month;
  const lang = getLang();
  if (lang === 'en') return `${MONTHS_EN[Math.min(11, Math.max(0, m - 1))]} ${year}`;
  if (lang === 'ja' || lang === 'zh') return `${year}年${m}月`;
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

/** 'YYYY-MM-DD' -> '12월 13일 (일)' — 요일까지만 (고른 언어의 날짜 모양) */
export function dayCore(date: string): string {
  const parsed = parseDateParts(date);
  if (!parsed) return date;
  const [year, month, day] = parsed;
  const lang = getLang();
  const weekday = (WEEKDAYS[lang] ?? WEEKDAYS.ko)[new Date(year, month - 1, day).getDay()];
  const otherYear = year !== new Date().getFullYear();
  if (lang === 'en') {
    const head = otherYear ? `${year} ` : '';
    return `${head}${MONTHS_EN[Math.min(11, Math.max(0, month - 1))]} ${day} (${weekday})`;
  }
  if (lang === 'ja') {
    return `${otherYear ? `${year}年` : ''}${month}月${day}日 (${weekday})`;
  }
  if (lang === 'zh') {
    return `${otherYear ? `${year}年` : ''}${month}月${day}日 (${weekday})`;
  }
  const head = otherYear ? `${year}년 ` : '';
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
