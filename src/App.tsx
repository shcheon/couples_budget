import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import CalendarCard from './components/CalendarCard';
import ConfirmDialog from './components/ConfirmDialog';
import EditSheet from './components/EditSheet';
import EntryForm from './components/EntryForm';
import EntryList from './components/EntryList';
import InviteDialog from './components/InviteDialog';
import Login from './components/Login';
import MoneyBag from './components/MoneyBag';
import MonthBar from './components/MonthBar';
import SidePanel from './components/SidePanel';
import SummaryCard from './components/SummaryCard';
import { downloadCsv } from './lib/csv';
import {
  buildEntry,
  entrySignature,
  filterByMonth,
  searchEntries,
  sortEntries,
  totalsOf,
} from './lib/entries';
import { clockLabel, currentMonth, formatAmount, monthOf, shiftMonth, todayISO } from './lib/format';
import { initialOf, myDisplayName, personNames, personTone } from './lib/people';
import {
  addMember,
  createLedger,
  deleteEntry,
  fetchCalendarEvents,
  fetchEntries,
  fetchLedgers,
  fetchMembers,
  myEmail,
  removeMember,
  signOutNow,
  subscribeLedger,
  supabase,
  upsertEntry,
} from './lib/supabase';
import { ALL_FILTER, type BudgetEntry, type CalendarEvent, type EntryDraft, type Filter, type Ledger, type LedgerMember } from './types';

const K_PERIOD = 'cb_view_period';
const K_FILTER = 'cb_list_filter';
const K_LAST_PERSON = 'cb_last_author';
const K_LEDGER = 'cb_ledger';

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

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [urlError] = useState<string | null>(readUrlError);

  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [members, setMembers] = useState<LedgerMember[]>([]);
  const [currentLedgerId, setCurrentLedgerId] = useState<string>(readLedgerId);

  const [entries, setEntries] = useState<BudgetEntry[]>([]);
  const [calendar, setCalendar] = useState<CalendarEvent[]>([]);
  const [sync, setSync] = useState<SyncState>('loading');
  const [syncedAt, setSyncedAt] = useState<number | null>(null);

  const [period, setPeriod] = useState<string>(readPeriod);
  const [filter, setFilter] = useState<Filter>(readFilter);
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [addKey, setAddKey] = useState(0);
  const [editing, setEditing] = useState<BudgetEntry | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BudgetEntry | null>(null);
  const [askLeave, setAskLeave] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const addCardRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const entriesRef = useRef<BudgetEntry[]>([]);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const email = myEmail(session ?? null);
  const ledgerIdRef = useRef(currentLedgerId);
  useEffect(() => {
    ledgerIdRef.current = currentLedgerId;
  }, [currentLedgerId]);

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

  /* ------------------------------------------------------------ 가계부 목록 */

  const loadWorkspace = useCallback(async (address: string, keep?: string): Promise<boolean> => {
    try {
      const list = await fetchLedgers();
      const rows = await fetchMembers(list.map((ledger) => ledger.id));
      setLedgers(list);
      setMembers(rows);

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
    }
  }, []);

  useEffect(() => {
    if (session === undefined || session === null) {
      if (session === null) {
        setLedgers([]);
        setMembers([]);
        setEntries([]);
        setCurrentLedgerId('');
        setSync('loading');
      }
      return;
    }
    setSync('loading');
    void loadWorkspace(email);
  }, [session, email, loadWorkspace]);

  useEffect(() => {
    try {
      if (currentLedgerId) localStorage.setItem(K_LEDGER, currentLedgerId);
    } catch {
      /* 기억 못 해도 이번 화면은 그대로 돈다 */
    }
  }, [currentLedgerId]);

  /* ---------------------------------------------------------------- 내역 */

  const refresh = useCallback(async (silent: boolean): Promise<void> => {
    const ledgerId = ledgerIdRef.current;
    if (!ledgerId) return;
    if (!silent) setSync('loading');
    try {
      const list = await fetchEntries(ledgerId);
      if (ledgerIdRef.current !== ledgerId) return;
      const previous = entriesRef.current;
      const changed =
        previous.length !== list.length ||
        previous.some((entry, index) => entrySignature(entry) !== entrySignature(list[index]));
      if (changed) setEntries(list);
      setSync('ok');
      setSyncedAt(Date.now());
    } catch {
      setSync(entriesRef.current.length > 0 ? 'stale' : 'error');
    }
  }, []);

  const loadCalendar = useCallback(async (ledgerId: string, month: string): Promise<void> => {
    try {
      const from = `${shiftMonth(month, -2)}-01`;
      const to = `${shiftMonth(month, 2)}-28`;
      const list = await fetchCalendarEvents(ledgerId, from, to);
      if (ledgerIdRef.current !== ledgerId) return;
      setCalendar(list);
    } catch {
      setCalendar([]);
    }
  }, []);

  useEffect(() => {
    if (!currentLedgerId) {
      setEntries([]);
      setCalendar([]);
      return;
    }
    setEntries([]);
    entriesRef.current = [];
    setSync('loading');
    void refresh(false);
    void loadCalendar(currentLedgerId, period);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLedgerId, refresh, loadCalendar]);

  useEffect(() => {
    if (!currentLedgerId) return;
    void loadCalendar(currentLedgerId, period);
  }, [currentLedgerId, period, loadCalendar]);

  // 두 사람 이상이 같이 쓰므로, 다른 기기에서 넣은 내역이 바로 보이도록 실시간으로 받는다.
  useEffect(() => {
    if (!currentLedgerId) return;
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
  }, [currentLedgerId, refresh, loadWorkspace, loadCalendar, email]);

  // 장부로 다시 돌아오면 최신 내역을 불러온다.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void refresh(true);
      if (currentLedgerId) void loadCalendar(currentLedgerId, period);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh, loadCalendar, currentLedgerId, period]);

  useEffect(() => {
    try {
      sessionStorage.setItem(K_PERIOD, period);
    } catch {
      /* 저장 못 해도 화면은 그대로 돈다 */
    }
    // 달이 바뀌면 추가 폼의 날짜 기본값도 그 달로 다시 만든다.
    setAddKey((key) => key + 1);
  }, [period]);

  useEffect(() => {
    try {
      sessionStorage.setItem(K_FILTER, filter);
    } catch {
      /* 저장 못 해도 화면은 그대로 돈다 */
    }
  }, [filter]);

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
    () => (email ? myDisplayName(currentMembers, email) : '나'),
    [currentMembers, email],
  );

  const myRole = useMemo<'owner' | 'member' | null>(() => {
    const lower = email.trim().toLowerCase();
    const found = currentMembers.find((member) => member.email.trim().toLowerCase() === lower);
    if (found) return found.role;
    if (currentLedger && currentLedger.owner_email.trim().toLowerCase() === lower) return 'owner';
    return null;
  }, [currentMembers, currentLedger, email]);

  const monthEntries = useMemo(() => filterByMonth(entries, period), [entries, period]);
  const peopleForMonth = useMemo(() => {
    const set = new Set<string>(people);
    monthEntries.forEach((entry) => set.add(entry.person));
    return [...set];
  }, [people, monthEntries]);

  const totals = useMemo(() => totalsOf(monthEntries, peopleForMonth), [monthEntries, peopleForMonth]);
  const visible = useMemo(() => {
    const byFilter = filter === ALL_FILTER ? monthEntries : monthEntries.filter((entry) => entry.person === filter);
    return searchEntries(byFilter, query);
  }, [monthEntries, filter, query]);

  const defaultDate = period === currentMonth() ? todayISO() : `${period}-01`;
  const defaultPerson = useMemo(() => {
    const last = readLastPerson();
    if (last && people.includes(last)) return last;
    if (people.includes(myName)) return myName;
    return people[0] ?? myName;
  }, [people, myName]);

  const openAdd = useCallback(() => {
    setAddOpen(true);
    window.setTimeout(() => {
      const card = addCardRef.current;
      if (!card) return;
      const top = card.getBoundingClientRect().top + window.pageYOffset - 10;
      window.scrollTo({ top, behavior: 'smooth' });
    }, 30);
  }, []);

  /* -------------------------------------------------------------- 쓰기 */

  const handleSave = useCallback(
    async (draft: EntryDraft, base: BudgetEntry | null): Promise<string | null> => {
      if (!currentLedgerId) return '가계부를 먼저 골라 주세요.';
      try {
        const saved = await upsertEntry(buildEntry(draft, currentLedgerId, base));
        setEntries((prev) => sortEntries([...prev.filter((item) => item.id !== saved.id), saved]));
        setSync('ok');
        setSyncedAt(Date.now());
        try {
          sessionStorage.setItem(K_LAST_PERSON, saved.person);
        } catch {
          /* 다음에 누가 썼는지만 기억하는 값이라 실패해도 괜찮다 */
        }
        if (base) {
          setEditing(null);
        } else {
          // 저장한 달이 화면에 보이도록 기간을 맞춰 준다.
          setPeriod(monthOf(saved.tx_date));
          setAddKey((key) => key + 1);
        }
        return null;
      } catch {
        return '저장하지 못했어요. 연결을 확인하고 다시 해 주세요.';
      }
    },
    [currentLedgerId],
  );

  const handleDelete = useCallback(async (entry: BudgetEntry): Promise<void> => {
    try {
      await deleteEntry(entry.id);
      setEntries((prev) => prev.filter((item) => item.id !== entry.id));
      setSync('ok');
      setSyncedAt(Date.now());
      setEditing(null);
      setPendingDelete(null);
    } catch {
      setSync('error');
      setPendingDelete(null);
    }
  }, []);

  /* ------------------------------------------------------------ 가계부 관리 */

  const handleCreateLedger = useCallback(
    async (name: string): Promise<string | null> => {
      try {
        const ledger = await createLedger(name, email, myName);
        await loadWorkspace(email, ledger.id);
        setCurrentLedgerId(ledger.id);
        void loadCalendar(ledger.id, period);
        return null;
      } catch {
        return '새 가계부를 만들지 못했어요. 잠시 뒤 다시 해 주세요.';
      }
    },
    [email, myName, loadWorkspace, loadCalendar, period],
  );

  const handleInvite = useCallback(
    async (address: string, displayName: string): Promise<string | null> => {
      if (!currentLedgerId) return '가계부를 먼저 골라 주세요.';
      try {
        await addMember(currentLedgerId, address, displayName);
        const rows = await fetchMembers(ledgers.map((ledger) => ledger.id));
        setMembers(rows);
        return null;
      } catch (failure) {
        const text = failure instanceof Error ? failure.message : '';
        if (text.includes('duplicate') || text.includes('23505') || text.includes('unique')) {
          return '이미 이 가계부에 있는 주소예요.';
        }
        return '초대하지 못했어요. 이메일 주소를 확인해 주세요.';
      }
    },
    [currentLedgerId, ledgers],
  );

  const handleLeaveLedger = useCallback(async (): Promise<string | null> => {
    const lower = email.trim().toLowerCase();
    const mine = currentMembers.find((member) => member.email.trim().toLowerCase() === lower);
    if (!mine) return '이 가계부의 멤버가 아니에요.';
    try {
      await removeMember(mine.id);
      setMembers((prev) => prev.filter((row) => row.id !== mine.id));
      await loadWorkspace(email);
      return null;
    } catch {
      return '가계부에서 나가지 못했어요. 잠시 뒤 다시 해 주세요.';
    }
  }, [email, currentMembers, loadWorkspace]);

  const handleSignOut = useCallback(() => {
    setSideOpen(false);
    void signOutNow();
  }, []);

  const handleExport = useCallback(() => {
    if (!visible.length) return;
    downloadCsv(visible, period);
  }, [visible, period]);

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

  /* ---------------------------------------------------------------- 그리기 */

  if (session === undefined) {
    return (
      <div className="boot" role="status">
        <span className="boot-bag">
          <MoneyBag />
        </span>
        <p>장부를 펴는 중…</p>
      </div>
    );
  }

  if (session === null) {
    return <Login notice={urlError ?? undefined} />;
  }

  const heads = currentMembers.slice(0, 2);
  const memberNames = currentMembers.map((member) => member.display_name).join(', ');

  let syncText = '';
  if (sync === 'error') syncText = '장부를 불러오지 못했어요 · 잠시 뒤 다시 열어 주세요';
  else if (sync === 'stale') syncText = '지난번에 불러온 내역을 보고 있어요';

  const noLedger = ledgers.length === 0;

  return (
    <>
      <div className="app">
        <header className="top">
          <div className="brand">
            <button
              ref={menuBtnRef}
              className="menu-btn"
              type="button"
              aria-label="가계부 메뉴 열기"
              aria-haspopup="dialog"
              aria-expanded={sideOpen}
              onClick={() => setSideOpen(true)}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                <path d="M3 5.5h14M3 10h14M3 14.5h14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" fill="none" />
              </svg>
            </button>
            <span className="brand-icon">
              <MoneyBag />
            </span>
            <div className="brand-txt">
              <div className="title-row">
                <h1>{currentLedger?.name ?? '부부 가계부'}</h1>
                <span className="who" title={memberNames ? `함께 쓰는 사람 · ${memberNames}` : '함께 쓰는 사람'}>
                  {heads.map((member) => (
                    <span key={member.id} className={`av av-${personTone(member.display_name)}`} aria-hidden="true">
                      {initialOf(member.display_name)}
                    </span>
                  ))}
                </span>
              </div>
              <div className="sub-row">
                <p>{memberNames ? `${memberNames} 함께 쓰는 살림 기록` : '함께 쓰는 살림 기록'}</p>
                {!noLedger ? (
                  <div className="head-actions">
                    <button className="head-pill invite" type="button" onClick={() => setInviting(true)}>
                      초대
                    </button>
                    <button className="head-pill" type="button" onClick={() => setAskLeave(true)}>
                      나가기
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        {noLedger ? (
          <section className="card empty-book" aria-label="가계부 만들기">
            <h2>아직 가계부가 없어요</h2>
            <p>새 가계부를 만들면 바로 기록을 시작할 수 있어요. 초대받은 가계부는 초대한 주소로 로그인하면 여기에 나타나요.</p>
            <button className="save-btn" type="button" onClick={() => setSideOpen(true)}>
              가계부 만들기
            </button>
          </section>
        ) : (
          <>
            <MonthBar
              month={period}
              onPrev={() => setPeriod((current) => shiftMonth(current, -1))}
              onNext={() => setPeriod((current) => shiftMonth(current, 1))}
            />

            {syncText ? <p className="sync warn">{syncText}</p> : null}
            {sync === 'ok' && syncedAt ? (
              <p className="sync sr-only">{`공용 장부 연결됨 · ${clockLabel(syncedAt)} 동기화`}</p>
            ) : null}

            <SummaryCard totals={totals} people={peopleForMonth} />

            <CalendarCard month={period} events={calendar} />

            <section className="card add" ref={addCardRef} aria-label="내역 추가">
              <button
                className="add-head"
                type="button"
                aria-expanded={addOpen}
                aria-controls="addBody"
                onClick={() => setAddOpen((open) => !open)}
              >
                <span>내역 추가</span>
                <span className="add-state">{addOpen ? '접기' : '펼치기'}</span>
              </button>
              {addOpen ? (
                <div className="add-body" id="addBody">
                  <EntryForm
                    key={addKey}
                    initial={{
                      tx_type: 'expense',
                      amount: '',
                      tx_date: defaultDate,
                      person: defaultPerson,
                      category: '식비',
                      memo: '',
                    }}
                    people={peopleForMonth}
                    entries={entries}
                    events={calendar}
                    onSave={(draft) => handleSave(draft, null)}
                  />
                </div>
              ) : null}
            </section>

            <EntryList
              entries={visible}
              people={peopleForMonth}
              filter={filter}
              onFilterChange={setFilter}
              query={query}
              onQueryChange={setQuery}
              onSelect={(entry) => setEditing(entry)}
              onDelete={(entry) => setPendingDelete(entry)}
              onExport={handleExport}
            />
          </>
        )}
      </div>

      {!noLedger ? (
        <button className="fab" type="button" aria-label="내역 추가" onClick={openAdd}>
          +
        </button>
      ) : null}

      {sideOpen ? (
        <SidePanel
          ledgers={ledgers}
          members={members}
          currentLedgerId={currentLedgerId}
          myEmail={email}
          myName={myName}
          myRole={myRole}
          onClose={closeSide}
          onSwitchLedger={(id) => {
            setSideOpen(false);
            setQuery('');
            setFilter(ALL_FILTER);
            setCurrentLedgerId(id);
          }}
          onCreateLedger={handleCreateLedger}
          onSignOut={handleSignOut}
        />
      ) : null}

      {inviting ? (
        <InviteDialog
          ledgerName={currentLedger?.name ?? '부부 가계부'}
          onClose={() => setInviting(false)}
          onInvite={handleInvite}
        />
      ) : null}

      {askLeave ? (
        <ConfirmDialog
          title="가계부에서 나갈까요?"
          text="정말 이 가계부에서 나가시겠어요? 마지막 멤버가 나가면 가계부 데이터가 모두 삭제됩니다"
          confirmLabel="나가기"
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
          events={calendar}
          onClose={() => setEditing(null)}
          onSave={(entry, draft) => handleSave(draft, entry)}
          onDelete={(entry) => setPendingDelete(entry)}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="내역을 삭제할까요?"
          text={`${pendingDelete.category} ${formatAmount(pendingDelete.amount)}원${
            pendingDelete.memo ? ` · ${pendingDelete.memo}` : ''
          } 내역을 지웁니다. 되돌릴 수 없어요.`}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void handleDelete(pendingDelete)}
        />
      ) : null}
    </>
  );
}
