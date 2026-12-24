-- ============================================================================
-- 정기수입/정기지출 표 (v1.19.12 — 비정기 수입 regular 칸 추가)
--
-- Supabase 대시보드 → SQL Editor 에 이 파일을 통째로 붙여 넣고 한 번 실행하세요.
-- 여러 번 실행해도 됩니다 (if not exists / drop policy if exists).
--
-- 앱은 이 표가 없어도 기기 저장(localStorage)으로 동작하고, 표가 생기면
-- 처음 열 때 노션에서 가져온 초기 데이터(정기 111건 + 비정기 수입 45건)를 이 표에 올립니다.
-- 이미 표를 만든 경우에도 이 파일을 다시 실행하면 regular 칸이 추가됩니다.
-- 가계부마다 따로 두며, 권한은 가계부 멤버 기준입니다
-- (보기: 멤버 누구나 / 쓰기: owner·editor).
-- id '__seeded__'·'__bonus_seeded__' 행은 초기 데이터를 올렸다는 표시라 화면에 보이지 않습니다.
-- ============================================================================

create table if not exists public.recurring_items (
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  id text not null,
  -- 승현 · 세린 · 공용 (표시 행은 빈 값)
  name text not null default '',
  -- 용도 (월급 · 휴대폰 요금 …)
  purpose text not null default '',
  kind text not null default 'expense' check (kind in ('income', 'expense')),
  -- 원 단위, 0 이상 (수입/지출은 kind 로 가름)
  amount bigint not null default 0 check (amount >= 0),
  -- 연도 (표시 행은 0)
  year integer not null default 0 check (year = 0 or (year >= 2000 and year <= 2100)),
  -- 매월 며칠 (모르면 null)
  day integer check (day is null or (day >= 1 and day <= 31)),
  -- true=매월 정기 항목, false=비정기 수입(보너스)
  regular boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (ledger_id, id)
);

alter table public.recurring_items
  add column if not exists regular boolean not null default true;

-- 목록에서 끌어 바꾼 순서 (v1.19.104 — 없으면 수입 먼저·이름순)
alter table public.recurring_items
  add column if not exists sort_order double precision;

-- 이체현황 전용 항목 구분 (v2.0.15 — true면 월간 정기수입/지출과 따로 둔다)
alter table public.recurring_items
  add column if not exists transfer boolean not null default false;

create index if not exists recurring_items_ledger_idx
  on public.recurring_items (ledger_id, year);

alter table public.recurring_items enable row level security;

drop policy if exists "recurring_items_read" on public.recurring_items;
create policy "recurring_items_read" on public.recurring_items
  for select using (public.can_view_ledger(ledger_id));

drop policy if exists "recurring_items_insert" on public.recurring_items;
create policy "recurring_items_insert" on public.recurring_items
  for insert with check (public.can_edit_ledger(ledger_id));

drop policy if exists "recurring_items_update" on public.recurring_items;
create policy "recurring_items_update" on public.recurring_items
  for update using (public.can_edit_ledger(ledger_id))
  with check (public.can_edit_ledger(ledger_id));

drop policy if exists "recurring_items_delete" on public.recurring_items;
create policy "recurring_items_delete" on public.recurring_items
  for delete using (public.can_edit_ledger(ledger_id));
