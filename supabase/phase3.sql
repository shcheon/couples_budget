-- ============================================================================
-- 부부 가계부 · Phase 3 SQL
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 되도록 (if not exists / drop ... if exists) 써 두었습니다.
--
-- 이 SQL 을 실행하기 전에도 앱은 그대로 돌아갑니다(초대·역할·보기 링크만
-- 예전 방식/안내 문구로 동작). 실행하면 아래가 켜집니다.
--   1. profiles            — 로그인한 사람의 이름 (이메일로 이름 찾기)
--   2. 역할 owner/editor/viewer — 읽기 전용 멤버는 DB 에서도 쓰기 차단
--   3. ledger_share_links  — 1시간 임시 보기 링크 (create_share_link / get_shared_ledger)
--   4. push_subscriptions  — 웹 푸시 구독
--   5. calendar_events 의 start_time·end_time·gcal_id — 시간 있는 일정
-- 주의: 가계부 만들기 정책은 supabase/ledger_create_policy.sql (v1.19.8) 이 최신입니다.
--       이 파일을 다시 실행했다면 그 파일도 이어서 실행하세요.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) profiles — 이메일로 가입한 사람의 이름 찾기
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  email text primary key,
  display_name text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_self_read" on public.profiles;
create policy "profiles_self_read" on public.profiles
  for select using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "profiles_self_insert" on public.profiles;
create policy "profiles_self_insert" on public.profiles
  for insert with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles
  for update using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 초대 창에서 '이 주소로 가입한 사람이 있나'만 정확히 물어보는 함수.
-- (이메일을 정확히 적었을 때 그 이름 한 줄만 돌려준다.)
drop function if exists public.find_user_by_email(text);
create or replace function public.find_user_by_email(target_email text)
returns table (email text, display_name text)
language sql
security definer
stable
set search_path = public
as $$
  select p.email, p.display_name
  from public.profiles p
  where lower(p.email) = lower(coalesce(target_email, ''))
    and coalesce(auth.jwt() ->> 'email', '') <> ''
  limit 1;
$$;

grant execute on function public.find_user_by_email(text) to authenticated;

-- 초대 창에서 이메일 일부만 적어도 가입한 사람 후보를 찾는 함수 (v1.18.70).
-- 로그인한 사람만, 최대 8명. 앞부분이 맞는 사람을 먼저 보여 준다.
drop function if exists public.search_users_by_email(text);
create or replace function public.search_users_by_email(prefix text)
returns table (email text, display_name text)
language sql
security definer
stable
set search_path = public
as $$
  select p.email, p.display_name
  from public.profiles p
  where coalesce(auth.jwt() ->> 'email', '') <> ''
    and length(trim(coalesce(prefix, ''))) >= 2
    and lower(p.email) like '%' || replace(replace(replace(lower(trim(prefix)), '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
  order by (lower(p.email) like replace(replace(replace(lower(trim(prefix)), '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\') desc,
           p.email
  limit 8;
$$;

grant execute on function public.search_users_by_email(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 2) 역할 owner / editor / viewer
-- ----------------------------------------------------------------------------
-- 예전 값 'member' 는 'editor'(쓰기 가능)와 같은 뜻으로 바꾼다.
alter table public.ledger_members drop constraint if exists ledger_members_role_check;
update public.ledger_members set role = 'editor' where role = 'member';
alter table public.ledger_members
  add constraint ledger_members_role_check check (role in ('owner', 'editor', 'viewer'));

-- 이 가계부에서 내 역할 ('owner' | 'editor' | 'viewer' | null)
create or replace function public.ledger_role(target_id uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select m.role
  from public.ledger_members m
  where m.ledger_id = target_id
    and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

-- 만든 사람 판별 (Phase 2 에서 만든 함수가 있으면 그대로 둔다)
create or replace function public.is_ledger_owner(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.ledgers l
    where l.id = target_id
      and lower(l.owner_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 볼 수 있는가 (멤버이거나 만든 사람)
create or replace function public.can_view_ledger(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.is_ledger_member(target_id) or public.is_ledger_owner(target_id);
$$;

-- 쓸 수 있는가 (owner·editor 만, viewer 는 안 됨)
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

grant execute on function public.ledger_role(uuid) to authenticated;
grant execute on function public.can_view_ledger(uuid) to authenticated;
grant execute on function public.can_edit_ledger(uuid) to authenticated;

-- 내역: 보기는 멤버 누구나, 쓰기는 owner·editor 만
drop policy if exists "member_budget" on public.budget_entries;
drop policy if exists "read_budget" on public.budget_entries;
drop policy if exists "insert_budget" on public.budget_entries;
drop policy if exists "update_budget" on public.budget_entries;
drop policy if exists "delete_budget" on public.budget_entries;

create policy "read_budget" on public.budget_entries
  for select using (public.can_view_ledger(ledger_id));
create policy "insert_budget" on public.budget_entries
  for insert with check (public.can_edit_ledger(ledger_id));
create policy "update_budget" on public.budget_entries
  for update using (public.can_edit_ledger(ledger_id))
  with check (public.can_edit_ledger(ledger_id));
create policy "delete_budget" on public.budget_entries
  for delete using (public.can_edit_ledger(ledger_id));

-- 일정: 같은 규칙
drop policy if exists "member_calendar" on public.calendar_events;
drop policy if exists "read_calendar" on public.calendar_events;
drop policy if exists "insert_calendar" on public.calendar_events;
drop policy if exists "update_calendar" on public.calendar_events;
drop policy if exists "delete_calendar" on public.calendar_events;

create policy "read_calendar" on public.calendar_events
  for select using (public.can_view_ledger(ledger_id));
create policy "insert_calendar" on public.calendar_events
  for insert with check (public.can_edit_ledger(ledger_id));
create policy "update_calendar" on public.calendar_events
  for update using (public.can_edit_ledger(ledger_id))
  with check (public.can_edit_ledger(ledger_id));
create policy "delete_calendar" on public.calendar_events
  for delete using (public.can_edit_ledger(ledger_id));

-- 가계부: 읽기는 멤버, 고치기는 owner·editor 만 (viewer 는 이름도 못 바꾼다)
-- 만들기는 owner_email 이 로그인 이메일과 같을 때만, 지우기는 만든 사람만.
-- (insert·delete 정책이 빠져 있으면 새 가계부 만들기가 DB 에서 막힌다 — v1.19.3 에 채움)
drop policy if exists "member_ledgers_select" on public.ledgers;
drop policy if exists "member_ledgers_insert" on public.ledgers;
drop policy if exists "member_ledgers_update" on public.ledgers;
drop policy if exists "member_ledgers_delete" on public.ledgers;
create policy "member_ledgers_select" on public.ledgers
  for select using (public.can_view_ledger(id));
create policy "member_ledgers_insert" on public.ledgers
  for insert with check (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "member_ledgers_update" on public.ledgers
  for update using (public.can_edit_ledger(id))
  with check (public.can_edit_ledger(id));
create policy "member_ledgers_delete" on public.ledgers
  for delete using (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 가계부·멤버
drop policy if exists "member_members" on public.ledger_members;
drop policy if exists "read_members" on public.ledger_members;
drop policy if exists "insert_members" on public.ledger_members;
drop policy if exists "update_members" on public.ledger_members;
drop policy if exists "delete_members" on public.ledger_members;

create policy "read_members" on public.ledger_members
  for select using (public.can_view_ledger(ledger_id));
create policy "insert_members" on public.ledger_members
  for insert with check (public.can_view_ledger(ledger_id));
create policy "update_members" on public.ledger_members
  for update using (public.is_ledger_owner(ledger_id) and role <> 'owner')
  with check (public.is_ledger_owner(ledger_id) and role <> 'owner');
create policy "delete_members" on public.ledger_members
  for delete using (
    public.is_ledger_owner(ledger_id)
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- ----------------------------------------------------------------------------
-- 3) 1시간 임시 보기 링크
-- ----------------------------------------------------------------------------
create table if not exists public.ledger_share_links (
  token text primary key,
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  created_by text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 다른 앱이 먼저 만든 표일 수 있어, 빠진 칸은 더해 준다.
alter table public.ledger_share_links
  add column if not exists created_by text not null default '';

create index if not exists ledger_share_links_expires_idx
  on public.ledger_share_links (expires_at);

alter table public.ledger_share_links enable row level security;

-- 읽기는 아래 security definer 함수가 맡는다. 앱이 함수 없이 표에 직접 넣는
-- 경우(fallback)를 위해 멤버의 insert 만 열어 둔다.
drop policy if exists "members_create_share" on public.ledger_share_links;
create policy "members_create_share" on public.ledger_share_links
  for insert with check (public.can_view_ledger(ledger_id));

-- 1시간(최대 24시간) 보기 링크를 만든다. 가계부 멤버만.
drop function if exists public.create_share_link(uuid, integer);
create or replace function public.create_share_link(target_ledger uuid, minutes integer default 60)
returns table (token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  new_token text;
  expires_ts timestamptz := now() + make_interval(mins => greatest(1, least(coalesce(minutes, 60), 1440)));
begin
  if not public.can_view_ledger(target_ledger) then
    raise exception 'not a ledger member' using errcode = '42501';
  end if;

  -- 오래된 링크는 이참에 정리
  delete from public.ledger_share_links where expires_at < now() - interval '1 day';

  -- pgcrypto(gen_random_bytes) 없이도 돌도록: UUID 두 개를 이어 붙인 64자 토큰
  new_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  insert into public.ledger_share_links (token, ledger_id, created_by, expires_at)
  values (new_token, target_ledger, coalesce(auth.jwt() ->> 'email', ''), expires_ts);

  return query select new_token, expires_ts;
end;
$$;

grant execute on function public.create_share_link(uuid, integer) to authenticated;

-- 비로그인 방문자가 토큰 하나로 장부 한 벌을 받는다. 만료면 오류.
drop function if exists public.get_shared_ledger(text);
create or replace function public.get_shared_ledger(share_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  link public.ledger_share_links%rowtype;
  led public.ledgers%rowtype;
begin
  select * into link from public.ledger_share_links where token = share_token;
  if not found then
    -- 다른 앱이 같은 이름의 함수를 { valid: false } 로 쓰고 있어 모양을 맞춰 둔다.
    return jsonb_build_object('valid', false, 'reason', 'missing');
  end if;
  if link.expires_at <= now() then
    return jsonb_build_object('valid', false, 'reason', 'expired');
  end if;

  select * into led from public.ledgers where id = link.ledger_id;
  if not found then
    return jsonb_build_object('valid', false, 'reason', 'missing');
  end if;

  return jsonb_build_object(
    'valid', true,
    'ledger', jsonb_build_object(
      'id', led.id,
      'name', led.name,
      'owner_email', led.owner_email,
      'created_at', led.created_at
    ),
    -- 보기 링크에는 이름만 (이메일은 내보내지 않는다)
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'ledger_id', m.ledger_id,
        'display_name', m.display_name,
        'role', m.role
      ) order by m.created_at)
      from public.ledger_members m
      where m.ledger_id = led.id
    ), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'ledger_id', e.ledger_id,
        'tx_type', e.tx_type,
        'amount', e.amount,
        'tx_date', e.tx_date,
        'person', e.person,
        'category', e.category,
        'memo', e.memo,
        'created_at', e.created_at
      ) order by e.tx_date desc, e.created_at desc)
      from public.budget_entries e
      where e.ledger_id = led.id
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.start_date)
      from public.calendar_events c
      where c.ledger_id = led.id
    ), '[]'::jsonb),
    'expires_at', link.expires_at
  );
end;
$$;

grant execute on function public.get_shared_ledger(text) to anon, authenticated;

-- 만료된 링크 청소 (선택 · pg_cron 을 쓰는 경우)
-- select cron.schedule('clean-share-links', '17 * * * *',
--   $$delete from public.ledger_share_links where expires_at < now() - interval '1 day'$$);

-- ----------------------------------------------------------------------------
-- 4) 웹 푸시 구독
-- ----------------------------------------------------------------------------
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

-- 다른 앱이 p256dh/auth 칸으로 쓰는 표일 수 있어 둘 다 받아 둔다.
-- notify_budget(가계부 알림) · notify_calendar(일정 알림) 는 알림 종류별 수신 설정입니다 (v1.18.53 · push_prefs.sql).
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

-- ----------------------------------------------------------------------------
-- 5) 일정에 시간·구글 id 붙이기
-- ----------------------------------------------------------------------------
alter table public.calendar_events
  add column if not exists start_time text,
  add column if not exists end_time text,
  add column if not exists gcal_id text,
  add column if not exists created_by text not null default '';

-- ----------------------------------------------------------------------------
-- 확인용 (실행 뒤 눈으로 보세요)
-- ----------------------------------------------------------------------------
-- select * from public.profiles order by updated_at desc limit 5;
-- select ledger_id, email, display_name, role from public.ledger_members order by created_at;
-- select token, ledger_id, expires_at from public.ledger_share_links order by created_at desc limit 5;
