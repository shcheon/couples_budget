import { useEffect } from 'react';
import EntryForm from './EntryForm';
import { IconClose } from './Icons';
import type { PickerEvent } from './DatePicker';
import { toDraft } from '../lib/entries';
import type { BudgetEntry, EntryDraft } from '../types';

interface EditSheetProps {
  entry: BudgetEntry;
  /** 작성자 칩 — 지금 가계부 멤버(와 예전 기록의 이름) */
  people: readonly string[];
  /** 카테고리·메모 후보를 뽑을 전체 내역 */
  entries: readonly BudgetEntry[];
  /** 달력에 점으로 표시할 가족 일정 */
  events?: readonly PickerEvent[];
  onClose: () => void;
  onSave: (entry: BudgetEntry, draft: EntryDraft) => Promise<string | null>;
  onDelete: (entry: BudgetEntry) => void;
}

/** 내역 한 건 고치기 — 아래에서 올라오는 시트. */
export default function EditSheet({ entry, people, entries, events = [], onClose, onSave, onDelete }: EditSheetProps) {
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
      <button className="backdrop" type="button" aria-label="닫기" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="editTitle">
        <div className="grip" />
        <div className="sheet-head">
          <h3 id="editTitle">내역 수정</h3>
          <button className="icon-btn" type="button" aria-label="닫기" onClick={onClose}>
            <IconClose />
          </button>
        </div>
        <div className="sheet-body">
          <EntryForm
            key={entry.id}
            initial={toDraft(entry)}
            people={people}
            entries={entries}
            events={events}
            onSave={(draft) => onSave(entry, draft)}
          />
          <button className="del-btn" type="button" onClick={() => onDelete(entry)}>
            이 내역 삭제하기
          </button>
        </div>
      </div>
    </div>
  );
}
