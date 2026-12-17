-- 여행별 함께 보는 사람 — 가계부 ledger_members 와 완전히 별개 (v1.18.41)
-- Supabase 대시보드 → SQL Editor 에 붙여 넣고 한 번 실행하세요. 여러 번 실행해도 됩니다.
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
