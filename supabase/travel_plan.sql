-- ============================================================================
-- 여행계획 DB 구조 (v1.18.52)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists).
--
-- 설계 원칙
--   1. 가계부(ledgers · ledger_members)와 완전히 분리 — 여행은 여행끼리만 연동
--   2. 여행마다 함께 보는 사람(trip_members)이 따로 있고, 역할 owner/editor/viewer
--   3. 일정·경비(항공편/렌트카/현지교통/숙소)·일비·체크·정산 직접입력까지
--      지금 화면(localStorage)에 있는 값을 그대로 옮길 수 있는 모양
--   4. id 는 클라이언트가 만드는 문자열 id 를 그대로 쓴다
--      (예: 'italy-2025', 'trip-m3abc123') — 기존 localStorage 기록 마이그레이션용
--   5. 순서 바꾸기(sort_order) · 숨기기(is_hidden) · 수정 팝업 입력값(form jsonb) 보존
--
-- 표 목록
--   trips               여행 (제목·기간·루트·카드 색상)
--   trip_members        여행별 함께 보는 사람 (기존 표 재사용)
--   trip_days           일차별 제목
--   trip_schedule_items 일정 항목
--   trip_transport      경비 — 항공편 · 렌트카 · 현지 교통 카드
--   trip_stays          경비 — 숙소
--   trip_foods          일비
--   trip_costs          정산에 직접 적은 경비 (연동분은 원본 표에서 계산)
--   trip_check_groups   체크 분류
--   trip_check_items    체크 · 쇼핑 항목
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) trips — 여행
-- ----------------------------------------------------------------------------
create table if not exists public.trips (
  id text primary key,
  owner_email text not null,
  name text not null,
  start_date date not null,
  end_date date not null,
  route text not null default '',
  -- 카드 색상 키 (앱 TRIP_COLORS 와 같은 값)
  color text not null default 'orange'
    check (color in ('orange', 'teal', 'blue', 'purple', 'pink', 'green', 'navy', 'brown')),
  emoji text not null default '',
  -- 여행 개요 (최대 500자, v1.18.58)
  overview text not null default '' check (char_length(overview) <= 500),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

alter table public.trips add column if not exists overview text not null default '';

-- 여행 나라 ISO 코드 두 글자 (v2.0.24) — 국기 표기에 쓴다
alter table public.trips
  add column if not exists country text not null default '';

-- ----------------------------------------------------------------------------
-- 2) trip_members — 여행별 함께 보는 사람 (v1.18.41 표와 같은 모양, 있으면 그대로)
-- ----------------------------------------------------------------------------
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
-- 3) 권한 판별 함수 — 가계부의 can_view_ledger / can_edit_ledger 와 같은 방식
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

-- updated_at 자동 갱신
create or replace function public.touch_trip_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4) 여행 하위 표들
-- ----------------------------------------------------------------------------

-- 일차별 제목 (날짜는 trips 기간에서 계산하지만, 제목 수정 보존용으로 둔다)
create table if not exists public.trip_days (
  trip_id text not null references public.trips(id) on delete cascade,
  day_no integer not null check (day_no >= 1),
  title text not null default '',
  primary key (trip_id, day_no)
);

-- 일정 항목
create table if not exists public.trip_schedule_items (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  day_no integer not null check (day_no >= 1),
  start_time text not null default '',   -- 'HH:MM', 비어 있으면 시간 미정
  end_time text not null default '',
  tag text not null default '기타' check (tag in ('이동', '관광', '식사', '쇼핑', '기타')),
  title text not null,
  memo text not null default '',
  state text not null default '미정' check (state in ('예약완료', '예약필요', '미정')),
  sort_order double precision not null default 0,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_schedule_trip_day_idx
  on public.trip_schedule_items (trip_id, day_no, sort_order);

-- 경비 — 항공편 · 렌트카 · 현지 교통 카드
-- legs: 항공편 편별 블록 [{dir, carrier, route, departAt, arriveAt, memo, amount, amountNote}]
-- rows: 카드 줄 [{label, lines[]}] / form: 수정 팝업 입력값 그대로
create table if not exists public.trip_transport (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  kind text not null check (kind in ('flight', 'car', 'transit')),
  title text not null default '',
  state text not null default '',
  amount bigint not null default 0,       -- 정산 경비 연동 금액 (원)
  cost_category text not null default '', -- 정산 카테고리 이름
  person text not null default '공용',    -- 결제자
  flight_type text check (flight_type in ('round', 'oneway')),
  return_mode text check (return_mode in ('same', 'diff')),
  legs jsonb not null default '[]'::jsonb,
  rows jsonb not null default '[]'::jsonb,
  form jsonb not null default '{}'::jsonb,
  sort_order double precision not null default 0,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_transport_trip_idx
  on public.trip_transport (trip_id, kind, sort_order);

-- 경비 — 숙소
create table if not exists public.trip_stays (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  name text not null,
  area text not null default '',          -- 주소
  check_in_date date,
  check_out_date date,
  check_in_time text not null default '', -- 'HH:MM'
  check_out_time text not null default '',
  memo text not null default '',
  price bigint not null default 0,        -- 정산 경비 연동 금액 (원)
  person text not null default '공용',
  form jsonb not null default '{}'::jsonb,
  sort_order double precision not null default 0,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out_date is null or check_in_date is null or check_out_date >= check_in_date)
);
create index if not exists trip_stays_trip_idx on public.trip_stays (trip_id, sort_order);

-- 일비 (정산 일비 지출내역 · 달력에 연동)
create table if not exists public.trip_foods (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  spent_on date not null,
  name text not null,
  category text not null default '식비',
  person text not null default '공용',
  amount bigint not null default 0,
  memo text not null default '',
  form jsonb not null default '{}'::jsonb,
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_foods_trip_date_idx on public.trip_foods (trip_id, spent_on);

-- 정산에 직접 적은 경비 (항공편·숙소·일비 연동분은 원본 표에서 계산하므로 넣지 않는다)
create table if not exists public.trip_costs (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  title text not null,
  memo text not null default '',
  amount bigint not null default 0,
  category text not null default '기타',
  person text not null default '공용',
  spent_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_costs_trip_idx on public.trip_costs (trip_id, spent_on);

-- 체크 분류 (기본: book/money/pack/last/shop, 사용자가 만든 분류도 같은 표)
create table if not exists public.trip_check_groups (
  trip_id text not null references public.trips(id) on delete cascade,
  group_key text not null,
  title text not null,
  emoji text not null default '',
  sort_order double precision not null default 0,
  primary key (trip_id, group_key)
);

-- 체크 · 쇼핑 항목
create table if not exists public.trip_check_items (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  group_key text not null,
  label text not null,
  note text not null default '',
  done boolean not null default false,
  sort_order double precision not null default 0,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (trip_id, group_key)
    references public.trip_check_groups(trip_id, group_key) on delete cascade
);
create index if not exists trip_check_items_trip_idx
  on public.trip_check_items (trip_id, group_key, sort_order);

-- ----------------------------------------------------------------------------
-- 5) RLS — 보기는 멤버 누구나, 쓰기는 owner·editor 만 (viewer 는 읽기 전용)
-- ----------------------------------------------------------------------------
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

drop policy if exists "trips_read" on public.trips;
create policy "trips_read" on public.trips
  for select using (public.can_view_trip(id));
drop policy if exists "trips_insert" on public.trips;
create policy "trips_insert" on public.trips
  for insert with check (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "trips_update" on public.trips;
create policy "trips_update" on public.trips
  for update using (public.can_edit_trip(id)) with check (public.can_edit_trip(id));
drop policy if exists "trips_delete" on public.trips;
create policy "trips_delete" on public.trips
  for delete using (public.is_trip_owner(id));

-- 멤버: 같은 여행 멤버끼리 서로 보이고, 초대는 편집 가능한 사람만,
-- 내보내기는 owner 또는 본인(나가기)만
drop policy if exists "trip_members_read" on public.trip_members;
create policy "trip_members_read" on public.trip_members
  for select using (
    public.can_view_trip(trip_id)
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or lower(coalesce(invited_by, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
drop policy if exists "trip_members_insert" on public.trip_members;
create policy "trip_members_insert" on public.trip_members
  for insert with check (
    public.can_edit_trip(trip_id)
    or lower(coalesce(invited_by, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
drop policy if exists "trip_members_update" on public.trip_members;
create policy "trip_members_update" on public.trip_members
  for update using (public.is_trip_owner(trip_id) and role <> 'owner')
  with check (public.is_trip_owner(trip_id) and role <> 'owner');
drop policy if exists "trip_members_delete" on public.trip_members;
create policy "trip_members_delete" on public.trip_members
  for delete using (
    public.is_trip_owner(trip_id)
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or lower(coalesce(invited_by, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- 하위 표 공통 정책
do $$
declare
  t text;
begin
  foreach t in array array[
    'trip_days', 'trip_schedule_items', 'trip_transport', 'trip_stays',
    'trip_foods', 'trip_costs', 'trip_check_groups', 'trip_check_items'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s_read" on public.%I', t, t);
    execute format(
      'create policy "%s_read" on public.%I for select using (public.can_view_trip(trip_id))', t, t);
    execute format('drop policy if exists "%s_insert" on public.%I', t, t);
    execute format(
      'create policy "%s_insert" on public.%I for insert with check (public.can_edit_trip(trip_id))', t, t);
    execute format('drop policy if exists "%s_update" on public.%I', t, t);
    execute format(
      'create policy "%s_update" on public.%I for update using (public.can_edit_trip(trip_id)) with check (public.can_edit_trip(trip_id))', t, t);
    execute format('drop policy if exists "%s_delete" on public.%I', t, t);
    execute format(
      'create policy "%s_delete" on public.%I for delete using (public.can_edit_trip(trip_id))', t, t);
  end loop;

  -- updated_at 트리거 (있는 표만)
  foreach t in array array[
    'trips', 'trip_schedule_items', 'trip_transport', 'trip_stays',
    'trip_foods', 'trip_costs', 'trip_check_items'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.touch_trip_updated_at()',
      t || '_touch', t);
  end loop;
end;
$$;
