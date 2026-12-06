import assert from "node:assert/strict";
import test from "node:test";

import {
  parseProviderErrorBody,
  providerErrorMessage,
} from "./provider-errors.ts";

// 実行: node --test src/lib/ai/provider-errors.test.ts

test("Groqの429本文からcodeとmessageを取り出す", () => {
  const detail = parseProviderErrorBody(
    JSON.stringify({
      error: {
        message:
          "Rate limit reached for model `openai/gpt-oss-120b` on tokens per minute (TPM): Limit 8000, Used 7900, Requested 9500.",
        type: "tokens",
        code: "rate_limit_exceeded",
      },
    }),
  );
  assert.equal(detail.code, "rate_limit_exceeded");
  assert.match(detail.message, /tokens per minute/);
});

test("Geminiのエラー本文からstatusを取り出す", () => {
  const detail = parseProviderErrorBody(
    JSON.stringify({
      error: {
        code: 429,
        message: "Resource has been exhausted (e.g. check quota).",
        status: "RESOURCE_EXHAUSTED",
      },
    }),
  );
  assert.equal(detail.code, "429");
  assert.match(detail.message, /exhausted/);
});

test("JSONでない本文はそのまま使う", () => {
  const detail = parseProviderErrorBody("Service Unavailable");
  assert.equal(detail.code, null);
  assert.equal(detail.message, "Service Unavailable");
  assert.equal(parseProviderErrorBody("").message, "詳細不明");
});

test("providerErrorMessage: ステータスごとに案内が変わる", () => {
  const detail = { code: "rate_limit_exceeded", message: "TPM limit" };
  assert.match(providerErrorMessage("Groq", 429, detail), /上限に達しました/);
  assert.match(providerErrorMessage("Groq", 413, detail), /大きすぎます/);
  assert.match(providerErrorMessage("Groq", 404, detail), /モデル名を確認/);
  assert.match(providerErrorMessage("Groq", 401, detail), /APIキーを確認/);
  assert.match(providerErrorMessage("Groq", 500, detail), /\(500/);
});
