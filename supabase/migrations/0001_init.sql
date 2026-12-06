-- Personal Study Dashboard — initial schema
-- Run this in the Supabase SQL Editor (or with `supabase db push`).
--
-- Tables:
--   public.study_tasks         学習予定・実績
--   public.daily_reviews       日次振り返り
--   public.task_review_details 課題ごとの振り返り詳細
--
-- All tables are protected by Row Level Security. The browser only ever uses
-- the publishable key + the signed-in user's JWT; the secret key is reserved for
-- the read-only /ai-view endpoint on the server.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- study_tasks
-- ---------------------------------------------------------------------------
create table if not exists public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  subject text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  planned_minutes integer not null default 0,
  actual_minutes integer not null default 0,
  memo text,
  is_completed boolean not null default false,
  priority text not null default '中',
  task_type text not null default '通常課題',
  target_pages integer,
  target_questions integer,
  carried_over_from uuid references public.study_tasks (id) on delete set null,
  carried_over_to uuid references public.study_tasks (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint study_tasks_title_length
    check (char_length(title) between 1 and 100),
  constraint study_tasks_subject_valid
    check (subject in ('数学', '英語', '国語', '理科', '社会', 'その他')),
  constraint study_tasks_priority_valid
    check (priority in ('高', '中', '低')),
  constraint study_tasks_type_valid
    check (task_type in ('通常課題', 'テスト', '提出期限')),
  constraint study_tasks_time_order
    check (end_at > start_at),
  constraint study_tasks_planned_minutes_range
    check (planned_minutes between 0 and 1440),
  constraint study_tasks_actual_minutes_range
    check (actual_minutes between 0 and 100000),
  constraint study_tasks_memo_length
    check (memo is null or char_length(memo) <= 2000),
  constraint study_tasks_target_pages_range
    check (target_pages is null or target_pages between 0 and 100000),
  constraint study_tasks_target_questions_range
    check (target_questions is null or target_questions between 0 and 100000)
);

create index if not exists study_tasks_user_start_idx
  on public.study_tasks (user_id, start_at);
create index if not exists study_tasks_user_completed_idx
  on public.study_tasks (user_id, is_completed);
create index if not exists study_tasks_carried_from_idx
  on public.study_tasks (carried_over_from);
create index if not exists study_tasks_carried_to_idx
  on public.study_tasks (carried_over_to);

drop trigger if exists study_tasks_set_updated_at on public.study_tasks;
create trigger study_tasks_set_updated_at
  before update on public.study_tasks
  for each row
  execute function public.set_updated_at();

alter table public.study_tasks enable row level security;

drop policy if exists "study_tasks_select_own" on public.study_tasks;
create policy "study_tasks_select_own"
  on public.study_tasks
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "study_tasks_insert_own" on public.study_tasks;
create policy "study_tasks_insert_own"
  on public.study_tasks
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "study_tasks_update_own" on public.study_tasks;
create policy "study_tasks_update_own"
  on public.study_tasks
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "study_tasks_delete_own" on public.study_tasks;
create policy "study_tasks_delete_own"
  on public.study_tasks
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- daily_reviews
-- ---------------------------------------------------------------------------
create table if not exists public.daily_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  review_date date not null,
  summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint daily_reviews_unique_user_date unique (user_id, review_date),
  constraint daily_reviews_summary_length
    check (summary is null or char_length(summary) <= 5000)
);

create index if not exists daily_reviews_user_date_idx
  on public.daily_reviews (user_id, review_date desc);

drop trigger if exists daily_reviews_set_updated_at on public.daily_reviews;
create trigger daily_reviews_set_updated_at
  before update on public.daily_reviews
  for each row
  execute function public.set_updated_at();

alter table public.daily_reviews enable row level security;

drop policy if exists "daily_reviews_select_own" on public.daily_reviews;
create policy "daily_reviews_select_own"
  on public.daily_reviews
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "daily_reviews_insert_own" on public.daily_reviews;
create policy "daily_reviews_insert_own"
  on public.daily_reviews
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "daily_reviews_update_own" on public.daily_reviews;
create policy "daily_reviews_update_own"
  on public.daily_reviews
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "daily_reviews_delete_own" on public.daily_reviews;
create policy "daily_reviews_delete_own"
  on public.daily_reviews
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- task_review_details
-- ---------------------------------------------------------------------------
create table if not exists public.task_review_details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null references public.study_tasks (id) on delete cascade,
  review_id uuid not null references public.daily_reviews (id) on delete cascade,
  is_completed boolean not null default false,
  postponed_reason text[] not null default '{}',
  postponed_reason_detail text,
  planned_minutes integer not null default 0,
  actual_minutes integer not null default 0,
  created_at timestamptz not null default now(),

  constraint task_review_details_unique_task unique (review_id, task_id),
  constraint task_review_details_reasons_valid
    check (
      postponed_reason <@ array[
        '時間が足りなかった',
        '他の課題を優先した',
        '課題が難しかった',
        '体調・集中力の問題',
        '予定を忘れていた',
        'その他'
      ]::text[]
    ),
  constraint task_review_details_detail_length
    check (
      postponed_reason_detail is null
      or char_length(postponed_reason_detail) <= 1000
    ),
  constraint task_review_details_planned_range
    check (planned_minutes between 0 and 1440),
  constraint task_review_details_actual_range
    check (actual_minutes between 0 and 100000)
);

create index if not exists task_review_details_review_idx
  on public.task_review_details (review_id);
create index if not exists task_review_details_task_idx
  on public.task_review_details (task_id);
create index if not exists task_review_details_user_idx
  on public.task_review_details (user_id);

alter table public.task_review_details enable row level security;

drop policy if exists "task_review_details_select_own" on public.task_review_details;
create policy "task_review_details_select_own"
  on public.task_review_details
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "task_review_details_insert_own" on public.task_review_details;
create policy "task_review_details_insert_own"
  on public.task_review_details
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.daily_reviews r
      where r.id = review_id
        and r.user_id = auth.uid()
    )
    and exists (
      select 1
      from public.study_tasks t
      where t.id = task_id
        and t.user_id = auth.uid()
    )
  );

drop policy if exists "task_review_details_update_own" on public.task_review_details;
create policy "task_review_details_update_own"
  on public.task_review_details
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.daily_reviews r
      where r.id = review_id
        and r.user_id = auth.uid()
    )
    and exists (
      select 1
      from public.study_tasks t
      where t.id = task_id
        and t.user_id = auth.uid()
    )
  );

drop policy if exists "task_review_details_delete_own" on public.task_review_details;
create policy "task_review_details_delete_own"
  on public.task_review_details
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.study_tasks to authenticated;
grant select, insert, update, delete on public.daily_reviews to authenticated;
grant select, insert, update, delete on public.task_review_details to authenticated;
grant all on public.study_tasks to service_role;
grant all on public.daily_reviews to service_role;
grant all on public.task_review_details to service_role;
revoke all on public.study_tasks from anon;
revoke all on public.daily_reviews from anon;
revoke all on public.task_review_details from anon;
