import { useState, type FormEvent } from 'react';
import DatePicker from './DatePicker';
import type { CalendarEvent, EventDraft } from '../types';

interface EventDialogProps {
  /** 고칠 일정 (새 일정이면 null) */
  initial: CalendarEvent | null;
  /** 새 일정의 날짜 (YYYY-MM-DD) */
  defaultDate: string;
  /** 구글 캘린더에 연결돼 있으면 함께 저장한다고 알려 준다 */
  google: boolean;
  onClose: () => void;
  onSave: (draft: EventDraft, base: CalendarEvent | null) => Promise<string | null>;
  onDelete: ((event: CalendarEvent) => Promise<string | null>) | null;
}

/**
 * 일정 추가·수정 창 — 제목, 날짜, 종일/시간, 시작·끝 시각.
 * 저장하면 일정관리 목록과 (연결돼 있으면) 구글 캘린더에 함께 반영된다.
 */
export default function EventDialog({
  initial,
  defaultDate,
  google,
  onClose,
  onSave,
  onDelete,
}: EventDialogProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [date, setDate] = useState(initial?.start_date ?? defaultDate);
  const [allDay, setAllDay] = useState(initial ? initial.is_all_day : true);
  const [startTime, setStartTime] = useState(initial?.start_time || '09:00');
  const [endTime, setEndTime] = useState(initial?.end_time || '10:00');
  const [busy, setBusy] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const clean = title.replace(/\s+/g, ' ').trim();
    if (!clean) {
      setError('일정 제목을 적어 주세요.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('날짜를 골라 주세요.');
      return;
    }
    if (!allDay && startTime && endTime && endTime < startTime) {
      setError('끝 시각이 시작 시각보다 빨라요.');
      return;
    }
    setBusy(true);
    setError(null);
    const failure = await onSave(
      {
        title: clean.slice(0, 120),
        date,
        all_day: allDay,
        start_time: startTime || '09:00',
        end_time: endTime || '10:00',
      },
      initial,
    );
    setBusy(false);
    if (failure) setError(failure);
  };

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label="닫기" onClick={onClose} />
      <div className="dialog event-dialog" role="dialog" aria-modal="true" aria-labelledby="eventTitle">
        <div className="invite-head">
          <h3 id="eventTitle">{initial ? '일정 수정' : '새 일정'}</h3>
          <button className="icon-btn" type="button" aria-label="닫기" onClick={onClose}>
            ✕
          </button>
        </div>

        <form className="invite-form" onSubmit={submit}>
          <label className="invite-label" htmlFor="eventName">
            제목
          </label>
          <input
            id="eventName"
            className="dr-input"
            type="text"
            autoComplete="off"
            maxLength={80}
            placeholder="예: 케이크 픽업하기"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setError(null);
            }}
          />

          <span className="invite-label">날짜</span>
          <DatePicker value={date} onChange={setDate} events={initial ? [initial] : []} />

          <div className="seg event-seg" role="group" aria-label="시간 정하기">
            <button
              className={allDay ? 'seg-btn is-on' : 'seg-btn'}
              type="button"
              aria-pressed={allDay}
              onClick={() => setAllDay(true)}
            >
              종일
            </button>
            <button
              className={!allDay ? 'seg-btn is-on' : 'seg-btn'}
              type="button"
              aria-pressed={!allDay}
              onClick={() => setAllDay(false)}
            >
              시간 정하기
            </button>
          </div>

          {!allDay ? (
            <div className="event-times">
              <label>
                <span className="g-label">시작</span>
                <input
                  className="time-input"
                  type="time"
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                />
              </label>
              <label>
                <span className="g-label">끝</span>
                <input
                  className="time-input"
                  type="time"
                  value={endTime}
                  onChange={(event) => setEndTime(event.target.value)}
                />
              </label>
            </div>
          ) : null}

          <p className="invite-note">
            {google
              ? '구글 캘린더에도 함께 저장돼요.'
              : '지금은 이 가계부 일정으로 저장돼요. 구글 캘린더와 맞추려면 일정관리에서 연결해 주세요.'}
          </p>

          {error ? (
            <p className="invite-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="dr-form-row">
            <button className="dr-save" type="submit" disabled={busy}>
              {busy ? '저장하는 중…' : '저장하기'}
            </button>
            <button className="dr-cancel" type="button" onClick={onClose} disabled={busy}>
              취소
            </button>
          </div>

          {initial && onDelete ? (
            askDelete ? (
              <div className="event-delete-ask">
                <p>이 일정을 지울까요? 되돌릴 수 없어요.</p>
                <div className="dialog-actions">
                  <button className="d-ghost" type="button" onClick={() => setAskDelete(false)}>
                    취소
                  </button>
                  <button
                    className="d-danger"
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      const failure = await onDelete(initial);
                      setBusy(false);
                      if (failure) setError(failure);
                    }}
                  >
                    지우기
                  </button>
                </div>
              </div>
            ) : (
              <button className="del-btn" type="button" onClick={() => setAskDelete(true)}>
                이 일정 지우기
              </button>
            )
          ) : null}
        </form>
      </div>
    </div>
  );
}
