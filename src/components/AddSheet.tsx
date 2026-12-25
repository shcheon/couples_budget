import { useEffect } from 'react';
import DragSheet from './DragSheet';
import EntryForm from './EntryForm';
import { IconClose } from './Icons';
import type { BudgetEntry, EntryDraft } from '../types';
import { useI18n } from '../lib/i18n';

interface AddSheetProps {
  /** 처음 채워 둘 값 — 고른 날이 있으면 그 날짜로 */
  initial: EntryDraft;
  /** 작성자 칩 — 지금 가계부 멤버(와 예전 기록의 이름) */
  people: readonly string[];
  /** 카테고리·메모 후보를 뽑을 전체 내역 */
  entries: readonly BudgetEntry[];
  onClose: () => void;
  onSave: (draft: EntryDraft) => Promise<string | null>;
}

/** 오른쪽 아래 `+` 를 누르면 아래에서 올라오는 내역 추가 시트 — 수정 시트와 같은 폼을 쓴다. */
export default function AddSheet({ initial, people, entries, onClose, onSave }: AddSheetProps) {
  const { t } = useI18n();
  useEffect(() => {
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div className="sheet-wrap">
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={onClose} />
      <DragSheet className="sheet" role="dialog" aria-modal="true" aria-labelledby="addTitle" onClose={onClose}>
        <div className="grip" />
        <div className="sheet-head">
          <h3 id="addTitle">{t('내역 추가')}</h3>
          <button className="icon-btn sheet-close is-icon" type="button" aria-label={t('닫기')} title={t('닫기')} onClick={onClose}>
            <IconClose />
          </button>
        </div>
        <div className="sheet-body">
          <EntryForm initial={initial} people={people} entries={entries} onSave={onSave} />
        </div>
      </DragSheet>
    </div>
  );
}
