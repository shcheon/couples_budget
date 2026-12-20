-- 새 가계부 만들기가 DB 정책(RLS)에 막힐 때 실행하는 보강 SQL (v1.19.8)
-- Supabase 대시보드 → SQL Editor 에 붙여 넣고 한 번 실행하세요. 여러 번 실행해도 안전합니다.
--
-- v1.19.3 SQL(ledgers insert·delete 정책)만으로 안 됐던 경우까지 덮습니다.
-- 1) 로그인 이메일 판별: 토큰의 email 값이 비어 있어도 계정 표에서 이메일을 찾습니다.
-- 2) 멤버·주인 판별 함수를 그 이메일 기준으로 다시 만듭니다.
-- 3) ledgers 읽기·만들기·고치기·지우기, ledger_members 읽기·넣기 정책을 다시 만듭니다.
--    특히 주인 멤버 넣기는 "내가 만든 가계부에 나를 owner 로 넣기"를 따로 허용합니다.

-- 로그인한 계정의 이메일 (토큰에 없으면 계정 표에서)
create or replace function public.current_user_email()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select lower(coalesce(
    nullif(auth.jwt() ->> 'email', ''),
    (select u.email from auth.users u where u.id = auth.uid()),
    ''
  ));
$$;

create or replace function public.is_ledger_member(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.ledger_members
    where ledger_id = target_id
      and lower(email) = public.current_user_email()
  );
$$;

create or replace function public.is_ledger_owner(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.ledgers
    where id = target_id
      and lower(owner_email) = public.current_user_email()
  );
$$;

create or replace function public.ledger_role(target_id uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select role from public.ledger_members
  where ledger_id = target_id
    and lower(email) = public.current_user_email()
  limit 1;
$$;

create or replace function public.can_view_ledger(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.is_ledger_member(target_id) or public.is_ledger_owner(target_id);
$$;

create or replace function public.can_edit_ledger(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.is_ledger_owner(target_id)
      or public.ledger_role(target_id) in ('owner', 'editor');
$$;

grant execute on function public.current_user_email() to authenticated;
grant execute on function public.is_ledger_member(uuid) to authenticated;
grant execute on function public.is_ledger_owner(uuid) to authenticated;
grant execute on function public.ledger_role(uuid) to authenticated;
grant execute on function public.can_view_ledger(uuid) to authenticated;
grant execute on function public.can_edit_ledger(uuid) to authenticated;

alter table public.ledgers enable row level security;
alter table public.ledger_members enable row level security;

drop policy if exists "member_ledgers_select" on public.ledgers;
create policy "member_ledgers_select" on public.ledgers
  for select using (public.can_view_ledger(id));

drop policy if exists "member_ledgers_insert" on public.ledgers;
create policy "member_ledgers_insert" on public.ledgers
  for insert with check (lower(owner_email) = public.current_user_email());

drop policy if exists "member_ledgers_update" on public.ledgers;
create policy "member_ledgers_update" on public.ledgers
  for update using (public.can_edit_ledger(id))
  with check (public.can_edit_ledger(id));

drop policy if exists "member_ledgers_delete" on public.ledgers;
create policy "member_ledgers_delete" on public.ledgers
  for delete using (lower(owner_email) = public.current_user_email());

drop policy if exists "read_members" on public.ledger_members;
create policy "read_members" on public.ledger_members
  for select using (public.can_view_ledger(ledger_id));

-- 멤버 넣기: 이미 볼 수 있는 가계부(초대) 또는 내가 만든 가계부에 나를 owner 로 넣기
drop policy if exists "insert_members" on public.ledger_members;
create policy "insert_members" on public.ledger_members
  for insert with check (
    public.can_view_ledger(ledger_id)
    or (
      lower(email) = public.current_user_email()
      and public.is_ledger_owner(ledger_id)
    )
  );
