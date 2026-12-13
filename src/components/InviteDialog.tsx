import { useEffect, useRef, useState, type FormEvent } from 'react';

interface InviteDialogProps {
  /** 지금 보고 있는 가계부 이름 — 어디에 초대하는지 한 줄로 알려 준다. */
  ledgerName: string;
  onClose: () => void;
  onInvite: (email: string, displayName: string) => Promise<string | null>;
}

/**
 * 가계부 화면 오른쪽 위 `초대` 버튼이 여는 작은 창.
 * 이메일과 부를 이름을 받아 지금 가계부에 바로 초대한다.
 */
export default function InviteDialog({ ledgerName, onClose, onInvite }: InviteDialogProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    document.body.classList.add('is-locked');
    const focusTimer = window.setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 60);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      aliveRef.current = false;
      document.body.classList.remove('is-locked');
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
    };
    // onClose 는 부모의 setState 라 매번 새로 만들어지지만, 다시 걸 이유는 없다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const address = email.trim().toLowerCase();
    const who = name.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('초대할 이메일 주소를 다시 확인해 주세요.');
      return;
    }
    if (!who) {
      setError('그 사람을 부를 이름을 적어 주세요. (예: 세린)');
      return;
    }
    setBusy(true);
    setError(null);
    const failure = await onInvite(address, who);
    if (!aliveRef.current) return;
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    setName('');
    setEmail('');
    setDone(`${who} 님을 초대했어요.`);
    window.setTimeout(() => {
      if (aliveRef.current) onClose();
    }, 1400);
  };

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label="닫기" onClick={onClose} />
      <div className="dialog invite-dialog" role="dialog" aria-modal="true" aria-labelledby="inviteTitle">
        <h3 id="inviteTitle">이메일로 초대하기</h3>
        <p>{ledgerName} 가계부에 함께 쓸 사람을 초대해요.</p>

        {done ? (
          <p className="invite-done" role="status">
            {done}
          </p>
        ) : (
          <form onSubmit={submit}>
            <input
              ref={nameRef}
              className="dr-input"
              type="text"
              autoComplete="off"
              maxLength={12}
              placeholder="부를 이름 (예: 세린)"
              aria-label="초대할 사람 이름"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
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
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
            />
            <div className="dr-form-row">
              <button className="dr-save" type="submit" disabled={busy}>
                {busy ? '초대하는 중…' : '초대하기'}
              </button>
              <button className="dr-cancel" type="button" onClick={onClose} disabled={busy}>
                취소
              </button>
            </div>
            <p className="invite-note">초대한 주소로 처음 로그인하면 이 가계부가 바로 열려요.</p>
            {error ? (
              <p className="invite-error" role="alert">
                {error}
              </p>
            ) : null}
          </form>
        )}
      </div>
    </div>
  );
}
