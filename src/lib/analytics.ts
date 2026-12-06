import { SUBJECTS, type StudyTask, type Subject } from "@/lib/types";
import { jstDateOf } from "@/lib/date";

export type TaskSummary = {
  total: number;
  completed: number;
  incomplete: number;
  plannedMinutes: number;
  actualMinutes: number;
  completionRate: number;
  diffMinutes: number;
  overtimeMinutes: number;
  undertimeMinutes: number;
};

export type SubjectStat = {
  subject: Subject;
  total: number;
  completed: number;
  plannedMinutes: number;
  actualMinutes: number;
  diffMinutes: number;
  overtimeMinutes: number;
  completionRate: number;
  averageDiffMinutes: number;
};

export type DailyStat = {
  date: string;
  total: number;
  completed: number;
  plannedMinutes: number;
  actualMinutes: number;
  completionRate: number;
};

export function taskTimeDiff(task: StudyTask): {
  diffMinutes: number;
  overtimeRate: number | null;
} {
  const diffMinutes = task.actual_minutes - task.planned_minutes;
  return {
    diffMinutes,
    overtimeRate:
      task.planned_minutes > 0
        ? Math.round((diffMinutes / task.planned_minutes) * 100)
        : null,
  };
}

export function summarizeTasks(tasks: StudyTask[]): TaskSummary {
  let completed = 0;
  let plannedMinutes = 0;
  let actualMinutes = 0;
  let trackedActualMinutes = 0;
  let overtimeMinutes = 0;
  let undertimeMinutes = 0;

  for (const task of tasks) {
    if (task.is_completed) completed += 1;
    plannedMinutes += task.planned_minutes;
    actualMinutes += task.actual_minutes;
    // 目標時間が未設定のタスクは「予定との差」や超過判定に含めない。
    if (task.planned_minutes > 0) {
      trackedActualMinutes += task.actual_minutes;
      if (task.actual_minutes > 0) {
        const diff = task.actual_minutes - task.planned_minutes;
        if (diff > 0) overtimeMinutes += diff;
        if (diff < 0) undertimeMinutes += Math.abs(diff);
      }
    }
  }

  const total = tasks.length;
  return {
    total,
    completed,
    incomplete: total - completed,
    plannedMinutes,
    actualMinutes,
    completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
    diffMinutes: trackedActualMinutes - plannedMinutes,
    overtimeMinutes,
    undertimeMinutes,
  };
}

export function summarizeBySubject(tasks: StudyTask[]): SubjectStat[] {
  return SUBJECTS.map((subject) => {
    const subjectTasks = tasks.filter((task) => task.subject === subject);
    const summary = summarizeTasks(subjectTasks);
    return {
      subject,
      total: summary.total,
      completed: summary.completed,
      plannedMinutes: summary.plannedMinutes,
      actualMinutes: summary.actualMinutes,
      diffMinutes: summary.diffMinutes,
      overtimeMinutes: summary.overtimeMinutes,
      completionRate: summary.completionRate,
      averageDiffMinutes:
        subjectTasks.filter(
          (task) => task.actual_minutes > 0 && task.planned_minutes > 0,
        ).length > 0
          ? Math.round(
              subjectTasks
                .filter(
                  (task) =>
                    task.actual_minutes > 0 && task.planned_minutes > 0,
                )
                .reduce(
                  (sum, task) =>
                    sum + (task.actual_minutes - task.planned_minutes),
                  0,
                ) /
                subjectTasks.filter(
                  (task) =>
                    task.actual_minutes > 0 && task.planned_minutes > 0,
                ).length,
            )
          : 0,
    };
  })
    .filter((stat) => stat.total > 0)
    .sort((a, b) => b.actualMinutes - a.actualMinutes);
}

export function dailyStats(tasks: StudyTask[], dates: string[]): DailyStat[] {
  const byDate = new Map<string, StudyTask[]>();
  for (const task of tasks) {
    const date = jstDateOf(task.start_at);
    const list = byDate.get(date) ?? [];
    list.push(task);
    byDate.set(date, list);
  }

  return dates.map((date) => {
    const dayTasks = byDate.get(date) ?? [];
    const summary = summarizeTasks(dayTasks);
    return {
      date,
      total: summary.total,
      completed: summary.completed,
      plannedMinutes: summary.plannedMinutes,
      actualMinutes: summary.actualMinutes,
      completionRate: summary.completionRate,
    };
  });
}

export function subjectTimeShare(stats: SubjectStat[]): {
  subject: Subject;
  minutes: number;
  percentage: number;
}[] {
  const total = stats.reduce((sum, stat) => sum + stat.actualMinutes, 0);
  return stats.map((stat) => ({
    subject: stat.subject,
    minutes: stat.actualMinutes,
    percentage: total > 0 ? Math.round((stat.actualMinutes / total) * 100) : 0,
  }));
}

export function mostOvertimeSubjects(stats: SubjectStat[], limit = 3): SubjectStat[] {
  return [...stats]
    .filter((stat) => stat.overtimeMinutes > 0)
    .sort((a, b) => b.overtimeMinutes - a.overtimeMinutes)
    .slice(0, limit);
}
