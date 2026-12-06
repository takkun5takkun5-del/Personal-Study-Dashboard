import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
        <GraduationCap className="size-6" />
      </span>
      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
        404 Not Found
      </p>
      <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
        ページが見つかりません
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        リンクが変更されたか、ページが削除された可能性があります。
      </p>
      <Link href="/dashboard" className={buttonClasses({ className: "mt-6" })}>
        ダッシュボードへ戻る
      </Link>
    </div>
  );
}
