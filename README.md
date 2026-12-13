# 부부 가계부 · Couple Budget

세린·승현이 함께 쓰는 **살림 기록 장부**입니다. 이번 달 수입·지출·잔액, 수입 대비 지출 비율, 개인별(승현·세린) 지출,
카테고리별 도넛과 내역을 한 화면에서 봅니다.
두 사람이 **같은 Supabase 테이블**(`budget_entries`)을 함께 읽고 쓰기 때문에, 기기가 달라도 장부가 하나로 이어집니다.

| | |
| --- | --- |
| 스택 | **React 18 + TypeScript + Vite 5 + `@supabase/supabase-js`** |
| 저장 | Supabase `budget_entries` 테이블 (부부 공용 DB) |
| 외부 요청 | Supabase REST API 하나뿐 — CDN·폰트·이미지·분석 도구 없음 |
| 화면 | 모바일 세로(360~430px) 최우선, 넓은 화면에서는 같은 한 줄을 가운데에, 라이트/다크 모드 |
| 배포 | `main` 푸시 → GitHub Actions → GitHub Pages (`.github/workflows/deploy.yml`) |

## 화면에 있는 것

1. **머리말** — 왼쪽 동그란 `☰` 메뉴 단추, 크림 박스 안의 돈주머니 SVG, `부부 공용 가계부` / `세린 · 승현 함께 쓰는 살림 기록`,
   제목 옆에 함께 쓰는 사람의 원형 이니셜 배지(`승` 하늘색 · `세` 피치색)가 겹쳐 있습니다. 배지를 누르면 서랍의 '함께 쓰는 사람'이 열립니다.
2. **월 이동** — `‹ 2026년 12월 ›` 카드로 한 달씩 옮겨 봅니다(고른 달은 `sessionStorage`에 기억).
3. **이번 달 대시보드(카드 하나)** — 3열 지표 `수입`(초록) · `지출`(테라코타) · `잔액`(초록, 마이너스면 빨강),
   그 아래 **진행률**: 이번 달 수입을 기준으로 지출이 몇 %인지 막대와 `…원 남음 · …% 사용`으로 보여 줍니다.
   이어서 **개인별 지출**(`승현` / `세린` 두 칸)과 **카테고리별 지출**(오른쪽 위 `N개 카테고리`, 가운데 SVG 도넛과 총액,
   아래 범례에 색 점 + 이모지 + 이름 / 금액 + `%`)이 점선 하나로만 나뉘어 같은 카드 안에 들어갑니다.
4. **내역 추가(접이식 카드와 ＋ 버튼)** — 기본은 접힘이고 오른쪽에 `펼치기`라고 적혀 있습니다. 카드를 누르거나 오른쪽 아래 플로팅 `＋`를 누르면
   펼쳐지고(`접기`로 바뀜) 그 카드로 스크롤합니다. `지출`/`수입` 세그먼트, 큰 금액 입력, 작성자 칩(`세린`·`승현`),
   10개 이모지 카테고리 칩(🍚 식비 · ☕ 카페·간식 · 🛒 생활·마트 · 🏠 주거·공과금 · 🚌 교통·차량 · 🛍️ 쇼핑·미용 · 💊 의료·건강 · 🎁 경조사·선물 · 🎬 데이트·여가 · 📌 기타),
   **달력 날짜 단추**(`2026. 12. 13. 일 📅` — 누르면 `‹ 2026년 12월 ›` 달력이 그 자리에 펼쳐지고, 날짜를 누르면 테라코타 원으로 선택되며 닫힘, `오늘` 빠른 선택).
   토요일은 파랑, 일요일·공휴일은 빨강으로 보이고 공휴일이면 이름(`성탄절`·`설날` 등)이 단추와 달력 아래에 함께 뜹니다,
   메모(지난 메모 자동완성), 전체 너비 `저장하기`.
5. **내역 목록** — `내역 N건`과 `CSV 내보내기`(지금 보고 있는 목록을 UTF-8 CSV로 내려받기),
   작성자 필터 칩 `전체`·`세린`·`승현`, 날짜별 구분선(`12월 13일 (일)`) — 토요일은 파랑, 일요일·공휴일은 빨강이고
   공휴일이면 `12월 25일 (금) · 성탄절`처럼 이름을 붙입니다.
   왼쪽 둥근 사각 이모지 상자, 카테고리 + 파스텔 작성자 배지, 아래 메모, 오른쪽 금액(`-30,110원`)과 `삭제`.
   행을 누르면 수정 시트가 열리고, `삭제`는 한 번 더 확인합니다.
6. **메모 자동완성** — 메모 칸을 누르면 최근 메모가 뜨고, 글자를 넣으면 지난 메모 중에서 골라 줍니다.
7. **연결 상태** — 문제가 있을 때만 제목 아래에 한 줄로 알려 줍니다(`지난번에 불러온 내역을 보고 있어요` / `장부를 불러오지 못했어요`).
   화면으로 다시 돌아올 때마다 최신 내역을 다시 불러옵니다.

### 왼쪽 서랍(사이드 패널)

`☰` 단추나 머리말의 사람 배지를 누르면 왼쪽에서 서랍이 미끄러져 나옵니다(바깥을 누르거나 `✕`·`Esc`로 닫힘, 폭 `min(82vw, 310px)`).

- **내 가계부** — 지금 보고 있는 `부부 공용 가계부`(테라코타 `보는 중` 표시)와 `＋ 새 가계부 만들기`.
  다중 가계부는 아직 DB에 연결되지 않아서 누르면 "이메일 로그인·다중 가계부 연동 후 바로 추가할 수 있어요" 안내가 펼쳐집니다.
- **함께 쓰는 사람** — `승현`(나) · `세린`(함께 쓰는 사람)을 이니셜 아바타와 함께 보여 주고, `＋ 이메일로 초대하기`도 같은 방식의 안내입니다.
  배지를 눌러 열면 이 구역이 잠깐 테라코타 테두리로 강조됩니다.
- **빠른 메뉴** — `CSV 내보내기`.

### 진행률은 어떻게 계산하나

이번 달 `수입`을 기준으로 `지출`이 얼마인지 보여 줍니다. 수입 1,000,000원에 지출 250,000원이면 `750,000원 남음 · 25% 사용`,
지출이 수입을 넘으면 `…원 초과 · …% 사용`으로 막대가 테라코타 진한 색으로 바뀝니다. 수입이 아직 없으면
`수입을 넣으면 지출 비율이 보여요`라고만 적습니다. 따로 정하는 예산은 두지 않습니다.

### 공휴일과 날짜 색

날짜 색은 `src/lib/holidays.ts`의 표 하나에서 나옵니다. 일요일과 공휴일은 빨강, 토요일은 파랑, 평일은 원래 색입니다.
공휴일 표는 우주항공청 월력요항과 「관공서의 공휴일에 관한 규정」을 따라 **2025~2027년**을 넣었습니다(설날·추석 연휴,
음력 공휴일, 대체공휴일 포함). 임시공휴일이 새로 정해지거나 해가 바뀌면 `HOLIDAYS`에 `'YYYY-MM-DD': '이름'` 한 줄만 더하면 됩니다.
표에 없는 해는 주말 색만 적용됩니다.

## 프로젝트 구조

```
couples_budget/
├── index.html                 Vite 엔트리 (파비콘·apple-touch-icon, <title>부부 가계부</title>)
├── package.json               react · react-dom · @supabase/supabase-js
├── tsconfig.json              앱 코드용 strict TypeScript 설정
├── tsconfig.node.json         vite.config.ts 검사용 설정
├── vite.config.ts             base: './', plugins: [react()]
├── .env.example               Supabase 접속 정보 예시
├── public/
│   ├── favicon.svg            돈주머니 아이콘 (크림·테라코타)
│   └── apple-touch-icon.png   180×180 아이콘
├── ci/github-pages-deploy.yml   GitHub Pages 자동 빌드·배포 워크플로 (아래 '자동 배포' 참고)
├── src/
│   ├── main.tsx               #root 에 <App /> 마운트
│   ├── App.tsx                상태·불러오기·저장·삭제·월 이동·필터·CSV
│   ├── index.css              크림 바탕 · 테라코타 포인트 · 둥근 흰 카드 (라이트/다크)
│   ├── types.ts               BudgetEntry · EntryDraft · Person(세린·승현) · TxType · Totals
│   ├── vite-env.d.ts          import.meta.env 타입
│   ├── lib/
│   │   ├── supabase.ts        Supabase 클라이언트 + fetchEntries / upsertEntry / deleteEntry
│   │   ├── entries.ts         행 정규화·검증·정렬·합계·카테고리/메모 후보
│   │   ├── categories.ts      10개 지출 카테고리 + 수입 카테고리 (이모지·색)
│   │   ├── holidays.ts        공휴일 표(2025~2027) · 날짜 색(일·공휴일 빨강, 토 파랑)
│   │   ├── csv.ts             내역 CSV 만들기·내려받기
│   │   └── format.ts          금액 쉼표·월/날짜/요일·시각 표기
│   └── components/
│       ├── MonthBar.tsx           ‹ 2026년 12월 ›
│       ├── SummaryCard.tsx        대시보드: 수입·지출·잔액 + 수입 대비 지출 진행률 + 개인별 지출 + 카테고리 도넛
│       ├── CategoryDonut.tsx      SVG 도넛 + 범례 (대시보드 안에 들어감)
│       ├── SidePanel.tsx          왼쪽 서랍: 내 가계부 · 함께 쓰는 사람 · 빠른 메뉴
│       ├── DatePicker.tsx         달력 날짜 고르기 (2026. 12. 13. 단추 → 인라인 달력)
│       ├── EntryForm.tsx          추가 카드와 수정 시트가 함께 쓰는 입력 폼
│       ├── EntryList.tsx          필터·CSV·날짜별 내역
│       ├── EditSheet.tsx          내역 수정 시트
│       ├── ConfirmDialog.tsx      삭제 한 번 더 확인
│       └── MoneyBag.tsx           돈주머니 SVG 배지
└── pickle-backend/app.py      (참고용) 피클 미니앱에서 쓰던 Flask 백엔드
```

## 로컬에서 실행

```bash
npm install
npm run dev        # http://localhost:5173
```

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 (HMR) |
| `npm run build` | `tsc`(타입 검사) → `vite build` → `dist/` |
| `npm run preview` | 빌드 결과를 로컬에서 미리 보기 |
| `npm run typecheck` | 타입 검사만 (`tsc --noEmit`) |

Node 20 이상을 권장합니다.

### 환경변수

`.env.example`을 `.env.local`로 복사해 채우면 그 Supabase 프로젝트를 씁니다. **비워 두면 부부 공용 DB(commonDB)로 동작**합니다.

```dotenv
VITE_SUPABASE_URL=https://kerajdixknoosmqlbmgi.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_…
```

`src/lib/supabase.ts`가 이 순서로 접속 정보를 정합니다.

1. `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`
2. 비어 있으면 commonDB URL(`https://kerajdixknoosmqlbmgi.supabase.co`)과 publishable 키

## Supabase 테이블

행 하나가 내역 한 건입니다. `id`가 기본 키라 같은 id로 다시 저장하면 새 줄이 생기지 않고 덮어써집니다(upsert).

```sql
create table public.budget_entries (
  id text primary key,           -- 'tx_1797120693218_ki12cd' 같은 문자열
  tx_type text not null,         -- 'income' | 'expense'
  amount integer not null,       -- 원 단위 정수
  tx_date date not null,         -- YYYY-MM-DD
  person text not null,          -- '승현' | '세린'
  category text,
  memo text,
  created_at timestamptz not null default now()
);

create index budget_entries_tx_date_idx on public.budget_entries (tx_date desc);

-- 앱은 publishable(anon) 키로 읽고 쓴다. RLS 를 켠다면 아래 정책이 필요하다.
alter table public.budget_entries enable row level security;
create policy "read for app"  on public.budget_entries for select using (true);
create policy "write for app" on public.budget_entries for insert with check (true);
create policy "update for app" on public.budget_entries for update using (true) with check (true);
create policy "delete for app" on public.budget_entries for delete using (true);
```

> **주의** — publishable 키는 브라우저에 넣고 쓰도록 만든 공개 키입니다. 위처럼 RLS가 읽기/쓰기를 허용하면 키를 아는 사람은 이 장부를 읽고 고칠 수 있습니다. 이 저장소는 **공개 상태**라 키도 함께 보입니다. 장부를 다른 사람에게 보이고 싶지 않다면 저장소를 비공개로 돌리거나, Supabase에서 RLS를 로그인 사용자 기준으로 좁히고 키를 서버(예: `pickle-backend/app.py`)에서만 쓰도록 바꾸세요.

## GitHub Pages 자동 배포

`ci/github-pages-deploy.yml` 이 배포 워크플로입니다. `main`에 푸시될 때마다 다음을 합니다.

1. `actions/checkout@v4` → `actions/setup-node@v4` (Node 20, npm 캐시)
2. `npm install` → `npm run build` (`tsc && vite build`)
3. `actions/configure-pages@v5` → `actions/upload-pages-artifact@v3` (`dist/`)
4. `actions/deploy-pages@v4` 로 배포

**켜는 방법 (한 번만)**

1. GitHub에서 이 파일을 `.github/workflows/deploy.yml` 로 옮깁니다.
   저장소 → **Add file → Create new file** → 이름에 `.github/workflows/deploy.yml` 을 넣고 `ci/github-pages-deploy.yml` 내용을 그대로 붙여넣은 뒤 Commit.
   (Pickle의 GitHub 연결에는 Workflows 권한이 없어 대신 옮겨 줄 수 없습니다. 권한을 주면 다음부터는 Pickle이 직접 넣습니다.)
2. 저장소 → **Settings → Pages → Build and deployment → Source: GitHub Actions** 로 바꿉니다.
3. `main` 에 푸시(또는 Actions 탭에서 Run workflow)하면 `https://<user>.github.io/couples_budget/` 로 배포됩니다.

`vite.config.ts`의 `base: './'` 덕분에 하위 경로에서도 자산이 상대 경로로 잡히고, `dist/index.html`을 파일로 직접 열어도 동작합니다.

> GitHub Pages는 **공개 저장소**면 무료 플랜에서도 켜집니다. 저장소를 **비공개**로 바꾸면 Pages는 유료 플랜이 필요하므로, 그때는 로컬에서 `npm run dev`로 쓰거나 빌드 결과(`dist/`)를 다른 호스팅에 올리면 됩니다.

## 안전하게 만든 부분

- 다른 사람이 입력한 값(메모·카테고리)은 React가 텍스트로만 그립니다(`dangerouslySetInnerHTML` 사용 안 함).
- `alert()` / `confirm()` / `prompt()`를 쓰지 않습니다. 확인이 필요한 단계는 시트 안에서 직접 만든 블록으로 처리합니다.
- DB에서 온 값은 `normalizeRow()`에서 한 번 거릅니다. 금액·날짜·사람·id가 깨진 행은 화면을 깨뜨리지 않고 건너뜁니다.
- 저장 전 `validateDraft()`로 금액(0 초과, 999,999,999,999 이하)·날짜(실제 달력 날짜)를 검사합니다.
- 외부 CDN·폰트·이미지 요청이 없습니다. 글꼴은 기기에 있는 이름으로만 지정하고(Pretendard 계열), 아이콘은 인라인 SVG로 그립니다.
- 예산·지출 한도 같은 설정값 없이, 내역만 공용 DB로 주고받습니다.
- 저장·삭제 중에는 버튼을 잠그고, 실패하면 시트 안에 문구로 알립니다.

## 피클 미니앱과의 관계

| | |
| --- | --- |
| 이 저장소 | React + TypeScript + Vite **소스 프로젝트**. 브라우저에서 Supabase REST를 직접 부릅니다. |
| 피클 앱 미니앱 | 「부부 가계부」 미니앱(`mini-apps/couple-budget/`)은 **단일 `index.html` + `app.py` 백엔드** 버전으로, 같은 `budget_entries` 테이블을 씁니다. |

두 곳은 **같은 DB**를 보므로 장부 내용은 자동으로 같습니다. 다만 **코드는 자동으로 동기화되지 않습니다.** 화면을 고칠 때는 이 저장소의 React 코드와 미니앱의 `index.html`을 함께 맞춰야 앱 화면과 웹 화면이 같아집니다.

`pickle-backend/app.py`는 미니앱이 쓰는 Flask 백엔드의 사본입니다(참고용, 이 저장소의 Vite 빌드에는 쓰이지 않습니다).

```bash
pip install flask requests
python3 pickle-backend/app.py     # 기본 5000번 포트
```

## 이전 버전에서 옮겨 온 것

- 2026-12-13: 화면을 세린 님 스크린샷과 같은 모양으로 다시 지었습니다 — 크림 바탕 + 흰 카드, 월 이동 카드, 예산 진행률,
  개인별 지출, 도넛, 접이식 내역 추가 카드와 플로팅 ＋, 작성자 필터, CSV 내보내기, 10개 이모지 카테고리.
- 2026-12-13(두 번째 다듬기): 왼쪽 `☰` 서랍(내 가계부·함께 쓰는 사람·빠른 메뉴), 제목 옆 사람 배지(`승`·`세`),
  요약과 도넛을 한 대시보드 카드로 합침, `펼치기`/`접기` 표시, 달력 날짜 고르기, 모바일 숫자 크기 한 단계씩 축소,
  작성자에서 `공용` 제거(승현·세린 둘로).
- 2026-12-13(세 번째 다듬기): 맨 위 지표를 `수입 · 지출 · 잔액` 순서로 바꾸고, 진행률 위 설명 두 줄과 `개인별 지출` 오른쪽 합계를 지웠습니다.
  예산 설정 기능(버튼·시트·서랍 메뉴)을 빼고 진행률은 이번 달 수입만 기준으로 계산합니다.
- 2026-12-13(네 번째 다듬기): 내역 날짜 머리글과 날짜 단추·달력에 토요일 파랑, 일요일·공휴일 빨강을 적용하고,
  공휴일이면 `· 성탄절`처럼 이름을 붙였습니다. 공휴일 표(2025~2027)는 `src/lib/holidays.ts`에 있습니다.
- 예전 단일 `index.html`(CSS·JS 인라인)의 계산·검증 로직을 React 컴포넌트로 옮겼습니다.
- 미니앱 안에서만 쓰던 `window.initialData` 첫 화면 그리기와 `api/…` 프록시 경로, 그리고 예전 `localStorage`(`cb_tx_*`) 오프라인 대체 화면은 이 프로젝트에 넣지 않았습니다. 웹에서는 Supabase를 직접 읽고, 연결이 끊기면 마지막으로 불러온 내역을 그대로 보여 줍니다.
- 보기 기간은 `sessionStorage`(`cb_view_period`), 마지막으로 고른 사람은 `sessionStorage`(`cb_last_author`)에 기억합니다.

## 이 저장소에 대해

- 이 저장소는 **코드**입니다. 실제 장부 데이터는 Supabase에 있고, 코드를 고쳐 푸시해도 이미 저장된 내역은 그대로입니다.
- `node_modules/`, `dist/`, `.env.local`은 커밋하지 않습니다(`.gitignore`).
