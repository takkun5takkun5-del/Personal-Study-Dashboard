import {
  ArrowRight,
  Database,
  GraduationCap,
  KeyRound,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card } from "@/components/ui/card";

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-100 dark:border-slate-700">
      <code>{children}</code>
    </pre>
  );
}

export function SetupRequired() {
  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_40%_at_50%_0%,rgba(99,102,241,0.12),transparent_70%)]" />
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <Card className="w-full max-w-3xl p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
            <GraduationCap className="size-6" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
              Personal Study Dashboard
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              データベースの設定が必要です
            </h1>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Supabaseの環境変数が未設定のため、データの保存・取得を開始できません。
          以下の手順で設定すると、すぐにアプリを利用できます。
        </p>

        <div className="mt-6 space-y-5">
          <section className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
              1
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Database className="size-4 text-slate-400" />
                Supabaseプロジェクトを作成する
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Supabaseで新規プロジェクトを作成し、SQL Editorで
                <code className="mx-1 rounded bg-slate-100 px-1 py-0.5 text-[11px] dark:bg-slate-800">
                  supabase/migrations/0001_init.sql
                </code>
                を実行してください。テーブル、インデックス、RLSポリシーがまとめて作成されます。
              </p>
            </div>
          </section>

          <section className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
              2
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Terminal className="size-4 text-slate-400" />
                環境変数を .env.local に設定する
              </h2>
              <Code>{`NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
AI_VIEW_SECRET_KEY=generate-with-openssl-rand-hex-32`}</Code>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                値はSupabaseの Project Settings → API Keys から取得できます。
                新しい Publishable key はブラウザ用、Secret key
                はサーバー専用です。AIページのキーは
                <code className="mx-1 rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">
                  openssl rand -hex 32
                </code>
                で生成してください。.env.localはGitにコミットしないでください。
              </p>
            </div>
          </section>

          <section className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
              3
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <KeyRound className="size-4 text-slate-400" />
                ユーザーを作成してログインする
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Supabaseの Authentication → Users でユーザーを作成するか、ログイン画面の「新規登録」から作成してください。
                個人利用の場合は、作成後にSupabase側で新規登録を無効化することをおすすめします。
              </p>
            </div>
          </section>
        </div>

        <div className="mt-6 flex items-start gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-3 text-[11px] leading-relaxed text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <p>
            すべてのテーブルでRLSを有効化しています。ブラウザには Publishable
            keyのみが渡り、Secret keyはAI読み取りエンドポイントのサーバー処理でのみ使用します。
          </p>
        </div>

        <p className="mt-4 flex items-center gap-1 text-[11px] text-slate-400">
          設定後にページを再読み込みしてください
          <ArrowRight className="size-3" />
        </p>
      </Card>
    </div>
  );
}
