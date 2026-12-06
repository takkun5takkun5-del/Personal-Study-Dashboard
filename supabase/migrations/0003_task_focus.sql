-- Personal Study Dashboard — optional task times and focus stopwatch
--
-- 学習タスクは「日付」だけ必須にし、取り掛かり時刻と目標の所要時間は任意にします。
-- 時刻を設定しないタスクも日付単位で一覧・集計できるよう、start_at / end_at は
-- その日の 00:00 をアンカーとして保存し、has_start_time=false で区別します。
--
-- in_progress_since は「取り掛かり中」の開始時刻です。停止時に経過時間を
-- actual_minutes に加算して null に戻します。

alter table public.study_tasks
  add column if not exists has_start_time boolean not null default true;

alter table public.study_tasks
  add column if not exists in_progress_since timestamptz;

comment on column public.study_tasks.has_start_time is
  'false のとき start_at / end_at は日付アンカー（00:00）で、開始時刻は未設定。';
comment on column public.study_tasks.in_progress_since is
  '取り掛かり中の開始時刻。停止時に実績へ加算して null に戻す。';

-- 既存タスクは開始時刻ありとして扱う。
update public.study_tasks
  set has_start_time = true
  where has_start_time is distinct from true;

-- 取り掛かり中タスクをすばやく取得するための部分インデックス。
create index if not exists study_tasks_in_progress_idx
  on public.study_tasks (user_id, in_progress_since)
  where in_progress_since is not null;
