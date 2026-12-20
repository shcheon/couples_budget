/**
 * 게스트 모드 — 로그인 없이 이 기기(localStorage)에만 저장해 쓰는 모드.
 *
 * 게스트 데이터는 `rb_guest_*` 키에만 남고, 로그인 계정 데이터(DB·기존
 * localStorage 키)와 섞이지 않는다. 여행·2세 계획처럼 키가 흩어진 화면은
 * guestKey()로 키 앞에 `rb_guest_`를 붙여 분리한다.
 */

import type { BudgetEntry, CalendarEvent, Ledger, LedgerMember } from '../types';

const FLAG_KEY = 'rb_guest_mode';
const STORE_KEY = 'rb_guest_workspace';

export function isGuestMode(): boolean {
  try {
    return window.localStorage.getItem(FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGuestMode(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(FLAG_KEY, '1');
    else window.localStorage.removeItem(FLAG_KEY);
  } catch {
    /* 저장 막힌 브라우저에서는 이번 화면에서만 유지 */
  }
}

/** 게스트일 때만 저장 키를 게스트 전용으로 바꾼다 (rb_trip… → rb_guest_trip…) */
export function guestKey(key: string): string {
  if (!isGuestMode()) return key;
  return key.startsWith('rb_') ? `rb_guest_${key.slice(3)}` : `rb_guest_${key}`;
}

export interface GuestWorkspace {
  ledgers: Ledger[];
  members: LedgerMember[];
  entries: BudgetEntry[];
  calendar: CalendarEvent[];
  currentLedgerId: string;
}

function defaultWorkspace(): GuestWorkspace {
  const now = new Date().toISOString();
  const ledger: Ledger = {
    id: 'guest-ledger-1',
    name: '게스트 가계부',
    owner_email: '',
    created_at: now,
  };
  return {
    ledgers: [ledger],
    members: [
      {
        id: 'guest-member-1',
        ledger_id: ledger.id,
        email: '',
        display_name: '게스트',
        role: 'owner',
        created_at: now,
      },
    ],
    entries: [],
    calendar: [],
    currentLedgerId: ledger.id,
  };
}

export function loadGuestWorkspace(): GuestWorkspace {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestWorkspace>;
      if (Array.isArray(parsed.ledgers) && parsed.ledgers.length > 0) {
        return {
          ledgers: parsed.ledgers,
          members: Array.isArray(parsed.members) ? parsed.members : [],
          entries: Array.isArray(parsed.entries) ? parsed.entries : [],
          calendar: Array.isArray(parsed.calendar) ? parsed.calendar : [],
          currentLedgerId:
            typeof parsed.currentLedgerId === 'string' &&
            parsed.ledgers.some((ledger) => ledger.id === parsed.currentLedgerId)
              ? parsed.currentLedgerId
              : parsed.ledgers[0].id,
        };
      }
    }
  } catch {
    /* 깨진 값이면 새로 시작 */
  }
  const fresh = defaultWorkspace();
  saveGuestWorkspace(fresh);
  return fresh;
}

export function saveGuestWorkspace(workspace: GuestWorkspace): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(workspace));
  } catch {
    /* 저장 공간이 막히면 이번 화면에서만 유지 */
  }
}

/** 지금 상태를 읽어 일부만 바꿔 저장하고, 바뀐 전체를 돌려준다 */
export function updateGuestWorkspace(patch: Partial<GuestWorkspace>): GuestWorkspace {
  const next = { ...loadGuestWorkspace(), ...patch };
  saveGuestWorkspace(next);
  return next;
}

export function newGuestId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
