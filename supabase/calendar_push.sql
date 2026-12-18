-- 일정관리 오늘 일정 푸시 (v1.18.42)
-- 1) 이 SQL 을 Supabase SQL Editor 에서 실행
-- 2) Edge Function push-on-budget-entry 를 최신 supabase/functions/push-notify/index.ts 로 다시 배포
-- 3) 아래 cron 의 <PROJECT_REF> 와 <SERVICE_ROLE_KEY> 를 바꿔 실행하면 매일 09:00 KST 에 발송
create table if not exists public.calendar_push_log (
  event_id text not null,
  push_date date not null,
  created_at timestamptz not null default now(),
  primary key (event_id, push_date)
);
alter table public.calendar_push_log enable row level security;

create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('calendar-today-push') where exists (select 1 from cron.job where jobname = 'calendar-today-push');
select cron.schedule(
  'calendar-today-push',
  '0 0 * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/push-on-budget-entry',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <SERVICE_ROLE_KEY>'),
    body := jsonb_build_object('calendarToday', true)
  );
  $$
);
