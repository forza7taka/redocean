# 07 テスト・確認

## チェック (必須)

`npm run check` = 文書の検査 (`check:docs`) → ESLint + Stylelint → Prettier の確認 → Vitest → 型チェック + ビルド。`e2e.yml` の check ジョブと同じ。

コミットのときは、フック (`.githooks/pre-commit`) が順番を待ってから自動で動かす。E2E や Android のビルドなど、ほかの重いものも `tools/heavy.py` で並ぶ ([docs/dev/harness.md](../dev/harness.md))。

## ユニットテスト (`tests/`)

- ロジックの判定・変換・検証を `src/lib` に切り出し、テストを書く。
  - 例: ALT のない画像の判定、設定の同期の検証、フィードのページング。
- Pinia を使うテストは `setActivePinia(createPinia())` を使う。

## E2E (`e2e/`、モック PDS)

```sh
npm run build
npx vite preview --host 127.0.0.1 --port 4173 &
npm run e2e        # 主要画面 × PC / スマートフォン: JS エラー、axe の違反、横スクロール
```

- `npm run e2e:shots -- /画面 [/画面 ...] [--narrow] [--logged-out]` (`e2e/shots.cjs`)
  - 指定した画面を PC 1280px・スマートフォン 390px (`--narrow` で 320px も) で撮影する。
  - 同時に axe と横スクロールを確認する。
  - **追加・変更した画面は必ずこれで撮影し、スクリーンショットを目で確認する。**
- `e2e/helpers.cjs`
  - `login(browser, { width, mobile })`: 新しい端末としてログインする。
  - `audit(page)`: axe-core で検査する。
- 書き込みは `mock-pds.cjs` の `calls` / `posted` / `records` に記録される。
  - `lexicons.assertValidRecord` で形式を確認できる。
- 新しい機能の確認スクリプトは `e2e/` に追加してよい。
  - モック PDS に足りない API があれば `mock-pds.cjs` に追加する。
- 読み取りは公開 AppView への中継なので、実在のデータが表示される (ネットワークが必要)。
  - 外の画像 (`cdn.bsky.app` など) はモックが単色の画像で返す。画像の URL の正しさは E2E では分からない。
- Playwright は環境のものを使う (devDependencies には入れていない)。CI では版を固定して入れる (`.github/workflows/e2e.yml`)。

## Android アプリ版 (Robolectric、`android/app/src/test/`)

- `cd android && ./gradlew --no-daemon testDebugUnitTest` (先に `npm run build:android`。Android SDK と JDK 21 が必要)。
- JVM 上で MainActivity を起動し、Capacitor の設定を確かめる: 同梱の画面を `https://localhost` から読み込む、外部のページを読み込む設定がない、外部のリンクは外部のアプリで開く (http を含む)、バックアップを許さない。
- Robolectric に代役のない `ServiceWorkerController` は `ShadowServiceWorkerController` で用意し、WebView の版は `ShadowWebView.setCurrentWebViewPackage` で与える。
- WebView の描画と JavaScript の実行は確かめられない (画面はモック PDS の E2E、実機はユーザーに依頼)。

## 手元のテスト用 PDS (`tools/dev-pds/`)

モックではなく本物の PDS に書き込んで確かめるときに使う。Bluesky 公式の `@atproto/dev-env` で、PDS と PLC (DID の登録先) を手元で動かす。
DID も投稿も外の Bluesky のネットワークに出ない。データはメモリと一時フォルダにあり、止めると消える。

```sh
cd tools/dev-pds && npm install && npm start   # PDS http://localhost:2583・PLC http://localhost:2582
npx vite --host 127.0.0.1 --port 5173          # 本番ビルドは CSP (connect-src https:) で http の PDS につながらないため、開発サーバを使う
```

- 起動するたびに、テスト用アカウント `redocean-a.test`・`redocean-b.test` を作る。
  - パスワードは `tools/dev-pds/.accounts.json` (git の対象外)。チャットや報告には書かない。
  - ログインはアプリパスワードの画面で、「詳細設定（独自サーバ）」に `http://localhost:2583` を入れる。
- タイムライン・プロフィールなどの表示 (AppView) は動かしていないので、「読み込みに失敗しました」になる。書き込み (投稿・スレッド・削除など) の確認に使う。
- Windows 向けの対処を起動スクリプトの中だけで行っている (DID のフォルダ名の「:」・フォルダの fsync)。
- 実際の Bluesky (bsky.social や redocean.one など) のアカウントを、Claude が作ったりログインしたりはしない。

## CI

CI は GitHub Actions で、GitLab の `main` が GitHub に同期されたあとに動く (Android は例外。下の android.yml)。GitLab の MR では動かない (GitLab CI への移行は #265)。
そのため、`main` へ送る前 (MR を作るときはその前) に手元で `npm run check`・`npm run e2e`・`node e2e/csp.cjs`・`npm run audit` を通す (文書だけの変更での省き方と、秘密情報の確認は 01 章の「コミット・MR」)。
Android に関わる変更では、Robolectric のテストも手元で通す (Android SDK がない環境では、確かめていないことを、議事録と報告 (MR を作るときは MR にも) に書く)。
下の「PR」は GitHub の PR (Dependabot や外部の人のもの) のこと。GitHub ではマージしない。

- `.github/workflows/e2e.yml`: PR (main 向け) と main へのプッシュで、`npm run check` と `npm run e2e`、CSP を効かせた `node e2e/csp.cjs` を実行する。
  - ほかの E2E は axe-core を差し込むため CSP を無視している (`login()` の `bypassCSP`)。CSP の確認は `e2e/csp.cjs` だけで行う。
  - スクリーンショットは artifact。
- `.github/workflows/android.yml`: 手動 (workflow_dispatch) だけの予備 (#267)。Robolectric のテスト、署名前の APK と AAB のビルド (デバッグ不可を確かめる)。main で動かすと、sign ジョブが署名し、リリースに出す。ふだんの Android のビルドと Google Play への提出は GitLab で行う。定義は共通の CI (このリポジトリの外) にあり、このファイルの段を名前で呼ぶので、段や job の名前を変えたり消したりする前に、共通の CI を合わせる。
- `.github/workflows/ios.yml`: GitHub の `xcode-27` の環境で、iOS 27 SDK で組む (#280)。`vX.Y.Z` のタグの同期で TestFlight に出す。手動では、鍵を使わず、シミュレーターでの起動 (画面を撮る) と、提出と同じ段での受け渡しの試験 (`handoff`) を行う。iOS のコードか `ios.yml` を変えたら、`main` に入ったあとこれで確かめる。
- `.github/workflows/ios-appstore.yml`: 手動だけ。App Store の審査に出す。
- `.github/workflows/static.yml`: main へのプッシュ (同期) でビルドとデプロイ。E2E は条件にしない。
- static.yml は、文書 (docs/・*.md) だけの変更では動かない (paths-ignore。#239)。security.yml と e2e.yml (check) は毎回動く。

## 確認の限界 (報告時に明記する)

- モックなので、実アカウントでの書き込みは未確認 (TODO #12。確認項目は `docs/real-account-check.md`)。書き込みは手元のテスト用 PDS で確かめられる。
- OAuth は認可画面への移動までしか自動では確認できない (許可には実際のパスワードが必要)。
- 公開 AppView が認証なしで返さない API (投稿検索など) は、実データで確認できない。
