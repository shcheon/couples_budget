import { useId, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import DatePicker from './DatePicker';
import { CategoryIcon } from './Icons';
import { categoryMeta } from '../lib/categories';
import { categoryOptions, digitsOnly, MAX_MEMO_LENGTH, memoSuggestions, validateDraft } from '../lib/entries';
import { currencyUnit, formatAmount, oneLine } from '../lib/format';
import { personTone } from '../lib/people';
import type { BudgetEntry, EntryDraft, TxType } from '../types';
import { useI18n } from '../lib/i18n';

interface EntryFormProps {
  /** 처음 채워 둘 값 (추가면 빈 값, 수정이면 그 내역) */
  initial: EntryDraft;
  /** 작성자 칩 — 지금 가계부 멤버(와 예전 기록의 이름) */
  people: readonly string[];
  /** 카테고리·메모 후보를 뽑을 전체 내역 */
  entries: readonly BudgetEntry[];
  submitLabel?: string;
  /** 저장. 실패하면 화면에 보여 줄 문구를, 성공하면 null 을 돌려준다. */
  onSave: (draft: EntryDraft) => Promise<string | null>;
}

/**
 * 내역 입력 폼 — 추가 카드와 수정 시트가 같은 폼을 쓴다.
 * 날짜 · 지출/수입 · 금액 · 작성자 · 카테고리 · 메모(지난 메모 자동완성).
 */
export default function EntryForm({ initial, people, entries, submitLabel, onSave }: EntryFormProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<EntryDraft>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [memoOpen, setMemoOpen] = useState(false);
  /*
   * 메모는 상태로 묶지 않는다 (일정 제목과 같은 방식). 상태로 묶인 입력칸은
   * 다시 그릴 때마다 값을 되돌려 넣어, 한글 받침을 조합 중인 글자가 끊겨
   * 사라져 보인다. 값은 입력칸 자체에 두고 저장할 때 읽으며, 글자수·자동완성
   * 후보용으로만 따로 들고 있는다. 조합 중에는 그 값도 건드리지 않아
   * 다시 그리기가 조합을 방해하지 않는다.
   */
  const [memoText, setMemoText] = useState(initial.memo);
  const composingRef = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const memoRef = useRef<HTMLTextAreaElement>(null);
  const memoId = useId();
  const dateId = useId();

  const categories = useMemo(() => categoryOptions(draft.tx_type, entries), [draft.tx_type, entries]);
  const authors = useMemo(
    () => (people.includes(draft.person) || !draft.person ? [...people] : [...people, draft.person]),
    [people, draft.person],
  );
  const suggestions = useMemo(() => memoSuggestions(entries, memoText), [entries, memoText]);
  const showSuggest = memoOpen && suggestions.length > 0;

  const changeType = (next: TxType) => {
    if (next === draft.tx_type) return;
    const options = categoryOptions(next, entries);
    setDraft((current) => ({
      ...current,
      tx_type: next,
      category: options.includes(current.category) ? current.category : options[0],
    }));
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    // 메모는 입력칸에서 직접 읽는다 (조합 중이던 글자까지 그대로)
    const finalDraft = { ...draft, memo: memoRef.current?.value ?? memoText };
    const problem = validateDraft(finalDraft);
    if (problem) {
      setError(problem);
      amountRef.current?.focus();
      return;
    }
    setBusy(true);
    const failure = await onSave(finalDraft);
    setBusy(false);
    if (failure) setError(failure);
  };

  return (
    <form className="entry-form" noValidate onSubmit={handleSubmit}>
      {error ? <p className="form-error">{error}</p> : null}

      <div className="group">
        <span className="g-label">{t('날짜')}</span>
        <DatePicker
          id={dateId}
          value={draft.tx_date}
          onChange={(tx_date) => {
            setDraft((current) => ({ ...current, tx_date }));
            setError(null);
          }}
        />
      </div>

      <div className="seg" role="group" aria-label={t('구분')}>
        <button
          type="button"
          className={draft.tx_type === 'expense' ? 'seg-btn is-on' : 'seg-btn'}
          data-type="expense"
          aria-pressed={draft.tx_type === 'expense'}
          onClick={() => changeType('expense')}
        >
          {t('지출')}
        </button>
        <button
          type="button"
          className={draft.tx_type === 'income' ? 'seg-btn is-on' : 'seg-btn'}
          data-type="income"
          aria-pressed={draft.tx_type === 'income'}
          onClick={() => changeType('income')}
        >
          {t('수입')}
        </button>
      </div>

      <label className="amount">
        <span className="sr-only">{t('금액')}</span>
        <input
          ref={amountRef}
          className="amount-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          aria-label={t('금액')}
          value={draft.amount ? formatAmount(Number(draft.amount)) : ''}
          onChange={(event) => {
            const amount = digitsOnly(event.target.value);
            setDraft((current) => ({ ...current, amount }));
            setError(null);
          }}
        />
        <span className="amount-unit">{currencyUnit()}</span>
      </label>

      <div className="group">
        <span className="g-label">{t('작성자')}</span>
        <div className="chips">
          {authors.map((person) => (
            <button
              key={person}
              type="button"
              className={`p-chip p-${personTone(person)}${draft.person === person ? ' is-on' : ''}`}
              aria-pressed={draft.person === person}
              onClick={() => {
                setDraft((current) => ({ ...current, person }));
                setError(null);
              }}
            >
              {person}
            </button>
          ))}
        </div>
      </div>

      <div className="group">
        <span className="g-label">{t('카테고리')}</span>
        <div className="chips cat-chips">
          {categories.map((name) => {
            const meta = categoryMeta(name);
            return (
              <button
                key={name}
                type="button"
                className={draft.category === name ? 'cat-chip is-on' : 'cat-chip'}
                aria-pressed={draft.category === name}
                onClick={() => {
                  setDraft((current) => ({ ...current, category: name }));
                  setError(null);
                }}
              >
                <span className="chip-ico" aria-hidden="true" style={{ '--cat': meta.color } as CSSProperties}>
                  <CategoryIcon name={name} />
                </span>
                {name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="group">
        <div className="g-head">
          <label className="g-label" htmlFor={memoId}>
            {t('메모')}
          </label>
          <span className="memo-count">
            {memoText.length}/{MAX_MEMO_LENGTH}
          </span>
        </div>
        <textarea
          id={memoId}
          ref={memoRef}
          className="text-input memo-input"
          rows={2}
          maxLength={MAX_MEMO_LENGTH}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={t('예: 저녁 장보기')}
          defaultValue={initial.memo}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={(event) => {
            composingRef.current = false;
            setMemoText(event.currentTarget.value);
            setMemoOpen(true);
          }}
          onChange={(event) => {
            // 한글 조합 중에는 상태를 바꾸지 않는다 — 다시 그리기가 조합을 끊는다
            if (composingRef.current || (event.nativeEvent as InputEvent).isComposing) return;
            setMemoText(event.target.value);
            setMemoOpen(true);
          }}
          onFocus={() => setMemoOpen(true)}
          onBlur={() => window.setTimeout(() => setMemoOpen(false), 180)}
        />
        {showSuggest ? (
          <div className="suggest">
            {suggestions.map((memo) => (
              <button
                key={memo}
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  if (memoRef.current) memoRef.current.value = memo;
                  setMemoText(memo);
                  setMemoOpen(false);
                  memoRef.current?.focus();
                }}
              >
                {oneLine(memo, 56)}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <button className="save-btn" type="submit" disabled={busy}>
        {busy ? t('저장 중…') : (submitLabel ?? t('저장하기'))}
      </button>
    </form>
  );
}
