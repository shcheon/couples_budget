# 리치봉봉 · Technical Guide

부부·가족·여행·모임이 함께 쓰는 경비 기록 앱의 **개발·인프라 문서**입니다.
사용법은 [README.md](./README.md#user-guide-사용-안내)에 있고, 이 문서는 그 뒤에서 무엇이 어떻게 돌아가는지를 정리합니다.

- 배포: <https://shcheon.github.io/couples_budget/>
- 저장소: `shcheon/couples_budget` (`main` → GitHub Actions → GitHub Pages)
- 소개/방침/약관: `public/about.html` · `public/privacy.html` · `public/terms.html`

---

## 1. 스택

| | |
| --- | --- |
| 화면 | **React 18 + TypeScript 5 + Vite 5** (SPA, 라우터 없이 상태로 화면 전환) |
| 인증·저장 | **Supabase** — Google OAuth(+보조 이메일 매직링크/6자리 코드), Postgres, RLS, Realtime |
| 일정 | **Google Calendar API v3** (`calendar.events` 범위, `session.provider_token`) |
| 알림 | **Web Push** — `manifest.json` + `sw.js` + Supabase Edge Function(`push-notify`) |
| 배포 | GitHub Actions → GitHub Pages (SHA-256 저장소) |
| 외부 요청 | Supabase · Google Calendar API 두 곳뿐 (CDN·분석 도구 없음, 글꼴도 저장소에 넣어 직접 부름) |

---

## 2. 폴더 구조

```text
couples_budget/
├─ index.html                     # Vite 진입 HTML (title·manifest·아이콘·theme-color)
├─ vite.config.ts                 # base: './' — Pages 하위 경로와 파일 직접 열기 모두 대응
├─ .env.example                   # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / VITE_VAPID_PUBLIC_KEY
├─ .github/workflows/deploy.yml   # main 푸시 → tsc && vite build → Pages
├─ public/
│  ├─ manifest.json               # PWA (name·short_name·theme #FCE9F5·background #FFD1E5·standalone·192/512 아이콘)
│  ├─ sw.js                       # Service Worker — push · notificationclick
│  ├─ icon-192.png, icon-512.png  # PWA 아이콘 (apple-touch-icon.png에서 생성)
│  ├─ apple-touch-icon.png, favicon.svg
│  ├─ about.html                  # 서비스 소개 (토스 모던 블루, 반응형)
│  ├─ privacy.html                # 개인정보처리방침
│  └─ terms.html                  # 서비스 이용약관
├─ supabase/
│  ├─ phase3.sql                  # Phase 3 SQL (profiles·역할·공유 링크·푸시·일정 시간)
│  ├─ app_release.sql             # 배포 버전 플래그 표 (app_release, 한 줄) + RLS
│  └─ functions/push-notify/index.ts  # Web Push 발송 Edge Function
├─ src/
│  ├─ App.tsx                     # 세션→동의→워크스페이스→화면(budget/calendar/settings)→공유 링크
│  ├─ main.tsx                    # React 루트 + 서비스 워커 등록
│  ├─ index.css                   # 디자인 시스템 — 토스 모던 토큰(:root 변수) + 화면 스타일 (라이트/다크)
│  ├─ assets/fonts/               # 나눔스퀘어라운드 woff2 4굵기 + LICENSE — CDN 없이 빌드에 포함
│  ├─ types.ts
│  ├─ lib/
│  │  ├─ supabase.ts              # 클라이언트·인증·CRUD·멤버·프로필·공유 링크·푸시 저장
│  │  ├─ entries.ts               # 행↔화면 변환, 검증, 정렬, 집계, 검색
│  │  ├─ roles.ts                 # owner/editor/viewer 해석 (예전 'member' → editor)
│  │  ├─ gcal.ts                  # Google Calendar API (list/create/update/delete)
│  │  ├─ push.ts                  # pushManager.subscribe / unsubscribe
│  │  ├─ consent.ts               # 방침·약관 동의 (이메일별 localStorage)
│  │  ├─ share.ts                 # 클립보드 복사 · navigator.share
│  │  ├─ babyPlan.ts              # 2세 계획 준비 저장값(항목별 rb_baby_chk:<id> · rb_baby_due · cb_baby_step)
│  │  ├─ ddays.ts                 # 일정관리 D-day 값(localStorage rb_ddays) · ddayBadge · sortDDays
│  │  ├─ people.ts, categories.ts, holidays.ts, format.ts, csv.ts, version.ts
│  └─ components/
│     ├─ Login.tsx, ConsentGate.tsx, LoadingScreen.tsx
│     ├─ SidePanel.tsx            # ① 가계부 ② 일정관리 ③ 2세 계획 준비 ④ 여행계획 ⑤ ⚙️ 설정(dr-sec-plain 구분선 아래 한 줄, 상위 제목 없음) + 바닥 안내 스택
│     ├─ BabyPlanView.tsx         # 2세 계획 준비 — 3단계 스텝퍼·체크리스트·지원금·검진 접종 (data/babyPlan.ts, lib/babyPlan.ts)
│     ├─ TravelPlanView.tsx       # 여행계획 — 🇮🇹 이탈리아 여행 샘플 목업: 여행 목록 ↔ 상세 6카테고리(일정·교통·예약·식비·체크·경비) + 항목 추가 팝업 + 경비 자동 연동, data/tripItaly.ts
│     ├─ DDaySection.tsx          # 일정관리 대시보드(sched-hero) 안 D-day — 작은 태그 + 추가·수정·삭제 팝업(lib/ddays.ts, localStorage rb_ddays)
│     ├─ SummaryCard.tsx, ExpenseCalendar.tsx, DayEntries.tsx   # 대시보드·지출 달력·고른 날 세부 내역
│     ├─ EntryForm.tsx, EntryList.tsx, EntryRow.tsx, AddSheet.tsx, EditSheet.tsx, DatePicker.tsx
│     ├─ ScheduleView.tsx, EventDialog.tsx, SettingsView.tsx
│     ├─ InviteDialog.tsx, RenameLedgerDialog.tsx, ConfirmDialog.tsx
│     ├─ InfoDialog.tsx, ChangelogDialog.tsx  # 소개·방침·약관, 변경이력 팝업
│     ├─ SharedView.tsx           # 1시간 보기 링크(비로그인) 화면
│     └─ PiggyBank.tsx, MonthBar.tsx, CategoryBar.tsx
└─ USER_GUIDE.md                  # → README 사용 안내로 안내
```

---

## 3. 화면·상태 흐름

```text
main.tsx
  └ sw.js 등록 (있으면)
App
  ├ session === undefined           → LoadingScreen (진행 막대)
  ├ session === null                → Login
  ├ session && !hasConsent(email)   → ConsentGate (방침·약관 확인/동의)
  ├ workshop 미준비(!workspaceReady) → LoadingScreen (가계부 목록 조회 중 — '첫 가계부' 깜빡임 없음)
  ├ ?share=<token>                  → SharedView (로그인 없이 읽기 전용, 만료 배지)
  └ 그 밖                           → app (view: budget | calendar | settings)
```

- **view 전환**: 사이드 서랍 화면 이동 칸(① 일정관리 · (🍼 2세 계획 준비) · ② 여행계획 · ③ 설정 — 설정만 상위 제목 없이 구분선 아래 한 줄)에서 고릅니다. `sessionStorage.cb_view`에 기억.
- **🍼 2세 계획 준비 메뉴(기본 숨김)**: 서랍 머리의 리치봉봉 아이콘(`.dr-title`)을 **0.8초 안에 세 번** 누르면 메뉴가 나타나고 다시 세 번이면 숨습니다(`SidePanel.tapBrand()`). 상태는 `localStorage.rb_baby_menu`(`'1'` | `'0'`, 기본 숨김)에 남고, 이미 그 화면(`view==='baby'`)이면 늘 보입니다.
- **로딩 게이트**: `session===undefined` 또는 로그인 후 `workspaceReady===false`인 동안 `LoadingScreen`만 보여 주고, 준비가 끝나면 260ms 흐려진 뒤 화면을 바꿉니다(`.view-fade` = `viewIn` 애니메이션). 조건에는 `ledgers.length === 0`이 함께 붙어, **이미 그려 둔 장부가 있으면 로딩 화면을 다시 띄우지 않습니다**.
- **세션 갱신과 복귀**: `supabase-js`는 `autoRefreshToken`으로 화면이 다시 보일 때 토큰을 새로 받고 `TOKEN_REFRESHED`를 새 세션 객체로 알립니다. `App`의 세션 effect는 `workspaceOwnerRef`로 계정이 같은지 보고, 같으면 `setWorkspaceReady(false)` 없이 `loadWorkspace()`만 조용히 다시 돌립니다(예전에는 여기서 부트가 다시 떠 `로딩중`이 반복됐습니다). `visibilitychange`·`pageshow(persisted)`에서는 `refresh(true)`·`loadCalendar()`로 값만 맞춥니다.
- **역할**: `myRoleIn(members, owner_email, email)` → `owner` / `editor` / `viewer` / `null`. `canWrite = role !== 'viewer'`, `isOwner = role === 'owner'`.
- **실시간**: `subscribeLedger()`가 `budget_entries`·`ledger_members`·`ledgers` 변경을 구독하고 250ms 묶어 다시 읽습니다.

---

## 4. Supabase

### 4.1 프로젝트·환경변수

- 기본값은 공용 프로젝트(commonDB)이고, `.env.local`에 `VITE_SUPABASE_URL`·`VITE_SUPABASE_ANON_KEY`가 있으면 그 값을 씁니다(공개 publishable/anon 키만. **service_role 키는 절대 넣지 않습니다**).
- `supabase/phase3.sql`을 SQL Editor에서 한 번 실행하면 Phase 3 기능이 전부 켜집니다. **실행 전에도 앱은 죽지 않습니다**(아래 4.6).

### 4.2 테이블 (7개)

| 테이블 | 역할 |
| --- | --- |
| `ledgers` | 가계부 한 권 (`name`, `owner_email`) |
| `ledger_members` | 함께 쓰는 사람 (`email`, `display_name`, `role` = owner/editor/viewer) |
| `budget_entries` | 내역 (`tx_type`, `amount`, `tx_date`, `person`, `category`, `memo`, `created_by_email`) |
| `calendar_events` | 일정 (`title`, `start_date`, `end_date`, `is_all_day`, `start_time`, `end_time`, `gcal_id`, `owner_tag`, `synced_at`) |
| `profiles` | 로그인한 사람의 이름 (`email` PK, `display_name`) — 이메일로 이름 찾기 |
| `ledger_share_links` | 1시간 보기 링크 (`token` PK, `ledger_id`, `created_by`, `expires_at`) |
| `push_subscriptions` | 웹 푸시 구독 (`endpoint` PK, `email`, `subscription` jsonb, `notify_budget` · `notify_calendar` — 알림 종류별 수신 설정, 기본 `true`) |

### 4.3 전체 SQL

> 아래는 Phase 2 + Phase 3 를 합친 최종 형태입니다. 실제 파일은 `supabase/phase3.sql`(Phase 3분)이고, Phase 2 부분은 초기 구축 때 한 번 실행했습니다. 여러 번 실행해도 되도록 `if not exists` / `drop ... if exists` 로 적었습니다.

```sql
-- ────────────────────────────────────────────── 테이블
create table if not exists public.ledgers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_email text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.ledger_members (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  email text not null,
  display_name text not null,
  role text not null default 'editor' check (role in ('owner','editor','viewer')),
  created_at timestamptz not null default now(),
  unique (ledger_id, email)
);

create table if not exists public.budget_entries (
  id text primary key,
  ledger_id uuid references public.ledgers(id) on delete cascade,
  tx_type text not null check (tx_type in ('expense','income')),
  amount integer not null,
  tx_date date not null,
  person text not null,
  category text not null,
  memo text not null default '',
  created_by_email text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.calendar_events (
  id text primary key,
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  title text not null,
  start_date date not null,
  end_date date not null,
  is_all_day boolean not null default true,
  start_time text,
  end_time text,
  gcal_id text,
  owner_tag text not null default '',
  created_by text not null default '',
  synced_at timestamptz not null default now()
);

create table if not exists public.profiles (
  email text primary key,
  display_name text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.ledger_share_links (
  token text primary key,
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  created_by text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.ledger_share_links add column if not exists created_by text not null default '';
create index if not exists ledger_share_links_expires_idx on public.ledger_share_links (expires_at);

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  email text not null,
  subscription jsonb,
  p256dh text,
  auth text,
  notify_budget boolean not null default true,
  notify_calendar boolean not null default true,
  created_at timestamptz not null default now()
);

-- ────────────────────────────────────────────── 멤버·역할 판별 함수
create or replace function public.is_ledger_member(target_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.ledger_members
    where ledger_id = target_id
      and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create or replace function public.is_ledger_owner(target_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.ledgers
    where id = target_id
      and lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create or replace function public.ledger_role(target_id uuid)
returns text language sql security definer stable set search_path = public as $$
  select role from public.ledger_members
  where ledger_id = target_id
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

create or replace function public.can_view_ledger(target_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select public.is_ledger_member(target_id) or public.is_ledger_owner(target_id);
$$;

create or replace function public.can_edit_ledger(target_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select public.is_ledger_owner(target_id)
      or public.ledger_role(target_id) in ('owner','editor');
$$;

-- ────────────────────────────────────────────── RLS 정책
alter table public.ledgers            enable row level security;
alter table public.ledger_members     enable row level security;
alter table public.budget_entries     enable row level security;
alter table public.calendar_events    enable row level security;
alter table public.profiles           enable row level security;
alter table public.ledger_share_links enable row level security;   -- 정책 없음: RPC 만
alter table public.push_subscriptions enable row level security;

-- 가계부
create policy "member_ledgers_select" on public.ledgers
  for select using (public.can_view_ledger(id));
create policy "member_ledgers_insert" on public.ledgers
  for insert with check (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email','')));
create policy "member_ledgers_update" on public.ledgers
  for update using (public.can_edit_ledger(id));
create policy "member_ledgers_delete" on public.ledgers
  for delete using (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email','')));

-- 멤버 (초대·권한·내보내기)
create policy "read_members" on public.ledger_members
  for select using (public.can_view_ledger(ledger_id));
create policy "insert_members" on public.ledger_members
  for insert with check (public.can_view_ledger(ledger_id));
create policy "update_members" on public.ledger_members
  for update using (public.is_ledger_owner(ledger_id) and role <> 'owner')
  with check (public.is_ledger_owner(ledger_id) and role <> 'owner');
create policy "delete_members" on public.ledger_members
  for delete using (
    public.is_ledger_owner(ledger_id)
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email',''))
  );

-- 내역: 보기=멤버, 쓰기=owner·editor
create policy "read_budget"   on public.budget_entries for select using (public.can_view_ledger(ledger_id));
create policy "insert_budget" on public.budget_entries for insert with check (public.can_edit_ledger(ledger_id));
create policy "update_budget" on public.budget_entries for update using (public.can_edit_ledger(ledger_id)) with check (public.can_edit_ledger(ledger_id));
create policy "delete_budget" on public.budget_entries for delete using (public.can_edit_ledger(ledger_id));

-- 일정: 같은 규칙
create policy "read_calendar"   on public.calendar_events for select using (public.can_view_ledger(ledger_id));
create policy "insert_calendar" on public.calendar_events for insert with check (public.can_edit_ledger(ledger_id));
create policy "update_calendar" on public.calendar_events for update using (public.can_edit_ledger(ledger_id)) with check (public.can_edit_ledger(ledger_id));
create policy "delete_calendar" on public.calendar_events for delete using (public.can_edit_ledger(ledger_id));

-- 프로필: 내 것만 쓰고, 읽기는 본인 것 (다른 사람 이름은 RPC)
create policy "profiles_self_read"   on public.profiles for select using (lower(email) = lower(coalesce(auth.jwt() ->> 'email','')));
create policy "profiles_self_insert" on public.profiles for insert with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email','')));
create policy "profiles_self_update" on public.profiles for update using (lower(email) = lower(coalesce(auth.jwt() ->> 'email',''))) with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email','')));

-- 푸시 구독: 내 것만
create policy "push_own_read"   on public.push_subscriptions for select using (lower(email) = lower(coalesce(auth.jwt() ->> 'email','')));
create policy "push_own_write"  on public.push_subscriptions for insert with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email','')));
create policy "push_own_update" on public.push_subscriptions for update using (lower(email) = lower(coalesce(auth.jwt() ->> 'email',''))) with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email','')));
create policy "push_own_delete" on public.push_subscriptions for delete using (lower(email) = lower(coalesce(auth.jwt() ->> 'email','')));

-- ────────────────────────────────────────────── RPC
-- 이메일로 가입한 사람 이름 찾기 (초대 창)
create or replace function public.find_user_by_email(target_email text)
returns table (email text, display_name text)
language sql security definer stable set search_path = public as $$
  select p.email, p.display_name
  from public.profiles p
  where lower(p.email) = lower(coalesce(target_email, ''))
    and coalesce(auth.jwt() ->> 'email', '') <> ''
  limit 1;
$$;
grant execute on function public.find_user_by_email(text) to authenticated;

-- 1시간(최대 24시간) 보기 링크 만들기
create or replace function public.create_share_link(target_ledger uuid, minutes integer default 60)
returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  new_token text;
  expires_ts timestamptz := now() + make_interval(mins => greatest(1, least(coalesce(minutes, 60), 1440)));
begin
  if not public.can_view_ledger(target_ledger) then
    raise exception 'not a ledger member' using errcode = '42501';
  end if;
  delete from public.ledger_share_links where expires_at < now() - interval '1 day';
  -- pgcrypto 없이도 돌도록 UUID 두 개를 이어 붙인 64자 토큰
  new_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.ledger_share_links (token, ledger_id, created_by, expires_at)
  values (new_token, target_ledger, coalesce(auth.jwt() ->> 'email', ''), expires_ts);
  return query select new_token, expires_ts;
end;
$$;
grant execute on function public.create_share_link(uuid, integer) to authenticated;

-- 비로그인 방문자가 토큰으로 장부 한 벌 받기 (이메일은 빼고 이름만)
create or replace function public.get_shared_ledger(share_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  link public.ledger_share_links%rowtype;
  led public.ledgers%rowtype;
begin
  select * into link from public.ledger_share_links where token = share_token;
  if not found then return jsonb_build_object('valid', false, 'reason', 'missing'); end if;
  if link.expires_at <= now() then return jsonb_build_object('valid', false, 'reason', 'expired'); end if;
  select * into led from public.ledgers where id = link.ledger_id;
  if not found then return jsonb_build_object('valid', false, 'reason', 'missing'); end if;
  return jsonb_build_object(
    'valid', true,
    'ledger', jsonb_build_object('id', led.id, 'name', led.name, 'owner_email', led.owner_email, 'created_at', led.created_at),
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'ledger_id', m.ledger_id, 'display_name', m.display_name, 'role', m.role) order by m.created_at)
      from public.ledger_members m where m.ledger_id = led.id), '[]'::jsonb),
    'entries', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'ledger_id', e.ledger_id, 'tx_type', e.tx_type, 'amount', e.amount,
        'tx_date', e.tx_date, 'person', e.person, 'category', e.category, 'memo', e.memo,
        'created_at', e.created_at) order by e.tx_date desc, e.created_at desc)
      from public.budget_entries e where e.ledger_id = led.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(c) order by c.start_date)
      from public.calendar_events c where c.ledger_id = led.id), '[]'::jsonb),
    'expires_at', link.expires_at
  );
end;
$$;
grant execute on function public.get_shared_ledger(text) to anon, authenticated;

-- ────────────────────────────────────────────── 트리거 · Realtime
-- 마지막 멤버가 나가면 가계부와 내역까지 정리
create or replace function public.delete_empty_ledger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.ledger_members where ledger_id = old.ledger_id) then
    delete from public.ledgers where id = old.ledger_id;
  end if;
  return old;
end $$;

drop trigger if exists trg_delete_empty_ledger on public.ledger_members;
create trigger trg_delete_empty_ledger
after delete on public.ledger_members
for each row execute function public.delete_empty_ledger();

alter publication supabase_realtime add table public.budget_entries, public.ledgers, public.ledger_members;
```

### 4.4 역할 규칙 정리

| 역할 | 내역 보기 | 내역·일정 쓰기 | 초대 | 권한 변경·내보내기 | CSV |
| --- | --- | --- | --- | --- | --- |
| `owner` | O | O | O | O | O |
| `editor` | O | O | O | X | X |
| `viewer` | O | X (RLS 차단) | X | X | X |

- 예전 데이터의 `role='member'`는 앱에서 `editor`로 읽습니다(`src/lib/roles.ts`). SQL을 실행할 때 `update ledger_members set role='editor' where role='member'`와 check 제약 변경이 함께 들어갑니다.
- 앱은 DB 제약이 아직 예전(`owner`,`member`)이어도 `editor` insert/update가 거부되면 `member`로 한 번 더 시도합니다.

### 4.5 Realtime · 동시 편집

- `subscribeLedger`가 `postgres_changes`를 `ledger_id`로 걸러 구독합니다.
- 변경이 오면 250ms 디바운스 후 `fetchEntries` + `fetchMembers`를 다시 읽습니다.
- `visibilitychange`·60초 주기로도 조용히 다시 읽습니다.

### 4.6 SQL 실행 전 fallback (중요)

| 기능 | SQL 전 | SQL 후 |
| --- | --- | --- |
| 초대·역할 | `role:'editor'` 거부 시 `'member'`로 저장. viewer는 UI만 읽기 전용 | owner/editor/viewer 그대로 저장 |
| 이메일 이름 찾기 | RPC 없음 → `profiles` 조회 → 실패 시 직접 이름 입력 | `find_user_by_email` |
| 1시간 보기 링크 | `create_share_link` 없음 → `ledger_share_links` 직접 insert → 표도 없으면 토스트 "Supabase SQL 준비 후에 쓸 수 있어요" | RPC |
| 보기 링크 열기 | RPC 없음 → '아직 열 수 없어요' 화면 | 읽기 전용 대시보드 |
| 푸시 저장 | `push_subscriptions` 없음 → `save-failed` 안내 | 구독 저장 |
| 알림 종류 설정 | `notify_budget` · `notify_calendar` 칸 없음 → 종이 되돌리고 `not-ready` 안내 (`push_prefs.sql` 실행 전까지) | 구독별 가계부/일정 알림 개별 토글 저장 |
| 일정 시간 | `start_time` 등 컬럼 없음 → 그 칸만 빼고 저장(종일 일정으로) | 시간까지 저장 |

---

## 5. Google OAuth · Google Calendar 연동

### 5.1 Google Cloud Console

1. <https://console.cloud.google.com> → 프로젝트 선택 → **API 및 서비스 → 라이브러리**에서 **Google Calendar API** 사용 설정.
2. **OAuth 동의 화면**
   - 앱 이름: `리치봉봉`, 사용자 지원 이메일: `thrkfl00@gmail.com`
   - 범위(scopes): `openid`, `email`, `profile`, `https://www.googleapis.com/auth/calendar.events`
   - 테스트 상태면 **테스트 사용자**에 함께 쓸 사람들의 Gmail 주소를 넣습니다.
   - 앱 아이콘·개인정보처리방침 URL(`https://shcheon.github.io/couples_budget/privacy.html`)·이용약관 URL(`.../terms.html`)은 브랜딩 화면에 넣습니다.
3. **사용자 인증 정보 → OAuth 클라이언트 ID 만들기(웹 애플리케이션)**
   - 승인된 자바스크립트 원본: `https://shcheon.github.io`
   - 승인된 리디렉션 URI: `https://kerajdixknoosmqlbmgi.supabase.co/auth/v1/callback`
4. 만든 **클라이언트 ID / 보안 비밀**을 Supabase → **Authentication → Providers → Google** 에 넣고 Enable.

### 5.2 Supabase 인증 설정

- **Authentication → URL Configuration**
  - Site URL: `https://shcheon.github.io/couples_budget/`
  - Redirect URLs: `https://shcheon.github.io/couples_budget/**`
- **Providers → Google → Authorized scopes** 에 `https://www.googleapis.com/auth/calendar.events` 를 함께 적어 두면 재인증이 매끄럽습니다.
- 평소 로그인에는 캘린더 권한을 **넣지 않습니다**(권한이 막힌 환경에서 로그인 자체가 깨지지 않게). 일정관리/설정의 **`Google 캘린더 연결`** 버튼만 `scopes`를 붙여 다시 인증합니다.
- 이메일 로그인 보조: **Email Templates → Magic Link** 에 `{{ .Token }}`(6자리)와 `{{ .ConfirmationURL }}`을 함께 넣습니다.

### 5.3 앱 쪽 동작

- `signInWithGoogle({ calendar: true })` → `signInWithOAuth` + `scopes` + `prompt: 'select_account consent'`.
- 돌아오면 `session.provider_token`을 `sessionStorage.cb_gcal_token`에 50분간 보관(`src/lib/gcal.ts`).
- `listGcalEvents(token, from, to)` — `GET /calendar/v3/calendars/primary/events?timeMin&timeMax&singleEvents=true&orderBy=startTime&timeZone=Asia/Seoul` (최대 4페이지).
- 일정 저장/수정/삭제 — `POST/PATCH/DELETE /calendars/primary/events[/id]`. 종일 일정은 `start.date`/`end.date`(다음 날), 시간 일정은 `dateTime` + `timeZone: Asia/Seoul`.
- 받아 온 일정은 화면에 바로 합치고, `calendar_events`에도 조용히 미러링합니다(한 달에 한 번, `mirroredRef`). 토큰이 없으면 `calendar_events` 캐시만 보여 주고 'Google 캘린더 연결' 안내를 띄웁니다.
- 401/403이면 `GcalAuthError` → 토큰을 지우고 "연결이 만료됐어요. 다시 연결해 주세요" 안내. 일정관리 대시보드(`.sched-hero-top`)에는 연동 전·만료·권한 부족일 때만 작은 알약 버튼 `Google Calendar 연결하기`(`.sched-gcal-link`)가 보이고(누르면 `onConnectGoogle`), 정상 연결되면 숨습니다(달력 머리 `Google 연결됨` 배지만 표시). 예전 `gcal-banner` 띠는 없앴습니다.
- **설정(`SettingsView`)의 구글 캘린더 줄 → 팝업** — 기본 화면에는 `구글 캘린더` 한 줄과 상태 배지(`연동됨` / `미연결` / `재연결 필요` / `해제됨`)만, 줄을 누르면 `SettingsDialog` 팝업이 열려 `구글 캘린더 연동하기`(= `connectGoogleCalendar`, `calendar.events` + `calendar.readonly`) / `다시 연동하기` / `연동 해제`(한 번 더 확인)를 고릅니다.
- **설정의 비밀번호 줄(`PasswordRow`) → 팝업** — 구글 OAuth로 가입한 계정에는 비밀번호가 없으므로 `updatePassword`(`supabase.auth.updateUser({ password })`)로 붙입니다. 저장되면 줄 오른쪽에 `설정됨` 배지가 붙고, 피클 미니앱에서 이메일+비밀번호로 로그인할 수 있으며 구글 로그인은 그대로 동작합니다.
- `연동 해제`는 `sessionStorage.cb_gcal_token`만 지우고 `localStorage.cb_gcal_released = '1'`을 남깁니다. 세션에 남아 있는 `session.provider_token`이 화면을 새로 열 때 다시 담겨 저절로 붙는 것을 막는 표시이고, 표(`calendar_events`)에 미러링해 둔 일정은 지우지 않습니다. `연동하기`를 누르면 이 표시를 지우고 다시 `signInWithGoogle({ calendar: true })`로 권한을 받습니다.

### 5.4 앱 게시(publishing)

- 테스트 모드에서는 **테스트 사용자에 추가된 계정만** 로그인할 수 있습니다. 두 사람만 쓴다면 테스트 상태로 충분합니다.
- 외부에 공개하려면 OAuth 동의 화면에서 **앱 게시(Publish)** → `calendar.events`는 민감 범위라 Google 검증이 필요할 수 있습니다(개인정보처리방침·이용약관 URL, 데모 영상, 범위 사용 사유 제출). 검증 전에는 "확인되지 않은 앱" 경고가 뜨고, 고급 → 계속으로 진행할 수 있습니다.
- 게시 후에도 개인정보처리방침·이용약관 페이지는 `public/privacy.html`·`public/terms.html` 주소를 그대로 쓰면 됩니다.

---

## 6. PWA · Web Push

### 6.1 PWA

- `public/manifest.json`: `name` 리치봉봉, `short_name` 리치봉봉, `display: standalone`, `theme_color` `#F2F4F6` / `background_color` `#FFD1E5`, 아이콘 192/512.
- `index.html`에 `<link rel="manifest">`, `apple-mobile-web-app-*` 메타.
- `src/main.tsx`에서 `navigator.serviceWorker.register('./sw.js')` (실패해도 앱은 그대로).
- `public/sw.js`: `push` → `showNotification(title, {body, icon, data:{url}})` / `notificationclick` → 열린 창 focus 또는 `openWindow`.

### 6.2 VAPID · 구독

1. `npx web-push generate-vapid-keys`
2. 빌드에 `VITE_VAPID_PUBLIC_KEY=<공개키>` (GitHub Actions면 repo variable → workflow env).
3. 설정 → **알림** 팝업의 스위치 → `Notification.requestPermission()` → `pushManager.subscribe({userVisibleOnly:true, applicationServerKey})` → `push_subscriptions` upsert(키: `endpoint`, 지금 고른 `notify_budget` · `notify_calendar` 포함).
4. 끄면 `subscription.unsubscribe()` + 표에서 삭제.
5. **받을 알림** 토글 — `가계부 알림`(`notify_budget`) · `일정 알림`(`notify_calendar`)을 구독 행에 저장(`updatePushSubscriptionPrefs` → `update ... eq endpoint`). 설정은 이 기기의 구독 행과 `localStorage(rb_push_prefs)`에 함께 남고, 앱을 열 때 띄우는 **오늘 일정** 기기 알림(`notifyTodayEvents`)은 `calendar` 설정을 따른다. 토글 저장이 실패하면(`not-ready` 등) 화면을 이전 값으로 되돌리고 안내합니다. 칸이 생기기 전의 구독 행(또는 `null`)은 켜짐으로 읽습니다.

### 6.3 Edge Function `push-notify`

`supabase/functions/push-notify/index.ts`

- 배포된 함수 이름은 `push-on-budget-entry` 이고, 앱의 `설정 → 테스트 알림 보내기`(`src/lib/push.ts`)도 이 함수의 `test` 모드를 부릅니다.

- Supabase **Database Webhook**(`budget_entries` / `INSERT`)이 `{type, table, record}` 를 POST.
- 서비스 롤 키로 `ledger_members`에서 같은 `ledger_id`의 이메일을, `push_subscriptions`에서 구독을 읽습니다(글쓴이 이메일은 제외).
- 구독 행의 알림 종류 설정을 확인해 선택된 구독에만 보냅니다 (`supabase/push_prefs.sql` 로 칸 추가, v1.18.53) — `notify_budget`(가계부 새 내역) · `notify_calendar`(매일 아침 오늘 일정, `{calendarToday:true}` cron). 칸이 없거나 `null` 이면 켜진 것으로 보고, 칸이 아직 없는 표에서는 예전처럼 모든 알림을 보냅니다. `test` 모드는 설정과 상관없이 보냅니다.
- `web-push`(`npm:web-push@3.6.7`)로 아래 형태로 발송 — 아이폰 배너에서 잘리지 않도록 짧게 보냅니다.
  - `title`: 가계부명 (이름을 못 읽으면 `리치봉봉`)
  - `body`: `승현, 지출 : 12,000원 기입완료` (수입이면 `수입`, 카테고리·메모는 넣지 않습니다)
  - `url`: `APP_URL/?ledger=…`
  - 내역을 쓴 사람 본인(같은 이메일)에게는 보내지 않습니다. `created_by_email`이 비어 있으면 `person`(작성자 이름)과 멤버 `display_name`이 같거나 끝자리가 같을 때(예: `천승현` vs `승현`) 본인으로 봅니다.
- 대시보드에 배포한 `push-on-budget-entry` 코드는 이 파일(`push-notify/index.ts`)과 같게 유지합니다. 둘이 다르면 알림이 가지 않거나 옛 문구로 나갑니다.
- 404/410 구독은 지웁니다.

배포:

```bash
# 1) SQL Editor — supabase/push_prefs.sql 전체 실행 (notify_budget · notify_calendar 칸)
# 2) Edge Function 재배포 — 대시보드에서 push-on-budget-entry 코드에 index.ts 붙여넣기, 또는:
supabase functions deploy push-notify --no-verify-jwt
supabase secrets set \
  VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... \
  VAPID_SUBJECT=mailto:thrkfl00@gmail.com \
  APP_URL=https://shcheon.github.io/couples_budget/
```

Webhook: Supabase → Database → Webhooks → 테이블 `budget_entries`, 이벤트 `INSERT`, 타입 `Supabase Edge Function`, 함수 `push-notify`.

> `VAPID` 키가 없으면 설정 → 알림 팝업에 "VAPID 키를 먼저 설정해야 켤 수 있어요" 안내가 뜨고 스위치는 비활성입니다.

---

## 7. 배포 (GitHub Pages · SHA-256)

`.github/workflows/deploy.yml`

- 트리거: `main` push / 수동 실행.
- `permissions`: `contents: read`, `pages: write`, `id-token: write`.
- 체크아웃이 특이합니다. 저장소가 **SHA-256 객체 형식**이라 `actions/checkout` 대신 직접:

```bash
git init -b main --object-format=sha256
git remote add origin https://x-access-token:${{ secrets.GITHUB_TOKEN }}@github.com/${{ github.repository }}.git
git fetch --depth=1 origin ${{ github.sha }}
git checkout FETCH_HEAD
```

- Node 20 → `npm install` → `npm run build`(`tsc && vite build`) → `actions/upload-pages-artifact` (`dist`) → `actions/deploy-pages`.
- `vite.config.ts`의 `base: './'` 덕분에 하위 경로(`/couples_budget/`)에서도 자산이 맞고, `?share=` 쿼리도 그대로 동작합니다.
- **배포 버전 플래그**: 배포가 끝나면 `Record release version in Supabase` 단계가 commonDB `public.app_release`(id=1)에 `version`·`commit_sha`·`updated_at`을 upsert 합니다(`Prefer: resolution=merge-duplicates`).
  - 버전은 build 잡의 `Read app version` 단계가 `src/lib/version.ts`의 `APP_VERSION`에서 읽어 `needs.build.outputs.version`으로 넘깁니다(없으면 `public/changelog.json`의 첫 버전).
  - 쓰기는 `secrets.SUPABASE_SERVICE_ROLE_KEY`(GitHub 저장소 Secrets)로만. 시크릿이 없으면 실패하지 않고 그 단계만 건너뜁니다.
  - 표는 `supabase/app_release.sql`을 SQL Editor에서 한 번 실행해 만듭니다. 읽기는 anon·authenticated 모두 허용:

```bash
curl -s 'https://kerajdixknoosmqlbmgi.supabase.co/rest/v1/app_release?id=eq.1' \
  -H 'apikey: sb_publishable_4AKCex__7A44oZdNKWtpKg_2vTqu0YX'
```

- 배포 확인:

```bash
gh run list -R shcheon/couples_budget --limit 3
gh run watch <run-id> -R shcheon/couples_budget
```

---

## 8. 피클 미니앱 연동

같은 DB를 보는 피클 앱용 미니앱: `mini-apps/couple-budget/index.html` + `app.py`
(ID `251e7832-4570-4716-a20e-c438f4dc078d`, 제목 "부부 가계부" → 화면 브랜드는 "리치봉봉").

- 미니앱 페이지는 외부 네트워크가 막혀 있어 Supabase를 직접 부르지 못합니다. `app.py`가 로그인 세션을 사람별 SQLite(`X-User` 해시)에 보관하고, 사용자의 `access_token`으로 Supabase REST를 호출해 RLS를 그대로 통과합니다.
- 미니앱에서 이메일+비밀번호로 로그인하려면, 그 계정에 비밀번호가 있어야 합니다. 구글 OAuth로 가입한 계정은 웹·미니앱 **설정 → 비밀번호 설정** 버튼(모달 팝업)에서 한 번 정해 두면 됩니다(또는 아래 이메일 링크·6자리 코드 로그인).
- 구글 캘린더 동기화는 `app.py`가 `gog calendar events --readonly`로 3시간에 한 번 가져와 `calendar_events`에 넣습니다(`owner_tag` personal/family). 직접 넣은 일정(`owner_tag=local`)은 동기화가 지우지 않습니다.

| 미니앱 경로 | 하는 일 |
| --- | --- |
| `POST api/auth/start` · `api/auth/verify` · `api/auth/verify-link` · `api/auth/out` | 이메일 링크·6자리 코드 로그인, 로그아웃 |
| `POST api/auth/update-password` | 설정 모달 — 세션 토큰으로 Supabase `/auth/v1/user` 비밀번호 설정·변경 |
| `GET api/state` | 로그인 여부 + 가계부·멤버 목록 |
| `GET/POST/DELETE api/entries…` | 내역 읽기·저장·삭제 |
| `POST api/ledgers` · `PATCH api/ledgers/<id>` | 만들기 · 이름 바꾸기 |
| `GET api/ledgers/<id>/members` · `POST` · `PATCH` · `DELETE` | 멤버 목록·초대·권한 바꾸기·내보내기·나가기 |
| `POST api/lookup-user` | 이메일로 가입자 이름 찾기 |
| `POST api/share` | 1시간 보기 링크 만들기 (`create_share_link` RPC) |
| `GET api/calendar?sync=1` · `POST api/calendar` · `DELETE api/calendar/<id>` | 일정 읽기(+구글 동기화) · 추가/수정 · 삭제 |
| `GET api/load` | 모두에게 가는 기본 응답(개인 자료 없음) — 보기 링크·점검용 |

배포·확인:

```bash
mini-app update 251e7832-4570-4716-a20e-c438f4dc078d \
  --file mini-apps/couple-budget/index.html --seen <marker>
mini-app call 251e7832-4570-4716-a20e-c438f4dc078d GET api/load --shared
```

---

## 9. 개발 메모

- **진행률**은 예산이 아니라 **이번 달 수입 대비 지출**입니다.
- **일정관리 목록**: 날짜를 고르지 않으면 그 달 전체 일정(`eventsInMonth`), 날짜를 누르면 그 날만(`eventsOn`), 한 번 더 누르거나 `전체 보기`면 전체로. 달을 넘기면 선택이 풀립니다. 가계부 화면(대시보드·지출 달력·1시간 보기 링크)에는 일정을 보여 주지 않고 `일정관리`에서만 보여 줍니다.
- **날짜 색**: `src/lib/holidays.ts` 한 표(2025~2027). 임시공휴일은 `'YYYY-MM-DD': '이름'` 한 줄 추가.
- **지출 달력**: `ExpenseCalendar.tsx`가 `tx_date`별 지출 합계를 내 날짜 아래에 `-24,960` / `-2.5만`으로 표기. 날짜를 누르면 `dayFilter`가 그 날을 가리키고, 달력 바로 아래 `DayEntries`가 그 날 세부 내역(지출·수입 합계, 내역 목록 — 누르면 `EditSheet`, 빈 날 안내 + `이 날 추가`)을 보여 줍니다. 한 번 더 누르거나 `전체 보기`로 `dayFilter`를 비웁니다. 아래 `내역` 목록(`EntryList`)은 `dayFilter`와 무관하게 이 달 전체를 보여 줍니다.
- **내역 추가**: 메인 화면에 펼쳐 둔 `내역 추가` 카드는 없앴습니다. 오른쪽 아래 `+`(`fab`)가 `AddSheet`를 열고, `AddSheet`·`EditSheet`가 같은 `EntryForm`을 씁니다. `dayFilter`가 있으면 추가 시트의 날짜 기본값이 그 날입니다.
- **카테고리**: `src/lib/categories.ts`(이름·색). 아이콘은 `src/components/Icons.tsx`의 `CategoryIcon`이 이름으로 고릅니다. 수입에는 `잔액이월` 태그가 있습니다(지난달 잔액을 이번 달로 넘길 때).
- **디자인 토큰**: `src/index.css` `:root` — 바탕 `#F2F4F6`, 카드 `#FFFFFF`, 글자 `#191F28`/`#4E5968`/`#8B95A1`, 선 `#E5E8EB`, 액센트 `#3182F6`(진한 `#1B64DA`, 연한 칩 `#E8F3FF`), 수입 파랑·지출 `#F04452`. 카드 라운드 22~26px. 색 판 위 흰 알약의 글씨는 `--cal-on-white`(#5B3FB5) · `--trip-on-white`(#B8642A) — 다크에서도 흰 바탕이라 고정값을 씁니다.
- **화면 모드(테마)**: `src/lib/theme.ts` — `localStorage.rb_theme`(`'light'` | `'dark'`, 기본 `light`). 설정의 `화면 모드` 줄 → `SettingsDialog` 팝업(`.set-mode`)에서 고르면 `applyTheme`이 `html[data-theme]`과 `meta[name=theme-color]`(`#FCE9F5` ↔ `#17171C`)를 바로 바꿉니다. 기기 설정(`prefers-color-scheme`)은 **따르지 않습니다** — 다크 토큰은 `index.css`의 `html[data-theme='dark']`에만 있고, 미디어 질의로 감싸지 않습니다. `index.html`의 인라인 부트 스크립트가 첫 그리기 전에 같은 키를 읽어 붙여 깜빡임을 막고, 미니앱(`#themeWrap`)도 같은 키를 씁니다.
- **아이콘**: 화면 아이콘은 `src/components/Icons.tsx`의 라인·듀오톤 SVG(`currentColor`). 이모지를 쓰지 않습니다.
- **첫 사용 안내**: 약관 동의 뒤 계정별 `localStorage.cb_onboarded_v1`(미니앱은 `cb_onboarded:<email>`) 기록이 없으면 `OnboardingDialog`가 한 번 뜹니다.
- **안내 문서**: 로그인·동의 화면·설정·서랍 바닥의 `서비스 소개 / 개인정보처리방침 / 이용약관`은 `src/data/info.ts` + `InfoDialog`로 앱 안 팝업에 띄웁니다. 같은 내용의 정적 페이지(`public/*.html`)는 Google OAuth 브랜딩용으로 유지합니다.
- **제스처**: `App`의 가장자리 터치(dx≥52, 가로 우세)로 사이드 패널을 열고, `SidePanel`의 왼쪽 쓸기로 닫습니다. 모달이 열려(`body.is-locked`) 있으면 열지 않습니다.
- **세션**: 브라우저 `localStorage.cb_auth_v2`, 보기 설정(달·필터·화면)은 `sessionStorage`, 약관 동의는 `localStorage.cb_consent_v1`(이메일별).
- **보기 링크 주소**: `https://shcheon.github.io/couples_budget/?share=<token>` (`src/lib/supabase.ts`의 `SHARE_BASE_URL`).
- **배포 버전**: 지금 배포된 버전은 `src/lib/version.ts`의 `APP_VERSION`이 기준입니다(서랍의 버전 배지·Supabase `app_release` 기록이 모두 이 값).
- **변경이력**: 화면은 `src/data/changelog.ts`(내장 데이터)를 쓰고, 같은 내용을 `public/changelog.json`·`CHANGELOG.md`에 둡니다. 사이드 서랍 아래 `변경이력` 버튼(`APP_VERSION` 배지) → `ChangelogDialog`. 버전을 올릴 때 세 곳을 같이 고치면 됩니다. 항목은 `[Feat]`·`[Fix]`·`[UI]`·`[Style]`·`[Refactor]`·`[Infra]`·`[Docs]` 태그로 시작하는 한 줄이고, 이름은 `src/components/`·`src/lib/` 의 실제 모듈명을 씁니다(백틱은 쓰지 않습니다 — 팝업에 글자 그대로 보이기 때문).
- **문의**: thrkfl00@gmail.com
