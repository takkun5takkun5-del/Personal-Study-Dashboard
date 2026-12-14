/**
 * チャットの発言が「予定の変更依頼」かどうかを決定的に判定する。
 * 変更依頼なら、チャットLLMに案内文を書かせるのではなく、
 * 既存のAIエージェント（提案→再検証→承認→適用）をその場で動かす。
 * 誤判定で相談を横取りしないよう、動詞＋対象が揃ったときだけ true にする。
 */

const EDIT_VERBS =
  /(移して|移動して|ずらして|変更して|追加して|追加してもら|複製して|複製してもら|コピーして|コピーしてもら|入れて|入れてほしい|登録して|登録してもら|作って|作ってもら|削除して|消して|取り消して|完了にして|終わったことにして|調整して|組み直して|立て直して|前倒し|後ろ倒し|キャンセルして|終わらせて|入れたい|追加したい|移したい|ずらしたい|お願い|ください|してほしい|やって|一括|まとめて)/;

const SCHEDULE_NOUNS =
  /(予定|タスク|カレンダー|数学|英語|国語|理科|社会|ワーク|宿題|課題|勉強|学習|復習|単語|テスト|明日|今日|今夜|来週|週末|平日|毎日|毎週|月曜|火曜|水曜|木曜|金曜|土曜|日曜)/;

// 一括追加・複数日への追加（例:「平日に数学ワーク課題を一括で追加して」）
const BULK_ADD =
  /(一括|まとめて|平日|毎日|毎週|\d+\s*日分|\d+\s*件|から.+まで|期間|それ以降|\d{1,2}\s*\/\s*\d{1,2}\s*(から|〜|~|-)|\d{1,2}月\d{1,2}日\s*(から|〜|~|-))/;
const ADD_VERBS = /(追加|登録|入れて|入れる|作って|作成|複製|コピー)/;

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
  if (BULK_ADD.test(text) && ADD_VERBS.test(text)) return true;
  return EDIT_VERBS.test(text) && SCHEDULE_NOUNS.test(text);
}
