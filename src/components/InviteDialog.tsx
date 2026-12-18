import { useEffect, useState } from 'react';
import { findUserByEmail, type ProfileHit } from '../lib/supabase';
import useUserSearch from '../lib/useUserSearch';
import { IconCheck, IconClose } from './Icons';
import { initialOf, personTone, shortEmail } from '../lib/people';
import { roleLabel, roleOf } from '../lib/roles';
import type { LedgerMember, MemberRole } from '../types';

interface InviteDialogProps {
  /** 지금 보고 있는 가계부 이름 — 어디에 초대하는지 한 줄로 알려 준다. */
  ledgerName: string;
  /** 이 가계부의 멤버 목록 */
  members: readonly LedgerMember[];
  /** 내 역할 (owner 만 권한 바꾸기·내보내기 가능) */
  myRole: MemberRole | null;
  myEmail: string;
  onClose: () => void;
  onInvite: (email: string, displayName: string, role: 'editor' | 'viewer') => Promise<string | null>;
  onChangeRole: (member: LedgerMember, role: 'editor' | 'viewer') => Promise<string | null>;
  onRemove: (member: LedgerMember) => Promise<string | null>;
}

/**
 * `초대` 버튼(머리의 공유 아바타 포함)이 여는 창.
 * 1) 이메일을 적으면 가입한 사람의 이름을 찾아 채워 주고
 * 2) 권한(쓰기 가능 / 읽기 전용)을 골라 초대하며
 * 3) 아래에 지금 함께 쓰는 사람과 그 권한을 보여 준다(주인장은 바꾸고 내보낼 수 있다).
 */
export default function InviteDialog({
  ledgerName,
  members,
  myRole,
  myEmail,
  onClose,
  onInvite,
  onChangeRole,
  onRemove,
}: InviteDialogProps) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [lookup, setLookup] = useState<ProfileHit | null>(null);
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<LedgerMember | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  const isOwner = myRole === 'owner';

  useEffect(() => {
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (confirmRemove) setConfirmRemove(null);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmRemove]);

  // 이메일을 다 적으면 가입한 사람의 이름을 조용히 찾아 본다.
  useEffect(() => {
    const address = email.trim().toLowerCase();
    setLookup(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return;
    let alive = true;
    setLooking(true);
    const timer = window.setTimeout(() => {
      void findUserByEmail(address).then((hit) => {
        if (!alive) return;
        setLookup(hit);
        if (hit?.display_name) setName((current) => current.trim() || hit.display_name);
        setLooking(false);
      });
    }, 420);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      setLooking(false);
    };
  }, [email]);

  const suggestions = useUserSearch(email, [myEmail, ...members.map((member) => member.email)]);
  const showSuggestions = suggestions.length > 0 && !(lookup && lookup.email.toLowerCase() === email.trim().toLowerCase());

  const already = members.some(
    (member) => member.email.trim().toLowerCase() === email.trim().toLowerCase(),
  );

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const address = email.trim().toLowerCase();
    const who = name.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('초대할 이메일 주소를 다시 확인해 주세요.');
      return;
    }
    if (!who) {
      setError('그 사람을 부를 이름을 적어 주세요. (예: 세린)');
      return;
    }
    if (already) {
      setError('이미 이 가계부에 있는 주소예요.');
      return;
    }
    setBusy(true);
    setError(null);
    const failure = await onInvite(address, who, role);
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    setDone(`${who} 님을 ${role === 'viewer' ? '읽기 전용' : '쓰기 가능'}으로 초대했어요.`);
    setEmail('');
    setName('');
    setLookup(null);
  };

  const changeRole = async (member: LedgerMember, next: 'editor' | 'viewer') => {
    if (rowBusy) return;
    setRowBusy(member.id);
    const failure = await onChangeRole(member, next);
    setRowBusy(null);
    if (failure) setError(failure);
  };

  const remove = async (member: LedgerMember) => {
    if (rowBusy) return;
    setRowBusy(member.id);
    const failure = await onRemove(member);
    setRowBusy(null);
    setConfirmRemove(null);
    if (failure) setError(failure);
  };

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label="닫기" onClick={onClose} />
      <div className="dialog invite-dialog" role="dialog" aria-modal="true" aria-labelledby="inviteTitle">
        <div className="invite-head">
          <h3 id="inviteTitle">함께 쓰는 사람</h3>
          <button className="icon-btn" type="button" aria-label="닫기" onClick={onClose}>
            <IconClose />
          </button>
        </div>
        <p>{ledgerName}에 초대하거나, 지금 함께 쓰는 사람의 권한을 봐요.</p>

        <form className="invite-form" onSubmit={submit}>
          <label className="invite-label" htmlFor="inviteEmail">
            이메일
          </label>
          <input
            id="inviteEmail"
            className="dr-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="초대할 이메일 주소"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError(null);
              setDone(null);
            }}
          />
          {showSuggestions ? (
            <ul className="user-suggest" aria-label="가입한 사람 후보">
              {suggestions.map((hit) => (
                <li key={hit.email}>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(hit.email);
                      if (hit.display_name) setName(hit.display_name);
                      setLookup(hit);
                      setError(null);
                    }}
                  >
                    <span className={`av av-${personTone(hit.display_name || hit.email)}`} aria-hidden="true">
                      {initialOf(hit.display_name || hit.email)}
                    </span>
                    <b>{hit.display_name || hit.email}</b>
                    <i>{hit.email}</i>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {looking ? <p className="invite-lookup">가입한 사람인지 찾아보는 중…</p> : null}
          {!looking && lookup ? (
            <p className="invite-lookup is-found">
              <IconCheck className="lookup-ico" /> 가입한 사용자 <b>{lookup.display_name || lookup.email}</b> — 이름을 채웠어요.
            </p>
          ) : null}
          {!looking && !lookup && !showSuggestions && email.trim().length > 0 && !already ? (
            <p className="invite-lookup">가입한 이름을 찾지 못했어요. 부를 이름을 직접 적어 주세요.</p>
          ) : null}
          {already ? <p className="invite-lookup is-warn">이미 이 가계부에 있는 주소예요.</p> : null}

          <label className="invite-label" htmlFor="inviteName">
            부를 이름
          </label>
          <input
            id="inviteName"
            className="dr-input"
            type="text"
            autoComplete="off"
            maxLength={12}
            placeholder="예: 세린"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />

          <div className="invite-roles" role="group" aria-label="권한">
            <button
              className={role === 'editor' ? 'role-chip is-on' : 'role-chip'}
              type="button"
              aria-pressed={role === 'editor'}
              onClick={() => setRole('editor')}
            >
              <b>쓰기 가능</b>
              <i>내역·일정을 넣고 고치기</i>
            </button>
            <button
              className={role === 'viewer' ? 'role-chip is-on' : 'role-chip'}
              type="button"
              aria-pressed={role === 'viewer'}
              onClick={() => setRole('viewer')}
            >
              <b>읽기 전용</b>
              <i>보기만, 바꾸기는 없음</i>
            </button>
          </div>

          {done ? (
            <p className="invite-done" role="status">
              {done}
            </p>
          ) : null}
          {error ? (
            <p className="invite-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="dr-form-row">
            <button className="dr-save" type="submit" disabled={busy || already}>
              {busy ? '초대하는 중…' : '초대하기'}
            </button>
          </div>
          <p className="invite-note">초대한 주소로 처음 로그인하면 이 가계부가 바로 열려요.</p>
        </form>

        <div className="invite-members">
          <div className="invite-members-head">
            <b>함께 쓰는 사람 {members.length}명</b>
            {isOwner ? <span>권한을 바꾸거나 내보낼 수 있어요</span> : null}
          </div>
          <ul>
            {members.map((member) => {
              const memberRole = roleOf(member.role);
              const mine = member.email.trim().toLowerCase() === myEmail.trim().toLowerCase();
              return (
                <li className="invite-member" key={member.id}>
                  <span className={`av av-${personTone(member.display_name)}`} aria-hidden="true">
                    {initialOf(member.display_name)}
                  </span>
                  <span className="im-txt">
                    <b>
                      {member.display_name}
                      {mine ? ' (나)' : ''}
                    </b>
                    <i>{shortEmail(member.email)}</i>
                  </span>
                  {isOwner && memberRole !== 'owner' ? (
                    <span className="im-actions">
                      <select
                        className="im-select"
                        aria-label={`${member.display_name} 님 권한`}
                        value={memberRole}
                        disabled={rowBusy === member.id}
                        onChange={(event) => void changeRole(member, event.target.value as 'editor' | 'viewer')}
                      >
                        <option value="editor">쓰기 가능</option>
                        <option value="viewer">읽기 전용</option>
                      </select>
                      <button
                        className="im-remove"
                        type="button"
                        disabled={rowBusy === member.id}
                        onClick={() => setConfirmRemove(member)}
                      >
                        내보내기
                      </button>
                    </span>
                  ) : (
                    <span className={`im-role is-${memberRole}`}>{roleLabel(memberRole)}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {!isOwner ? (
            <p className="invite-note">권한 바꾸기·내보내기는 가계부를 만든 사람만 할 수 있어요.</p>
          ) : null}
        </div>

        {confirmRemove ? (
          <div className="invite-confirm" role="alertdialog" aria-label="내보내기 확인">
            <p>
              <b>{confirmRemove.display_name}</b> 님을 이 가계부에서 내보낼까요? 그 사람의 기록은 그대로
              남아요.
            </p>
            <div className="dialog-actions">
              <button className="d-ghost" type="button" onClick={() => setConfirmRemove(null)}>
                취소
              </button>
              <button className="d-danger" type="button" onClick={() => void remove(confirmRemove)}>
                내보내기
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
