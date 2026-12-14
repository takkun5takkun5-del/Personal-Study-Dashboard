# Personal Study Dashboard

学習予定・実績・振り返りをひとつにまとめる、個人用の学習管理ダッシュボードです。
日本語UI / Asia/Tokyo 基準 / PC・モバイル対応 / ライト・ダークモード対応。

- **Next.js 16**（App Router / Server Components / Server Actions / `proxy.ts`）
- **React 19** + **TypeScript**
- **Tailwind CSS v4**
- **Supabase**（Postgres + Auth + RLS）
- **Recharts**（学習分析グラフ）
- **Vercel** にそのままデプロイ可能

---

## 主な機能

### ダッシュボード
- 今日の予定・実績・完了率・予定との差分
- 次の予定、残りタスク
- 今週 / 今月の学習時間、完了率
- 直近7日間の学習時間推移
- テスト・提出期限、科目別学習時間、最近の振り返り

### カレンダー
- 月間 / 週間 / 今日（日別）表示
- 前へ・次へ・今日へ、表示切替
- 科目カラー、テスト・提出期限の強調
- 週間表示の現在時刻ライン
- 予定の重なりを列分割して表示
- デスクトップはドラッグ＆ドロップで日付・時刻を移動
- 空き時間クリックで予定作成
- モバイルでもダイアログから作成・編集可能

### タスク
- 作成・編集・削除
- タイトル、科目、日付、優先度、種類
- **取り掛かり時間は任意**（未入力でもタスクを作成可能）
- **目標の所要時間も任意**（15/30/45/60/90/120分のクイック入力付き）
- 目標ページ数・問題数、メモ
- 完了 / 未完了のワンクリック切替
- 実績時間の手動入力
- **取り掛かりストップウォッチ**
  - タスク詳細と一覧から開始 / 終了
  - 取り掛かり中は一覧・ダッシュボード・日別表示にライブタイマーを表示
  - 計測状態はサーバーに保存され、画面を閉じても継続
  - 終了時に経過時間を実績へ自動加算
- 目標時間が未設定でも「時間未設定」として一覧・カレンダーに表示
- 予定と実績の差分を自動表示
- 完了タスクは緑の背景と打ち消し線、目標に対する進度バーで一目で分かる

### 集中タイマー
- 今日のタスクだけを表示し、選んだタスクを大きな円形タイマーで計測
- 目標までの残り・超過、今日全体の進度（完了件数と実績/目標）を表示
- 完了にすると次の未完了タスクへ自動で切り替え
- ポモドーロモード（25/5・50/10・15/3分）: 集中フェーズはサーバー保存の計測と連動し、終了で実績へ自動加算、休憩を挟んで次の集中が自動開始。終了時は音とブラウザ通知で知らせる

### 日次振り返り
- その日の予定・実績・完了率・超過時間を自動集計
- 未完了課題ごとに後回し理由を複数選択 + 自由記述
- 課題ごとの予定 / 実績 / 差分 / 超過率
- 翌日以降への繰り越し（元の予定と振り返りは保持）
- 過去の日付も移動して編集可能
- 振り返り本文の保存

### 学習分析
- 今日 / 今週 / 今月の学習時間・完了率・予定との差
- 日ごとの推移（実績 + 予定ライン）
- 科目別の予定 / 実績
- 科目別シェア（ドーナツ）
- 時間超過が多い科目
- 後回し理由・後回しが多い科目（直近30日）
- データがない場合の空状態

### 設定
- アカウント情報、データ件数、タイムゾーン
- Supabase / AI 関連の環境変数の設定状況（値は非表示）
- AIプロバイダー（Groq / Gemini）・モデル名の選択と接続テスト
- 日次レポートの自動生成ON/OFF・実行時刻
- 通知ON/OFF・学習開始/提出期限のリードタイム・レポート/調整案通知
- Web Push購読の有効化・解除（複数端末対応）
- AI閲覧用URLの生成（JSON / テキスト、期間選択）
- セキュリティのヒント

### AI学習パートナー
- `/ai-assistant` に専用ページ（チャット / 日次レポート / 調整案 / テスト逆算）
- ログインユーザー自身の予定・実績・振り返り・期限だけを参照
- 会話の作成・切替・削除、履歴の保存（RLSでユーザーごとに分離）
- Groq / Gemini を設定画面で切替。未設定の場合はもう一方へ自動フォールバック
- 429・タイムアウト・ネットワークエラーを日本語メッセージで表示
- 無料枠の範囲で利用（自動課金なし）

### AI日次レポート
- 毎日21:00（JST）に自動生成（Cron設定時）。設定画面で時刻変更可能
- 1日1件のみ（`(user_id, report_date)` ユニーク）。失敗時は再試行で上書き
- 数値（予定/実績/差分/完了率/科目別）はTypeScript側で集計し、AIは解釈のみ
- 今日の成果・できたこと・できなかったこと・予定と実績・良かった点・改善点・明日のアドバイス
- 手動生成・再生成も可能

### AIスケジュール調整（AIエージェント）
- 未完了タスク・近い提出期限・時間超過・過密な日を検出
- 「エージェントに指示」から自由文で依頼可能（例: 明日の数学を金曜に移して）。エージェントはカレンダーとタスク一覧を読んで、追加・移動に加えて削除・完了の変更案も作成する
- 変更前/変更後を並べて表示し、変更ごとに承認/却下（一括も可）
- 承認するまで予定は一切変更しない
- 承認時に所有者・日時範囲・重複・テスト/期限の不可変更をサーバー側で再検証
- チャットでも予定変更を依頼でき、その場で変更案カードを表示して承認できる（相談は通常のチャット回答）
- 繰り返し学習の指示（例: ワーク3周→間違えたところだけ3周）を周回ごとのタスクに展開する
- 紙カレンダーの画像をアップロードすると、Geminiが予定を読み取り、確認してチェックしたものだけ一括登録できる（GEMINI_API_KEY必須）

### テスト逆算プランナー
- テスト名・日付・教科・出題範囲・ページ数・問題数・苦手単元・目標点・1日の学習時間を入力
- 残り日数と既存予定から前日までの計画を生成
- プレビュー後、承認した項目だけを通常タスクとして保存
- 日付・時刻・時間・重複・1日の上限をサーバー側で検証
- AIの要約はMarkdown（見出し・太字・リスト）として整形表示
- プランナーはカレンダー編集エージェントとして動作し、学習日のカバーが不足する出力は助言だけの応答とみなして自動で1回再生成する

### 学習時間の予測
- 同科目の完了実績（直近120日）から中央値とばらつきを算出
- 3件未満は「学習データが不足しています」と表示
- ページ数がある場合は1ページあたりの実績も加味
- 予測レンジと根拠を表示し、ユーザーが自由に上書き可能（AI APIには送信しない）

### 通知
- 学習開始・提出期限・未完了タスク・レポート完成・新しい調整案を通知
- まずアプリ内通知（ベル）として保存。同一内容は重複送信しない
- VAPIDキー設定時はWeb Pushにも配信（Service Worker / 複数端末 / 解除対応）
- 非対応ブラウザでもアプリ内通知は利用可能
- iPhone / iPad は「ホーム画面に追加」したPWAでのみWeb Pushを受信

### AI閲覧用エンドポイント
- `GET /ai-view?key=...` のクエリキー認証
- キー不一致・未設定は **403**
- 読み取り専用（GETのみ）
- `Cache-Control: no-store` / `X-Robots-Tag: noindex`
- 構造化JSONまたは日本語テキスト
- アカウント情報・メモ本文は返さない
- Secret key はサーバー側でのみ使用

---

## AI機能の使い方

### 初回設定
1. `supabase/migrations/0002_ai_partner.sql` を Supabase に適用します。
2. `.env.local` に `GROQ_API_KEY` または `GEMINI_API_KEY`（両方でも可）を設定します。
3. ログイン → **設定** → **AI学習パートナー** を開きます。
4. 使うプロバイダーを選び、必要ならモデル名を入力して **接続テスト** を押します。
5. 日次レポートのON/OFF・実行時刻、通知のON/OFFを決めて **AI設定を保存** を押します。

> 選択したプロバイダーのキーが未設定でも、もう一方のキーが設定済みなら自動でそちらを使います。

### チャット
- 左メニューの **AI学習パートナー** → **チャット** を開きます。
- **新しい会話** を押し、質問を入力して送信します（Enterで送信、Shift + Enterで改行）。
- 会話は自動保存されます。左の一覧（モバイルは上部の選択欄）から切り替え、ゴミ箱アイコンで削除できます。
- AIが参照するのはログイン中の本人の予定・実績・振り返りだけです。

### 日次レポート
- **日次レポート** タブで一覧を開き、日付を選ぶと詳細を表示します。
- レポートがない日は **この日のレポートを生成** から手動生成できます。
- 詳細画面の **再生成** で作り直せます。失敗した場合はエラー内容を確認して再実行してください。
- Cronを設定すると、指定時刻以降に自動生成されます（Vercel Hobbyは21:00 JST）。

### スケジュール調整
- **調整案** タブ → **調整案を作成** を押します。
- 変更前と変更後を確認し、不要な変更はチェックを外します。
- **選択した変更を適用** を押したときだけ予定が更新されます。**すべて却下** で破棄できます。
- 適用時に所有者・日時範囲・重複・テスト/期限の不可変更をサーバー側で再検証します。

### テスト逆算プランナー
- **テスト逆算** タブで、テスト名・テスト日・教科・出題範囲・1日の学習時間などを入力します。
- **逆算プランを作成** を押すと、テスト前日までの計画がプレビューされます。
- 追加したい項目だけチェックして **選択した項目を予定に追加** を押します。
- 日付範囲・重複・1日の上限に抵触する項目には警告が付き、追加できません。

### 学習時間の予測
- タスクの作成・編集画面で、学習時間欄の下に予測が表示されます。
- 同科目の完了実績が3件以上あると、中央値・レンジ・根拠が表示されます。
- 予測は目安です。必要なら分数をそのまま上書きできます（予測値はAI APIに送信しません）。

### 通知
- 右上のベルにアプリ内通知が表示されます。**すべて既読** でまとめて既読にできます。
- 端末へのWeb Pushは **設定** → **Web Push通知** → **通知を有効にする** から端末ごとに登録します。
- 通知のON/OFFやリードタイムは **設定** → **AI学習パートナー** で変更できます。
- iPhone / iPad は「ホーム画面に追加」したPWAでのみWeb Pushを受信できます。

---

## セットアップ

### 1. 必要環境
- Node.js 20 以上
- npm
- Supabase アカウント
- （デプロイする場合）Vercel アカウント

### 2. 依存関係のインストール

```bash
npm install
```

### 3. Supabase プロジェクトを作成

1. [Supabase](https://supabase.com/) で新規プロジェクトを作成
2. SQL Editor を開く
3. [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) の内容を貼り付けて実行
4. 続けて [`supabase/migrations/0002_ai_partner.sql`](supabase/migrations/0002_ai_partner.sql) を実行
5. 続けて [`supabase/migrations/0003_task_focus.sql`](supabase/migrations/0003_task_focus.sql) を実行
6. テーブル・インデックス・トリガー・RLSポリシーが作成されます

作成されるテーブル:

| テーブル | 用途 |
| --- | --- |
| `study_tasks` | 学習予定・実績 |
| `daily_reviews` | 日次振り返り |
| `task_review_details` | 課題ごとの振り返り詳細 |
| `ai_settings` | AIプロバイダー・レポート・通知設定 |
| `ai_conversations` / `ai_messages` | AIチャットの会話と履歴 |
| `ai_daily_reports` | 日次AIレポート（1日1件） |
| `ai_schedule_proposals` | スケジュール調整案 |
| `ai_test_plans` | テスト逆算プラン |
| `app_notifications` | アプリ内通知（重複防止キー付き） |
| `push_subscriptions` | Web Push購読（複数端末） |
| `ai_request_log` | AI APIのレート制限用ログ |

すべてのテーブルで RLS が有効です。`user_id = auth.uid()` の行だけを読み書きできます。

> すでに `0001_init.sql` / `0002_ai_partner.sql` を適用済みの場合は、`0003_task_focus.sql` だけを追加で実行してください。何度実行しても安全なように `if not exists` / `drop policy if exists` を使っています。
>
> `0003_task_focus.sql` は、取り掛かり時間を任意にするための `has_start_time` と、ストップウォッチの計測状態を保存する `in_progress_since` を追加します。

### 4. 環境変数

`.env.example` を `.env.local` にコピーして値を設定します。

```bash
cp .env.example .env.local
```

Supabase の **Project Settings → API Keys** で、新しい形式のキーを取得してください。

- **Publishable key**（`sb_publishable_...`）: ブラウザで使用。RLS で保護されます
- **Secret key**（`sb_secret_...`）: サーバー専用。`/ai-view` とCronからのみ使用します

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
AI_VIEW_SECRET_KEY=...      # openssl rand -hex 32
GROQ_API_KEY=...            # https://console.groq.com/keys
GEMINI_API_KEY=...          # https://aistudio.google.com/apikey
CRON_SECRET=...             # openssl rand -hex 32
```

| 変数 | 必須 | 用途 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase プロジェクトURL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✅ | ブラウザ用の公開キー（RLSで保護） |
| `SUPABASE_SECRET_KEY` | ✅ | `/ai-view` とCron専用。**サーバーのみ** |
| `AI_VIEW_SECRET_KEY` | ✅ | AI閲覧URLの秘密キー |
| `GROQ_API_KEY` | どちらか必須 | Groq APIキー（サーバーのみ） |
| `GEMINI_API_KEY` | どちらか必須 | Google Gemini APIキー（サーバーのみ） |
| `GROQ_MODEL` / `GEMINI_MODEL` | 任意 | 既定モデルの上書き。設定画面でも変更可 |
| `AI_DEFAULT_PROVIDER` | 任意 | ユーザー設定がない場合の既定プロバイダー（`groq` / `gemini`） |
| `CRON_SECRET` | 任意 | Cronエンドポイントの保護トークン |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | 任意 | Web Push用の公開キー |
| `VAPID_PRIVATE_KEY` | 任意 | Web Push用の秘密キー（サーバーのみ） |
| `VAPID_SUBJECT` | 任意 | `mailto:` または `https://` の連絡先 |
| `AI_VIEW_USER_ID` | 任意 | AIに渡すユーザーを固定。複数ユーザー時は必須 |
| `NEXT_PUBLIC_SITE_URL` | 任意 | 設定画面で生成するAI URLのベースURL |

> `.env.local` は `.gitignore` 済みです。絶対にコミットしないでください。
> `SUPABASE_SECRET_KEY` を `NEXT_PUBLIC_` で始めないでください。
> 旧形式の `anon` / `service_role` キーではなく、Publishable / Secret key を使用します。
> `GROQ_API_KEY` / `GEMINI_API_KEY` / `VAPID_PRIVATE_KEY` / `CRON_SECRET` は `NEXT_PUBLIC_` を付けないでください。

#### AIプロバイダーの取得方法

1. **Groq**: [console.groq.com/keys](https://console.groq.com/keys) でAPIキーを作成し `GROQ_API_KEY` に設定
2. **Gemini**: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) でAPIキーを作成し `GEMINI_API_KEY` に設定
3. 設定画面（`/settings`）で使用するプロバイダーを選び、「接続テスト」で確認
4. 選択したプロバイダーのキーが未設定でも、もう一方が設定済みなら自動でそちらを使用します

#### Web PushのVAPIDキー（任意）

```bash
npx web-push generate-vapid-keys
```

表示された公開キーを `NEXT_PUBLIC_VAPID_PUBLIC_KEY`、秘密キーを `VAPID_PRIVATE_KEY` に設定します。
`VAPID_SUBJECT` は `mailto:you@example.com` または `https://...` を指定してください。
未設定でもアプリ内通知（ベル）は動作します。

### 5. ユーザー作成とログイン

- ログイン画面の「新規登録」からメールアドレスとパスワードで作成
- または Supabase の **Authentication → Users** で作成
- 個人利用の場合は、ユーザー作成後に Supabase 側で新規登録を無効化することをおすすめします

### 6. 開発サーバー

```bash
npm run dev
```

[http://localhost:3000](http://localhost:3000) を開きます。

環境変数が未設定の場合は、設定手順を表示するセットアップ画面になります。

---

## AI閲覧用エンドポイント

設定画面（`/settings`）で「URLを生成」を押すと、キーを含むURLを取得できます。
キーは初期HTMLには埋め込まれず、認証済みユーザーが明示的に生成したときだけ返されます。

### 例

```bash
# 直近7日間・JSON
curl "https://your-app.vercel.app/ai-view?key=YOUR_KEY&format=json&scope=last7"

# 今日・日本語テキスト
curl "https://your-app.vercel.app/ai-view?key=YOUR_KEY&format=text&scope=today"

# 期間指定（最大92日）
curl "https://your-app.vercel.app/ai-view?key=YOUR_KEY&scope=custom&from=2026-11-01&to=2026-11-30"
```

### パラメータ

| パラメータ | 既定値 | 説明 |
| --- | --- | --- |
| `key` | — | `AI_VIEW_SECRET_KEY`。不一致は403 |
| `format` | `json` | `json` または `text` |
| `scope` | `last7` | `today` / `week` / `month` / `last7` / `last30` / `custom` |
| `date` | 今日 | 基準日（`yyyy-MM-dd`） |
| `from` / `to` | — | `scope=custom` のとき必須（`yyyy-MM-dd`、両端含む） |

### 返却内容
- サマリー（予定・実績・差分・完了率・超過/短縮）
- 科目別集計
- 日別集計
- 課題一覧（日付・時刻・科目・種類・優先度・予定/実績・完了状態・繰り越し有無）
- 振り返り（本文、未完了理由、補足）

返却しないもの:
- メールアドレス、ユーザーID、アカウント情報
- 課題メモ本文

### セキュリティ
- キー比較は SHA-256 + `timingSafeEqual` による定時間比較
- `Cache-Control: no-store`、`X-Robots-Tag: noindex, nofollow, noarchive`
- `Referrer-Policy: no-referrer`
- GETのみ（書き込み不可）
- Secret key は `server-only` モジュール内でのみ使用
- 複数ユーザーが存在する場合は `AI_VIEW_USER_ID` を設定してください

> AI閲覧URLには秘密キーが含まれます。第三者と共有しないでください。
> 漏洩した場合は `AI_VIEW_SECRET_KEY` を再生成し、Vercel の環境変数も更新してください。

---

## Cron（日次レポート・通知）

### Vercel Cron

[`vercel.json`](vercel.json) で日次レポートと通知同期を1日1回ずつ実行します。

```json
{
  "crons": [
    { "path": "/api/cron/daily-report", "schedule": "0 12 * * *" },
    { "path": "/api/cron/notifications", "schedule": "0 22 * * *" }
  ]
}
```

- `0 12 * * *` は **12:00 UTC = 21:00 JST**（日次レポート）
- `0 22 * * *` は **22:00 UTC = 翌07:00 JST**（通知同期。Hobbyの2ジョブ制限内）
- 日次レポートは、各ユーザーの設定時刻以降に実行されます
- `CRON_SECRET` を設定すると、Vercelは `Authorization: Bearer <CRON_SECRET>` を付与します
- 手動実行も可能です（認証済みユーザーが `/ai-assistant/reports` から生成）

```bash
# 外部スケジューラから実行する例
curl -X GET "https://your-app.vercel.app/api/cron/daily-report" \
  -H "x-cron-secret: $CRON_SECRET"
```

### 通知の同期

- `/api/cron/notifications` は学習開始・期限・未完了タスクの通知を生成します
- 既定では毎朝07:00 JSTに1回同期します（`vercel.json`）
- 日次レポートCron（21:00 JST）でも全ユーザーの通知を同期します
- 学習開始の直前にWeb Pushを届けるには、**Vercel Pro の毎時Cron** か **外部スケジューラ（5〜15分間隔）** を利用してください
- アプリを開いている間は、通知ベルが60秒ごとに同期します

### 通知時刻の制約

| プラン | 日次レポート | 通知同期 |
| --- | --- | --- |
| Vercel Hobby | 1日1回（21:00 JST固定） | 1日1回まで |
| Vercel Pro | 毎時Cronで各ユーザーの設定時刻に対応 | 毎時または外部スケジューラ |
| 外部スケジューラ | 任意の間隔 | 5〜15分間隔を推奨 |

> Hobbyプランでは日次レポートCronが21:00 JSTに1回だけ動くため、設定時刻が21:00より前でも実際の生成は21:00になります。21:00より後を設定する場合は、Vercel Proの毎時Cronまたは外部スケジューラが必要です。手動生成はいつでも可能です。

---

## セキュリティとプライバシー

- AI APIキーはサーバー側の環境変数のみ。クライアントバンドル・ログ・エラーメッセージには出しません
- AIに渡すのは学習データの最小限（予定・実績・振り返り・期限・科目別集計）。氏名・学校名・住所などは含めません
- AIの出力は必ずJSONとしてパース・Zodで形状と範囲を検証してから保存します。AI出力をSQLやSupabaseクエリに直接渡すことはありません
- AIにデータベースの書き込み権限はありません。予定の変更はユーザー承認後にサーバー側で再検証してから実行します
- AI APIは認証必須 + ユーザーごとのレート制限（チャット30回/時、レポート5回/時、調整6回/時、プラン5回/時、予測60回/時）
- チャット履歴・レポート・通知はRLSにより本人だけが読み書きできます
- AIの回答はプレーンテキストとして表示し、HTMLとして解釈しません
- Web Pushの秘密キーはサーバーのみ。購読情報は本人の行だけに保存されます
- Web Pushの送信先は主要ブラウザの公式エンドポイント（Google / Mozilla / Microsoft / Apple）に限定し、任意URLへの送信を防ぎます

---

## ディレクトリ構成

```text
src/
├── app/
│   ├── (app)/                 # 認証必須のアプリ画面
│   │   ├── layout.tsx         # AppShell + 認証チェック
│   │   ├── ai-assistant/      # チャット / レポート / 調整案 / プランナー
│   │   ├── dashboard/
│   │   ├── calendar/
│   │   ├── tasks/
│   │   ├── analytics/
│   │   ├── review/
│   │   └── settings/
│   ├── api/
│   │   ├── notifications/route.ts    # 通知一覧・既読
│   │   ├── push/subscribe/route.ts   # Web Push購読
│   │   └── cron/                     # 日次レポート・通知同期
│   ├── ai-view/route.ts       # 読み取り専用AIエンドポイント
│   ├── auth/callback/route.ts # Supabase Auth コールバック
│   ├── login/
│   ├── layout.tsx
│   ├── page.tsx               # / → /dashboard
│   └── robots.ts              # 全ページ noindex
├── components/
│   ├── ai/                    # チャット・レポート・調整案・プランナー
│   ├── analytics/             # Recharts
│   ├── calendar/              # 月・週・日ビュー
│   ├── dashboard/
│   ├── notifications/         # 通知ベル
│   ├── review/
│   ├── settings/              # AI設定・Web Push設定
│   ├── tasks/                 # ダイアログ・タイマー・時間予測
│   ├── ui/                    # Button / Card / Dialog など
│   ├── app-shell.tsx
│   └── theme-*.tsx
├── lib/
│   ├── actions/               # Server Actions（AI含む）
│   ├── ai/                    # プロバイダー・プロンプト・検証・生成
│   ├── data/                  # Supabase 読み取り
│   ├── notifications/         # アプリ内通知・Web Push・同期
│   ├── supabase/              # browser / server / admin / config
│   ├── analytics.ts
│   ├── auth.ts
│   ├── constants.ts
│   ├── cron.ts                # Cron認証
│   ├── date.ts                # Asia/Tokyo 日付ユーティリティ
│   ├── types.ts
│   ├── utils.ts
│   └── validation.ts          # Zod スキーマ
└── proxy.ts                   # セッション更新 + 認証リダイレクト
public/
└── sw.js                      # Web Push Service Worker
supabase/
└── migrations/
    ├── 0001_init.sql
    ├── 0002_ai_partner.sql
    └── 0003_task_focus.sql
```

---

## スクリプト

```bash
npm run dev      # 開発サーバー
npm run build    # 本番ビルド
npm run start    # 本番サーバー
npm run lint     # ESLint
```

---

## Vercel へのデプロイ

1. リポジトリを GitHub に push
2. Vercel で Import
3. **Environment Variables** に以下を登録
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
   - `AI_VIEW_SECRET_KEY`
   - `GROQ_API_KEY` または `GEMINI_API_KEY`（AI機能を使う場合）
   - `CRON_SECRET`（Cronを使う場合）
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`（Web Pushを使う場合）
   - `AI_VIEW_USER_ID`（複数ユーザーの場合）
   - `NEXT_PUBLIC_SITE_URL`（本番URL。AI URL生成に使用）
4. Deploy

> `vercel.json` の Cron はデプロイ時に自動登録されます。Hobbyプランでは1日1回の制限があります。

Supabase の **Authentication → URL Configuration** に以下を追加してください。

- Site URL: `https://your-app.vercel.app`
- Redirect URLs: `https://your-app.vercel.app/auth/callback`

---

## 設計メモ

- **タイムゾーン**: 保存は `timestamptz`（UTC）、表示・集計は `Asia/Tokyo`
- **目標時間**: 任意の所要時間として保存（`planned_minutes`、0は未設定）。繰り越し時は任意の分数を指定可能
- **開始時刻**: 任意。未設定のタスクは `start_at` をその日の00:00に固定し、`has_start_time=false` で区別
- **取り掛かり計測**: `in_progress_since` に開始時刻を保存し、停止時に経過分を `actual_minutes` へ加算
- **繰り越し**: 新しい予定を作成し、`carried_over_from` / `carried_over_to` で相互リンク。元の予定と振り返りは保持
- **RLS**: 全テーブルで `user_id = auth.uid()`。AIエンドポイントのみ Secret key で参照
- **Supabase APIキー**: 新形式の Publishable key（ブラウザ）+ Secret key（サーバーのみ）を使用
- **認証**: Supabase Auth（メール + パスワード）。`src/proxy.ts` でセッション更新と楽観的リダイレクト
- **Next.js 16**: `middleware.ts` ではなく `proxy.ts`。`cookies()` / `searchParams` は非同期
- **AIプロバイダー**: `src/lib/ai/provider.ts` でGroq / Geminiを抽象化。JSONモード + Zod検証。失敗時はもう一方へフォールバック
- **AIの役割分担**: 数値集計・日時計算・重複判定・上限チェックはTypeScript側。AIは解釈・提案のみ
- **レート制限**: `ai_request_log` にリクエストを記録し、種類ごとの上限を適用
- **通知**: アプリ内通知を先に保存し、VAPID設定時のみWeb Pushを追加送信。`(user_id, dedupe_key)` で重複防止
- **ドラッグ＆ドロップ**: HTML5 Drag and Drop。デスクトップ向け。モバイルはダイアログ編集
- **Google Calendar API は不使用**: カレンダーは独自実装

---

## 既知の制約

- 取り掛かりストップウォッチの開始時刻はサーバーに保存されます。同じアカウントなら別端末・別ブラウザでも計測状態を引き継げます
- 開始時刻を設定しないタスクは、日付単位で一覧・カレンダーに表示されます（時刻は「時間未設定」）
- 繰り越し先の日付は1日単位です（開始時刻を設定しているタスクは元の時刻を引き継ぎます）
- カレンダーのドラッグ＆ドロップはモバイルのタッチ操作には対応していません
- **Vercel HobbyのCronは1日1回まで**です。日次レポートは21:00 JSTに固定され、通知の高頻度配信にはProまたは外部スケジューラが必要です
- **Web PushはHTTPS（またはlocalhost）が必要**です。iPhone / iPadはSafariで「ホーム画面に追加」したPWAでのみ受信できます
- **AIの無料枠**を前提としています。429（レート制限）や提供終了時は日本語のエラーを表示し、自動で有料プランには切り替わりません
- AIの応答品質はモデルに依存します。重要な判断はユーザーが確認してください
- 学習時間の予測は同科目の完了実績が3件以上必要な場合があります

---

## ライセンス

個人利用を想定したプロジェクトです。
