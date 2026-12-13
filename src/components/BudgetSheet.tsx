import { useEffect, useRef, useState } from 'react';
import { digitsOnly } from '../lib/entries';
import { formatAmount, monthText } from '../lib/format';

interface BudgetSheetProps {
  month: string;
  /** 지금 정해 둔 예산 (0 이면 아직 없음) */
  budget: number;
  onClose: () => void;
  onSave: (value: number) => void;
}

/** 이번 달 예산 정하기 — 수입은 자동으로 더해지므로 여기엔 따로 정한 예산만. */
export default function BudgetSheet({ month, budget, onClose, onSave }: BudgetSheetProps) {
  const [value, setValue] = useState(budget ? formatAmount(budget) : '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const timer = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 120);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
    };
  }, [onClose]);

  const digits = digitsOnly(value);
  const amount = Number(digits || 0);

  return (
    <div className="sheet-wrap">
      <button className="backdrop" type="button" aria-label="닫기" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="budgetTitle">
        <div className="grip" />
        <div className="sheet-head">
          <h3 id="budgetTitle">이번 달 예산</h3>
          <button className="icon-btn" type="button" aria-label="닫기" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="sheet-body">
          <p className="sheet-note">
            {monthText(month)} 수입은 예산에 자동으로 더해져요. 여기에는 따로 정한 예산만 넣어 주세요.
          </p>
          <div className="budget-field">
            <input
              ref={inputRef}
              className="budget-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              aria-label="이번 달 예산"
              value={value}
              onChange={(event) => {
                const next = digitsOnly(event.target.value);
                setValue(next ? formatAmount(Number(next)) : '');
              }}
            />
            <span className="budget-unit">원</span>
          </div>
          <div className="budget-actions">
            {budget > 0 ? (
              <button className="clear-btn" type="button" onClick={() => onSave(0)}>
                지우기
              </button>
            ) : null}
            <button className="save-btn" type="button" onClick={() => onSave(amount)}>
              저장하기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
