/**
 * チャットの発言が「予定の変更依頼」かどうかを決定的に判定する。
 * 変更依頼なら、チャットLLMに案内文を書かせるのではなく、
 * 既存のAIエージェント（提案→再検証→承認→適用）をその場で動かす。
 * 誤判定で相談を横取りしないよう、動詞＋対象が揃ったときだけ true にする。
 */

const EDIT_VERBS =
  /(移して|移動して|ずらして|変更して|追加して|入れて|登録して|作って|削除して|消して|取り消して|完了にして|終わったことにして|調整して|組み直して|立て直して)/;

const SCHEDULE_NOUNS =
  /(予定|タスク|カレンダー|数学|英語|国語|理科|社会|ワーク|宿題|課題|勉強|学習|復習|単語|テスト勉強)/;

const REPETITION =
  /(\d+\s*周|間違えたところ|間違いだけ|解き直し|繰り返し)/;

const QUESTION_ONLY =
  /(すればいい|した方がいい|どう思う|足りて|間に合|教えて|なぜ|どうして)[？?。]?\s*$/;

export function isScheduleEditRequest(content: string): boolean {
  const text = content.trim();
  if (!text) return false;
  // 「今日は何を勉強すればいい？」のような相談はチャットのまま
  if (QUESTION_ONLY.test(text) && !REPETITION.test(text)) return false;
  if (REPETITION.test(text) && /(して|作って|入れて|やりたい|お願い)/.test(text)) {
    return true;
  }
  return EDIT_VERBS.test(text) && SCHEDULE_NOUNS.test(text);
}
