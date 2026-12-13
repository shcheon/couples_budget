import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { initialOf, personTone, shortEmail } from '../lib/people';
import type { Ledger, LedgerMember } from '../types';

interface SidePanelProps {
  ledgers: readonly Ledger[];
  /** 가계부마다 몇 명이 함께 쓰는지만 세어 보여 준다. */
  members: readonly LedgerMember[];
  currentLedgerId: string;
  myEmail: string;
  myName: string;
  /** 지금 가계부에서 내 역할 (멤버가 아니면 null) */
  myRole: 'owner' | 'member' | null;
  onClose: () => void;
  onSwitchLedger: (ledgerId: string) => void;
  onCreateLedger: (name: string) => Promise<string | null>;
  onSignOut: () => void;
}

type Inline = 'newBook' | null;

/**
 * 왼쪽에서 미끄러지는 서랍 — 피클 앱처럼 두 칸으로 나눈다.
 * ① 가계부: 가계부 고르기 · 새 가계부
 * ② 설정: 로그인한 계정 · 로그아웃
 *
 * 초대·나가기는 가계부 화면 오른쪽 위 버튼이, 함께 쓰는 사람은 머리의
 * 공유 아바타가 맡는다.
 */
export default function SidePanel({
  ledgers,
  members,
  currentLedgerId,
  myEmail,
  myName,
  myRole,
  onClose,
  onSwitchLedger,
  onCreateLedger,
  onSignOut,
}: SidePanelProps) {
  const [open, setOpen] = useState(false);
  const [inline, setInline] = useState<Inline>(null);
  const [bookName, setBookName] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const closeRef = useRef<HTMLButtonElement>(null);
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

  const countByLedger = useMemo(() => {
    const map = new Map<string, number>();
    members.forEach((member) => map.set(member.ledger_id, (map.get(member.ledger_id) ?? 0) + 1));
    return map;
  }, [members]);

  const resetForms = () => {
    setInline(null);
    setBookName('');
    setError(null);
    setNote(null);
  };

  const submitBook = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = bookName.trim();
    if (!name) {
      setError('가계부 이름을 적어 주세요.');
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    const failure = await onCreateLedger(name);
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    setInline(null);
    setBookName('');
    setNote('새 가계부를 만들었어요.');
  };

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
                    <i>{count > 1 ? `${count}명 함께 쓰는 장부` : '함께 쓰는 살림 장부'}</i>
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
