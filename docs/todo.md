# TODO

番号は通し番号で、完了しても振り直さない。状態: `[ ]` 未着手 / `[~]` 作業中 / `[x]` 完了 / `[-]` 見送り
作業の経緯は [議事録](./minutes/README.md) を参照。

## 完了

- [x] #1 基盤のバージョンアップ (Vue CLI → Vite 8、Vuetify 4、Pinia、vue-router 5 ほか) — `93b86ab`
- [x] #2 Bluesky (AT Protocol) の仕様との不整合を修正 (@atproto/api 導入) — `ce1d6dc`
- [x] #3 セキュリティ対策 (平文パスワード削除、CSP、依存の脆弱性対応 ほか) — `8a94a12`
- [x] #4 デザインをデジタル庁デザインシステム (DADS) に準拠 — `7cc9380`
- [x] #5 UI 改善: 新着の保留表示、日付表示の短縮、モバイルでの表示名 — `01b106f`
- [x] #6 不具合修正: セッション失効時の処理、起動時の再開失敗の再試行、通知の二重取得 — `01b106f`
- [x] #7 README を現行の構成に合わせて更新 — `01b106f`
- [x] #8 TypeScript へ移行 (strict、全 .js → .ts、`<script setup lang="ts">`、vue-tsc の型チェックをビルドに組み込み) — `6909bbe`
- [x] #9 第三者視点のコードレビュー (バグ探し) の指摘 10 件を修正 — `6909bbe`
- [x] #10 GitHub へのプッシュ (Claude GitHub App を redocean に設定後に成功)
- [x] #16 TODO 管理 (todo.md) と作業記録 (minutes.md) を追加 — `d75464b`
- [x] #17 TODO と議事録を docs/ に移動し、議事録を議題ごとのファイルに分割 (ビルド出力先は dist/ に変更)
- [x] #18 Pages デプロイ失敗 ("No artifacts named github-pages") を修正: ビルドとデプロイをジョブ分割 — PR #107、デプロイ成功を確認
- [x] #19 旧バージョンの Service Worker を自動解除し、新版へ移行させる (public/service-worker.js) — PR #108
- [x] #20 スマートフォンでの表示崩れを修正 (ヘッダー・下部ナビ・スレッドの横はみ出し・フィード一覧・投稿画面ほか)
- [x] #21 スタイルチェックを導入 (Prettier による書式統一、Stylelint による CSS チェック、CI で実行)
- [x] #22 コードレビュー (2 回目) の指摘を修正 (高 2・中 4・低 10 件)

## 作業中

（なし）

## 未着手

- [ ] #11 OAuth ログイン (@atproto/oauth-client-browser) への対応を検討 — アプリパスワードより安全。公開 URL (client_id) の決定が必要
- [ ] #12 実アカウントでの動作確認 (検証はモック PDS + 公開 AppView で実施済み。書き込み系は実サーバ未確認)
- [ ] #13 zod 3 系の脆弱性指摘 (GHSA-mrhx-c7xc-m3w5) — @atproto/api の zod 4 対応を待って更新
- [ ] #14 Playwright による E2E テストをリポジトリに追加し CI で実行 (現在はローカルのスクリプトのみ)
- [ ] #15 Parse Server 側 (Cloud Code: GoogleSignIn / GoogleGetID) が OAuth の state を返す/保持するか確認
