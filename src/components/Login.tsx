import { useEffect, useRef, useState, type FormEvent } from 'react';
import MoneyBag from './MoneyBag';
import { shortEmail } from '../lib/people';
import { sendLoginCode, verifyLoginCode } from '../lib/supabase';

interface LoginProps {
  /** 매직링크로 돌아왔는데 문제가 있었을 때 보여 줄 한 줄 */
  notice?: string;
}

type Step = 'email' | 'code';

const RESEND_SECONDS = 30;

/**
 * 로그인 — 이메일을 넣으면 6자리 코드와 매직링크가 함께 오고,
 * 링크를 눌러 이 화면으로 돌아오거나 코드를 넣으면 들어간다.
 * 처음 보는 주소여도(초대받은 사람) 계정이 함께 만들어진다.
 */
export default function Login({ notice }: LoginProps) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice ?? null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    emailRef.current?.focus();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const requestCode = async (address: string): Promise<void> => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await sendLoginCode(address);
      setStep('code');
      setCooldown(RESEND_SECONDS);
      setInfo(`${shortEmail(address)} 로 6자리 코드와 로그인 링크를 보냈어요.`);
      window.setTimeout(() => codeRef.current?.focus(), 60);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '메일을 보내지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const submitEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('이메일 주소를 다시 확인해 주세요.');
      emailRef.current?.focus();
      return;
    }
    await requestCode(address);
  };

  const submitCode = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (busy) return;
    const token = code.replace(/[^\d]/g, '');
    if (token.length !== 6) {
      setError('메일에 적힌 6자리 숫자를 넣어 주세요.');
      codeRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyLoginCode(email.trim(), token);
      // 성공하면 App 이 세션을 받아 화면을 바꾼다.
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '코드가 맞지 않아요.');
      setBusy(false);
      codeRef.current?.focus();
    }
  };

  return (
    <div className="login">
      <div className="login-card">
        <span className="login-bag">
          <MoneyBag className="login-bag-svg" />
        </span>
        <h1>부부 가계부</h1>
        <p className="login-sub">세린 · 승현 함께 쓰는 살림 기록</p>

        {step === 'email' ? (
          <form className="login-form" noValidate onSubmit={submitEmail}>
            <label className="login-label" htmlFor="loginEmail">
              이메일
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
            <button className="login-btn" type="submit" disabled={busy}>
              {busy ? '보내는 중…' : '로그인 코드 받기'}
            </button>
            <p className="login-help">
              비밀번호 없이, 메일로 오는 <b>6자리 코드</b>나 <b>로그인 링크</b>로 들어와요.
              <br />
              초대받은 가계부는 이 주소로 처음 들어오면 바로 열려요.
            </p>
          </form>
        ) : (
          <form className="login-form" noValidate onSubmit={submitCode}>
            <p className="login-sent">
              <b>{shortEmail(email.trim())}</b> 로 보냈어요.
              <br />
              메일의 6자리 숫자를 넣거나, 메일 속 링크를 눌러 주세요.
            </p>
            <label className="login-label" htmlFor="loginCode">
              6자리 코드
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
                if (next.length === 6 && !busy) void submitCode();
              }}
            />
            <button className="login-btn" type="submit" disabled={busy || code.length !== 6}>
              {busy ? '확인 중…' : '들어가기'}
            </button>
            <div className="login-row">
              <button
                className="login-link"
                type="button"
                disabled={busy || cooldown > 0}
                onClick={() => void requestCode(email.trim())}
              >
                {cooldown > 0 ? `다시 보내기 (${cooldown})` : '코드 다시 보내기'}
              </button>
              <button
                className="login-link"
                type="button"
                disabled={busy}
                onClick={() => {
                  setStep('email');
                  setCode('');
                  setError(null);
                  setInfo(null);
                  window.setTimeout(() => emailRef.current?.focus(), 40);
                }}
              >
                다른 이메일로
              </button>
            </div>
          </form>
        )}

        {info && !error ? (
          <p className="login-note" role="status">
            {info}
          </p>
        ) : null}
        {error ? (
          <p className="login-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <p className="login-foot">함께 쓰는 살림 기록 · 부부 가계부</p>
    </div>
  );
}
