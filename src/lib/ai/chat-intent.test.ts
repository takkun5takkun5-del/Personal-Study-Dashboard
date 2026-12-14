import assert from "node:assert/strict";
import test from "node:test";
import { isScheduleEditRequest } from "./chat-intent.ts";

test("予定変更の依頼を検出する", () => {
  assert.equal(isScheduleEditRequest("明日の数学を金曜の夜に移して"), true);
  assert.equal(isScheduleEditRequest("金曜に英語の単語学習30分を追加して"), true);
  assert.equal(isScheduleEditRequest("昨日の未完了タスクは削除して"), true);
  assert.equal(isScheduleEditRequest("今日の数学ワークを完了にして"), true);
});

test("繰り返し学習の指示を検出する", () => {
  assert.equal(
    isScheduleEditRequest(
      "ワークは3周やりたい。その後、間違えたところだけで3周して",
    ),
    true,
  );
});

test("相談はチャットのままにする", () => {
  assert.equal(isScheduleEditRequest("今日は何を勉強すればいい？"), false);
  assert.equal(isScheduleEditRequest("最近、数学の勉強時間は足りている？"), false);
  assert.equal(isScheduleEditRequest("テストまでに間に合いそう？"), false);
  assert.equal(isScheduleEditRequest(""), false);
});

test("言い回しの幅を検出する", () => {
  assert.equal(isScheduleEditRequest("明日の予定、前倒しお願い"), true);
  assert.equal(isScheduleEditRequest("金曜に数学を入れたい"), true);
  assert.equal(isScheduleEditRequest("来週のテスト勉強の予定を作ってください"), true);
  assert.equal(isScheduleEditRequest("今日の勉強はどう進めればいい？"), false);
});

test("一括追加・複数日への追加を検出する", () => {
  assert.equal(
    isScheduleEditRequest("平日に数学ワーク課題を一括で追加して"),
    true,
  );
  assert.equal(
    isScheduleEditRequest("12月25日まで毎日、英語の単語を登録してもらえる？"),
    true,
  );
  assert.equal(
    isScheduleEditRequest("来週の平日にワーク課題をまとめて入れてほしい"),
    true,
  );
  assert.equal(isScheduleEditRequest("毎日勉強するコツを教えて"), false);
});

test("日付範囲＋平日の複製・追加を検出する", () => {
  assert.equal(
    isScheduleEditRequest(
      "12/1にある数学ワークの課題を、それ以降の平日に12/25まで複製して",
    ),
    true,
  );
  assert.equal(
    isScheduleEditRequest("12/1から平日に12/25まで数学ワークを追加して"),
    true,
  );
  assert.equal(
    isScheduleEditRequest("12月1日から12月25日まで平日に英語をコピーして"),
    true,
  );
});
