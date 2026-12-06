import assert from "node:assert/strict";
import test from "node:test";

import { extractAndRepairJson } from "./json-repair.ts";

// 実行: node --test src/lib/ai/json-repair.test.ts

test("通常のJSONをそのまま解析する", () => {
  assert.deepEqual(extractAndRepairJson('{"a":1,"b":[1,2]}'), {
    a: 1,
    b: [1, 2],
  });
});

test("コードフェンスと前置きを除去する", () => {
  const text = 'こちらが結果です:\n```json\n{"summary":"ok","items":[]}\n```';
  assert.deepEqual(extractAndRepairJson(text), { summary: "ok", items: [] });
});

test("末尾の余分なテキストを無視する", () => {
  assert.deepEqual(extractAndRepairJson('{"a":1} 以上です'), { a: 1 });
});

test("途中で切れたJSONを救済する（要素の途中）", () => {
  const text =
    '{"summary":"計画","items":[{"date":"2026-12-07","title":"数学","minutes":45},{"date":"2026-12-08","title":"英';
  const parsed = extractAndRepairJson(text) as {
    items: { title: string }[];
  };
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].title, "数学");
});

test("途中で切れたJSONを救済する（文字列の途中）", () => {
  const parsed = extractAndRepairJson('{"summary":"途中で切れた要約文') as {
    summary: string;
  };
  assert.equal(parsed.summary, "途中で切れた要約文");
});

test("末尾カンマを許容する", () => {
  assert.deepEqual(extractAndRepairJson('{"a":[1,2,],}'), { a: [1, 2] });
});

test("JSONがなければnull", () => {
  assert.equal(extractAndRepairJson("JSONではありません"), null);
  assert.equal(extractAndRepairJson(""), null);
});
