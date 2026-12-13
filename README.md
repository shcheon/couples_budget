# 부부 가계부 · Couple Budget

부부가 함께 쓰는 **수입·지출 장부**입니다. 남은 잔액, 누가 얼마나 썼는지, 카테고리별 지출을 한 화면에서 봅니다.
두 사람이 **같은 Supabase 테이블**을 함께 읽고 쓰기 때문에, 기기가 달라도 장부가 하나로 이어집니다.

| | |
| --- | --- |
| 파일 | `index.html` (CSS·JavaScript 모두 이 안에) · `app.py` (선택: 피클 미니앱용 백엔드) |
| 저장 | Supabase `budget_entries` 테이블 (두 사람이 공유) |
| 외부 요청 | Supabase REST API 하나뿐 — CDN·폰트·이미지 요청 없음 |
| 화면 | 모바일 세로 우선, 태블릿·PC는 넓은 레이아웃 |

## 바로 열기

| 방법 | 어떻게 |
| --- | --- |
| PC·모바일 브라우저 | `index.html`을 더블클릭하거나 브라우저로 엽니다. 인터넷이 있어야 장부를 읽고 씁니다. |
| Pickle 앱 | 미니앱으로 열면 `app.py` 백엔드를 거쳐 같은 DB를 읽고 씁니다. |
| GitHub Pages | 이 저장소가 **비공개**라 무료 플랜에서는 Pages를 켤 수 없습니다. 공개해도 되는 경우에만 켜세요. |

## 무엇이 들어 있나

**1. 남은 잔액 (수입 − 지출)**
수입을 넣는 순간 총 수입, 총 지출, 남은 잔액이 다시 계산됩니다. 지출이 수입을 넘으면 `초과 지출`로 바뀌고 금액이 붉게 표시됩니다.

**2. 누가 얼마나 썼어요**
`승현` / `세린` 각자의 지출 합계를 막대와 숫자로 나란히 보여 주고, 차액과 전체 지출에서 차지하는 비율을 한 줄로 알려 줍니다.
수입이 있으면 개인별 수입도 함께 적힙니다.

**3. 카테고리별 지출**
지출을 카테고리로 묶어 금액·비율·막대를 큰 순서대로 보여 줍니다. (식비, 생활·마트, 카페·간식, 교통·차량, 주거·공과, 의료·건강, 문화·여가, 경조·선물, 기타)

**4. 기간 보기**
`전체`와 달마다의 칩으로 기간을 바꿉니다. 날짜별로 묶인 내역 아래에는 그날의 지출·수입 합계가 붙습니다.

**5. 내역 추가·수정·삭제**
`＋ 내역 추가`로 지출/수입, 금액, 날짜, 쓴 사람, 카테고리, 메모를 넣습니다.
내역을 누르면 같은 화면에서 고치거나 지울 수 있습니다. 삭제는 한 번 더 확인합니다.

**6. 메모 자동완성**
메모 칸을 누르면 최근 메모가 뜨고, 글자를 넣으면 지난 메모 중에서 골라 줍니다. "전기"라고 치면 "전기차 충전"이 나오는 식입니다.

**7. 동기화 표시**
제목 아래 점과 한 줄로 연결 상태를 알려 줍니다. `공용 장부 연결됨 · 13:22 동기화`면 DB와 연결된 상태이고, 연결이 끊기면 기기에 남아 있던 내역으로 보여 주면서 `연결이 안 돼 기기에 남은 내역을 보는 중`이라고 표시합니다.

## 저장 방식 (Supabase 연동)

### 테이블

```sql
create table public.budget_entries (
  id text primary key,
  tx_type text,            -- 'income' | 'expense'
  amount integer,          -- 원 단위 정수
  tx_date date,            -- YYYY-MM-DD
  person text,             -- '승현' | '세린'
  category text,
  memo text,
  created_at timestamptz
);
```

행 하나가 내역 한 건입니다. `id`가 기본 키라서 같은 id로 다시 저장하면 새 줄이 생기지 않고 덮어써집니다(upsert).

### 접속 정보 (index.html 안)

| 항목 | 값 |
| --- | --- |
| URL | `https://kerajdixknoosmqlbmgi.supabase.co` |
| 테이블 | `rest/v1/budget_entries` |
| 키 | publishable 키 (`sb_publishable_…`) |

publishable 키는 브라우저에 넣고 쓰도록 만든 공개 키입니다. 실제 접근 범위는 Supabase의 **RLS 정책**이 정합니다. 지금은 이 테이블의 읽기/쓰기가 허용되어 있어, 키를 아는 사람은 장부를 읽고 쓸 수 있으니 링크·키를 공개된 곳에 올리지 마세요.

### 두 가지 실행 경로

| 여는 곳 | 데이터 경로 |
| --- | --- |
| 브라우저에서 `index.html` 직접 열기 | 페이지가 Supabase REST를 직접 호출 (`select`, `order=tx_date.desc,id.asc`, upsert는 `Prefer: resolution=merge-duplicates`) |
| Pickle 앱 미니앱 | 앱이 `app.py` 백엔드를 띄우고, 페이지는 `fetch("api/…")`로 백엔드를 호출. 백엔드가 같은 Supabase 테이블을 읽고 씁니다 |

페이지는 `window.initialData`가 있는지로 지금이 미니앱 안인지 판단합니다. 미니앱 안에서는 첫 화면을 `window.initialData`로 즉시 그리고, 화면으로 다시 돌아올 때(`visibilitychange`) 최신 내역을 다시 불러옵니다.

### 백엔드 API (`app.py`)

| 메서드 | 경로 | 하는 일 |
| --- | --- | --- |
| GET | `/api/load` | 전체 내역을 `tx_date.desc, id.asc` 순으로 `{"entries":[…], "count":n}` 반환 |
| GET | `/api/entries` | 위와 같은 최신 내역 (화면 복귀 시 재조회용) |
| POST | `/api/entries` | 새 내역 추가 또는 같은 id 수정 (upsert) |
| DELETE | `/api/entries/<id>` | 내역 삭제 |

내역 JSON 모양은 페이지가 쓰는 그대로입니다.

```json
{"id":"tx_1797120693218_ki12cd","type":"expense","amount":30110,
 "author":"승현","category":"교통·차량","date":"2026-12-13",
 "memo":"쿠팡 - 타이업공기압 주입기","created":1797120693219}
```

`app.py`는 `SUPABASE_URL`, `SUPABASE_KEY` 환경변수를 읽고, 없으면 위 접속 정보를 씁니다. Flask로 만든 평범한 앱이라 로컬에서도 그대로 돌릴 수 있습니다.

```bash
pip install flask requests
python3 app.py     # 기본 5000번 포트
```

### 예전 localStorage 기록

연동 전에는 내역을 브라우저 `localStorage`에 `cb_tx_<id>` 키로 하나씩 저장했습니다. 그 20건은 Supabase로 옮겨 두었고, 지금 페이지는 이 값을 평소에 읽지 않습니다. **연결이 안 될 때만** 마지막 화면용으로 읽습니다. 기기에 남은 예전 값을 지워도 DB에는 영향이 없습니다.

## 안전하게 만든 부분

- 다른 사람이 입력한 값(메모·카테고리)은 모두 `textContent`로 그립니다. `innerHTML`을 쓰지 않아 스크립트가 실행되지 않습니다.
- `alert()` / `confirm()` / `prompt()`를 쓰지 않습니다. 확인이 필요한 단계는 화면 안에서 직접 만든 시트로 처리합니다.
- 백엔드는 페이지가 보낸 값을 그대로 믿지 않고 금액·날짜·사람·id 형식을 검사합니다.
- 외부 CDN·폰트·이미지 요청이 없습니다. 글꼴은 기기에 있는 이름으로만 지정합니다(Pretendard, Hahmlet, JetBrains Mono).

## 이 저장소에 대해

- 이 저장소는 **코드 사본**입니다. 실제 장부 데이터는 Supabase에 있고, 이 파일을 고쳐서 푸시해도 이미 저장된 내역은 그대로입니다.
- 화면을 고칠 때는 Pickle 앱의 미니앱과 이 저장소의 `index.html`을 함께 맞춰야 앱 화면과 브라우저 화면이 같아집니다.
