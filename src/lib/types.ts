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
  /** false のとき start_at / end_at は日付アンカーで、開始時刻は未設定。 */
  has_start_time: boolean;
  /** 取り掛かり中の開始時刻。停止時に null に戻る。 */
  in_progress_since: string | null;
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
  /** 取り掛かり時刻（任意）。null なら時刻未設定。 */
  startTime: string | null;
  /** 目標の所要時間（任意）。0 または null なら未設定。 */
  targetMinutes: number | null;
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
  | {
      ok: true;
      message?: string;
      taskId?: string;
      actualMinutes?: number;
      inProgressSince?: string | null;
    }
  | { ok: false; error: string };
