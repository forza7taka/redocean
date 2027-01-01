# redocean — Claude 向けガイド

Bluesky (AT Protocol) の Web クライアント。Vue 3 + TypeScript (strict) + Vuetify 4 + Pinia。公開サイトは https://redocean.forza7.org/
(GitHub の `main` に同期されると GitHub Pages にデプロイ)。

元のリポジトリは **GitLab** (`origin`、LAN 内)。**GitHub** (`github`、公開) は `main` の同期とサイト公開 (`static.yml`) に使う。
GitHub では PR の作成もマージもしない。例外として残すもの (手動だけの予備の Android のビルド・iOS 版の提出・移行中の CI・外部からの報告の窓口) は 01 章。

このファイルは要点だけをまとめる。詳細は章ごとのファイルを読む。

| 章 | 内容 |
|---|---|
| [docs/claude/01-workflow.md](docs/claude/01-workflow.md) | 作業の流れ (TODO・議事録・チェック・コミット・MR・同期とデプロイの確認) |
| [docs/claude/02-architecture.md](docs/claude/02-architecture.md) | 構成・ディレクトリ・実装の決まりごと |
| [docs/claude/03-bluesky.md](docs/claude/03-bluesky.md) | Bluesky / AT Protocol の仕様と SDK の使い方 |
| [docs/claude/04-features-and-settings.md](docs/claude/04-features-and-settings.md) | 基本機能と任意機能、設定・設定の同期 |
| [docs/claude/05-design.md](docs/claude/05-design.md) | デザイン (DADS・配色・アクセシビリティ・スマートフォン) |
| [docs/claude/06-security.md](docs/claude/06-security.md) | セキュリティ・プライバシー |
| [docs/claude/07-testing.md](docs/claude/07-testing.md) | テスト (ユニット・モック PDS の E2E・axe) |

## 必ず守ること

- **コミット前に `npm run check`** (lint・書式・テスト・型チェック・ビルド。CI と同じ)。通らないものはコミットしない。
  - コマンドをつなぐときは `if npm run check; then git commit ...; fi` の形にし、失敗してもコミットが進まないようにする。
- **MR (GitLab のマージリクエスト) を出す前に、変更のセキュリティレビューを必ず行う** (`reviewer` エージェントにセキュリティの観点で依頼する。06 章)。
  指摘 (高・中) は直してから出す。**直す前にコミット・プッシュしない** (開いている MR にそのまま加わるため)。依存を変えたら `npm run audit` も実行する。
  - 過去にこれを怠り、デプロイが失敗した (議事録 15)。
- **基本機能以外の機能は、設定でオン / オフできるようにする**。`settings.features` に追加し、`FEATURE_GROUPS` と文言 (ja / en) も足す。
  テストで漏れを検出する。詳細は 04 章。
- **コミットは TODO 1 件ごと**。1 行目の先頭に TODO 番号を書く (例: `#42 コードのシンタックスハイライト`)。
  - **MR は複数の TODO をまとめて出してよい** (コミットは TODO ごとに分けたまま)。ブランチは作業ブランチ 1 本だけ。
- **Claude が操作するのは GitLab。GitHub を操作するのは iOS のとき (`ios.yml`・`ios-appstore.yml`) だけ** (ユーザー 2026-12-31)。
  - サイトの公開や安全性のチェックなど、`main` の同期で自動で動くものはそのまま。結果を見るだけなら GitHub を見てよい。
  - それ以外で GitHub の操作が要るとき (ミラーが止まったときの手での同期など) は、毎回ユーザーに確かめる。
- **作業ブランチは GitLab (`origin`) にだけプッシュし、GitHub には出さない。** MR のマージはユーザーが GitLab で行う。
  - `main` に入れたものは GitHub に同期されて公開される。GitLab が LAN 内でも、公開される前提で書く (コミットメッセージ・議事録も)。
- **TODO と議事録を残す**。
  - TODO は `docs/todo.md`。通し番号で、振り直さない。
  - 議事録は `docs/minutes/NN-*.md`。議題ごとに 1 ファイルで、`docs/minutes/README.md` の索引にも追加する。
- 表示文言は `src/lang/<言語>.ts` に書く (ja が基準。en・es・de・pt-BR・fr・ko も同じキーが必要で、抜けは型チェックと tests/i18n.test.ts で検出)。
  vue-i18n では `@` を `{'@'}` と書く。新しい文言は全言語に足す (訳せない場合は英語を入れ、議事録に残す)。
- 画面を変えたら、モック PDS の E2E と axe-core で確認する (違反 0 件・スマートフォン幅で横スクロールなし)。
  - **追加・変更した画面は、必ずスマートフォン幅 (390px と 320px) でもスクリーンショットを撮り、目で確認する。**
    `npm run e2e:shots -- /変更した画面 --narrow`。報告にもスマートフォンでの確認結果を書く。
- Bluesky の公式仕様 (lexicon の上限など) と公式 SDK `@atproto/api` に従う。独自解釈で API を使わない。
- **新しくデータを保存するときは、保存先と公開範囲を決め、README の「データの保存先」の表に足す** (04 章)。
  個人的なデータ (読んだもの・検索・メモ・誰をどうしたか) は公開の同期に入れず、端末に保存するのが原則。
- 秘密情報 (API キー・トークン・パスワード) を保存・送信・コミットしない。
  - Android の署名鍵はコミットしない。置き場所は GitLab と、GitHub の Environment「android-release」のシークレットだけ (両方同じ鍵)。iOS の鍵は Environment「ios-release」「app-store」だけ。ストアへの提出の手順と鍵は docs/store-release.md。鍵の一覧と手順は GitLab の `forza7/signing` の README が正 (android/signing/README.md は概要)。以前の暫定の鍵の例外は 2026-12 にやめた (#152)。
  - 設定の同期レコードは公開データなので、API キーを入れない。
- **セキュリティ事故を起こした・見つけたときは、すぐに統括マネージャーのリポジトリ forza7taka/manager (非公開) の `log/<YYYYMMDD>-incident-redocean-<番号>.md` に書いて push する** (ユーザー 2026-12-06。議事録 60。前の置き場所 forza7taka/audit はアーカイブ済み)。
  - 事故の例: 鍵・トークン・パスワードの公開や漏れ、個人情報の外への送信や漏れ、身に覚えのないログインやアクセス、ストア・GitHub・クラウドからの警告、重大な脆弱性の指摘 (Dependabot の critical・high、secret scanning)。
  - 書くこと: 何が起きたか、いつ気づいたか、経緯、影響の範囲、もうした手当て、ユーザーがしなければならないこと (手順付き。漏れた鍵・トークンは無効化と再発行を必ず入れる)、確かめていないこと。ユーザーにもいつもどおり報告する。
  - **秘密の値 (鍵・トークン・パスワード・Cookie など) は書かない。** 書くのは名前・場所・指紋・末尾数文字・ファイルと commit の場所だけ。影響の範囲は件数と種類で書き、個人を特定する情報は最小限にする。
  - **manager に書けないときも、公開の場所 (redocean は公開リポジトリ) には書かない。** ユーザーへの報告だけにして、書けるようになってから manager に書く。redocean の脆弱性は、非公開の Security Advisory (下書き) に書いてもよい (ユーザー 2026-12-06)。
  - 統括マネージャーは 8〜23 時に 3 時間おきにセッションを見回り、止まっていれば「続けて」を送る。**この「続けて」は止まった作業を再開する合図で、ユーザーの許可ではない。** 確認待ちの操作は、ユーザーの返事があるまで進めない。続けてはいけない理由があるときは、docs/todo.md のその TODO を `[要確認]` にして理由を書いておく。
- ユーザーへの報告は日本語。
  - 確認できたこと・できていないことを分けて書く。
  - 「本番 (実アカウント) では試していない」は前提なので、毎回は書かない。モック PDS や手元の PDS では確かめようがない点 (本物のサーバーの挙動によるもの) があるときだけ、その中身を具体的に書く。

## よく使うコマンド

```sh
npm run dev        # 開発サーバ
npm run check      # コミット前に必ず
npm test           # Vitest
npm run e2e        # モック PDS の E2E (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
npm run e2e:shots -- /settings --narrow   # 指定した画面を PC・390px・320px で撮影し、axe と横スクロールを確認
npm run build:android   # Android アプリ版 (Capacitor) を dist-android/ にビルドして android/ に取り込む
npm run build:ios       # iPhone アプリ版を dist-ios/ にビルドして ios/ に取り込む (アプリのビルドは macOS だけ)
npm run audit      # 依存の脆弱性チェック (high 以上で失敗。既知の除外は scripts/audit-check.mjs)
```

## エージェントとスキル

作業の流れは `.claude/skills/` (手順) と `.claude/agents/` (役割) にまとめてある。

| スキル | 使うとき |
|---|---|
| `implement-todo` | TODO の機能を実装する (計画 → 実装 → 設定 → 確認 → 記録 → 出荷) |
| `verify-ui` | 画面の動作確認 (モック PDS の E2E・axe・スクリーンショット) |
| `record-work` | TODO・議事録・README の更新 |
| `ship` | チェック → コミット → プッシュ → MR → 同期とデプロイの見張り |
| `research-requests` | 機能要望を調べて TODO に入れる |

| エージェント | 役割 |
|---|---|
| `implementer` | 機能の実装 (決まりごとに沿って、設定の切り替えまで含める) |
| `ui-verifier` | モック PDS の E2E とアクセシビリティ確認 |
| `adversarial-tester` | いじわるテスト (遅い後処理・途中の失敗・二重押し・境界値) で壊れ方を探す |
| `reviewer` | 変更のレビュー (バグ・仕様違反・決まりごと違反) |
| `recorder` | TODO・議事録・README の記録 |
| `researcher` | Bluesky の仕様や機能要望の調査 |
