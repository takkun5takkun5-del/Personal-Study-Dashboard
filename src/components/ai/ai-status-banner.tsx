import Link from "next/link";
import { AlertTriangle, CheckCircle2, KeyRound } from "lucide-react";
import { AI_PROVIDERS, type AiProviderId } from "@/lib/ai/shared";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";

export function AiStatusBanner({
  status,
  provider,
}: {
  status: Record<AiProviderId, boolean>;
  provider: AiProviderId;
}) {
  const anyConfigured = status.groq || status.gemini;

  if (!anyConfigured) {
    return (
      <div className="rounded-2xl border border-amber-200/70 bg-amber-50/70 p-4 dark:border-amber-400/20 dark:bg-amber-400/10">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              AIプロバイダーのAPIキーが未設定です
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-800/90 dark:text-amber-300/90">
              チャット・日次レポート・スケジュール調整・テスト逆算プランを使うには、
              <code className="mx-1 rounded bg-amber-100/80 px-1 py-0.5 font-mono text-[10px] dark:bg-amber-400/10">
                GROQ_API_KEY
              </code>
              または
              <code className="mx-1 rounded bg-amber-100/80 px-1 py-0.5 font-mono text-[10px] dark:bg-amber-400/10">
                GEMINI_API_KEY
              </code>
              をサーバー側の環境変数に登録してください。キーはブラウザには公開されません。
            </p>
            <Link
              href="/settings"
              className={buttonClasses({
                variant: "secondary",
                size: "sm",
                className: "mt-3",
              })}
            >
              <KeyRound className="size-3.5" />
              設定を確認する
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
      <CheckCircle2 className="size-3.5 text-emerald-500" />
      <span className="font-medium text-slate-700 dark:text-slate-200">
        AI接続
      </span>
      <span>使用中: {AI_PROVIDERS[provider].label}</span>
      <span className="text-slate-300 dark:text-slate-700">|</span>
      {(["groq", "gemini"] as const).map((id) => (
        <Badge key={id} variant={status[id] ? "success" : "default"}>
          {AI_PROVIDERS[id].label}
          {status[id] ? " 設定済み" : " 未設定"}
        </Badge>
      ))}
      <span className="ml-auto text-[10px]">
        無料枠の範囲で利用します（自動課金なし）
      </span>
    </div>
  );
}
