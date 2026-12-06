import "server-only";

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

async function readErrorStatus(response: Response): Promise<never> {
  if (response.status === 429) {
    throw new AiError(
      "rate_limit",
      "AIプロバイダーのレート制限に達しました。",
      429,
    );
  }
  if (response.status === 401 || response.status === 403) {
    throw new AiError(
      "server",
      "AIプロバイダーの認証に失敗しました。APIキーを確認してください。",
      response.status,
    );
  }
  throw new AiError(
    "server",
    `AIプロバイダーがエラーを返しました (${response.status})。`,
    response.status,
  );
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
          ...(input.json ? { response_format: { type: "json_object" } } : {}),
        }),
      },
      input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );

    if (!response.ok) await readErrorStatus(response);

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new AiError("bad_response", "AIの応答を解析できませんでした。");
    }

    const text = (
      data as {
        choices?: { message?: { content?: unknown } }[];
      }
    ).choices?.[0]?.message?.content;

    if (typeof text !== "string" || text.trim() === "") {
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
          contents: input.messages.map((message) => ({
            role: message.role === "assistant" ? "model" : "user",
            parts: [{ text: message.content }],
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

    if (!response.ok) await readErrorStatus(response);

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
