/**
 * 가계부 역할(owner / editor / viewer)을 화면에 쓰는 말로 바꾼다.
 *
 * 예전 표에는 함께 쓰는 사람이 모두 'member' 로 들어 있어서, 읽을 때는
 * 'member' 를 editor 로 본다. DB 의 check 제약이 아직 예전 그대로여도
 * (editor/viewer 를 받지 않아도) 앱이 죽지 않게 하는 장치이기도 하다.
 */

import type { LedgerMember, MemberRole, MemberRoleStored } from '../types';
import { tr } from './i18n';

export function roleOf(role: MemberRoleStored | string | null | undefined): MemberRole {
  if (role === 'owner') return 'owner';
  if (role === 'viewer') return 'viewer';
  return 'editor';
}

/** 화면에 보이는 짧은 이름 */
export function roleLabel(role: MemberRole): string {
  if (role === 'owner') return tr('만든 사람');
  if (role === 'viewer') return tr('읽기 전용');
  return tr('쓰기 가능');
}

/** 할 수 있는 일을 한 줄로 */
export function roleHelp(role: MemberRole): string {
  if (role === 'owner') return tr('내역·일정·초대·멤버 권한·CSV 내보내기');
  if (role === 'viewer') return tr('보기만 (내역·일정 고치기 없음)');
  return tr('내역·일정 넣고 고치기');
}

/** 쓰기(내역·일정)를 할 수 있는 역할인지 */
export function canWriteRole(role: MemberRole | null): boolean {
  return role !== 'viewer';
}

/** 이 가계부에서 내 역할. 멤버 줄이 없으면 만든 사람인지만 본다. */
export function myRoleIn(
  members: readonly LedgerMember[],
  ledgerOwnerEmail: string | null | undefined,
  email: string,
): MemberRole | null {
  const lower = email.trim().toLowerCase();
  if (!lower) return null;
  const found = members.find((member) => member.email.trim().toLowerCase() === lower);
  if (found) return roleOf(found.role);
  if (ledgerOwnerEmail && ledgerOwnerEmail.trim().toLowerCase() === lower) return 'owner';
  return null;
}
