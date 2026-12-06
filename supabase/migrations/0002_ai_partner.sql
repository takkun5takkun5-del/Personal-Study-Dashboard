-- Personal Study Dashboard — AI learning partner
-- Run after 0001_init.sql.
--
-- Adds:
--   public.ai_settings             AIプロバイダー・レポート・通知の設定
--   public.ai_conversations        AIチャットの会話
--   public.ai_messages             会話メッセージ
--   public.ai_daily_reports        日次AIレポート（1日1件）
--   public.ai_schedule_proposals   スケジュール調整案
--   public.ai_test_plans           テスト逆算プラン
--   public.app_notifications       アプリ内通知
--   public.push_subscriptions      Web Push購読
--   public.ai_request_log          AI利用回数（レート制限）
--
-- Every table is protected by RLS with `user_id = auth.uid()`.
-- AI output is stored as validated JSON, never executed as SQL.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- ai_settings
-- ---------------------------------------------------------------------------
create table if not exists public.ai_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider text not null default 'groq',
  model text,
  report_enabled boolean not null default true,
  report_time time not null default '21:00',
  notify_enabled boolean not null default true,
  notify_task_lead_minutes integer not null default 15,
  notify_deadline_lead_hours integer not null default 24,
  notify_report boolean not null default true,
  notify_schedule boolean not null default true,
  push_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint ai_settings_provider_valid
    check (provider in ('groq', 'gemini')),
  constraint ai_settings_model_length
    check (model is null or char_length(model) between 1 and 120),
  constraint ai_settings_task_lead_range
    check (notify_task_lead_minutes between 0 and 180),
  constraint ai_settings_deadline_lead_range
    check (notify_deadline_lead_hours between 0 and 168)
);

drop trigger if exists ai_settings_set_updated_at on public.ai_settings;
create trigger ai_settings_set_updated_at
  before update on public.ai_settings
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- ai_conversations
-- ---------------------------------------------------------------------------
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '新しい会話',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint ai_conversations_title_length
    check (char_length(title) between 1 and 80)
);

create index if not exists ai_conversations_user_updated_idx
  on public.ai_conversations (user_id, updated_at desc);

drop trigger if exists ai_conversations_set_updated_at on public.ai_conversations;
create trigger ai_conversations_set_updated_at
  before update on public.ai_conversations
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- ai_messages
-- ---------------------------------------------------------------------------
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role text not null,
  content text not null,
  created_at timestamptz not null default now(),

  constraint ai_messages_role_valid
    check (role in ('user', 'assistant')),
  constraint ai_messages_content_length
    check (char_length(content) between 1 and 8000)
);

create index if not exists ai_messages_conversation_idx
  on public.ai_messages (conversation_id, created_at);
create index if not exists ai_messages_user_idx
  on public.ai_messages (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- ai_daily_reports
-- ---------------------------------------------------------------------------
create table if not exists public.ai_daily_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  report_date date not null,
  status text not null default 'ready',
  provider text not null default 'groq',
  model text not null default '',
  content jsonb not null default '{}'::jsonb,
  error text,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint ai_daily_reports_unique_user_date unique (user_id, report_date),
  constraint ai_daily_reports_status_valid
    check (status in ('ready', 'failed')),
  constraint ai_daily_reports_error_length
    check (error is null or char_length(error) <= 1000)
);

create index if not exists ai_daily_reports_user_date_idx
  on public.ai_daily_reports (user_id, report_date desc);

drop trigger if exists ai_daily_reports_set_updated_at on public.ai_daily_reports;
create trigger ai_daily_reports_set_updated_at
  before update on public.ai_daily_reports
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- ai_schedule_proposals
-- ---------------------------------------------------------------------------
create table if not exists public.ai_schedule_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending',
  summary text not null,
  changes jsonb not null default '[]'::jsonb,
  provider text not null default 'groq',
  model text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz,

  constraint ai_schedule_proposals_status_valid
    check (status in ('pending', 'applied', 'partial', 'rejected')),
  constraint ai_schedule_proposals_summary_length
    check (char_length(summary) between 1 and 1000)
);

create index if not exists ai_schedule_proposals_user_created_idx
  on public.ai_schedule_proposals (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- ai_test_plans
-- ---------------------------------------------------------------------------
create table if not exists public.ai_test_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  test_name text not null,
  test_date date not null,
  subject text not null,
  scope text not null,
  target_score integer,
  daily_minutes integer not null default 120,
  status text not null default 'pending',
  plan jsonb not null default '{}'::jsonb,
  provider text not null default 'groq',
  model text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz,

  constraint ai_test_plans_status_valid
    check (status in ('pending', 'applied', 'partial', 'rejected')),
  constraint ai_test_plans_subject_valid
    check (subject in ('数学', '英語', '国語', '理科', '社会', 'その他')),
  constraint ai_test_plans_target_score_range
    check (target_score is null or target_score between 0 and 100),
  constraint ai_test_plans_daily_minutes_range
    check (daily_minutes between 15 and 480)
);

create index if not exists ai_test_plans_user_created_idx
  on public.ai_test_plans (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- app_notifications
-- ---------------------------------------------------------------------------
create table if not exists public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  href text,
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),

  constraint app_notifications_unique_user_dedupe unique (user_id, dedupe_key),
  constraint app_notifications_kind_valid
    check (kind in ('task_start', 'deadline', 'unfinished', 'report', 'schedule', 'system')),
  constraint app_notifications_title_length
    check (char_length(title) between 1 and 160),
  constraint app_notifications_body_length
    check (body is null or char_length(body) <= 1000)
);

create index if not exists app_notifications_user_created_idx
  on public.app_notifications (user_id, created_at desc);
create index if not exists app_notifications_user_unread_idx
  on public.app_notifications (user_id, read_at);

-- ---------------------------------------------------------------------------
-- push_subscriptions
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),

  constraint push_subscriptions_unique_user_endpoint unique (user_id, endpoint),
  constraint push_subscriptions_endpoint_length
    check (char_length(endpoint) between 10 and 2000)
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- ai_request_log
-- ---------------------------------------------------------------------------
create table if not exists public.ai_request_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_request_log_user_created_idx
  on public.ai_request_log (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
  tables text[] := array[
    'ai_settings',
    'ai_conversations',
    'ai_messages',
    'ai_daily_reports',
    'ai_schedule_proposals',
    'ai_test_plans',
    'app_notifications',
    'push_subscriptions',
    'ai_request_log'
  ];
begin
  foreach tbl in array tables loop
    execute format('alter table public.%I enable row level security', tbl);

    execute format('drop policy if exists "%s_select_own" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_select_own" on public.%I for select to authenticated using (user_id = auth.uid())',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_insert_own" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_insert_own" on public.%I for insert to authenticated with check (user_id = auth.uid())',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_update_own" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_update_own" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_delete_own" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_delete_own" on public.%I for delete to authenticated using (user_id = auth.uid())',
      tbl, tbl
    );

    execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);
    execute format('grant all on public.%I to service_role', tbl);
    execute format('revoke all on public.%I from anon', tbl);
  end loop;
end $$;

-- ai_request_log uses an identity column; authenticated users only need
-- insert/select. Tighten the grants created by the loop above.
revoke update, delete on public.ai_request_log from authenticated;
