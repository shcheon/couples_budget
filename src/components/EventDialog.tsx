import { useRef, useState, type FormEvent } from 'react';
import DatePicker from './DatePicker';
import { IconClose, IconTrash } from './Icons';
import { PRIMARY_CALENDAR, type GcalCalendar } from '../lib/gcal';
import type { CalendarEvent, EventDraft } from '../types';
import { useI18n } from '../lib/i18n';

interface EventDialogProps {
  /** 고칠 일정 (새 일정이면 null) */
  initial: CalendarEvent | null;
  /** 새 일정의 날짜 (YYYY-MM-DD) */
  defaultDate: string;
  /** 구글 캘린더에 연결돼 있으면 함께 저장한다고 알려 준다 */
  google: boolean;
  /** 일정을 넣을 수 있는 캘린더 (내 캘린더 + 쓰기 권한이 있는 공유 캘린더) */
  calendars: readonly GcalCalendar[];
  /** 고칠 일정이 들어 있는 캘린더 id */
  initialCalendarId: string;
  /** 보기 전용 캘린더의 일정이면 그 이름 — 저장·지우기를 막는다 */
  lockedSource: string | null;
  onClose: () => void;
  onSave: (draft: EventDraft, base: CalendarEvent | null) => Promise<string | null>;
  onDelete: ((event: CalendarEvent) => Promise<string | null>) | null;
}

/**
 * 일정 추가·수정 창 — 제목, 날짜, 종일/시간, 시작·끝 시각, 넣을 캘린더.
 * 저장하면 일정관리 목록과 (연결돼 있으면) 구글 캘린더에 함께 반영된다.
 */
export default function EventDialog({
  initial,
  defaultDate,
  google,
  calendars,
  initialCalendarId,
  lockedSource,
  onClose,
  onSave,
  onDelete,
}: EventDialogProps) {
  const { t } = useI18n();
  /*
   * 제목은 상태로 묶지 않는다. 입력 중 실시간 동기화·토큰 갱신 등으로 부모가
   * 다시 그려지면, 상태로 묶인 입력칸은 한글 조합 중인 글자가 끊겨 사라져 보인다.
   * 값은 입력칸 자체에 두고 저장할 때 읽으며, 창이 다시 만들어져도(sessionStorage
   * 임시 보관) 쓰던 제목이 그대로 돌아온다.
   */
  const draftKey = `rb_event_draft:${initial?.id ?? 'new'}`;
  const titleRef = useRef<HTMLInputElement>(null);
  const initialTitle = (() => {
    try {
      return sessionStorage.getItem(draftKey) ?? initial?.title ?? '';
    } catch {
      return initial?.title ?? '';
    }
  })();
  const clearDraft = () => {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      /* 지우지 못해도 입력 자체는 그대로 돈다 */
    }
  };
  const close = () => {
    clearDraft();
    onClose();
  };
  const [date, setDate] = useState(initial?.start_date ?? defaultDate);
  const [allDay, setAllDay] = useState(initial ? initial.is_all_day : true);
  const [startTime, setStartTime] = useState(initial?.start_time || '09:00');
  const [endTime, setEndTime] = useState(initial?.end_time || '10:00');
  const [calendarId, setCalendarId] = useState(initialCalendarId || PRIMARY_CALENDAR);
  const [busy, setBusy] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = Boolean(lockedSource);

  // 고칠 일정이 어느 캘린더에 있는지 (내 캘린더 / Family 같은 공유 캘린더)
  const calendarName = (() => {
    if (!initialCalendarId || initialCalendarId === PRIMARY_CALENDAR) return t('내 캘린더');
    const found = calendars.find((calendar) => calendar.id === initialCalendarId);
    return found?.summary ?? lockedSource ?? t('공유 캘린더');
  })();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || locked) return;
    const clean = (titleRef.current?.value ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) {
      setError(t('일정 제목을 적어 주세요.'));
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError(t('날짜를 골라 주세요.'));
      return;
    }
    if (!allDay && startTime && endTime && endTime < startTime) {
      setError(t('끝 시각이 시작 시각보다 빨라요.'));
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
        calendar_id: calendarId,
      },
      initial,
    );
    setBusy(false);
    if (failure) setError(failure);
    else clearDraft();
  };

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={close} />
      <div className="dialog event-dialog" role="dialog" aria-modal="true" aria-labelledby="eventTitle">
        <div className="invite-head">
          <h3 id="eventTitle">{initial ? t('일정 수정') : t('새 일정')}</h3>
          {/* v1.18.3 — 글자 단추 대신 우상단 휴지통 하나로 (다른 수정 팝업과 같은 모양) */}
          <div className="tp-sheet-acts">
            {initial && onDelete && !locked ? (
              <button
                className="tp-sheet-del"
                type="button"
                aria-label={t('이 일정 삭제하기')}
                title={t('이 일정 삭제하기')}
                onClick={() => setAskDelete(true)}
              >
                <IconTrash />
              </button>
            ) : null}
            <button className="icon-btn" type="button" aria-label={t('닫기')} onClick={close}>
              <IconClose />
            </button>
          </div>
        </div>

        <form className="invite-form" onSubmit={submit}>
          <label className="invite-label" htmlFor="eventName">
            {t('제목')}
          </label>
          <input
            ref={titleRef}
            id="eventName"
            className="dr-input"
            type="text"
            autoComplete="off"
            maxLength={80}
            placeholder={t('예: 케이크 픽업하기')}
            defaultValue={initialTitle}
            onChange={(event) => {
              try {
                sessionStorage.setItem(draftKey, event.target.value);
              } catch {
                /* 보관 못 해도 입력 자체는 그대로 돈다 */
              }
              if (error) setError(null);
            }}
          />

          <span className="invite-label">{t('날짜')}</span>
          <DatePicker value={date} onChange={setDate} events={initial ? [initial] : []} />

          {google && !initial && calendars.length > 1 ? (
            <>
              <label className="invite-label" htmlFor="eventCalendar">
                {t('캘린더')}
              </label>
              <select
                id="eventCalendar"
                className="dr-input ev-cal"
                value={calendarId}
                onChange={(event) => setCalendarId(event.target.value)}
              >
                {calendars.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.primary ? t('내 캘린더') : calendar.summary}
                  </option>
                ))}
              </select>
            </>
          ) : null}

          {initial && google ? (
            <p className="invite-note">{t('「{name}」 캘린더의 일정이에요.', { name: calendarName })}</p>
          ) : null}

          <div className="seg event-seg" role="group" aria-label={t('시간 정하기')}>
            <button
              className={allDay ? 'seg-btn is-on' : 'seg-btn'}
              type="button"
              aria-pressed={allDay}
              onClick={() => setAllDay(true)}
            >
              {t('종일')}
            </button>
            <button
              className={!allDay ? 'seg-btn is-on' : 'seg-btn'}
              type="button"
              aria-pressed={!allDay}
              onClick={() => setAllDay(false)}
            >
              {t('시간 정하기')}
            </button>
          </div>

          {!allDay ? (
            <div className="event-times">
              <label>
                <span className="g-label">{t('시작')}</span>
                <input
                  className="time-input"
                  type="time"
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                />
              </label>
              <label>
                <span className="g-label">{t('끝')}</span>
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
            {locked
              ? t('「{name}」 캘린더는 보기만 할 수 있어 이 일정은 여기서 고칠 수 없어요.', { name: lockedSource ?? '' })
              : google
                ? calendars.length > 1
                  ? t('고른 구글 캘린더에 함께 저장돼요.')
                  : t('구글 캘린더에도 함께 저장돼요.')
                : t('지금은 이 가계부 일정으로 저장돼요. 구글 캘린더와 맞추려면 일정관리에서 연결해 주세요.')}
          </p>

          {error ? (
            <p className="invite-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="dr-form-row">
            <button className="dr-save" type="submit" disabled={busy || locked}>
              {busy ? t('저장하는 중…') : locked ? t('보기 전용') : t('저장하기')}
            </button>
            <button className="dr-cancel" type="button" onClick={close} disabled={busy}>
              {t('취소')}
            </button>
          </div>

          {initial && onDelete && !locked ? (
            askDelete ? (
              <div className="event-delete-ask">
                <p>{t('이 일정을 지울까요? 되돌릴 수 없어요.')}</p>
                <div className="dialog-actions">
                  <button className="d-ghost" type="button" onClick={() => setAskDelete(false)}>
                    {t('취소')}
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
                      else clearDraft();
                    }}
                  >
                    {t('지우기')}
                  </button>
                </div>
              </div>
            ) : null
          ) : null}
        </form>
      </div>
    </div>
  );
}
