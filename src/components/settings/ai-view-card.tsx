"use client";

import { useState } from "react";
import {
  Bot,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/form";
import { buildAiViewUrl } from "@/lib/actions/settings";

const SCOPES = [
  { value: "today", label: "今日" },
  { value: "week", label: "今週" },
  { value: "month", label: "今月" },
  { value: "last7", label: "直近7日間" },
  { value: "last30", label: "直近30日間" },
] as const;

type ScopeValue = (typeof SCOPES)[number]["value"];
type FormatValue = "json" | "text";

export function AiViewCard({
  configured,
  secretKeyConfigured,
  userScoped,
  maskedKey,
  siteUrl,
}: {
  configured: boolean;
  secretKeyConfigured: boolean;
  userScoped: boolean;
  maskedKey: string | null;
  siteUrl: string;
}) {
  const [format, setFormat] = useState<FormatValue>("json");
  const [scope, setScope] = useState<ScopeValue>("last7");
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setLoading(true);
    setCopied(false);
    try {
      const result = await buildAiViewUrl({ format, scope });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setUrl(result.url);
      toast.success("AI閲覧用URLを生成しました");
    } catch {
      toast.error("URLの生成に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("URLをコピーしました");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("クリップボードにコピーできませんでした。");
    }
  }

  return (
    <Card>
      <CardHeader className="items-center">
        <div>
          <CardTitle className="flex items-center gap-1.5">
            <Bot className="size-4 text-indigo-500" />
            AI閲覧用エンドポイント
          </CardTitle>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            学習データを読み取り専用でAIに渡すためのURLを生成します。
          </p>
        </div>
        <Badge variant={configured && secretKeyConfigured ? "success" : "warning"}>
          {configured && secretKeyConfigured ? "利用可能" : "要設定"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="ai-format">出力形式</Label>
            <Select
              id="ai-format"
              value={format}
              onChange={(event) => setFormat(event.target.value as FormatValue)}
            >
              <option value="json">JSON（構造化データ）</option>
              <option value="text">テキスト（日本語）</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="ai-scope">取得期間</Label>
            <Select
              id="ai-scope"
              value={scope}
              onChange={(event) => setScope(event.target.value as ScopeValue)}
            >
              {SCOPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={generate} loading={loading}>
            <Sparkles className="size-4" />
            URLを生成
          </Button>
          <span className="text-[10px] text-slate-400">
            キーはこの操作をしたときだけ返されます
          </span>
        </div>

        {url ? (
          <div className="space-y-2 rounded-xl border border-indigo-200/70 bg-indigo-50/50 p-3 dark:border-indigo-400/20 dark:bg-indigo-400/5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                生成されたURL
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={copy}
                >
                  {copied ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  {copied ? "コピー済み" : "コピー"}
                </Button>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="size-3.5" />
                  開く
                </a>
              </div>
            </div>
            <code className="block max-h-32 overflow-y-auto break-all rounded-lg bg-white/80 p-2 font-mono text-[10px] leading-relaxed text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
              {url}
            </code>
            <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-amber-700 dark:text-amber-400">
              <ShieldAlert className="mt-0.5 size-3 shrink-0" />
              このURLには秘密キーが含まれます。第三者に共有しないでください。漏洩した場合は
              AI_VIEW_SECRET_KEY を再生成してください。
            </p>
          </div>
        ) : null}

        <div className="grid gap-2 text-[11px] text-slate-500 dark:text-slate-400 sm:grid-cols-2">
          <div className="flex items-start gap-1.5">
            <KeyRound className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
            <span>
              AI_VIEW_SECRET_KEY:{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] dark:bg-slate-800">
                {configured ? (maskedKey ?? "設定済み") : "未設定"}
              </code>
            </span>
          </div>
          <div className="flex items-start gap-1.5">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
            <span>
              対象ユーザー:{" "}
              {userScoped
                ? "AI_VIEW_USER_ID で固定"
                : "単一ユーザーを自動判定"}
            </span>
          </div>
        </div>

        {!secretKeyConfigured ? (
          <p className="rounded-lg border border-amber-200/70 bg-amber-50/60 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300">
            AI閲覧にはサーバー専用の SUPABASE_SECRET_KEY が必要です。Vercelの環境変数にも設定してください。
          </p>
        ) : null}

        <details className="rounded-xl border border-slate-200/80 p-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-200">
            パラメータとセキュリティ
          </summary>
          <div className="mt-2 space-y-1.5">
            <p>
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] dark:bg-slate-800">
                scope
              </code>
              : today / week / month / last7 / last30 / custom（from・to を併用）
            </p>
            <p>
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] dark:bg-slate-800">
                format
              </code>
              : json（既定）または text
            </p>
            <p>
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] dark:bg-slate-800">
                date
              </code>
              : 基準日（yyyy-MM-dd、省略時は今日）
            </p>
            <p>
              GETのみ・読み取り専用。Cache-Control: no-store と
              X-Robots-Tag: noindex を付与し、アカウント情報やメモ本文は返しません。
            </p>
            <p className="break-all text-slate-400">
              ベースURL: {siteUrl}
            </p>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
