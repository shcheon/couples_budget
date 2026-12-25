import { useEffect } from 'react';
import DragSheet from './DragSheet';
import EntryForm from './EntryForm';
import { IconClose, IconTrash } from './Icons';
import { toDraft } from '../lib/entries';
import type { BudgetEntry, EntryDraft } from '../types';
import { useI18n } from '../lib/i18n';

interface EditSheetProps {
  entry: BudgetEntry;
  /** 작성자 칩 — 지금 가계부 멤버(와 예전 기록의 이름) */
  people: readonly string[];
  /** 카테고리·메모 후보를 뽑을 전체 내역 */
  entries: readonly BudgetEntry[];
  onClose: () => void;
  onSave: (entry: BudgetEntry, draft: EntryDraft) => Promise<string | null>;
  onDelete: (entry: BudgetEntry) => void;
}

/** 내역 한 건 고치기 — 아래에서 올라오는 시트. */
export default function EditSheet({ entry, people, entries, onClose, onSave, onDelete }: EditSheetProps) {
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
      <DragSheet className="sheet" role="dialog" aria-modal="true" aria-labelledby="editTitle" onClose={onClose}>
        <div className="grip" />
        <div className="sheet-head">
          <h3 id="editTitle">{t('내역 수정')}</h3>
          {/* v1.18.3 — 글자 단추 대신 우상단 휴지통 하나로 (다른 수정 팝업 · 체크 항목과 같은 모양) */}
          <div className="tp-sheet-acts">
            <button
              className="tp-sheet-del"
              type="button"
              aria-label={t('이 내역 삭제하기')}
              title={t('이 내역 삭제하기')}
              onClick={() => onDelete(entry)}
            >
              <IconTrash />
            </button>
            <button className="icon-btn sheet-close is-icon" type="button" aria-label={t('닫기')} title={t('닫기')} onClick={onClose}>
              <IconClose />
            </button>
          </div>
        </div>
        <div className="sheet-body">
          <EntryForm
            key={entry.id}
            initial={toDraft(entry)}
            people={people}
            entries={entries}
            onSave={(draft) => onSave(entry, draft)}
          />
        </div>
      </DragSheet>
    </div>
  );
}
