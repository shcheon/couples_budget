-- 샘플 여행 행 주인(owner_email) 바로잡기 (v1.18.76)
-- Supabase 대시보드 → SQL Editor 에 붙여 넣고 한 번 실행하세요. 여러 번 실행해도 됩니다.
--
-- 증상: trips upsert 42501 (new row violates row-level security policy)
--   id=japan-2026-10@thrkfl00@gmail.com owner=me=thrkfl00@gmail.com 인데도 실패.
-- 원인: DB 에 이미 있는 샘플 행(<샘플id>@<내 이메일>)의 owner_email 이 다른 값이라
--   upsert 의 update 경로가 trips_update 정책(can_edit_trip)에 막힌다.
--   앱 권한으로는 주인 값을 고칠 수 없어 SQL 로 한 번 바로잡는다.
-- 이 SQL 은 샘플 행 id 뒤에 붙은 이메일을 주인으로 맞추고, 주인 멤버 행도 보장한다.

-- 1) 샘플 행의 owner_email 을 id 뒤 이메일로 맞춘다
update public.trips
set owner_email = lower(substring(id from '^[^@]+@(.+)$'))
where is_sample
  and id like '%@%@%'
  and lower(owner_email) <> lower(substring(id from '^[^@]+@(.+)$'));

-- 2) 주인 멤버 행 보장 (없으면 추가, 있으면 owner 로)
insert into public.trip_members (trip_id, email, display_name, role, invited_by)
select
  t.id,
  lower(substring(t.id from '^[^@]+@(.+)$')),
  split_part(lower(substring(t.id from '^[^@]+@(.+)$')), '@', 1),
  'owner',
  lower(substring(t.id from '^[^@]+@(.+)$'))
from public.trips t
where t.is_sample
  and t.id like '%@%@%'
on conflict (trip_id, email) do update set role = 'owner';
