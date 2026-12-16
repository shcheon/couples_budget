import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { IconChevron, IconClose, IconPlus, IconWallet } from './Icons';
import PiggyBank from './PiggyBank';
import { initialOf, personTone, shortEmail } from '../lib/people';
import type { InfoKind } from '../data/info';
import { APP_VERSION } from '../lib/version';
import type { AppView, Ledger } from '../types';

interface SidePanelProps {
  ledgers: readonly Ledger[];
  currentLedgerId: string;
  myEmail: string;
  myName: string;
  /** 지금 보고 있는 화면 */
  view: AppView;
  onClose: () => void;
  onSwitchLedger: (ledgerId: string) => void;
  onSelectView: (view: AppView) => void;
  onCreateLedger: (name: string) => Promise<string | null>;
  onOpenChangelog: () => void;
  onOpenInfo: (kind: InfoKind) => void;
}

type Inline = 'newBook' | null;

/**
 * 왼쪽에서 미끄러지는 서랍 — 다섯 칸으로 나눈다.
 * ① 가계부: 가계부 고르기 · 새 가계부
 * ② 일정관리: 달력과 일정 화면으로
 * ③ 2세 계획 준비: 임신준비 → 임신중 → 출산
 * ④ 여행계획: 노션 스타일 일정 · 경비
 * ⑤ 설정: 계정·알림·로그아웃은 설정 화면 안에만 있다.
 */
export default function SidePanel({
  ledgers,
  currentLedgerId,
  myEmail,
  myName,
  view,
  onClose,
  onSwitchLedger,
  onSelectView,
  onCreateLedger,
  onOpenChangelog,
  onOpenInfo,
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
          <h2 id="drawerTitle">
            <span className="dr-brand" aria-hidden="true">
              <PiggyBank className="dr-brand-svg" />
            </span>
            리치봉봉
          </h2>
          <button ref={closeRef} className="icon-btn" type="button" aria-label="닫기" onClick={requestClose}>
            <IconClose />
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
                    <IconWallet />
                  </span>
                  <span className="dr-book-txt">
                    <b>{ledger.name}</b>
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
              <b>
                <IconPlus />
              </b> 새 가계부 만들기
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
            </span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>
        </section>

        {/* ③ 2세 계획 준비 — 가계부와 상관없이 열리는 준비 화면 */}
        <section className={`dr-sec${view === 'baby' ? ' is-now' : ''}`} aria-label="2세 계획 준비">
          <h3 className="dr-label">
            <span className="dr-num" aria-hidden="true">
              3
            </span>{' '}
            2세 계획 준비
            {view === 'baby' ? <span className="dr-here">보는 중</span> : null}
          </h3>
          <button className="dr-quick" type="button" onClick={() => goView('baby')}>
            <span>
              <b className="dr-quick-title">🍼 2세 계획 준비</b>
            </span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>
        </section>

        {/* ④ 여행계획 — 가계부와 상관없이 열리는 준비 화면 */}
        <section className={`dr-sec${view === 'trip' ? ' is-now' : ''}`} aria-label="여행계획">
          <h3 className="dr-label">
            <span className="dr-num" aria-hidden="true">
              4
            </span>{' '}
            여행계획
            {view === 'trip' ? <span className="dr-here">보는 중</span> : null}
          </h3>
          <button className="dr-quick" type="button" onClick={() => goView('trip')}>
            <span>
              <b className="dr-quick-title">✈️ 여행계획</b>
            </span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>
        </section>

        {/* ⑤ 설정 — 내 프로필 버튼만. 계정·구글 캘린더·알림·로그아웃은 설정 화면 안에서 */}
        <section className={`dr-sec${view === 'settings' ? ' is-now' : ''}`} aria-label="설정">
          <h3 className="dr-label">
            <span className="dr-num" aria-hidden="true">
              5
            </span>{' '}
            ⚙️ 설정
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
              <IconChevron />
            </span>
          </button>
        </section>

        {/* 바닥: 안내·정책·변경이력 (세로로) */}
        <div className="dr-stack">
          <button className="dr-stack-btn" type="button" onClick={() => onOpenInfo('about')}>
            <span>서비스 소개</span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>
          <button className="dr-stack-btn" type="button" onClick={() => onOpenInfo('privacy')}>
            <span>개인정보처리방침</span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>
          <button className="dr-stack-btn" type="button" onClick={() => onOpenInfo('terms')}>
            <span>이용약관</span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>
          <button className="dr-stack-btn" type="button" onClick={onOpenChangelog}>
            <span>변경이력</span>
            <span className="dr-ver">{APP_VERSION}</span>
          </button>
        </div>
        <p className="dr-foot">리치봉봉</p>
      </aside>
    </div>
  );
}
