import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { findUserByEmail, type ProfileHit } from '../lib/supabase';
import useUserSearch from '../lib/useUserSearch';
import { IconCheck, IconClose } from './Icons';
import { initialOf, personTone, shortEmail } from '../lib/people';
import { roleLabel, roleOf } from '../lib/roles';
import type { MemberRole, MemberRoleStored } from '../types';
import { useI18n } from '../lib/i18n';

/** 초대 팝업이 보여 주는 사람 한 명 — 가계부 멤버·여행 함께 보는 사람 공용 모양 */
export interface InviteMember {
  id: string;
  email: string;
  displayName: string;
  role: MemberRoleStored;
}

interface InviteDialogProps {
  /** 팝업 제목 — 가계부는 `함께 쓰는 사람`, 여행은 `여행 함께 보기` */
  title?: string;
  /** 어디에 초대하는지 — 가계부 이름이나 여행 이름 */
  contextName: string;
  /** 지금 함께 있는 사람 목록 */
  members: readonly InviteMember[];
  /** 사람을 부르는 말 — `함께 쓰는 사람` / `함께 보는 사람` */
  memberNoun?: string;
  /** 제목 아래 한 줄 설명. 없으면 contextName 으로 만든다 */
  description?: string;
  /** 초대 버튼 아래 안내. 없으면 가계부 문구 */
  note?: string;
  /** 폼 아래에 더 붙일 것 (여행 초대 링크 복사 등) */
  footer?: ReactNode;
  /** 내 역할 (owner 만 권한 바꾸기·내보내기 가능) */
  myRole: MemberRole | null;
  myEmail: string;
  onClose: () => void;
  onInvite: (email: string, displayName: string, role: 'editor' | 'viewer') => Promise<string | null>;
  onChangeRole: (member: InviteMember, role: 'editor' | 'viewer') => Promise<string | null>;
  onRemove: (member: InviteMember) => Promise<string | null>;
}

/**
 * `초대` 버튼이 여는 팝업 — 가계부와 여행계획이 같은 모양을 쓴다.
 * 1) 이메일을 적으면 가입한 사람 후보가 뜨고, 이름은 가입 정보(profiles)에서 가져온다
 *    (못 찾으면 이메일 앞부분을 이름으로 쓴다 — 부를 이름 입력란은 없다)
 * 2) 권한(쓰기 가능 / 읽기 전용)을 골라 초대하며
 * 3) 아래에 지금 함께 있는 사람과 그 권한을 보여 준다(주인장은 바꾸고 내보낼 수 있다).
 */
export default function InviteDialog({
  title,
  contextName,
  members,
  memberNoun,
  description: _description,
  note: _note,
  footer,
  myRole,
  myEmail,
  onClose,
  onInvite,
  onChangeRole,
  onRemove,
}: InviteDialogProps) {
  const { t } = useI18n();
  const dialogTitle = title ? t(title) : t('함께 쓰는 사람');
  const noun = memberNoun ? t(memberNoun) : t('함께 쓰는 사람');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [lookup, setLookup] = useState<ProfileHit | null>(null);
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<InviteMember | null>(null);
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
    setLookup((current) =>
      current && current.email.toLowerCase() === address ? current : null,
    );
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return;
    let alive = true;
    setLooking(true);
    const timer = window.setTimeout(() => {
      void findUserByEmail(address).then((hit) => {
        if (!alive) return;
        setLookup(hit);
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError(t('초대할 이메일 주소를 다시 확인해 주세요.'));
      return;
    }
    if (already) {
      setError(t('이미 {noun}인 주소예요.', { noun }));
      return;
    }
    setBusy(true);
    setError(null);
    // 이름은 가입 정보에서 — 아직 조회가 안 끝났으면 지금 한 번 더 찾고, 없으면 이메일 앞부분
    let hit = lookup && lookup.email.toLowerCase() === address ? lookup : null;
    if (!hit) {
      try {
        hit = await findUserByEmail(address);
      } catch {
        hit = null;
      }
    }
    const who = hit?.display_name?.trim() || address.split('@')[0];
    const failure = await onInvite(address, who, role);
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    setDone(t('{who} 님을 {role}으로 초대했어요.', { who, role: role === 'viewer' ? t('읽기 전용') : t('쓰기 가능') }));
    setEmail('');
    setLookup(null);
  };

  const changeRole = async (member: InviteMember, next: 'editor' | 'viewer') => {
    if (rowBusy) return;
    setRowBusy(member.id);
    const failure = await onChangeRole(member, next);
    setRowBusy(null);
    if (failure) setError(failure);
  };

  const remove = async (member: InviteMember) => {
    if (rowBusy) return;
    setRowBusy(member.id);
    const failure = await onRemove(member);
    setRowBusy(null);
    setConfirmRemove(null);
    if (failure) setError(failure);
  };

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={onClose} />
      <div className="dialog invite-dialog" role="dialog" aria-modal="true" aria-labelledby="inviteTitle">
        <div className="invite-head">
          <span className="invite-head-txt">
            <h3 id="inviteTitle">{dialogTitle}</h3>
            {contextName ? <i>{contextName}</i> : null}
          </span>
          <button className="icon-btn" type="button" aria-label={t('닫기')} onClick={onClose}>
            <IconClose />
          </button>
        </div>

        <form className="invite-form" onSubmit={submit}>
          <span className="invite-email-wrap">
          <input
            autoFocus
            id="inviteEmail"
            className="dr-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t('초대할 이메일 주소')}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError(null);
              setDone(null);
            }}
          />
          {email ? (
            <button
              className="invite-email-clear"
              type="button"
              aria-label={t('지우기')}
              onClick={() => { setEmail(''); setLookup(null); setError(null); }}
            >
              <IconClose />
            </button>
          ) : null}
          </span>
          {showSuggestions ? (
            <ul className="user-suggest" aria-label={t('가입한 사람 후보')}>
              {suggestions.map((hit) => (
                <li key={hit.email}>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(hit.email);
                      setLookup(hit);
                      setError(null);
                    }}
                  >
                    <span className={`av av-${personTone(hit.display_name || hit.email)}`} aria-hidden="true">
                      {initialOf(hit.display_name || hit.email)}
                    </span>
                    <span className="im-txt">
                      <b>{hit.display_name || hit.email}</b>
                      <i>{hit.email}</i>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {!looking && lookup ? (
            <p className="invite-lookup is-found">
              <IconCheck className="lookup-ico" /> {t('가입한 사용자')} <b>{lookup.display_name || lookup.email}</b>
            </p>
          ) : null}
          {already ? <p className="invite-lookup is-warn">{t('이미 {noun}인 주소예요.', { noun })}</p> : null}

          <div className="invite-roles" role="group" aria-label={t('권한')}>
            <button
              className={role === 'editor' ? 'role-chip is-on' : 'role-chip'}
              type="button"
              aria-pressed={role === 'editor'}
              onClick={() => setRole('editor')}
            >
              <b>{t('쓰기 가능')}</b>
              <i>{t('같이 보고 고칠 수 있어요')}</i>
            </button>
            <button
              className={role === 'viewer' ? 'role-chip is-on' : 'role-chip'}
              type="button"
              aria-pressed={role === 'viewer'}
              onClick={() => setRole('viewer')}
            >
              <b>{t('읽기 전용')}</b>
              <i>{t('보기만 할 수 있어요')}</i>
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
            <button className="dr-save" type="submit" disabled={busy || already || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}>
              {busy ? t('초대하는 중…') : t('초대하기')}
            </button>
          </div>
          {footer}
        </form>

        <div className="invite-members">
          <div className="invite-members-head">
            <b>
              {t('{noun} {n}명', { noun, n: members.length })}
            </b>
          </div>
          <ul>
            {members.map((member) => {
              const memberRole = roleOf(member.role);
              const mine = member.email.trim().toLowerCase() === myEmail.trim().toLowerCase();
              return (
                <li className="invite-member" key={member.id}>
                  <span className={`av av-${personTone(member.displayName)}`} aria-hidden="true">
                    {initialOf(member.displayName)}
                  </span>
                  <span className="im-txt">
                    <b>
                      {member.displayName}
                      {mine ? t(' (나)') : ''}
                    </b>
                    <i>{shortEmail(member.email)}</i>
                  </span>
                  {isOwner && memberRole !== 'owner' ? (
                    <span className="im-actions">
                      <select
                        className="im-select"
                        aria-label={t('{name} 님 권한', { name: member.displayName })}
                        value={memberRole}
                        disabled={rowBusy === member.id}
                        onChange={(event) => void changeRole(member, event.target.value as 'editor' | 'viewer')}
                      >
                        <option value="editor">{t('쓰기 가능')}</option>
                        <option value="viewer">{t('읽기 전용')}</option>
                      </select>
                      <button
                        className="im-remove"
                        type="button"
                        disabled={rowBusy === member.id}
                        onClick={() => setConfirmRemove(member)}
                      >
                        {t('내보내기')}
                      </button>
                    </span>
                  ) : (
                    <span className={`im-role is-${memberRole}`}>{roleLabel(memberRole)}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {confirmRemove ? (
          <div className="invite-confirm" role="alertdialog" aria-label={t('내보내기 확인')}>
            <p>
              {t('{name} 님을 {noun}에서 내보낼까요? 그 사람의 기록은 그대로 남아요.', {
                name: confirmRemove.displayName,
                noun,
              })}
            </p>
            <div className="dialog-actions">
              <button className="d-ghost" type="button" onClick={() => setConfirmRemove(null)}>
                {t('취소')}
              </button>
              <button className="d-danger" type="button" onClick={() => void remove(confirmRemove)}>
                {t('내보내기')}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
