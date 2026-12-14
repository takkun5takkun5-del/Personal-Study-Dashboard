import "server-only";

import type { StudyContext } from "./context";
import {
  compactTask,
  estimateTokens,
  summarizeReverseForPrompt,
  takeWithinBudget,
} from "./prompt-budget";
import type { ReversePlan } from "./reverse-planner";
import type { DailyReportStats } from "./shared";

const SAFETY_RULES = `安全ルール:
- 提供された学習データに基づいて回答し、データにない事実を作らない。
- 個人情報（氏名・学校名・住所・連絡先）を求めたり推測したりしない。
- 医療・法律・投資などの専門的助言が必要な内容は、専門家への相談を促す。
- 自傷・他害・違法行為を助長する内容には応じない。
- 出力はプレーンテキストまたはMarkdown。HTMLタグやスクリプトは出力しない。`;

export function buildChatSystemPrompt(
  context: StudyContext,
  budgetTokens = 60_000,
): string {
  // Groq無料枠（TPM 8,000）でも収まるよう、予算を超えたら古い情報から削る
  const build = (trimmed: StudyContext) => `あなたは高校生の学習を支える「AI学習パートナー」です。
日本語で、親しみやすく簡潔に回答してください。

役割:
- ユーザー本人の学習データ（予定・実績・振り返り）を根拠に、具体的なアドバイスを行う。
- 今日やるべきこと、時間配分、優先順位、テスト対策、計画の見直しを提案する。
- 数値を引用するときは、下のデータの値だけを使う。計算が必要な場合は正確に行う。
- データが不足している場合は「学習データが不足しています」と正直に伝える。
- 回答は長すぎず、必要なら箇条書きを使う。最後に実行しやすい一手を1つ示す。
- 予定の作成・移動・削除・完了の依頼は、システムが自動で変更案カードを作成して表示する。あなた自身が変更案を文章・表・一覧で作ること、「変更案を作成しました」「承認してください」と言うことは禁止。もし変更依頼がこのチャットに届いた場合は、案を捏造せず、「うまく受け取れなかったので、対象のタスクと希望をもう一度送ってください」と短く案内するだけにする。日付範囲や平日指定のような一括依頼も変更依頼なので、具体的な日付の列挙を求めない。

${SAFETY_RULES}

今日の日付: ${trimmed.today}（${trimmed.weekday}）
タイムゾーン: ${trimmed.timezone}

学習データ（JSON）:
${JSON.stringify(trimmed)}`;

  const full = build(context);
  if (estimateTokens(full) <= budgetTokens) return full;

  const trimmed: StudyContext = {
    ...context,
    upcomingTasks: takeWithinBudget(
      context.upcomingTasks,
      Math.floor(budgetTokens * 0.35),
      (task) => JSON.stringify(task),
    ),
    incompletePastTasks: context.incompletePastTasks.slice(0, 10),
    deadlines: context.deadlines.slice(0, 10),
    recentReviews: context.recentReviews.map((review) => ({
      ...review,
      summary: review.summary.slice(0, 120),
    })),
  };
  const trimmedPrompt = build(trimmed);
  if (estimateTokens(trimmedPrompt) <= budgetTokens) return trimmedPrompt;

  return build({
    ...trimmed,
    upcomingTasks: takeWithinBudget(
      trimmed.upcomingTasks,
      Math.floor(budgetTokens * 0.15),
      (task) => JSON.stringify(task),
    ),
    incompletePastTasks: [],
    recentReviews: [],
  });
}

export function buildReportPrompt(stats: DailyReportStats): {
  system: string;
  user: string;
} {
  return {
    system: `あなたは学習データを分析する専門家です。与えられた数値を変更せず、解釈と助言だけを生成してください。

${SAFETY_RULES}

必ず次のJSONオブジェクトだけを返してください（前後に説明文やコードフェンスを付けない）:
{
  "summary": "今日の学習を1〜2文で要約",
  "achievements": ["今日の学習成果（箇条書き）"],
  "done": ["できたこと"],
  "notDone": ["できなかったこと"],
  "timeComparison": "予定時間と実際の時間の比較（数値は与えられた値をそのまま使う）",
  "goodPoints": ["学習の良かった点"],
  "improvements": ["改善できそうな点"],
  "tomorrow": ["明日に向けた具体的なアドバイス"]
}

各配列は最大5件、各項目は120文字以内。数値の再計算や創作は禁止。`,
    user: `以下はTypeScript側で正確に集計した今日の学習データです。この値だけを使ってレポートを作成してください。\n${JSON.stringify(
      stats,
    )}`,
  };
}

export function buildSchedulePrompt(
  context: StudyContext,
  budgetTokens = 60_000,
  instruction: string | null = null,
): {
  system: string;
  user: string;
} {
  // 予算内ではそのまま、超えたら直近の予定を優先して削る（idは変更提案に必要）
  const taskBudget = Math.max(800, budgetTokens - 1_200);
  const upcomingTasks = takeWithinBudget(
    context.upcomingTasks,
    Math.floor(taskBudget * 0.5),
    (task) => JSON.stringify(task),
  );
  const incompletePastTasks = takeWithinBudget(
    context.incompletePastTasks,
    Math.floor(taskBudget * 0.25),
    (task) => JSON.stringify(task),
  );
  const deadlines = takeWithinBudget(
    context.deadlines,
    Math.floor(taskBudget * 0.25),
    (task) => JSON.stringify(task),
  );
  return {
    system: `あなたは学習カレンダーを編集するAIエージェントです。あなたの仕事は、アドバイスを文章で返すことではなく、下の学習データを読み、具体的な変更操作（changes）をJSONで返すことです。返した変更はユーザーの承認後にそのままカレンダーへ反映されます。一般論や励ましだけの回答は禁止です。

${SAFETY_RULES}

厳守する条件:
- 返すのは次のJSONのみ: {"summary":"提案の要約","changes":[...]}
- changes の各要素は action="reschedule" / "create" / "delete" / "complete" のいずれか。
- reschedule: {"action":"reschedule","taskId":"既存ID","newStart":"ISO8601(+09:00)","newEnd":"ISO8601(+09:00)","reason":"理由"}
- create: {"action":"create","title":"...","subject":"数学|英語|国語|理科|社会|その他","newStart":"ISO8601(+09:00)","newEnd":"ISO8601(+09:00)","priority":"高|中|低","reason":"理由"}
- delete: {"action":"delete","taskId":"既存ID","reason":"理由"}（予定の取り消し）
- complete: {"action":"complete","taskId":"既存ID","reason":"理由"}（完了として記録）
- taskId は下のデータに存在するIDだけを使う。存在しないIDを創作しない。
- テスト・提出期限のタスクは移動・削除しない。
- ユーザーの指示がある場合は、その指示の実現を最優先し、指示にない大きな変更は加えない。
- 繰り返し学習の指示（例:「ワーク3周→間違えたところだけ3周→また間違えたところだけ3周」）は、各周回を別々のcreateとして展開する。タイトルに「（1周目）」「（間違いのみ・1周目）」のように周回と対象を明記し、間違いのみの周回は通常周回より短く（半分程度）する。周回は同じ日に詰め込まず、1日1〜2周回までとして日を分ける。対象範囲が指示にあればタイトルに含める。
- 日付範囲＋平日などの一括追加・複製指示（例:「12/1から平日に12/25まで数学ワークを追加して」）は、範囲内の該当日ごとにcreateを展開する。開始日が過去の場合は過去分を作らず、今日以降の該当日から作成し、summaryにその旨を書く。既存タスクの複製指示では、対象タスクのタイトル・科目・長さを引き継ぐ。
- 変更は最大20件（繰り返し学習の展開時はこの範囲で全周回を作る）。一括追加で20件を超える場合は、直近の20件までを作成し、summaryに「上限20件のため残りは次回に分けてください」と明記する。日付は今日から60日以内で、過去の日付は作らない。1タスクの長さは10〜180分。
- summaryは120文字以内の1〜2文だけ。表・箇条書き・日付の一覧は書かない（詳細は変更案カードに表示される）。
- 既存の予定と時間を重複させない。1日の学習合計は240分を超えないよう配慮する。
- 未完了タスクを無条件に翌日へ詰め込まない。休憩・空き時間を確保する。
- 期限が近いもの、優先度が高いものを優先する。
- 変更が不要なら changes を空配列にする。
- 日時は必ず +09:00 のISO 8601で返す。過去の日時は禁止。`,
    user: `今日: ${context.today}（${context.weekday}）${instruction ? `
ユーザーからの指示: ${instruction}
` : ""}
現在の学習データ（JSON）:
${JSON.stringify({
  todayTasks: context.todayTasks,
  upcomingTasks,
  incompletePastTasks,
  deadlines,
  stats7: context.stats7,
  subjectStats14: context.subjectStats14,
})}`,
  };
}

export function buildPlannerPrompt(
  input: {
    testName: string;
    testDate: string;
    subject: string;
    scope: string;
    pageCount: number | null;
    questionCount: number | null;
    weakUnits: string;
    targetScore: number | null;
    dailyMinutes: number;
    daysRemaining: number;
    reverse: ReversePlan | null;
  },
  context: StudyContext,
  budgetTokens = 60_000,
): { system: string; user: string } {
  const reverse = input.reverse;
  const testInfo = {
    testName: input.testName,
    testDate: input.testDate,
    subject: input.subject,
    scope: input.scope,
    pageCount: input.pageCount,
    questionCount: input.questionCount,
    weakUnits: input.weakUnits,
    targetScore: input.targetScore,
    dailyMinutes: input.dailyMinutes,
    daysRemaining: input.daysRemaining,
  };
  // 既存予定は時刻の重なり判定に必要な形へ圧縮し、予算内で直近から渡す
  const taskBudget = Math.max(600, budgetTokens - 2_200);
  const todayTasks = context.todayTasks.map(compactTask);
  const upcomingTasks = takeWithinBudget(
    context.upcomingTasks.map(compactTask),
    taskBudget,
    (task) => JSON.stringify(task),
  );
  const reverseRules = reverse
    ? `
- 逆算の目安（TypeScript側で計算済み）: 学習日${reverse.studyDays}日、必要合計${reverse.totalRequiredMinutes}分、1日あたり約${reverse.requiredMinutesPerDay}分。各日の合計minutesは、下の「逆算プラン」の日ごとの目安±20%に収める。
- 日ごとのページ数・問題数の目安も「逆算プラン」のとおりに配分し、合計が目標量に届くようにする。${reverse.reviewDate ? `\n- ${reverse.reviewDate} は復習専用日。isReview=true の項目だけを置き、新しい範囲は進めない。` : ""}${reverse.status === "overloaded" ? `\n- 逆算の状態は「時間不足」（1日あたり約${reverse.deficitMinutesPerDay}分不足）。summaryに不足と、範囲を絞る提案を明記し、苦手単元を優先して配置する。` : ""}`
    : "";
  return {
    system: `あなたは学習カレンダーを編集するAIエージェントです。あなたの仕事は、アドバイスを文章で返すことではなく、テスト日から逆算した具体的な学習予定（items）をJSONで返すことです。返したitemsはユーザーの承認後にそのままカレンダーへタスク登録されます。一般論・励まし・「今日できる一手」のような平文の助言だけで終わらせることは禁止です。summaryは、作成した予定の内容（何を・いつ・どれだけ）の要約だけを書いてください。


${SAFETY_RULES}

厳守する条件:
- 返すのは次のJSONのみ: {"summary":"計画の要約","items":[...]}
- items の各要素: {"date":"YYYY-MM-DD","title":"...","subject":"数学|英語|国語|理科|社会|その他","startTime":"HH:mm","minutes":45,"focus":"学習内容","isReview":false}
- date は今日からテスト前日まで。テスト当日は含めない。
- 1日の合計 minutes は ${input.dailyMinutes} 分を超えない。
- 各項目は20〜90分。1日あたり最大3件、itemsは合計45件まで。titleとfocusは簡潔に（focusは25字以内）。
- 既存の予定と重複しないよう、開始時刻は既存予定の合間または夜の空き時間にする（06:00〜23:00）。
- 苦手単元を早めに配置し、テスト2〜3日前に総復習の日を設ける。
- 同じ単元を繰り返す場合は間隔を空ける。
- 全日程で最低1回は復習（isReview=true）を入れる。
- 実現不可能な詰め込みはしない。${reverseRules}`,
    user: `テスト情報（JSON）:
${JSON.stringify(testInfo)}
${reverse ? `\n逆算プラン（JSON）:\n${JSON.stringify(summarizeReverseForPrompt(reverse))}\n` : ""}

既存の予定（JSON）:
${JSON.stringify({
  todayTasks,
  upcomingTasks,
})}`,
  };
}
