# 道具の一覧

同じ処理の 2 回目をする前に、ここを見る ([harness.md](./harness.md) の「3. 同じ処理は道具にする」)。道具を足したら 1 行足す。

| 名前 | すること | 使い方 |
|---|---|---|
| `check` | コミット前の検査をまとめて行う | `npm run check` |
| `.githooks/pre-commit` | コミットのときに順番を待って `check` を動かし、通らなければ止める | 自動 (有効にする: `npm run prepare`) |
| `tools/heavy.py` | 重い作業の順番待ち (全プロジェクト共通。一字も変えない。並びは `--status`) | `python3 tools/heavy.py --need <MB> --name <名前> -- timeout -k 30 <秒> <コマンド>` |
| `store-listing/make` | Google Play の掲載の文 (`docs/play-store/listing.md`) と用意済みの画像を、自動で入れる形に並べる (送らない)。共通の側が呼ぶので、場所と名前は変えない | `python3 store-listing/make play <出す先>` |
| `fastlane/store-texts.py` | App Store に入れる文と画像を `docs/app-store/` から並べる (送らない)。欄の抜け・長すぎ・画像の枚数の違いで止まる | `python3 fastlane/store-texts.py app-store X.Y.Z <空のフォルダ>` |
| `fastlane/test/store_prepare_test.rb` | 審査の準備と提出を、偽の App Store Connect で試す (Apple にはつながらない) | `bundle exec ruby fastlane/test/store_prepare_test.rb [名前の一部]` (Ruby がなければ Actions の iOS を手で動かす) |
| `fastlane/check-submit-key.py` | 審査に出せる鍵を読む所が増えていないか調べる | 自動 (`npm run check` と `ios-appstore.yml`) |
| `.githooks/pre-push` | 夜のループの間の送信と、夜のブランチ `loop/` の送信を止める | 自動 |
| `scripts/check-docs.mjs` | 文書のリンク切れ・議事録の索引の漏れ・TODO の番号の重なりを調べる | `npm run check:docs` |
| `scripts/audit-check.mjs` | 依存の脆弱性を調べる (既知の除外つき) | `npm run audit` |
| `scripts/scan-push.mjs` | まだ送っていない全コミットに、鍵・トークン・内部の番地などがないか調べる (差分も読む) | `git fetch origin main && node scripts/scan-push.mjs` |
| `scripts/e2e-all.sh` | `main` へ送る前の `audit`・`smoke`・`csp` を 1 つずつ動かす。順番待ち・プレビューの起動と片づけもする | `scripts/e2e-all.sh [足す e2e のスクリプト]` (先にビルド) |
| `scripts/watch-main.sh` | 送ったあとの同期・GitHub Actions・公開サイトを確かめる (見るだけ) | `scripts/watch-main.sh [待つ分数]` |
| `e2e/smoke.cjs` | 主要画面の JS エラー・axe・横スクロールを調べる | `npm run e2e` (先にビルドとプレビュー) |
| `e2e/shots.cjs` | 指定した画面を PC・390px・320px で撮る | `npm run e2e:shots -- /画面 --narrow` |
| `e2e/csp.cjs` | CSP を効かせて画面を開き、違反を調べる | `node e2e/csp.cjs` |
| `e2e/store-shots.cjs` | 架空の人・投稿だけで、ストア用の画面を撮る | `node e2e/store-shots.cjs` |
| `e2e/store-feature-graphic.cjs` | ストア用の横長の画像を作る | `node e2e/store-feature-graphic.cjs` |
| `e2e/` のほかのスクリプト | 機能ごとの動作の確認 | `node e2e/<名前>.cjs` ([e2e/README.md](../../e2e/README.md)) |

手順をまとめたスキルは `.claude/skills/` にある (`implement-todo`・`verify-ui`・`record-work`・`ship`・`research-requests`・`night-loop`。一覧は [CLAUDE.md](../../CLAUDE.md))。
