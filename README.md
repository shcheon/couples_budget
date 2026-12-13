# 부부 가계부 · Couple Budget

부부가 함께 쓰는 **수입·지출 장부**입니다. 남은 잔액, 누가 얼마나 썼는지, 카테고리별 지출을 한 화면에서 봅니다.
두 사람이 **같은 Supabase 테이블**(`budget_entries`)을 함께 읽고 쓰기 때문에, 기기가 달라도 장부가 하나로 이어집니다.

| | |
| --- | --- |
| 스택 | **React 18 + TypeScript + Vite 5 + `@supabase/supabase-js`** |
| 저장 | Supabase `budget_entries` 테이블 (부부 공용 DB) |
| 외부 요청 | Supabase REST API 하나뿐 — CDN·폰트·이미지·분석 도구 없음 |
| 화면 | 모바일 세로 우선, 760px 부터 2단 레이아웃, 라이트/다크 모드 |
| 배포 | `main` 푸시 → GitHub Actions → GitHub Pages (`.github/workflows/deploy.yml`) |

## 화면에 있는 것

1. **남은 잔액** — 총 수입 − 총 지출. 지출이 수입을 넘으면 `초과 지출`로 바뀌고 금액이 붉게 표시됩니다.
2. **누가 얼마나 썼어요** — `승현` / `세린` 각자의 지출 합계를 막대와 숫자로 나란히 보여 주고, 차액과 전체 지출에서 차지하는 비율을 한 줄로 알려 줍니다. 수입이 있으면 개인별 수입도 함께 적힙니다.
3. **카테고리별 지출** — 금액·비율·막대를 큰 순서대로. (식비, 생활·마트, 카페·간식, 교통·차량, 주거·공과, 의료·건강, 문화·여가, 경조·선물, 기타)
4. **기간 보기** — `전체`와 달마다의 칩. 날짜별로 묶인 내역 아래에는 그날의 지출·수입 합계가 붙습니다.
5. **내역 추가·수정·삭제** — `＋ 내역 추가`로 지출/수입, 금액, 날짜, 쓴 사람, 카테고리, 메모를 넣습니다. 내역을 누르면 같은 시트에서 고치거나 지울 수 있고, 삭제는 한 번 더 확인합니다.
6. **메모 자동완성** — 메모 칸을 누르면 최근 메모가 뜨고, 글자를 넣으면 지난 메모 중에서 골라 줍니다. "전기"라고 치면 "전기차 충전"이 나오는 식입니다.
7. **동기화 표시** — 제목 아래 점과 한 줄로 연결 상태를 알려 줍니다. `공용 장부 연결됨 · 13:22 동기화`면 DB와 연결된 상태이고, 연결이 끊기면 `지난번에 불러온 내역 · 새로 고치는 중` / `장부를 불러오지 못했어요`로 알려 줍니다. 화면으로 다시 돌아올 때마다 최신 내역을 다시 불러옵니다.

## 프로젝트 구조

```
couples_budget/
├── index.html                 Vite 엔트리 (/src/main.tsx, <title>부부 가계부</title>)
├── package.json               react · react-dom · @supabase/supabase-js
├── tsconfig.json              앱 코드용 strict TypeScript 설정
├── tsconfig.node.json         vite.config.ts 검사용 설정
├── vite.config.ts             base: './', plugins: [react()]
├── .env.example               Supabase 접속 정보 예시
├── ci/github-pages-deploy.yml   GitHub Pages 자동 빌드·배포 워크플로 (아래 '자동 배포' 참고)
├── src/
│   ├── main.tsx               #root 에 <App /> 마운트
│   ├── App.tsx                상태·불러오기·저장·삭제·기간 선택
│   ├── index.css              장부 감성 디자인 (크림 종이, 라이트/다크)
│   ├── types.ts               BudgetEntry · EntryDraft · Person · TxType · CATEGORIES
│   ├── vite-env.d.ts          import.meta.env 타입
│   ├── lib/
│   │   ├── supabase.ts        Supabase 클라이언트 + fetchEntries / upsertEntry / deleteEntry
│   │   ├── entries.ts         행 정규화·검증·정렬·합계·카테고리/메모 후보
│   │   └── format.ts          금액 쉼표·날짜·요일·시각 표기
│   └── components/
│       ├── SummaryCard.tsx        총 수입·지출·남은 잔액
│       ├── PersonComparison.tsx   승현 vs 세린 총 지출 비교
│       ├── CategoryBreakdown.tsx  카테고리별 부분합계
│       ├── EntryList.tsx          날짜별 그룹 내역
│       └── EntryModal.tsx         추가·수정·2단계 삭제 확인·과거 메모 자동완성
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
- 외부 CDN·폰트·이미지 요청이 없습니다. 글꼴은 기기에 있는 이름으로만 지정합니다(Pretendard, Hahmlet, JetBrains Mono).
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

- 예전 단일 `index.html`(CSS·JS 인라인)의 화면·계산·검증 로직을 그대로 React 컴포넌트로 옮겼습니다. 디자인 토큰(색·타이포·간격)과 클래스 이름도 유지했습니다.
- 미니앱 안에서만 쓰던 `window.initialData` 첫 화면 그리기와 `api/…` 프록시 경로, 그리고 예전 `localStorage`(`cb_tx_*`) 오프라인 대체 화면은 이 프로젝트에 넣지 않았습니다. 웹에서는 Supabase를 직접 읽고, 연결이 끊기면 마지막으로 불러온 내역을 그대로 보여 줍니다.
- 보기 기간은 `sessionStorage`(`cb_view_period`), 마지막으로 고른 사람은 `sessionStorage`(`cb_last_author`)에 기억합니다.

## 이 저장소에 대해

- 이 저장소는 **코드**입니다. 실제 장부 데이터는 Supabase에 있고, 코드를 고쳐 푸시해도 이미 저장된 내역은 그대로입니다.
- `node_modules/`, `dist/`, `.env.local`은 커밋하지 않습니다(`.gitignore`).
