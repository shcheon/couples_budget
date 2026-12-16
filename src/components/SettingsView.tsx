import { useEffect, useId, useState, type FormEvent } from 'react';
import { IconClose, IconEye, IconEyeOff } from './Icons';
import { initialOf, personTone, shortEmail } from '../lib/people';
import { updatePassword } from '../lib/supabase';

interface SettingsViewProps {
  myName: string;
  email: string;
  /** 구글 캘린더 연동 상태와 연동·해제 */
  google: {
    connected: boolean;
    /** 권한이 모자라 다시 연결해야 하는 상태 */
    needsReconnect: boolean;
    /** 사용자가 직접 '연동 해제'를 눌러 둔 상태 */
    released: boolean;
    /** 일정관리·동기화에서 생긴 안내 한 줄 */
    note: string | null;
  };
  onConnectGoogle: () => void;
  onDisconnectGoogle: () => void;
  push: {
    supported: boolean;
    hasKey: boolean;
    on: boolean;
    busy: boolean;
    /** 테스트 알림을 보내는 중인지 */
    testing: boolean;
    note: string | null;
  };
  onTogglePush: (next: boolean) => void;
  onTestPush: () => void;
  onSignOut: () => void;
}

/** 저장이 끝난 뒤에도 같은 안내를 다시 쓰도록 한 곳에 둔다. */
const PASSWORD_SAVED =
  '비밀번호가 저장됐어요. 이제 피클 미니앱에서 이메일과 이 비밀번호로 로그인할 수 있어요.';

/**
 * 비밀번호 설정(미니앱 로그인용) — 구글 OAuth 로 가입한 계정에는 비밀번호가 없어서,
 * 피클 미니앱에서 이메일+비밀번호로 한 번 들어오려면 여기서 정해 둔다.
 * 이미 정해 둔 사람은 같은 폼으로 바꿀 수 있다.
 */
function PasswordCard() {
  const uid = useId();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  /** 두 칸 모두 같이 보이거나 같이 가려진다. */
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  /** 비밀번호 입력 폼은 모달 팝업 안에만 둔다 — 기본 화면에는 버튼만 */
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy]);

  const openModal = () => {
    setPassword('');
    setConfirm('');
    setShow(false);
    setError(null);
    setOpen(true);
  };

  const closeModal = () => {
    if (busy) return;
    setOpen(false);
    setPassword('');
    setConfirm('');
    setShow(false);
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (password.length < 6) {
      setError('비밀번호는 6자 이상으로 정해 주세요.');
      return;
    }
    if (password !== confirm) {
      setError('두 비밀번호가 달라요. 다시 확인해 주세요.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updatePassword(password);
      setPassword('');
      setConfirm('');
      setShow(false);
      setDone(true);
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '비밀번호를 저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="card set-card" aria-label="비밀번호 설정">
        <div className="set-head">
          <h2>비밀번호 설정</h2>
          <span className={done ? 'set-badge is-on' : 'set-badge'}>
            {done ? '설정됨' : '미니앱 로그인용'}
          </span>
        </div>
        <p className="set-line">
          피클 미니앱에서 이메일과 비밀번호로 한 번에 들어오려면 여기서 정해 두세요. 구글
          로그인은 그대로 쓸 수 있어요.
        </p>
        {done ? <p className="set-done">{PASSWORD_SAVED}</p> : null}
        <div className="set-actions">
          <button className={done ? 'set-btn' : 'set-btn is-primary'} type="button" onClick={openModal}>
            {done ? '비밀번호 변경' : '비밀번호 설정'}
          </button>
        </div>
      </section>

      {open ? (
        <div className="dialog-wrap">
          <button className="backdrop" type="button" aria-label="닫기" onClick={closeModal} />
          <div
            className="dialog pw-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${uid}-title`}
          >
            <div className="pw-dialog-head">
              <h3 id={`${uid}-title`}>{done ? '비밀번호 변경' : '비밀번호 설정'}</h3>
              <button className="icon-btn" type="button" aria-label="닫기" onClick={closeModal} disabled={busy}>
                <IconClose />
              </button>
            </div>
            <p>
              피클 미니앱에서 이메일과 비밀번호로 로그인할 때 쓰는 비밀번호예요. 6자 이상으로 정해
              주세요.
            </p>

            <form className="set-form" noValidate onSubmit={submit}>
              <label className="set-label" htmlFor={`${uid}-pw`}>
                새 비밀번호
              </label>
              <div className="set-field">
                <input
                  id={`${uid}-pw`}
                  className="set-input"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="6자 이상"
                  autoFocus
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError(null);
                  }}
                />
                <button
                  className="set-eye"
                  type="button"
                  aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'}
                  aria-pressed={show}
                  onClick={() => setShow((current) => !current)}
                >
                  {show ? <IconEyeOff className="set-eye-svg" /> : <IconEye className="set-eye-svg" />}
                </button>
              </div>

              <label className="set-label" htmlFor={`${uid}-pw2`}>
                비밀번호 확인
              </label>
              <div className="set-field">
                <input
                  id={`${uid}-pw2`}
                  className="set-input"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="한 번 더 입력"
                  value={confirm}
                  onChange={(event) => {
                    setConfirm(event.target.value);
                    setError(null);
                  }}
                />
              </div>

              {error ? (
                <p className="set-note is-warn" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="set-actions">
                <button className="set-btn" type="button" onClick={closeModal} disabled={busy}>
                  취소
                </button>
                <button className="set-btn is-primary" type="submit" disabled={busy}>
                  {busy ? '저장하는 중…' : '비밀번호 저장'}
                </button>
              </div>
              <p className="set-note">
                영문·숫자·기호를 섞으면 더 안전해요. 정해 둔 비밀번호는 앱에서 다시 볼 수 없어요.
              </p>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}

/**
 * 설정 — 내 계정(이메일), 비밀번호 설정(미니앱 로그인용, 누르면 모달), 구글 캘린더 연동·해제,
 * 푸시 알림(+테스트 알림), 로그아웃.
 * 푸시 알림 스위치와 로그아웃, 구글 캘린더 연동 관리는 이 화면에만 있다(사이드 메뉴에는 없다).
 * 가계부 권한 관리는 각 가계부의 `초대`(사람+) 창에서 하고,
 * 서비스 소개·약관·변경이력은 사이드 패널 맨 아래에 있습니다.
 */
export default function SettingsView({
  myName,
  email,
  google,
  onConnectGoogle,
  onDisconnectGoogle,
  push,
  onTogglePush,
  onTestPush,
  onSignOut,
}: SettingsViewProps) {
  const pushDisabled = push.busy || !push.supported || !push.hasKey;
  /** '연동 해제'를 한 번 더 묻는 상태 */
  const [askDisconnect, setAskDisconnect] = useState(false);

  const googleState = google.needsReconnect
    ? '권한 재연결 필요'
    : google.connected
      ? '연동됨'
      : google.released
        ? '연동 해제'
        : '미연결';
  const googleOn = google.connected && !google.needsReconnect;
  const googleLine = google.needsReconnect
    ? '구글 캘린더 연결이 끊겼거나 권한이 모자라요. 다시 연동하면 최신 일정을 다시 가져와요.'
    : google.connected
      ? '일정관리의 일정을 구글 캘린더와 함께 맞추고 있어요.'
      : google.released
        ? '연결을 해제했어요. 다시 연동하면 언제든 동기화됩니다.'
        : '연동하면 구글 캘린더 일정이 일정관리에 함께 보이고, 여기서 넣은 일정이 구글에도 저장돼요.';

  return (
    <>
      <section className="card set-card" aria-label="내 계정">
        <div className="set-me">
          <span className={`av av-lg av-${personTone(myName)}`} aria-hidden="true">
            {initialOf(myName)}
          </span>
          <span className="set-me-txt">
            <b>{myName}</b>
            <i>{shortEmail(email)}</i>
          </span>
        </div>
      </section>

      <PasswordCard />

      <section className="card set-card" aria-label="구글 캘린더">
        <div className="set-head">
          <h2>구글 캘린더</h2>
          <span className={googleOn ? 'set-badge is-on' : 'set-badge'}>{googleState}</span>
        </div>
        <p className="set-line">{googleLine}</p>
        {google.note && google.note !== googleLine ? (
          <p className="set-note">{google.note}</p>
        ) : null}

        {askDisconnect ? (
          <div className="set-ask">
            <p className="set-ask-txt">연동을 해제할까요? 일정관리는 이 가계부에 쌓인 일정만 보여요.</p>
            <div className="set-actions">
              <button
                className="set-btn is-danger"
                type="button"
                onClick={() => {
                  setAskDisconnect(false);
                  onDisconnectGoogle();
                }}
              >
                연동 해제
              </button>
              <button className="set-btn" type="button" onClick={() => setAskDisconnect(false)}>
                취소
              </button>
            </div>
          </div>
        ) : (
          <div className="set-actions">
            <button className="set-btn is-primary" type="button" onClick={onConnectGoogle}>
              {google.connected || google.needsReconnect ? '다시 연동하기' : '구글 캘린더 연동하기'}
            </button>
            {google.connected ? (
              <button className="set-btn" type="button" onClick={() => setAskDisconnect(true)}>
                연동 해제
              </button>
            ) : null}
          </div>
        )}
      </section>

      <section className="card set-card" aria-label="알림">
        <div className="set-head">
          <h2>알림</h2>
          <label className={push.on ? 'switch is-on' : 'switch'}>
            <input
              type="checkbox"
              role="switch"
              aria-label="웹 푸시 알림"
              checked={push.on}
              disabled={pushDisabled}
              onChange={(event) => onTogglePush(event.target.checked)}
            />
            <span className="switch-track" aria-hidden="true">
              <span className="switch-knob" />
            </span>
          </label>
        </div>
        <p className="set-line">
          {push.on
            ? '이 기기로 새 내역 알림을 받아요.'
            : '켜면 함께 쓰는 사람이 내역을 넣었을 때 이 기기로 알림이 와요.'}
        </p>
        {!push.hasKey ? (
          <p className="set-note is-warn">VAPID 키 설정 후 활성화됩니다.</p>
        ) : null}
        {!push.supported ? (
          <p className="set-note is-warn">이 브라우저는 웹 푸시를 지원하지 않아요.</p>
        ) : null}
        {push.note ? <p className="set-note">{push.note}</p> : null}
        {push.on ? (
          <button
            className="set-test"
            type="button"
            onClick={onTestPush}
            disabled={push.busy || push.testing}
          >
            {push.testing ? '보내는 중…' : '테스트 알림 보내기'}
          </button>
        ) : null}
      </section>

      <button className="set-signout" type="button" onClick={onSignOut}>
        로그아웃
      </button>
    </>
  );
}
