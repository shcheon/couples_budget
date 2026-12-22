import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CategoryIcon, IconBaby, IconCalendar, IconChevron, IconClose, IconCookbook, IconGear, IconPlus, IconBanknote, IconWallet } from './Icons';
import PiggyBank from './PiggyBank';
import type { InfoKind } from '../data/info';
import { APP_VERSION } from '../lib/version';
import type { AppView, Ledger } from '../types';

interface SidePanelProps {
  ledgers: readonly Ledger[];
  currentLedgerId: string;
  /** 지금 보고 있는 화면 */
  view: AppView;
  onClose: () => void;
  onSwitchLedger: (ledgerId: string) => void;
  onSelectView: (view: AppView) => void;
  onCreateLedger: (name: string) => Promise<string | null>;
  onOpenChangelog: () => void;
  onOpenInfo: (kind: InfoKind) => void;
  /** 서랍 안 텍스트 대신 토스트로 알릴 때 쓴다 */
  onToast: (text: string) => void;
}

type Inline = 'newBook' | null;

/** `2세 계획 준비` 메뉴를 열어 둘지 — 기기에 남긴다(기본은 숨김). */
const K_BABY_MENU = 'rb_baby_menu';

function readBabyMenu(): boolean {
  try {
    return window.localStorage.getItem(K_BABY_MENU) === '1';
  } catch {
    return false;
  }
}

/**
 * 왼쪽에서 미끄러지는 서랍 — 두 묶음으로 나눈다.
 * ① 가계부: '가계부' 제목 아래 가계부 고르기 · 새 가계부 (번호 배지 없음)
 * ② 화면 이동: 상위 제목·번호 없이 구분선 아래 🍼 2세 계획 준비 · ✈️ 여행계획 · 재무결산 · 쿡북 · 📅 일정관리 · ⚙️ 설정을
 *    설정 메뉴와 같은 모양으로 이어 붙인다. 계정·알림·로그아웃은 설정 화면 안에만 있다.
 */
export default function SidePanel({
  ledgers,
  currentLedgerId,
  view,
  onClose,
  onSwitchLedger,
  onSelectView,
  onCreateLedger,
  onOpenChangelog,
  onOpenInfo,
  onToast,
}: SidePanelProps) {
  const [open, setOpen] = useState(false);
  const [inline, setInline] = useState<Inline>(null);
  /** 리치봉봉 아이콘을 세 번 누르면 켜지는 `2세 계획 준비` 메뉴 (기본은 숨김) */
  const [babyMenu, setBabyMenu] = useState<boolean>(readBabyMenu);
  /** 연속으로 누른 횟수 — 마지막 누름에서 1.2초가 지나면 처음부터 센다. */
  const tapsRef = useRef({ count: 0, last: 0 });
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

  /**
   * 서랍 머리의 리치봉봉 아이콘을 짧은 사이에 세 번 누르면 `2세 계획 준비` 메뉴를 켜고 끈다.
   * 한 번 열면 이 기기에 기억해 두어, 다음에 들어와도 그대로 보인다.
   */
  const tapBrand = () => {
    const now = Date.now();
    const prev = tapsRef.current;
    const count = now - prev.last <= 1200 ? prev.count + 1 : 1;
    tapsRef.current = { count, last: now };
    if (count < 3) return;
    tapsRef.current = { count: 0, last: 0 };
    const next = !babyMenu;
    setBabyMenu(next);
    try {
      window.localStorage.setItem(K_BABY_MENU, next ? '1' : '0');
    } catch {
      /* 기억하지 못해도 이번 서랍에서는 그대로 보인다 */
    }
    setError(null);
    onToast(next ? '2세 계획 준비 메뉴를 열었어요.' : '2세 계획 준비 메뉴를 숨겼어요.');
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
          {/* click 은 빠른 연속 누름에서 아이폰이 놓칠 수 있어 누르는 순간(pointerdown)에 센다 */}
          <h2 id="drawerTitle" className="dr-title" onPointerDown={tapBrand}>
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
          <div className="dr-label-row">
            <h3 className="dr-label">가계부</h3>
            <button
              className="dr-add-small"
              type="button"
              aria-label="새 가계부 추가"
              title="새 가계부 추가"
              aria-expanded={inline === 'newBook'}
              onClick={() => {
                if (inline === 'newBook') {
                  resetForms();
                } else {
                  resetForms();
                  setInline('newBook');
                }
              }}
            >
              <IconPlus />
            </button>
          </div>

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
          ) : null}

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

        {/* ②~⑤ 화면 이동 — 상위 제목·번호 없이, 설정처럼 메뉴 줄만 이어 붙인다 */}
        <section className="dr-sec dr-sec-plain dr-nav" aria-label="화면 이동">
          {/* 🍼 2세 계획 준비 — 서랍 머리 아이콘을 세 번 누를 때만 나타난다 (숨기면 그 화면에 있어도 사라진다) */}
          {babyMenu ? (
            <button
              className={view === 'baby' ? 'dr-quick is-on' : 'dr-quick'}
              type="button"
              aria-current={view === 'baby' ? 'page' : undefined}
              onClick={() => goView('baby')}
            >
              <span>
                <b className="dr-quick-title"><span className="tp-sec-ico dr-nav-ico is-baby" aria-hidden="true"><IconBaby /></span>2세 계획 준비</b>
              </span>
              <span className="chev" aria-hidden="true">
                <IconChevron />
              </span>
            </button>
          ) : null}

          <button
            className={view === 'trip' ? 'dr-quick is-on' : 'dr-quick'}
            type="button"
            aria-current={view === 'trip' ? 'page' : undefined}
            onClick={() => goView('trip')}
          >
            <span>
              <b className="dr-quick-title"><span className="tp-sec-ico dr-nav-ico is-trip" aria-hidden="true"><CategoryIcon name="항공·이동" /></span>여행계획</b>
            </span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>

          <button
            className={view === 'recurring' ? 'dr-quick is-on' : 'dr-quick'}
            type="button"
            aria-current={view === 'recurring' ? 'page' : undefined}
            onClick={() => goView('recurring')}
          >
            <span>
              <b className="dr-quick-title"><span className="tp-sec-ico dr-nav-ico is-recurring" aria-hidden="true"><IconBanknote /></span>재무결산</b>
            </span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>

          <button
            className={view === 'cookbook' ? 'dr-quick is-on' : 'dr-quick'}
            type="button"
            aria-current={view === 'cookbook' ? 'page' : undefined}
            onClick={() => goView('cookbook')}
          >
            <span>
              <b className="dr-quick-title"><span className="tp-sec-ico dr-nav-ico is-cookbook" aria-hidden="true"><IconCookbook /></span>쿡북</b>
            </span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>

          <button
            className={view === 'calendar' ? 'dr-quick is-on' : 'dr-quick'}
            type="button"
            aria-current={view === 'calendar' ? 'page' : undefined}
            onClick={() => goView('calendar')}
          >
            <span>
              <b className="dr-quick-title"><span className="tp-sec-ico dr-nav-ico is-cal" aria-hidden="true"><IconCalendar /></span>일정관리</b>
            </span>
            <span className="chev" aria-hidden="true">
              <IconChevron />
            </span>
          </button>

          <button
            className={view === 'settings' ? 'dr-quick is-on' : 'dr-quick'}
            type="button"
            aria-current={view === 'settings' ? 'page' : undefined}
            onClick={() => goView('settings')}
          >
            <span>
              <b className="dr-quick-title"><span className="tp-sec-ico dr-nav-ico is-settings" aria-hidden="true"><IconGear /></span>설정</b>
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
