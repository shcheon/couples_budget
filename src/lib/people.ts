/**
 * 함께 쓰는 사람 이름에서 화면에 쓸 것들을 뽑는다.
 *
 * 이름은 이제 고정된 두 사람이 아니라 가계부마다 다른 ledger_members 목록이라,
 * 색과 첫 글자를 이름에서 계산해 어디서나 같은 사람이 같은 색으로 보이게 한다.
 */

import type { BudgetEntry, LedgerMember } from '../types';

/** 이름별 색 계열 — CSS 의 .dot/.badge/.av 계열과 맞춰 둔 이름. */
const TONES = ['hyun', 'serin', 'sage', 'amber', 'lilac', 'rose'] as const;
export type PersonTone = (typeof TONES)[number];

/** 먼저 알던 두 사람은 늘 같은 색으로. */
const FIXED: Record<string, PersonTone> = {
  승현: 'hyun',
  세린: 'serin',
};

function hash(text: string): number {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) {
    value = (value * 31 + text.charCodeAt(i)) >>> 0;
  }
  return value;
}

/** 이름 -> 색 계열 (같은 이름은 언제나 같은 색). */
export function personTone(name: string): PersonTone {
  const key = name.trim();
  const fixed = FIXED[key];
  if (fixed) return fixed;
  return TONES[hash(key) % TONES.length];
}

/** 이름 -> 원형 배지 한 글자. */
export function initialOf(name: string): string {
  const key = name.trim();
  if (!key) return '?';
  // 한글 이름은 성을 빼고 이름 첫 글자(승현 -> 승)를 쓴다.
  if (/^[가-힣]{3}$/.test(key)) return key.slice(1, 2);
  return key.slice(0, 1);
}

/**
 * 작성자·필터 칩에 쓸 이름 목록.
 * 지금 가계부의 멤버 이름이 먼저, 예전에 쓰인 이름(멤버에서 빠졌거나 초대 전 기록)이 뒤에.
 */
export function personNames(members: readonly LedgerMember[], entries: readonly BudgetEntry[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: string) => {
    const name = raw.trim();
    if (!name || seen.has(name)) return;
    seen.add(name);
    out.push(name);
  };
  members.forEach((member) => push(member.display_name));
  entries.forEach((entry) => push(entry.person));
  return out;
}

/** 내 이름(멤버 표시 이름). 못 찾으면 이메일 앞부분. */
export function myDisplayName(members: readonly LedgerMember[], email: string): string {
  const lower = email.trim().toLowerCase();
  const found = members.find((member) => member.email.trim().toLowerCase() === lower);
  if (found && found.display_name.trim()) return found.display_name.trim();
  return email.split('@')[0] || '나';
}

/** 이메일 -> 사람을 알아보는 한 줄 이름 (초대 목록·설정 화면용). */
export function shortEmail(email: string): string {
  const [head, tail] = email.split('@');
  if (!tail) return email;
  return `${head}@${tail.length > 16 ? `${tail.slice(0, 14)}…` : tail}`;
}
