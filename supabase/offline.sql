-- 오프라인 모드 충돌 판단용 수정 시각 (v2.0.20)
-- 가계부 내역·일정 표에 updated_at 칸을 둔다. 오프라인에서 고친 변경을
-- 다시 연결될 때 올리면서, 같은 항목을 다른 기기에서 더 늦게 고쳤으면
-- 그쪽이 이기게 비교하는 값이다. 실행 전에도 오프라인 큐는 동작하고,
-- 그때는 재연결한 기기의 변경이 그대로 올라간다.
alter table public.budget_entries
  add column if not exists updated_at timestamptz not null default now();
alter table public.calendar_events
  add column if not exists updated_at timestamptz not null default now();
