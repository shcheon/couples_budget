-- couples_budget Supabase 설정 (2026-12-18 · v1.18.53)
-- 알림 설정 세분화 — push_subscriptions 에 알림 종류별 수신 칸을 더합니다.
--
-- [1단계] 이 파일 전체를 SQL Editor에 붙여넣고 그대로 실행하세요. 여러 번 실행해도 됩니다.
--         새 칸 notify_budget(가계부 알림) · notify_calendar(일정 알림) 은
--         기본값 true 라서, 이미 있던 구독 행은 지금처럼 두 알림을 모두 받습니다.
-- [2단계] Edge Function push-on-budget-entry 를 최신 supabase/functions/push-notify/index.ts 로
--         다시 배포하세요. (대시보드 → Edge Functions → push-on-budget-entry → Code 붙여넣기 → Deploy,
--         또는 supabase functions deploy push-notify --no-verify-jwt)
--
-- 순서는 SQL 먼저, 함수 재배포가 안전합니다.
-- (함수를 먼저 배포해도 칸이 없으면 모든 알림을 보내는 예전 동작으로 돌아가므로 알림이 끊기지 않습니다.
--  반대로 SQL 만 먼저 실행해도 앱 v1.18.53 이 저장한 설정은 함수를 재배포하기 전까지는 쓰이지 않습니다.)

alter table public.push_subscriptions
  add column if not exists notify_budget boolean not null default true,
  add column if not exists notify_calendar boolean not null default true,
  add column if not exists notify_calendar_time text not null default '09:00'
    check (notify_calendar_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

comment on column public.push_subscriptions.notify_budget is '가계부 알림(새 내역 기입 푸시) 수신 여부 — 기본 true';
comment on column public.push_subscriptions.notify_calendar is '일정 알림(설정한 시각에 오늘 일정 푸시) 수신 여부 — 기본 true';
comment on column public.push_subscriptions.notify_calendar_time is '일정 알림 발송 시각 HH:MM (한국 시간) — 기본 09:00, 설정 → 알림에서 기기마다 바꿈 (v1.19.66)';

-- 기존 RLS 정책(push_own_read / push_own_write / push_own_update / push_own_delete)은
-- 행 단위라 칸이 늘어나도 그대로 자기 구독 행만 쓰고 고칠 수 있습니다. 추가 정책은 없습니다.

-- 확인용 (선택) — 지금 구독별 알림 설정
-- select email, endpoint, notify_budget, notify_calendar, notify_calendar_time from public.push_subscriptions;
--
-- [3단계] 일정 알림 시각을 실제로 쓰려면 cron 이 5분마다 함수를 불러야 합니다.
--         supabase/calendar_push.sql 맨 아래 블록(5분 간격)을 실행하세요.
--         예전 매일 09:00 cron 이 걸려 있으면 그 블록이 먼저 지우고 다시 겁니다.
