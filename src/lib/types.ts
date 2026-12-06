export const SUBJECTS = ["数学", "英語", "国語", "理科", "社会", "その他"] as const;
export type Subject = (typeof SUBJECTS)[number];

export const PRIORITIES = ["高", "中", "低"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TASK_TYPES = ["通常課題", "テスト", "提出期限"] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const POSTPONE_REASONS = [
  "時間が足りなかった",
  "他の課題を優先した",
  "課題が難しかった",
  "体調・集中力の問題",
  "予定を忘れていた",
  "その他",
] as const;
export type PostponeReason = (typeof POSTPONE_REASONS)[number];

export const CALENDAR_VIEWS = ["month", "week", "day"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export type StudyTask = {
  id: string;
  user_id: string;
  title: string;
  subject: Subject;
  start_at: string;
  end_at: string;
  planned_minutes: number;
  actual_minutes: number;
  memo: string | null;
  is_completed: boolean;
  priority: Priority;
  task_type: TaskType;
  target_pages: number | null;
  target_questions: number | null;
  carried_over_from: string | null;
  carried_over_to: string | null;
  created_at: string;
  updated_at: string;
};

export type DailyReview = {
  id: string;
  user_id: string;
  review_date: string;
  summary: string | null;
  created_at: string;
  updated_at: string;
};

export type TaskReviewDetail = {
  id: string;
  user_id: string;
  task_id: string;
  review_id: string;
  is_completed: boolean;
  postponed_reason: string[] | null;
  postponed_reason_detail: string | null;
  planned_minutes: number;
  actual_minutes: number;
  created_at: string;
};

export type ReviewWithDetails = DailyReview & {
  details: TaskReviewDetail[];
};

export type TaskInput = {
  title: string;
  subject: Subject;
  date: string;
  startTime: string;
  endTime: string;
  priority: Priority;
  taskType: TaskType;
  targetPages: number | null;
  targetQuestions: number | null;
  memo: string;
};

export type ReviewDetailInput = {
  taskId: string;
  isCompleted: boolean;
  reasons: PostponeReason[];
  reasonDetail: string;
  plannedMinutes: number;
  actualMinutes: number;
};

export type ReviewInput = {
  reviewDate: string;
  summary: string;
  details: ReviewDetailInput[];
};

export type ActionResult =
  | { ok: true; message?: string; taskId?: string }
  | { ok: false; error: string };
