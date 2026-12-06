import assert from "node:assert/strict";
import test from "node:test";

import {
  compactTask,
  estimateTokens,
  inputBudgetForProvider,
  jstTimeOfIso,
  summarizeReverseForPrompt,
  takeWithinBudget,
} from "./prompt-budget.ts";
import type { ContextTask } from "./context.ts";
import type { ReversePlan } from "./reverse-planner.ts";

// 実行: node --test src/lib/ai/prompt-budget.test.ts

test("estimateTokens: ASCIIと日本語で見積もる", () => {
  assert.equal(estimateTokens(""), 0);
  assert.ok(estimateTokens("hello world") >= 3);
  assert.ok(estimateTokens("あいうえお") >= 5);
  // 同じ文字数なら日本語のほうが大きく見積もる
  assert.ok(estimateTokens("あ".repeat(35)) > estimateTokens("a".repeat(35)));
});

test("inputBudgetForProvider: Groq無料枠ではTPM内に収まる", () => {
  assert.equal(inputBudgetForProvider("groq", 2400), 5200);
  assert.equal(inputBudgetForProvider("groq", 1400), 6200);
  assert.ok(inputBudgetForProvider("gemini", 2400) > 8000);
});

test("jstTimeOfIso: UTCをJST時刻にする", () => {
  assert.equal(jstTimeOfIso("2026-12-06T01:30:00.000Z"), "10:30");
  assert.equal(jstTimeOfIso("invalid"), "");
});

test("compactTask: 必要な情報だけ残す", () => {
  const task: ContextTask = {
    id: "00000000-0000-0000-0000-000000000000",
    title: "数学ワーク",
    subject: "数学",
    date: "2026-12-06",
    start: "2026-12-06T10:00:00.000Z",
    end: "2026-12-06T11:00:00.000Z",
    hasStartTime: true,
    plannedMinutes: 60,
    actualMinutes: 0,
    completed: false,
    priority: "高",
    taskType: "通常課題",
    targetPages: 5,
    targetQuestions: null,
  };
  const compact = compactTask(task);
  assert.deepEqual(compact, {
    title: "数学ワーク",
    subject: "数学",
    date: "2026-12-06",
    start: "19:00",
    end: "20:00",
    minutes: 60,
    done: false,
  });
  assert.ok(!("id" in compact));
});

test("takeWithinBudget: 予算を超える分を切り捨てる", () => {
  const items = ["あ".repeat(100), "い".repeat(100), "う".repeat(100)];
  const taken = takeWithinBudget(items, 250, (item) => item);
  assert.equal(taken.length, 2);
  assert.equal(takeWithinBudget(items, 10000, (item) => item).length, 3);
  assert.equal(takeWithinBudget(items, 0, (item) => item).length, 0);
});

test("summarizeReverseForPrompt: 長期プランは要約する", () => {
  const days = Array.from({ length: 40 }, (_, i) => ({
    date: `2027-01-${String((i % 28) + 1).padStart(2, "0")}`,
    minutes: 30,
    pages: 5,
    questions: 0,
  }));
  const reverse: ReversePlan = {
    status: "on_track",
    studyDays: 40,
    reviewDate: "2027-02-09",
    totalRequiredMinutes: 1200,
    requiredMinutesPerDay: 30,
    deficitMinutesPerDay: 0,
    days,
    message: "ok",
  };
  const summarized = summarizeReverseForPrompt(reverse) as {
    days: unknown[];
    omittedDays: number;
    weeklyMinutes: number[];
  };
  assert.equal(summarized.days.length, 21);
  assert.equal(summarized.omittedDays, 19);
  assert.equal(summarized.weeklyMinutes[0], 210);

  const short = { ...reverse, days: days.slice(0, 10) };
  assert.equal(summarizeReverseForPrompt(short), short);
});
