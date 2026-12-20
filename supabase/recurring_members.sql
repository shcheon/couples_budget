-- ============================================================================
-- 재무결산 초대 — 가계부와 따로 관리하는 멤버십 (v1.19.15)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists).
--
-- 재무결산 데이터(recurring_items)는 지금처럼 가계부 id 를 공간 id 로 쓰되,
-- 볼 수 있는 사람은 가계부 멤버와 별개로 recurring_members 로도 정합니다.
-- 여기서 초대해도 가계부 멤버십(ledger_members)에는 영향이 없습니다.
-- ============================================================================

create table if not exists public.recurring_members (
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  -- 초대받은 사람이 목록에서 알아볼 공간 이름 (예: '우리집 재무결산')
  space_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (ledger_id, email)
);

create index if not exists recurring_members_email_idx
  on public.recurring_members (lower(email));

-- 재무결산 멤버인지 / 쓸 수 있는지 (가계부 멤버십과 별개)
create or replace function public.recurring_role(target_id uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select role from public.recurring_members
  where ledger_id = target_id
    and lower(email) = public.current_user_email()
  limit 1;
$$;

create or replace function public.can_view_recurring(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.can_view_ledger(target_id)
      or public.recurring_role(target_id) is not null;
$$;

create or replace function public.can_edit_recurring(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.can_edit_ledger(target_id)
      or public.recurring_role(target_id) in ('owner', 'editor');
$$;

grant execute on function public.recurring_role(uuid) to authenticated;
grant execute on function public.can_view_recurring(uuid) to authenticated;
grant execute on function public.can_edit_recurring(uuid) to authenticated;

alter table public.recurring_members enable row level security;

-- 멤버 목록은 그 재무결산을 볼 수 있는 사람만
drop policy if exists "recurring_members_read" on public.recurring_members;
create policy "recurring_members_read" on public.recurring_members
  for select using (public.can_view_recurring(ledger_id));

-- 초대(넣기)는 가계부 주인장이거나 재무결산 주인장만.
-- 가계부 주인장이 자기 자신을 owner 로 처음 넣는 것도 여기서 허용됩니다.
drop policy if exists "recurring_members_insert" on public.recurring_members;
create policy "recurring_members_insert" on public.recurring_members
  for insert with check (
    public.is_ledger_owner(ledger_id)
    or public.recurring_role(ledger_id) = 'owner'
  );

-- 권한 바꾸기·내보내기도 주인장만
drop policy if exists "recurring_members_update" on public.recurring_members;
create policy "recurring_members_update" on public.recurring_members
  for update using (
    public.is_ledger_owner(ledger_id)
    or public.recurring_role(ledger_id) = 'owner'
  )
  with check (
    public.is_ledger_owner(ledger_id)
    or public.recurring_role(ledger_id) = 'owner'
  );

drop policy if exists "recurring_members_delete" on public.recurring_members;
create policy "recurring_members_delete" on public.recurring_members
  for delete using (
    public.is_ledger_owner(ledger_id)
    or public.recurring_role(ledger_id) = 'owner'
    or lower(email) = public.current_user_email()
  );

-- 재무결산 항목 정책도 재무결산 멤버를 함께 보게 바꾼다
-- (가계부 멤버는 지금까지처럼 그대로 볼 수 있다)
drop policy if exists "recurring_items_read" on public.recurring_items;
create policy "recurring_items_read" on public.recurring_items
  for select using (public.can_view_recurring(ledger_id));

drop policy if exists "recurring_items_insert" on public.recurring_items;
create policy "recurring_items_insert" on public.recurring_items
  for insert with check (public.can_edit_recurring(ledger_id));

drop policy if exists "recurring_items_update" on public.recurring_items;
create policy "recurring_items_update" on public.recurring_items
  for update using (public.can_edit_recurring(ledger_id))
  with check (public.can_edit_recurring(ledger_id));

drop policy if exists "recurring_items_delete" on public.recurring_items;
create policy "recurring_items_delete" on public.recurring_items
  for delete using (public.can_edit_recurring(ledger_id));
