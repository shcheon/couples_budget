import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { IconCheck, IconChevron, IconClose, IconEye, IconEyeOff } from './Icons';
import { initialOf, personTone, shortEmail } from '../lib/people';
import type { PushPrefKey } from '../lib/push';
import {
  AI_PROVIDERS,
  GEMINI_MODELS,
  providerLabel,
  readAiSettings,
  saveAiSettings,
  syncAiSettings,
  type AiProvider,
  type AiSettings,
} from '../lib/ai';
import { useTheme } from '../lib/theme';
import { NUM_SIZES, numSizePx, resolveNumSize, useNumSize, type NumSize } from '../lib/numSize';
import { HTML_LANG, LANG_OPTIONS, useI18n, type Lang } from '../lib/i18n';
import { CURRENCIES, useCurrency, type Currency } from '../lib/currency';
import { moneyText, won } from '../lib/format';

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
    prefsNoteWarn?: boolean;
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
  const { t } = useI18n();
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
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={requestClose} />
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
            aria-label={t('닫기')}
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
 * AI 연결 — Codex·Claude·Gemini 키를 넣고 쓸 제공자·모델을 고른다.
 * 로그인 상태면 키가 서버(본인만 읽음)에도 저장돼 PC·모바일이 공유하고,
 * 게스트거나 서버 표가 아직 없으면 이 기기에만 저장된다.
 * 설정 화면에는 줄 하나(버튼)만 두고, 입력은 팝업 안에서 한다.
 */
function AiRow({ guest }: { guest: boolean }) {
  const uid = useId();
  const { t } = useI18n();
  const [saved, setSaved] = useState<AiSettings>(() => readAiSettings());
  const [provider, setProvider] = useState<AiProvider>(saved.provider);
  const [models, setModels] = useState<Record<AiProvider, string>>(saved.models);
  const [inputs, setInputs] = useState<Record<AiProvider, string>>({
    codex: '',
    claude: '',
    gemini: '',
  });
  const [show, setShow] = useState<Record<AiProvider, boolean>>({
    codex: false,
    claude: false,
    gemini: false,
  });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const connected = saved.keys[saved.provider].length > 0;

  /* 다른 기기에서 넣은 키를 서버에서 내려받아 배지에 반영한다 */
  useEffect(() => {
    let alive = true;
    void syncAiSettings().then((settings) => {
      if (alive) setSaved(settings);
    });
    return () => {
      alive = false;
    };
  }, []);

  const openModal = () => {
    const current = readAiSettings();
    setSaved(current);
    setProvider(current.provider);
    setModels(current.models);
    setInputs({ codex: '', claude: '', gemini: '' });
    setShow({ codex: false, claude: false, gemini: false });
    setNote(null);
    setOpen(true);
    /* 서버 값이 더 새로우면 팝업에도 반영한다 */
    void syncAiSettings().then((settings) => {
      setSaved(settings);
      setProvider(settings.provider);
      setModels(settings.models);
    });
  };
  const closeModal = () => {
    setOpen(false);
    setInputs({ codex: '', claude: '', gemini: '' });
    setNote(null);
  };
  const persist = async (next: AiSettings) => {
    setBusy(true);
    const synced = await saveAiSettings(next);
    setSaved(next);
    setBusy(false);
    setNote(
      guest
        ? t('이 기기에 저장했어요. 로그인하면 PC·모바일이 함께 써요.')
        : synced
          ? t('서버에 저장했어요. PC·모바일에서 같은 키를 써요.')
          : t('이 기기에 저장했어요. 서버 저장은 아직 준비가 안 됐어요.'),
    );
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const keys = { ...saved.keys };
    (Object.keys(inputs) as AiProvider[]).forEach((item) => {
      const trimmed = inputs[item].trim();
      if (trimmed) keys[item] = trimmed;
    });
    void persist({ provider, keys, models }).then(() => {
      setInputs({ codex: '', claude: '', gemini: '' });
    });
  };
  const clearKey = (item: AiProvider) => {
    const next: AiSettings = {
      provider,
      models,
      keys: { ...saved.keys, [item]: '' },
    };
    void persist(next);
  };

  return (
    <>
      <button
        className="set-row"
        type="button"
        aria-haspopup="dialog"
        aria-label={t('AI 연결')}
        onClick={openModal}
      >
        <span className="set-row-name">{t('AI 연결')}</span>
        <span className={connected ? 'set-badge is-on' : 'set-badge'}>
          {connected ? t('{name} 연결됨', { name: providerLabel(saved.provider) }) : t('미연결')}
        </span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title={t('AI 연결')} onClose={closeModal}>
          <form className="set-form" noValidate onSubmit={submit}>
            <p className="set-note">
              {guest
                ? t('키를 연결하면 AI 기능을 쓸 수 있어요. 게스트 모드라 이 기기에만 저장돼요.')
                : t('키를 연결하면 AI 기능을 쓸 수 있어요. 로그인 계정에 저장돼 PC·모바일에서 함께 써요.')}
            </p>
            <label className="set-label" htmlFor={`${uid}-ai-provider`}>
              {t('사용할 AI')}
            </label>
            <select
              id={`${uid}-ai-provider`}
              className="set-input set-select"
              value={provider}
              onChange={(event) => setProvider(event.target.value as AiProvider)}
            >
              {AI_PROVIDERS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                  {saved.keys[item.id] ? t(' (연결됨)') : ''}
                </option>
              ))}
            </select>
            {/* 사용할 AI를 먼저 고르면 그 AI의 키·모델 칸만 보인다 */}
            {AI_PROVIDERS.filter((item) => item.id === provider).map((item) => (
              <div key={item.id}>
                <label className="set-label" htmlFor={`${uid}-${item.id}-key`}>
                  {item.keyLabel}
                  {saved.keys[item.id]
                    ? t(' · 연결된 키 ••••{tail}', { tail: saved.keys[item.id].slice(-4) })
                    : ''}
                </label>
                <div className="set-field">
                  <input
                    id={`${uid}-${item.id}-key`}
                    className="set-input"
                    type={show[item.id] ? 'text' : 'password'}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={saved.keys[item.id] ? t('새 키로 바꾸려면 입력') : t('API 키 붙여넣기')}
                    value={inputs[item.id]}
                    onChange={(event) =>
                      setInputs((current) => ({ ...current, [item.id]: event.target.value }))
                    }
                  />
                  <button
                    className="set-eye"
                    type="button"
                    aria-label={show[item.id] ? t('API 키 숨기기') : t('API 키 보기')}
                    aria-pressed={show[item.id]}
                    onClick={() =>
                      setShow((current) => ({ ...current, [item.id]: !current[item.id] }))
                    }
                  >
                    {show[item.id] ? (
                      <IconEyeOff className="set-eye-svg" />
                    ) : (
                      <IconEye className="set-eye-svg" />
                    )}
                  </button>
                </div>
                <label className="set-label" htmlFor={`${uid}-${item.id}-model`}>
                  {t('{name} 모델', { name: item.label })}
                </label>
                {item.id === 'gemini' ? (
                  <select
                    id={`${uid}-${item.id}-model`}
                    className="set-input set-select"
                    value={
                      GEMINI_MODELS.some((option) => option.id === models.gemini)
                        ? models.gemini
                        : GEMINI_MODELS[0].id
                    }
                    onChange={(event) =>
                      setModels((current) => ({ ...current, gemini: event.target.value }))
                    }
                  >
                    {GEMINI_MODELS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label} — {option.note}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`${uid}-${item.id}-model`}
                    className="set-input"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={models[item.id]}
                    onChange={(event) =>
                      setModels((current) => ({ ...current, [item.id]: event.target.value }))
                    }
                  />
                )}
                {saved.keys[item.id] ? (
                  <button
                    className="set-btn is-danger"
                    type="button"
                    disabled={busy}
                    onClick={() => clearKey(item.id)}
                  >
                    {t('{name} 연결 해제', { name: item.label })}
                  </button>
                ) : null}
              </div>
            ))}
            {note ? (
              <p className="set-note" role="status">
                {note}
              </p>
            ) : null}
            <div className="set-actions">
              <button className="set-btn" type="button" onClick={closeModal}>
                {t('닫기')}
              </button>
              <button className="set-btn is-primary" type="submit" disabled={busy}>
                {busy ? t('저장 중…') : t('저장하기')}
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
  const { t } = useI18n();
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
        aria-label={t('화면 모드')}
        onClick={() => setOpen(true)}
      >
        <span className="set-row-name">{t('화면 모드')}</span>
        <span className={theme === 'dark' ? 'set-badge is-on' : 'set-badge'}>
          {theme === 'dark' ? t('다크') : t('라이트')}
        </span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title={t('화면 모드')} onClose={() => setOpen(false)}>
          <div className="set-modes" role="radiogroup" aria-label={t('화면 모드')}>
            <button
              className={theme === 'light' ? 'set-mode is-on' : 'set-mode'}
              type="button"
              role="radio"
              aria-checked={theme === 'light'}
              onClick={() => pick('light')}
            >
              <span className="set-mode-swatch is-light" aria-hidden="true" />
              <span className="set-mode-txt">
                <b>{t('라이트')}</b>
                <i>{t('지금의 파스텔 화면')}</i>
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
                <b>{t('다크')}</b>
                <i>{t('어두운 화면')}</i>
              </span>
              <span className={theme === 'dark' ? 'set-mode-check is-on' : 'set-mode-check'} aria-hidden="true">
                {theme === 'dark' ? <IconCheck /> : null}
              </span>
            </button>
          </div>
          <p className="set-note">{t('고른 화면 모드는 이 기기에 저장돼요.')}</p>
        </SettingsDialog>
      ) : null}
    </>
  );
}

/**
 * 숫자 폰트 크기 — 모든 화면 표시 숫자(--num-size)를 단계로 고른다.
 * 기본은 자동(모바일 크게·PC 더 크게)이고, 직접 고른 단계는 너비가 바뀌어도 그대로다.
 * 고른 값은 이 기기에 저장된다.
 */
function NumSizeRow() {
  const { t } = useI18n();
  const [size, setSize] = useNumSize();
  const [open, setOpen] = useState(false);
  const current = NUM_SIZES.find((item) => item.key === size) ?? NUM_SIZES[0];
  const resolved = NUM_SIZES.find((item) => item.key === resolveNumSize(size));
  const badge =
    size === 'auto' && resolved
      ? t('자동 · {label}', { label: t(resolved.label) })
      : t(current.label);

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
        aria-label={t('숫자 폰트 크기')}
        onClick={() => setOpen(true)}
      >
        <span className="set-row-name">{t('숫자 폰트 크기')}</span>
        <span className="set-badge">{badge}</span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title={t('숫자 폰트 크기')} onClose={() => setOpen(false)}>
          <div className="set-modes" role="radiogroup" aria-label={t('숫자 폰트 크기')}>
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
                  <b>{t(item.label)}</b>
                  <i className="set-num-preview" style={{ fontSize: numSizePx(item.key) }}>
                    {won(123456789)}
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
            {t('자동은 모바일에서 크게, PC에서 더 크게 보여요. 직접 고른 크기는 화면 너비가 바뀌어도 그대로예요. 고른 값은 이 기기에 저장돼요.')}
          </p>
        </SettingsDialog>
      ) : null}
    </>
  );
}

/**
 * 언어 — 한국어 · English · 日本語 · 简体中文 중 하나를 고른다.
 * 기호를 누르면 앱 전체가 새로고침 없이 바로 바뀌고, 고른 값은 localStorage(rb_lang)에 남는다.
 */
function LanguageRow() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const current = LANG_OPTIONS.find((item) => item.code === lang) ?? LANG_OPTIONS[0];

  const pick = (next: Lang) => {
    setLang(next);
    setOpen(false);
  };

  return (
    <>
      <button
        className="set-row"
        type="button"
        aria-haspopup="dialog"
        aria-label={t('언어')}
        onClick={() => setOpen(true)}
      >
        <span className="set-row-name">{t('언어')}</span>
        <span className="set-badge">{current.label}</span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title={t('언어')} onClose={() => setOpen(false)}>
          <div className="set-modes set-langs" role="radiogroup" aria-label={t('언어')}>
            {LANG_OPTIONS.map((item) => (
              <button
                key={item.code}
                className={lang === item.code ? 'set-mode is-on' : 'set-mode'}
                type="button"
                role="radio"
                aria-checked={lang === item.code}
                lang={HTML_LANG[item.code]}
                onClick={() => pick(item.code)}
              >
                <span className="set-mode-txt">
                  <b>{item.label}</b>
                  <i>{item.sub}</i>
                </span>
                <span
                  className={lang === item.code ? 'set-mode-check is-on' : 'set-mode-check'}
                  aria-hidden="true"
                >
                  {lang === item.code ? <IconCheck /> : null}
                </span>
              </button>
            ))}
          </div>
          <p className="set-note">{t('고른 언어는 이 기기에 저장돼요.')}</p>
        </SettingsDialog>
      ) : null}
    </>
  );
}


/**
 * 화폐 단위 — 원·달러·엔·위안·유로·파운드 중 하나를 고른다.
 * 금액 숫자 뒤 단위 표기만 바뀌고 저장된 금액·환율은 바뀌지 않는다.
 * 고른 값은 localStorage(rb_currency)에 남는다.
 */
function CurrencyRow() {
  const { t } = useI18n();
  const { currency, setCurrency } = useCurrency();
  const [open, setOpen] = useState(false);
  const current = CURRENCIES.find((item) => item.code === currency) ?? CURRENCIES[0];

  const pick = (next: Currency) => {
    setCurrency(next);
    setOpen(false);
  };

  return (
    <>
      <button
        className="set-row"
        type="button"
        aria-haspopup="dialog"
        aria-label={t('화폐 단위')}
        onClick={() => setOpen(true)}
      >
        <span className="set-row-name">{t('화폐 단위')}</span>
        <span className="set-badge">{current.code}</span>
        <span className="chev" aria-hidden="true">
          <IconChevron />
        </span>
      </button>

      {open ? (
        <SettingsDialog title={t('화폐 단위')} onClose={() => setOpen(false)}>
          <div className="set-modes" role="radiogroup" aria-label={t('화폐 단위')}>
            {CURRENCIES.map((item) => (
              <button
                key={item.code}
                className={currency === item.code ? 'set-mode is-on' : 'set-mode'}
                type="button"
                role="radio"
                aria-checked={currency === item.code}
                onClick={() => pick(item.code)}
              >
                <span className="set-mode-txt">
                  <b>
                    {item.symbol} {t(item.label)} ({item.code})
                  </b>
                  <i>{moneyText(123456, item.code)}</i>
                </span>
                <span
                  className={currency === item.code ? 'set-mode-check is-on' : 'set-mode-check'}
                  aria-hidden="true"
                >
                  {currency === item.code ? <IconCheck /> : null}
                </span>
              </button>
            ))}
          </div>
          <p className="set-note">
            {t('금액 뒤 단위 표기만 바뀌어요. 저장된 금액 숫자는 그대로이고 환율 변환은 하지 않아요. 고른 값은 이 기기에 저장돼요.')}
          </p>
        </SettingsDialog>
      ) : null}
    </>
  );
}

/**
 * 설정 — 내 계정(이름·이메일) 한 칸과, 누르면 팝업이 열리는 설정 줄
 * (화면 모드 · 숫자 폰트 크기 · AI 연결 · 구글 캘린더 · 알림), 그리고 로그아웃.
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
  const { t } = useI18n();
  const pushDisabled = push.busy || !push.supported || !push.hasKey;
  const prefDisabled = !push.on || push.busy || push.prefsBusy;
  /** 열려 있는 설정 팝업 — 한 번에 하나만 */
  const [dialog, setDialog] = useState<'google' | 'push' | null>(null);
  /** '연동 해제'를 한 번 더 묻는 상태 */
  const [askDisconnect, setAskDisconnect] = useState(false);

  const googleState = google.needsReconnect
    ? t('재연결 필요')
    : google.connected
      ? t('연동됨')
      : google.released
        ? t('해제됨')
        : t('미연결');
  const googleOn = google.connected && !google.needsReconnect;

  const pushState = !push.supported ? t('사용 불가') : push.on ? t('켜짐') : t('꺼짐');

  const closeGoogle = () => {
    setDialog(null);
    setAskDisconnect(false);
  };

  return (
    <>
      <section className="card set-card" aria-label={t('내 계정')}>
        <div className="set-me">
          <span className={`av av-lg av-${personTone(myName)}`} aria-hidden="true">
            {initialOf(myName)}
          </span>
          <span className="set-me-txt">
            <b>{myName}</b>
            <i>{shortEmail(email)}</i>
          </span>
          <button className="set-signout" type="button" onClick={onSignOut}>
            {guest ? t('로그인으로') : t('로그아웃')}
          </button>
        </div>
      </section>

      <section className="card set-card set-list" aria-label={t('설정 항목')}>
        <ThemeRow />

        <LanguageRow />

        <CurrencyRow />

        <NumSizeRow />

        <AiRow guest={guest} />

        <button
          className="set-row"
          type="button"
          aria-haspopup="dialog"
          aria-label={t('구글 캘린더 연동')}
          onClick={() => setDialog('google')}
        >
          <span className="set-row-name">{t('구글 캘린더')}</span>
          <span className={googleOn ? 'set-badge is-on' : 'set-badge'}>{googleState}</span>
          <span className="chev" aria-hidden="true">
            <IconChevron />
          </span>
        </button>

        <button
          className="set-row"
          type="button"
          aria-haspopup="dialog"
          aria-label={t('알림 설정')}
          onClick={() => setDialog('push')}
        >
          <span className="set-row-name">{t('알림')}</span>
          <span className={push.on ? 'set-badge is-on' : 'set-badge'}>{pushState}</span>
          <span className="chev" aria-hidden="true">
            <IconChevron />
          </span>
        </button>
      </section>

      {dialog === 'google' ? (
        <SettingsDialog title={t('구글 캘린더')} onClose={closeGoogle}>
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
              <p className="set-ask-txt">{t('연동을 해제할까요?')}</p>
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
                  {t('연동 해제')}
                </button>
                <button className="set-btn" type="button" onClick={() => setAskDisconnect(false)}>
                  {t('취소')}
                </button>
              </div>
            </div>
          ) : (
            <div className="set-actions">
              <button className="set-btn is-primary" type="button" onClick={onConnectGoogle}>
                {google.connected || google.needsReconnect ? t('다시 연동하기') : t('구글 캘린더 연동하기')}
              </button>
              {google.connected ? (
                <button className="set-btn" type="button" onClick={() => setAskDisconnect(true)}>
                  {t('연동 해제')}
                </button>
              ) : null}
            </div>
          )}
        </SettingsDialog>
      ) : null}

      {dialog === 'push' ? (
        <SettingsDialog title={t('알림')} onClose={() => setDialog(null)}>
          <div className="set-switch-row">
            <span className="set-row-name">{t('이 기기 알림')}</span>
            <label className={push.on ? 'switch is-on' : 'switch'}>
              <input
                type="checkbox"
                role="switch"
                aria-label={t('웹 푸시 알림')}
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
            <p className="set-note is-warn">{t('VAPID 키를 먼저 설정해야 켤 수 있어요.')}</p>
          ) : null}
          {!push.supported ? (
            <p className="set-note is-warn">{t('이 브라우저는 웹 푸시를 지원하지 않아요.')}</p>
          ) : null}
          {push.note ? (
            <p className="set-note" role="status">
              {t(push.note)}
            </p>
          ) : null}

          <p className="set-subhead">{t('받을 알림')}</p>
          <div className="set-prefs">
            <div className="set-switch-row">
              <span className="set-pref-txt">
                <span className="set-row-name">{t('가계부 알림')}</span>
                <i className="set-pref-desc">{t('새 내역이 기입되면 알려요')}</i>
              </span>
              <label className={push.budget ? 'switch is-on' : 'switch'}>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={t('가계부 알림')}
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
                <span className="set-row-name">{t('일정 알림')}</span>
                <i className="set-pref-desc">{t('매일 정한 시각에 오늘 일정을 알려요')}</i>
              </span>
              <label className={push.calendar ? 'switch is-on' : 'switch'}>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={t('일정 알림')}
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
                <span className="set-row-name">{t('일정 알림 시각')}</span>
                <i className="set-pref-desc">{t('이 시각에 오늘 일정 알림을 보내요')}</i>
              </span>
              <input
                className="set-time-input"
                type="time"
                step={300}
                aria-label={t('일정 알림 시각')}
                value={push.calendarTime}
                disabled={prefDisabled || !push.calendar}
                onChange={(event) => {
                  if (event.target.value) onChangePushTime(event.target.value);
                }}
              />
            </div>
          </div>
          {push.prefsNote ? (
            <p className={push.prefsNoteWarn ? "set-note is-warn" : "set-note"} role="status">
              {t(push.prefsNote)}
            </p>
          ) : null}
          {!push.on ? (
            <p className="set-note">{t('이 기기 알림을 켜면 받을 알림을 골라서 받을 수 있어요.')}</p>
          ) : !push.budget && !push.calendar ? (
            <p className="set-note">{t('둘 다 꺼져 있어 이 기기로는 알림이 오지 않아요.')}</p>
          ) : null}
          {push.on ? (
            <button
              className="set-test"
              type="button"
              onClick={onTestPush}
              disabled={push.busy || push.testing}
            >
              {push.testing ? t('보내는 중…') : t('테스트 알림 보내기')}
            </button>
          ) : null}
        </SettingsDialog>
      ) : null}
    </>
  );
}
