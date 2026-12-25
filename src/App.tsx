import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import AddSheet from './components/AddSheet';
/* 첫 화면에 필요 없는 큰 화면은 따로 받는다 (로딩 최적화).
   다만 메뉴를 눌렀을 때 받기 시작하면 '로딩중' 카드가 잠깐 떴다 사라져 보이므로,
   첫 화면이 뜬 뒤 한가할 때 미리 받아 둔다 (v1.18.89). */
const loadBabyPlanView = () => import('./components/BabyPlanView');
const loadScheduleView = () => import('./components/ScheduleView');
const loadSettingsView = () => import('./components/SettingsView');
const loadSharedView = () => import('./components/SharedView');
const loadTravelPlanView = () => import('./components/TravelPlanView');
const loadRecurringView = () => import('./components/RecurringView');
const loadCookbookView = () => import('./components/CookbookView');
const BabyPlanView = lazyWithRetry(loadBabyPlanView);
const ScheduleView = lazyWithRetry(loadScheduleView);
const SettingsView = lazyWithRetry(loadSettingsView);
const SharedView = lazyWithRetry(loadSharedView);
const TravelPlanView = lazyWithRetry(loadTravelPlanView);
const RecurringView = lazyWithRetry(loadRecurringView);
const CookbookView = lazyWithRetry(loadCookbookView);
import InfoDialog from './components/InfoDialog';
import { CategoryIcon, IconBaby, IconCalendar, IconCookbook, IconEye, IconEyeOff, IconGear, IconPlus, IconBanknote } from './components/Icons';
import ConsentGate from './components/ConsentGate';
import ConfirmDialog from './components/ConfirmDialog';
import DayEntries from './components/DayEntries';
import EditSheet from './components/EditSheet';
import EntryList from './components/EntryList';
import EventDialog from './components/EventDialog';
import ExpenseCalendar from './components/ExpenseCalendar';
import InviteDialog from './components/InviteDialog';
import LoadingScreen from './components/LoadingScreen';
import LazyView, { lazyWithRetry } from './components/LazyView';
import Login from './components/Login';
import PiggyBank from './components/PiggyBank';
import OnboardingDialog from './components/OnboardingDialog';
import MonthBar from './components/MonthBar';
import RenameLedgerDialog from './components/RenameLedgerDialog';
import SidePanel from './components/SidePanel';
import SummaryCard from './components/SummaryCard';
import { downloadCsv } from './lib/csv';
import { useI18n, tr } from './lib/i18n';
import { hasConsent, saveConsent } from './lib/consent';
import {
  isGuestMode,
  loadGuestWorkspace,
  newGuestId,
  setGuestMode,
  updateGuestWorkspace,
} from './lib/guest';
import { hasOnboarded, saveOnboarded } from './lib/onboarding';
import { useMaskRecurring } from './lib/maskRecurring';
import {
  applyEntryOps,
  applyEventOps,
  flushOutbox,
  isOnline,
  pendingCount,
  queueOp,
} from './lib/offline';
import type { InfoKind } from './data/info';
import {
  buildEntry,
  entrySignature,
  filterByMonth,
  searchEntries,
  sortEntries,
  totalsOf,
} from './lib/entries';
import {
  clockLabel,
  currentMonth,
  monthOf,
  shiftMonth,
  todayISO,
  won,
} from './lib/format';
import {
  cacheGcalToken,
  calendarLabel,
  calendarShortName,
  calendarsToSync,
  canWriteCalendar,
  clearCachedGcalToken,
  clearGcalReleased,
  createGcalEvent,
  deleteGcalEvent,
  GcalAuthError,
  type GcalCalendar,
  type GcalSource,
  GcalScopeError,
  gcalToEvent,
  isGcalReleased,
  joinGcalId,
  listGcalCalendars,
  listGcalEvents,
  markGcalReleased,
  mirroredEventId,
  PRIMARY_CALENDAR,
  readCachedGcalToken,
  splitGcalId,
  updateGcalEvent,
} from './lib/gcal';
import { initialOf, myDisplayName, personNames, personTone } from './lib/people';
import {
  disablePush,
  enablePush,
  notifyTodayEvents,
  pushIsOn,
  pushSupported,
  PUSH_VAPID_KEY,
  readPushPrefs,
  refreshPushSubscription,
  sendTestPush,
  updatePushPrefs,
  writePushPrefs,
  type PushPrefKey,
  type PushPrefs,
} from './lib/push';
import { myRoleIn } from './lib/roles';
import { shareOrCopy } from './lib/share';
import {
  addMember,
  createLedger,
  createShareLink,
  deleteCalendarEvent,
  deleteEntry,
  fetchCalendarEvents,
  fetchEntries,
  fetchLedgers,
  fetchMembers,
  myEmail,
  removeMember,
  saveCalendarEvent,
  signOutNow,
  signInWithGoogle,
  subscribeLedger,
  supabase,
  syncProfile,
  updateLedgerName,
  updateMemberRole,
  upsertEntry,
} from './lib/supabase';
import {
  ALL_FILTER,
  type AppView,
  type BudgetEntry,
  type CalendarEvent,
  type EntryDraft,
  type EventDraft,
  type Filter,
  type Ledger,
  type LedgerMember,
} from './types';

const K_PERIOD = 'cb_view_period';
const K_FILTER = 'cb_list_filter';
const K_LAST_PERSON = 'cb_last_author';
const K_LEDGER = 'cb_ledger';
const K_VIEW = 'cb_view';
const K_AFTER_LOGIN = 'cb_after_login';

type SyncState = 'loading' | 'ok' | 'stale' | 'error';

function readSession(key: string, fallback: string): string {
  try {
    return sessionStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function readPeriod(): string {
  const saved = readSession(K_PERIOD, '');
  if (/^\d{4}-\d{2}$/.test(saved)) return saved;
  return currentMonth();
}

function readFilter(): Filter {
  return readSession(K_FILTER, ALL_FILTER) || ALL_FILTER;
}

function readLastPerson(): string {
  return readSession(K_LAST_PERSON, '');
}

function readLedgerId(): string {
  try {
    return localStorage.getItem(K_LEDGER) ?? '';
  } catch {
    return '';
  }
}

/* 기기 저장 캐시 — DB 응답을 기다리는 동안 숫자가 비어 보이지 않게,
   지난번 가계부 목록·내역을 먼저 보여 주고 DB 값이 오면 갈아 끼운다. */
const K_LEDGERS_CACHE = 'rb_ledgers_cache';
const entriesCacheKey = (ledgerId: string) => `rb_entries:${ledgerId}`;

function readLedgersCache(): { ledgers: Ledger[]; members: LedgerMember[] } {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(K_LEDGERS_CACHE) ?? 'null');
    const row = (parsed ?? {}) as { ledgers?: unknown; members?: unknown };
    return {
      ledgers: Array.isArray(row.ledgers) ? (row.ledgers as Ledger[]) : [],
      members: Array.isArray(row.members) ? (row.members as LedgerMember[]) : [],
    };
  } catch {
    return { ledgers: [], members: [] };
  }
}

function writeLedgersCache(ledgers: Ledger[], members: LedgerMember[]): void {
  try {
    localStorage.setItem(K_LEDGERS_CACHE, JSON.stringify({ ledgers, members }));
  } catch { /* 무시 */ }
}

function readEntriesCache(ledgerId: string): BudgetEntry[] {
  if (!ledgerId) return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(entriesCacheKey(ledgerId)) ?? 'null');
    if (!Array.isArray(parsed)) return [];
    return (parsed as BudgetEntry[]).filter((entry) => entry && entry.ledger_id === ledgerId);
  } catch {
    return [];
  }
}

function writeEntriesCache(ledgerId: string, list: BudgetEntry[]): void {
  try {
    localStorage.setItem(entriesCacheKey(ledgerId), JSON.stringify(list));
  } catch { /* 무시 */ }
}

const calendarCacheKey = (ledgerId: string) => `rb_calendar:${ledgerId}`;

function readCalendarCache(ledgerId: string): CalendarEvent[] {
  if (!ledgerId) return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(calendarCacheKey(ledgerId)) ?? 'null');
    if (!Array.isArray(parsed)) return [];
    return (parsed as CalendarEvent[]).filter((event) => event && event.ledger_id === ledgerId);
  } catch {
    return [];
  }
}

function writeCalendarCache(ledgerId: string, list: CalendarEvent[]): void {
  try {
    localStorage.setItem(calendarCacheKey(ledgerId), JSON.stringify(list));
  } catch { /* 무시 */ }
}

function readView(): AppView {
  const saved = readSession(K_VIEW, '');
  return saved === 'calendar' || saved === 'settings' || saved === 'baby' || saved === 'trip' || saved === 'recurring' || saved === 'cookbook' ? saved : 'budget';
}

/** 주소의 ?share=<token> — 있으면 로그인 없이 보기 전용 화면으로 간다. */
function readShareToken(): string {
  try {
    return (new URLSearchParams(window.location.search).get('share') ?? '').trim();
  } catch {
    return '';
  }
}

/** 구글 로그인·매직링크가 오류와 함께 돌아왔으면 그 한 줄을 꺼낸다. */
function readUrlError(): string | null {
  if (!window.location.hash) return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  // URLSearchParams 가 이미 풀어 준 값을 다시 풀지 않는다(`%` 들어간 문구에서 터짐).
  const detail = params.get('error_description') || params.get('error');
  if (!detail) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return detail;
}

/** 일정 하나가 [from, to] 와 겹치는지 */
function inRange(event: CalendarEvent, from: string, to: string): boolean {
  return event.start_date <= to && event.end_date >= from;
}

export default function App() {
  const { t } = useI18n();
  const [shareToken] = useState<string>(readShareToken);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  /** 게스트 모드 — 로그인 없이 이 기기(localStorage)에만 저장한다 */
  const [guest, setGuest] = useState<boolean>(() => isGuestMode());
  const guestMode = guest && session === null;
  const [urlError] = useState<string | null>(readUrlError);

  const [ledgers, setLedgers] = useState<Ledger[]>(() =>
    isGuestMode() ? [] : readLedgersCache().ledgers,
  );
  const [members, setMembers] = useState<LedgerMember[]>(() =>
    isGuestMode() ? [] : readLedgersCache().members,
  );
  const [currentLedgerId, setCurrentLedgerId] = useState<string>(readLedgerId);
  /** 가계부 목록을 다 불러왔는지 — 그 전에는 로딩 화면만 보여 준다. */
  const [workspaceReady, setWorkspaceReady] = useState(false);
  /** effect 안에서 '이미 그렸는지'를 보려고 두는 같은 값 (의존성에 넣지 않는다) */
  const workspaceReadyRef = useRef(false);
  /** 지난번에 가계부 목록을 그린 계정 — 세션 객체만 새로 와도 화면을 다시 그리지 않는다. */
  const workspaceOwnerRef = useRef('');

  const [entries, setEntries] = useState<BudgetEntry[]>(() =>
    isGuestMode() ? [] : readEntriesCache(readLedgerId()),
  );
  const [calendar, setCalendar] = useState<CalendarEvent[]>(() =>
    isGuestMode() ? [] : readCalendarCache(readLedgerId()),
  );
  const [calendarNote, setCalendarNote] = useState<string | null>(null);
  const [sync, setSync] = useState<SyncState>('loading');
  const [syncedAt, setSyncedAt] = useState<number | null>(null);

  const [view, setView] = useState<AppView>(readView);
  /** 여행계획 상세를 열었는지 — 머리 초대·나가기 아이콘과 메뉴 가장자리 제스처를 가리려고 App 이 함께 든다 */
  const [tripDetailOpen, setTripDetailOpen] = useState(false);
  /** 머리 `여행계획` 제목 옆 초대 아이콘 → TravelPlanView 초대 창 열기 신호 (v1.18.8) */
  const [tripInviteSignal, setTripInviteSignal] = useState(0);
  /** 머리 `재무결산` 제목 옆 초대 아이콘 → RecurringView 초대 창 열기 신호 */
  const [recurringInviteSignal, setRecurringInviteSignal] = useState(0);
  /** 재무결산 초대 가능 여부(주인장) — RecurringView가 알려 준다 */
  const [recurringCanInvite, setRecurringCanInvite] = useState(false);
  /** 재무결산을 함께 보는 사람 이름 — RecurringView가 알려 준다 (머리 아바타) */
  const [recurringMateNames, setRecurringMateNames] = useState<string[]>([]);
  /** 재무결산 금액 가리기 — 머리 오른쪽 눈 단추로 켜고 끈다 */
  const [maskRecurring, setMaskRecurring] = useMaskRecurring();
  /** 머리 `요리일지` 제목 옆 초대 아이콘 → CookbookView 초대 창 열기 신호 */
  const [cookbookInviteSignal, setCookbookInviteSignal] = useState(0);
  const [cookbookCanInvite, setCookbookCanInvite] = useState(false);
  const [cookbookMateNames, setCookbookMateNames] = useState<string[]>([]);
  const [tripLeaveSignal, setTripLeaveSignal] = useState(0);
  const [tripMateNames, setTripMateNames] = useState<string[]>([]);
  /* 여행 상세는 주소가 바뀌지 않는 화면이라, 열 때 브라우저 기록을 한 칸 쌓아 둔다.
     그래야 PC 브라우저 뒤로가기가 앱을 떠나거나 아무 일도 하지 않고 여행 목록으로 돌아가고,
     앞으로가기를 누르면 상세로 다시 들어온다. */
  const viewRef = useRef(view);
  const tripDetailOpenRef = useRef(false);
  const tripHistoryBackPendingRef = useRef(false);
  const tripHistoryIgnorePopRef = useRef(false);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const historyIsTripDetail = useCallback(() => {
    const state = window.history.state as { rbTripDetail?: unknown } | null;
    return state?.rbTripDetail === true;
  }, []);
  const handleTripDetailOpenChange = useCallback(
    (open: boolean) => {
      tripDetailOpenRef.current = open;
      setTripDetailOpen(open);
      if (open) {
        /* 화면에서 닫아 기록 이동이 아직 끝나지 않았는데 곧바로 다른 여행을 열면,
           그 이동이 새 상세를 닫지 않게 기록을 새로 쌓고 다음 popstate 한 번은 건너뛴다. */
        if (!historyIsTripDetail() || tripHistoryBackPendingRef.current) {
          if (tripHistoryBackPendingRef.current) tripHistoryIgnorePopRef.current = true;
          tripHistoryBackPendingRef.current = false;
          window.history.pushState({ rbTripDetail: true }, '', window.location.href);
        }
      } else if (historyIsTripDetail() && !tripHistoryBackPendingRef.current) {
        /* 가장자리 스와이프 등으로 화면에서 닫을 때도 쌓아 둔 기록을 함께 되돌린다.
           남겨 두면 다음 브라우저 뒤로가기가 목록에서 한 번 헛돈다. */
        tripHistoryBackPendingRef.current = true;
        window.history.back();
      }
    },
    [historyIsTripDetail],
  );
  useEffect(() => {
    if (shareToken) return;
    const onPopState = (event: PopStateEvent) => {
      if (tripHistoryIgnorePopRef.current) {
        tripHistoryIgnorePopRef.current = false;
        tripHistoryBackPendingRef.current = false;
        const state = event.state as { rbTripDetail?: unknown } | null;
        if (tripDetailOpenRef.current && viewRef.current === 'trip' && state?.rbTripDetail !== true) {
          window.history.pushState({ rbTripDetail: true }, '', window.location.href);
        }
        return;
      }
      tripHistoryBackPendingRef.current = false;
      const state = event.state as { rbTripDetail?: unknown } | null;
      const open = viewRef.current === 'trip' && state?.rbTripDetail === true;
      tripDetailOpenRef.current = open;
      setTripDetailOpen(open);
      window.requestAnimationFrame(() => window.scrollTo(0, 0));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [shareToken]);
  useEffect(() => {
    if (view !== 'trip' && tripDetailOpen) handleTripDetailOpenChange(false);
  }, [view, tripDetailOpen, handleTripDetailOpenChange]);
  /** 사이드 패널에서 같은 메뉴를 다시 골라도 스크롤을 맨 위로 되돌리는 신호 */
  const [viewScrollReset, setViewScrollReset] = useState(0);
  const firstScrollResetRef = useRef(true);
  /* 메뉴(또는 가계부)를 바꾸면 새 화면은 맨 위부터 보여 준다.
     문서 스크롤은 화면이 바뀌어도 그대로 남아, 아래쪽을 보던 위치에서
     다음 메뉴가 열리는 문제가 있었다. 그리기 전에 올려 깜빡임도 없앤다. */
  useLayoutEffect(() => {
    if (firstScrollResetRef.current) {
      firstScrollResetRef.current = false;
      return;
    }
    window.scrollTo(0, 0);
  }, [view, currentLedgerId, viewScrollReset]);
  const [period, setPeriod] = useState<string>(readPeriod);
  const [schedulePeriod, setSchedulePeriod] = useState<string>(readPeriod);
  /** 달력에서 고른 날 — null 이면 이 달 전체 일정을 보여 준다. */
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [eventDialog, setEventDialog] = useState<{ initial: CalendarEvent | null } | null>(null);

  const [filter, setFilter] = useState<Filter>(readFilter);
  const [query, setQuery] = useState('');
  /** 지출 달력에서 고른 날 — 있으면 달력 바로 아래에 그 날 세부 내역을 보여 준다. */
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  /** 오른쪽 아래 + 로 여는 내역 추가 시트 */
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetEntry | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BudgetEntry | null>(null);
  const [askLeave, setAskLeave] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [infoKind, setInfoKind] = useState<InfoKind | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  /* 오프라인 모드 — 인터넷이 끊기면 자동 진입, 다시 연결되면 모아 둔 변경을 올린다 */
  const [online, setOnline] = useState<boolean>(isOnline);
  const [pendingOps, setPendingOps] = useState(0);
  /* 재연결 때 여행·재무결산·요리일지 화면을 다시 열어 진입 동기화를 다시 돌리는 신호 */
  const [onlineTick, setOnlineTick] = useState(0);
  const [shareBusy, setShareBusy] = useState(false);

  const [gcalToken, setGcalToken] = useState<string | null>(() =>
    isGcalReleased() ? null : readCachedGcalToken(),
  );
  /** My Page 에서 '연동 해제'를 눌러 둔 상태 */
  const [gcalReleased, setGcalReleased] = useState<boolean>(() => isGcalReleased());
  /** 나에게 열려 있는 구글 캘린더 목록 (내 캘린더 + 공유 캘린더) */
  const [gcalCalendars, setGcalCalendars] = useState<GcalCalendar[]>([]);
  /** 목록·읽기 권한이 없어 다시 연결해야 하는 상태인지 */
  const [gcalNeedsReconnect, setGcalNeedsReconnect] = useState(false);
  const [push, setPush] = useState(() => {
    const prefs = readPushPrefs();
    return {
      on: false,
      busy: false,
      testing: false,
      note: null as string | null,
      /** 이 기기로 받을 알림 종류 — 가계부 알림 / 일정 알림 */
      budget: prefs.budget,
      calendar: prefs.calendar,
      calendarTime: prefs.calendarTime,
      prefsBusy: false,
      prefsNote: null as string | null,
      prefsNoteWarn: false,
    };
  });

  const [showBoot, setShowBoot] = useState(true);
  const [bootLeaving, setBootLeaving] = useState(false);
  /** 방침·약관 동의 화면을 다시 그리기 위한 표시 (동의는 localStorage 에 남는다) */
  const [, setConsentTick] = useState(0);
  const [, setOnboardTick] = useState(0);
  const [onboardedOnce, setOnboardedOnce] = useState(false);

  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const entriesRef = useRef<BudgetEntry[]>([]);
  const gcalTokenRef = useRef<string | null>(gcalToken);
  const mirroredRef = useRef<string>('');

  useEffect(() => {
    workspaceReadyRef.current = workspaceReady;
  }, [workspaceReady]);

  useEffect(() => {
    entriesRef.current = entries;
    /* 추가·삭제 직후 값도 기기 캐시에 남긴다 (다음에 열 때 바로 보이게).
       아직 DB를 못 읽은 빈 목록으로 캐시를 덮지 않는다. */
    if (!guestMode && currentLedgerId && entries.length > 0 &&
        entries.every((entry) => entry.ledger_id === currentLedgerId)) {
      writeEntriesCache(currentLedgerId, entries);
    }
  }, [entries, currentLedgerId, guestMode]);

  useEffect(() => {
    gcalTokenRef.current = gcalToken;
  }, [gcalToken]);

  useEffect(() => {
    if (!guestMode && currentLedgerId && calendar.length > 0 &&
        calendar.every((event) => event.ledger_id === currentLedgerId)) {
      writeCalendarCache(currentLedgerId, calendar);
    }
  }, [calendar, currentLedgerId, guestMode]);

  const email = guestMode ? '' : myEmail(session ?? null);
  const ledgerIdRef = useRef(currentLedgerId);
  const sessionRef = useRef<Session | null | undefined>(undefined);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  useEffect(() => {
    ledgerIdRef.current = currentLedgerId;
  }, [currentLedgerId]);

  // 계정이 바뀌면 그 계정 기준으로 첫 사용 안내를 다시 판단한다.
  useEffect(() => {
    setOnboardedOnce(false);
  }, [email]);

  // 왼쪽 가장자리에서 오른쪽으로 쓸면(fade) 사이드 메뉴를 연다.
  // 단, 여행 상세에서는 같은 제스처가 목록으로 돌아가기(EdgeSwipeBack)라 메뉴를 열지 않는다.
  // 추가·수정 팝업·시트가 열려 있을 때도 열지 않는다 — 바디 잠금(is-locked)은
  // 요리일지·재무결산·일정 팝업처럼 걸지 않는 화면이 있어, 열린 모달 자체를 본다.
  useEffect(() => {
    if (shareToken) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;
    const modalOpen = () =>
      document.body.classList.contains('is-locked') ||
      document.querySelector('[aria-modal="true"]') !== null;
    const onStart = (event: TouchEvent) => {
      // 메뉴·팝업·시트가 열려 있으면 건드리지 않는다.
      if (sideOpen || (view === 'trip' && tripDetailOpen) || modalOpen()) {
        tracking = false;
        return;
      }
      const touch = event.touches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = startX <= 36;
    };
    const onEnd = (event: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      // 스와이프 도중 팝업이 열렸으면 메뉴를 열지 않는다.
      if (modalOpen()) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      const horizontal = Math.abs(dx) > Math.abs(dy) * 1.3;
      if (horizontal && dx >= 52) setSideOpen(true);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchend', onEnd);
    };
  }, [sideOpen, shareToken, view, tripDetailOpen]);

  const showToast = useCallback((text: string) => setToast(text), []);

  /* ---------------------------------------------------------------- 로그인 */

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) setSession(data.session ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next ?? null);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // 구글 캘린더 연결을 위해 다시 로그인하고 돌아오면 provider_token 이 있다.
  // 다만 사용자가 My Page 에서 '연동 해제'를 눌렀으면 저절로 다시 붙지 않게 둔다.
  useEffect(() => {
    if (!session?.provider_token) return;
    if (isGcalReleased()) return;
    cacheGcalToken(session.provider_token);
    setGcalToken(session.provider_token);
  }, [session]);

  /* ------------------------------------------------------------ 가계부 목록 */

  const loadWorkspace = useCallback(async (address: string, keep?: string): Promise<boolean> => {
    try {
      const list = await fetchLedgers();
      const rows = await fetchMembers(list.map((ledger) => ledger.id));
      setLedgers(list);
      setMembers(rows);
      writeLedgersCache(list, rows);

      const lower = address.trim().toLowerCase();
      const mine = list.filter(
        (ledger) =>
          ledger.owner_email.trim().toLowerCase() === lower ||
          rows.some(
            (member) =>
              member.ledger_id === ledger.id && member.email.trim().toLowerCase() === lower,
          ),
      );
      const pool = mine.length ? mine : list;
      const kept = keep ?? ledgerIdRef.current ?? readLedgerId();
      const next = pool.some((ledger) => ledger.id === kept) ? kept : (pool[0]?.id ?? '');
      setCurrentLedgerId(next);
      return next !== '';
    } catch {
      setSync('error');
      return false;
    } finally {
      setWorkspaceReady(true);
    }
  }, []);

  useEffect(() => {
    if (shareToken) return;
    if (session === undefined) return;
    if (session === null) {
      if (guest) {
        const store = loadGuestWorkspace();
        workspaceOwnerRef.current = 'guest';
        setLedgers(store.ledgers);
        setMembers(store.members);
        setCurrentLedgerId(store.currentLedgerId);
        setSync('ok');
        setWorkspaceReady(true);
        return;
      }
      workspaceOwnerRef.current = '';
      setLedgers([]);
      setMembers([]);
      setEntries([]);
      setCurrentLedgerId('');
      setSync('loading');
      setWorkspaceReady(false);
      return;
    }
    if (guest) {
      /* 로그인하면 게스트 모드는 끈다 — 게스트 데이터는 그대로 남고 계정과 섞이지 않는다 */
      setGuestMode(false);
      setGuest(false);
    }
    // 같은 계정의 세션 객체만 새로 온 경우(토큰 갱신·화면 복귀) — 이미 그린 화면을 그대로 두고
    // 가계부 목록만 조용히 맞춘다. 여기서 workspaceReady 를 내리면 '로딩중'이 매번 다시 뜬다.
    const sameAccount = workspaceReadyRef.current && workspaceOwnerRef.current === email;
    workspaceOwnerRef.current = email;
    if (sameAccount) {
      void loadWorkspace(email, ledgerIdRef.current);
      return;
    }
    setWorkspaceReady(false);
    setSync('loading');
    void loadWorkspace(email);
  }, [session, email, loadWorkspace, shareToken, guest]);

  useEffect(() => {
    if (guestMode) return;
    try {
      if (currentLedgerId) localStorage.setItem(K_LEDGER, currentLedgerId);
    } catch {
      /* 기억 못 해도 이번 화면은 그대로 돈다 */
    }
  }, [currentLedgerId, guestMode]);

  /* ---------------------------------------------------------------- 내역 */

  const refresh = useCallback(async (silent: boolean): Promise<void> => {
    const ledgerId = ledgerIdRef.current;
    if (!ledgerId) return;
    if (isGuestMode() && !sessionRef.current) {
      const store = loadGuestWorkspace();
      setEntries(store.entries.filter((entry) => entry.ledger_id === ledgerId));
      setSync('ok');
      setSyncedAt(Date.now());
      return;
    }
    if (!silent) setSync('loading');
    try {
      const list = applyEntryOps(await fetchEntries(ledgerId), ledgerId, myEmail(sessionRef.current ?? null));
      if (ledgerIdRef.current !== ledgerId) return;
      const previous = entriesRef.current;
      const changed =
        previous.length !== list.length ||
        previous.some((entry, index) => entrySignature(entry) !== entrySignature(list[index]));
      if (changed) setEntries(list);
      writeEntriesCache(ledgerId, list);
      setSync('ok');
      setSyncedAt(Date.now());
    } catch {
      setSync(entriesRef.current.length > 0 ? 'stale' : 'error');
    }
  }, []);

  /* 오프라인 → 온라인: 모아 둔 변경을 올리고 최신을 내려받는다.
     여행·재무결산·요리일지는 진입 때 동기화하는 구조라, 팝업이 없을 때만
     화면을 다시 열어 그 동기화(사진 올리기 포함)를 다시 돌린다. */
  useEffect(() => {
    setPendingOps(pendingCount(email));
    if (!email || guestMode) return;
    let alive = true;
    const syncNow = async (announce: boolean) => {
      const result = await flushOutbox(email);
      if (!alive) return;
      setPendingOps(result.remaining);
      if (result.flushed > 0 || result.skipped > 0) {
        void refresh(true);
        if (announce) showToast(tr('다시 연결돼 오프라인 변경을 동기화했어요.'));
      }
    };
    if (isOnline()) void syncNow(false);
    const onOnline = () => {
      setOnline(true);
      void syncNow(true);
      const modalOpen =
        document.body.classList.contains('is-locked') ||
        document.querySelector('[aria-modal="true"]') !== null;
      if (!modalOpen && !tripDetailOpenRef.current) setOnlineTick((tick) => tick + 1);
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      alive = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [email, guestMode, refresh, showToast]);

  /** 구글 캘린더에서 이 달 앞뒤 일정을 받아 표에 미러링한다(한 달에 한 번). */
  const mirrorGoogle = useCallback(async (ledgerId: string, list: CalendarEvent[], month: string) => {
    const key = `${ledgerId}:${month}`;
    if (mirroredRef.current === key || list.length === 0) return;
    mirroredRef.current = key;
    try {
      await Promise.allSettled(list.map((event) => saveCalendarEvent(event)));
    } catch {
      /* 미러링은 조용히 실패해도 화면은 구글에서 받은 값으로 돈다 */
    }
  }, []);

  const loadCalendar = useCallback(
    async (ledgerId: string, month: string): Promise<void> => {
      if (isGuestMode() && !sessionRef.current) {
        const store = loadGuestWorkspace();
        setCalendar(store.calendar.filter((event) => event.ledger_id === ledgerId));
        setGcalCalendars([]);
        setGcalNeedsReconnect(false);
        setCalendarNote(null);
        return;
      }
      const from = `${shiftMonth(month, -2)}-01`;
      const to = `${shiftMonth(month, 2)}-28`;
      let cached: CalendarEvent[] = [];
      try {
        cached = applyEventOps(await fetchCalendarEvents(ledgerId, from, to), ledgerId, myEmail(sessionRef.current ?? null));
        if (ledgerIdRef.current !== ledgerId) return;
        setCalendar(cached);
        writeCalendarCache(ledgerId, cached);
      } catch {
        if (ledgerIdRef.current !== ledgerId) return;
        /* 오프라인 — 기기에 저장해 둔 일정과 아직 안 올라간 변경을 보여 준다 */
        setCalendar(
          applyEventOps(readCalendarCache(ledgerId), ledgerId, myEmail(sessionRef.current ?? null)),
        );
      }

      const token = gcalTokenRef.current;
      if (!token) {
        setGcalCalendars([]);
        setGcalNeedsReconnect(false);
        return;
      }

      // 1) 내 캘린더 + 나에게 공유된 캘린더 목록 (가족 `Family` 캘린더까지)
      let targets: GcalSource[] = [];
      let listBlocked: 'scope' | 'other' | null = null;
      try {
        const calendars = await listGcalCalendars(token);
        if (ledgerIdRef.current !== ledgerId || gcalTokenRef.current !== token) return;
        setGcalCalendars(calendars);
        targets = calendarsToSync(calendars);
        setGcalNeedsReconnect(false);
      } catch (failure) {
        if (ledgerIdRef.current !== ledgerId || gcalTokenRef.current !== token) return;
        if (failure instanceof GcalAuthError) {
          clearCachedGcalToken();
          setGcalToken(null);
          setGcalCalendars([]);
          setGcalNeedsReconnect(true);
          setCalendarNote(tr('구글 캘린더 연결이 만료됐어요. 다시 연결하면 최신 일정을 가져와요.'));
          return;
        }
        // 목록 권한(calendar.readonly)이 없어도 내 기본 캘린더 일정은 읽을 수 있다.
        listBlocked = failure instanceof GcalScopeError ? 'scope' : 'other';
        setGcalCalendars([]);
        setGcalNeedsReconnect(failure instanceof GcalScopeError);
        targets = [{ id: PRIMARY_CALENDAR, summary: '' }];
      }

      // 2) 캘린더마다 이 달 앞뒤 일정을 받아 하나로 합친다.
      const settled = await Promise.allSettled(
        targets.map(async (calendar) => ({
          calendar,
          items: await listGcalEvents(token, from, to, calendar.id),
        })),
      );
      if (ledgerIdRef.current !== ledgerId || gcalTokenRef.current !== token) return;

      const live: CalendarEvent[] = [];
      let expired = false;
      let skipped = 0;
      settled.forEach((result) => {
        if (result.status === 'rejected') {
          if (result.reason instanceof GcalAuthError) expired = true;
          else skipped += 1;
          return;
        }
        const { calendar, items } = result.value;
        items.forEach((item) => {
          const event = gcalToEvent(item, ledgerId, calendar);
          if (event) live.push(event);
        });
      });

      if (expired) {
        clearCachedGcalToken();
        setGcalToken(null);
        setGcalNeedsReconnect(true);
        setCalendarNote(tr('구글 캘린더 연결이 만료됐어요. 다시 연결하면 최신 일정을 가져와요.'));
        return;
      }

      setCalendar([...live, ...cached.filter((event) => !event.gcal_id)]);

      if (listBlocked === 'scope') {
        setCalendarNote(
          tr('지금은 내 캘린더 일정만 보여요. 다시 연결하면 가족 캘린더까지 함께 보여 드려요.'),
        );
      } else if (listBlocked === 'other') {
        setCalendarNote(tr('캘린더 목록을 불러오지 못해 내 캘린더만 보여 드려요.'));
      } else if (skipped > 0) {
        setCalendarNote(tr('{n}개 캘린더는 볼 권한이 없어 건너뛰었어요.', { n: skipped }));
      } else {
        setCalendarNote(null);
      }
      void mirrorGoogle(ledgerId, live, month);
    },
    [mirrorGoogle],
  );

  useEffect(() => {
    if (!currentLedgerId) {
      setEntries([]);
      setCalendar([]);
      return;
    }
    const cached = guestMode ? [] : readEntriesCache(currentLedgerId);
    setEntries(cached);
    entriesRef.current = cached;
    setSync('loading');
    void refresh(false);
    void loadCalendar(currentLedgerId, schedulePeriod);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLedgerId, refresh, loadCalendar]);

  useEffect(() => {
    if (!currentLedgerId) return;
    void loadCalendar(currentLedgerId, schedulePeriod);
  }, [currentLedgerId, schedulePeriod, loadCalendar]);

  // 두 사람 이상이 같이 쓰므로, 다른 기기에서 넣은 내역이 바로 보이도록 실시간으로 받는다.
  useEffect(() => {
    if (!currentLedgerId || guestMode) return;
    let timer = 0;
    const stop = subscribeLedger(currentLedgerId, () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void refresh(true);
        void loadWorkspace(email, currentLedgerId);
      }, 250);
    });
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [currentLedgerId, refresh, loadWorkspace, email, guestMode]);

  // 장부로 다시 돌아오면 최신 내역을 불러온다.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void refresh(true);
      if (currentLedgerId) void loadCalendar(currentLedgerId, schedulePeriod);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh, loadCalendar, currentLedgerId, schedulePeriod]);

  // 뒤로가기·탭 복귀로 화면이 되살아나면(bfcache) 화면은 그대로 두고 값만 조용히 맞춘다.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      void refresh(true);
      if (currentLedgerId) void loadCalendar(currentLedgerId, schedulePeriod);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [refresh, loadCalendar, currentLedgerId, schedulePeriod]);

  useEffect(() => {
    try {
      sessionStorage.setItem(K_PERIOD, period);
    } catch {
      /* 저장 못 해도 화면은 그대로 돈다 */
    }
    // 달이 바뀌면 고른 날·추가 시트의 날짜 기본값도 그 달 기준으로 다시 잡는다.
    setDayFilter(null);
    setAddOpen(false);
  }, [period]);

  useEffect(() => {
    try {
      sessionStorage.setItem(K_FILTER, filter);
    } catch {
      /* 저장 못 해도 화면은 그대로 돈다 */
    }
  }, [filter]);

  useEffect(() => {
    try {
      sessionStorage.setItem(K_VIEW, view);
    } catch {
      /* nothing */
    }
  }, [view]);

  // 구글 캘린더 연결을 마치고 돌아왔으면 일정관리 화면으로.
  useEffect(() => {
    if (!session) return;
    let wanted = '';
    try {
      wanted = sessionStorage.getItem(K_AFTER_LOGIN) ?? '';
      if (wanted) sessionStorage.removeItem(K_AFTER_LOGIN);
    } catch {
      /* nothing */
    }
    if (wanted === 'calendar') setView('calendar');
  }, [session]);

  /* ------------------------------------------------------------ 파생 값 */

  const currentLedger = useMemo(
    () => ledgers.find((ledger) => ledger.id === currentLedgerId) ?? null,
    [ledgers, currentLedgerId],
  );

  const currentMembers = useMemo(
    () => members.filter((member) => member.ledger_id === currentLedgerId),
    [members, currentLedgerId],
  );

  const people = useMemo(() => personNames(currentMembers, entries), [currentMembers, entries]);

  const myName = useMemo(
    () => (guestMode ? '게스트' : email ? myDisplayName(currentMembers, email) : '나'),
    [currentMembers, email, guestMode],
  );

  const myRole = useMemo(
    () => (guestMode ? 'owner' : myRoleIn(currentMembers, currentLedger?.owner_email, email)),
    [currentMembers, currentLedger, email, guestMode],
  );
  const isOwner = myRole === 'owner';
  const canWrite = myRole !== 'viewer';

  // 내 이름을 profiles 에 남겨, 다음에 초대할 때 상대가 이름을 찾을 수 있게.
  useEffect(() => {
    if (!email || !currentMembers.length) return;
    void syncProfile(email, myName);
  }, [email, myName, currentMembers.length]);

  const monthEntries = useMemo(() => filterByMonth(entries, period), [entries, period]);
  const peopleForMonth = useMemo(() => {
    const set = new Set<string>(people);
    monthEntries.forEach((entry) => set.add(entry.person));
    return [...set];
  }, [people, monthEntries]);

  const totals = useMemo(() => totalsOf(monthEntries, peopleForMonth), [monthEntries, peopleForMonth]);
  /** 아래 내역 목록 — 작성자 필터와 검색어만 적용한 이번 달 전체 */
  const monthVisible = useMemo(() => {
    const byFilter = filter === ALL_FILTER ? monthEntries : monthEntries.filter((entry) => entry.person === filter);
    return searchEntries(byFilter, query);
  }, [monthEntries, filter, query]);
  /** 지출 달력에서 고른 날의 세부 내역 — 달력 바로 아래에 보여 준다 */
  const dayEntries = useMemo(
    () => (dayFilter ? monthEntries.filter((entry) => entry.tx_date === dayFilter) : []),
    [monthEntries, dayFilter],
  );

  const defaultDate = period === currentMonth() ? todayISO() : `${period}-01`;
  const defaultPerson = useMemo(() => {
    const last = readLastPerson();
    if (last && people.includes(last)) return last;
    if (people.includes(myName)) return myName;
    return people[0] ?? myName;
  }, [people, myName]);

  /** 추가 시트에 처음 채워 둘 값 — 고른 날이 있으면 그 날짜로 연다. */
  const addDraft = useMemo<EntryDraft>(
    () => ({
      tx_type: 'expense',
      amount: '',
      tx_date: dayFilter ?? defaultDate,
      person: defaultPerson,
      category: '식비',
      memo: '',
    }),
    [dayFilter, defaultDate, defaultPerson],
  );

  const openAdd = useCallback(() => setAddOpen(true), []);

  /* -------------------------------------------------------------- 쓰기 */

  const handleSave = useCallback(
    async (draft: EntryDraft, base: BudgetEntry | null): Promise<string | null> => {
      if (!currentLedgerId) return tr('가계부를 먼저 골라 주세요.');
      if (!canWrite) return tr('읽기 전용이라 내역을 고칠 수 없어요.');
      try {
        const built = buildEntry(draft, currentLedgerId, base);
        const saved = guestMode
          ? (() => {
              const store = loadGuestWorkspace();
              updateGuestWorkspace({
                entries: [...store.entries.filter((item) => item.id !== built.id), built],
              });
              return built;
            })()
          : !isOnline()
            ? (() => {
                setPendingOps(
                  queueOp({ kind: 'entry-upsert', email, at: new Date().toISOString(), entry: built }),
                );
                return built;
              })()
            : await upsertEntry(built);
        setEntries((prev) => sortEntries([...prev.filter((item) => item.id !== saved.id), saved]));
        setSync('ok');
        setSyncedAt(Date.now());
        try {
          sessionStorage.setItem(K_LAST_PERSON, saved.person);
        } catch {
          /* 다음에 누가 썼는지만 기억하는 값이라 실패해도 괜찮다 */
        }
        if (base) {
          /* v1.18.0 — 수정은 어느 화면이든 `수정 완료` 한 줄만 */
          setEditing(null);
          showToast(!guestMode && !isOnline() ? tr('오프라인 · 기기에 저장했어요.') : tr('수정 완료'));
        } else {
          // 저장한 달이 화면에 보이도록 기간을 맞추고, 추가 시트는 닫는다.
          setPeriod(monthOf(saved.tx_date));
          setAddOpen(false);
          showToast(!guestMode && !isOnline() ? tr('오프라인 · 기기에 저장했어요.') : tr('내역을 저장했어요.'));
        }
        return null;
      } catch {
        return tr('저장하지 못했어요. 연결을 확인하고 다시 해 주세요.');
      }
    },
    [currentLedgerId, canWrite, showToast, guestMode, email],
  );

  const handleDelete = useCallback(
    async (entry: BudgetEntry): Promise<void> => {
      try {
        if (guestMode) {
          const store = loadGuestWorkspace();
          updateGuestWorkspace({ entries: store.entries.filter((item) => item.id !== entry.id) });
        } else if (!isOnline()) {
          /* 삭제 기록을 큐에 남겨 온라인 때 서버 행을 지운다 — 되살아나지 않게 */
          setPendingOps(
            queueOp({
              kind: 'entry-delete',
              email,
              at: new Date().toISOString(),
              id: entry.id,
              ledgerId: entry.ledger_id,
            }),
          );
        } else {
          await deleteEntry(entry.id);
        }
        setEntries((prev) => prev.filter((item) => item.id !== entry.id));
        setSync('ok');
        setSyncedAt(Date.now());
        setEditing(null);
        setPendingDelete(null);
        showToast(tr('내역을 지웠어요.'));
      } catch {
        setSync('error');
        setPendingDelete(null);
      }
    },
    [guestMode, showToast, email],
  );

  /* ------------------------------------------------------------ 일정 */

  const handleSaveEvent = useCallback(
    async (draft: EventDraft, base: CalendarEvent | null): Promise<string | null> => {
      if (!currentLedgerId) return tr('가계부를 먼저 골라 주세요.');
      if (!canWrite) return tr('읽기 전용이라 일정을 고칠 수 없어요.');

      const token = guestMode || !isOnline() ? null : gcalTokenRef.current;
      const baseParts = base?.gcal_id ? splitGcalId(base.gcal_id) : null;
      // 고치는 일정은 원래 있던 캘린더에, 새 일정은 고른 캘린더(기본: 내 캘린더)에.
      const calendarId = baseParts?.calendarId ?? (draft.calendar_id || PRIMARY_CALENDAR);
      let gcalId: string | null = base?.gcal_id ?? null;
      if (token) {
        try {
          if (base?.gcal_id) {
            const saved = await updateGcalEvent(token, base.gcal_id, draft);
            gcalId = joinGcalId(calendarId, saved.id ?? baseParts?.eventId ?? '') || gcalId;
          } else {
            const saved = await createGcalEvent(token, draft, calendarId);
            gcalId = joinGcalId(calendarId, saved.id ?? '') || null;
          }
        } catch (failure) {
          if (failure instanceof GcalAuthError) {
            clearCachedGcalToken();
            setGcalToken(null);
            setGcalNeedsReconnect(true);
            setCalendarNote(tr('구글 캘린더 연결이 만료됐어요. 다시 연결하면 구글에도 함께 저장돼요.'));
          } else if (failure instanceof GcalScopeError) {
            setGcalNeedsReconnect(true);
            setCalendarNote(tr('이 캘린더에 쓸 권한이 없어요. 다시 연결하면 함께 저장돼요.'));
          } else {
            setCalendarNote(tr('구글 캘린더에 저장하지 못해 이 가계부에만 남겼어요.'));
          }
        }
      }

      const id =
        base?.id ??
        (gcalId
          ? mirroredEventId(currentLedgerId, gcalId)
          : `e_${currentLedgerId.replace(/-/g, '').slice(0, 8)}_${Date.now().toString(36)}${Math.random()
              .toString(36)
              .slice(2, 6)}`);
      const source = gcalCalendars.find((calendar) => calendar.id === calendarId);
      const event: CalendarEvent = {
        id,
        ledger_id: currentLedgerId,
        title: draft.title,
        start_date: draft.date,
        end_date: draft.date,
        is_all_day: draft.all_day,
        start_time: draft.all_day ? null : draft.start_time,
        end_time: draft.all_day ? null : draft.end_time,
        gcal_id: gcalId,
        owner_tag: gcalId
          ? calendarLabel(source ?? { id: calendarId, summary: calendarShortName(calendarId) })
          : myName,
      };
      try {
        const saved = guestMode
          ? (() => {
              const store = loadGuestWorkspace();
              updateGuestWorkspace({
                calendar: [...store.calendar.filter((item) => item.id !== event.id), event],
              });
              return event;
            })()
          : !isOnline()
            ? (() => {
                setPendingOps(
                  queueOp({ kind: 'event-upsert', email, at: new Date().toISOString(), event }),
                );
                return event;
              })()
            : await saveCalendarEvent(event);
        const next = saved ?? event;
        setCalendar((prev) => [
          ...prev.filter(
            (item) => item.id !== next.id && (!next.gcal_id || item.gcal_id !== next.gcal_id),
          ),
          next,
        ]);
        setEventDialog(null);
        const where =
          gcalId && calendarId !== PRIMARY_CALENDAR
            ? tr('「{name}」 캘린더에 ', { name: source?.summary ?? calendarShortName(calendarId) })
            : '';
        showToast(base ? tr('수정 완료') : tr('{where}일정을 저장했어요.', { where }));
        return null;
      } catch {
        return tr('일정을 저장하지 못했어요. 연결을 확인하고 다시 해 주세요.');
      }
    },
    [currentLedgerId, canWrite, myName, showToast, gcalCalendars, guestMode, email],
  );

  const handleDeleteEvent = useCallback(
    async (event: CalendarEvent): Promise<string | null> => {
      if (!canWrite) return tr('읽기 전용이라 일정을 지울 수 없어요.');
      const token = guestMode || !isOnline() ? null : gcalTokenRef.current;
      if (token && event.gcal_id) {
        try {
          await deleteGcalEvent(token, event.gcal_id);
        } catch (failure) {
          if (failure instanceof GcalAuthError) {
            clearCachedGcalToken();
            setGcalToken(null);
            setGcalNeedsReconnect(true);
            setCalendarNote(tr('구글 캘린더 연결이 만료됐어요. 다시 연결한 뒤에 지워 주세요.'));
            return tr('구글 캘린더 연결이 만료됐어요. 다시 연결한 뒤에 지워 주세요.');
          }
          // 남이 만든 일정처럼 구글에서 지울 수 없는 경우 — 표에서만 지우면 다음에 또 나타난다.
          return tr('구글 캘린더에서 지우지 못했어요. 이 일정을 만든 사람만 지울 수 있어요.');
        }
      }
      try {
        if (guestMode) {
          const store = loadGuestWorkspace();
          updateGuestWorkspace({ calendar: store.calendar.filter((item) => item.id !== event.id) });
        } else if (!isOnline()) {
          setPendingOps(
            queueOp({
              kind: 'event-delete',
              email,
              at: new Date().toISOString(),
              id: event.id,
              ledgerId: event.ledger_id,
            }),
          );
        } else {
          await deleteCalendarEvent(event.id);
        }
        setCalendar((prev) => prev.filter((item) => item.id !== event.id));
        setEventDialog(null);
        showToast(tr('일정을 지웠어요.'));
        return null;
      } catch {
        return tr('일정을 지우지 못했어요. 잠시 뒤 다시 해 주세요.');
      }
    },
    [canWrite, showToast, guestMode, email],
  );

  const connectGoogleCalendar = useCallback(async () => {
    // '연동하기'를 눌렀으니 해제 표시를 지우고 새 권한을 받는다.
    clearGcalReleased();
    setGcalReleased(false);
    try {
      sessionStorage.setItem(K_AFTER_LOGIN, 'calendar');
    } catch {
      /* nothing */
    }
    try {
      await signInWithGoogle({ calendar: true });
    } catch (failure) {
      showToast(failure instanceof Error ? failure.message : tr('Google 캘린더를 연결하지 못했어요.'));
    }
  }, [showToast]);

  /**
   * My Page 의 '연동 해제' — 이 브라우저에 담아 둔 캘린더 토큰만 지운다.
   * 이미 표(calendar_events)에 받아 둔 일정은 그대로 두어, 다시 연동하면 이어서 동기화된다.
   * 구글 계정 쪽 권한은 사용자가 원하면 구글 계정 설정에서 직접 해지할 수 있다.
   */
  const disconnectGoogleCalendar = useCallback(() => {
    clearCachedGcalToken();
    markGcalReleased();
    gcalTokenRef.current = null;
    setGcalReleased(true);
    setGcalToken(null);
    setGcalCalendars([]);
    setGcalNeedsReconnect(false);
    setCalendarNote(tr('연결을 해제했어요. 다시 연동하면 언제든 동기화됩니다.'));
    showToast(tr('구글 캘린더 연결을 해제했어요.'));
  }, [showToast]);

  /* ------------------------------------------------------------ 가계부 관리 */

  const handleCreateLedger = useCallback(
    async (name: string): Promise<string | null> => {
      try {
        if (guestMode) {
          const now = new Date().toISOString();
          const ledger = { id: newGuestId('guest-ledger'), name, owner_email: '', created_at: now };
          const store = loadGuestWorkspace();
          const next = updateGuestWorkspace({
            ledgers: [...store.ledgers, ledger],
            members: [
              ...store.members,
              {
                id: newGuestId('guest-member'),
                ledger_id: ledger.id,
                email: '',
                display_name: '게스트',
                role: 'owner' as const,
                created_at: now,
              },
            ],
            currentLedgerId: ledger.id,
          });
          setLedgers(next.ledgers);
          setMembers(next.members);
          setCurrentLedgerId(ledger.id);
          setView('budget');
          setSideOpen(false);
          return null;
        }
        const ledger = await createLedger(name, email, myName);
        await loadWorkspace(email, ledger.id);
        setCurrentLedgerId(ledger.id);
        setView('budget');
        // 서랍을 닫아야 새 가계부 화면이 바로 보인다. (v1.19.3)
        setSideOpen(false);
        void loadCalendar(ledger.id, schedulePeriod);
        return null;
      } catch (failure) {
        // 실패 이유를 숨기면 원인을 알 수 없어, DB 오류 문구를 함께 보여 준다. (v1.19.3)
        const detail = failure instanceof Error ? failure.message.trim() : '';
        return detail
          ? tr('새 가계부를 만들지 못했어요. ({detail})', { detail: detail.slice(0, 300) })
          : tr('새 가계부를 만들지 못했어요. 잠시 뒤 다시 해 주세요.');
      }
    },
    [email, myName, loadWorkspace, loadCalendar, schedulePeriod, guestMode],
  );

  const reloadMembers = useCallback(async () => {
    const rows = await fetchMembers(ledgers.map((ledger) => ledger.id));
    setMembers(rows);
  }, [ledgers]);

  const handleInvite = useCallback(
    async (address: string, displayName: string, role: 'editor' | 'viewer'): Promise<string | null> => {
      if (guestMode) return tr('게스트 모드에서는 초대할 수 없어요. 로그인하면 함께 쓸 수 있어요.');
      if (!currentLedgerId) return tr('가계부를 먼저 골라 주세요.');
      try {
        await addMember(currentLedgerId, address, displayName, role);
        await reloadMembers();
        return null;
      } catch (failure) {
        const text = failure instanceof Error ? failure.message : '';
        if (text.includes('duplicate') || text.includes('23505') || text.includes('unique')) {
          return tr('이미 이 가계부에 있는 주소예요.');
        }
        return tr('초대하지 못했어요. 이메일 주소를 확인해 주세요.');
      }
    },
    [currentLedgerId, reloadMembers, guestMode],
  );

  const handleChangeRole = useCallback(
    async (member: LedgerMember, role: 'editor' | 'viewer'): Promise<string | null> => {
      try {
        await updateMemberRole(member.id, role);
        setMembers((prev) =>
          prev.map((row) => (row.id === member.id ? { ...row, role } : row)),
        );
        return null;
      } catch {
        return tr('권한을 바꾸지 못했어요. DB 의 역할 설정(SQL)을 확인해 주세요.');
      }
    },
    [],
  );

  const handleRemoveMember = useCallback(
    async (member: LedgerMember): Promise<string | null> => {
      try {
        await removeMember(member.id);
        setMembers((prev) => prev.filter((row) => row.id !== member.id));
        return null;
      } catch {
        return tr('내보내지 못했어요. 잠시 뒤 다시 해 주세요.');
      }
    },
    [],
  );

  const handleLeaveLedger = useCallback(async (): Promise<string | null> => {
    if (guestMode) return tr('게스트 모드에서는 나갈 수 없어요.');
    const lower = email.trim().toLowerCase();
    const mine = currentMembers.find((member) => member.email.trim().toLowerCase() === lower);
    if (!mine) return tr('이 가계부의 멤버가 아니에요.');
    try {
      await removeMember(mine.id);
      setMembers((prev) => prev.filter((row) => row.id !== mine.id));
      await loadWorkspace(email);
      return null;
    } catch {
      return tr('가계부에서 나가지 못했어요. 잠시 뒤 다시 해 주세요.');
    }
  }, [email, currentMembers, loadWorkspace, guestMode]);

  const handleSignOut = useCallback(() => {
    setSideOpen(false);
    if (guestMode) {
      setGuestMode(false);
      setGuest(false);
      setView('budget');
      return;
    }
    setWorkspaceReady(false);
    setView('budget');
    clearCachedGcalToken();
    setGcalToken(null);
    void signOutNow();
  }, [guestMode]);

  const handleExport = useCallback(() => {
    if (!monthVisible.length) return;
    downloadCsv(monthVisible, period);
  }, [monthVisible, period]);

  const handleRenameLedger = useCallback(
    async (name: string): Promise<string | null> => {
      if (!currentLedgerId) return tr('가계부를 먼저 골라 주세요.');
      if (!canWrite) return tr('읽기 전용이라 이름을 바꿀 수 없어요.');
      try {
        if (guestMode) {
          const store = loadGuestWorkspace();
          updateGuestWorkspace({
            ledgers: store.ledgers.map((ledger) =>
              ledger.id === currentLedgerId ? { ...ledger, name } : ledger,
            ),
          });
        } else {
          await updateLedgerName(currentLedgerId, name);
        }
        setLedgers((prev) =>
          prev.map((ledger) => (ledger.id === currentLedgerId ? { ...ledger, name } : ledger)),
        );
        showToast(tr('가계부 이름을 바꿨어요.'));
        return null;
      } catch {
        return tr('이름을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.');
      }
    },
    [currentLedgerId, canWrite, showToast, guestMode],
  );

  const handleShare = useCallback(async () => {
    if (guestMode) {
      showToast(tr('게스트 모드에서는 보기 링크를 만들 수 없어요. 로그인하면 만들 수 있어요.'));
      return;
    }
    if (!currentLedgerId || shareBusy) return;
    setShareBusy(true);
    try {
      const link = await createShareLink(currentLedgerId, email, 60);
      const outcome = await shareOrCopy(
        link.url,
        tr('{name} 보기', { name: currentLedger?.name ?? '리치봉봉' }),
      );
      if (outcome === 'copied') showToast(tr('1시간 동안 유효한 보기 링크가 복사됐어요'));
      else if (outcome === 'shared') showToast(tr('1시간 동안 유효한 보기 링크를 공유했어요'));
      else showToast(tr('보기 링크를 만들었어요 · {url}', { url: link.url }));
    } catch (failure) {
      const text = failure instanceof Error ? failure.message : '';
      showToast(
        text === 'share_unavailable'
          ? tr('보기 링크는 Supabase SQL 준비 후에 쓸 수 있어요')
          : tr('보기 링크를 만들지 못했어요. 잠시 뒤 다시 해 주세요.'),
      );
    } finally {
      setShareBusy(false);
    }
  }, [currentLedgerId, email, currentLedger, shareBusy, showToast, guestMode]);

  const closeSide = useCallback(() => {
    setSideOpen(false);
    menuBtnRef.current?.focus({ preventScroll: true });
  }, []);

  // 오른쪽 위 `나가기` — 한 번 묻고 나간 뒤, 실패하면 그 이유를 알려 준다.
  const confirmLeave = useCallback(async () => {
    setAskLeave(false);
    const failure = await handleLeaveLedger();
    if (failure) setToast(failure);
  }, [handleLeaveLedger]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  /* -------------------------------------------------------------- 푸시 */

  useEffect(() => {
    if (shareToken || guestMode || !calendar.length) return;
    void notifyTodayEvents(calendar);
  }, [calendar, shareToken, guestMode]);

  useEffect(() => {
    if (shareToken || guestMode) return;
    let alive = true;
    void pushIsOn().then(async (on) => {
      if (!alive) return;
      setPush((prev) => ({ ...prev, on }));
      if (!on) return;
      // 이 기기 구독을 표에 다시 남기고(행이 사라졌어도 복구), 저장된 설정을 화면에 맞춘다.
      const prefs = await refreshPushSubscription(email);
      if (alive && prefs) {
        setPush((prev) => ({
          ...prev,
          budget: prefs.budget,
          calendar: prefs.calendar,
          calendarTime: prefs.calendarTime,
        }));
      }
    });
    return () => {
      alive = false;
    };
  }, [shareToken, guestMode, email]);

  const togglePush = useCallback(
    async (next: boolean) => {
      setPush((prev) => ({ ...prev, busy: true, note: null, prefsNote: null, prefsNoteWarn: false }));
      if (!next) {
        await disablePush();
        setPush((prev) => ({
          ...prev,
          on: false,
          busy: false,
          testing: false,
          note: tr('이 기기로 오던 푸시 알림을 껐어요.'),
        }));
        return;
      }
      const prefs: PushPrefs = {
        budget: push.budget,
        calendar: push.calendar,
        calendarTime: push.calendarTime,
      };
      const result = await enablePush(email, prefs);
      const notes: Record<string, string> = {
        denied: tr('브라우저에서 알림을 막았어요. 주소창 옆 자물쇠에서 알림을 허용해 주세요.'),
        'no-key': tr('VAPID 키 설정 후 활성화됩니다.'),
        unsupported: tr('이 브라우저는 푸시를 지원하지 않아요.'),
        'save-failed': tr('알림은 허용됐지만 저장하지 못했어요. push_subscriptions 표를 확인해 주세요.'),
        error: tr('푸시를 켜지 못했어요. 잠시 뒤 다시 해 주세요.'),
      };
      setPush((prev) => ({
        ...prev,
        on: result === 'ok',
        busy: false,
        testing: false,
        note: notes[result] ?? (result === 'ok' ? tr('이 기기로 푸시 알림을 받아요.') : null),
      }));
    },
    [email, push.budget, push.calendar, push.calendarTime],
  );

  /** 알림 팝업 — 이 기기로 받을 알림 종류·일정 알림 발송 시각을 저장한다. */
  const savePushPrefs = useCallback(
    async (wanted: PushPrefs) => {
      if (push.prefsBusy) return;
      const before: PushPrefs = {
        budget: push.budget,
        calendar: push.calendar,
        calendarTime: push.calendarTime,
      };
      writePushPrefs(wanted);
      setPush((prev) => ({
        ...prev,
        budget: wanted.budget,
        calendar: wanted.calendar,
        calendarTime: wanted.calendarTime,
        prefsBusy: true,
        prefsNote: null,
        prefsNoteWarn: false,
      }));
      if (!push.on) {
        // 푸시가 꺼져 있으면 서버에 구독이 없어 이 설정이 발송 기준이 되지 않는다.
        // 화면만 바뀐 채 저장된 것처럼 보이지 않게 그 사실을 바로 알린다.
        setPush((prev) => ({
          ...prev,
          prefsBusy: false,
          prefsNote: tr('이 기기 알림을 먼저 켜야 설정한 시각에 일정 알림이 와요.'),
          prefsNoteWarn: true,
        }));
        return;
      }
      const result = await updatePushPrefs(email, wanted);
      if (result === 'ok') {
        setPush((prev) => ({
          ...prev,
          prefsBusy: false,
          // 시각을 바꿨으면 서버에 저장됐다는 것을 바로 보여 준다.
          prefsNote:
            wanted.calendarTime !== before.calendarTime
              ? tr('일정 알림을 {time}에 보내도록 저장했어요.', { time: wanted.calendarTime })
              : null,
          prefsNoteWarn: false,
        }));
        return;
      }
      // 저장하지 못하면 서버에는 예전 값이 그대로 발송 기준이므로 화면도 되돌린다.
      writePushPrefs(before);
      const notes: Record<string, string> = {
        'no-subscription': tr('이 기기의 푸시 구독을 찾지 못했어요. 이 기기 알림을 껐다가 다시 켜 주세요.'),
        'not-ready': tr('알림 설정을 저장하지 못했어요. Supabase 설정이 아직 준비되지 않았어요.'),
        error: tr('알림 설정을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.'),
      };
      setPush((prev) => ({
        ...prev,
        budget: before.budget,
        calendar: before.calendar,
        calendarTime: before.calendarTime,
        prefsBusy: false,
        prefsNote: notes[result] ?? notes.error,
        prefsNoteWarn: true,
      }));
    },
    [email, push.on, push.prefsBusy, push.budget, push.calendar, push.calendarTime],
  );

  const togglePushPref = useCallback(
    (key: PushPrefKey, next: boolean) =>
      savePushPrefs({
        budget: push.budget,
        calendar: push.calendar,
        calendarTime: push.calendarTime,
        [key]: next,
      }),
    [savePushPrefs, push.budget, push.calendar, push.calendarTime],
  );

  /** 일정 알림 발송 시각 (HH:MM) 변경 */
  const changePushTime = useCallback(
    (calendarTime: string) =>
      savePushPrefs({ budget: push.budget, calendar: push.calendar, calendarTime }),
    [savePushPrefs, push.budget, push.calendar],
  );

  /** My Page 의 '테스트 알림 보내기' — 이 계정의 기기로 알림 한 건을 보낸다. */
  const handleTestPush = useCallback(async () => {
    if (push.testing) return;
    setPush((prev) => ({ ...prev, testing: true }));
    const result = await sendTestPush(email);
    setPush((prev) => ({ ...prev, testing: false }));
    if (typeof result === 'object') {
      showToast(tr('테스트 알림을 보냈어요. 잠시 뒤 알림이 오는지 확인해 주세요.'));
      return;
    }
    const notes: Record<string, string> = {
      'no-subscription': tr(
        '이 계정에 등록된 푸시 구독이 없어요. 알림을 켰는지, 이 기기에서 허용했는지 확인해 주세요.',
      ),
      'not-deployed': tr('푸시 발송 함수가 아직 배포되지 않았어요. 잠시 뒤 다시 해 주세요.'),
      error: tr('테스트 알림을 보내지 못했어요. 잠시 뒤 다시 해 주세요.'),
    };
    showToast(notes[result] ?? tr('테스트 알림을 보내지 못했어요.'));
  }, [email, push.testing, showToast]);

  /* ---------------------------------------------------------------- 그리기 */

  // 이미 그려 둔 가계부가 있으면(토큰 갱신·화면 복귀) 로딩 화면을 다시 띄우지 않는다.
  const loading =
    session === undefined ||
    (session !== null && !workspaceReady && !shareToken && ledgers.length === 0);

  useEffect(() => {
    if (shareToken) return;
    if (loading) {
      setShowBoot(true);
      setBootLeaving(false);
      return;
    }
    /* 웹폰트(나눔스퀘어라운드)가 늦게 붙으면 기본 글꼴로 그려진 숫자가
       커졌다가 작아져 보인다. 로딩 화면 뒤에서 글꼴을 먼저 받아 두고
       (최대 0.6초, 글꼴은 index.html 에서 미리 받는다) 그 뒤에 화면을 연다 (v1.18.13). */
    let cancelled = false;
    let timer = 0;
    const leave = () => {
      if (cancelled) return;
      setBootLeaving(true);
      timer = window.setTimeout(() => setShowBoot(false), 120);
    };
    const fonts = document.fonts
      ? Promise.all([
          document.fonts.load('400 16px NanumSquareRound'),
          document.fonts.load('700 16px NanumSquareRound'),
          document.fonts.load('800 16px NanumSquareRound'),
        ]).catch(() => undefined)
      : Promise.resolve();
    Promise.race([fonts, new Promise((resolve) => window.setTimeout(resolve, 600))]).then(leave);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [loading, shareToken]);

  // 첫 화면이 뜬 뒤 한가할 때 메뉴 화면들을 미리 받아, 눌렀을 때 로딩 카드가 깜빡이지 않게 한다.
  useEffect(() => {
    if (shareToken || showBoot || (!session && !guestMode)) return;
    const preload = () => {
      void loadScheduleView().catch(() => undefined);
      void loadTravelPlanView().catch(() => undefined);
      void loadSettingsView().catch(() => undefined);
      void loadBabyPlanView().catch(() => undefined);
      void loadRecurringView().catch(() => undefined);
      void loadCookbookView().catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(preload, 800);
    return () => window.clearTimeout(timer);
  }, [shareToken, showBoot, session, guestMode]);

  // 1시간 보기 링크로 들어온 화면 — 로그인 없이 읽기 전용.
  if (shareToken) {
    return (
      <LazyView>
        <SharedView token={shareToken} />
      </LazyView>
    );
  }

  if (showBoot) {
    return <LoadingScreen leaving={bootLeaving} />;
  }

  if (session === null && !guestMode) {
    return (
      <Login
        notice={urlError ?? undefined}
        onGuest={() => {
          setGuestMode(true);
          setGuest(true);
        }}
      />
    );
  }

  // 로그인 성공 직후, 이 계정으로 처음이면 방침·약관 확인/동의 화면.
  // (기억해 둔 동의는 첫 그림부터 읽어, 매번 한 프레임 깜빡이지 않게 한다.)
  if (session && !hasConsent(email)) {
    return (
      <ConsentGate
        email={email}
        onAgree={() => {
          saveConsent(email);
          setConsentTick((tick) => tick + 1);
        }}
        onDecline={() => {
          setWorkspaceReady(false);
          void signOutNow();
        }}
      />
    );
  }

  const heads = currentMembers.slice(0, 2);
  const memberNames = currentMembers.map((member) => member.display_name).join(', ');

  let syncText = '';
  if (sync === 'error') syncText = t('장부를 불러오지 못했어요 · 잠시 뒤 다시 열어 주세요');
  else if (sync === 'stale') syncText = t('지난번에 불러온 내역을 보고 있어요');

  const noLedger = ledgers.length === 0;
  let title = currentLedger?.name ?? '리치봉봉';
  if (view === 'calendar') title = t('일정관리');
  else if (view === 'settings') title = t('설정');
  else if (view === 'baby') title = t('2세 계획 준비');
  else if (view === 'trip') title = t('여행계획');
  else if (view === 'recurring') title = t('재무결산');
  else if (view === 'cookbook') title = t('요리일지');

  let subtitle = t('함께 쓰는 경비 기록');
  if (view === 'calendar') subtitle = t('{name} · 가족 일정', { name: currentLedger?.name ?? '리치봉봉' });
  // 설정은 부제를 두지 않는다 (예전 '내 계정과 알림')
  else if (view === 'settings') subtitle = '';
  else if (view === 'baby') subtitle = t('임신준비 · 임신중 · 출산');
  // 여행계획은 부제를 두지 않는다 (예전 '노션 스타일 일정 · 경비' — v1.17.0 에서 제거)
  else if (view === 'trip') subtitle = '';
  else if (view === 'recurring') subtitle = '';
  else if (view === 'cookbook') subtitle = '';
  else if (memberNames) subtitle = t('{names} 함께 쓰는 경비 기록', { names: memberNames });
  /** 부제 없이 단추만 두는 줄 — 가계부 화면과 여행계획이 같은 모양을 쓴다 */
  const bareSubRow = view === 'budget' || view === 'calendar' || !subtitle;

  const rangeFrom = `${shiftMonth(schedulePeriod, -2)}-01`;
  const rangeTo = `${shiftMonth(schedulePeriod, 2)}-28`;
  const scheduleEvents = calendar.filter((event) => inRange(event, rangeFrom, rangeTo));

  // 일정을 넣을 수 있는 캘린더 — 내 캘린더 + 쓰기 권한이 있는 공유 캘린더.
  const writableCalendars = gcalCalendars.filter((calendar) => canWriteCalendar(calendar));

  /** 고치는 일정이 보기 전용 캘린더에 있으면 그 이름 — 저장·지우기를 막는다. */
  const lockedSource = (() => {
    const initial = eventDialog?.initial;
    if (!initial?.gcal_id || gcalCalendars.length === 0) return null;
    const { calendarId } = splitGcalId(initial.gcal_id);
    const found = gcalCalendars.find((calendar) => calendar.id === calendarId);
    if (!found) return null;
    return canWriteCalendar(found) ? null : found.summary;
  })();

  return (
    <>
      <div className="app">
        <header className={view === 'trip' ? 'top is-trip' : 'top'}>
          <div className="brand">
            <button
              ref={menuBtnRef}
              className="menu-btn"
              type="button"
              aria-label={t('가계부 메뉴 열기')}
              aria-haspopup="dialog"
              aria-expanded={sideOpen}
              onClick={() => setSideOpen(true)}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                <path d="M3 5.5h14M3 10h14M3 14.5h14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" fill="none" />
              </svg>
            </button>
            <span
              className={
                'brand-icon' +
                (view === 'calendar' ? ' is-cal' : '') +
                (view === 'baby' ? ' is-baby' : '') +
                (view === 'trip' ? ' is-trip' : '') +
                (view === 'settings' ? ' is-settings' : '') +
                (view === 'recurring' ? ' is-recurring' : '') +
                (view === 'cookbook' ? ' is-cookbook' : '')
              }
            >
              {view === 'calendar' ? (
                <IconCalendar className="brand-cal" />
              ) : view === 'baby' ? (
                <IconBaby className="brand-line is-baby" />
              ) : view === 'trip' ? (
                <CategoryIcon name="항공·이동" className="brand-line is-trip" />
              ) : view === 'settings' ? (
                <IconGear className="brand-line is-settings" />
              ) : view === 'recurring' ? (
                <IconBanknote className="brand-line is-recurring" />
              ) : view === 'cookbook' ? (
                <IconCookbook className="brand-line is-cookbook" />
              ) : (
                <PiggyBank />
              )}
            </span>
            <div className="brand-txt">
              <p className="brand-kicker">리치봉봉</p>
              <div className="title-row">
                {view === 'budget' && currentLedger && canWrite ? (
                  <h1
                    className="title-editable"
                    title={t('가계부 이름 바꾸기')}
                    role="button"
                    tabIndex={0}
                    aria-label={t('가계부 이름 바꾸기')}
                    onClick={() => setRenaming(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setRenaming(true);
                      }
                    }}
                  >
                    {title}
                  </h1>
                ) : (
                  <h1 title={title}>{title}</h1>
                )}
                {!noLedger && !guestMode && (view === 'budget' || view === 'calendar' || (view === 'trip' && tripDetailOpen) || (view === 'recurring' && recurringCanInvite) || (view === 'cookbook' && cookbookCanInvite)) ? (
                  <button
                    className="head-icon"
                    type="button"
                    aria-label={t('함께 볼 사람 초대')}
                    title={t('초대')}
                    onClick={() =>
                      view === 'trip'
                        ? setTripInviteSignal((cur) => cur + 1)
                        : view === 'recurring'
                          ? setRecurringInviteSignal((cur) => cur + 1)
                          : view === 'cookbook'
                            ? setCookbookInviteSignal((cur) => cur + 1)
                          : setInviting(true)
                    }
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                      <circle cx="7.6" cy="7" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
                      <path
                        d="M2.7 16.4c0-2.9 2.2-4.8 4.9-4.8s4.9 1.9 4.9 4.8"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                      <path d="M15.9 6.3v5M13.4 8.8h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
                    </svg>
                  </button>
                ) : null}
                {/* 나가기는 초대 단추 바로 오른쪽 (가계부·여행 상세) */}
                {!noLedger && (view === 'trip' && tripDetailOpen ? true : view === 'budget' && !guestMode) ? (
                  <button
                    className="head-icon"
                    type="button"
                    aria-label={view === 'trip' ? t('여행에서 나가기') : t('가계부에서 나가기')}
                    title={t('나가기')}
                    onClick={() => (view === 'trip' ? setTripLeaveSignal((cur) => cur + 1) : setAskLeave(true))}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                      <path
                        d="M4 3.6h6.6a1.4 1.4 0 0 1 1.4 1.4v10a1.4 1.4 0 0 1-1.4 1.4H4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                      <path d="M12.6 10h5.8M16 7.6 18.4 10 16 12.4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                ) : null}
                {/* 가계부·일정관리·여행계획은 함께 쓰는 사람을 제목 아래 줄에 둔다 (v1.18.17).
                    설정 화면에는 함께 쓰는 사람 아바타를 두지 않는다 */}
                {!noLedger && view === 'baby' ? (
                  <button
                    className="who who-btn"
                    type="button"
                    title={memberNames ? t('함께 쓰는 사람 · {names}', { names: memberNames }) : t('함께 쓰는 사람')}
                    aria-label={t('함께 쓰는 사람과 권한 보기')}
                    onClick={() => setInviting(true)}
                  >
                    {heads.map((member) => (
                      <span key={member.id} className={`av av-${personTone(member.display_name)}`} aria-hidden="true">
                        {initialOf(member.display_name)}
                      </span>
                    ))}
                  </button>
                ) : null}
              </div>
              <div className={bareSubRow ? 'sub-row is-bare' : 'sub-row'}>
                {/* 가계부 화면에서는 '함께 쓰는 경비 기록' 부제 없이 초대·나가기 단추만 */}
                {bareSubRow ? null : <p>{subtitle}</p>}
                {/* 가계부·일정관리·여행계획 — 함께 쓰는 사람은 맨 위 제목 아래에 (v1.18.17) */}
                {!noLedger && (view === 'budget' || view === 'calendar') ? (
                  <button
                    className="who who-btn"
                    type="button"
                    title={memberNames ? t('함께 쓰는 사람 · {names}', { names: memberNames }) : t('함께 쓰는 사람')}
                    aria-label={t('함께 쓰는 사람과 권한 보기')}
                    onClick={() => setInviting(true)}
                  >
                    {heads.map((member) => (
                      <span key={member.id} className={`av av-${personTone(member.display_name)}`} aria-hidden="true">
                        {initialOf(member.display_name)}
                      </span>
                    ))}
                  </button>
                ) : null}
                {view === 'trip' && tripDetailOpen ? (
                  <button
                    className="who who-btn"
                    type="button"
                    title={tripMateNames.length ? t('이 여행 함께 보는 사람 · {names}', { names: tripMateNames.join(', ') }) : t('이 여행 함께 보는 사람')}
                    aria-label={t('이 여행 함께 보는 사람 보기')}
                    onClick={() => setTripInviteSignal((cur) => cur + 1)}
                  >
                    {tripMateNames.slice(0, 3).map((name) => (
                      <span key={name} className={`av av-${personTone(name)}`} aria-hidden="true">
                        {initialOf(name)}
                      </span>
                    ))}
                  </button>
                ) : null}
                {view === 'recurring' && !guestMode && recurringMateNames.length > 0 ? (
                  <button
                    className="who who-btn"
                    type="button"
                    title={t('재무결산 함께 보는 사람 · {names}', { names: recurringMateNames.join(', ') })}
                    aria-label={t('재무결산 함께 보는 사람 보기')}
                    onClick={() => setRecurringInviteSignal((cur) => cur + 1)}
                  >
                    {recurringMateNames.slice(0, 3).map((name) => (
                      <span key={name} className={`av av-${personTone(name)}`} aria-hidden="true">
                        {initialOf(name)}
                      </span>
                    ))}
                  </button>
                ) : null}
                {view === 'cookbook' && !guestMode && cookbookMateNames.length > 0 ? (
                  <button
                    className="who who-btn"
                    type="button"
                    title={t('요리일지 함께 보는 사람 · {names}', { names: cookbookMateNames.join(', ') })}
                    aria-label={t('요리일지 함께 보는 사람 보기')}
                    onClick={() => setCookbookInviteSignal((cur) => cur + 1)}
                  >
                    {cookbookMateNames.slice(0, 3).map((name) => (
                      <span key={name} className={`av av-${personTone(name)}`} aria-hidden="true">
                        {initialOf(name)}
                      </span>
                    ))}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
          {view === 'recurring' ? (
            <button
              className="head-icon head-eye"
              type="button"
              aria-label={maskRecurring ? t('금액 보이기') : t('금액 가리기')}
              aria-pressed={maskRecurring}
              title={maskRecurring ? t('금액 보이기') : t('금액 가리기')}
              onClick={() => setMaskRecurring(!maskRecurring)}
            >
              {maskRecurring ? <IconEyeOff /> : <IconEye />}
            </button>
          ) : null}
        </header>

        {!online || pendingOps > 0 ? (
          <p className="offline-banner" role="status">
            {!online
              ? t('오프라인 · 기기에 저장 중이에요')
              : t('동기화 대기 {n}건 · 연결되면 자동으로 올라가요', { n: pendingOps })}
          </p>
        ) : null}

        {guestMode ? (
          <p className="guest-banner" role="status">
            <span>{t('게스트 모드 · 이 기기에만 저장돼요')}</span>
            <button type="button" onClick={handleSignOut}>
              {t('로그인으로 돌아가기')}
            </button>
          </p>
        ) : null}

        <div className="view-fade" key={`${view}-${currentLedgerId}-${onlineTick}`}>
          {view === 'trip' ? (
            <LazyView><TravelPlanView detailOpen={tripDetailOpen} onDetailOpenChange={handleTripDetailOpenChange} inviteSignal={tripInviteSignal} leaveSignal={tripLeaveSignal} myName={myName} myEmail={email} onMatesChange={setTripMateNames} /></LazyView>
          ) : view === 'baby' ? (
            <LazyView><BabyPlanView /></LazyView>
          ) : view === 'recurring' && !noLedger ? (
            <LazyView><RecurringView ledgerId={currentLedgerId} canWrite={canWrite} localOnly={guestMode} myEmail={email} myName={myName} ledgerName={currentLedger?.name ?? ''} ledgerRole={myRole} inviteSignal={recurringInviteSignal} onCanInviteChange={setRecurringCanInvite} onMembersChange={setRecurringMateNames} /></LazyView>
          ) : view === 'cookbook' && !noLedger ? (
            <LazyView><CookbookView ledgerId={currentLedgerId} canWrite={canWrite} localOnly={guestMode} myEmail={email} myName={myName} ledgerName={currentLedger?.name ?? ''} ledgerRole={myRole} inviteSignal={cookbookInviteSignal} onCanInviteChange={setCookbookCanInvite} onMembersChange={setCookbookMateNames} /></LazyView>
          ) : noLedger ? (
            <section className="card empty-book" aria-label={t('가계부 만들기')}>
              <h2>{t('아직 가계부가 없어요')}</h2>
              <p>
                {t('새 가계부를 만들면 바로 기록을 시작할 수 있어요. 초대받은 가계부는 초대한 주소로 로그인하면 여기에 나타나요.')}
              </p>
              <button className="save-btn" type="button" onClick={() => setSideOpen(true)}>
                {t('가계부 만들기')}
              </button>
            </section>
          ) : view === 'calendar' ? (
            <LazyView><ScheduleView
              month={schedulePeriod}
              events={scheduleEvents}
              selected={selectedDate}
              canEdit={canWrite}
              googleConnected={Boolean(gcalToken)}
              googleNote={calendarNote}
              syncNote={syncText || null}
              calendars={gcalCalendars}
              needsReconnect={gcalNeedsReconnect}
              onPrev={() => {
                setSchedulePeriod(shiftMonth(schedulePeriod, -1));
                setSelectedDate(null);
              }}
              onNext={() => {
                setSchedulePeriod(shiftMonth(schedulePeriod, 1));
                setSelectedDate(null);
              }}
              onSelectDate={(date) => {
                // 고른 날을 한 번 더 누르면 선택을 풀고 이 달 전체 일정으로 돌아간다.
                setSelectedDate((current) => (current === date ? null : date));
                if (date && monthOf(date) !== schedulePeriod) setSchedulePeriod(monthOf(date));
              }}
              onEdit={(event) => setEventDialog({ initial: event })}
              onConnectGoogle={() => void connectGoogleCalendar()}
            /></LazyView>
          ) : view === 'settings' ? (
            <LazyView><SettingsView
              myName={myName}
              email={guestMode ? t('게스트 모드 · 이 기기에만 저장') : email}
              guest={guestMode}
              google={{
                connected: Boolean(gcalToken),
                needsReconnect: gcalNeedsReconnect,
                released: gcalReleased && !gcalToken,
                note: calendarNote,
              }}
              onConnectGoogle={() => void connectGoogleCalendar()}
              onDisconnectGoogle={disconnectGoogleCalendar}
              push={{
                supported: pushSupported,
                hasKey: Boolean(PUSH_VAPID_KEY),
                on: push.on,
                busy: push.busy,
                testing: push.testing,
                note: push.note,
                budget: push.budget,
                calendar: push.calendar,
                calendarTime: push.calendarTime,
                prefsBusy: push.prefsBusy,
                prefsNote: push.prefsNote,
                prefsNoteWarn: push.prefsNoteWarn,
              }}
              onTogglePush={(next) => void togglePush(next)}
              onTogglePushPref={(key, next) => void togglePushPref(key, next)}
              onChangePushTime={(time) => void changePushTime(time)}
              onTestPush={() => void handleTestPush()}
              onSignOut={handleSignOut}
            /></LazyView>
          ) : (
            <>
              <MonthBar
                month={period}
                onPrev={() => {
                  setPeriod((current) => shiftMonth(current, -1));
                  setDayFilter(null);
                }}
                onNext={() => {
                  setPeriod((current) => shiftMonth(current, 1));
                  setDayFilter(null);
                }}
              />

              {myRole === 'viewer' ? (
                <p className="view-banner" role="status">
                  <IconEye className="banner-ico" /> {t('읽기 전용으로 보고 있어요 · 내역 고치기는 막혀 있어요')}
                </p>
              ) : null}
              {syncText ? <p className="sync warn">{syncText}</p> : null}
              {sync === 'ok' && syncedAt ? (
                <p className="sync sr-only">{t('공용 장부 연결됨 · {time} 동기화', { time: clockLabel(syncedAt) })}</p>
              ) : null}

              <SummaryCard
                totals={totals}
                people={peopleForMonth}
                month={period}
                entries={monthEntries}
                readOnly={!canWrite}
                onSelectEntry={(entry) => {
                  if (canWrite) setEditing(entry);
                }}
                onDeleteEntry={(entry) => {
                  if (canWrite) setPendingDelete(entry);
                }}
              >
                <ExpenseCalendar
                  month={period}
                  entries={monthEntries}
                  selected={dayFilter}
                  onSelect={(date) => setDayFilter(date)}
                  onSwipeMonth={(dir) => {
                    setPeriod((current) => shiftMonth(current, dir));
                    setDayFilter(null);
                  }}
                  embedded
                />
                {dayFilter ? (
                  <DayEntries
                    date={dayFilter}
                    entries={dayEntries}
                    readOnly={!canWrite}
                    onSelect={(entry) => {
                      if (canWrite) setEditing(entry);
                    }}
                    onDelete={(entry) => {
                      if (canWrite) setPendingDelete(entry);
                    }}
                  />
                ) : null}
              </SummaryCard>

              <EntryList
                entries={monthVisible}
                people={peopleForMonth}
                filter={filter}
                onFilterChange={setFilter}
                query={query}
                onQueryChange={setQuery}
                onSelect={(entry) => {
                  if (canWrite) setEditing(entry);
                }}
                onDelete={(entry) => {
                  if (canWrite) setPendingDelete(entry);
                }}
                onExport={handleExport}
                readOnly={!canWrite}
                showExport={isOwner}
              />
            </>
          )}
        </div>
      </div>

      {!noLedger && view === 'calendar' && canWrite ? (
        <button
          className="fab"
          type="button"
          aria-label={t('일정 추가')}
          onClick={() => setEventDialog({ initial: null })}
        >
          <IconPlus />
        </button>
      ) : null}

      {!noLedger && view === 'budget' ? (
        <>
          {guestMode ? null : (
          <button
            className="fab fab-share"
            type="button"
            aria-label={t('1시간 동안 열리는 보기 링크 만들기')}
            title={t('1시간 보기 링크')}
            disabled={shareBusy}
            onClick={() => void handleShare()}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <circle cx="5" cy="10" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="15" cy="4.6" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="15" cy="15.4" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M7 9 13 5.6M7 11l6 3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            </svg>
          </button>
          )}
          {canWrite ? (
            <button className="fab" type="button" aria-label={t('내역 추가')} onClick={openAdd}>
              <IconPlus />
            </button>
          ) : null}
        </>
      ) : null}

      {sideOpen ? (
        <SidePanel
          ledgers={ledgers}
          currentLedgerId={currentLedgerId}
          view={view}
          onClose={closeSide}
          onSwitchLedger={(id) => {
            if (guestMode) updateGuestWorkspace({ currentLedgerId: id });
            setSideOpen(false);
            setQuery('');
            setFilter(ALL_FILTER);
            setDayFilter(null);
            setCurrentLedgerId(id);
            setViewScrollReset((cur) => cur + 1);
          }}
          onSelectView={(next) => {
            setSideOpen(false);
            setView(next);
            setViewScrollReset((cur) => cur + 1);
          }}
          onCreateLedger={handleCreateLedger}
          onOpenInfo={() => setInfoKind('about')}
          onToast={showToast}
        />
      ) : null}

      {email && session && !onboardedOnce && !hasOnboarded(email) ? (
        <OnboardingDialog
          onDone={() => {
            saveOnboarded(email);
            setOnboardedOnce(true);
            setOnboardTick((tick) => tick + 1);
          }}
        />
      ) : null}

      {infoKind ? <InfoDialog initial={infoKind} withChangelog onClose={() => setInfoKind(null)} /> : null}

      {renaming && currentLedger ? (
        <RenameLedgerDialog
          currentName={currentLedger.name}
          onClose={() => setRenaming(false)}
          onRename={handleRenameLedger}
        />
      ) : null}

      {inviting && !noLedger ? (
        <InviteDialog
          contextName={currentLedger?.name ?? '리치봉봉'}
          members={currentMembers.map((member) => ({
            id: member.id,
            email: member.email,
            displayName: member.display_name,
            role: member.role,
          }))}
          myRole={myRole}
          myEmail={email}
          onClose={() => setInviting(false)}
          onInvite={handleInvite}
          onChangeRole={(member, role) => {
            const target = currentMembers.find((row) => row.id === member.id);
            return target ? handleChangeRole(target, role) : Promise.resolve(t('멤버를 찾지 못했어요.'));
          }}
          onRemove={(member) => {
            const target = currentMembers.find((row) => row.id === member.id);
            return target ? handleRemoveMember(target) : Promise.resolve(t('멤버를 찾지 못했어요.'));
          }}
        />
      ) : null}

      {eventDialog ? (
        <EventDialog
          initial={eventDialog.initial}
          defaultDate={
            selectedDate && monthOf(selectedDate) === schedulePeriod
              ? selectedDate
              : monthOf(todayISO()) === schedulePeriod
                ? todayISO()
                : `${schedulePeriod}-01`
          }
          google={Boolean(gcalToken)}
          calendars={writableCalendars}
          initialCalendarId={
            eventDialog.initial?.gcal_id
              ? splitGcalId(eventDialog.initial.gcal_id).calendarId
              : PRIMARY_CALENDAR
          }
          lockedSource={lockedSource}
          onClose={() => setEventDialog(null)}
          onSave={handleSaveEvent}
          onDelete={eventDialog.initial ? handleDeleteEvent : null}
        />
      ) : null}

      {askLeave ? (
        <ConfirmDialog
          title={t('가계부에서 나갈까요?')}
          text={t('정말 이 가계부에서 나가시겠어요? 마지막 멤버가 나가면 가계부 데이터가 모두 삭제됩니다')}
          confirmLabel={t('나가기')}
          onCancel={() => setAskLeave(false)}
          onConfirm={() => void confirmLeave()}
        />
      ) : null}

      {toast ? (
        <p className="toast" role="status">
          {toast}
        </p>
      ) : null}

      {editing ? (
        <EditSheet
          entry={editing}
          people={peopleForMonth}
          entries={entries}
          onClose={() => setEditing(null)}
          onSave={(entry, draft) => handleSave(draft, entry)}
          onDelete={(entry) => setPendingDelete(entry)}
        />
      ) : null}

      {addOpen && canWrite ? (
        <AddSheet
          initial={addDraft}
          people={peopleForMonth}
          entries={entries}
          onClose={() => setAddOpen(false)}
          onSave={(draft) => handleSave(draft, null)}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title={t('내역을 삭제할까요?')}
          text={t('{summary} 내역을 지웁니다. 되돌릴 수 없어요.', {
            summary: `${pendingDelete.category} ${won(pendingDelete.amount)}${
              pendingDelete.memo ? ` · ${pendingDelete.memo}` : ''
            }`,
          })}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void handleDelete(pendingDelete)}
        />
      ) : null}
    </>
  );
}
