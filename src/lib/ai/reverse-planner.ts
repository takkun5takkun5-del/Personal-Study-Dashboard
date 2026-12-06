/**
 * テスト逆算プランナーの決定的な計算層。
 *
 * - 外部API・DB・server-only に依存しない純粋関数だけを置く（クライアントでも使える）。
 * - LLM（planner.ts）はこの計算結果を「制約」として受け取り、項目の文章化と配置だけを担う。
 * - 日付は "YYYY-MM-DD" のカレンダー日付として扱い、計算はUTC正午基準でタイムゾーンのずれを避ける。
 *   「今日」は呼び出し側が todayJst() で渡す。
 */

export type UnitKind = "page" | "question";

export type UnitStream = {
  kind: UnitKind;
  /** 目標の総量（ページ数・問題数） */
  targetUnits: number;
  /** すでに終わった量 */
  doneUnits?: number;
  /** 1単位あたりの目安時間（分）。estimateUnitMinutes() の結果を渡す想定 */
  minutesPerUnit: number;
};

export type ReversePlanInput = {
  /** 今日 "YYYY-MM-DD"（JST） */
  today: string;
  /** テスト日 "YYYY-MM-DD"（当日は学習日に含めない） */
  testDate: string;
  /** ページ・問題などの学習量ストリーム（1つ以上） */
  streams: UnitStream[];
  /** 1日に使える学習時間（分）の上限 */
  dailyMinutes: number;
  /**
   * 日付ごとの「実際に使える分」。既存予定を差し引いた値を渡すと、
   * 既存予定が多い日の割り当てを自動で減らす。未指定の日は dailyMinutes。
   */
  availableMinutesByDate?: Record<string, number>;
  /** テスト前に確保する復習日数（既定1日: テスト前日は新しい範囲を進めない） */
  bufferDays?: number;
  /** 学習しない曜日（0=日曜 … 6=土曜） */
  skipWeekdays?: number[];
};

export type ReverseDayPlan = {
  date: string;
  /** この日に割り当てる合計分 */
  minutes: number;
  pages: number;
  questions: number;
};

export type ReversePlanStatus =
  | "done"
  | "on_track"
  | "tight"
  | "overloaded"
  | "overdue";

export type ReversePlan = {
  status: ReversePlanStatus;
  /** 新しい範囲を進める学習日数（テスト当日と復習日を除く） */
  studyDays: number;
  /** 復習日（テスト前日など）。bufferDays=0 のときは null */
  reviewDate: string | null;
  /** 残りの総必要時間（分） */
  totalRequiredMinutes: number;
  /** 学習日の平均必要時間（分/日、切り上げ） */
  requiredMinutesPerDay: number;
  /** 学習日の平均不足時間（分/日）。0なら足りている */
  deficitMinutesPerDay: number;
  /** 日ごとの割り当て（早い日に寄せる） */
  days: ReverseDayPlan[];
  /** 人が読める一言。LLMプロンプトと画面表示の材料になる */
  message: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 12);
}

function formatDate(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor(p * sorted.length)),
  );
  return sorted[index];
}

export type UnitMinutesEstimate = {
  minutesPerUnit: number;
  sampleSize: number;
  basis: string;
  confidence: "high" | "medium" | "low";
};

/** 実績が無いときの仮の目安（分/単位）。実績が貯まれば自動で置き換わる。 */
export const FALLBACK_MINUTES_PER_UNIT: Record<UnitKind, number> = {
  page: 5,
  question: 3,
};

/**
 * 完了実績から「1単位あたり何分か」を推定する。
 * predictDurationAction と同じ考え方（同科目・完了・actual>0）で、
 * ページ・問題の両方に対応する。サンプル2件未満では仮の目安を返す。
 */
export function estimateUnitMinutes(
  samples: {
    actual_minutes: number;
    target_pages: number | null;
    target_questions: number | null;
  }[],
  kind: UnitKind,
): UnitMinutesEstimate {
  const perUnit = samples
    .map((sample) => {
      const target =
        kind === "page" ? sample.target_pages : sample.target_questions;
      return target && target > 0 && sample.actual_minutes > 0
        ? sample.actual_minutes / target
        : null;
    })
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b);

  if (perUnit.length < 2) {
    return {
      minutesPerUnit: FALLBACK_MINUTES_PER_UNIT[kind],
      sampleSize: perUnit.length,
      basis: `実績が少ないため仮の目安（${FALLBACK_MINUTES_PER_UNIT[kind]}分/${kind === "page" ? "ページ" : "問"}）`,
      confidence: "low",
    };
  }

  const median = percentile(perUnit, 0.5);
  return {
    minutesPerUnit: Math.max(1, Math.round(median * 10) / 10),
    sampleSize: perUnit.length,
    basis: `同科目の完了実績${perUnit.length}件の中央値`,
    confidence: perUnit.length >= 5 ? "high" : "medium",
  };
}

export function planReverse(input: ReversePlanInput): ReversePlan {
  const bufferDays = input.bufferDays ?? 1;
  const skip = new Set(input.skipWeekdays ?? []);

  const streams = input.streams.map((stream) => {
    const remaining = Math.max(
      0,
      stream.targetUnits - (stream.doneUnits ?? 0),
    );
    return { ...stream, remaining, minutes: remaining * stream.minutesPerUnit };
  });
  const totalRequiredMinutes = Math.round(
    streams.reduce((sum, stream) => sum + stream.minutes, 0),
  );

  const reviewDate =
    bufferDays > 0
      ? formatDate(parseDate(input.testDate) - DAY_MS)
      : null;

  if (totalRequiredMinutes === 0) {
    return {
      status: "done",
      studyDays: 0,
      reviewDate,
      totalRequiredMinutes: 0,
      requiredMinutesPerDay: 0,
      deficitMinutesPerDay: 0,
      days: [],
      message: "目標は達成済みです。残りの日は復習に回せます。",
    };
  }

  const startMs = parseDate(input.today);
  const lastStudyMs = parseDate(input.testDate) - bufferDays * DAY_MS;
  const studyDates: string[] = [];
  for (let ms = startMs; ms < lastStudyMs; ms += DAY_MS) {
    if (!skip.has(new Date(ms).getUTCDay())) studyDates.push(formatDate(ms));
  }

  if (studyDates.length === 0) {
    return {
      status: "overdue",
      studyDays: 0,
      reviewDate,
      totalRequiredMinutes,
      requiredMinutesPerDay: totalRequiredMinutes,
      deficitMinutesPerDay: Math.max(
        0,
        totalRequiredMinutes - input.dailyMinutes,
      ),
      days: [],
      message:
        "新しい範囲を進める学習日に残りがありません。復習日を削るか、目標量を絞る判断が必要です。",
    };
  }

  const available = studyDates.map((date) =>
    Math.max(
      0,
      input.availableMinutesByDate?.[date] ?? input.dailyMinutes,
    ),
  );
  const totalAvailable = available.reduce((sum, value) => sum + value, 0);
  const studyDays = studyDates.length;
  const requiredMinutesPerDay = Math.ceil(totalRequiredMinutes / studyDays);
  const deficitMinutesPerDay =
    totalAvailable >= totalRequiredMinutes
      ? 0
      : Math.ceil((totalRequiredMinutes - totalAvailable) / studyDays);

  // 各日の可用時間に比例して割り当て、端数は早い日から埋める（遅れを後半に溜めない）
  const minutesByDay = new Array<number>(studyDays).fill(0);
  if (totalAvailable > 0) {
    let assigned = 0;
    for (let i = 0; i < studyDays; i += 1) {
      minutesByDay[i] = Math.floor(
        (totalRequiredMinutes * available[i]) / totalAvailable,
      );
      assigned += minutesByDay[i];
    }
    let leftover = totalRequiredMinutes - assigned;
    for (let i = 0; i < studyDays && leftover > 0; i += 1) {
      const room = Math.max(0, available[i] - minutesByDay[i]);
      const add = Math.min(room, leftover);
      minutesByDay[i] += add;
      leftover -= add;
    }
    // 可用時間を超えても割り当てが必要な分（不足時）は早い日に積む
    for (let i = 0; i < studyDays && leftover > 0; i += 1) {
      minutesByDay[i] += leftover;
      leftover = 0;
    }
  } else {
    minutesByDay[0] = totalRequiredMinutes;
  }

  // 単位数はストリームごとに「その日の分の重み」で配分し、合計を残り量に一致させる
  const unitsByStream = streams.map((stream) => {
    const units = new Array<number>(studyDays).fill(0);
    if (stream.remaining <= 0 || totalRequiredMinutes <= 0) return units;
    let assigned = 0;
    const fractions: { i: number; frac: number }[] = [];
    for (let i = 0; i < studyDays; i += 1) {
      const exact =
        (stream.remaining * minutesByDay[i]) / totalRequiredMinutes;
      units[i] = Math.floor(exact);
      assigned += units[i];
      fractions.push({ i, frac: exact - Math.floor(exact) });
    }
    let leftover = stream.remaining - assigned;
    fractions.sort((a, b) => b.frac - a.frac || a.i - b.i);
    for (const { i } of fractions) {
      if (leftover <= 0) break;
      units[i] += 1;
      leftover -= 1;
    }
    return units;
  });

  const days: ReverseDayPlan[] = studyDates.map((date, i) => {
    let pages = 0;
    let questions = 0;
    streams.forEach((stream, streamIndex) => {
      if (stream.kind === "page") pages += unitsByStream[streamIndex][i];
      else questions += unitsByStream[streamIndex][i];
    });
    return { date, minutes: minutesByDay[i], pages, questions };
  });

  const utilization =
    totalAvailable > 0 ? totalRequiredMinutes / totalAvailable : Infinity;
  let status: ReversePlanStatus;
  let message: string;
  if (deficitMinutesPerDay === 0 && utilization <= 0.8) {
    status = "on_track";
    message = `1日あたり約${requiredMinutesPerDay}分で間に合います。余裕があるので遅れの吸収もできます。`;
  } else if (deficitMinutesPerDay === 0) {
    status = "tight";
    message = `1日あたり約${requiredMinutesPerDay}分でちょうど間に合います。遅れた分は当日中に振り替えるのがおすすめです。`;
  } else {
    status = "overloaded";
    message = `今の学習時間では1日あたり約${deficitMinutesPerDay}分不足します。学習時間を増やす、復習日を1日削る、目標量を絞る、のどれかが必要です。`;
  }

  return {
    status,
    studyDays,
    reviewDate,
    totalRequiredMinutes,
    requiredMinutesPerDay,
    deficitMinutesPerDay,
    days,
    message,
  };
}
