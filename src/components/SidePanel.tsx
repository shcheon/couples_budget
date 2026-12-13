import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { initialOf, personTone, shortEmail } from '../lib/people';
import type { Ledger, LedgerMember } from '../types';

interface SidePanelProps {
  /** 어디를 보고 열었는지 — members 면 '함께 쓰는 사람'을 잠깐 강조한다. */
  focus?: 'top' | 'members';
  ledgers: readonly Ledger[];
  members: readonly LedgerMember[];
  currentLedgerId: string;
  myEmail: string;
  myName: string;
  /** 지금 가계부에서 내 역할 (멤버가 아니면 null) */
  myRole: 'owner' | 'member' | null;
  onClose: () => void;
  onExport: () => void;
  onSwitchLedger: (ledgerId: string) => void;
  onCreateLedger: (name: string) => Promise<string | null>;
  onInvite: (email: string, displayName: string) => Promise<string | null>;
  onRemoveMember: (member: LedgerMember) => Promise<string | null>;
  onLeaveLedger: () => Promise<string | null>;
  onDeleteLedger: () => Promise<string | null>;
  onSignOut: () => void;
}

type Inline = 'newBook' | 'invite' | 'leave' | 'delete' | null;

function memberLabel(email: string): string {
  return shortEmail(email.trim().toLowerCase());
}

/**
 * 왼쪽에서 미끄러지는 서랍 — 피클 앱처럼 두 칸으로 나눈다.
 * ① 가계부: 가계부 고르기 · 새 가계부 · 함께 쓰는 사람(초대·내보내기) · 나가기/삭제
 * ② 설정: 로그인한 계정 · CSV 내보내기 · 로그아웃
 */
export default function SidePanel({
  focus = 'top',
  ledgers,
  members,
  currentLedgerId,
  myEmail,
  myName,
  myRole,
  onClose,
  onExport,
  onSwitchLedger,
  onCreateLedger,
  onInvite,
  onRemoveMember,
  onLeaveLedger,
  onDeleteLedger,
  onSignOut,
}: SidePanelProps) {
  const [open, setOpen] = useState(false);
  const [inline, setInline] = useState<Inline>(null);
  const [bookName, setBookName] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(focus === 'members');

  const closeRef = useRef<HTMLButtonElement>(null);
  const membersRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const requestClose = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setOpen(false);
    window.setTimeout(() => onCloseRef.current(), 240);
  }, []);

  useEffect(() => {
    document.body.classList.add('is-locked');
    // 한 프레임 뒤에 열어야 닫힌 위치에서 시작해 미끄러지는 모습이 보인다.
    const frame = window.requestAnimationFrame(() => setOpen(true));
    const focusTimer = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 160);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      window.cancelAnimationFrame(frame);
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [requestClose]);

  useEffect(() => {
    if (focus !== 'members') return;
    membersRef.current?.scrollIntoView({ block: 'nearest' });
    const timer = window.setTimeout(() => setFlash(false), 1200);
    return () => window.clearTimeout(timer);
  }, [focus]);

  const current = ledgers.find((ledger) => ledger.id === currentLedgerId) ?? null;
  const countByLedger = useMemo(() => {
    const map = new Map<string, number>();
    members.forEach((member) => map.set(member.ledger_id, (map.get(member.ledger_id) ?? 0) + 1));
    return map;
  }, [members]);

  const resetForms = () => {
    setInline(null);
    setBookName('');
    setInviteName('');
    setInviteEmail('');
    setError(null);
    setNote(null);
  };

  const run = async (work: () => Promise<string | null>, done?: string) => {
    setBusy(true);
    setError(null);
    setNote(null);
    const failure = await work();
    setBusy(false);
    if (failure) setError(failure);
    else if (done) {
      setNote(done);
      resetForms();
    }
    return !failure;
  };

  const submitBook = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = bookName.trim();
    if (!name) {
      setError('가계부 이름을 적어 주세요.');
      return;
    }
    const ok = await run(() => onCreateLedger(name), '새 가계부를 만들었어요.');
    if (ok) setInline(null);
  };

  const submitInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = inviteEmail.trim().toLowerCase();
    const name = inviteName.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('초대할 이메일 주소를 다시 확인해 주세요.');
      return;
    }
    if (!name) {
      setError('그 사람을 부를 이름을 적어 주세요. (예: 세린)');
      return;
    }
    const ok = await run(() => onInvite(email, name), `${name} 님을 초대했어요.`);
    if (ok) setInline(null);
  };

  const ownerLedger = current ? current.owner_email.trim().toLowerCase() === myEmail.trim().toLowerCase() : false;

  return (
    <div className={`drawer-wrap${open ? ' is-open' : ''}`}>
      <button className="drawer-backdrop" type="button" aria-label="닫기" onClick={requestClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawerTitle">
        <div className="drawer-head">
          <h2 id="drawerTitle">가계부</h2>
          <button ref={closeRef} className="icon-btn" type="button" aria-label="닫기" onClick={requestClose}>
            ✕
          </button>
        </div>

        {/* ① 가계부 */}
        <section className="dr-sec" aria-label="가계부">
          <h3 className="dr-label">
            <span className="dr-num" aria-hidden="true">1</span> 가계부
          </h3>

          <div className="dr-books">
            {ledgers.map((ledger) => {
              const active = ledger.id === currentLedgerId;
              const count = countByLedger.get(ledger.id) ?? 0;
              return (
                <button
                  key={ledger.id}
                  type="button"
                  className={active ? 'dr-book is-on' : 'dr-book'}
                  aria-pressed={active}
                  onClick={() => {
                    if (active) return;
                    resetForms();
                    onSwitchLedger(ledger.id);
                  }}
                >
                  <span className="dr-book-ico" aria-hidden="true">
                    💰
                  </span>
                  <span className="dr-book-txt">
                    <b>{ledger.name}</b>
                    <i>{count}명 함께 쓰는 장부</i>
                  </span>
                  {active ? <span className="dr-now">보는 중</span> : null}
                </button>
              );
            })}
          </div>

          {inline === 'newBook' ? (
            <form className="dr-form" onSubmit={submitBook}>
              <input
                className="dr-input"
                type="text"
                autoComplete="off"
                maxLength={40}
                placeholder="새 가계부 이름 (예: 2027 살림)"
                aria-label="새 가계부 이름"
                value={bookName}
                onChange={(event) => {
                  setBookName(event.target.value);
                  setError(null);
                }}
              />
              <div className="dr-form-row">
                <button className="dr-save" type="submit" disabled={busy}>
                  {busy ? '만드는 중…' : '만들기'}
                </button>
                <button className="dr-cancel" type="button" onClick={resetForms} disabled={busy}>
                  취소
                </button>
              </div>
            </form>
          ) : (
            <button
              className="dr-add"
              type="button"
              aria-expanded={false}
              onClick={() => {
                resetForms();
                setInline('newBook');
              }}
            >
              <b>＋</b> 새 가계부 만들기
            </button>
          )}

          <div
            ref={membersRef}
            id="drMembers"
            className={`dr-sub${flash ? ' is-flash' : ''}`}
          >
            <h4 className="dr-sublabel">
              함께 쓰는 사람 <span className="dr-count">{members.length}</span>
            </h4>
            <ul className="dr-members">
              {members.map((member) => {
                const mine = member.email.trim().toLowerCase() === myEmail.trim().toLowerCase();
                const tone = personTone(member.display_name);
                return (
                  <li className="dr-member" key={member.id}>
                    <span className={`av-lg av-${tone}`} aria-hidden="true">
                      {initialOf(member.display_name)}
                    </span>
                    <span className="dr-m-txt">
                      <span className="dr-m-name">{member.display_name}</span>
                      <span className="dr-m-mail">{memberLabel(member.email)}</span>
                    </span>
                    <span className="dr-m-role">
                      {mine ? '나' : member.role === 'owner' ? '만든 사람' : '함께 쓰는 사람'}
                    </span>
                    {!mine && myRole ? (
                      <button
                        className="dr-m-x"
                        type="button"
                        aria-label={`${member.display_name} 님 내보내기`}
                        disabled={busy}
                        onClick={() => void run(() => onRemoveMember(member), `${member.display_name} 님을 내보냈어요.`)}
                      >
                        ✕
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            {inline === 'invite' ? (
              <form className="dr-form" onSubmit={submitInvite}>
                <input
                  className="dr-input"
                  type="text"
                  autoComplete="off"
                  maxLength={12}
                  placeholder="부를 이름 (예: 세린)"
                  aria-label="초대할 사람 이름"
                  value={inviteName}
                  onChange={(event) => {
                    setInviteName(event.target.value);
                    setError(null);
                  }}
                />
                <input
                  className="dr-input"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="이메일 주소"
                  aria-label="초대할 이메일"
                  value={inviteEmail}
                  onChange={(event) => {
                    setInviteEmail(event.target.value);
                    setError(null);
                  }}
                />
                <div className="dr-form-row">
                  <button className="dr-save" type="submit" disabled={busy}>
                    {busy ? '초대하는 중…' : '초대하기'}
                  </button>
                  <button className="dr-cancel" type="button" onClick={resetForms} disabled={busy}>
                    취소
                  </button>
                </div>
              </form>
            ) : (
              <button
                className="dr-add"
                type="button"
                aria-expanded={false}
                onClick={() => {
                  resetForms();
                  setInline('invite');
                }}
              >
                <b>＋</b> 이메일로 초대하기
              </button>
            )}
            <p className="dr-hint">
              초대한 주소는 처음 로그인할 때 이 가계부가 바로 열려요.
            </p>
          </div>

          <div className="dr-danger">
            {inline === 'leave' ? (
              <div className="dr-confirm">
                <p>이 가계부에서 나갈까요? 남은 사람은 계속 쓸 수 있어요.</p>
                <div className="dr-form-row">
                  <button
                    className="dr-save danger"
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const ok = await run(onLeaveLedger, '가계부에서 나왔어요.');
                      if (ok) requestClose();
                    }}
                  >
                    {busy ? '나가는 중…' : '나가기'}
                  </button>
                  <button className="dr-cancel" type="button" onClick={resetForms} disabled={busy}>
                    취소
                  </button>
                </div>
              </div>
            ) : (
              <button className="dr-out" type="button" onClick={() => setInline('leave')}>
                가계부 나가기
              </button>
            )}

            {ownerLedger ? (
              inline === 'delete' ? (
                <div className="dr-confirm">
                  <p>
                    <b>{current?.name}</b> 가계부와 그 안의 내역을 모두 지웁니다. 되돌릴 수 없어요.
                  </p>
                  <div className="dr-form-row">
                    <button
                      className="dr-save danger"
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const ok = await run(onDeleteLedger, '가계부를 지웠어요.');
                        if (ok) requestClose();
                      }}
                    >
                      {busy ? '지우는 중…' : '가계부 지우기'}
                    </button>
                    <button className="dr-cancel" type="button" onClick={resetForms} disabled={busy}>
                      취소
                    </button>
                  </div>
                </div>
              ) : (
                <button className="dr-out" type="button" onClick={() => setInline('delete')}>
                  가계부 지우기
                </button>
              )
            ) : null}
          </div>

          {error ? (
            <p className="dr-error" role="alert">
              {error}
            </p>
          ) : null}
          {note ? (
            <p className="dr-note" role="status">
              {note}
            </p>
          ) : null}
        </section>

        {/* ② 설정 */}
        <section className="dr-sec" aria-label="설정">
          <h3 className="dr-label">
            <span className="dr-num" aria-hidden="true">2</span> 설정
          </h3>

          <div className="dr-me">
            <span className={`av-lg av-${personTone(myName)}`} aria-hidden="true">
              {initialOf(myName)}
            </span>
            <span className="dr-m-txt">
              <span className="dr-m-name">{myName}</span>
              <span className="dr-m-mail">{shortEmail(myEmail)}</span>
            </span>
            <span className="dr-m-role">{myRole === 'owner' ? '만든 사람' : '함께 쓰는 사람'}</span>
          </div>

          <button className="dr-quick" type="button" onClick={onExport} disabled={busy}>
            <span>CSV 내보내기</span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>

          <button className="dr-quick" type="button" onClick={onSignOut} disabled={busy}>
            <span>로그아웃</span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>
        </section>

        <p className="dr-foot">부부 가계부 · 함께 쓰는 살림 기록</p>
      </aside>
    </div>
  );
}
