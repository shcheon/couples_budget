-- couples_budget Supabase 설정 (2026-12-18)
-- [1단계] 이 파일 전체를 SQL Editor에 붙여넣고 그대로 실행하세요.
--         여행별 초대(trip_members) + 오늘 일정 푸시 로그 테이블이 한 번에 만들어집니다.
--         여러 번 실행해도 됩니다. cron은 아직 걸리지 않습니다(아래 주석 처리됨).
-- [2단계] Edge Function push-on-budget-entry를 최신 push-notify/index.ts로 다시 배포하세요.
-- [3단계] 맨 아래 주석 블록에서 <SERVICE_ROLE_KEY>만 실제 키로 바꾸고,
--         각 줄 앞의 "-- "를 지운 뒤 그 블록만 다시 실행하면 5분마다 확인해
--         기기마다 설정한 일정 알림 시각(기본 09:00 KST)에 발송됩니다.
--         예전 매일 09:00 cron 이 걸려 있어도 이 블록이 먼저 지우고 다시 겁니다.

-- ===== 여행별 함께 보는 사람 (가계부 ledger_members와 별개) =====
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
alter table public.trip_members enable row level security;
drop policy if exists "trip_members_read" on public.trip_members;
create policy "trip_members_read" on public.trip_members
  for select using (
    lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or lower(coalesce(invited_by, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
drop policy if exists "trip_members_insert" on public.trip_members;
create policy "trip_members_insert" on public.trip_members
  for insert with check (lower(coalesce(invited_by, '')) = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "trip_members_delete" on public.trip_members;
create policy "trip_members_delete" on public.trip_members
  for delete using (lower(coalesce(invited_by, '')) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- ===== 오늘 일정 푸시 로그 (중복 발송 방지) =====
create table if not exists public.calendar_push_log (
  event_id text not null,
  push_date date not null,
  created_at timestamptz not null default now(),
  primary key (event_id, push_date)
);
alter table public.calendar_push_log enable row level security;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ===== [3단계] 아래 블록만 따로 실행 (키 교체 + 주석 해제 후) =====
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
