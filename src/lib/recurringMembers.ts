/**
 * 재무결산 초대 — 가계부와 따로 관리하는 멤버십 (`recurring_members` 표,
 * supabase/recurring_members.sql). 여기서 초대해도 가계부 멤버십에는 영향이 없다.
 * 표가 아직 없으면(SQL 미실행) 빈 목록으로 두고, 초대할 때 안내 문구를 돌려준다.
 */

import { supabase } from './supabase';

export interface RecurringMember {
  ledgerId: string;
  email: string;
  displayName: string;
  role: 'owner' | 'editor' | 'viewer';
  spaceName: string;
}

const TABLE = 'recurring_members';
const COLUMNS = 'ledger_id,email,display_name,role,space_name,created_at';

type Row = {
  ledger_id: string;
  email: string;
  display_name: string | null;
  role: string | null;
  space_name: string | null;
  created_at: string | null;
};

/* 사람 순서를 고정한다 — 주인장 먼저, 그다음 초대된 순서(created_at), 같으면 이메일.
   순서 지정 없이 DB 행을 그대로 쓰면 화면에 들어간 뒤 사람 핀 순서가 뒤집혀 보인다. */
const sortMembers = (rows: Row[]): Row[] =>
  [...rows].sort((a, b) => {
    const ownerRank = (row: Row) => (row.role === 'owner' ? 0 : 1);
    if (ownerRank(a) !== ownerRank(b)) return ownerRank(a) - ownerRank(b);
    const byCreated = (a.created_at ?? '').localeCompare(b.created_at ?? '');
    if (byCreated !== 0) return byCreated;
    return a.email.localeCompare(b.email);
  });

const toMember = (row: Row): RecurringMember => ({
  ledgerId: row.ledger_id,
  email: row.email,
  displayName: row.display_name?.trim() || row.email.split('@')[0],
  role: row.role === 'owner' || row.role === 'viewer' ? row.role : 'editor',
  spaceName: row.space_name?.trim() ?? '',
});

/** 내가 재무결산 멤버로 들어가 있는 공간들 (초대받은 곳 찾기) */
export async function fetchMyRecurringSpaces(email: string): Promise<RecurringMember[]> {
  const address = email.trim().toLowerCase();
  if (!address) return [];
  const { data, error } = await supabase.from(TABLE).select(COLUMNS).eq('email', address);
  if (error || !Array.isArray(data)) return [];
  return (data as Row[]).map(toMember);
}

/** 한 재무결산 공간의 멤버 목록 */
export async function fetchRecurringMembers(spaceId: string): Promise<RecurringMember[]> {
  const { data, error } = await supabase.from(TABLE).select(COLUMNS).eq('ledger_id', spaceId);
  if (error) throw new Error(error.message);
  return sortMembers(Array.isArray(data) ? (data as Row[]) : []).map(toMember);
}

/** 초대 한 건 넣기 (주인장 자기 행을 처음 넣을 때도 쓴다) */
export async function addRecurringMember(
  spaceId: string,
  email: string,
  displayName: string,
  role: 'owner' | 'editor' | 'viewer',
  spaceName: string,
): Promise<void> {
  const { error } = await supabase.from(TABLE).insert({
    ledger_id: spaceId,
    email: email.trim().toLowerCase(),
    display_name: displayName.trim().slice(0, 20),
    role,
    space_name: spaceName.trim().slice(0, 40),
  });
  if (error) throw new Error(error.message);
}

export async function updateRecurringMemberRole(
  spaceId: string,
  email: string,
  role: 'editor' | 'viewer',
): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .update({ role })
    .eq('ledger_id', spaceId)
    .eq('email', email.trim().toLowerCase());
  if (error) throw new Error(error.message);
}

export async function removeRecurringMember(spaceId: string, email: string): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq('ledger_id', spaceId)
    .eq('email', email.trim().toLowerCase());
  if (error) throw new Error(error.message);
}
