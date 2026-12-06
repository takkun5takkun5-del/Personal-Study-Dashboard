/**
 * AIプロバイダーのエラーレスポンス解析（純粋関数）。
 * Groq / Gemini のエラー本文から code と message を取り出し、
 * 画面とサーバーログの両方で原因が分かる形にする。
 */

export type ProviderErrorDetail = {
  code: string | null;
  message: string;
};

function sanitize(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 240);
}

export function parseProviderErrorBody(bodyText: string): ProviderErrorDetail {
  const fallback = sanitize(bodyText) || "詳細不明";
  try {
    const parsed = JSON.parse(bodyText) as {
      error?:
        | string
        | {
            message?: unknown;
            code?: unknown;
            status?: unknown;
            type?: unknown;
          };
      message?: unknown;
    };
    const error = parsed.error;
    if (typeof error === "string" && error.trim()) {
      return { code: null, message: sanitize(error) };
    }
    if (error && typeof error === "object") {
      const message =
        typeof error.message === "string" && error.message.trim()
          ? sanitize(error.message)
          : fallback;
      const codeValue = error.code ?? error.status ?? error.type;
      return {
        code:
          typeof codeValue === "string" || typeof codeValue === "number"
            ? String(codeValue)
            : null,
        message,
      };
    }
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return { code: null, message: sanitize(parsed.message) };
    }
  } catch {
    // JSONでない本文はそのまま使う
  }
  return { code: null, message: fallback };
}

/** HTTPステータスと詳細から、ユーザー向けの説明文を作る */
export function providerErrorMessage(
  providerLabel: string,
  status: number,
  detail: ProviderErrorDetail,
): string {
  if (status === 429) {
    return `AIの無料枠またはリクエスト上限に達しました（${providerLabel}: ${detail.message}）。しばらく待ってから再度お試しください。`;
  }
  if (status === 413) {
    return `リクエストが大きすぎます（${providerLabel}の上限: ${detail.message}）。対象の範囲を絞って再度お試しください。`;
  }
  if (status === 404) {
    return `モデルが見つかりません。設定画面のモデル名を確認してください（${providerLabel}: ${detail.message}）。`;
  }
  if (status === 401 || status === 403) {
    return `AIプロバイダーの認証に失敗しました。APIキーを確認してください（${providerLabel}: ${detail.message}）。`;
  }
  return `AIプロバイダーがエラーを返しました (${status}: ${detail.message})。`;
}
