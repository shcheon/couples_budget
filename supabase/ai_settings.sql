-- ============================================================================
-- 리치봉봉 AI 연결 키 서버 저장 (v2.0.8)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists).
--
-- Codex·Claude·Gemini API 키와 고른 제공자·모델을 로그인 계정별로 저장해
-- PC·모바일이 같은 키를 씁니다. 본인 행만 읽고 쓸 수 있습니다(RLS).
-- 실행 전에도 앱은 기기 저장으로 동작하고, 실행 후 처음 열 때 기기에 있던
-- 키가 자동으로 올라갑니다.
-- ============================================================================

-- 로그인한 계정의 이메일 (토큰에 없으면 계정 표에서) — 전제 함수까지 함께 둔다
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

create table if not exists public.ai_settings (
  email text primary key,
  provider text not null default 'gemini',
  codex_key text not null default '',
  codex_model text not null default '',
  claude_key text not null default '',
  claude_model text not null default '',
  gemini_key text not null default '',
  gemini_model text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.ai_settings enable row level security;

drop policy if exists ai_settings_own on public.ai_settings;
create policy ai_settings_own on public.ai_settings
  for all
  using (lower(email) = public.current_user_email())
  with check (lower(email) = public.current_user_email());
