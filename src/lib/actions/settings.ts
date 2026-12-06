"use server";

import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";

type AiViewFormat = "json" | "text";

const ALLOWED_SCOPES = [
  "today",
  "week",
  "month",
  "last7",
  "last30",
] as const;

type AiViewScope = (typeof ALLOWED_SCOPES)[number];

export type AiViewUrlResult =
  | {
      ok: true;
      url: string;
      maskedKey: string;
      baseUrl: string;
    }
  | { ok: false; error: string };

function maskKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

/**
 * Builds the read-only AI view URL on demand. The secret key is never embedded
 * in the initial HTML; it is only returned to an authenticated user who
 * explicitly requests it.
 */
export async function buildAiViewUrl(input: {
  format?: AiViewFormat;
  scope?: AiViewScope;
}): Promise<AiViewUrlResult> {
  await requireUser();

  const key = process.env.AI_VIEW_SECRET_KEY?.trim();
  if (!key) {
    return {
      ok: false,
      error:
        "AI_VIEW_SECRET_KEY が設定されていません。.env.local に追加して再起動してください。",
    };
  }

  const format: AiViewFormat = input.format === "text" ? "text" : "json";
  const scope: AiViewScope = ALLOWED_SCOPES.includes(
    input.scope as AiViewScope,
  )
    ? (input.scope as AiViewScope)
    : "last7";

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

  const configuredBase = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const baseUrl = (configuredBase || `${proto}://${host}`).replace(/\/+$/, "");

  const params = new URLSearchParams({ key, format, scope });
  return {
    ok: true,
    url: `${baseUrl}/ai-view?${params.toString()}`,
    maskedKey: maskKey(key),
    baseUrl,
  };
}
