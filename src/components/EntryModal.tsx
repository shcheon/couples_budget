import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { buildEntry, categoryOptions, digitsOnly, memoSuggestions, toDraft, validateDraft } from '../lib/entries';
import { formatAmount, oneLine } from '../lib/format';
import {
  CATEGORIES,
  PEOPLE,
  type BudgetEntry,
  type EntryDraft,
  type Person,
  type TxType,
} from '../types';

export interface EntryModalProps {
  mode: 'add' | 'edit';
  /** 수정할 내역 (mode === 'edit' 일 때) */
  entry: BudgetEntry | null;
  /** 카테고리·메모 후보를 뽑을 전체 내역 */
  entries: readonly BudgetEntry[];
  defaultPerson: Person;
  defaultDate: string;
  onClose: () => void;
  /** 저장. 실패하면 화면에 보여 줄 문구를, 성공하면 null 을 돌려준다. */
  onSave: (entry: BudgetEntry) => Promise<string | null>;
  /** 삭제. 실패하면 문구를 돌려준다. */
  onDelete: (id: string) => Promise<string | null>;
}

/**
 * 내역 추가·수정 시트.
 * 삭제는 시트 안에서 한 번 더 확인하고, 메모는 지난 기록에서 골라 쓸 수 있다.
 */
export default function EntryModal({
  mode,
  entry,
  entries,
  defaultPerson,
  defaultDate,
  onClose,
  onSave,
  onDelete,
}: EntryModalProps) {
  const [draft, setDraft] = useState<EntryDraft>(() => {
    if (entry) return toDraft(entry);
    return {
      tx_type: 'expense',
      amount: '',
      tx_date: defaultDate,
      person: defaultPerson,
      category: CATEGORIES.expense[0],
      memo: '',
    };
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [memoOpen, setMemoOpen] = useState(false);

  const amountRef = useRef<HTMLInputElement>(null);
  const memoRef = useRef<HTMLInputElement>(null);

  const categories = useMemo(() => categoryOptions(draft.tx_type, entries), [draft.tx_type, entries]);
  const suggestions = useMemo(() => memoSuggestions(entries, draft.memo), [entries, draft.memo]);

  // 시트가 열려 있는 동안 본문 스크롤을 잠그고, Esc 로 닫는다.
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

  // 추가할 때는 금액 칸에 바로 커서를 둔다.
  useEffect(() => {
    if (mode !== 'add') return undefined;
    const timer = window.setTimeout(() => {
      amountRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [mode]);

  const changeType = (next: TxType) => {
    if (next === draft.tx_type) return;
    setDraft((current) => {
      const options = categoryOptions(next, entries);
      const category = options.includes(current.category) ? current.category : options[0];
      return { ...current, tx_type: next, category };
    });
    setError(null);
  };

  const changePerson = (next: Person) => {
    setDraft((current) => ({ ...current, person: next }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const problem = validateDraft(draft);
    if (problem) {
      setError(problem);
      amountRef.current?.focus();
      return;
    }
    setBusy('save');
    const failure = await onSave(buildEntry(draft, entry));
    setBusy(null);
    if (failure) setError(failure);
  };

  const handleDelete = async () => {
    if (!entry || busy) return;
    setBusy('delete');
    const failure = await onDelete(entry.id);
    setBusy(null);
    if (failure) {
      setConfirming(false);
      setError(failure);
    }
  };

  const pickMemo = (memo: string) => {
    setDraft((current) => ({ ...current, memo }));
    setMemoOpen(false);
    memoRef.current?.focus();
  };

  const showSuggest = memoOpen && suggestions.length > 0;

  return (
    <div className="sheet-wrap">
      <button className="backdrop" type="button" aria-label="닫기" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
        <div className="sheet-grip" />
        <div className="sheet-head">
          <h3 id="sheetTitle">{mode === 'edit' ? '내역 수정' : '내역 추가'}</h3>
          <button className="icon-btn" type="button" aria-label="닫기" onClick={onClose}>
            ✕
          </button>
        </div>

        <form id="entryForm" noValidate onSubmit={handleSubmit}>
          <div className="seg" role="group" aria-label="구분">
            <button
              type="button"
              className={draft.tx_type === 'expense' ? 'seg-btn is-on' : 'seg-btn'}
              data-type="expense"
              aria-pressed={draft.tx_type === 'expense'}
              onClick={() => changeType('expense')}
            >
              지출
            </button>
            <button
              type="button"
              className={draft.tx_type === 'income' ? 'seg-btn is-on' : 'seg-btn'}
              data-type="income"
              aria-pressed={draft.tx_type === 'income'}
              onClick={() => changeType('income')}
            >
              수입
            </button>
          </div>

          <label className="amount-field" htmlFor="fAmount">
            <span className="field-label">금액</span>
            <input
              id="fAmount"
              ref={amountRef}
              className="amount-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={draft.amount ? formatAmount(Number(draft.amount)) : ''}
              onChange={(event) => {
                const amount = digitsOnly(event.target.value);
                setDraft((current) => ({ ...current, amount }));
                setError(null);
              }}
            />
            <span className="amount-unit">원</span>
          </label>

          <div className="field-row">
            <label className="field" htmlFor="fDate">
              <span className="field-label">날짜</span>
              <input
                id="fDate"
                type="date"
                value={draft.tx_date}
                onChange={(event) => {
                  const txDate = event.target.value;
                  setDraft((current) => ({ ...current, tx_date: txDate }));
                  setError(null);
                }}
              />
            </label>
            <div className="field">
              <span className="field-label">쓴 사람</span>
              <div className="seg" role="group" aria-label="쓴 사람">
                {PEOPLE.map((person) => (
                  <button
                    key={person}
                    type="button"
                    className={draft.person === person ? 'seg-btn is-on' : 'seg-btn'}
                    data-author={person}
                    aria-pressed={draft.person === person}
                    onClick={() => changePerson(person)}
                  >
                    {person}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="field">
            <span className="field-label">카테고리</span>
            <div className="chips">
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  className={draft.category === category ? 'cat-chip is-on' : 'cat-chip'}
                  aria-pressed={draft.category === category}
                  onClick={() => setDraft((current) => ({ ...current, category }))}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="fMemo">
              메모 <span className="field-hint">(선택)</span>
            </label>
            <input
              id="fMemo"
              ref={memoRef}
              type="text"
              autoComplete="off"
              placeholder="예: 소나무마트 (계란, 양파)"
              value={draft.memo}
              onChange={(event) => {
                const memo = event.target.value;
                setDraft((current) => ({ ...current, memo }));
                setMemoOpen(true);
              }}
              onFocus={() => setMemoOpen(true)}
              onBlur={() => {
                window.setTimeout(() => setMemoOpen(false), 180);
              }}
            />
            {showSuggest ? (
              <div className="suggest" id="memoSuggest">
                {suggestions.map((memo) => (
                  <button
                    key={memo}
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      pickMemo(memo);
                    }}
                  >
                    {oneLine(memo, 60)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {error ? <p className="form-error">{error}</p> : null}

          <div className="sheet-actions">
            {mode === 'edit' && !confirming ? (
              <button
                className="btn ghost"
                type="button"
                id="deleteBtn"
                disabled={busy !== null}
                onClick={() => {
                  setConfirming(true);
                  setError(null);
                }}
              >
                삭제
              </button>
            ) : null}
            <button className="btn primary" type="submit" id="saveBtn" disabled={busy !== null}>
              {busy === 'save' ? '저장 중…' : '저장'}
            </button>
          </div>

          {confirming ? (
            <div className="confirm" id="confirmDelete">
              <p>이 내역을 지울까요? 지우면 되돌릴 수 없어요.</p>
              <div className="confirm-actions">
                <button
                  className="btn ghost"
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirming(false)}
                >
                  취소
                </button>
                <button className="btn danger" type="button" disabled={busy !== null} onClick={handleDelete}>
                  {busy === 'delete' ? '지우는 중…' : '지우기'}
                </button>
              </div>
            </div>
          ) : null}
        </form>
      </div>
    </div>
  );
}
