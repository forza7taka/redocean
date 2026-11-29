# 02 構成と実装の決まりごと

## 技術

- Vue 3.5 (`<script setup lang="ts">`)、TypeScript strict、vue-tsc による型チェックをビルドに含める
- Vite 8 + vite-plugin-pwa、Vuetify 4
  - Vuetify は CSS layers を使う。`src/styles/layers.css` で `@layer dads-a11y` を先に宣言している。
- Pinia + pinia-plugin-persistedstate (localStorage)、vue-router 5、vue-i18n 11、@vueuse/core
- `@atproto/api` (公式 SDK)、hls.js (動画は遅延読み込み)

## ディレクトリ

```
src/
  views/            画面 (ルートごと)
  components/       common / post / chat / settings / layout
  lib/              ロジック
                    - agent: ログイン・セッション
                    - useFeed: ページング・新着保留
                    - moderation, chat, starterPack, settingsSync, post, uri など
  stores/           accounts (ログイン中のアカウント)、settings (端末の設定)、bsky (Bluesky の preferences・未読数)
  common/           catchError, toast
  lang/             文言。言語ごとのファイル (ja.ts が基準、en・es・de・pt-BR・fr・ko)、一覧は locales.ts、message.ts で束ねる
  styles/           dads.css (配色・トークン)、layers.css、main.css
  types.ts          共通の型、asError
tests/              Vitest
android/            Android アプリ版 (Capacitor が生成。web の資産は cap sync で dist-android/ からコピーし、コミットしない)
capacitor.config.ts Android アプリ版の設定
e2e/                モック PDS の E2E (Playwright)
docs/               todo.md、minutes/、claude/ (このガイド)
```

## 決まりごと

- **KeepAlive**
  - 画面は `App.vue` の `<keep-alive>` で、`route.fullPath` ごとにインスタンスを持つ。
  - ルートパラメータは setup で 1 回だけ読む: `paramString(route.params.x)`。
  - 戻ってきたときの再取得は `onActivated` で行う。
  - 保存後に別内容を表示させたいときは、クエリを変えて別インスタンスにする (例: スターターパックの保存後)。
- **Agent**
  - `useAgent()` でアクティブなアカウントの AtpAgent を得る。
  - DM は `useChatAgent()` (`withProxy('bsky_chat', 'did:web:api.bsky.chat')`) を使う。
- **一覧**
  - `useFeed(fetchPage, { keyOf })` を使う。
  - 戻り値は items / loading / done / error / loadMore / reset / remove。
  - 表示は `InfiniteLoader` と組み合わせる。
- **操作**
  - フォロー・いいね等は `src/lib/actions.ts` に集める。
  - 楽観的更新と二重実行防止 (`exclusive`・`PENDING`) を使う。
- **エラー**: `useCatchError().catchError(e)` でトースト表示、`asError(e)` で XRPC エラーを読む。
- **書き込みのまとめ**
  - 複数レコードは `com.atproto.repo.applyWrites` を 100 件ずつ使う (PDS の上限は 200)。
- **型**
  - SDK の型を使う (`AppBsky*`, `ChatBsky*`)。
  - `as unknown as` は外部データの境界だけで使う。
- **書式**
  - Prettier (`.prettierrc.json`、1 行 140 文字)、ESLint、Stylelint を使う。
  - `*.md` は Prettier の対象外。
- `e2e/` は ESLint の対象外 (CommonJS の検証用スクリプト)。

## Android アプリ版 (Capacitor)

- ブラウザ版と同じソースを `vite build --mode android` でビルドし (`dist-android/`)、Capacitor で Android の WebView に入れる。
  ブラウザ版のビルド (`dist/`) と GitHub Pages へのデプロイには影響させない。
- アプリだけの違いは `import.meta.env.MODE === 'android'` で分ける (ビルド時に決まるので、ブラウザ版の処理は変わらない)。
  - Service Worker は使わない (vite.config.ts の VitePWA を無効にし、main.ts で登録しない)。
  - WebView のオリジンは `https://localhost` なので、OAuth ログインは出ない (oauthAvailable が false)。アプリパスワードでログインする。
- `AndroidManifest.xml` はバックアップを無効にしている (ログインのトークンを含むため)。変えない。
- アプリ版は Google Analytics を使わない (`analyticsIdFor`、`csp.config.ts`)。
- `capacitor.config.ts` に `server.url`・`server.cleartext`・`allowNavigation` を足さない (ネイティブの機能を外部のページに公開しないため。テストで検出)。
- index.html の `<head>` に属性を付けない。Capacitor はアプリ版のスクリプトを `<head>` の直後 (CSP の meta より前) に入れるため、付けると CSP で止まる (テストで検出)。
- 署名鍵は `android/` に置いてもコミットされない (.gitignore)。CI のデバッグ用 APK は動作確認用。
- Capacitor のプラグインを足すときは、ブラウザ版で読み込まれても動くようにする (または MODE で分ける)。
- 画面の確認は、ブラウザ版と同じくモック PDS の E2E で行う (`vite preview --outDir dist-android` でアプリ用のビルドも確認できる)。実機の確認はユーザーに依頼する。
