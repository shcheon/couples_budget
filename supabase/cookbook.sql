-- ============================================================================
-- 쿡북 — 해먹은 요리 기록 + 초대 멤버 (v1.19.58)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists).
--
-- 실행 전에도 앱은 기기 저장(localStorage)으로 동작하고, 이 표가 생기면
-- 처음 열 때 기기에 있던 기록을 이 표에 올려 함께 맞춥니다.
-- 쿡북 데이터(cookbook_entries)는 가계부 id 를 공간 id 로 쓰되,
-- 볼 수 있는 사람은 가계부 멤버와 별개로 cookbook_members 로도 정합니다.
-- 여기서 초대해도 가계부·재무결산 멤버십에는 영향이 없습니다.
-- 사진 업로드 저장소는 아직 정하지 않아 photo_url 칸만 둡니다.
-- ============================================================================

-- 로그인한 계정의 이메일 (토큰에 없으면 계정 표에서) — 전제 함수까지 함께 둔다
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

-- 쿡북 초대 멤버 (가계부·재무결산과 별개)
create table if not exists public.cookbook_members (
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  space_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (ledger_id, email)
);

create index if not exists cookbook_members_email_idx
  on public.cookbook_members (lower(email));

create or replace function public.cookbook_role(target_id uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select role from public.cookbook_members
  where ledger_id = target_id
    and lower(email) = public.current_user_email()
  limit 1;
$$;

create or replace function public.can_view_cookbook(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.can_view_ledger(target_id)
      or public.cookbook_role(target_id) is not null;
$$;

create or replace function public.can_edit_cookbook(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.can_edit_ledger(target_id)
      or public.cookbook_role(target_id) in ('owner', 'editor');
$$;

grant execute on function public.cookbook_role(uuid) to authenticated;
grant execute on function public.can_view_cookbook(uuid) to authenticated;
grant execute on function public.can_edit_cookbook(uuid) to authenticated;

alter table public.cookbook_members enable row level security;

drop policy if exists "cookbook_members_read" on public.cookbook_members;
create policy "cookbook_members_read" on public.cookbook_members
  for select using (public.can_view_cookbook(ledger_id));

-- 초대(넣기)는 가계부 주인장이거나 쿡북 주인장만.
-- 가계부 주인장이 자기 자신을 owner 로 처음 넣는 것도 여기서 허용됩니다.
drop policy if exists "cookbook_members_insert" on public.cookbook_members;
create policy "cookbook_members_insert" on public.cookbook_members
  for insert with check (
    public.is_ledger_owner(ledger_id)
    or public.cookbook_role(ledger_id) = 'owner'
  );

drop policy if exists "cookbook_members_update" on public.cookbook_members;
create policy "cookbook_members_update" on public.cookbook_members
  for update using (
    public.is_ledger_owner(ledger_id)
    or public.cookbook_role(ledger_id) = 'owner'
  )
  with check (
    public.is_ledger_owner(ledger_id)
    or public.cookbook_role(ledger_id) = 'owner'
  );

drop policy if exists "cookbook_members_delete" on public.cookbook_members;
create policy "cookbook_members_delete" on public.cookbook_members
  for delete using (
    public.is_ledger_owner(ledger_id)
    or public.cookbook_role(ledger_id) = 'owner'
    or lower(email) = public.current_user_email()
  );

-- 해먹은 요리 기록
create table if not exists public.cookbook_entries (
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  id text not null,
  date date,
  title text not null default '',
  -- 재료·조리법은 한 줄에 하나씩
  ingredients text not null default '',
  steps text not null default '',
  memo text not null default '',
  rating integer not null default 0 check (rating >= 0 and rating <= 5),
  cook_name text not null default '',
  -- 사진 주소 (업로드 저장소는 아직 미결정)
  photo_url text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (ledger_id, id)
);

create index if not exists cookbook_entries_ledger_idx
  on public.cookbook_entries (ledger_id, date desc);

alter table public.cookbook_entries enable row level security;

drop policy if exists "cookbook_entries_read" on public.cookbook_entries;
create policy "cookbook_entries_read" on public.cookbook_entries
  for select using (public.can_view_cookbook(ledger_id));

drop policy if exists "cookbook_entries_insert" on public.cookbook_entries;
create policy "cookbook_entries_insert" on public.cookbook_entries
  for insert with check (public.can_edit_cookbook(ledger_id));

drop policy if exists "cookbook_entries_update" on public.cookbook_entries;
create policy "cookbook_entries_update" on public.cookbook_entries
  for update using (public.can_edit_cookbook(ledger_id))
  with check (public.can_edit_cookbook(ledger_id));

drop policy if exists "cookbook_entries_delete" on public.cookbook_entries;
create policy "cookbook_entries_delete" on public.cookbook_entries
  for delete using (public.can_edit_cookbook(ledger_id));

-- 도전 — 해먹고 싶은 요리 (v1.19.60)
create table if not exists public.cookbook_challenges (
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  id text not null,
  title text not null default '',
  ingredients text not null default '',
  steps text not null default '',
  memo text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (ledger_id, id)
);

create index if not exists cookbook_challenges_ledger_idx
  on public.cookbook_challenges (ledger_id, updated_at desc);

alter table public.cookbook_challenges enable row level security;

drop policy if exists "cookbook_challenges_read" on public.cookbook_challenges;
create policy "cookbook_challenges_read" on public.cookbook_challenges
  for select using (public.can_view_cookbook(ledger_id));

drop policy if exists "cookbook_challenges_insert" on public.cookbook_challenges;
create policy "cookbook_challenges_insert" on public.cookbook_challenges
  for insert with check (public.can_edit_cookbook(ledger_id));

drop policy if exists "cookbook_challenges_update" on public.cookbook_challenges;
create policy "cookbook_challenges_update" on public.cookbook_challenges
  for update using (public.can_edit_cookbook(ledger_id))
  with check (public.can_edit_cookbook(ledger_id));

drop policy if exists "cookbook_challenges_delete" on public.cookbook_challenges;
create policy "cookbook_challenges_delete" on public.cookbook_challenges
  for delete using (public.can_edit_cookbook(ledger_id));
