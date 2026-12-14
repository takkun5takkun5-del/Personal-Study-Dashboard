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
