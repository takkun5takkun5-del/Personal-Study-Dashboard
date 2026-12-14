import assert from "node:assert/strict";
import test from "node:test";
import { validateScheduleChanges } from "./schedule-validate.ts";
import type { StudyContext } from "./context.ts";
import type { AiScheduleResponse } from "./shared.ts";

function emptyContext(): StudyContext {
  return {
    todayTasks: [],
    upcomingTasks: [],
    incompletePastTasks: [],
    deadlines: [],
  } as unknown as StudyContext;
}

test("平日18件の一括createが上限20件以内で通る", () => {
  const changes: AiScheduleResponse["changes"] = [];
  const cursor = new Date();
  cursor.setDate(cursor.getDate() + 1);
  while (changes.length < 18) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, "0");
      const d = String(cursor.getDate()).padStart(2, "0");
      changes.push({
        action: "create",
        title: "数学ワーク課題",
        subject: "数学",
        newStart: `${y}-${m}-${d}T19:00:00+09:00`,
        newEnd: `${y}-${m}-${d}T19:30:00+09:00`,
        priority: "中",
        reason: "一括追加",
      });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  const validated = validateScheduleChanges(changes, emptyContext());
  assert.equal(validated.length, 18);
  assert.equal(
    validated.filter((change) => change.warning).length,
    0,
    validated.map((c) => c.warning).join(","),
  );
});

test("21件以上は20件に切り詰められる", () => {
  const changes: AiScheduleResponse["changes"] = Array.from(
    { length: 25 },
    (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() + 1 + i);
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, "0");
      const d = String(date.getDate()).padStart(2, "0");
      return {
        action: "create" as const,
        title: "数学ワーク課題",
        subject: "数学" as const,
        newStart: `${y}-${m}-${d}T19:00:00+09:00`,
        newEnd: `${y}-${m}-${d}T19:30:00+09:00`,
        priority: "中" as const,
        reason: "一括追加",
      };
    },
  );
  assert.equal(validateScheduleChanges(changes, emptyContext()).length, 20);
});
