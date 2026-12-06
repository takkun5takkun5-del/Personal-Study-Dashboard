import type { Metadata } from "next";
import { headers } from "next/headers";
import {
  CheckCircle2,
  Clock3,
  Database,
  KeyRound,
  ShieldCheck,
  Sparkles,
  UserRound,
  XCircle,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { countTasks } from "@/lib/data/tasks";
import { countReviews } from "@/lib/data/reviews";
import { getAiSettings } from "@/lib/data/ai";
import { getProviderStatus } from "@/lib/ai/provider";
import { isPushConfigured } from "@/lib/notifications/push";
import {
  isAiViewConfigured,
  isSecretKeyConfigured,
} from "@/lib/supabase/server-env";
import { AiViewCard } from "@/components/settings/ai-view-card";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";
import { PushSettings } from "@/components/settings/push-settings";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { formatJst } from "@/lib/date";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "設定",
};

function maskKey(key: string | undefined): string | null {
  if (!key) return null;
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

function hostOf(url: string | undefined): string {
  if (!url) return "SupabaseのURL";
  try {
    return new URL(url).host;
  } catch {
    return "URLの形式を確認してください";
  }
}

function StatusRow({
  label,
  configured,
  hint,
}: {
  label: string;
  configured: boolean;
  hint?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0 dark:border-slate-800">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
          {label}
        </p>
        {hint ? (
          <p className="mt-0.5 text-[10px] leading-relaxed text-slate-400">
            {hint}
          </p>
        ) : null}
      </div>
      <Badge
        variant={configured ? "success" : "warning"}
        className="shrink-0"
      >
        {configured ? (
          <CheckCircle2 className="size-3" />
        ) : (
          <XCircle className="size-3" />
        )}
        {configured ? "設定済み" : "未設定"}
      </Badge>
    </div>
  );
}

export default async function SettingsPage() {
  const user = await requireUser();
  const [taskCount, reviewCount, aiSettings] = await Promise.all([
    countTasks(user.id),
    countReviews(user.id),
    getAiSettings(user.id),
  ]);
  const providerStatus = getProviderStatus();
  const pushConfigured = isPushConfigured();
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";

  const headerList = await headers();
  const host =
    headerList.get("x-forwarded-host") ??
    headerList.get("host") ??
    "localhost:3000";
  const proto =
    headerList.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https");
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || `${proto}://${host}`
  ).replace(/\/+$/, "");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const hasPublishableKey = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
  );
  const hasSecretKey = isSecretKeyConfigured();
  const hasAiKey = isAiViewConfigured();
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasCron = Boolean(process.env.CRON_SECRET?.trim());
  const userScoped = Boolean(process.env.AI_VIEW_USER_ID?.trim());
  const maskedKey = maskKey(process.env.AI_VIEW_SECRET_KEY);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Settings"
        title="設定"
        description="アカウント、AIプロバイダー、日次レポート、通知、接続状態を確認できます。APIキーはサーバー側でのみ扱います。"
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="items-center">
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <UserRound className="size-4 text-indigo-500" />
                アカウント
              </CardTitle>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                ログイン中のユーザー情報
              </p>
            </div>
            <Badge variant="success">ログイン中</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                メールアドレス
              </p>
              <p className="mt-0.5 break-all text-sm font-medium text-slate-900 dark:text-slate-100">
                {user.email ?? "（未設定）"}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  ユーザーID
                </p>
                <p className="mt-0.5 break-all font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {user.id}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  登録日
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {user.created_at
                    ? formatJst(user.created_at, "yyyy年M月d日")
                    : "—"}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 text-[10px] leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
              すべてのデータはRLSによりこのユーザーだけが読み書きできます。Secret
              keyはブラウザに公開されません。
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="items-center">
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <Database className="size-4 text-indigo-500" />
                接続と環境変数
              </CardTitle>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                値そのものは表示しません
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <StatusRow
              label="NEXT_PUBLIC_SUPABASE_URL"
              configured={Boolean(supabaseUrl)}
              hint={hostOf(supabaseUrl)}
            />
            <StatusRow
              label="NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
              configured={hasPublishableKey}
              hint="ブラウザで使用する公開キー（sb_publishable_...）"
            />
            <StatusRow
              label="SUPABASE_SECRET_KEY"
              configured={hasSecretKey}
              hint="AI閲覧エンドポイント専用（サーバーのみ / sb_secret_...）"
            />
            <StatusRow
              label="AI_VIEW_SECRET_KEY"
              configured={hasAiKey}
              hint={maskedKey ? `現在のキー: ${maskedKey}` : "AI閲覧用の秘密キー"}
            />
            <StatusRow
              label="GROQ_API_KEY"
              configured={hasGroq}
              hint="Groq API（サーバーのみ）"
            />
            <StatusRow
              label="GEMINI_API_KEY"
              configured={hasGemini}
              hint="Google Gemini API（サーバーのみ）"
            />
            <StatusRow
              label="CRON_SECRET"
              configured={hasCron}
              hint="Cronエンドポイントの保護トークン"
            />
            <StatusRow
              label="VAPID keys"
              configured={pushConfigured}
              hint="Web Push通知（任意）"
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
        <Card>
          <CardHeader className="items-center">
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <Sparkles className="size-4 text-indigo-500" />
                AI学習パートナー
              </CardTitle>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                プロバイダー・モデル・日次レポート・通知の設定
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <AiSettingsForm
              initial={{
                provider: aiSettings.provider,
                model: aiSettings.model ?? "",
                reportEnabled: aiSettings.report_enabled,
                reportTime: aiSettings.report_time,
                notifyEnabled: aiSettings.notify_enabled,
                notifyTaskLeadMinutes: aiSettings.notify_task_lead_minutes,
                notifyDeadlineLeadHours: aiSettings.notify_deadline_lead_hours,
                notifyReport: aiSettings.notify_report,
                notifySchedule: aiSettings.notify_schedule,
              }}
              status={providerStatus}
            />
          </CardContent>
        </Card>

        <PushSettings
          publicKey={vapidPublicKey}
          configured={pushConfigured}
          pushEnabled={aiSettings.push_enabled}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
        <AiViewCard
          configured={hasAiKey}
          secretKeyConfigured={hasSecretKey}
          userScoped={userScoped}
          maskedKey={maskedKey}
          siteUrl={siteUrl}
        />

        <div className="space-y-4">
          <Card>
            <CardHeader className="items-center">
              <div>
                <CardTitle className="flex items-center gap-1.5">
                  <Clock3 className="size-4 text-indigo-500" />
                  データとタイムゾーン
                </CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  保存状況の概要
                </p>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                  <p className="text-[10px] text-slate-400">学習予定</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                    {taskCount}
                    <span className="ml-0.5 text-[10px] font-medium text-slate-400">
                      件
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                  <p className="text-[10px] text-slate-400">振り返り</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                    {reviewCount}
                    <span className="ml-0.5 text-[10px] font-medium text-slate-400">
                      件
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">
                  タイムゾーン
                </span>
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Asia/Tokyo
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">
                  サイトURL
                </span>
                <span className="max-w-[60%] truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {siteUrl}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="items-center">
              <div>
                <CardTitle className="flex items-center gap-1.5">
                  <KeyRound className="size-4 text-indigo-500" />
                  セキュリティのヒント
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                <li className="flex gap-1.5">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-indigo-400" />
                  AI_VIEW_SECRET_KEY は
                  <code className="mx-1 rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] dark:bg-slate-800">
                    openssl rand -hex 32
                  </code>
                  で生成した長いランダム値を使用してください。
                </li>
                <li className="flex gap-1.5">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-indigo-400" />
                  複数ユーザーで使う場合は AI_VIEW_USER_ID
                  を設定し、AIに渡すユーザーを固定してください。
                </li>
                <li className="flex gap-1.5">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-indigo-400" />
                  AI閲覧URLは第三者と共有せず、漏洩時はキーを再生成してください。
                </li>
                <li className="flex gap-1.5">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-indigo-400" />
                  .env.local はGitにコミットせず、VercelではEnvironment
                  Variablesに登録してください。
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <p className={cn("pb-2 text-center text-[10px] text-slate-400")}>
        Personal Study Dashboard ・ Asia/Tokyo ・ Supabase RLS enabled
      </p>
    </div>
  );
}
