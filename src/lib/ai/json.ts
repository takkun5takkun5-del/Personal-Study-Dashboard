import "server-only";

import type { z } from "zod";
import { AiError } from "./shared";

/** Extract the first JSON object from an AI response (tolerates code fences). */
export function extractJsonObject(text: string): unknown {
  const withoutFence = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const start = withoutFence.indexOf("{");
  const end = withoutFence.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new AiError("bad_response", "AIの応答にJSONが含まれていません。");
  }

  try {
    return JSON.parse(withoutFence.slice(start, end + 1));
  } catch {
    throw new AiError("bad_response", "AIの応答のJSONを解析できませんでした。");
  }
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
