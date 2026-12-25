import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '../lib/i18n';

interface RenameLedgerDialogProps {
  currentName: string;
  onClose: () => void;
  onRename: (name: string) => Promise<string | null>;
}

/** 가계부 이름 바꾸기 — 제목 옆 ✏️ 를 누르면 열린다. */
export default function RenameLedgerDialog({ currentName, onClose, onRename }: RenameLedgerDialogProps) {
  const { t } = useI18n();
  const [name, setName] = useState(currentName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.body.classList.add('is-locked');
    const timer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    }, 60);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean) {
      setError(t('가계부 이름을 적어 주세요.'));
      return;
    }
    if (clean === currentName.trim()) {
      onClose();
      return;
    }
    setBusy(true);
    setError(null);
    const failure = await onRename(clean);
    setBusy(false);
    if (failure) setError(failure);
    else onClose();
  };

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={onClose} />
      <div className="dialog rename-dialog" role="dialog" aria-modal="true" aria-labelledby="renameTitle">
        <h3 id="renameTitle">{t('가계부 이름 바꾸기')}</h3>
        <p>{t('지금 이름은 ‘{name}’이에요.', { name: currentName })}</p>
        <form onSubmit={submit}>
          <input
            ref={inputRef}
            className="dr-input"
            type="text"
            autoComplete="off"
            maxLength={40}
            aria-label={t('새 가계부 이름')}
            placeholder={t('예: 2027 살림')}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          {error ? (
            <p className="invite-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="dr-form-row">
            <button className="dr-save" type="submit" disabled={busy}>
              {busy ? t('바꾸는 중…') : t('이름 바꾸기')}
            </button>
            <button className="dr-cancel" type="button" onClick={onClose} disabled={busy}>
              {t('취소')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
