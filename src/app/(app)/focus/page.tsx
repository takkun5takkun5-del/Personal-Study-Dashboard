import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listTasksBetween } from "@/lib/data/tasks";
import { FocusWorkspace } from "@/components/focus/focus-workspace";
import { PageHeader } from "@/components/ui/page-header";
import {
  addDaysToDateString,
  dateRangeIso,
  formatDateJa,
  jstDateOf,
  todayJst,
  weekdayLabel,
} from "@/lib/date";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "集中タイマー",
};

export default async function FocusPage() {
  const user = await requireUser();
  const today = todayJst();
  const { startIso, endIso } = dateRangeIso(
    today,
    addDaysToDateString(today, 1),
  );
  const tasks = (await listTasksBetween(user.id, startIso, endIso)).filter(
    (task) => jstDateOf(task.start_at) === today,
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Focus"
        title="集中タイマー"
        description={`${formatDateJa(today)}（${weekdayLabel(today)}）のタスクだけを表示します。タスクを選んで、大きなタイマーで取り掛かりましょう。`}
      />
      <FocusWorkspace tasks={tasks} today={today} />
    </div>
  );
}
