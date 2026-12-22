import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { IconCheck, IconChevron, IconClose, IconEye, IconEyeOff } from './Icons';
import { initialOf, personTone, shortEmail } from '../lib/people';
import type { PushPrefKey } from '../lib/push';
import {
  clearGeminiKey,
  GEMINI_MODELS,
  readGeminiKey,
  readGeminiModel,
  saveGeminiKey,
  saveGeminiModel,
} from '../lib/gemini';
import { updatePassword } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { useMaskRecurring } from '../lib/maskRecurring';
import { NUM_SIZES, useNumSize, type NumSize } from '../lib/numSize';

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
    /** 이 기기로 받을 알림 종류 — 가계부 알림 / 일정 알림 */
    budget: boolean;
    calendar: boolean;
    /** 일정 알림 발송 시각 (HH:MM) */
    calendarTime: string;
    prefsBusy: boolean;
    prefsNote: string | null;
  };
  onTogglePush: (next: boolean) => void;
  onTogglePushPref: (key: PushPrefKey, next: boolean) => void;
  onChangePushTime: (time: string) => void;
  onTestPush: () => void;
  onSignOut: () => void;
  guest?: boolean;
}

/**
 * 설정 항목을 누르면 열리는 팝업 — 항목이 달라도 제목·닫기·내용 자리만 같게 맞춘다.
 * `locked`(저장 중)이면 바깥·✕·Esc 로 닫히지 않는다.
 */
function SettingsDialog({
  title,
  onClose,
  locked = false,
  children,
}: {
  title: string;
  onClose: () => void;
  locked?: boolean;
  children: ReactNode;
}) {
  const uid = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  useEffect(() => {
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !lockedRef.current) closeRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const requestClose = () => {
    if (!lockedRef.current) closeRef.current();
  };

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label="닫기" onClick={requestClose} />
      <div
        className="dialog set-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
      >
        <div className="set-dialog-head">
          <h3 id={`${uid}-title`}>{title}</h3>
          <button
            className="icon-btn"
            type="button"
            aria-label="닫기"
            onClick={requestClose}
            disabled={locked}
          >
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * 비밀번호 — 구글 OAuth 로 가입한 계정에는 비밀번호가 없어서,
 * 피클 미니앱에서 이메일+비밀번호로 한 번 들어오려면 여기서 정해 둔다.
 * 기본 화면에는 줄 하나(버튼)만 두고, 입력 폼은 팝업 안에만 있다.
 */
function PasswordRow() {
  const uid = useId();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  /** 두 칸 모두 같이 보이거나 같이 가려진다. */
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(false);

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
      <button
        className="set-row"
        type="button"
        aria-haspopup="dialog"
        aria-label={done ? '비밀번호 변경' : '비밀번호 설정'}
        onClick={openModal}
      >
        <span className="set-row-name">비밀번호</span>
        {done ? <span className="set-badge is-on">설정됨</span> : null}
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog
          title={done ? '비밀번호 변경' : '비밀번호 설정'}
          onClose={closeModal}
          locked={busy}
        >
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
          </form>
        </SettingsDialog>
      ) : null}
    </>
  );
}


/**
 * AI 연결 — Gemini API 키를 이 기기에만 저장한다.
 * 설정 화면에는 줄 하나(버튼)만 두고, 키 입력은 팝업 안에서 한다.
 */
function AiRow() {
  const uid = useId();
  const [savedKey, setSavedKey] = useState(() => readGeminiKey());
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const [model, setModel] = useState(() => readGeminiModel().id);
  const connected = savedKey.length > 0;

  const openModal = () => {
    setKey('');
    setShow(false);
    setError(null);
    setModel(readGeminiModel().id);
    setOpen(true);
  };
  const closeModal = () => {
    setOpen(false);
    setKey('');
    setShow(false);
    setError(null);
  };
  /* 모델은 고르는 즉시 이 기기에 저장한다 — 키를 다시 넣지 않아도 바뀐다 */
  const pickModel = (id: string) => {
    setModel(id);
    saveGeminiModel(id);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = key.trim();
    if (!trimmed) {
      setError('Gemini API 키를 입력해 주세요.');
      return;
    }
    saveGeminiKey(trimmed);
    setSavedKey(trimmed);
    closeModal();
  };
  const disconnect = () => {
    clearGeminiKey();
    setSavedKey('');
    closeModal();
  };

  return (
    <>
      <button
        className="set-row"
        type="button"
        aria-haspopup="dialog"
        aria-label="AI 연결"
        onClick={openModal}
      >
        <span className="set-row-name">AI 연결</span>
        <span className={connected ? 'set-badge is-on' : 'set-badge'}>
          {connected ? '연결됨' : '미연결'}
        </span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title="AI 연결" onClose={closeModal}>
          <form className="set-form" noValidate onSubmit={submit}>
            <p className="set-note">
              Gemini API 키를 연결하면 AI 기능을 쓸 수 있어요. 키는 이 기기에만 저장돼요.{' '}
              <button
                className="set-tip-btn"
                type="button"
                aria-expanded={tipOpen}
                onClick={() => setTipOpen((current) => !current)}
              >
                연결 방법
              </button>
            </p>
            {tipOpen ? (
              <div className="set-tip" role="note" aria-label="Gemini API 연결 방법">
                <ol>
                  <li>
                    <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                      Google AI Studio
                    </a>
                    에 구글 계정으로 로그인해요.
                  </li>
                  <li>API 키 만들기(Create API key)를 눌러 키를 발급받아요.</li>
                  <li>발급된 키를 복사해서 아래 칸에 붙여넣고 연결하기를 눌러요.</li>
                </ol>
                <p>키는 다른 사람과 공유하지 마세요. 연결 해제를 누르면 이 기기에서 지워져요.</p>
              </div>
            ) : null}
            {connected ? (
              <p className="set-note" role="status">
                연결된 키: ••••{savedKey.slice(-4)}
              </p>
            ) : null}
            <label className="set-label" htmlFor={`${uid}-gemini-model`}>
              AI 모델
            </label>
            <select
              id={`${uid}-gemini-model`}
              className="set-input set-select"
              value={model}
              onChange={(event) => pickModel(event.target.value)}
            >
              {GEMINI_MODELS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label} — {option.note}
                </option>
              ))}
            </select>
            <label className="set-label" htmlFor={`${uid}-gemini`}>
              Gemini API 키
            </label>
            <div className="set-field">
              <input
                id={`${uid}-gemini`}
                className="set-input"
                type={show ? 'text' : 'password'}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={connected ? '새 키로 바꾸려면 입력' : 'API 키 붙여넣기'}
                value={key}
                onChange={(event) => {
                  setKey(event.target.value);
                  setError(null);
                }}
              />
              <button
                className="set-eye"
                type="button"
                aria-label={show ? 'API 키 숨기기' : 'API 키 보기'}
                aria-pressed={show}
                onClick={() => setShow((current) => !current)}
              >
                {show ? <IconEyeOff className="set-eye-svg" /> : <IconEye className="set-eye-svg" />}
              </button>
            </div>
            {error ? (
              <p className="set-note is-warn" role="alert">
                {error}
              </p>
            ) : null}
            <div className="set-actions">
              {connected ? (
                <button className="set-btn is-danger" type="button" onClick={disconnect}>
                  연결 해제
                </button>
              ) : (
                <button className="set-btn" type="button" onClick={closeModal}>
                  취소
                </button>
              )}
              <button className="set-btn is-primary" type="submit">
                {connected ? '키 바꾸기' : '연결하기'}
              </button>
            </div>
          </form>
        </SettingsDialog>
      ) : null}
    </>
  );
}

/**
 * 화면 모드 — 라이트(지금의 파스 텔 화면) / 다크를 직접 고른다.
 * 기기 설정(prefers-color-scheme)은 따르지 않고, 고른 값은 localStorage(rb_theme)에 남는다.
 * 기호를 누르면 바로 바뀌고 팝업을 닫아, 설정 화면 전체가 바뀐 모습을 그자리에서 보여 준다.
 */
function ThemeRow() {
  const [theme, setTheme] = useTheme();
  const [open, setOpen] = useState(false);

  const pick = (next: 'light' | 'dark') => {
    setTheme(next);
    setOpen(false);
  };

  return (
    <>
      <button
        className="set-row"
        type="button"
        aria-haspopup="dialog"
        aria-label="화면 모드"
        onClick={() => setOpen(true)}
      >
        <span className="set-row-name">화면 모드</span>
        <span className={theme === 'dark' ? 'set-badge is-on' : 'set-badge'}>
          {theme === 'dark' ? '다크' : '라이트'}
        </span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title="화면 모드" onClose={() => setOpen(false)}>
          <div className="set-modes" role="radiogroup" aria-label="화면 모드">
            <button
              className={theme === 'light' ? 'set-mode is-on' : 'set-mode'}
              type="button"
              role="radio"
              aria-checked={theme === 'light'}
              onClick={() => pick('light')}
            >
              <span className="set-mode-swatch is-light" aria-hidden="true" />
              <span className="set-mode-txt">
                <b>라이트</b>
                <i>지금의 파스텔 화면</i>
              </span>
              <span className={theme === 'light' ? 'set-mode-check is-on' : 'set-mode-check'} aria-hidden="true">
                {theme === 'light' ? <IconCheck /> : null}
              </span>
            </button>

            <button
              className={theme === 'dark' ? 'set-mode is-on' : 'set-mode'}
              type="button"
              role="radio"
              aria-checked={theme === 'dark'}
              onClick={() => pick('dark')}
            >
              <span className="set-mode-swatch is-dark" aria-hidden="true" />
              <span className="set-mode-txt">
                <b>다크</b>
                <i>어두운 화면</i>
              </span>
              <span className={theme === 'dark' ? 'set-mode-check is-on' : 'set-mode-check'} aria-hidden="true">
                {theme === 'dark' ? <IconCheck /> : null}
              </span>
            </button>
          </div>
          <p className="set-note">고른 화면 모드는 이 기기에 저장돼요.</p>
        </SettingsDialog>
      ) : null}
    </>
  );
}

/**
 * 숫자 폰트 크기 — 모든 화면 표시 숫자(--num-size)를 단계로 고른다.
 * 보통이 기존 11.5px이고, 고른 값은 이 기기에 저장된다.
 */
function NumSizeRow() {
  const [size, setSize] = useNumSize();
  const [open, setOpen] = useState(false);
  const current = NUM_SIZES.find((item) => item.key === size) ?? NUM_SIZES[1];

  const pick = (next: NumSize) => {
    setSize(next);
    setOpen(false);
  };

  return (
    <>
      <button
        className="set-row"
        type="button"
        aria-haspopup="dialog"
        aria-label="숫자 폰트 크기"
        onClick={() => setOpen(true)}
      >
        <span className="set-row-name">숫자 폰트 크기</span>
        <span className="set-badge">{current.label}</span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title="숫자 폰트 크기" onClose={() => setOpen(false)}>
          <div className="set-modes" role="radiogroup" aria-label="숫자 폰트 크기">
            {NUM_SIZES.map((item) => (
              <button
                key={item.key}
                className={size === item.key ? 'set-mode is-on' : 'set-mode'}
                type="button"
                role="radio"
                aria-checked={size === item.key}
                onClick={() => pick(item.key)}
              >
                <span className="set-mode-txt">
                  <b>{item.label}</b>
                  <i className="set-num-preview" style={{ fontSize: item.px }}>
                    123,456,789원
                  </i>
                </span>
                <span
                  className={size === item.key ? 'set-mode-check is-on' : 'set-mode-check'}
                  aria-hidden="true"
                >
                  {size === item.key ? <IconCheck /> : null}
                </span>
              </button>
            ))}
          </div>
          <p className="set-note">
            모든 화면에 보이는 금액·합계 숫자 크기가 바뀌어요. 고른 값은 이 기기에 저장돼요.
          </p>
        </SettingsDialog>
      ) : null}
    </>
  );
}

/**
 * 재무결산 금액 가리기 — 켜면 재무결산 숫자가 별표(***)로 보이고,
 * 카드 영역을 누르면 그 카드의 숫자가 보인다. 고른 값은 이 기기에 저장된다.
 */
function MaskRecurringRow() {
  const [mask, setMask] = useMaskRecurring();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        className="set-row"
        type="button"
        aria-haspopup="dialog"
        aria-label="재무결산 금액 가리기"
        onClick={() => setOpen(true)}
      >
        <span className="set-row-name">재무결산 금액 가리기</span>
        <span className={mask ? 'set-badge is-on' : 'set-badge'}>{mask ? '켜짐' : '꺼짐'}</span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title="재무결산 금액 가리기" onClose={() => setOpen(false)}>
          <div className="set-switch-row">
            <span className="set-pref-txt">
              <span className="set-row-name">금액 가리기</span>
              <i className="set-pref-desc">재무결산 숫자를 별표로 보여요</i>
            </span>
            <label className={mask ? 'switch is-on' : 'switch'}>
              <input
                type="checkbox"
                role="switch"
                aria-label="재무결산 금액 가리기"
                checked={mask}
                onChange={(event) => setMask(event.target.checked)}
              />
              <span className="switch-track" aria-hidden="true">
                <span className="switch-knob" />
              </span>
            </label>
          </div>
          <p className="set-note">
            켜면 재무결산 금액이 별표(***)로 보여요. 카드 영역을 누르면 그 카드의 숫자가 보이고,
            다시 누르면 가려져요. 고른 값은 이 기기에 저장돼요.
          </p>
        </SettingsDialog>
      ) : null}
    </>
  );
}

/**
 * 설정 — 내 계정(이름·이메일) 한 칸과, 누르면 팝업이 열리는 설정 줄
 * (화면 모드 · 숫자 폰트 크기 · 재무결산 금액 가리기 · 비밀번호 · 구글 캘린더 · 알림), 그리고 로그아웃.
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
  onTogglePushPref,
  onChangePushTime,
  onTestPush,
  onSignOut,
  guest = false,
}: SettingsViewProps) {
  const pushDisabled = push.busy || !push.supported || !push.hasKey;
  const prefDisabled = !push.on || push.busy || push.prefsBusy;
  /** 열려 있는 설정 팝업 — 한 번에 하나만 */
  const [dialog, setDialog] = useState<'google' | 'push' | null>(null);
  /** '연동 해제'를 한 번 더 묻는 상태 */
  const [askDisconnect, setAskDisconnect] = useState(false);

  const googleState = google.needsReconnect
    ? '재연결 필요'
    : google.connected
      ? '연동됨'
      : google.released
        ? '해제됨'
        : '미연결';
  const googleOn = google.connected && !google.needsReconnect;

  const pushState = !push.supported ? '사용 불가' : push.on ? '켜짐' : '꺼짐';

  const closeGoogle = () => {
    setDialog(null);
    setAskDisconnect(false);
  };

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
          <button className="set-signout" type="button" onClick={onSignOut}>
            {guest ? '로그인으로' : '로그아웃'}
          </button>
        </div>
      </section>

      <section className="card set-card set-list" aria-label="설정 항목">
        <ThemeRow />

        <NumSizeRow />

        <MaskRecurringRow />

        <PasswordRow />

        <AiRow />

        <button
          className="set-row"
          type="button"
          aria-haspopup="dialog"
          aria-label="구글 캘린더 연동"
          onClick={() => setDialog('google')}
        >
          <span className="set-row-name">구글 캘린더</span>
          <span className={googleOn ? 'set-badge is-on' : 'set-badge'}>{googleState}</span>
          <span className="chev" aria-hidden="true">
            <IconChevron />
          </span>
        </button>

        <button
          className="set-row"
          type="button"
          aria-haspopup="dialog"
          aria-label="알림 설정"
          onClick={() => setDialog('push')}
        >
          <span className="set-row-name">알림</span>
          <span className={push.on ? 'set-badge is-on' : 'set-badge'}>{pushState}</span>
          <span className="chev" aria-hidden="true">
            <IconChevron />
          </span>
        </button>
      </section>

      {dialog === 'google' ? (
        <SettingsDialog title="구글 캘린더" onClose={closeGoogle}>
          <div className="set-modal-state">
            <span className={googleOn ? 'set-badge is-on' : 'set-badge'}>{googleState}</span>
          </div>
          {google.note ? (
            <p className="set-note is-warn" role="status">
              {google.note}
            </p>
          ) : null}

          {askDisconnect ? (
            <div className="set-ask">
              <p className="set-ask-txt">연동을 해제할까요?</p>
              <div className="set-actions">
                <button
                  className="set-btn is-danger"
                  type="button"
                  onClick={() => {
                    setAskDisconnect(false);
                    onDisconnectGoogle();
                    setDialog(null);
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
        </SettingsDialog>
      ) : null}

      {dialog === 'push' ? (
        <SettingsDialog title="알림" onClose={() => setDialog(null)}>
          <div className="set-switch-row">
            <span className="set-row-name">이 기기 알림</span>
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
          {!push.hasKey ? (
            <p className="set-note is-warn">VAPID 키를 먼저 설정해야 켤 수 있어요.</p>
          ) : null}
          {!push.supported ? (
            <p className="set-note is-warn">이 브라우저는 웹 푸시를 지원하지 않아요.</p>
          ) : null}
          {push.note ? (
            <p className="set-note" role="status">
              {push.note}
            </p>
          ) : null}

          <p className="set-subhead">받을 알림</p>
          <div className="set-prefs">
            <div className="set-switch-row">
              <span className="set-pref-txt">
                <span className="set-row-name">가계부 알림</span>
                <i className="set-pref-desc">새 내역이 기입되면 알려요</i>
              </span>
              <label className={push.budget ? 'switch is-on' : 'switch'}>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="가계부 알림"
                  checked={push.budget}
                  disabled={prefDisabled}
                  onChange={(event) => onTogglePushPref('budget', event.target.checked)}
                />
                <span className="switch-track" aria-hidden="true">
                  <span className="switch-knob" />
                </span>
              </label>
            </div>
            <div className="set-switch-row">
              <span className="set-pref-txt">
                <span className="set-row-name">일정 알림</span>
                <i className="set-pref-desc">매일 정한 시각에 오늘 일정을 알려요</i>
              </span>
              <label className={push.calendar ? 'switch is-on' : 'switch'}>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="일정 알림"
                  checked={push.calendar}
                  disabled={prefDisabled}
                  onChange={(event) => onTogglePushPref('calendar', event.target.checked)}
                />
                <span className="switch-track" aria-hidden="true">
                  <span className="switch-knob" />
                </span>
              </label>
            </div>
            <div className="set-switch-row">
              <span className="set-pref-txt">
                <span className="set-row-name">일정 알림 시각</span>
                <i className="set-pref-desc">이 시각에 오늘 일정 알림을 보내요</i>
              </span>
              <input
                className="set-time-input"
                type="time"
                step={300}
                aria-label="일정 알림 시각"
                value={push.calendarTime}
                disabled={prefDisabled || !push.calendar}
                onChange={(event) => {
                  if (event.target.value) onChangePushTime(event.target.value);
                }}
              />
            </div>
          </div>
          {push.prefsNote ? (
            <p className="set-note is-warn" role="alert">
              {push.prefsNote}
            </p>
          ) : null}
          {!push.on ? (
            <p className="set-note">이 기기 알림을 켜면 받을 알림을 골라서 받을 수 있어요.</p>
          ) : !push.budget && !push.calendar ? (
            <p className="set-note">둘 다 꺼져 있어 이 기기로는 알림이 오지 않아요.</p>
          ) : null}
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
        </SettingsDialog>
      ) : null}
    </>
  );
}
