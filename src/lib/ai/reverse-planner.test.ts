import assert from "node:assert/strict";
import test from "node:test";

import { estimateUnitMinutes, planReverse } from "./reverse-planner.ts";

// 実行: node --test src/lib/ai/reverse-planner.test.ts

test("通常ケース: 60ページを13日で割り、合計が一致する", () => {
  const plan = planReverse({
    today: "2026-12-06",
    testDate: "2026-12-20",
    streams: [{ kind: "page", targetUnits: 60, minutesPerUnit: 6 }],
    dailyMinutes: 60,
  });
  assert.equal(plan.status, "on_track");
  assert.equal(plan.studyDays, 13); // 12/6〜12/18（12/19は復習日）
  assert.equal(plan.reviewDate, "2026-12-19");
  assert.equal(plan.totalRequiredMinutes, 360);
  assert.equal(
    plan.days.reduce((sum, day) => sum + day.minutes, 0),
    360,
  );
  assert.equal(
    plan.days.reduce((sum, day) => sum + day.pages, 0),
    60,
  );
});

test("ページと問題の複合: 両ストリームへ比例配分される", () => {
  const plan = planReverse({
    today: "2026-12-06",
    testDate: "2026-12-13",
    streams: [
      { kind: "page", targetUnits: 30, minutesPerUnit: 5 },
      { kind: "question", targetUnits: 50, minutesPerUnit: 3 },
    ],
    dailyMinutes: 90,
  });
  assert.equal(plan.totalRequiredMinutes, 300);
  assert.equal(plan.studyDays, 6);
  assert.ok(plan.days.every((day) => day.pages > 0 && day.questions > 0));
  assert.equal(
    plan.days.reduce((sum, day) => sum + day.minutes, 0),
    300,
  );
});

test("達成済み: 残り0なら done", () => {
  const plan = planReverse({
    today: "2026-12-06",
    testDate: "2026-12-20",
    streams: [{ kind: "page", targetUnits: 40, doneUnits: 40, minutesPerUnit: 5 }],
    dailyMinutes: 60,
  });
  assert.equal(plan.status, "done");
  assert.equal(plan.days.length, 0);
});

test("時間不足: 不足分が分/日で返る", () => {
  const plan = planReverse({
    today: "2026-12-06",
    testDate: "2026-12-09",
    streams: [{ kind: "question", targetUnits: 100, minutesPerUnit: 5 }],
    dailyMinutes: 60,
  });
  // 学習日は12/6,12/7の2日、必要500分、可用120分 → 不足190分/日
  assert.equal(plan.status, "overloaded");
  assert.equal(plan.deficitMinutesPerDay, 190);
});

test("テスト明日: 復習日で学習日が無くなり overdue", () => {
  const plan = planReverse({
    today: "2026-12-06",
    testDate: "2026-12-07",
    streams: [{ kind: "page", targetUnits: 10, minutesPerUnit: 5 }],
    dailyMinutes: 60,
  });
  assert.equal(plan.status, "overdue");
  assert.equal(plan.studyDays, 0);
});

test("日曜スキップ: 日曜が学習日から除かれる", () => {
  const plan = planReverse({
    today: "2026-12-06", // 日曜
    testDate: "2026-12-14",
    streams: [{ kind: "page", targetUnits: 20, minutesPerUnit: 5 }],
    dailyMinutes: 60,
    skipWeekdays: [0],
  });
  assert.ok(plan.days.every((day) => day.date !== "2026-12-06"));
  assert.ok(plan.days.every((day) => day.date !== "2026-12-13"));
});

test("既存予定の差し引き: 可用時間が少ない日の割り当てが減る", () => {
  const plan = planReverse({
    today: "2026-12-06",
    testDate: "2026-12-10",
    streams: [{ kind: "page", targetUnits: 30, minutesPerUnit: 6 }],
    dailyMinutes: 90,
    availableMinutesByDate: { "2026-12-07": 10 },
  });
  const busy = plan.days.find((day) => day.date === "2026-12-07");
  const normal = plan.days.find((day) => day.date === "2026-12-06");
  assert.ok(busy);
  assert.ok(normal);
  assert.ok(busy.minutes < normal.minutes);
  assert.equal(
    plan.days.reduce((sum, day) => sum + day.minutes, 0),
    180,
  );
});

test("端数: 早い日に寄り、後半に溜まらない", () => {
  const plan = planReverse({
    today: "2026-12-06",
    testDate: "2026-12-10",
    streams: [{ kind: "question", targetUnits: 10, minutesPerUnit: 7 }],
    dailyMinutes: 100,
  });
  const minutes = plan.days.map((day) => day.minutes);
  assert.equal(minutes.reduce((a, b) => a + b, 0), 70);
  assert.ok(minutes[0] >= minutes[minutes.length - 1]);
});

test("estimateUnitMinutes: 実績の中央値から推定する", () => {
  const samples = [
    { actual_minutes: 30, target_pages: 5, target_questions: null },
    { actual_minutes: 50, target_pages: 10, target_questions: null },
    { actual_minutes: 24, target_pages: 4, target_questions: null },
  ];
  const estimate = estimateUnitMinutes(samples, "page");
  assert.equal(estimate.minutesPerUnit, 6); // 6,5,6 の中央値
  assert.equal(estimate.sampleSize, 3);
  assert.equal(estimate.confidence, "medium");
});

test("estimateUnitMinutes: 実績不足では仮の目安", () => {
  const estimate = estimateUnitMinutes([], "question");
  assert.equal(estimate.minutesPerUnit, 3);
  assert.equal(estimate.confidence, "low");
});
