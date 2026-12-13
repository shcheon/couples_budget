import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CategoryBreakdown from './components/CategoryBreakdown';
import EntryList from './components/EntryList';
import EntryModal from './components/EntryModal';
import PersonComparison from './components/PersonComparison';
import SummaryCard from './components/SummaryCard';
import {
  entrySignature,
  filterByPeriod,
  isPerson,
  monthsOf,
  sortEntries,
  totalsOf,
} from './lib/entries';
import { clockLabel, currentMonth, monthLabel, monthOf, todayISO } from './lib/format';
import { deleteEntry, fetchEntries, upsertEntry } from './lib/supabase';
import { PEOPLE, type BudgetEntry, type Person } from './types';

const K_PERIOD = 'cb_view_period';
const K_LAST_PERSON = 'cb_last_author';

/** 화면 맨 위 한 줄로 알려 주는 연결 상태. */
type SyncState = 'loading' | 'ok' | 'stale' | 'error';

type ModalState = { mode: 'add' } | { mode: 'edit'; entry: BudgetEntry };

function readPeriod(): string {
  try {
    const saved = sessionStorage.getItem(K_PERIOD);
    if (saved) return saved;
  } catch {
    /* 세션 저장소를 못 읽어도 이번 달로 시작한다 */
  }
  return currentMonth();
}

function readLastPerson(): Person {
  try {
    const saved = sessionStorage.getItem(K_LAST_PERSON) ?? '';
    if (isPerson(saved)) return saved;
  } catch {
    /* 못 읽으면 기본 사람으로 */
  }
  return PEOPLE[0];
}

export default function App() {
  const [entries, setEntries] = useState<BudgetEntry[]>([]);
  const [sync, setSync] = useState<SyncState>('loading');
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const [period, setPeriod] = useState<string>(readPeriod);
  const [modal, setModal] = useState<ModalState | null>(null);

  const entriesRef = useRef<BudgetEntry[]>([]);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  /** 공용 DB 에서 다시 불러온다. silent 면 연결 표시를 건드리지 않는다. */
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

  // 장부를 보고 있지 않다가 다시 돌아오면 최신 내역을 불러온다 (두 사람이 같이 쓰므로).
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
  }, [period]);

  const months = useMemo(() => monthsOf(entries), [entries]);
  const visible = useMemo(() => filterByPeriod(entries, period), [entries, period]);
  const totals = useMemo(() => totalsOf(visible), [visible]);

  const openAdd = useCallback(() => setModal({ mode: 'add' }), []);
  const openEdit = useCallback((entry: BudgetEntry) => setModal({ mode: 'edit', entry }), []);
  const closeModal = useCallback(() => setModal(null), []);

  const handleSave = useCallback(async (next: BudgetEntry): Promise<string | null> => {
    try {
      const saved = await upsertEntry(next);
      setEntries((prev) => sortEntries([...prev.filter((item) => item.id !== saved.id), saved]));
      setSync('ok');
      setSyncedAt(Date.now());
      try {
        sessionStorage.setItem(K_LAST_PERSON, saved.person);
      } catch {
        /* 다음에 누가 썼는지만 기억하는 값이라 실패해도 괜찮다 */
      }
      // 저장한 달이 화면에 보이도록 기간을 맞춰 준다 (전체 보기면 그대로).
      setPeriod((current) => (current === 'all' ? current : monthOf(saved.tx_date)));
      setModal(null);
      return null;
    } catch {
      return '저장하지 못했어요. 연결을 확인하고 다시 해 주세요.';
    }
  }, []);

  const handleDelete = useCallback(async (id: string): Promise<string | null> => {
    try {
      await deleteEntry(id);
      setEntries((prev) => prev.filter((item) => item.id !== id));
      setSync('ok');
      setSyncedAt(Date.now());
      setModal(null);
      return null;
    } catch {
      return '지우지 못했어요. 연결을 확인하고 다시 해 주세요.';
    }
  }, []);

  let syncText = '불러오는 중…';
  let syncClass = 'is-busy';
  if (sync === 'ok') {
    syncText = syncedAt ? `공용 장부 연결됨 · ${clockLabel(syncedAt)} 동기화` : '공용 장부 연결됨';
    syncClass = 'is-ok';
  } else if (sync === 'stale') {
    syncText = '지난번에 불러온 내역 · 새로 고치는 중';
    syncClass = 'is-warn';
  } else if (sync === 'error') {
    syncText = '장부를 불러오지 못했어요 · 잠시 뒤 다시 열어 주세요';
    syncClass = 'is-warn';
  }

  const current = currentMonth();
  const periodLabelText = period === 'all' ? '전체 기간' : monthLabel(period);
  const addDate = period !== 'all' && period !== current ? `${period}-01` : todayISO();
  const lastPerson = readLastPerson();

  return (
    <>
      <div className="app">
        <header className="masthead">
          <div className="mast-top">
            <span className="mast-kicker">우리 집 장부</span>
            <span className="mast-year">{new Date().getFullYear()}</span>
          </div>
          <h1 className="mast-title">부부 가계부</h1>
          <p className="mast-sub">
            {visible.length
              ? '기록을 누르면 고치거나 지울 수 있어요'
              : '아래 버튼으로 첫 기록을 남겨 보세요'}
          </p>
          <p className={`sync-note ${syncClass}`}>{syncText}</p>
        </header>

        <nav className="periods" aria-label="기간 선택">
          <button
            type="button"
            className={period === 'all' ? 'chip is-on' : 'chip'}
            aria-pressed={period === 'all'}
            onClick={() => setPeriod('all')}
          >
            전체
          </button>
          {months.map((month) => (
            <button
              key={month}
              type="button"
              className={period === month ? 'chip is-on' : 'chip'}
              aria-pressed={period === month}
              onClick={() => setPeriod(month)}
            >
              {monthLabel(month)}
            </button>
          ))}
        </nav>

        <SummaryCard
          income={totals.income}
          expense={totals.expense}
          periodLabel={periodLabelText}
        />

        <div className="cards">
          <PersonComparison totals={totals} />
          <CategoryBreakdown items={totals.byCategory} total={totals.expense} />
        </div>

        <EntryList entries={visible} onSelect={openEdit} />
      </div>

      <div className="bottom-bar">
        <button className="add-btn" type="button" onClick={openAdd}>
          <span className="plus">＋</span> 내역 추가
        </button>
      </div>

      {modal ? (
        <EntryModal
          key={modal.mode === 'edit' ? modal.entry.id : 'add'}
          mode={modal.mode}
          entry={modal.mode === 'edit' ? modal.entry : null}
          entries={entries}
          defaultPerson={lastPerson}
          defaultDate={addDate}
          onClose={closeModal}
          onSave={handleSave}
          onDelete={handleDelete}
        />
      ) : null}
    </>
  );
}
