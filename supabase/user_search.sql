-- 여행 함께보기·가계부 초대 이메일 후보 검색 (v1.18.70)
-- Supabase 대시보드 → SQL Editor 에 붙여 넣고 한 번 실행하세요. 여러 번 실행해도 됩니다.
-- 실행 전에는 앱이 기존 정확 일치 조회로 폴백합니다.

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
