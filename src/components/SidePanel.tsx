import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { initialOf, personTone, shortEmail } from '../lib/people';
import type { InfoKind } from '../data/info';
import { APP_VERSION } from '../lib/version';
import type { AppView, Ledger, LedgerMember } from '../types';

interface SidePanelProps {
  ledgers: readonly Ledger[];
  /** 가계부마다 몇 명이 함께 쓰는지만 세어 보여 준다. */
  members: readonly LedgerMember[];
  currentLedgerId: string;
  myEmail: string;
  myName: string;
  /** 지금 보고 있는 화면 */
  view: AppView;
  /** 설정 섹션의 푸시 알림 스위치 */
  push: {
    on: boolean;
    busy: boolean;
    available: boolean;
    note: string | null;
  };
  onClose: () => void;
  onSwitchLedger: (ledgerId: string) => void;
  onSelectView: (view: AppView) => void;
  onCreateLedger: (name: string) => Promise<string | null>;
  onTogglePush: (next: boolean) => void;
  onOpenChangelog: () => void;
  onOpenInfo: (kind: InfoKind) => void;
  onSignOut: () => void;
}

type Inline = 'newBook' | null;

/**
 * 왼쪽에서 미끄러지는 서랍 — 세 칸으로 나눈다.
 * ① 가계부: 가계부 고르기 · 새 가계부
 * ② 일정관리: 달력과 일정 화면으로
 * ③ 설정: 함께 쓰는 계정(이메일) · 푸시 알림 · 약관/방침 · 로그아웃
 */
export default function SidePanel({
  ledgers,
  members,
  currentLedgerId,
  myEmail,
  myName,
  view,
  push,
  onClose,
  onSwitchLedger,
  onSelectView,
  onCreateLedger,
  onTogglePush,
  onOpenChangelog,
  onOpenInfo,
  onSignOut,
}: SidePanelProps) {
  const [open, setOpen] = useState(false);
  const [inline, setInline] = useState<Inline>(null);
  const [bookName, setBookName] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const closeRef = useRef<HTMLButtonElement>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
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

  const goView = (next: AppView) => {
    onSelectView(next);
    resetForms();
  };

  return (
    <div className={`drawer-wrap${open ? ' is-open' : ''}`}>
      <button className="drawer-backdrop" type="button" aria-label="닫기" onClick={requestClose} />
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawerTitle"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          if (touch) swipeRef.current = { x: touch.clientX, y: touch.clientY };
        }}
        onTouchEnd={(event) => {
          const start = swipeRef.current;
          swipeRef.current = null;
          if (!start) return;
          const touch = event.changedTouches[0];
          if (!touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          // 열린 패널을 왼쪽으로 쓸면 닫는다.
          if (dx <= -52 && Math.abs(dx) > Math.abs(dy) * 1.3) requestClose();
        }}
      >
        <div className="drawer-head">
          <h2 id="drawerTitle">공용 가계부</h2>
          <button ref={closeRef} className="icon-btn" type="button" aria-label="닫기" onClick={requestClose}>
            ✕
          </button>
        </div>

        {/* ① 가계부 */}
        <section className={`dr-sec${view === 'budget' ? ' is-now' : ''}`} aria-label="가계부">
          <h3 className="dr-label">
            <span className="dr-num" aria-hidden="true">1</span> 가계부
            {view === 'budget' ? <span className="dr-here">보는 중</span> : null}
          </h3>

          <div className="dr-books">
            {ledgers.map((ledger) => {
              const active = ledger.id === currentLedgerId;
              const count = countByLedger.get(ledger.id) ?? 0;
              return (
                <button
                  key={ledger.id}
                  type="button"
                  className={active && view === 'budget' ? 'dr-book is-on' : 'dr-book'}
                  aria-pressed={active}
                  onClick={() => {
                    resetForms();
                    if (!active) onSwitchLedger(ledger.id);
                    if (view !== 'budget') onSelectView('budget');
                  }}
                >
                  <span className="dr-book-ico" aria-hidden="true">
                    💰
                  </span>
                  <span className="dr-book-txt">
                    <b>{ledger.name}</b>
                    <i>{count > 1 ? `${count}명 함께 쓰는 장부` : '함께 쓰는 경비 장부'}</i>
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

        {/* ② 일정관리 */}
        <section className={`dr-sec${view === 'calendar' ? ' is-now' : ''}`} aria-label="일정관리">
          <h3 className="dr-label">
            <span className="dr-num" aria-hidden="true">2</span> 일정관리
            {view === 'calendar' ? <span className="dr-here">보는 중</span> : null}
          </h3>
          <button className="dr-quick" type="button" onClick={() => goView('calendar')}>
            <span>
              <b className="dr-quick-title">일정관리</b>
              <i className="dr-quick-sub">달력 · 가족 일정 · 구글 캘린더</i>
            </span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>
        </section>

        {/* ③ 설정 — 계정 · 푸시 알림 · 약관/방침 · 로그아웃 */}
        <section className={`dr-sec${view === 'settings' ? ' is-now' : ''}`} aria-label="설정">
          <h3 className="dr-label">
            <span className="dr-num" aria-hidden="true">3</span> My Page
            {view === 'settings' ? <span className="dr-here">보는 중</span> : null}
          </h3>

          <button className="dr-me dr-me-btn" type="button" onClick={() => goView('settings')}>
            <span className={`av-lg av-${personTone(myName)}`} aria-hidden="true">
              {initialOf(myName)}
            </span>
            <span className="dr-m-txt">
              <span className="dr-m-name">{myName}</span>
              <span className="dr-m-mail">{shortEmail(myEmail)}</span>
            </span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>

          <div className="dr-toggle-row">
            <span className="dr-toggle-txt">
              <b>푸시 알림</b>
              <i>{push.note ?? (push.available ? (push.on ? '이 기기로 새 내역 알림을 받아요' : '새 내역을 이 기기로 알림') : 'VAPID 키 설정 후 활성화됩니다')}</i>
            </span>
            <label className={push.on ? 'switch is-on' : 'switch'}>
              <input
                type="checkbox"
                role="switch"
                aria-label="웹 푸시 알림"
                checked={push.on}
                disabled={push.busy || !push.available}
                onChange={(event) => onTogglePush(event.target.checked)}
              />
              <span className="switch-track" aria-hidden="true">
                <span className="switch-knob" />
              </span>
            </label>
          </div>

          <button className="dr-quick" type="button" onClick={onSignOut} disabled={busy}>
            <span>로그아웃</span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>
        </section>

        {/* 바닥: 안내·정책·변경이력 (세로로) */}
        <div className="dr-stack">
          <button className="dr-stack-btn" type="button" onClick={() => onOpenInfo('about')}>
            <span>서비스 소개</span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
          <button className="dr-stack-btn" type="button" onClick={() => onOpenInfo('privacy')}>
            <span>개인정보처리방침</span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
          <button className="dr-stack-btn" type="button" onClick={() => onOpenInfo('terms')}>
            <span>이용약관</span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
          <button className="dr-stack-btn" type="button" onClick={onOpenChangelog}>
            <span>변경이력</span>
            <span className="dr-ver">{APP_VERSION}</span>
          </button>
        </div>
        <p className="dr-foot">함께 쓰는 공용 가계부</p>
      </aside>
    </div>
  );
}
