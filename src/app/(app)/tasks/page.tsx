import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listTasksBetween } from "@/lib/data/tasks";
import { TasksExplorer } from "@/components/tasks/tasks-explorer";
import {
  addDaysToDateString,
  dateRangeIso,
  todayJst,
} from "@/lib/date";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "タスク一覧",
};

export default async function TasksPage() {
  const user = await requireUser();
  const today = todayJst();
  const start = addDaysToDateString(today, -90);
  const end = addDaysToDateString(today, 180);
  const { startIso, endIso } = dateRangeIso(start, end);
  const tasks = await listTasksBetween(user.id, startIso, endIso);

  return <TasksExplorer tasks={tasks} />;
}
