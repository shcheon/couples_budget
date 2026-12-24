-- ============================================================================
-- 리치봉봉 아직 안 돌린 SQL 한 번에 (v1.19.66 기준)
--
-- Supabase 대시보드 -> SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번만 실행하세요.
-- 포함: 쿡북(기록·도전·초대·기록 사진) + 여행 사진 + 일정 알림 시각 설정 칸
--       + 일정 푸시 중복 방지 로그 표.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists / on conflict).
--
-- 이 파일로 안 되는 것 두 가지 (SQL 이 아니라서):
--  1) Edge Function push-on-budget-entry 를 최신 push-notify/index.ts 로 재배포
--  2) 맨 아래 주석 블록의 cron 등록 — <SERVICE_ROLE_KEY> 를 실제 키로 바꾸고
--     주석을 풀어 그 블록만 따로 실행 (키는 채팅에 붙여넣지 마세요)
-- ============================================================================

-- ============================================================================
-- 리치봉봉 쿡북 + 여행 사진 — 한 번에 실행하는 SQL (v1.19.65)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번만 실행하세요.
-- 쿡북(기록·도전·초대 멤버·기록 사진)과 여행 사진 표·버킷이 한 번에 준비됩니다.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists / on conflict).
--
-- 실행 전에도 앱은 기기 저장으로 동작합니다. 실행 후 처음 열면 기기에 있던
-- 쿡북 기록·사진과 여행 사진이 자동으로 올라가 함께 보는 사람과 공유됩니다.
-- ============================================================================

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

-- ============================================================================
-- 여행 사진 — 비공개 버킷 + 사진 메타데이터 표 (v1.19.63)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists / on conflict).
--
-- 실행 전에도 앱은 사진을 이 기기(IndexedDB)에만 저장해 보여 주고,
-- 이 파일이 실행되면 기기에 있던 사진이 다음 진입 때 버킷으로 올라가
-- 함께 보는 사람과 공유됩니다.
--
-- 구조
--   - 파일은 비공개 버킷 trip-photos 에 `<사진id>.jpg` 로 들어갑니다.
--     공개 주소가 없고, 앱은 서명 URL(1시간)로만 보여 줍니다.
--   - 어느 여행 사진인지는 trip_photos 표가 들고 있습니다.
--   - 보기: 그 여행 멤버 누구나 / 올리기·지우기: owner·editor 만
--     (여행 권한 함수 can_view_trip · can_edit_trip 을 그대로 씁니다).
--   - 전제 표(trips · trip_members)와 권한 함수도 함께 둡니다.
--     travel_plan.sql 을 이미 실행했다면 있는 것은 그대로 둡니다.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) 전제 표 — 여행·여행 멤버 (travel_plan.sql 과 같은 모양, 있으면 그대로)
-- ----------------------------------------------------------------------------
create table if not exists public.trips (
  id text primary key,
  owner_email text not null,
  name text not null,
  start_date date not null,
  end_date date not null,
  route text not null default '',
  color text not null default 'orange'
    check (color in ('orange', 'teal', 'blue', 'purple', 'pink', 'green', 'navy', 'brown')),
  emoji text not null default '',
  overview text not null default '' check (char_length(overview) <= 500),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id text not null,
  email text not null,
  display_name text not null default '',
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  invited_by text,
  created_at timestamptz not null default now(),
  unique (trip_id, email)
);
create index if not exists trip_members_trip_idx on public.trip_members (trip_id);
create index if not exists trip_members_email_idx on public.trip_members (lower(email));

-- ----------------------------------------------------------------------------
-- 2) 여행 권한 판별 함수 (travel_plan.sql 과 같은 정의)
-- ----------------------------------------------------------------------------
create or replace function public.trip_role(target_trip text)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select m.role
  from public.trip_members m
  where m.trip_id = target_trip
    and lower(m.email) = public.current_user_email()
  limit 1;
$$;

create or replace function public.is_trip_owner(target_trip text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.trips t
    where t.id = target_trip
      and lower(t.owner_email) = public.current_user_email()
  ) or public.trip_role(target_trip) = 'owner';
$$;

create or replace function public.can_view_trip(target_trip text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.is_trip_owner(target_trip) or public.trip_role(target_trip) is not null;
$$;

create or replace function public.can_edit_trip(target_trip text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.is_trip_owner(target_trip)
      or public.trip_role(target_trip) in ('owner', 'editor');
$$;

grant execute on function public.trip_role(text) to authenticated;
grant execute on function public.is_trip_owner(text) to authenticated;
grant execute on function public.can_view_trip(text) to authenticated;
grant execute on function public.can_edit_trip(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 3) 사진 메타데이터 표
-- ----------------------------------------------------------------------------
create table if not exists public.trip_photos (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  -- 버킷 안 경로 (`<사진id>.jpg`)
  storage_path text not null unique,
  sort_order double precision not null default 0,
  created_by text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists trip_photos_trip_idx
  on public.trip_photos (trip_id, sort_order, created_at);

alter table public.trip_photos enable row level security;

drop policy if exists "trip_photos_read" on public.trip_photos;
create policy "trip_photos_read" on public.trip_photos
  for select using (public.can_view_trip(trip_id));

drop policy if exists "trip_photos_insert" on public.trip_photos;
create policy "trip_photos_insert" on public.trip_photos
  for insert with check (public.can_edit_trip(trip_id));

drop policy if exists "trip_photos_update" on public.trip_photos;
create policy "trip_photos_update" on public.trip_photos
  for update using (public.can_edit_trip(trip_id))
  with check (public.can_edit_trip(trip_id));

drop policy if exists "trip_photos_delete" on public.trip_photos;
create policy "trip_photos_delete" on public.trip_photos
  for delete using (public.can_edit_trip(trip_id));

-- ----------------------------------------------------------------------------
-- 4) 비공개 버킷 (앱이 올리기 전에 1200px JPEG 로 줄이므로 10MB 면 충분)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-photos', 'trip-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 5) 버킷 파일 권한 — 메타데이터 행이 가리키는 여행의 멤버만
--    (앱은 행을 먼저 넣고 파일을 올립니다)
-- ----------------------------------------------------------------------------
drop policy if exists "trip_photos_files_read" on storage.objects;
create policy "trip_photos_files_read" on storage.objects
  for select using (
    bucket_id = 'trip-photos'
    and exists (
      select 1 from public.trip_photos p
      where p.storage_path = name
        and public.can_view_trip(p.trip_id)
    )
  );

drop policy if exists "trip_photos_files_insert" on storage.objects;
create policy "trip_photos_files_insert" on storage.objects
  for insert with check (
    bucket_id = 'trip-photos'
    and exists (
      select 1 from public.trip_photos p
      where p.storage_path = name
        and public.can_edit_trip(p.trip_id)
    )
  );

drop policy if exists "trip_photos_files_update" on storage.objects;
create policy "trip_photos_files_update" on storage.objects
  for update using (
    bucket_id = 'trip-photos'
    and exists (
      select 1 from public.trip_photos p
      where p.storage_path = name
        and public.can_edit_trip(p.trip_id)
    )
  )
  with check (
    bucket_id = 'trip-photos'
    and exists (
      select 1 from public.trip_photos p
      where p.storage_path = name
        and public.can_edit_trip(p.trip_id)
    )
  );

drop policy if exists "trip_photos_files_delete" on storage.objects;
create policy "trip_photos_files_delete" on storage.objects
  for delete using (
    bucket_id = 'trip-photos'
    and exists (
      select 1 from public.trip_photos p
      where p.storage_path = name
        and public.can_edit_trip(p.trip_id)
    )
  );


-- ============================================================================
-- 일정 알림 시각 설정 + 중복 발송 방지 (v1.19.66)
-- 설정 -> 알림의 '일정 알림 시각'(기본 09:00)이 기기 구독에 저장됩니다.
-- ============================================================================
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  email text not null,
  subscription jsonb,
  notify_budget boolean not null default true,
  notify_calendar boolean not null default true,
  notify_calendar_time text not null default '09:00'
    check (notify_calendar_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions
  add column if not exists subscription jsonb,
  add column if not exists p256dh text,
  add column if not exists auth text,
  add column if not exists notify_budget boolean not null default true,
  add column if not exists notify_calendar boolean not null default true,
  add column if not exists notify_calendar_time text not null default '09:00'
    check (notify_calendar_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.push_subscriptions enable row level security;
drop policy if exists "push_own_read" on public.push_subscriptions;
create policy "push_own_read" on public.push_subscriptions
  for select using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "push_own_write" on public.push_subscriptions;
create policy "push_own_write" on public.push_subscriptions
  for insert with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "push_own_update" on public.push_subscriptions;
create policy "push_own_update" on public.push_subscriptions
  for update using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "push_own_delete" on public.push_subscriptions;
create policy "push_own_delete" on public.push_subscriptions
  for delete using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 오늘 일정 푸시 로그 (중복 발송 방지)
create table if not exists public.calendar_push_log (
  event_id text not null,
  push_date date not null,
  created_at timestamptz not null default now(),
  primary key (event_id, push_date)
);
alter table public.calendar_push_log enable row level security;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ===== cron 등록: 아래 블록만 따로 실행 (키 교체 + 주석 해제 후) =====
-- 예전 매일 09:00 cron 이 걸려 있어도 먼저 지우고 5분 간격으로 다시 겁니다.
-- select cron.unschedule('calendar-today-push') where exists (select 1 from cron.job where jobname = 'calendar-today-push');
-- select cron.schedule(
--   'calendar-today-push',
--   '*/5 * * * *',
--   $$
--   select net.http_post(
--     url := 'https://kerajdixknoosmqlbmgi.supabase.co/functions/v1/push-on-budget-entry',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <SERVICE_ROLE_KEY>'),
--     body := jsonb_build_object('calendarToday', true)
--   );
--   $$
-- );

-- 재무결산 목록 순서 (v1.19.104)
alter table public.recurring_items
  add column if not exists sort_order double precision;

-- AI 연결 키 서버 저장 (v2.0.8) — 본인만 읽고 쓰는 표
create table if not exists public.ai_settings (
  email text primary key,
  provider text not null default 'gemini',
  codex_key text not null default '',
  codex_model text not null default '',
  claude_key text not null default '',
  claude_model text not null default '',
  gemini_key text not null default '',
  gemini_model text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.ai_settings enable row level security;
drop policy if exists ai_settings_own on public.ai_settings;
create policy ai_settings_own on public.ai_settings
  for all
  using (lower(email) = public.current_user_email())
  with check (lower(email) = public.current_user_email());

-- 재무결산 이체현황 데이터 분리 (v2.0.15)
alter table public.recurring_items
  add column if not exists transfer boolean not null default false;

-- 오프라인 모드 충돌 판단용 수정 시각 (v2.0.20)
-- 가계부 내역·일정 표에 updated_at 칸을 둔다. 오프라인에서 고친 변경을
-- 다시 연결될 때 올리면서, 같은 항목을 다른 기기에서 더 늦게 고쳤으면
-- 그쪽이 이기게 비교하는 값이다. 실행 전에도 오프라인 큐는 동작하고,
-- 그때는 재연결한 기기의 변경이 그대로 올라간다.
alter table public.budget_entries
  add column if not exists updated_at timestamptz not null default now();
alter table public.calendar_events
  add column if not exists updated_at timestamptz not null default now();

-- 여행 나라·국기 표기 (v2.0.24)
-- 실행 전에도 나라는 기기에 저장되고, 실행 후 다음 동기화 때 서버에 올라간다.
alter table public.trips
  add column if not exists country text not null default '';

-- 쿡북 피드 공유 (v2.0.25)
-- 공유하기를 누른 기록만 다른 사람 피드에 보인다. 실행 전에는 공유 표시가
-- 기기에만 저장되고 피드에 노출되지 않으며, 실행 후 다음 저장부터 함께 간다.
alter table public.cookbook_entries
  add column if not exists shared boolean not null default false;
