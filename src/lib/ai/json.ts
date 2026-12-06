import "server-only";

import type { z } from "zod";
import { extractAndRepairJson } from "./json-repair";
import type { AiGenerateInput, AiProvider, AiResult } from "./provider";
import { AiError } from "./shared";

/** Extract the first JSON object from an AI response (tolerates fences and truncation). */
export function extractJsonObject(text: string): unknown {
  const parsed = extractAndRepairJson(text);
  if (parsed === null) {
    throw new AiError("bad_response", "AIの応答のJSONを解析できませんでした。");
  }
  return parsed;
}

export function parseAiJson<T>(schema: z.ZodType<T>, text: string): T {
  const raw = extractJsonObject(text);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AiError(
      "bad_response",
      "AIの応答が期待した形式ではありませんでした。",
    );
  }
  return parsed.data;
}

/**
 * JSON生成を1回だけ再試行する。
 * 推論モデルでは出力上限でJSONが切れたり形式が崩れたりするため、
 * bad_response のときだけ、出力枠を広げて「JSONだけ返す」よう促して再生成する。
 */
export async function generateJsonWithRetry<T>(
  provider: AiProvider,
  input: AiGenerateInput,
  schema: z.ZodType<T>,
): Promise<{ data: T; result: AiResult }> {
  try {
    const result = await provider.generate(input);
    return { data: parseAiJson(schema, result.text), result };
  } catch (error) {
    if (!(error instanceof AiError) || error.code !== "bad_response") {
      throw error;
    }
    console.error("[generateJsonWithRetry] retrying after bad_response");
    const result = await provider.generate({
      ...input,
      temperature: 0.1,
      maxTokens: Math.min(6000, (input.maxTokens ?? 1200) + 1600),
      messages: [
        ...input.messages,
        {
          role: "user",
          content:
            "前回の応答はJSONとして解釈できませんでした。説明文やコードフェンスを付けず、指定されたJSONオブジェクトだけを返してください。",
        },
      ],
    });
    return { data: parseAiJson(schema, result.text), result };
  }
}
