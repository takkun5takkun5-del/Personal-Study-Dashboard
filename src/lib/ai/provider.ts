import "server-only";

import {
  parseProviderErrorBody,
  providerErrorMessage,
} from "./provider-errors";
import {
  AI_PROVIDERS,
  AI_PROVIDER_IDS,
  AiError,
  type AiProviderId,
} from "./shared";

export type AiMessage = { role: "user" | "assistant"; content: string };

export type AiGenerateInput = {
  system: string;
  messages: AiMessage[];
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  timeoutMs?: number;
  /** Per-request model override (from user settings). */
  model?: string;
  /** 画像入力（現在はGeminiのみ対応）。base64はデータURL接頭辞なし。 */
  image?: { mimeType: string; dataBase64: string };
};

export type AiResult = {
  text: string;
  provider: AiProviderId;
  model: string;
};

export type AiProvider = {
  id: AiProviderId;
  label: string;
  defaultModel: string;
  isConfigured: () => boolean;
  generate: (input: AiGenerateInput) => Promise<AiResult>;
};

const DEFAULT_TIMEOUT_MS = 30_000;

function readKey(id: AiProviderId): string {
  const key = process.env[AI_PROVIDERS[id].keyEnv]?.trim();
  if (!key) {
    throw new AiError(
      "missing_key",
      `${AI_PROVIDERS[id].keyEnv} が設定されていません。`,
    );
  }
  return key;
}

function resolveModel(id: AiProviderId, override?: string): string {
  const cleaned = override?.trim();
  if (cleaned) return cleaned;
  return (
    process.env[AI_PROVIDERS[id].modelEnv]?.trim() ||
    AI_PROVIDERS[id].defaultModel
  );
}

function normalizeProviderId(value: string | null | undefined): AiProviderId | null {
  return AI_PROVIDER_IDS.find((id) => id === value) ?? null;
}

export function defaultProviderId(): AiProviderId {
  return normalizeProviderId(process.env.AI_DEFAULT_PROVIDER?.trim()) ?? "groq";
}

function isConfigured(id: AiProviderId): boolean {
  return Boolean(process.env[AI_PROVIDERS[id].keyEnv]?.trim());
}

async function safeFetch(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new AiError("timeout", "AIの応答がタイムアウトしました。");
    }
    throw new AiError("network", "AIサーバーに接続できませんでした。");
  }
}

async function readErrorStatus(
  response: Response,
  providerId: AiProviderId,
): Promise<never> {
  const bodyText = await response.text().catch(() => "");
  const detail = parseProviderErrorBody(bodyText);
  const label = AI_PROVIDERS[providerId].label;
  // 原因切り分け用に、ステータスとプロバイダーの詳細だけを残す（キーは含めない）
  console.error(
    "[ai-provider]",
    providerId,
    response.status,
    detail.code ?? "-",
    detail.message,
  );
  const message = providerErrorMessage(label, response.status, detail);
  if (response.status === 429) {
    throw new AiError("rate_limit", message, 429);
  }
  throw new AiError("server", message, response.status);
}

const groqProvider: AiProvider = {
  id: "groq",
  label: "Groq",
  defaultModel: AI_PROVIDERS.groq.defaultModel,
  isConfigured: () => isConfigured("groq"),
  async generate(input) {
    const key = readKey("groq");
    const model = resolveModel("groq", input.model);
    const response = await safeFetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: input.system },
            ...input.messages.map((message) => ({
              role: message.role,
              content: message.content,
            })),
          ],
          temperature: input.temperature ?? 0.4,
          max_tokens: input.maxTokens ?? 1200,
          // GPT-OSSは推論トークンが出力枠を圧迫するため、JSON生成では推論を軽くする
          ...(model.startsWith("openai/gpt-oss")
            ? { reasoning_effort: input.json ? "low" : "medium" }
            : {}),
          ...(input.json ? { response_format: { type: "json_object" } } : {}),
        }),
      },
      input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );

    if (!response.ok) await readErrorStatus(response, "groq");

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new AiError("bad_response", "AIの応答を解析できませんでした。");
    }

    const choice = (
      data as {
        choices?: {
          message?: { content?: unknown };
          finish_reason?: unknown;
        }[];
      }
    ).choices?.[0];
    const text = choice?.message?.content;

    if (typeof text !== "string" || text.trim() === "") {
      if (choice?.finish_reason === "length") {
        throw new AiError(
          "bad_response",
          "AIの出力上限に達しました。範囲を絞るか、もう一度お試しください。",
        );
      }
      throw new AiError("bad_response", "AIの応答が空でした。");
    }

    return { text: text.trim(), provider: "groq", model };
  },
};

const geminiProvider: AiProvider = {
  id: "gemini",
  label: "Google Gemini",
  defaultModel: AI_PROVIDERS.gemini.defaultModel,
  isConfigured: () => isConfigured("gemini"),
  async generate(input) {
    const key = readKey("gemini");
    const model = resolveModel("gemini", input.model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const response = await safeFetch(
      url,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: input.system }] },
          contents: input.messages.map((message, index) => ({
            role: message.role === "assistant" ? "model" : "user",
            parts: [
              { text: message.content },
              // 画像は最後のユーザーメッセージに添付する
              ...(input.image && index === input.messages.length - 1
                ? [
                    {
                      inlineData: {
                        mimeType: input.image.mimeType,
                        data: input.image.dataBase64,
                      },
                    },
                  ]
                : []),
            ],
          })),
          generationConfig: {
            temperature: input.temperature ?? 0.4,
            maxOutputTokens: input.maxTokens ?? 1200,
            ...(input.json ? { responseMimeType: "application/json" } : {}),
          },
        }),
      },
      input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );

    if (!response.ok) await readErrorStatus(response, "gemini");

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new AiError("bad_response", "AIの応答を解析できませんでした。");
    }

    const payload = data as {
      promptFeedback?: { blockReason?: string };
      candidates?: {
        finishReason?: string;
        content?: { parts?: { text?: unknown }[] };
      }[];
    };

    if (payload.promptFeedback?.blockReason) {
      throw new AiError(
        "bad_response",
        "AIがこのリクエストを生成できませんでした。",
      );
    }

    const candidate = payload.candidates?.[0];
    if (candidate?.finishReason === "SAFETY") {
      throw new AiError("bad_response", "AIの安全フィルターにより停止しました。");
    }

    const text = (candidate?.content?.parts ?? [])
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("")
      .trim();

    if (!text) {
      throw new AiError("bad_response", "AIの応答が空でした。");
    }

    return { text, provider: "gemini", model };
  },
};

const PROVIDERS: Record<AiProviderId, AiProvider> = {
  groq: groqProvider,
  gemini: geminiProvider,
};

export function getProvider(id: AiProviderId): AiProvider {
  return PROVIDERS[id];
}

export function getProviderStatus(): Record<AiProviderId, boolean> {
  return {
    groq: groqProvider.isConfigured(),
    gemini: geminiProvider.isConfigured(),
  };
}

export function hasAnyProvider(): boolean {
  return AI_PROVIDER_IDS.some((id) => isConfigured(id));
}

/**
 * Resolve the provider selected in settings. When its key is missing but the
 * other provider is configured, fall back to the configured one so the feature
 * keeps working. Returns null when no key is configured at all.
 */
export function resolveProvider(preferred?: string | null): AiProvider | null {
  const wanted = normalizeProviderId(preferred) ?? defaultProviderId();
  if (PROVIDERS[wanted].isConfigured()) return PROVIDERS[wanted];
  const fallback = wanted === "groq" ? "gemini" : "groq";
  return PROVIDERS[fallback].isConfigured() ? PROVIDERS[fallback] : null;
}

/**
 * 機能ごとのプロバイダー選択。
 * プランナーとスケジュール調整は長いJSONを生成するため、無料枠のTPMが
 * 大きくJSON生成が安定しているGeminiを優先する（キーが設定済みの場合）。
 * チャットとレポートは設定で選んだプロバイダーを使う。
 */
export function resolveProviderForFeature(
  feature: "planner" | "schedule" | "image" | "other",
  preferred?: string | null,
): AiProvider | null {
  if (feature === "image") {
    // 画像入力はGeminiのみ対応
    return PROVIDERS.gemini.isConfigured() ? PROVIDERS.gemini : null;
  }
  if (
    (feature === "planner" || feature === "schedule") &&
    PROVIDERS.gemini.isConfigured()
  ) {
    return PROVIDERS.gemini;
  }
  return resolveProvider(preferred);
}

export function providerLabel(id: string): string {
  const normalized = normalizeProviderId(id);
  return normalized ? AI_PROVIDERS[normalized].label : id;
}

/**
 * The user's model override belongs to the provider they selected. When the
 * request falls back to the other provider, passing that model name would be
 * invalid, so only apply the override to the selected provider.
 */
export function modelOverrideFor(
  providerId: AiProviderId,
  preferred: string | null | undefined,
  model: string | null | undefined,
): string | undefined {
  const wanted = normalizeProviderId(preferred) ?? defaultProviderId();
  if (providerId !== wanted) return undefined;
  const cleaned = model?.trim();
  return cleaned ? cleaned : undefined;
}
