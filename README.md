# 함께 쓰는 공용 가계부 · Couple Budget

여럿이 함께 쓰는 **살림 기록 장부**의 웹 프로젝트입니다. **Google 계정으로 로그인**해 여러 가계부를 만들고,
함께 쓸 사람을 이메일로 초대하며, 여럿이 동시에 봐도 화면이 바로 맞춰지는 React + TypeScript + Vite 앱입니다.

> 📖 **사용법은 [사용자 가이드 보기](./USER_GUIDE.md)** — 로그인, 가계부 만들기·초대, 내역 넣기, 달력, CSV까지 화면 기준으로 설명합니다.
> 🏠 **소개 페이지** [/about.html](https://shcheon.github.io/couples_budget/about.html) · **개인정보처리방침** [/privacy.html](https://shcheon.github.io/couples_budget/privacy.html) · **이용약관** [/terms.html](https://shcheon.github.io/couples_budget/terms.html)
> (소스는 `public/about.html` · `public/privacy.html` · `public/terms.html` — 로그인 화면과 설정 서랍, 로그인 직후 동의 화면에서 연결됩니다.)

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

## 이번 버전(Phase 3)에서 더해진 것

1. **로딩·전환** — 인증 확인과 가계부 목록 조회가 끝날 때까지 돈주머니 아이콘 + 진행 막대 로딩 화면만 보여 줍니다(`LoadingScreen`). '첫 가계부 만들기' 화면이 잠깐 스쳐 지나가지 않고, 준비가 끝나면 부드럽게 흐려지며 장부로 바뀝니다(`.view-fade`).
2. **역할 분리 `owner` / `editor` / `viewer`** — 초대할 때 `쓰기 가능` / `읽기 전용`을 고르고, 초대 창 아래에서 함께 쓰는 사람의 권한을 바꾸거나 내보냅니다(만든 사람만). `viewer`는 `+`·수정·삭제·CSV가 화면에서 사라지고, DB RLS(`can_edit_ledger`)에서도 쓰기가 막힙니다.
3. **이메일 이름 조회** — 로그인하면 `profiles`에 내 이름을 upsert하고, 초대 창에서 이메일을 적으면 `find_user_by_email` RPC로 가입한 사람의 이름을 찾아 채워 줍니다. (RPC/표가 없어도 이름을 직접 적어 초대할 수 있습니다.)
4. **1시간 임시 보기 링크** — 오른쪽 아래 `+` 위의 원형 공유 단추 → `create_share_link(minutes: 60)` → `https://shcheon.github.io/couples_budget/?share=<token>`을 클립보드에 복사하고 토스트로 알려 줍니다. 링크로 들어오면 `get_shared_ledger`로 읽기 전용 대시보드·내역을 보여 주고, 위에 `⏱️ 1시간 임시 보기 전용 · N분 남음` 배지가 붙습니다. 만료되면 "만료된 공유 링크예요".
5. **사이드 메뉴 3단** — ① 가계부 ② 일정관리 ③ 설정. 설정 칸에는 함께 쓰는 계정(이메일)·푸시 알림 스위치·약관/방침 링크·로그아웃만 둡니다.
6. **일정관리** — 월간 달력(토 파랑, 일·공휴일 빨강 + 공휴일명)과 고른 날 일정 목록, 일정 추가/수정/삭제. `Google 캘린더 연결`을 누르면 `calendar.events` 권한으로 다시 인증하고, `session.provider_token`으로 Google Calendar API를 직접 읽고 씁니다(토큰이 없으면 `calendar_events` 캐시만 표시 + 연결 안내).
7. **가계부 이름 바꾸기** — 제목 옆 ✏️(쓰기 권한이 있을 때) → `ledgers.name` 업데이트.
8. **PWA · 웹 푸시 준비** — `public/manifest.json`(테마 `#F9F6EF`, `display: standalone`), `public/sw.js`(`push` · `notificationclick`), 설정의 `푸시 알림` 토글(`VITE_VAPID_PUBLIC_KEY`가 있을 때 구독 → `push_subscriptions`), `supabase/functions/push-notify/index.ts`(Database Webhook으로 같은 `ledger_id`의 다른 멤버에게 발송).
9. **소개·약관 페이지** — `public/about.html`, `public/privacy.html`, `public/terms.html` (크림·테라코타 톤, 모바일 대응). 로그인 성공 직후 이 계정으로 동의 기록이 없으면 `ConsentGate`가 두 문서를 보여 주고 `동의하고 시작하기`를 눌러야 장부로 들어갑니다(동의는 `localStorage`에 이메일별로 저장).

> ⚠️ **Phase 3 SQL 을 아직 실행하지 않아도 앱은 죽지 않습니다.** 역할은 예전 `member`(= editor)로, 이름 조회는 직접 입력으로, 보기 링크는 안내 문구로 떨어집니다. `supabase/phase3.sql`을 한 번 실행하면 전부 켜집니다.

## 폴더 구조

```text
couples_budget/
├─ index.html                  # Vite 진입 HTML (제목·파비콘·meta)
├─ vite.config.ts              # base: './' — Pages 하위 경로와 파일 직접 열기 모두 대응
├─ .env.example                # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 자리
├─ .github/workflows/deploy.yml# main 푸시 → tsc && vite build → Pages 배포
├─ public/                     # favicon.svg · apple-touch-icon.png · manifest.json · sw.js
│                              # about.html · privacy.html · terms.html (소개·방침·약관)
│                              # icon-192.png · icon-512.png (PWA 아이콘)
├─ supabase/
│  ├─ phase3.sql               # Phase 3 SQL (profiles · 역할 · 공유 링크 · 푸시 · 일정 시간)
│  └─ functions/push-notify/   # Database Webhook → Web Push Edge Function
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
   │  ├─ roles.ts              # owner/editor/viewer 해석 (예전 'member' → editor)
   │  ├─ gcal.ts               # Google Calendar API (읽기·쓰기·수정·삭제)
   │  ├─ share.ts              # 클립보드 복사 · 공유 시트
   │  ├─ push.ts               # 웹 푸시 구독/해제
   │  ├─ consent.ts            # 방침·약관 동의 기록 (이메일별 localStorage)
   │  ├─ version.ts            # 앱 버전
   │  └─ csv.ts                # UTF-8 BOM CSV 내려받기
   └─ components/
      ├─ Login.tsx             # Google로 계속하기 (+ 보조 이메일 링크·6자리 코드, 약관 링크)
      ├─ ConsentGate.tsx       # 로그인 직후 방침·약관 확인/동의
      ├─ LoadingScreen.tsx     # 진행 막대 로딩 화면
      ├─ SidePanel.tsx         # ① 가계부 ② 일정관리 ③ 설정 서랍
      ├─ ScheduleView.tsx      # 일정관리 달력·날짜별 일정
      ├─ EventDialog.tsx       # 일정 추가·수정·지우기
      ├─ SettingsView.tsx      # 계정 · 캘린더 연결 · 푸시 · 약관 링크
      ├─ InviteDialog.tsx      # 이메일 조회 · 권한 선택 · 멤버 관리
      ├─ RenameLedgerDialog.tsx# 가계부 이름 바꾸기
      ├─ SharedView.tsx        # 1시간 보기 링크(비로그인) 화면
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
  1. <https://console.cloud.google.com> 에서 프로젝트를 고르고 **OAuth 동의 화면**을 한 번 저장합니다(앱 이름 `함께 쓰는 공용 가계부`, 사용자 지원 이메일). 테스트 상태라면 **테스트 사용자**에 함께 쓸 사람의 Gmail 주소를 넣습니다.
  2. **API 및 서비스 → 사용자 인증 정보 → OAuth 클라이언트 ID 만들기(웹 애플리케이션)**
     - 승인된 자바스크립트 원본: `https://shcheon.github.io`
     - 승인된 리디렉션 URI: `https://kerajdixknoosmqlbmgi.supabase.co/auth/v1/callback`
  3. 만들어진 **클라이언트 ID·보안 비밀**을 Supabase **Authentication → Providers → Google** 에 붙여 넣고 **Enable** 후 Save.
  - 켜지기 전에는 로그인 화면에서 `Google로 계속하기`를 눌러도 이동하지 않고 "Google 로그인이 아직 설정되지 않았어요"라고 알려 줍니다(로그인 화면이 `GET /auth/v1/settings`로 미리 확인).
  - Google 계정 이메일이 `ledger_members.email`과 같으면 기존 가계부가 그대로 열립니다. 지금 데이터는 `thrkfl00@gmail.com` 기준이라, 그 주소의 Google 계정으로 들어오면 됩니다.
- **Authentication → Email Templates → Magic Link**: 보조 이메일 로그인을 쓸 때를 위해 메일 본문에 `{{ .Token }}`(6자리 코드)와 `{{ .ConfirmationURL }}`(링크)를 함께 넣어 둡니다.
- **Realtime**: 위 publication 문장이면 충분합니다(테이블 토글도 켜져 있어야 함).

### Phase 3 SQL · 설정

Phase 3 기능을 모두 켜려면 `supabase/phase3.sql`을 Supabase **SQL Editor**에서 한 번 실행하세요.
(`profiles` · `ledger_role`/`can_edit_ledger` · `ledger_share_links` + `create_share_link`/`get_shared_ledger` · `push_subscriptions` · `calendar_events.start_time/end_time/gcal_id` · 역할 check 제약 `owner/editor/viewer`)

- **Google 캘린더 연결**: Google Cloud 의 OAuth 동의 화면에 `https://www.googleapis.com/auth/calendar.events` 범위가 들어 있어야 합니다. Supabase → Authentication → Providers → Google 의 **Authorized scopes**에도 같은 값을 넣어 두면 재인증이 매끄럽습니다. (권한을 추가하지 않아도 로그인 자체는 그대로 동작합니다 — 캘린더 연결을 누를 때만 권한을 더 요청합니다.)
- **웹 푸시**:
  1. `npx web-push generate-vapid-keys` 로 공개키·비밀키를 만듭니다.
  2. 빌드 환경변수에 `VITE_VAPID_PUBLIC_KEY=<공개키>` 를 넣습니다(GitHub Actions 에서는 Repository variables → `vars.VITE_VAPID_PUBLIC_KEY` 를 `deploy.yml` 에 넘기면 됩니다).
  3. `supabase functions deploy push-notify --no-verify-jwt` 후 `supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:thrkfl00@gmail.com APP_URL=https://shcheon.github.io/couples_budget/`
  4. Supabase → Database → Webhooks: 테이블 `budget_entries`, 이벤트 `INSERT`, 타입 `Supabase Edge Function`, 함수 `push-notify`.
- **소개·약관 페이지**: `public/about.html` · `public/privacy.html` · `public/terms.html` 은 빌드 없이 그대로 배포됩니다. 문의 주소는 세 파일 모두 `thrkfl00@gmail.com`.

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
| `POST api/ledgers` · `PATCH api/ledgers/<id>` | 만들기 · 이름 바꾸기 |
| `GET api/ledgers/<id>/members` · `POST` · `PATCH` · `DELETE` … | 멤버 목록·초대·권한 바꾸기·내보내기·나가기·삭제 |
| `POST api/lookup-user` · `POST api/share` | 이메일로 가입자 이름 찾기 · 1시간 보기 링크 만들기 |
| `GET api/calendar?sync=1` | `calendar_events` 읽기 + 3시간에 한 번 구글 캘린더 동기화 |
| `GET api/load` | 모두에게 가는 기본 응답(개인 자료 없음) |

## 개발 메모

- **진행률**은 예산이 아니라 **이번 달 수입 대비 지출**입니다(수입 1,000,000 / 지출 250,000 → `750,000원 남음 · 25% 사용`).
- **날짜 색**은 `src/lib/holidays.ts` 한 표에서 나옵니다. 임시공휴일이 생기면 `'YYYY-MM-DD': '이름'` 한 줄만 더하면 됩니다.
- **멤버 색**은 `src/lib/people.ts`가 이름에서 계산합니다(승현=하늘, 세린=피치, 그 밖은 이름 해시로 고정 색).
- **실시간**은 `subscribeLedger()`가 `ledger_id`로 걸러 구독하고, 변경이 오면 250ms 묶어서 다시 읽습니다.
- 세션은 브라우저 `localStorage`(`cb_auth_v2`)에, 보기 설정(고른 달·필터)은 `sessionStorage`에 둡니다.
