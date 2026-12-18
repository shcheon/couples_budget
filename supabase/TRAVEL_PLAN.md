# 여행계획 DB 구조

`travel_plan.sql` 을 Supabase SQL Editor 에서 한 번 실행하면 아래 표가 생깁니다.
가계부(`ledgers` · `ledger_members`)와는 완전히 분리되어 있고, 여행마다
함께 보는 사람과 역할(owner/editor/viewer)이 따로 설정됩니다.

## 표

| 표 | 내용 | 지금 localStorage |
| --- | --- | --- |
| `trips` | 여행 제목·기간·루트·카드 색상·개요 | `rb_trips`, `rb_trip_italy_override/hidden` |
| `trip_members` | 여행별 초대·역할 | `rb_trip_mates_v2_<id>` |
| `trip_days` | 일차별 제목 | `rb_trip_day_titles` |
| `trip_schedule_items` | 일정 항목 (시간·태그·상태·순서·숨김) | `rb_trip_sched_add/edit/hide` |
| `trip_transport` | 항공편·렌트카·현지 교통 카드 (`legs`/`rows`/`form` jsonb) | `rb_trip_transport_add/edit/hide` |
| `trip_stays` | 숙소 (체크인/아웃 날짜·시간·금액) | `rb_trip_stay_add/edit/hide` |
| `trip_foods` | 일비 | `rb_trip_food_add` |
| `trip_costs` | 정산에 직접 적은 경비 | `rb_trip_cost_add` |
| `trip_check_groups` | 체크 분류 | `rb_trip_check_groups` + 기본 분류 |
| `trip_check_items` | 체크·쇼핑 항목 (완료·순서·숨김) | `rb_trip_check_add/hide`, `rb_trip_shop_hide` |

순서 바꾸기(`rb_trip_order`)는 각 항목의 `sort_order` 로 옮깁니다.
정산 합계는 저장하지 않고 `trip_transport` + `trip_stays` + `trip_foods` +
`trip_costs` 에서 계산합니다 (지금 화면과 같은 방식).

## 권한 (RLS)

- 보기: 그 여행의 멤버(owner/editor/viewer) 누구나
- 쓰기: owner·editor 만 (viewer 는 DB 에서도 차단)
- 여행 삭제·멤버 역할 변경: owner 만
- 나가기: 본인 멤버 행 삭제

## 앱 연동 (v1.18.62)

`src/lib/tripSync.ts` 가 localStorage 모양과 위 표 사이를 오갑니다.

- 여행계획 진입 시 서버 우선으로 내려받고, 로컬에만 있는 여행은 DB 로 올립니다(마이그레이션).
- 추가·수정·나가기·초대·각 탭 입력은 디바운스 스냅샷으로 정규 표 행에 반영합니다.
  순서·숨김·수정 팝업 입력값은 `sort_order` · `is_hidden` · `form` jsonb 에 남습니다.
- 이탈리아 샘플은 로컬 수정·초대가 있을 때만 `italy-2025@<주인 이메일>` 로 올립니다.
- 이 SQL 을 아직 실행하지 않았으면 동기화는 조용히 실패하고 앱은 로컬만으로 동작합니다.
