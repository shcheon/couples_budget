/**
 * 재무결산 — 정기수입/지출 · 비정기 수입 · 연간 결산 (v1.19.11, 개편 v1.19.14, 레이아웃 v1.19.15).
 * 자동 등록은 하지 않는다. 연도·사람(승현·세린)으로 걸러 보고, 항목을 눌러 고친다.
 * 공용 항목은 데이터는 남기되 이 화면 표시·합계에서 뺀다.
 * 초기 데이터는 노션 `정기수입/정기지출`·`인센티브` DB에서 가져온 2022~2026년 목록.
 */

import { useEffect, useMemo, useState } from 'react';
import { formatAmount } from '../lib/format';
import {
  deleteRecurringItem,
  loadRecurring,
  newRecurringId,
  peekRecurringLocal,
  saveRecurringItem,
  sortRecurring,
  type RecurringItem,
  type RecurringKind,
} from '../lib/recurring';
import {
  addRecurringMember,
  fetchMyRecurringSpaces,
  fetchRecurringMembers,
  removeRecurringMember,
  updateRecurringMemberRole,
  type RecurringMember,
} from '../lib/recurringMembers';
import type { MemberRole } from '../types';
import DragSheet from './DragSheet';
import InviteDialog, { type InviteMember } from './InviteDialog';
import { IconClose, IconPlus } from './Icons';

interface RecurringViewProps {
  ledgerId: string;
  canWrite: boolean;
  /** 게스트 모드 — DB 없이 이 기기에만 저장, 초대 숨김 */
  localOnly?: boolean;
  myEmail?: string;
  myName?: string;
  ledgerName?: string;
  /** 가계부에서의 내 역할 — 재무결산 초대 주인장 판별에 쓴다 */
  ledgerRole?: MemberRole | null;
}

const PEOPLE = ['승현', '세린'] as const;
type PersonFilter = '전체' | (typeof PEOPLE)[number];
type Mode = 'regular' | 'bonus' | 'annual';

interface Draft {
  id: string | null;
  regular: boolean;
  name: string;
  purpose: string;
  kind: RecurringKind;
  amount: string;
  year: string;
  day: string;
}

const PERSON_TABS: PersonFilter[] = ['전체', ...PEOPLE];

export default function RecurringView({
  ledgerId,
  canWrite: ledgerCanWrite,
  localOnly = false,
  myEmail = '',
  myName = '',
  ledgerName = '',
  ledgerRole = null,
}: RecurringViewProps) {
  /* 재무결산 공간 — 내 가계부의 재무결산이 기본, 초대받은 공간으로 바꿔 볼 수 있다.
     멤버십은 가계부와 따로 관리한다 (초대해도 가계부 멤버십에 영향 없음). */
  const [spaceId, setSpaceId] = useState(ledgerId);
  const [invitedSpaces, setInvitedSpaces] = useState<RecurringMember[]>([]);
  const [inviting, setInviting] = useState(false);
  const [spaceMembers, setSpaceMembers] = useState<RecurringMember[]>([]);
  const isOwnSpace = spaceId === ledgerId;
  const mySpaceRole: MemberRole | null = isOwnSpace
    ? ledgerRole
    : (invitedSpaces.find((space) => space.ledgerId === spaceId)?.role ?? null);
  const canWrite = isOwnSpace ? ledgerCanWrite : mySpaceRole !== 'viewer';
  const spaceName = isOwnSpace
    ? `${ledgerName || '내 가계부'} 재무결산`
    : invitedSpaces.find((space) => space.ledgerId === spaceId)?.spaceName || '초대받은 재무결산';

  useEffect(() => {
    setSpaceId(ledgerId);
  }, [ledgerId]);

  useEffect(() => {
    if (localOnly || !myEmail) return;
    let alive = true;
    void fetchMyRecurringSpaces(myEmail).then((spaces) => {
      if (alive) setInvitedSpaces(spaces.filter((space) => space.ledgerId !== ledgerId));
    });
    return () => {
      alive = false;
    };
  }, [localOnly, myEmail, ledgerId]);

  const reloadSpaceMembers = async () => {
    try {
      setSpaceMembers(await fetchRecurringMembers(spaceId));
    } catch {
      setSpaceMembers([]);
    }
  };

  const inviteMembers: InviteMember[] = (
    spaceMembers.length > 0
      ? spaceMembers
      : myEmail
        ? [{ ledgerId: spaceId, email: myEmail, displayName: myName || myEmail.split('@')[0], role: 'owner' as const, spaceName }]
        : []
  ).map((member) => ({
    id: member.email,
    email: member.email,
    displayName: member.displayName,
    role: member.role,
  }));

  const handleInvite = async (
    address: string,
    displayName: string,
    role: 'editor' | 'viewer',
  ): Promise<string | null> => {
    if (localOnly) return '게스트 모드에서는 초대할 수 없어요. 로그인하면 함께 쓸 수 있어요.';
    try {
      /* 주인장 자기 행이 아직 없으면 먼저 넣는다 (이미 있으면 넘어간다) */
      if (!spaceMembers.some((member) => member.email.toLowerCase() === myEmail.toLowerCase())) {
        await addRecurringMember(spaceId, myEmail, myName, 'owner', spaceName).catch(() => undefined);
      }
      await addRecurringMember(spaceId, address, displayName, role, spaceName);
      await reloadSpaceMembers();
      return null;
    } catch (failure) {
      const text = failure instanceof Error ? failure.message : '';
      if (text.includes('duplicate') || text.includes('23505') || text.includes('unique')) {
        return '이미 이 재무결산에 있는 주소예요.';
      }
      if (/recurring_members|does not exist|schema cache/i.test(text)) {
        return '초대 표가 아직 없어요. supabase/recurring_members.sql 실행이 필요해요.';
      }
      return '초대하지 못했어요. 이메일 주소를 확인해 주세요.';
    }
  };

  const handleChangeRole = async (
    member: InviteMember,
    role: 'editor' | 'viewer',
  ): Promise<string | null> => {
    try {
      await updateRecurringMemberRole(spaceId, member.email, role);
      await reloadSpaceMembers();
      return null;
    } catch {
      return '권한을 바꾸지 못했어요.';
    }
  };

  const handleRemove = async (member: InviteMember): Promise<string | null> => {
    try {
      await removeRecurringMember(spaceId, member.email);
      await reloadSpaceMembers();
      return null;
    } catch {
      return '내보내지 못했어요. 잠시 뒤 다시 해 주세요.';
    }
  };

  /* 기기 저장값을 먼저 바로 보여 주고 DB 값이 오면 갈아 끼운다 (숫자 늦게 뜨지 않게) */
  const [items, setItems] = useState<RecurringItem[]>(
    () => peekRecurringLocal(spaceId, localOnly) ?? [],
  );
  const [loading, setLoading] = useState(() => peekRecurringLocal(spaceId, localOnly) === null);
  const [synced, setSynced] = useState(true);
  const [person, setPerson] = useState<PersonFilter>('전체');
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [mode, setMode] = useState<Mode>('regular');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const cached = peekRecurringLocal(spaceId, localOnly);
    if (cached !== null) {
      setItems(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    loadRecurring(spaceId, canWrite, localOnly)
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
  }, [spaceId, canWrite, localOnly]);

  const years = useMemo(() => {
    const set = new Set(items.map((item) => item.year));
    set.add(year);
    return [...set].sort((a, b) => b - a);
  }, [items, year]);

  const visible = useMemo(
    () =>
      sortRecurring(
        items.filter(
          (item) =>
            item.year === year &&
            item.name !== '공용' &&
            (person === '전체' || item.name === person),
        ),
      ),
    [items, year, person],
  );
  const regularVisible = visible.filter((item) => item.regular);
  const bonuses = visible.filter((item) => !item.regular);
  const income = regularVisible
    .filter((item) => item.kind === 'income')
    .reduce((sum, item) => sum + item.amount, 0);
  const expense = regularVisible
    .filter((item) => item.kind === 'expense')
    .reduce((sum, item) => sum + item.amount, 0);
  const bonusTotal = bonuses.reduce((sum, item) => sum + item.amount, 0);

  /* 연간 결산 — 정기 항목은 월 합계 × 12, 비정기 수입은 그해 합계 그대로 */
  const annualFor = (name: string | null) => {
    const rows = items.filter(
      (item) =>
        item.year === year &&
        item.name !== '공용' &&
        (name === null || item.name === name),
    );
    const regIncome =
      rows.filter((item) => item.regular && item.kind === 'income').reduce((sum, i) => sum + i.amount, 0) * 12;
    const regExpense =
      rows.filter((item) => item.regular && item.kind === 'expense').reduce((sum, i) => sum + i.amount, 0) * 12;
    const bonus = rows.filter((item) => !item.regular).reduce((sum, i) => sum + i.amount, 0);
    const incomeTotal = regIncome + bonus;
    return {
      regIncome,
      regExpense,
      bonus,
      incomeTotal,
      expenseTotal: regExpense,
      saving: incomeTotal - regExpense,
    };
  };
  const annualAll = annualFor(null);
  const annualPeople = person === '전체' ? PEOPLE : [person];

  const openAdd = (regular = true) => {
    setError('');
    setDraft({
      id: null,
      regular,
      name: person === '전체' ? PEOPLE[0] : person,
      purpose: '',
      kind: regular ? 'expense' : 'income',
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
      regular: item.regular,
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
      kind: draft.regular ? draft.kind : 'income',
      amount,
      year: draftYear,
      day: draft.regular ? day : null,
      regular: draft.regular,
    };
    const next = sortRecurring(
      draft.id ? items.map((cur) => (cur.id === draft.id ? item : cur)) : [...items, item],
    );
    setItems(next);
    setDraft(null);
    setYear(draftYear);
    setMode(item.regular ? 'regular' : 'bonus');
    setSynced(await saveRecurringItem(spaceId, next, item, localOnly));
  };

  const remove = async () => {
    if (!draft?.id) return;
    const next = items.filter((item) => item.id !== draft.id);
    setItems(next);
    setDraft(null);
    setSynced(await deleteRecurringItem(spaceId, next, draft.id, localOnly));
  };

  const row = (item: RecurringItem) => (
    <button
      key={item.id}
      type="button"
      className="rc-row"
      onClick={() => openEdit(item)}
      disabled={!canWrite}
    >
      <span
        className={
          item.name === '승현'
            ? 'rc-pin is-hyun'
            : item.name === '세린'
              ? 'rc-pin is-serin'
              : 'rc-pin'
        }
      >
        {item.name}
      </span>
      <span className="rc-row-main">
        <b>{item.purpose}</b>
      </span>
      <span className={item.kind === 'income' ? 'rc-amt is-inc' : 'rc-amt is-exp'}>
        {item.kind === 'income' ? '+' : '-'}
        {formatAmount(item.amount)}원
      </span>
    </button>
  );

  return (
    <div className="rc">
      {!localOnly && (invitedSpaces.length > 0 || mySpaceRole === 'owner') ? (
        <div className="rc-spacebar">
          {invitedSpaces.length > 0 ? (
            <label className="rc-space-label">
              <span className="sr-only">재무결산 공간 고르기</span>
              <select value={spaceId} onChange={(event) => setSpaceId(event.target.value)}>
                <option value={ledgerId}>{ledgerName || '내 가계부'} 재무결산</option>
                {invitedSpaces.map((space) => (
                  <option key={space.ledgerId} value={space.ledgerId}>
                    {space.spaceName || '초대받은 재무결산'}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span />
          )}
          {mySpaceRole === 'owner' ? (
            <button
              type="button"
              className="rc-invite-btn"
              aria-label="재무결산 함께 볼 사람 초대"
              title="초대"
              onClick={() => {
                setInviting(true);
                void reloadSpaceMembers();
              }}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                <circle cx="7.6" cy="7" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <path d="M2.7 16.4c0-2.9 2.2-4.8 4.9-4.8s4.9 1.9 4.9 4.8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                <path d="M15.9 6.3v5M13.4 8.8h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
              </svg>
              초대
            </button>
          ) : null}
        </div>
      ) : null}

      {/* 여행 상세처럼 탭을 맨 위에 둔다 */}
      <ol className="tp-stepper rc-stepper" role="tablist" aria-label="정기수입/지출·비정기 수입·연간 결산 고르기">
        {(
          [
            ['regular', '정기수입/지출'],
            ['bonus', '비정기 수입'],
            ['annual', '연간 결산'],
          ] as [Mode, string][]
        ).map(([value, label]) => (
          <li key={value} className={`tp-step-unit${mode === value ? ' is-now' : ''}`}>
            <button
              className="tp-step-btn"
              role="tab"
              type="button"
              aria-selected={mode === value}
              aria-current={mode === value ? 'step' : undefined}
              onClick={() => setMode(value)}
            >
              <span className="tp-step-lb">{label}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="rc-panel">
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

      {/* 대시보드 카드 — 연도 선택 밑, 연간 결산에서는 전체 대시보드로 바뀐다 */}
      {mode === 'annual' ? (
        <section className="card dash" aria-label={`${year}년 전체 수입·지출·저축액`}>
          <h2 className="rc-dash-title">{year}년 전체</h2>
          <div className="metrics">
            <div className="metric">
              <span className="m-label">수입</span>
              <span className="m-value inc"><b>{formatAmount(annualAll.incomeTotal)}</b><i>원</i></span>
            </div>
            <div className="metric">
              <span className="m-label">지출</span>
              <span className="m-value exp"><b>{formatAmount(annualAll.expenseTotal)}</b><i>원</i></span>
            </div>
            <div className={annualAll.saving < 0 ? 'metric is-neg' : 'metric'}>
              <span className="m-label">저축액</span>
              <span className="m-value inc"><b>{formatAmount(annualAll.saving)}</b><i>원</i></span>
            </div>
          </div>
        </section>
      ) : (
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
      )}

      {loading ? (
        <section className="card rc-empty">불러오는 중이에요…</section>
      ) : mode === 'annual' ? (
        <>
          {annualPeople.map((name) => {
            const own = annualFor(name);
            return (
              <section className="card rc-annual" key={name} aria-label={`${year}년 ${name} 연간 결산`}>
                <h2 className="rc-list-title">{name}</h2>
                <div className="rc-annual-row">
                  <span>
                    수입
                    <small>
                      정기수입 연액 {formatAmount(own.regIncome)}원 · 비정기 수입{' '}
                      {formatAmount(own.bonus)}원
                    </small>
                  </span>
                  <b className="is-inc">+{formatAmount(own.incomeTotal)}원</b>
                </div>
                <div className="rc-annual-row">
                  <span>지출</span>
                  <b>-{formatAmount(own.expenseTotal)}원</b>
                </div>
                <div className="rc-annual-row is-total">
                  <span>저축액</span>
                  <b>{formatAmount(own.saving)}원</b>
                </div>
              </section>
            );
          })}
        </>
      ) : mode === 'regular' ? (
        <section className="card rc-list" aria-label="정기수입/지출 목록">
          <h2 className="rc-list-title">정기수입/지출</h2>
          {regularVisible.length > 0 ? (
            regularVisible.map(row)
          ) : (
            <p className="rc-none">
              {year}년{person === '전체' ? '' : ` ${person}`} 정기수입·정기지출이 없어요.
            </p>
          )}
        </section>
      ) : (
        <section className="card rc-list" aria-label="비정기 수입 목록">
          <div className="rc-list-head">
            <h2 className="rc-list-title">
              비정기 수입 {bonuses.length}건 · {formatAmount(bonusTotal)}원
            </h2>
            {canWrite ? (
              <button type="button" className="rc-add-bonus" onClick={() => openAdd(false)}>
                + 추가
              </button>
            ) : null}
          </div>
          {bonuses.length > 0 ? (
            bonuses.map(row)
          ) : (
            <p className="rc-none">보너스 같은 비정기 수입이 없어요.</p>
          )}
        </section>
      )}

      </div>

      {!synced ? (
        <p className="sync warn">지금은 이 기기에만 저장돼요 · DB 표가 생기면 함께 맞춰져요</p>
      ) : null}

      {canWrite && mode !== 'annual' ? (
        <button
          className="fab"
          type="button"
          aria-label={mode === 'regular' ? '정기 항목 추가' : '비정기 수입 추가'}
          onClick={() => openAdd(mode === 'regular')}
        >
          <IconPlus />
        </button>
      ) : null}

      {inviting && !localOnly ? (
        <InviteDialog
          title="재무결산 함께 보기"
          contextName={spaceName}
          members={inviteMembers}
          memberNoun="함께 보는 사람"
          description={`${spaceName}에 초대하거나, 지금 함께 보는 사람의 권한을 봐요. 재무결산에만 따로 저장되고 가계부 함께 쓰는 사람과는 연동되지 않아요.`}
          note="초대한 주소로 로그인하면 재무결산에서 이 공간을 골라 볼 수 있어요."
          myRole={mySpaceRole}
          myEmail={myEmail}
          onClose={() => setInviting(false)}
          onInvite={handleInvite}
          onChangeRole={handleChangeRole}
          onRemove={handleRemove}
        />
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
              <h3 id="rcTitle">{draft.regular ? '정기 항목' : '비정기 수입'} {draft.id ? '수정' : '추가'}</h3>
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
                <div className="seg" role="tablist" aria-label="정기·비정기 고르기">
                  {(
                    [
                      [true, '정기'],
                      [false, '비정기 수입'],
                    ] as [boolean, string][]
                  ).map(([regular, label]) => (
                    <button
                      key={label}
                      type="button"
                      className={draft.regular === regular ? 'seg-btn is-on' : 'seg-btn'}
                      onClick={() => setDraft({ ...draft, regular })}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {draft.regular ? (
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
                ) : null}

                <div className="group">
                  <span className="g-label">이름</span>
                  <div className="chips">
                    {(PEOPLE.includes(draft.name as (typeof PEOPLE)[number])
                      ? PEOPLE
                      : [...PEOPLE, draft.name]
                    ).map((name) => (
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
                  {draft.regular ? (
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
                  ) : null}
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
