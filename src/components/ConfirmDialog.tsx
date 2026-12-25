import { useEffect } from 'react';
import { useI18n } from '../lib/i18n';

interface ConfirmDialogProps {
  title: string;
  text: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/** 되돌릴 수 없는 일을 한 번 더 묻는 작은 창. */
export default function ConfirmDialog({
  title,
  text,
  confirmLabel,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  useEffect(() => {
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onCancel]);

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={onCancel} />
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirmTitle">
        <h3 id="confirmTitle">{title}</h3>
        <p>{text}</p>
        <div className="dialog-actions">
          <button className="d-ghost" type="button" onClick={onCancel}>
            {t('취소')}
          </button>
          <button className="d-danger" type="button" onClick={onConfirm}>
            {confirmLabel ?? t('삭제')}
          </button>
        </div>
      </div>
    </div>
  );
}
