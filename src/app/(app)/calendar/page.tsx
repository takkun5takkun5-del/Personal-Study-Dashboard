import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listTasksBetween } from "@/lib/data/tasks";
import { CalendarClient } from "@/components/calendar/calendar-client";
import {
  addDaysToDateString,
  dateRangeIso,
  getMonthGrid,
  normalizeDateParam,
  startOfWeekDate,
  todayJst,
} from "@/lib/date";
import { CALENDAR_VIEWS, type CalendarView } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "カレンダー",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireUser();
  const params = await searchParams;

  const rawView = Array.isArray(params.view) ? params.view[0] : params.view;
  const view: CalendarView = CALENDAR_VIEWS.includes(rawView as CalendarView)
    ? (rawView as CalendarView)
    : "month";
  const date = normalizeDateParam(params.date);
  const today = todayJst();

  let startDate: string;
  let endExclusive: string;

  if (view === "month") {
    const grid = getMonthGrid(date);
    startDate = grid.start;
    endExclusive = grid.endExclusive;
  } else if (view === "week") {
    startDate = startOfWeekDate(date);
    endExclusive = addDaysToDateString(startDate, 7);
  } else {
    startDate = date;
    endExclusive = addDaysToDateString(date, 1);
  }

  const { startIso, endIso } = dateRangeIso(startDate, endExclusive);
  const tasks = await listTasksBetween(user.id, startIso, endIso);

  return (
    <CalendarClient
      key={`${view}:${date}`}
      initialView={view}
      initialDate={date}
      tasks={tasks}
      today={today}
    />
  );
}
