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

grant execute on function public.current_user_email() to authenticated;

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
