import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BudgetSheet from './components/BudgetSheet';
import ConfirmDialog from './components/ConfirmDialog';
import EditSheet from './components/EditSheet';
import EntryForm from './components/EntryForm';
import EntryList from './components/EntryList';
import MoneyBag from './components/MoneyBag';
import MonthBar from './components/MonthBar';
import SidePanel from './components/SidePanel';
import SummaryCard from './components/SummaryCard';
import { readBudget, writeBudget } from './lib/budget';
import { downloadCsv } from './lib/csv';
import {
  buildEntry,
  entrySignature,
  filterByMonth,
  isPerson,
  sortEntries,
  totalsOf,
} from './lib/entries';
import { clockLabel, currentMonth, formatAmount, monthOf, shiftMonth, todayISO } from './lib/format';
import { deleteEntry, fetchEntries, upsertEntry } from './lib/supabase';
import type { BudgetEntry, EntryDraft, Filter, Person } from './types';

const K_PERIOD = 'cb_view_period';
const K_FILTER = 'cb_list_filter';
const K_LAST_PERSON = 'cb_last_author';

type SyncState = 'loading' | 'ok' | 'stale' | 'error';

function readPeriod(): string {
  try {
    const saved = sessionStorage.getItem(K_PERIOD) ?? '';
    if (/^\d{4}-\d{2}$/.test(saved)) return saved;
  } catch {
    /* 세션 저장소를 못 읽어도 이번 달로 시작한다 */
  }
  return currentMonth();
}

function readFilter(): Filter {
  try {
    const saved = sessionStorage.getItem(K_FILTER) ?? '';
    if (saved === '전체' || isPerson(saved)) return saved as Filter;
  } catch {
    /* 못 읽으면 전체로 */
  }
  return '전체';
}

function readLastPerson(): Person {
  try {
    const saved = sessionStorage.getItem(K_LAST_PERSON) ?? '';
    if (isPerson(saved)) return saved;
  } catch {
    /* 못 읽으면 기본 사람으로 */
  }
  return '승현';
}

export default function App() {
  const [entries, setEntries] = useState<BudgetEntry[]>([]);
  const [sync, setSync] = useState<SyncState>('loading');
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const [period, setPeriod] = useState<string>(readPeriod);
  const [filter, setFilter] = useState<Filter>(readFilter);
  const [budget, setBudget] = useState<number>(() => readBudget(readPeriod()));
  const [addOpen, setAddOpen] = useState(false);
  const [addKey, setAddKey] = useState(0);
  const [editing, setEditing] = useState<BudgetEntry | null>(null);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [sideOpen, setSideOpen] = useState<'top' | 'members' | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BudgetEntry | null>(null);

  const addCardRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const entriesRef = useRef<BudgetEntry[]>([]);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const refresh = useCallback(async (silent: boolean): Promise<void> => {
    if (!silent) setSync('loading');
    try {
      const list = await fetchEntries();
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

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  // 두 사람이 같이 쓰므로, 장부로 다시 돌아오면 최신 내역을 불러온다.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  useEffect(() => {
    try {
      sessionStorage.setItem(K_PERIOD, period);
    } catch {
      /* 저장 못 해도 화면은 그대로 돈다 */
    }
    setBudget(readBudget(period));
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

  const monthEntries = useMemo(() => filterByMonth(entries, period), [entries, period]);
  const totals = useMemo(() => totalsOf(monthEntries), [monthEntries]);
  const visible = useMemo(
    () => (filter === '전체' ? monthEntries : monthEntries.filter((entry) => entry.person === filter)),
    [monthEntries, filter],
  );

  const defaultDate = period === currentMonth() ? todayISO() : `${period}-01`;

  const openAdd = useCallback(() => {
    setAddOpen(true);
    window.setTimeout(() => {
      const card = addCardRef.current;
      if (!card) return;
      const top = card.getBoundingClientRect().top + window.pageYOffset - 10;
      window.scrollTo({ top, behavior: 'smooth' });
    }, 30);
  }, []);

  const handleSave = useCallback(
    async (draft: EntryDraft, base: BudgetEntry | null): Promise<string | null> => {
      try {
        const saved = await upsertEntry(buildEntry(draft, base));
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
    [],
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

  const handleExport = useCallback(() => {
    if (!visible.length) return;
    downloadCsv(visible, period);
  }, [visible, period]);

  const saveBudget = useCallback(
    (value: number) => {
      writeBudget(period, value);
      setBudget(value > 0 ? Math.round(value) : 0);
      setBudgetOpen(false);
    },
    [period],
  );

  const closeSide = useCallback(() => {
    setSideOpen(null);
    menuBtnRef.current?.focus({ preventScroll: true });
  }, []);

  let syncText = '';
  if (sync === 'error') syncText = '장부를 불러오지 못했어요 · 잠시 뒤 다시 열어 주세요';
  else if (sync === 'stale') syncText = '지난번에 불러온 내역을 보고 있어요';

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
              aria-expanded={sideOpen !== null}
              onClick={() => setSideOpen('top')}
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
                <h1>부부 공용 가계부</h1>
                <button
                  className="who"
                  type="button"
                  aria-label="함께 쓰는 사람 보기 · 승현, 세린"
                  aria-haspopup="dialog"
                  aria-expanded={sideOpen !== null}
                  title="함께 쓰는 사람 · 승현, 세린"
                  onClick={() => setSideOpen('members')}
                >
                  <span className="av av-hyun" aria-hidden="true">
                    승
                  </span>
                  <span className="av av-serin" aria-hidden="true">
                    세
                  </span>
                </button>
              </div>
              <p>세린 · 승현 함께 쓰는 살림 기록</p>
            </div>
          </div>
        </header>

        <MonthBar
          month={period}
          onPrev={() => setPeriod((current) => shiftMonth(current, -1))}
          onNext={() => setPeriod((current) => shiftMonth(current, 1))}
        />

        {syncText ? <p className="sync warn">{syncText}</p> : null}
        {sync === 'ok' && syncedAt ? (
          <p className="sync sr-only">{`공용 장부 연결됨 · ${clockLabel(syncedAt)} 동기화`}</p>
        ) : null}

        <SummaryCard totals={totals} budget={budget} onEditBudget={() => setBudgetOpen(true)} />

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
                  person: readLastPerson(),
                  category: '식비',
                  memo: '',
                }}
                entries={entries}
                onSave={(draft) => handleSave(draft, null)}
              />
            </div>
          ) : null}
        </section>

        <EntryList
          entries={visible}
          filter={filter}
          onFilterChange={setFilter}
          onSelect={(entry) => setEditing(entry)}
          onDelete={(entry) => setPendingDelete(entry)}
          onExport={handleExport}
        />
      </div>

      <button className="fab" type="button" aria-label="내역 추가" onClick={openAdd}>
        +
      </button>

      {sideOpen ? (
        <SidePanel
          focus={sideOpen}
          onClose={closeSide}
          onOpenBudget={() => {
            setSideOpen(null);
            setBudgetOpen(true);
          }}
          onExport={() => {
            setSideOpen(null);
            handleExport();
          }}
        />
      ) : null}

      {editing ? (
        <EditSheet
          entry={editing}
          entries={entries}
          onClose={() => setEditing(null)}
          onSave={(entry, draft) => handleSave(draft, entry)}
          onDelete={(entry) => setPendingDelete(entry)}
        />
      ) : null}

      {budgetOpen ? (
        <BudgetSheet month={period} budget={budget} onClose={() => setBudgetOpen(false)} onSave={saveBudget} />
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
