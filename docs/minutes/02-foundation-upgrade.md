# フェーズ 1: 基盤のバージョンアップ (TODO #1) — `93b86ab`

- 日付: 2026-11-28
- 議題番号: 2

**決定事項**
- Vue CLI はメンテナンスモードのため Vite へ移行。
- Vuetify は最新の 4 系を採用 (アップグレードガイドを確認: CSS レイヤー化、グリッド・タイポグラフィの変更)。
- Vuex → Pinia、vue-history-state (保守終了) → KeepAlive + スクロール復元。

**実施内容**
- Vite 8 / Vue 3.5 / Vuetify 4 / vue-router 5 / Pinia / vue-i18n 11 / @vueuse 15 / parse 8 に更新。
- トーストを v-snackbar-queue に統一。vue-gtag-next / push.js / webfontloader 等の不要依存を削除。
- PWA を vite-plugin-pwa、ESLint を flat config に移行。環境変数を `VITE_*` に変更。
- デプロイワークフローで `cat .env` (シークレットをログ出力) を削除。
