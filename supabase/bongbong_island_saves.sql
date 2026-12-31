-- 봉봉 아일랜드 Phase 11 — 독립 Supabase 자동 백업 테이블 (GDD §11 · §10-G ⑦ · 부록 B)
--
-- 리치봉봉의 가계부·일정·여행 테이블과 완전히 분리된 bongbong_* 접두사만 쓴다(외래키·뷰 연결 없음).
-- Supabase Dashboard → SQL Editor 에 이 파일 전체를 한 번 붙여넣고 Run 하면 된다.
-- 여러 번 실행해도 안전하다(if not exists · drop policy if exists · create or replace function).
--
-- 접근 규칙
--   * 로그인한 본인(auth.uid() = user_id)만 자기 행을 select / insert / update / delete 할 수 있다.
--   * 클라이언트는 anon(publishable) 키로만 접근하고, RLS 가 남의 저장을 막는다.
--   * bongbong_save_logs 는 부모 bongbong_saves 가 본인 것일 때만 읽고 쓸 수 있다.

-- 1) 게임 세이브 스냅샷 — 사용자당 슬롯 1개(unique(user_id, slot))
create table if not exists public.bongbong_saves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slot int2 not null default 1,
  schema_version int4 not null default 1,
  save_version int8 not null default 1,
  state jsonb not null,
  play_time_sec int4,
  game_day int4,
  device_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slot)
);

create index if not exists bongbong_saves_user_updated_idx
  on public.bongbong_saves (user_id, updated_at desc);

alter table public.bongbong_saves enable row level security;

drop policy if exists "bongbong_saves_select_own" on public.bongbong_saves;
create policy "bongbong_saves_select_own" on public.bongbong_saves
  for select using (auth.uid() = user_id);

drop policy if exists "bongbong_saves_insert_own" on public.bongbong_saves;
create policy "bongbong_saves_insert_own" on public.bongbong_saves
  for insert with check (auth.uid() = user_id);

drop policy if exists "bongbong_saves_update_own" on public.bongbong_saves;
create policy "bongbong_saves_update_own" on public.bongbong_saves
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "bongbong_saves_delete_own" on public.bongbong_saves;
create policy "bongbong_saves_delete_own" on public.bongbong_saves
  for delete using (auth.uid() = user_id);

-- 2) 백업 이력 · 충돌 진 쪽 스냅샷 (최근 10개 유지 — 앱이 오래된 행을 정리한다)
create table if not exists public.bongbong_save_logs (
  id bigint generated always as identity primary key,
  save_id uuid not null references public.bongbong_saves(id) on delete cascade,
  save_version int8 not null,
  state jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists bongbong_save_logs_save_created_idx
  on public.bongbong_save_logs (save_id, created_at desc);

alter table public.bongbong_save_logs enable row level security;

drop policy if exists "bongbong_save_logs_select_own" on public.bongbong_save_logs;
create policy "bongbong_save_logs_select_own" on public.bongbong_save_logs
  for select using (
    exists (
      select 1 from public.bongbong_saves s
      where s.id = bongbong_save_logs.save_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "bongbong_save_logs_insert_own" on public.bongbong_save_logs;
create policy "bongbong_save_logs_insert_own" on public.bongbong_save_logs
  for insert with check (
    exists (
      select 1 from public.bongbong_saves s
      where s.id = bongbong_save_logs.save_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "bongbong_save_logs_delete_own" on public.bongbong_save_logs;
create policy "bongbong_save_logs_delete_own" on public.bongbong_save_logs
  for delete using (
    exists (
      select 1 from public.bongbong_saves s
      where s.id = bongbong_save_logs.save_id and s.user_id = auth.uid()
    )
  );

-- 3) updated_at 자동 갱신 (앱이 보내는 값이 있으면 그대로 두고, 비어 있을 때만 now())
create or replace function public.bongbong_saves_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at is null then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists bongbong_saves_touch_updated_at on public.bongbong_saves;
create trigger bongbong_saves_touch_updated_at
  before insert or update on public.bongbong_saves
  for each row execute function public.bongbong_saves_touch_updated_at();
