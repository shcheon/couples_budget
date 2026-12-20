-- 새 가계부 만들기가 DB 정책(RLS)에 막힐 때 실행하는 보강 SQL (v1.19.3)
-- Supabase 대시보드 → SQL Editor 에 붙여 넣고 한 번 실행하세요. 여러 번 실행해도 안전합니다.
-- 가계부(ledgers) 만들기는 owner_email 이 로그인 이메일과 같을 때만 허용하고,
-- 지우기는 만든 사람만 허용합니다. phase3.sql 에도 같은 내용이 들어 있습니다.

alter table public.ledgers enable row level security;

drop policy if exists "member_ledgers_insert" on public.ledgers;
create policy "member_ledgers_insert" on public.ledgers
  for insert with check (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "member_ledgers_delete" on public.ledgers;
create policy "member_ledgers_delete" on public.ledgers
  for delete using (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email', '')));
