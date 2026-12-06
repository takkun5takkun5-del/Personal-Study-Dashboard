import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  GraduationCap,
  NotebookPen,
  ShieldCheck,
  Sparkles,
  Timer,
} from "lucide-react";
import { AuthForm } from "@/components/auth-form";
import { SetupRequired } from "@/components/setup-required";
import { ThemeToggle } from "@/components/theme-toggle";
import { getCurrentUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ログイン",
  robots: { index: false, follow: false },
};

const FEATURES = [
  {
    icon: CalendarDays,
    title: "予定と実績をひとつのカレンダーに",
    description: "月・週・今日の表示を切り替え、学習予定を直感的に管理。",
  },
  {
    icon: Timer,
    title: "タイマーで実績時間を正確に記録",
    description: "開始・一時停止・再開・終了。予定との差分も自動計算。",
  },
  {
    icon: NotebookPen,
    title: "日次振り返りで次の日につなげる",
    description: "未完了の理由、時間超過、翌日への繰り越しを記録。",
  },
  {
    icon: BarChart3,
    title: "学習の傾向をデータで把握",
    description: "科目別の学習時間、完了率、予定と実績の乖離を可視化。",
  },
];

export default async function LoginPage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <div className="relative min-h-dvh overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="pointer-events-none absolute -left-24 -top-24 size-[28rem] rounded-full bg-indigo-500/10 blur-3xl dark:bg-indigo-500/15" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 size-[30rem] rounded-full bg-violet-500/10 blur-3xl dark:bg-violet-500/10" />
      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>

      <div className="relative mx-auto grid min-h-dvh max-w-6xl items-center gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-10">
        <section className="hidden flex-col lg:flex">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
              <GraduationCap className="size-6" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
                Personal Study Dashboard
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                学びの計画と記録を、ひとつに。
              </p>
            </div>
          </div>

          <h1 className="mt-10 max-w-lg text-4xl font-semibold leading-[1.2] tracking-tight text-slate-900 dark:text-slate-50">
            毎日の学習を、
            <br />
            <span className="bg-gradient-to-r from-indigo-600 to-violet-500 bg-clip-text text-transparent dark:from-indigo-400 dark:to-violet-300">
              静かに前へ進める。
            </span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            予定を立てる、実績を記録する、振り返る。学習のサイクルをひとつの画面にまとめた、個人専用のダッシュボードです。
          </p>

          <div className="mt-10 grid max-w-xl gap-3 sm:grid-cols-2">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <span className="flex size-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    <Icon className="size-4" />
                  </span>
                  <p className="mt-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {feature.title}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" />
              RLSで保護された個人データ
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-3.5" />
              AI読み取り専用ページ対応
            </span>
            <span>Asia/Tokyo</span>
          </div>
        </section>

        <section className="mx-auto w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
              <GraduationCap className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Study Dashboard
              </p>
              <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                Personal Study
              </p>
            </div>
          </div>

          <AuthForm />

          <p className="mt-5 text-center text-[11px] text-slate-400 dark:text-slate-500">
            Personal Study Dashboard · 学習予定・実績管理
          </p>
        </section>
      </div>
    </div>
  );
}
