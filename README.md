# 부부 가계부 · Couple Budget

세린·승현이 함께 쓰는 **살림 기록 장부**의 웹 프로젝트입니다. **Google 계정으로 로그인**해 여러 가계부를 만들고,
함께 쓸 사람을 이메일로 초대하며, 두 사람이 동시에 봐도 화면이 바로 맞춰지는 React + TypeScript + Vite 앱입니다.

> 📖 **사용법은 [사용자 가이드 보기](./USER_GUIDE.md)** — 로그인, 가계부 만들기·초대, 내역 넣기, 달력, CSV까지 화면 기준으로 설명합니다.

| | |
| --- | --- |
| 스택 | **React 18 + TypeScript + Vite 5 + `@supabase/supabase-js` 2** |
| 저장·인증 | Supabase (`commonDB`) — `auth`(Google OAuth, 보조로 이메일 매직링크) + Postgres + RLS + Realtime |
| 화면 | 모바일 세로(360~430px) 최우선, 넓은 화면에서는 같은 한 줄을 가운데에, 라이트/다크 모드 |
| 배포 | `main` 푸시 → GitHub Actions → GitHub Pages → <https://shcheon.github.io/couples_budget/> |
| 외부 요청 | Supabase 하나뿐 — CDN·폰트·이미지·분석 도구 없음 |

## 이번 버전(Phase 2)에서 더해진 것

1. **Google 로그인(`Google로 계속하기`)** — `signInWithOAuth({ provider: 'google' })`. 메일 발송·비밀번호 없이 버튼 한 번으로 들어갑니다. Google 로그인이 막힌 곳을 위해 **이메일 링크·6자리 코드 로그인**(`signInWithOtp` / `verifyOtp`)을 작은 글씨로 함께 남겼습니다. 어느 쪽이든 그 주소로 처음 들어오면(초대받은 사람) 계정이 그 자리에서 만들어집니다.
2. **다중 가계부** — 왼쪽 서랍에서 가계부를 골라 전환하고, `＋ 새 가계부 만들기`로 하나 더 만들 수 있습니다.
3. **이메일 초대** — `ledger_members`에 이메일·표시 이름을 넣으면, 그 주소로 처음 로그인하는 순간 가계부가 열립니다.
4. **멤버 이름 자동 연동** — 작성자 칩·필터 칩·개인별 지출이 하드코딩된 `승현/세린`이 아니라 `ledger_members.display_name`에서 만들어집니다.
5. **실시간 동기화** — Supabase Realtime(`budget_entries`·`ledger_members`·`ledgers`)을 구독해 새로고침 없이 반영합니다.
6. **내역 검색** — 메모·카테고리·작성자·금액(자릿수 포함)으로 즉시 거릅니다.
7. **가족 일정** — 구글 캘린더(`thrkfl00@gmail.com` + `Family`) 일정을 `calendar_events`로 동기화해 이번 달 일정 카드와 날짜 선택 달력(일정 점·그 날 일정 제목)에 보여 줍니다.
8. **사이드 메뉴 2단 구성** — ① 가계부(목록·새 가계부) ② 설정(계정·로그아웃). `☰`는 스크롤해도 자리를 지키는 고정 버튼이고, 화면 오른쪽 위 `초대`·`나가기`가 가계부 초대와 나가기를 맡습니다(함께 쓰는 사람은 제목 옆 공유 아바타로).

기존 화면(통합 대시보드 `수입 | 지출 | 잔액`, 수입 기준 진행률, 개인별 지출, SVG 도넛, 접이식 `내역 추가`,
토=파랑·일/공휴일=빨강 커스텀 달력, 하단 날짜 색·공휴일명, 모바일 최적화)은 그대로 유지했습니다.

## 폴더 구조

```text
couples_budget/
├─ index.html                  # Vite 진입 HTML (제목·파비콘·meta)
├─ vite.config.ts              # base: './' — Pages 하위 경로와 파일 직접 열기 모두 대응
├─ .env.example                # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 자리
├─ .github/workflows/deploy.yml# main 푸시 → tsc && vite build → Pages 배포
├─ public/                     # favicon.svg · apple-touch-icon.png
├─ pickle-backend/app.py       # (참고용) 예전 피클 미니앱 백엔드 사본
└─ src/
   ├─ main.tsx                 # React 루트
   ├─ App.tsx                  # 세션 → 가계부 → 내역 오케스트레이션, 실시간 구독
   ├─ index.css                # 크림 바탕 · 테라코타 포인트 디자인 시스템 전체
   ├─ types.ts                 # BudgetEntry / Ledger / LedgerMember / CalendarEvent
   ├─ lib/
   │  ├─ supabase.ts           # 클라이언트·인증·RLS 통과 CRUD·Realtime 구독
   │  ├─ entries.ts            # 행↔화면 변환, 검증, 정렬, 집계, 검색
   │  ├─ people.ts             # 멤버 이름 → 색·이니셜·칩 목록
   │  ├─ categories.ts         # 카테고리 10종 + 이모지·색
   │  ├─ holidays.ts           # 2025~2027 공휴일 표, 요일 색
   │  ├─ format.ts             # 금액·날짜·요일 표기
   │  └─ csv.ts                # UTF-8 BOM CSV 내려받기
   └─ components/
      ├─ Login.tsx             # Google로 계속하기 (+ 보조 이메일 링크·6자리 코드)
      ├─ SidePanel.tsx         # ① 가계부 ② 설정 서랍
      ├─ SummaryCard.tsx       # 수입·지출·잔액 → 진행률 → 개인별 → 도넛
      ├─ CalendarCard.tsx      # 이번 달 가족 일정
      ├─ EntryForm.tsx         # 추가·수정 공용 폼 (작성자 칩 동적)
      ├─ EditSheet.tsx         # 아래에서 올라오는 수정 시트
      ├─ EntryList.tsx         # 검색·필터·날짜 구분선·삭제
      ├─ DatePicker.tsx        # 달력(공휴일 색·일정 점·그 날 일정)
      ├─ MonthBar.tsx · CategoryDonut.tsx · ConfirmDialog.tsx · MoneyBag.tsx
```

## DB 스키마 (`commonDB` = Supabase 프로젝트)

인증 사용자 이메일(`auth.jwt() ->> 'email'`)이 `ledger_members.email`과 같을 때만 그 가계부를 읽고 쓸 수 있습니다.

```sql
-- 가계부
create table if not exists ledgers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_email text not null,
  created_at timestamptz not null default now()
);

-- 가계부를 함께 쓰는 사람 (초대 목록이자 작성자 이름의 출처)
create table if not exists ledger_members (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references ledgers(id) on delete cascade,
  email text not null,
  display_name text not null,
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  unique (ledger_id, email)
);

-- 내역 (기존 표에 가계부 연결)
create table if not exists budget_entries (
  id text primary key,
  tx_type text not null check (tx_type in ('expense','income')),
  amount integer not null,
  tx_date date not null,
  person text not null,
  category text not null,
  memo text not null default '',
  created_at timestamptz not null default now()
);
alter table budget_entries
  add column if not exists ledger_id uuid references ledgers(id) on delete cascade,
  add column if not exists created_by_email text not null default '';

-- 구글 캘린더에서 동기화한 일정 (피클 미니앱 백엔드가 채운다)
create table if not exists calendar_events (
  id text primary key,
  ledger_id uuid not null references ledgers(id) on delete cascade,
  title text not null,
  start_date date not null,
  end_date date not null,
  is_all_day boolean not null default true,
  owner_tag text not null default '',
  synced_at timestamptz not null default now()
);
```

### RLS 정책

```sql
-- 멤버 판별 (security definer 라 정책 안에서 안전하게 쓴다)
create or replace function is_ledger_member(target_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from ledger_members
    where ledger_id = target_id
      and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

alter table ledgers enable row level security;
alter table ledger_members enable row level security;
alter table calendar_events enable row level security;

create policy "member_budget" on budget_entries
  for all using (is_ledger_member(ledger_id))
  with check (is_ledger_member(ledger_id));

create policy "member_ledgers_select" on ledgers
  for select using (is_ledger_member(id) or lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email','')));
create policy "member_ledgers_insert" on ledgers
  for insert with check (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email','')));
create policy "member_ledgers_update" on ledgers
  for update using (is_ledger_member(id));
create policy "member_ledgers_delete" on ledgers
  for delete using (lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email','')));

create policy "member_members" on ledger_members
  for all using (is_ledger_member(ledger_id))
  with check (is_ledger_member(ledger_id));

create policy "member_calendar" on calendar_events
  for all using (is_ledger_member(ledger_id))
  with check (is_ledger_member(ledger_id));
```

### 꼭 한 번 더 실행해야 하는 정책 (새 가계부 만들기)

가계부를 새로 만들면 **아직 멤버가 아니어서** 자기 자신을 `owner` 멤버로 넣는 INSERT가 위 정책에 막힙니다.
`＋ 새 가계부 만들기`를 쓰려면 아래 두 문장을 SQL Editor에서 한 번 실행하세요.

```sql
-- 만든 사람은 자기 가계부의 멤버 줄을 넣을 수 있다
create or replace function is_ledger_owner(target_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from ledgers
    where id = target_id
      and lower(owner_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

drop policy if exists "member_members" on ledger_members;
create policy "member_members" on ledger_members
  for all using (is_ledger_member(ledger_id) or is_ledger_owner(ledger_id))
  with check (is_ledger_member(ledger_id) or is_ledger_owner(ledger_id));
```

### 트리거 · Realtime

```sql
-- 마지막 멤버가 나가면 가계부와 그 안의 내역까지 정리
create or replace function delete_empty_ledger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from ledger_members where ledger_id = old.ledger_id) then
    delete from ledgers where id = old.ledger_id;
  end if;
  return old;
end $$;

drop trigger if exists trg_delete_empty_ledger on ledger_members;
create trigger trg_delete_empty_ledger
after delete on ledger_members
for each row execute function delete_empty_ledger();

-- 새로고침 없이 반영
alter publication supabase_realtime add table budget_entries, ledgers, ledger_members;
```

### Supabase 대시보드 설정

- **Authentication → URL Configuration**
  - Site URL: `https://shcheon.github.io/couples_budget/`
  - Redirect URLs: `https://shcheon.github.io/couples_budget/**`
- **Authentication → Providers → Google** (웹 로그인의 기본)
  1. <https://console.cloud.google.com> 에서 프로젝트를 고르고 **OAuth 동의 화면**을 한 번 저장합니다(앱 이름 `부부 가계부`, 사용자 지원 이메일). 테스트 상태라면 **테스트 사용자**에 두 사람의 Gmail 주소를 넣습니다.
  2. **API 및 서비스 → 사용자 인증 정보 → OAuth 클라이언트 ID 만들기(웹 애플리케이션)**
     - 승인된 자바스크립트 원본: `https://shcheon.github.io`
     - 승인된 리디렉션 URI: `https://kerajdixknoosmqlbmgi.supabase.co/auth/v1/callback`
  3. 만들어진 **클라이언트 ID·보안 비밀**을 Supabase **Authentication → Providers → Google** 에 붙여 넣고 **Enable** 후 Save.
  - 켜지기 전에는 로그인 화면에서 `Google로 계속하기`를 눌러도 이동하지 않고 "Google 로그인이 아직 설정되지 않았어요"라고 알려 줍니다(로그인 화면이 `GET /auth/v1/settings`로 미리 확인).
  - Google 계정 이메일이 `ledger_members.email`과 같으면 기존 가계부가 그대로 열립니다. 지금 데이터는 `thrkfl00@gmail.com` 기준이라, 그 주소의 Google 계정으로 들어오면 됩니다.
- **Authentication → Email Templates → Magic Link**: 보조 이메일 로그인을 쓸 때를 위해 메일 본문에 `{{ .Token }}`(6자리 코드)와 `{{ .ConfirmationURL }}`(링크)를 함께 넣어 둡니다.
- **Realtime**: 위 publication 문장이면 충분합니다(테이블 토글도 켜져 있어야 함).

## 로컬 실행

```bash
cd repos/couple-budget
npm install
cp .env.example .env.local     # 값이 비어 있으면 commonDB 기본값을 씁니다
npm run dev                    # http://localhost:5173
npm run build                  # tsc && vite build → dist/
npm run typecheck              # tsc --noEmit
```

`src/lib/supabase.ts`가 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`를 먼저 보고, 비어 있으면 `commonDB` 기본값을 씁니다.
`VITE_*` 값은 빌드에 그대로 들어가는 공개 키(publishable/anon)만 넣습니다. **service_role 키는 절대 넣지 마세요.**

## 배포

`main` 브랜치에 푸시하면 `.github/workflows/deploy.yml`이 Node 20에서 `npm install` → `npm run build` → Pages 업로드까지 수행합니다.

```bash
git add -A
git commit -m "변경 내용"
git push origin main
gh run list -R shcheon/couples_budget --limit 3     # 배포 상태 확인
```

배포 주소: <https://shcheon.github.io/couples_budget/> (`vite.config.ts`의 `base: './'` 덕분에 하위 경로에서도 자산이 맞습니다.)

## 피클 미니앱과의 관계

같은 DB를 보는 **피클 앱용 미니앱**(`mini-apps/couple-budget/`, 페이지 + `app.py`)이 따로 있습니다.
미니앱 페이지는 인터넷이 막혀 있어서 Supabase를 직접 부르지 못하고, `app.py`가 로그인 세션(사람별 SQLite)을 들고
사용자의 `access_token`으로 RLS를 통과합니다. 구글 캘린더 동기화(`gog calendar events`)도 `app.py`가 맡습니다.

| 미니앱 경로 | 하는 일 |
| --- | --- |
| `POST api/auth/start` · `api/auth/verify` · `api/auth/out` | 이메일 코드 보내기·확인·로그아웃 (세션은 서버가 보관) |
| `GET api/state` | 로그인 여부 + 가계부·멤버 목록 |
| `GET/POST/DELETE api/entries…` | 내역 읽기·저장·삭제 |
| `POST api/ledgers` · `api/ledgers/<id>/members` … | 만들기·초대·내보내기·나가기·삭제 |
| `GET api/calendar?sync=1` | `calendar_events` 읽기 + 3시간에 한 번 구글 캘린더 동기화 |
| `GET api/load` | 모두에게 가는 기본 응답(개인 자료 없음) |

## 개발 메모

- **진행률**은 예산이 아니라 **이번 달 수입 대비 지출**입니다(수입 1,000,000 / 지출 250,000 → `750,000원 남음 · 25% 사용`).
- **날짜 색**은 `src/lib/holidays.ts` 한 표에서 나옵니다. 임시공휴일이 생기면 `'YYYY-MM-DD': '이름'` 한 줄만 더하면 됩니다.
- **멤버 색**은 `src/lib/people.ts`가 이름에서 계산합니다(승현=하늘, 세린=피치, 그 밖은 이름 해시로 고정 색).
- **실시간**은 `subscribeLedger()`가 `ledger_id`로 걸러 구독하고, 변경이 오면 250ms 묶어서 다시 읽습니다.
- 세션은 브라우저 `localStorage`(`cb_auth_v2`)에, 보기 설정(고른 달·필터)은 `sessionStorage`에 둡니다.
