-- ============================================================================
-- 쿡북 — 해먹은 요리 기록 + 초대 멤버 + 기록 사진 (v1.19.58, 사진 v1.19.65)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists).
--
-- 실행 전에도 앱은 기기 저장(localStorage)으로 동작하고, 이 표가 생기면
-- 처음 열 때 기기에 있던 기록을 이 표에 올려 함께 맞춥니다.
-- 쿡북 데이터(cookbook_entries)는 가계부 id 를 공간 id 로 쓰되,
-- 볼 수 있는 사람은 가계부 멤버와 별개로 cookbook_members 로도 정합니다.
-- 여기서 초대해도 가계부·재무결산 멤버십에는 영향이 없습니다.
-- 기록 사진은 비공개 버킷 cookbook-photos 에 들어가고, cookbook_photos 표가
-- 어느 쿡북 공간·기록 사진인지 들고 있습니다. cookbook_entries.photo_url 에는
-- `local:<id>`(이 기기에만 있는 사진) 또는 버킷 경로(`<사진id>.jpg`)가 들어갑니다.
-- 사진 표·버킷이 생기기 전에는 사진이 이 기기(IndexedDB)에만 저장되고,
-- 실행 후 처음 열 때 기기 사진이 버킷으로 올라가 함께 보는 사람과 공유됩니다.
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
  -- AI 요리팁 — 한 줄에 하나 (v2.0.1)
  ai_tips text not null default '',
  -- 피드 공유 — 공유하기를 누른 기록만 다른 사람 피드에 보인다 (v2.0.25)
  shared boolean not null default false,
  rating integer not null default 0 check (rating >= 0 and rating <= 5),
  cook_name text not null default '',
  -- 사진 참조: local:<id>(이 기기) 또는 cookbook-photos 버킷 경로
  photo_url text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (ledger_id, id)
);

create index if not exists cookbook_entries_ledger_idx
  on public.cookbook_entries (ledger_id, date desc);

-- 이미 표가 있는 경우에도 AI 요리팁 칸을 더한다 (다시 실행해도 안전)
alter table public.cookbook_entries
  add column if not exists ai_tips text not null default '';

-- 이미 표가 있는 경우에도 피드 공유 칸을 더한다 (다시 실행해도 안전)
alter table public.cookbook_entries
  add column if not exists shared boolean not null default false;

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
  -- 도전 사진 참조 (`local:<id>` 또는 cookbook-photos 버킷 경로) — 기록과 같은 방식 (v1.19.85)
  photo_url text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (ledger_id, id)
);

-- 이미 표가 있는 경우에도 사진 칸을 더한다 (다시 실행해도 안전)
alter table public.cookbook_challenges
  add column if not exists photo_url text not null default '';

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

-- ----------------------------------------------------------------------------
-- 기록 사진 — 비공개 버킷 + 사진 메타데이터 표 (v1.19.65)
-- 보기: 쿡북 멤버 누구나 / 올리기·지우기: owner·editor 만
-- (can_view_cookbook · can_edit_cookbook 을 그대로 씁니다).
-- entry_id 에 외래키를 걸지 않는 이유: 기록이 아직 DB에 올라가기 전에도
-- 사진을 먼저 올릴 수 있어야 하고, 기록 삭제 시 사진 정리는 앱이 합니다.
-- ----------------------------------------------------------------------------
create table if not exists public.cookbook_photos (
  id text primary key,
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  entry_id text not null,
  -- 버킷 안 경로 (`<사진id>.jpg`)
  storage_path text not null unique,
  created_by text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists cookbook_photos_ledger_idx
  on public.cookbook_photos (ledger_id, entry_id);

alter table public.cookbook_photos enable row level security;

drop policy if exists "cookbook_photos_read" on public.cookbook_photos;
create policy "cookbook_photos_read" on public.cookbook_photos
  for select using (public.can_view_cookbook(ledger_id));

drop policy if exists "cookbook_photos_insert" on public.cookbook_photos;
create policy "cookbook_photos_insert" on public.cookbook_photos
  for insert with check (public.can_edit_cookbook(ledger_id));

drop policy if exists "cookbook_photos_update" on public.cookbook_photos;
create policy "cookbook_photos_update" on public.cookbook_photos
  for update using (public.can_edit_cookbook(ledger_id))
  with check (public.can_edit_cookbook(ledger_id));

drop policy if exists "cookbook_photos_delete" on public.cookbook_photos;
create policy "cookbook_photos_delete" on public.cookbook_photos
  for delete using (public.can_edit_cookbook(ledger_id));

-- 비공개 버킷 (앱이 올리기 전에 1200px JPEG 로 줄이므로 10MB 면 충분)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cookbook-photos', 'cookbook-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 버킷 파일 권한 — 메타데이터 행이 가리키는 쿡북 공간의 멤버만
-- (앱은 행을 먼저 넣고 파일을 올립니다)
drop policy if exists "cookbook_photos_files_read" on storage.objects;
create policy "cookbook_photos_files_read" on storage.objects
  for select using (
    bucket_id = 'cookbook-photos'
    and exists (
      select 1 from public.cookbook_photos p
      where p.storage_path = name
        and public.can_view_cookbook(p.ledger_id)
    )
  );

drop policy if exists "cookbook_photos_files_insert" on storage.objects;
create policy "cookbook_photos_files_insert" on storage.objects
  for insert with check (
    bucket_id = 'cookbook-photos'
    and exists (
      select 1 from public.cookbook_photos p
      where p.storage_path = name
        and public.can_edit_cookbook(p.ledger_id)
    )
  );

drop policy if exists "cookbook_photos_files_update" on storage.objects;
create policy "cookbook_photos_files_update" on storage.objects
  for update using (
    bucket_id = 'cookbook-photos'
    and exists (
      select 1 from public.cookbook_photos p
      where p.storage_path = name
        and public.can_edit_cookbook(p.ledger_id)
    )
  )
  with check (
    bucket_id = 'cookbook-photos'
    and exists (
      select 1 from public.cookbook_photos p
      where p.storage_path = name
        and public.can_edit_cookbook(p.ledger_id)
    )
  );

drop policy if exists "cookbook_photos_files_delete" on storage.objects;
create policy "cookbook_photos_files_delete" on storage.objects
  for delete using (
    bucket_id = 'cookbook-photos'
    and exists (
      select 1 from public.cookbook_photos p
      where p.storage_path = name
        and public.can_edit_cookbook(p.ledger_id)
    )
  );
