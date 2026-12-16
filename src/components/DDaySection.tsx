/**
 * 일정관리 상단 D-day 관리 영역.
 *
 * - 목표 날짜마다 `D-12` · `D-DAY` · `D+3` 배지를 오늘 기준으로 계산해 다가오는 날짜 순으로 보여 준다.
 * - 오른쪽 위 `+ D-day 추가` 또는 카드를 누르면 제목 · 목표 날짜(YYYY-MM-DD) · 이모지 · 메모를 넣어
 *   추가·수정하고, 수정 폼에서 두 번(정말 삭제할까요?) 누르면 지운다.
 * - 저장은 Supabase 스키마 변경 없이 이 기기의 localStorage(rb_ddays)에만 한다(lib/ddays.ts).
 */

import { useMemo, useState, type FormEvent } from 'react';
import { IconClose, IconPlus } from './Icons';
import { todayISO } from '../lib/format';
import {
  DDAY_EMOJIS,
  ddayBadge,
  ddayTone,
  isYmd,
  newDDayId,
  readDDays,
  saveDDays,
  sortDDays,
  type DDayItem,
} from '../lib/ddays';

interface Draft {
  id: string | null;
  title: string;
  date: string;
  emoji: string;
  memo: string;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** '2027.04.02 (금)' */
function dateText(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return date;
  const day = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  return `${y}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')} (${day})`;
}

export default function DDaySection() {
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

  const patch = (next: Partial<Draft>) => setDraft((cur) => (cur ? { ...cur, ...next } : cur));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    const title = draft.title.trim();
    const date = draft.date.trim();
    const emoji = draft.emoji.trim().slice(0, 8) || '📌';
    const memo = draft.memo.trim();
    if (!title) {
      setError('D-day 제목을 적어 주세요.');
      return;
    }
    if (!isYmd(date)) {
      setError('목표 날짜를 YYYY-MM-DD 형식으로 골라 주세요.');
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

  return (
    <section className="card dd-card" aria-label="D-day">
      <div className="dd-head">
        <h2>⏳ D-day</h2>
        <button className="dd-add" type="button" onClick={openAdd}>
          <IconPlus className="btn-ico" /> D-day 추가
        </button>
      </div>

      {draft ? (
        <form className="dd-form" onSubmit={submit} noValidate>
          <div className="dd-form-head">
            <b>{draft.id ? 'D-day 수정' : '새 D-day'}</b>
            <button className="dd-close" type="button" aria-label="닫기" onClick={close}>
              <IconClose />
            </button>
          </div>

          <div className="dd-field-row">
            <label className="dd-field dd-field-emoji">
              <span>이모지</span>
              <input
                className="dd-input"
                type="text"
                maxLength={8}
                placeholder="📌"
                value={draft.emoji}
                onChange={(event) => patch({ emoji: event.target.value })}
              />
            </label>
            <label className="dd-field dd-field-title">
              <span>제목</span>
              <input
                className="dd-input"
                type="text"
                maxLength={40}
                placeholder="예: 후쿠오카 여행"
                value={draft.title}
                autoFocus
                onChange={(event) => patch({ title: event.target.value })}
              />
            </label>
          </div>

          <div className="dd-emoji-row" role="group" aria-label="이모지 고르기">
            {DDAY_EMOJIS.map((emoji) => {
              const on = draft.emoji === emoji;
              return (
                <button
                  key={emoji}
                  className={`dd-emoji-chip${on ? ' is-on' : ''}`}
                  type="button"
                  aria-pressed={on}
                  onClick={() => patch({ emoji })}
                >
                  {emoji}
                </button>
              );
            })}
          </div>

          <label className="dd-field">
            <span>목표 날짜</span>
            <input
              className="dd-input"
              type="date"
              value={draft.date}
              onChange={(event) => patch({ date: event.target.value })}
            />
          </label>

          <label className="dd-field">
            <span>메모 (선택)</span>
            <input
              className="dd-input"
              type="text"
              maxLength={60}
              placeholder="예: 항공권 미리 예약하기"
              value={draft.memo}
              onChange={(event) => patch({ memo: event.target.value })}
            />
          </label>

          {error ? (
            <p className="dd-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="dd-form-actions">
            {draft.id ? (
              <button className={`dd-del${askDelete ? ' is-ask' : ''}`} type="button" onClick={remove}>
                {askDelete ? '정말 삭제할까요?' : '삭제'}
              </button>
            ) : null}
            <span className="dd-spacer" />
            <button className="dd-cancel" type="button" onClick={close}>
              취소
            </button>
            <button className="dd-save" type="submit">
              저장
            </button>
          </div>
        </form>
      ) : null}

      {sorted.length === 0 ? (
        <p className="dd-empty">
          아직 등록한 D-day가 없어요.
          <br />
          시험·여행·기념일을 남겨 두면 남은 날을 세어 드려요.
        </p>
      ) : (
        <ul className="dd-list">
          {sorted.map((item) => {
            const tone = ddayTone(item.date, today);
            const badge = ddayBadge(item.date, today);
            return (
              <li key={item.id}>
                <button
                  className={`dd-item is-${tone}`}
                  type="button"
                  aria-label={`${item.title} ${badge} — 고치기`}
                  onClick={() => openEdit(item)}
                >
                  <span className="dd-item-top">
                    <span className="dd-emoji" aria-hidden="true">
                      {item.emoji || '📌'}
                    </span>
                    <span className="dd-badge">{badge}</span>
                  </span>
                  <span className="dd-item-title">{item.title}</span>
                  <span className="dd-item-date">{dateText(item.date)}</span>
                  {item.memo ? <span className="dd-item-memo">{item.memo}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
