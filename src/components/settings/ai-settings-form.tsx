"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  Clock3,
  FlaskConical,
  Save,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  FieldHint,
  Input,
  Label,
  Select,
} from "@/components/ui/form";
import {
  saveAiSettingsAction,
  testAiConnectionAction,
} from "@/lib/actions/ai";
import {
  AI_PROVIDERS,
  AI_PROVIDER_IDS,
  type AiProviderId,
} from "@/lib/ai/shared";
import { cn } from "@/lib/utils";

export type AiSettingsFormValues = {
  provider: AiProviderId;
  model: string;
  reportEnabled: boolean;
  reportTime: string;
  notifyEnabled: boolean;
  notifyTaskLeadMinutes: number;
  notifyDeadlineLeadHours: number;
  notifyReport: boolean;
  notifySchedule: boolean;
};

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200/80 p-3 transition dark:border-slate-800",
        disabled ? "opacity-50" : "hover:bg-slate-50/60 dark:hover:bg-slate-800/40",
      )}
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium text-slate-700 dark:text-slate-200">
          {label}
        </span>
        <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-400">
          {description}
        </span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-indigo-600"
      />
    </label>
  );
}

export function AiSettingsForm({
  initial,
  status,
}: {
  initial: AiSettingsFormValues;
  status: Record<AiProviderId, boolean>;
}) {
  const router = useRouter();
  const [provider, setProvider] = useState<AiProviderId>(initial.provider);
  const [model, setModel] = useState(initial.model);
  const [reportEnabled, setReportEnabled] = useState(initial.reportEnabled);
  const [reportTime, setReportTime] = useState(initial.reportTime);
  const [notifyEnabled, setNotifyEnabled] = useState(initial.notifyEnabled);
  const [taskLead, setTaskLead] = useState(initial.notifyTaskLeadMinutes);
  const [deadlineLead, setDeadlineLead] = useState(
    initial.notifyDeadlineLeadHours,
  );
  const [notifyReport, setNotifyReport] = useState(initial.notifyReport);
  const [notifySchedule, setNotifySchedule] = useState(initial.notifySchedule);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      const result = await saveAiSettingsAction({
        provider,
        model: model.trim() ? model.trim() : null,
        reportEnabled,
        reportTime,
        notifyEnabled,
        notifyTaskLeadMinutes: taskLead,
        notifyDeadlineLeadHours: deadlineLead,
        notifyReport,
        notifySchedule,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "AI設定を保存しました");
      router.refresh();
    } catch {
      toast.error("AI設定の保存に失敗しました。");
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    try {
      const result = await testAiConnectionAction();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "接続できました");
    } catch {
      toast.error("接続テストに失敗しました。");
    } finally {
      setTesting(false);
    }
  }

  const anyKeyConfigured = AI_PROVIDER_IDS.some((id) => status[id]);

  const providerSection = (
    <>
      <div>
        <Label>AIプロバイダー</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {AI_PROVIDER_IDS.map((id) => {
            const meta = AI_PROVIDERS[id];
            const active = provider === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setProvider(id);
                  setModel("");
                }}
                aria-pressed={active}
                className={cn(
                  "rounded-xl border p-3 text-left transition",
                  active
                    ? "border-indigo-300 bg-indigo-50/60 ring-2 ring-indigo-500/20 dark:border-indigo-400/30 dark:bg-indigo-400/10"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {meta.label}
                  </span>
                  <Badge variant={status[id] ? "success" : "warning"}>
                    {status[id] ? "設定済み" : "未設定"}
                  </Badge>
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {meta.description}
                </p>
                <p className="mt-1 font-mono text-[9px] text-slate-400">
                  {meta.keyEnv}
                </p>
              </button>
            );
          })}
        </div>
        <FieldHint>
          選択したプロバイダーのキーが未設定でも、もう一方が設定済みなら自動でそちらを使用します。テスト逆算プランナーとスケジュール調整は、長いJSON生成に強いGeminiを優先します（Geminiのキーが設定済みの場合）。チャットとレポートは選択したプロバイダーを使います。
        </FieldHint>
      </div>

      <div>
        <Label htmlFor="ai-model">モデル名（任意）</Label>
        <Input
          id="ai-model"
          value={model}
          onChange={(event) => setModel(event.target.value)}
          placeholder={AI_PROVIDERS[provider].defaultModel}
          maxLength={120}
        />
        <FieldHint>
          空欄の場合は環境変数 {AI_PROVIDERS[provider].modelEnv} または既定値（
          {AI_PROVIDERS[provider].defaultModel}）を使用します。
        </FieldHint>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
        <FlaskConical className="size-3.5 text-indigo-500" />
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          保存済みの設定でAPI接続を確認できます。
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleTest}
          loading={testing}
          className="ml-auto"
        >
          接続テスト
        </Button>
      </div>

    </>
  );

  return (
    <div className="space-y-5">
      {anyKeyConfigured ? (
        <details className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
          <summary className="cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-200">
            詳細設定（APIキー・プロバイダー・モデル）
          </summary>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
            APIキーは環境変数で設定済みです。通常は開く必要はありません。
          </p>
          <div className="mt-4 space-y-5">{providerSection}</div>
        </details>
      ) : (
        providerSection
      )}

      <div className="space-y-2">
        <Label className="flex items-center gap-1.5">
          <Clock3 className="size-3.5 text-slate-400" />
          日次レポート
        </Label>
        <ToggleRow
          label="毎日のAIレポートを自動生成"
          description="設定時刻にCronが学習データを分析します。Hobbyプランでは21:00 JSTに実行されます。"
          checked={reportEnabled}
          onChange={setReportEnabled}
        />
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              実行時刻（Asia/Tokyo）
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              Proプランまたは外部スケジューラでは毎時Cronで各時刻に対応します。
            </p>
          </div>
          <Input
            type="time"
            value={reportTime}
            onChange={(event) => setReportTime(event.target.value)}
            disabled={!reportEnabled}
            className="w-28 shrink-0"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label className="flex items-center gap-1.5">
          <BellRing className="size-3.5 text-slate-400" />
          通知
        </Label>
        <ToggleRow
          label="通知を有効にする"
          description="学習開始・提出期限・未完了タスク・レポート完成などを通知します。"
          checked={notifyEnabled}
          onChange={setNotifyEnabled}
        />
        <p className="px-1 text-[10px] leading-relaxed text-slate-400">
          アプリ内通知（ベル）はこの設定で有効になります。端末へのWeb
          Pushは、下の「Web Push通知」カードから個別に登録してください。
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
            <Label htmlFor="lead-task" className="mb-1">
              学習開始の何分前
            </Label>
            <Select
              id="lead-task"
              value={String(taskLead)}
              onChange={(event) => setTaskLead(Number(event.target.value))}
              disabled={!notifyEnabled}
            >
              {[0, 5, 10, 15, 30, 60].map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? "開始時刻" : `${value}分前`}
                </option>
              ))}
            </Select>
          </div>
          <div className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
            <Label htmlFor="lead-deadline" className="mb-1">
              提出期限の何時間前
            </Label>
            <Select
              id="lead-deadline"
              value={String(deadlineLead)}
              onChange={(event) => setDeadlineLead(Number(event.target.value))}
              disabled={!notifyEnabled}
            >
              {[0, 1, 3, 6, 12, 24, 48, 72, 168].map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? "期限時刻" : `${value}時間前`}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <ToggleRow
          label="AIレポート完成を通知"
          description="日次レポートが生成されたときに通知します。"
          checked={notifyReport}
          onChange={setNotifyReport}
          disabled={!notifyEnabled}
        />
        <ToggleRow
          label="スケジュール調整案を通知"
          description="AIが新しい調整案を作成したときに通知します。"
          checked={notifySchedule}
          onChange={setNotifySchedule}
          disabled={!notifyEnabled}
        />
      </div>

      <div className="flex justify-end">
        <Button type="button" onClick={handleSave} loading={saving}>
          {saving ? null : <Save className="size-4" />}
          AI設定を保存
        </Button>
      </div>

      <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-400">
        <Sparkles className="mt-0.5 size-3 shrink-0 text-indigo-400" />
        APIキーはサーバー側の環境変数（GROQ_API_KEY / GEMINI_API_KEY）でのみ管理されます。ブラウザには送信されません。
      </p>
    </div>
  );
}
