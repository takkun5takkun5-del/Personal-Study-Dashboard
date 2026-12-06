/**
 * AI応答のJSON抽出と修復（純粋関数）。
 *
 * GPT-OSSなどの推論モデルでは、出力上限でJSONが途中で切れたり、
 * コードフェンスや前置きが混ざったりすることがある。
 * そのまま捨てずに、閉じ忘れの補完や末尾の切り捨てで救済する。
 */

function stripFences(text: string): string {
  return text.replace(/```(?:json)?/gi, "");
}

type ScanResult = {
  stack: string[];
  inString: boolean;
  /** スタックが空になった位置（バランスした終端） */
  balancedEnd: number;
  /** 文字列の外にあるカンマの位置と深さ（切り捨て候補） */
  commaPositions: { index: number; depth: number }[];
};

function scan(text: string): ScanResult {
  const stack: string[] = [];
  const commaPositions: { index: number; depth: number }[] = [];
  let inString = false;
  let escaped = false;
  let balancedEnd = -1;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{" || char === "[") stack.push(char);
    else if (char === "}" || char === "]") {
      stack.pop();
      if (stack.length === 0 && balancedEnd === -1) balancedEnd = i;
    } else if (char === "," && stack.length >= 1) {
      commaPositions.push({ index: i, depth: stack.length });
    }
  }
  return { stack, inString, balancedEnd, commaPositions };
}

/** 開いたままの文字列・括弧を閉じ、末尾の余分なカンマを取り除く */
function closeOpen(text: string): string {
  const { stack, inString } = scan(text);
  let repaired = text;
  if (inString) repaired += '"';
  repaired = repaired.replace(/,\s*([}\]])/g, "$1");
  repaired = repaired.trimEnd();
  if (repaired.endsWith(",")) repaired = repaired.slice(0, -1);
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    repaired += stack[i] === "{" ? "}" : "]";
  }
  return repaired;
}

/**
 * テキストからJSONオブジェクトを取り出して解析する。
 * 途中で切れたJSONは、最後の要素を切り捨てて閉じることで救済を試みる。
 * 救済できない場合は null。
 */
export function extractAndRepairJson(text: string): unknown | null {
  const cleaned = stripFences(text);
  const start = cleaned.indexOf("{");
  if (start === -1) return null;

  let candidate = cleaned.slice(start);
  const initial = scan(candidate);
  if (initial.balancedEnd > 0) {
    candidate = candidate.slice(0, initial.balancedEnd + 1);
  } else if (initial.stack.length > 0 || initial.inString) {
    // 出力上限で切れた場合: 配列要素の境界（深さ2のカンマ）で切り捨て、
    // 不完全な最後の要素を落としてから閉じる（スキーマ不適合を避ける）
    const elementCommas = initial.commaPositions.filter(
      (comma) => comma.depth === 2,
    );
    const lastElementComma = elementCommas[elementCommas.length - 1];
    if (lastElementComma) {
      const trimmed = closeOpen(candidate.slice(0, lastElementComma.index));
      try {
        return JSON.parse(trimmed);
      } catch {
        candidate = trimmed;
      }
    }
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      return JSON.parse(candidate);
    } catch {
      const closed = closeOpen(candidate);
      if (closed !== candidate) {
        candidate = closed;
        continue;
      }
      const { commaPositions } = scan(candidate);
      const cut = commaPositions[commaPositions.length - 1];
      if (!cut || cut.index <= 0) return null;
      candidate = closeOpen(candidate.slice(0, cut.index));
    }
  }
  return null;
}
