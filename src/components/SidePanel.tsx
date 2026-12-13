import { useCallback, useEffect, useRef, useState } from 'react';

interface SidePanelProps {
  /** 어디를 보고 열었는지 — members 면 '함께 쓰는 사람'을 잠깐 강조한다. */
  focus?: 'top' | 'members';
  onClose: () => void;
  onOpenBudget: () => void;
  onExport: () => void;
}

/** 왼쪽에서 미끄러지는 가계부 서랍 — 가계부 목록 · 함께 쓰는 사람 · 빠른 메뉴. */
export default function SidePanel({ focus = 'top', onClose, onOpenBudget, onExport }: SidePanelProps) {
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState<'newBook' | 'invite' | null>(null);
  const [flash, setFlash] = useState(focus === 'members');

  const closeRef = useRef<HTMLButtonElement>(null);
  const membersRef = useRef<HTMLElement>(null);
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

        <section className="dr-sec" aria-label="내 가계부">
          <h3 className="dr-label">내 가계부</h3>
          <div className="dr-book is-on">
            <span className="dr-book-ico" aria-hidden="true">
              💰
            </span>
            <span className="dr-book-txt">
              <b>부부 공용 가계부</b>
              <i>세린 · 승현 함께 쓰는 장부</i>
            </span>
            <span className="dr-now">보는 중</span>
          </div>
          <button
            className="dr-add"
            type="button"
            aria-expanded={hint === 'newBook'}
            aria-controls="newBookHint"
            onClick={() => setHint((now) => (now === 'newBook' ? null : 'newBook'))}
          >
            <b>＋</b> 새 가계부 만들기
          </button>
          {hint === 'newBook' ? (
            <p className="dr-hint" id="newBookHint" role="status">
              이메일 로그인과 다중 가계부 연동이 준비되면 여기서 바로 새 가계부를 만들 수 있어요. 지금은 이 장부 하나를 함께
              씁니다.
            </p>
          ) : null}
        </section>

        <section
          ref={membersRef}
          id="drMembers"
          className={`dr-sec${flash ? ' is-flash' : ''}`}
          aria-label="함께 쓰는 사람"
        >
          <h3 className="dr-label">
            함께 쓰는 사람 <span className="dr-count">2</span>
          </h3>
          <ul className="dr-members">
            <li className="dr-member">
              <span className="av-lg av-hyun" aria-hidden="true">
                승
              </span>
              <span className="dr-m-name">승현</span>
              <span className="dr-m-role">나</span>
            </li>
            <li className="dr-member">
              <span className="av-lg av-serin" aria-hidden="true">
                세
              </span>
              <span className="dr-m-name">세린</span>
              <span className="dr-m-role">함께 쓰는 사람</span>
            </li>
          </ul>
          <button
            className="dr-add"
            type="button"
            aria-expanded={hint === 'invite'}
            aria-controls="inviteHint"
            onClick={() => setHint((now) => (now === 'invite' ? null : 'invite'))}
          >
            <b>＋</b> 이메일로 초대하기
          </button>
          {hint === 'invite' ? (
            <p className="dr-hint" id="inviteHint" role="status">
              이메일 로그인이 준비되면 주소만 넣어 초대할 수 있어요. 그 전에는 미니앱 오른쪽 위 ⋯ 메뉴의 공유로 초대해 주세요.
            </p>
          ) : null}
        </section>

        <section className="dr-sec" aria-label="빠른 메뉴">
          <h3 className="dr-label">빠른 메뉴</h3>
          <button className="dr-quick" type="button" onClick={onOpenBudget}>
            <span>예산 설정</span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>
          <button className="dr-quick" type="button" onClick={onExport}>
            <span>CSV 내보내기</span>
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
