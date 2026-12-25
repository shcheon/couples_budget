/**
 * 일정관리 대시보드(요약 배너) 안의 D-day 영역.
 *
 * - 별도 카드가 아니라 일정관리 대시보드(.sched-hero) 안에 붙어, 목표 날짜마다
 *   `D-12 · 제목` 같은 작은 알약 태그로 다가오는 순서대로 보여 준다(lib/ddays.ts).
 * - 오른쪽의 작은 `+ D-day` 버튼을 누르면 제목 · 목표 날짜 · 메모만 있는 심플한 팝업이 열린다.
 * - 태그를 누르면 같은 팝업이 수정 모드로 열리고, 두 번 누르면 삭제된다.
 * - 저장은 Supabase 스키마 변경 없이 이 기기의 localStorage(rb_ddays)에만 한다.
 */

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { IconClose, IconPlus } from './Icons';
import { todayISO } from '../lib/format';
import {
  ddayBadge,
  ddayTone,
  isYmd,
  newDDayId,
  readDDays,
  saveDDays,
  sortDDays,
  type DDayItem,
} from '../lib/ddays';
import { useI18n } from '../lib/i18n';

interface Draft {
  id: string | null;
  title: string;
  date: string;
  emoji: string;
  memo: string;
}

export default function DDaySection() {
  const { t } = useI18n();
  const [items, setItems] = useState<DDayItem[]>(() => readDDays());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);

  const today = todayISO();
  const sorted = useMemo(() => sortDDays(items, today), [items, today]);

  const persist = (next: DDayItem[]) => {
    setItems(next);
    saveDDays(next);
  };

  const openAdd = () => {
    setDraft({ id: null, title: '', date: today, emoji: '📌', memo: '' });
    setError(null);
    setAskDelete(false);
  };

  const openEdit = (item: DDayItem) => {
    setDraft({
      id: item.id,
      title: item.title,
      date: item.date,
      emoji: item.emoji || '📌',
      memo: item.memo,
    });
    setError(null);
    setAskDelete(false);
  };

  const close = () => {
    setDraft(null);
    setError(null);
    setAskDelete(false);
  };

  useEffect(() => {
    if (!draft) return;
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const patch = (next: Partial<Draft>) => setDraft((cur) => (cur ? { ...cur, ...next } : cur));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    const title = draft.title.trim();
    const date = draft.date.trim();
    const emoji = draft.emoji.trim().slice(0, 8) || '📌';
    const memo = draft.memo.trim();
    if (!title) {
      setError(t('D-day 제목을 적어 주세요.'));
      return;
    }
    if (!isYmd(date)) {
      setError(t('목표 날짜를 골라 주세요.'));
      return;
    }
    if (draft.id) {
      persist(items.map((item) => (item.id === draft.id ? { ...item, title, date, emoji, memo } : item)));
    } else {
      persist([...items, { id: newDDayId(), title, date, emoji, memo }]);
    }
    close();
  };

  const remove = () => {
    if (!draft?.id) return;
    if (!askDelete) {
      setAskDelete(true);
      return;
    }
    persist(items.filter((item) => item.id !== draft.id));
    close();
  };

  const dialog = draft
    ? createPortal(
        <div className="dialog-wrap">
          <button className="backdrop" type="button" aria-label={t('닫기')} onClick={close} />
          <form
            className="dialog dd-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ddDialogTitle"
            onSubmit={submit}
            noValidate
          >
            <div className="dd-dialog-head">
              <h3 id="ddDialogTitle">{draft.id ? t('D-day 수정') : t('D-day 추가')}</h3>
              <button className="icon-btn" type="button" aria-label={t('닫기')} onClick={close}>
                <IconClose />
              </button>
            </div>

            <label className="dd-field dd-dialog-field">
              <span>{t('제목')}</span>
              <input
                className="dd-input"
                type="text"
                maxLength={40}
                placeholder={t('예: 후쿠오카 여행')}
                value={draft.title}
                autoFocus
                onChange={(event) => patch({ title: event.target.value })}
              />
            </label>

            <label className="dd-field dd-dialog-field">
              <span>{t('목표 날짜')}</span>
              <input
                className="dd-input"
                type="date"
                value={draft.date}
                onChange={(event) => patch({ date: event.target.value })}
              />
            </label>

            <label className="dd-field dd-dialog-field">
              <span>{t('메모 (선택)')}</span>
              <input
                className="dd-input"
                type="text"
                maxLength={60}
                placeholder={t('예: 항공권 미리 예약하기')}
                value={draft.memo}
                onChange={(event) => patch({ memo: event.target.value })}
              />
            </label>

            {error ? (
              <p className="dd-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="dd-form-actions dd-dialog-actions">
              {draft.id ? (
                <button className={`dd-del${askDelete ? ' is-ask' : ''}`} type="button" onClick={remove}>
                  {askDelete ? t('정말 삭제할까요?') : t('삭제')}
                </button>
              ) : null}
              <span className="dd-spacer" />
              <button className="dd-cancel" type="button" onClick={close}>
                {t('취소')}
              </button>
              <button className="dd-save" type="submit">
                {t('저장')}
              </button>
            </div>
          </form>
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="dd-dash" aria-label="D-day">
      <div className="dd-dash-head">
        <span className="dd-dash-title">⏳ D-day</span>
        <button className="dd-add-sm" type="button" onClick={openAdd}>
          <IconPlus className="dd-add-ico" /> D-day
        </button>
      </div>

      {sorted.length === 0 ? (
        <p className="dd-dash-empty">{t('아직 D-day가 없어요. 목표 날짜를 태그로 남겨 보세요.')}</p>
      ) : (
        <ul className="dd-tags">
          {sorted.map((item) => {
            const tone = ddayTone(item.date, today);
            const badge = ddayBadge(item.date, today);
            return (
              <li key={item.id}>
                <button
                  className={`dd-tag is-${tone}`}
                  type="button"
                  aria-label={t('{title} {badge} — 고치기', { title: item.title, badge })}
                  onClick={() => openEdit(item)}
                >
                  <b>{badge}</b>
                  <em aria-hidden="true">·</em>
                  <span>{item.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {dialog}
    </div>
  );
}
