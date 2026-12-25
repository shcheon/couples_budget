import { useEffect, useRef, useState, type FormEvent } from 'react';
import InfoDialog from './InfoDialog';
import PiggyBank from './PiggyBank';
import type { InfoKind } from '../data/info';
import { shortEmail } from '../lib/people';
import { googleLoginEnabled, sendLoginCode, signInWithGoogle, verifyLoginCode } from '../lib/supabase';
import { HTML_LANG, LANG_OPTIONS, useI18n, tr } from '../lib/i18n';

interface LoginProps {
  /** 구글 로그인·매직링크로 돌아왔는데 문제가 있었을 때 보여 줄 한 줄 */
  notice?: string;
  /** 로그인 없이 게스트 모드로 시작 */
  onGuest?: () => void;
}

type Step = 'email' | 'code';

const RESEND_SECONDS = 30;

/** 구글 공식 4색 G 마크 */
function GoogleMark() {
  return (
    <svg className="login-google-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/** 구글 로그인이 취소·거절로 돌아온 경우를 짧은 우리말로. */
function friendlyNotice(notice?: string): string | null {
  if (!notice) return null;
  const text = notice.toLowerCase();
  if (text.includes('access_denied') || text.includes('denied') || text.includes('cancel')) {
    return tr('Google 로그인이 취소됐어요. 다시 시도해 주세요.');
  }
  if (text.includes('provider is not enabled') || text.includes('unsupported provider')) {
    return tr('Google 로그인이 아직 설정되지 않았어요. 잠시 뒤 다시 시도해 주세요.');
  }
  return notice;
}

const googleOff = () => tr('Google 로그인이 아직 설정되지 않았어요. 잠시 뒤 다시 시도해 주세요.');

/**
 * 로그인 — 기본은 Google 계정 하나로 끝난다(`Google로 계속하기`).
 * Google 로그인이 막힌 곳(설정 전·회사 계정 등)을 위해 이메일 링크·6자리 코드
 * 로그인도 작은 글씨로 남겨 둔다. 처음 보는 주소여도(초대받은 사람) 계정이 만들어진다.
 */
export default function Login({ notice, onGuest }: LoginProps) {
  const { lang, setLang, t } = useI18n();
  const [mode, setMode] = useState<'google' | 'email'>('google');
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(() => friendlyNotice(notice));
  const [cooldown, setCooldown] = useState(0);
  /** null = 아직 모름 · false = 설정 전이라 이동해 봐야 오류 페이지만 나온다. */
  const [googleReady, setGoogleReady] = useState<boolean | null>(null);
  const [info, setInfo] = useState<InfoKind | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    emailRef.current?.focus();
  }, []);

  useEffect(() => {
    if (mode !== 'email') return;
    window.setTimeout(() => {
      if (step === 'email') emailRef.current?.focus();
      else codeRef.current?.focus();
    }, 40);
  }, [mode, step]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  // 화면을 열 때 한 번만: 구글 로그인이 켜져 있는지 조용히 확인해 둔다.
  useEffect(() => {
    let alive = true;
    void googleLoginEnabled().then((ready) => {
      if (alive) setGoogleReady(ready);
    });
    return () => {
      alive = false;
    };
  }, []);

  const startGoogle = async (): Promise<void> => {
    if (busy) return;
    setBusy('google');
    setError(null);
    try {
      // 꺼져 있으면 구글 화면 대신 여기서 알려 준다(그대로 가면 Supabase 오류 문구만 보인다).
      const ready = googleReady === null ? await googleLoginEnabled() : googleReady;
      setGoogleReady(ready);
      if (ready === false) {
        setError(googleOff());
        setBusy(null);
        return;
      }
      await signInWithGoogle();
      // 성공하면 브라우저가 구글 로그인 화면으로 넘어가므로 여기서 끝난다.
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('Google 로그인을 시작하지 못했어요.'));
      setBusy(null);
    }
  };

  const requestCode = async (address: string): Promise<void> => {
    setBusy('email');
    setError(null);
    try {
      await sendLoginCode(address);
      setStep('code');
      setCooldown(RESEND_SECONDS);
      window.setTimeout(() => codeRef.current?.focus(), 60);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('메일을 보내지 못했어요.'));
    } finally {
      setBusy(null);
    }
  };

  const submitEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError(t('이메일 주소를 다시 확인해 주세요.'));
      emailRef.current?.focus();
      return;
    }
    await requestCode(address);
  };

  const submitCode = async (event?: FormEvent<HTMLFormElement>, typed?: string) => {
    event?.preventDefault();
    if (busy) return;
    const token = (typed ?? code).replace(/[^\d]/g, '');
    if (token.length !== 6) {
      setError(t('메일에 적힌 6자리 숫자를 넣어 주세요.'));
      codeRef.current?.focus();
      return;
    }
    setBusy('email');
    setError(null);
    try {
      await verifyLoginCode(email.trim(), token);
      // 성공하면 App 이 세션을 받아 화면을 바꾼다.
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('코드가 맞지 않아요.'));
      setBusy(null);
      codeRef.current?.focus();
    }
  };

  const openEmailMode = () => {
    setMode('email');
    setError(null);
  };

  const googleLabel = busy === 'google' ? t('Google 로그인 페이지로 이동 중…') : t('Google로 계속하기');

  return (
    <div className="login">
      <div className="login-card">
        <span className="login-bag">
          <PiggyBank className="login-bag-svg" />
        </span>
        <h1>리치봉봉</h1>
        <p className="login-sub">{t('부부·가족·여행·모임의 경비 기록')}</p>

        {mode === 'google' ? (
          <div className="login-form">
            <button
              className="login-google"
              type="button"
              onClick={() => void startGoogle()}
              disabled={busy !== null}
            >
              <GoogleMark />
              <span>{googleLabel}</span>
            </button>
            <p className="login-help">
              {t('평소 쓰는 Google 계정으로 한 번에 들어와요. 비밀번호를 새로 만들지 않아요.')}
              <br />
              {t('초대받은 가계부는 초대한 그 주소의 Google 계정으로 들어오면 바로 열려요.')}
            </p>
            {onGuest ? (
              <button className="login-guest" type="button" onClick={onGuest} disabled={busy !== null}>
                {t('게스트로 시작하기')}
              </button>
            ) : null}
            <p className="login-help login-guest-help">
              {t('게스트 모드는 로그인 없이 이 기기에만 저장돼요.')}
            </p>
            <p className="login-alt">
              {t('Google 로그인이 안 되나요?')}{' '}
              <button className="login-link" type="button" onClick={openEmailMode}>
                {t('이메일 링크로 로그인')}
              </button>
            </p>
          </div>
        ) : step === 'email' ? (
          <form className="login-form" noValidate onSubmit={submitEmail}>
            <label className="login-label" htmlFor="loginEmail">
              {t('이메일')}
            </label>
            <input
              id="loginEmail"
              ref={emailRef}
              className="login-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="thrkfl00@gmail.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
            />
            <button className="login-btn" type="submit" disabled={busy !== null}>
              {busy === 'email' ? t('보내는 중…') : t('로그인 코드 받기')}
            </button>
            <p className="login-help">
              {t('메일로 오는 6자리 코드나 로그인 링크로 들어와요.')}
              <br />
              {t('초대받은 가계부는 이 주소로 처음 들어오면 바로 열려요.')}
            </p>
            <p className="login-alt">
              <button
                className="login-link"
                type="button"
                onClick={() => {
                  setMode('google');
                  setError(null);
                }}
              >
                {t('Google로 로그인')}
              </button>
            </p>
          </form>
        ) : (
          <form className="login-form" noValidate onSubmit={submitCode}>
            <p className="login-sent">
              <b>{shortEmail(email.trim())}</b>{t(' 로 보냈어요.')}
              <br />
              {t('메일의 6자리 숫자를 넣거나, 메일 속 링크를 눌러 주세요.')}
            </p>
            <label className="login-label" htmlFor="loginCode">
              {t('6자리 코드')}
            </label>
            <input
              id="loginCode"
              ref={codeRef}
              className="login-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(event) => {
                const next = event.target.value.replace(/[^\d]/g, '').slice(0, 6);
                setCode(next);
                setError(null);
                if (next.length === 6 && !busy) void submitCode(undefined, next);
              }}
            />
            <button className="login-btn" type="submit" disabled={busy !== null || code.length !== 6}>
              {busy === 'email' ? t('확인 중…') : t('들어가기')}
            </button>
            <div className="login-row">
              <button
                className="login-link"
                type="button"
                disabled={busy !== null || cooldown > 0}
                onClick={() => void requestCode(email.trim())}
              >
                {cooldown > 0 ? t('다시 보내기 ({n})', { n: cooldown }) : t('코드 다시 보내기')}
              </button>
              <button
                className="login-link"
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setStep('email');
                  setCode('');
                  setError(null);
                  window.setTimeout(() => emailRef.current?.focus(), 40);
                }}
              >
                {t('다른 이메일로')}
              </button>
            </div>
            <p className="login-alt">
              <button
                className="login-link"
                type="button"
                onClick={() => {
                  setMode('google');
                  setError(null);
                }}
              >
                {t('Google로 로그인')}
              </button>
            </p>
          </form>
        )}

        {error ? (
          <p className="login-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="login-langs" role="group" aria-label={t('언어')}>
        {LANG_OPTIONS.map((item) => (
          <button
            key={item.code}
            type="button"
            className={lang === item.code ? 'is-on' : ''}
            lang={HTML_LANG[item.code]}
            aria-pressed={lang === item.code}
            onClick={() => setLang(item.code)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="login-foot">{t('리치봉봉 · 부부·가족·여행·모임의 경비 기록')}</p>
      <p className="login-legal">
        <button type="button" onClick={() => setInfo('about')}>
          {t('서비스 소개')}
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={() => setInfo('privacy')}>
          {t('개인정보처리방침')}
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={() => setInfo('terms')}>
          {t('이용약관')}
        </button>
      </p>
      {info ? <InfoDialog initial={info} onClose={() => setInfo(null)} /> : null}
    </div>
  );
}
