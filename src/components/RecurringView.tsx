/**
 * 정기수입/정기지출 — 매달 들어오고 나가는 돈 목록 (v1.19.11).
 * 자동 등록은 하지 않는다. 연도·사람으로 걸러 보고, 항목을 눌러 고친다.
 * 초기 데이터는 노션 `정기수입/정기지출` DB에서 가져온 2022~2026년 목록.
 */

import { useEffect, useMemo, useState } from 'react';
import { formatAmount } from '../lib/format';
import {
  deleteRecurringItem,
  loadRecurring,
  newRecurringId,
  saveRecurringItem,
  sortRecurring,
  RECURRING_PEOPLE,
  type RecurringItem,
  type RecurringKind,
} from '../lib/recurring';
import DragSheet from './DragSheet';
import { IconClose, IconPlus } from './Icons';

interface RecurringViewProps {
  ledgerId: string;
  canWrite: boolean;
}

type PersonFilter = '전체' | (typeof RECURRING_PEOPLE)[number];

interface Draft {
  id: string | null;
  name: string;
  purpose: string;
  kind: RecurringKind;
  amount: string;
  year: string;
  day: string;
}

const PERSON_TABS: PersonFilter[] = ['전체', ...RECURRING_PEOPLE];

export default function RecurringView({ ledgerId, canWrite }: RecurringViewProps) {
  const [items, setItems] = useState<RecurringItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [synced, setSynced] = useState(true);
  const [person, setPerson] = useState<PersonFilter>('전체');
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadRecurring(ledgerId, canWrite)
      .then((loaded) => {
        if (!alive) return;
        setItems(loaded.items);
        setSynced(loaded.synced);
        const years = loaded.items.map((item) => item.year);
        if (years.length && !years.includes(new Date().getFullYear())) {
          setYear(Math.max(...years));
        }
      })
      .catch(() => {
        if (alive) setSynced(false);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [ledgerId, canWrite]);

  const years = useMemo(() => {
    const set = new Set(items.map((item) => item.year));
    set.add(year);
    return [...set].sort((a, b) => b - a);
  }, [items, year]);

  const visible = useMemo(
    () =>
      sortRecurring(
        items.filter(
          (item) => item.year === year && (person === '전체' || item.name === person),
        ),
      ),
    [items, year, person],
  );
  const income = visible
    .filter((item) => item.kind === 'income')
    .reduce((sum, item) => sum + item.amount, 0);
  const expense = visible
    .filter((item) => item.kind === 'expense')
    .reduce((sum, item) => sum + item.amount, 0);
  const incomes = visible.filter((item) => item.kind === 'income');
  const expenses = visible.filter((item) => item.kind === 'expense');

  const openAdd = () => {
    setError('');
    setDraft({
      id: null,
      name: person === '전체' ? '공용' : person,
      purpose: '',
      kind: 'expense',
      amount: '',
      year: String(year),
      day: '',
    });
  };

  const openEdit = (item: RecurringItem) => {
    if (!canWrite) return;
    setError('');
    setDraft({
      id: item.id,
      name: item.name,
      purpose: item.purpose,
      kind: item.kind,
      amount: item.amount ? String(item.amount) : '',
      year: String(item.year),
      day: item.day ? String(item.day) : '',
    });
  };

  const save = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    const purpose = draft.purpose.trim();
    const amount = Number(draft.amount.replace(/[^0-9]/g, ''));
    const draftYear = Number(draft.year);
    const day = draft.day ? Number(draft.day) : null;
    if (!name) return setError('이름을 적어 주세요.');
    if (!purpose) return setError('용도를 적어 주세요.');
    if (!Number.isFinite(amount) || amount < 0) return setError('금액을 적어 주세요.');
    if (!Number.isInteger(draftYear) || draftYear < 2000 || draftYear > 2100)
      return setError('연도를 확인해 주세요.');
    if (day !== null && (!Number.isInteger(day) || day < 1 || day > 31))
      return setError('매월 며칠인지 1~31로 골라 주세요.');
    const item: RecurringItem = {
      id: draft.id ?? newRecurringId(),
      name,
      purpose,
      kind: draft.kind,
      amount,
      year: draftYear,
      day,
    };
    const next = sortRecurring(
      draft.id ? items.map((cur) => (cur.id === draft.id ? item : cur)) : [...items, item],
    );
    setItems(next);
    setDraft(null);
    setYear(draftYear);
    setSynced(await saveRecurringItem(ledgerId, next, item));
  };

  const remove = async () => {
    if (!draft?.id) return;
    const next = items.filter((item) => item.id !== draft.id);
    setItems(next);
    setDraft(null);
    setSynced(await deleteRecurringItem(ledgerId, next, draft.id));
  };

  const row = (item: RecurringItem) => (
    <button
      key={item.id}
      type="button"
      className="rc-row"
      onClick={() => openEdit(item)}
      disabled={!canWrite}
    >
      <span className="rc-row-main">
        <b>{item.purpose}</b>
        <small>
          {item.name} · {item.year}년{item.day ? ` · 매월 ${item.day}일` : ''}
        </small>
      </span>
      <span className={item.kind === 'income' ? 'rc-amt is-inc' : 'rc-amt is-exp'}>
        {item.kind === 'income' ? '+' : '-'}
        {formatAmount(item.amount)}원
      </span>
    </button>
  );

  return (
    <div className="rc">
      {/* 상단 요약 */}
      <section className="card dash" aria-label={`${year}년 정기수입·정기지출 요약`}>
        <div className="metrics">
          <div className="metric">
            <span className="m-label">월 정기수입</span>
            <span className="m-value inc"><b>{formatAmount(income)}</b><i>원</i></span>
          </div>
          <div className="metric">
            <span className="m-label">월 정기지출</span>
            <span className="m-value exp"><b>{formatAmount(expense)}</b><i>원</i></span>
          </div>
          <div className={income - expense < 0 ? 'metric is-neg' : 'metric'}>
            <span className="m-label">차액</span>
            <span className="m-value inc"><b>{formatAmount(income - expense)}</b><i>원</i></span>
          </div>
        </div>
      </section>

      {/* 연도 바꾸기 · 사람별 보기 */}
      <section className="card rc-tools" aria-label="연도와 사람 고르기">
        <div className="rc-year">
          <button
            type="button"
            className="month-btn"
            aria-label="이전 연도"
            onClick={() => setYear(year - 1)}
          >
            ‹
          </button>
          <label className="rc-year-label">
            <span className="sr-only">연도</span>
            <select value={year} onChange={(event) => setYear(Number(event.target.value))}>
              {years.map((option) => (
                <option key={option} value={option}>
                  {option}년
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="month-btn"
            aria-label="다음 연도"
            onClick={() => setYear(year + 1)}
          >
            ›
          </button>
        </div>
        <div className="seg rc-people" role="tablist" aria-label="사람별 보기">
          {PERSON_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={person === tab}
              className={person === tab ? 'seg-btn is-on' : 'seg-btn'}
              onClick={() => setPerson(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <section className="card rc-empty">불러오는 중이에요…</section>
      ) : visible.length === 0 ? (
        <section className="card rc-empty">
          {year}년{person === '전체' ? '' : ` ${person}`} 정기수입·정기지출이 없어요.
        </section>
      ) : (
        <>
          {incomes.length > 0 ? (
            <section className="card rc-list" aria-label="정기수입 목록">
              <h2 className="rc-list-title">정기수입 {incomes.length}건</h2>
              {incomes.map(row)}
            </section>
          ) : null}
          {expenses.length > 0 ? (
            <section className="card rc-list" aria-label="정기지출 목록">
              <h2 className="rc-list-title">정기지출 {expenses.length}건</h2>
              {expenses.map(row)}
            </section>
          ) : null}
        </>
      )}

      {!synced ? (
        <p className="sync warn">지금은 이 기기에만 저장돼요 · DB 표가 생기면 함께 맞춰져요</p>
      ) : null}

      {canWrite ? (
        <button className="fab" type="button" aria-label="정기 항목 추가" onClick={openAdd}>
          <IconPlus />
        </button>
      ) : null}

      {draft ? (
        <div className="sheet-wrap">
          <button
            className="backdrop"
            type="button"
            aria-label="닫기"
            onClick={() => setDraft(null)}
          />
          <DragSheet
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rcTitle"
            onClose={() => setDraft(null)}
          >
            <div className="grip" />
            <div className="sheet-head">
              <h3 id="rcTitle">{draft.id ? '정기 항목 수정' : '정기 항목 추가'}</h3>
              <button
                className="icon-btn sheet-close is-icon"
                type="button"
                aria-label="닫기"
                title="닫기"
                onClick={() => setDraft(null)}
              >
                <IconClose />
              </button>
            </div>
            <div className="sheet-body">
              <form
                className="entry-form rc-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
              >
                <div className="seg" role="tablist" aria-label="수입·지출 고르기">
                  {(
                    [
                      ['income', '수입'],
                      ['expense', '지출'],
                    ] as [RecurringKind, string][]
                  ).map(([kind, label]) => (
                    <button
                      key={kind}
                      type="button"
                      data-type={kind}
                      className={draft.kind === kind ? 'seg-btn is-on' : 'seg-btn'}
                      onClick={() => setDraft({ ...draft, kind })}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="group">
                  <span className="g-label">이름</span>
                  <div className="chips">
                    {RECURRING_PEOPLE.map((name) => (
                      <button
                        key={name}
                        type="button"
                        className={draft.name === name ? 'p-chip is-on' : 'p-chip'}
                        onClick={() => setDraft({ ...draft, name })}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="rcPurpose">
                    용도
                  </label>
                  <input
                    id="rcPurpose"
                    className="text-input"
                    type="text"
                    maxLength={80}
                    placeholder="예: 월급, 휴대폰 요금"
                    value={draft.purpose}
                    onChange={(event) => setDraft({ ...draft, purpose: event.target.value })}
                  />
                </div>

                <label className="amount">
                  <span className="sr-only">금액</span>
                  <input
                    className="amount-input"
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={draft.amount ? formatAmount(Number(draft.amount)) : ''}
                    onChange={(event) =>
                      setDraft({ ...draft, amount: event.target.value.replace(/[^0-9]/g, '') })
                    }
                  />
                  <span className="amount-unit">원</span>
                </label>

                <div className="rc-form-row">
                  <div className="group">
                    <label className="g-label" htmlFor="rcYear">
                      연도
                    </label>
                    <input
                      id="rcYear"
                      className="text-input"
                      type="number"
                      inputMode="numeric"
                      min={2000}
                      max={2100}
                      value={draft.year}
                      onChange={(event) => setDraft({ ...draft, year: event.target.value })}
                    />
                  </div>
                  <div className="group">
                    <label className="g-label" htmlFor="rcDay">
                      매월 며칠
                    </label>
                    <select
                      id="rcDay"
                      className="text-input rc-day"
                      value={draft.day}
                      onChange={(event) => setDraft({ ...draft, day: event.target.value })}
                    >
                      <option value="">정하지 않음</option>
                      {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                        <option key={day} value={day}>
                          {day}일
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {error ? (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                ) : null}

                <button className="save-btn" type="submit">
                  저장
                </button>
                {draft.id ? (
                  <button className="rc-delete" type="button" onClick={() => void remove()}>
                    이 항목 지우기
                  </button>
                ) : null}
              </form>
            </div>
          </DragSheet>
        </div>
      ) : null}
    </div>
  );
}
