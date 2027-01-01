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
docs/               todo.md、minutes/、claude/ (このガイド)、dev/ (開発の進め方・道具の一覧・事故の知らせ方)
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

## アプリ版 (Capacitor。Android・iPhone)

- ブラウザ版と同じソースを `vite build --mode android` でビルドし (`dist-android/`)、Capacitor で Android の WebView に入れる。
  ブラウザ版のビルド (`dist/`) と GitHub Pages へのデプロイには影響させない。
- iPhone 版 (#270) も同じ形 (`--mode ios`、`dist-ios/`、`ios/`)。`capacitor.config.ts` は `CAP_PLATFORM=ios` のときだけ `dist-ios/` を取り込む。
- アプリだけの違いは `IS_NATIVE_APP` (`src/lib/platform.ts`。Android と iOS の両方で true)、iOS だけの違いは `IS_IOS_APP` で分ける。動的 import をするところは、ビルド時に true / false に置き換わる `__NATIVE_APP__`・`__IOS_APP__` を直接書く。
  - アプリ版だけのチャンクはブラウザ版でも出力されてしまうため、どこからも読み込まれないチャンクは `vite.config.ts` の `dropUnreachableChunks` で除く (Service Worker の事前キャッシュに入らないように)。
  - アプリ版だけの初期化 (OAuth の戻り・通知を押したとき) は `src/lib/nativeApp.ts`。
  - Service Worker は使わない (vite.config.ts の VitePWA を無効にし、main.ts で登録しない)。
  - OAuth (#137): ネイティブアプリ用の client metadata (`public/client-metadata-android.json`、`APP_CLIENT_METADATA`。iOS 版も同じもの) を使う。外部のブラウザ (@capacitor/browser) で認可画面を開き、`org.forza7.redocean:/callback` (client_id のホスト名を逆順にした独自スキーム。AT Protocol の仕様) でアプリに戻る。戻りの URL は `parseAppCallbackUrl` で確かめてから処理する。
  - 通知 (#138): `src/lib/notifier.ts` でブラウザ版 (Notification API) とアプリ版 (@capacitor/local-notifications) を切り替える。サーバからのプッシュではなく、アプリが動いている間の確認 (useNotificationPoller) で出す。
- iOS では、download 属性のリンクで保存できない。ファイルの保存は `src/lib/saveFile.ts` を使う。
- iOS のバックアップの除外は `AppDelegate.swift`、カメラなどの説明は `Info.plist` と `ja.lproj`・`en.lproj` の `InfoPlist.strings`。
- ストアへの提出は docs/store-release.md。
- `AndroidManifest.xml` はバックアップを無効にしている (ログインのトークンを含むため)。変えない。
- アプリ版は Google Analytics を使わない (`analyticsIdFor`、`csp.config.ts`)。
- `capacitor.config.ts` に `server.url`・`server.cleartext`・`allowNavigation` を足さない (ネイティブの機能を外部のページに公開しないため。テストで検出)。
- 文言はブラウザ版とアプリ版の両方で表示される。版に合わない言葉 (アプリ版の「ブラウザ」「タブ」など) が出るときは、別のキー (`…App`) を作り `IS_NATIVE_APP` で切り替える。`reviewer` エージェントが確認する。
- index.html の `<head>` に属性を付けない。Capacitor はアプリ版のスクリプトを `<head>` の直後 (CSP の meta より前) に入れるため、付けると CSP で止まる (テストで検出)。
- 署名鍵は `android/` に置いてもコミットされない (.gitignore)。鍵の扱いは android/signing/README.md。
- Capacitor のプラグインを足すときは、ブラウザ版で読み込まれても動くようにする (または MODE で分ける)。
- 画面の確認は、ブラウザ版と同じくモック PDS の E2E で行う (`vite preview --outDir dist-android` でアプリ用のビルドも確認できる)。実機の確認はユーザーに依頼する。
