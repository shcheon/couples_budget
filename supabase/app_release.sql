-- ============================================================================
-- 리치봉봉 · 배포 버전 플래그 (app_release)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 되도록 (if not exists / drop ... if exists) 써 두었습니다.
--
-- 지금 배포된 앱이 어떤 버전인지 한 줄로 남기는 표입니다.
--   · GitHub Actions 가 GitHub Pages 배포가 끝난 뒤 service_role 키로
--     id=1 행을 upsert 합니다 (version·commit_sha·updated_at).
--   · 누구나(anon 포함) 읽을 수 있어서 앱·스크립트가 "최신 배포 버전"을 확인할 수 있습니다.
--     https://kerajdixknoosmqlbmgi.supabase.co/rest/v1/app_release?id=eq.1
--   · 쓰기는 service_role 만 — anon/authenticated 에게는 insert/update 권한을 주지 않습니다.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) 표 — 늘 한 줄(id = 1)
-- ----------------------------------------------------------------------------
create table if not exists public.app_release (
  id int primary key default 1,
  version text not null,
  commit_sha text,
  updated_at timestamptz not null default now()
);

comment on table public.app_release is '지금 배포된 앱 버전 플래그 (한 줄, id = 1)';
comment on column public.app_release.version is 'app 버전 (src/lib/version.ts 의 APP_VERSION)';
comment on column public.app_release.commit_sha is '배포된 커밋 SHA';
comment on column public.app_release.updated_at is '마지막으로 기록한 시각 (UTC)';

-- ----------------------------------------------------------------------------
-- 2) RLS — 읽기는 모두, 쓰기는 service_role 만
-- ----------------------------------------------------------------------------
alter table public.app_release enable row level security;

-- 읽기: anon · authenticated 모두 허용 (로그인 없이도 최신 버전 확인)
drop policy if exists "app_release_read" on public.app_release;
create policy "app_release_read" on public.app_release
  for select to anon, authenticated
  using (true);

-- 쓰기: service_role 만. service_role 은 RLS 를 우회(bypassrls)하므로
-- 아래 정책이 없어도 동작하고, anon/authenticated 는 정책이 없어 막힙니다.
-- (정책을 명시해 두는 것은 의도를 남기기 위해서입니다.)
drop policy if exists "app_release_service_insert" on public.app_release;
create policy "app_release_service_insert" on public.app_release
  for insert to service_role
  with check (true);

drop policy if exists "app_release_service_update" on public.app_release;
create policy "app_release_service_update" on public.app_release
  for update to service_role
  using (true)
  with check (true);

drop policy if exists "app_release_service_delete" on public.app_release;
create policy "app_release_service_delete" on public.app_release
  for delete to service_role
  using (true);

-- 테이블 권한도 같은 방향으로 (RLS 와 별개로 한 겹 더)
grant select on public.app_release to anon, authenticated;
grant select, insert, update, delete on public.app_release to service_role;
revoke insert, update, delete on public.app_release from anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3) 첫 행 — 앱이 아직 한 번도 배포 기록을 남기지 않았을 때의 기본값
--    (다음 배포부터 GitHub Actions 가 실제 버전으로 덮어씁니다)
-- ----------------------------------------------------------------------------
insert into public.app_release (id, version, commit_sha, updated_at)
values (1, 'v1.11.0', null, now())
on conflict (id) do nothing;

-- PostgREST 스키마 캐시를 바로 갱신 (REST 로 곧장 읽힐 수 있게)
notify pgrst, 'reload schema';
