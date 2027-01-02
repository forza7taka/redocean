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

- **画面を変える前に、イメージを見せてユーザーの OK をもらう。同じ処理の2回目は道具にする。検査も含め、決まりは [docs/dev/harness.md](docs/dev/harness.md)。**
- **コミット前に `npm run check`** (文書・lint・書式・テスト・型チェック・ビルド)。通らないものはコミットしない。
  - コミットのときにフック (`.githooks/pre-commit`) が自動で動かし、通らなければコミットを止める。`--no-verify` で飛ばさない。
  - `git config core.hooksPath` が `.githooks` でなければ、`npm run prepare` で有効にする。
- **`main` へ送る前 (MR を作るときはその前) に、変更のセキュリティレビューを必ず行う** (`reviewer` エージェントにセキュリティの観点で依頼する。06 章)。
  指摘 (高・中) は直してから送る。**直す前にコミット・プッシュしない** (`main` に入るとすぐ公開されるため)。依存を変えたら `npm run audit` も実行する。
  - 過去にこれを怠り、デプロイが失敗した (議事録 15)。
- **基本機能以外の機能は、設定でオン / オフできるようにする**。`settings.features` に追加し、`FEATURE_GROUPS` と文言 (ja / en) も足す。
  テストで漏れを検出する。詳細は 04 章。
- **コミットは TODO 1 件ごと**。1 行目の先頭に TODO 番号を書く (例: `#42 コードのシンタックスハイライト`)。
  - **ブランチはなるべく作らない** (ユーザー 2027-01-01)。`main` でコミットし、検査とレビューが済んだら `origin` の `main` へ送る。作るのは、先に見てもらいたい変更や、途中の状態を残したいときだけ。夜のループの `loop/` は手元だけに置き、送らない。
- **Claude が操作するのは GitLab。GitHub を操作するのは iOS のとき (`ios.yml`・`ios-appstore.yml`) だけ** (ユーザー 2026-12-31)。
  - サイトの公開や安全性のチェックなど、`main` の同期で自動で動くものはそのまま。結果を見るだけなら GitHub を見てよい。
  - それ以外で GitHub の操作が要るとき (ミラーが止まったときの手での同期など) は、毎回ユーザーに確かめる。
- **作業ブランチは GitLab (`origin`) にだけプッシュし、GitHub には出さない。** MR を作ったときのマージも Claude が行ってよい (ユーザー 2027-01-01)。ただし、先に見てもらうための MR は、ユーザーの返事を待ってからマージする。force push はしない。
  - 提出のタグ・ストアの本番公開・iOS 以外の GitHub の操作は、これまでどおり毎回ユーザーに確かめる。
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
- 事故（疑いを含む）に気づいたら、関係する作業を止め、調査を待たずに、この画面とセッション「統括」の両方へすぐ知らせる。対象と書式は docs/dev/incident.md。値と個人情報は書かない。事故の中身はリポジトリに書かない。
- ユーザーへの報告は日本語。
  - 確認できたこと・できていないことを分けて書く。
  - 「本番 (実アカウント) では試していない」は前提なので、毎回は書かない。モック PDS や手元の PDS では確かめようがない点 (本物のサーバーの挙動によるもの) があるときだけ、その中身を具体的に書く。

## よく使うコマンド

```sh
npm run dev        # 開発サーバ
npm run check      # コミット前に必ず (フックが自動で動かす)
npm run check:docs # 文書だけの検査 (リンク切れ・議事録の索引・TODO の番号)
npm test           # Vitest
npm run e2e        # モック PDS の E2E (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
npm run e2e:shots -- /settings --narrow   # 指定した画面を PC・390px・320px で撮影し、axe と横スクロールを確認
npm run build:android   # Android アプリ版 (Capacitor) を dist-android/ にビルドして android/ に取り込む
npm run build:ios       # iPhone アプリ版を dist-ios/ にビルドして ios/ に取り込む (アプリのビルドは macOS だけ)
npm run audit      # 依存の脆弱性チェック (high 以上で失敗。既知の除外は scripts/audit-check.mjs)
```

共用の開発機では、重いもの (`check`・ビルド・E2E) を `tools/heavy.py` で順番を待って始める ([docs/dev/harness.md](docs/dev/harness.md) の表)。コミットと `scripts/e2e-all.sh` は中で並ぶ。

## エージェントとスキル

作業の流れは `.claude/skills/` (手順) と `.claude/agents/` (役割) にまとめてある。

| スキル | 使うとき |
|---|---|
| `implement-todo` | TODO の機能を実装する (計画 → 実装 → 設定 → 確認 → 記録 → 出荷) |
| `verify-ui` | 画面の動作確認 (モック PDS の E2E・axe・スクリーンショット) |
| `record-work` | TODO・議事録・README の更新 |
| `ship` | チェック → コミット → `main` へプッシュ (必要なときだけ MR) → 同期とデプロイの見張り |
| `research-requests` | 機能要望を調べて TODO に入れる |
| `night-loop` | 夜のループの開始・朝の報告・`main` への移し方 (決まりは [docs/dev/loop.md](docs/dev/loop.md)) |

| エージェント | 役割 |
|---|---|
| `implementer` | 機能の実装 (決まりごとに沿って、設定の切り替えまで含める) |
| `ui-verifier` | モック PDS の E2E とアクセシビリティ確認 |
| `adversarial-tester` | いじわるテスト (遅い後処理・途中の失敗・二重押し・境界値) で壊れ方を探す |
| `reviewer` | 変更のレビュー (バグ・仕様違反・決まりごと違反) |
| `recorder` | TODO・議事録・README の記録 |
| `researcher` | Bluesky の仕様や機能要望の調査 |
