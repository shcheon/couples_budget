/**
 * 일정관리 D-day — 목표 날짜까지 남은 날을 세는 개인 목록.
 * Supabase `calendar_events` 스키마를 바꾸지 않고 이 기기의 localStorage(rb_ddays)에만 저장한다.
 * 웹과 피클 미니앱(index.html)이 같은 키·같은 자료 모양을 쓴다.
 */

export interface DDayItem {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** 선택 이모지 — 비면 📌 로 보여 준다 */
  emoji: string;
  /** 선택 메모 */
  memo: string;
}

export const DDAY_KEY = 'rb_ddays';
export const DDAY_EMOJIS = ['📌', '🎂', '✈️', '💍', '🏠', '🎓', '💪', '🎁'];

/** YYYY-MM-DD 형식이면서 실제 달력에 있는 날짜인지 */
export function isYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function ymdToUTC(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, (m ?? 1) - 1, d ?? 1);
}

/** 오늘 기준 남은 날 수 — 미래 +, 오늘 0, 지난 날 - */
export function ddayDiff(date: string, today: string): number {
  return Math.round((ymdToUTC(date) - ymdToUTC(today)) / 86400000);
}

/** D-12 · D-DAY · D+3 */
export function ddayBadge(date: string, today: string): string {
  const diff = ddayDiff(date, today);
  if (diff > 0) return `D-${diff}`;
  if (diff === 0) return 'D-DAY';
  return `D+${-diff}`;
}

export type DDayTone = 'up' | 'today' | 'past';

export function ddayTone(date: string, today: string): DDayTone {
  const diff = ddayDiff(date, today);
  if (diff > 0) return 'up';
  if (diff === 0) return 'today';
  return 'past';
}

/**
 * 다가오는 날짜 순 — 오늘·앞으로(가까운 순) 먼저, 지난 날은 최근에 지난 순으로 뒤에 둔다.
 * 빈 목록이면 그대로 새 배열을 돌려준다.
 */
export function sortDDays(items: readonly DDayItem[], today: string): DDayItem[] {
  return items.slice().sort((a, b) => {
    const da = ddayDiff(a.date, today);
    const db = ddayDiff(b.date, today);
    const aPast = da < 0;
    const bPast = db < 0;
    if (aPast !== bPast) return aPast ? 1 : -1;
    if (aPast) return db - da;
    return da - db;
  });
}

export function newDDayId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // crypto.randomUUID 가 없는 환경(구형 웹뷰)은 아래 임시 id 로
  }
  return `dd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 저장값 읽기 — 깨진 줄·형식이 틀린 줄은 조용히 건너뛴다. */
export function readDDays(): DDayItem[] {
  try {
    const raw = localStorage.getItem(DDAY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: DDayItem[] = [];
    for (const row of parsed) {
      if (!row || typeof row !== 'object') continue;
      const rec = row as Record<string, unknown>;
      const title = typeof rec.title === 'string' ? rec.title.trim() : '';
      const date = typeof rec.date === 'string' ? rec.date.trim() : '';
      if (!title || !isYmd(date)) continue;
      const id = typeof rec.id === 'string' && rec.id ? rec.id : newDDayId();
      out.push({
        id,
        title,
        date,
        emoji: typeof rec.emoji === 'string' ? rec.emoji.slice(0, 8) : '',
        memo: typeof rec.memo === 'string' ? rec.memo : '',
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveDDays(items: readonly DDayItem[]): void {
  try {
    localStorage.setItem(DDAY_KEY, JSON.stringify(items));
  } catch {
    // 저장 공간이 꽉 찼거나 Safari 사생활 보호 모드처럼 막힌 경우 — 화면은 그대로 동작한다.
  }
}
