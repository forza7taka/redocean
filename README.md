# redocean

[Bluesky](https://bsky.social/)（AT Protocol）の Web クライアントです。

**公開サイト: https://redocean.forza7.org/**

![redocean の画面（上: PC、下: スマートフォンのホーム・投稿・プロフィール）](./docs/images/screenshot.png)

## 特長

- **Bluesky の公式仕様に準拠** — 公式 SDK [@atproto/api](https://github.com/bluesky-social/atproto/tree/main/packages/api) を使い、
  リッチテキスト・埋め込み・モデレーション（ラベル・ミュートワード）を公式クライアントと同じロジックで扱います。
- **見やすく使いやすいデザイン** — [デジタル庁デザインシステム](https://design.digital.go.jp/)（DADS）に準拠し、
  WCAG 2.2 AA を目安にアクセシビリティを確認しています（axe-core で主要画面の違反 0 件）。
- **名前にちなんだ「夕焼けの海」の配色** — ヘッダーは赤から紺へのグラデーション、キーカラーは深紅です。
- **スマートフォン対応** — 幅 320px から PC まで同じ画面で使え、PWA としてホーム画面に追加できます。
- **安全なログイン** — Bluesky の OAuth に対応し、パスワードを入力せずにログインできます。トークンのみを端末に保存します。

## 主な機能

**タイムライン・フィード**

- ホーム（ピン留めしたフィードをタブで表示）、カスタムフィードの検索・保存・並べ替え
- 新着は読み進めている途中なら「新しい投稿 n 件」ボタンに保留（表示位置がずれない。常に保留する設定も可）
- 既読位置の記憶（「ここまで読みました」「前回の続きから」）、無限スクロールのオン / オフ
- 保存したフィードをまとめた「すべて」タブ、ハッシュタグ・検索をホームのタブに追加
- デッキ表示（複数の列を並べる。いいね・ブックマーク・メッセージ・画像だけの列も。スマートフォンではタブで切り替え）
- スレッド表示（親投稿のたどり、返信の並び順設定、返信の折りたたみ、先頭の投稿へ戻るボタン、作者の連投の通し読み）
- 検索（投稿・ユーザー、詳細検索）とトレンド
- 本文のハッシュタグのメニュー（このタグの投稿を検索・このタグで投稿・タグをコピー）
- コードのシンタックスハイライト、投稿者が付けたラベルの表示、キーボードショートカット

**投稿**

- 投稿・返信・引用（画像 10 枚まで・動画・GIF、ALT テキスト、投稿言語、300 文字のカウント）、スレッドを続けて書いて一度に投稿
- 1MB 以下の画像は再圧縮せずに送信（PNG の透過を保つ）、予約投稿、動画のダウンロード
- 返信できる人・引用の制限（Bluesky の「投稿の既定設定」を初期値に）
- 下書き（Bluesky のサーバに保存され、他の端末からも開ける）
- いいね・リポスト・ブックマーク、フィードごとにリポスト・引用を隠す、ホームの絞り込み（画像だけ・リンクだけ・たまに投稿する人だけ）、人ごとにリポストを隠す、スレッドの通知ミュート、プロフィールへの固定
- いいね・リポストしたユーザー、引用した投稿の一覧

**プロフィール・ユーザー**

- 認証バッジ、代名詞、Web サイト・リンク、ライブ配信中の表示
- 「フォロー中の○○さんがフォローしています」、新着投稿の通知の購読
- フォロー・ミュート・ブロック・通報、プロフィール編集
- フォロー用リンク・投稿用リンク（`/intent/follow?handle=…`・`/intent/compose?text=…`。`at-uri=at://…` を付けるとその投稿を引用）
- スターターパックの表示・まとめてフォロー・作成 / 編集
- リストの作成・管理、ミュート / ブロックリストの購読
- メディアタブのグリッド表示、自分用メモ（この端末だけに保存）

**メッセージ**

- DM・グループチャット（返信、リクエストの承認、リアクション、ミュート、受信設定、グループのメンバーと名前の管理）
- フォローしていない相手が送った画像・動画入りの投稿を隠し、ボタンで表示（設定でオフにできます）
- 利用には「ダイレクトメッセージへのアクセスを許可」したアプリパスワードが必要です

**通知・設定**

- 通知一覧 (種類のタブ、同じ投稿へのいいね・リポストのまとめ表示、フォロー中の人だけ) とブラウザ通知（種類ごとにオン / オフ）
- Bluesky 公式のモデレーション設定（成人向けコンテンツ・ラベル・ミュートワード）、ラベラーの購読と管理
- 期限付きミュート、弱いミュート（フィードだけ隠す）
- 複数アカウントの切り替え（アカウントごとの識別色）、投稿するアカウントの選択、別のアカウントでいいね・リポスト、全アカウントの通知をまとめて表示
- 表示言語（日本語・English・Español・Deutsch・Português (Brasil)・Français・한국어）、投稿ボタンの左右位置
- 表示の設定（同じ投稿のリポストをまとめる、ALT のない画像を隠す、いいね数などを隠す）
- Google Cloud Translation API による翻訳（任意、API キーが必要）
- 設定の同期（Bluesky のアカウントに保存して他の端末で読み込む、ファイルへの書き出し・読み込み）
- 基本機能以外はすべて設定でオン / オフを切り替え可能

## データの保存先

redocean は運営者のサーバを持たず、データは **Bluesky のサーバ** か **この端末のブラウザ** に保存します。

主なデータの保存先は次のとおりです。

| データ | 保存先 | 公開範囲 |
|---|---|---|
| 投稿・いいね・リポスト・フォロー・リスト・スターターパック・プロフィール (リンクを含む)・DM の受信設定・スターターパックから外す申請 | Bluesky (自分のアカウントのデータ) | 公開 |
| ブロック (期限付きを含む) | Bluesky (自分のアカウントのデータ) | 公開 (Bluesky の仕組み上) |
| ミュート (期限付きを含む)・スレッドの通知ミュート・ミュートワード・モデレーション設定・保存したフィード・フィードごとのリポスト / 引用の表示 | Bluesky (アカウントの非公開の設定) | 本人のみ |
| リポストを隠す人 | この端末 (`redocean-hidden-reposters`、アカウントごと) | 端末のみ (公開の同期・書き出しに含めない) |
| 下書き・ブックマーク | Bluesky のサーバ | 本人のみ (他の端末からも使える) |
| DM | Bluesky のチャットサービス | 会話の参加者のみ |
| 設定の同期 (オンにしたときのみ) | Bluesky (自分のアカウントの `org.forza7.redocean.settings`) | **公開** (API キーなど秘密は入れない) |
| 設定の同期 (「スペースに保存」をオンにしたとき。試験的) | Bluesky (自分だけのスペース `org.forza7.redocean.personal` の `org.forza7.redocean.settings`。上の公開のレコードにも保存し続ける) | スペースのほうは本人と許可したアプリのみ (暗号化ではない。スペースは公開ベータで、使えなくなることがある)。公開のレコードは**公開** |
| 端末のデータの同期 (「端末のデータの同期（スペース）」をオンにしたとき。試験的): ミュートしたドメイン・リポストを隠す人・自分用メモ・既読位置・期限付きミュート / ブロックの解除予定・弱いミュート・デッキの列 (検索のタブはアカウントごとではないため入れない) | Bluesky (そのアカウントの自分だけのスペース `org.forza7.redocean.personal` の `org.forza7.redocean.deviceData`。アカウントごとに、そのアカウントの分だけ)。端末にも残す。同期の状態 (ハッシュと日時だけ) はこの端末 (`redocean-device-sync`) | 本人と許可したアプリのみ (暗号化ではない。スペースは公開ベータで、使えなくなることがある)。公開のレコードには入れない。動画の音量・API キーは入れない |
| 非公開のブックマークのフォルダ・メモ (「非公開のブックマーク」をオンにしたとき。試験的) | Bluesky (自分だけのスペース `org.forza7.redocean.personal` の `org.forza7.redocean.bookmarkFolder`・`org.forza7.redocean.bookmark`)。ブラウザには保存しない (画面を開いている間だけメモリに持つ) | 本人と許可したアプリのみ (暗号化ではない。スペースは公開ベータで、使えなくなることがある)。ブックマーク自体は公式のブックマーク (上の「下書き・ブックマーク」) |
| 親しい友だちだけの投稿 (「親しい友だち」をオンにしたとき。試験的): 投稿 (テキスト・日時・言語)・メンバー表 | Bluesky (自分の PDS のメンバー制のスペース `org.forza7.redocean.circle` (skey `friends`) の `org.forza7.redocean.circlePost`。メンバー表もそのスペース) | 自分が追加したメンバー (読むだけ) と、サーバーの運営者・許可したアプリ (暗号化ではない。メンバー表は公開しない。redocean 独自の形式で、公式アプリには見えない。スペースは公開ベータで、使えなくなることがある) |
| グループ (「共同で作るリスト・招待制の掲示板」をオンにしたとき。試験的): 名前・説明・種類・メンバー表 / 掲示板の書き込み・リストに足したアカウント | 名前などとメンバー表は持ち主の PDS のメンバー制のスペース `org.forza7.redocean.group` の `org.forza7.redocean.groupInfo`。書き込み (`groupNote`)・リストの項目 (`groupListItem`) は、書いた人それぞれの PDS の同じスペース | グループのメンバー (読む・書く) と、サーバーの運営者・許可したアプリ (暗号化ではない。メンバー表は公開しない。redocean 独自の形式。スペースは公開ベータで、使えなくなることがある) |
| 参加した親しい友だち・グループ (招待のリンクから参加したもの) | Bluesky (自分だけのスペース `org.forza7.redocean.personal` の `org.forza7.redocean.joinedSpace`。参照・参加した日時・グループの名前) | 本人と許可したアプリのみ (暗号化ではない)。読むための credential と鍵はメモリだけ (保存しない) |
| ログイン中のアカウント (DID・ハンドル) とトークン | この端末 (`redocean-accounts`。OAuth のトークンは IndexedDB) | 端末のみ |
| アプリの設定 (表示・機能のオン / オフ・言語など) | この端末 (`redocean-settings`) | 端末のみ |
| 翻訳の API キー (設定した場合) | この端末 (`redocean-settings`) | 端末のみ (同期・書き出しに含めない) |
| 期限付きミュート・ブロックの解除予定 | この端末 (`redocean-settings`) | 端末のみ |
| 弱いミュート・ミュートしたドメイン・自分用メモ・検索のタブ・デッキの列・動画の音量 | この端末 (`redocean-settings`) | 端末のみ |
| 既読位置 | この端末 (`redocean-read-markers`) | 端末のみ |
| 予約投稿 | この端末 (`redocean-scheduled-posts`)。アプリ版は通知の予約 (時刻と決まった文言のみ) も Android に登録 | 端末のみ |
| (Android アプリ版) 上の「この端末」のデータすべて | アプリのデータ (ブラウザ版とは別) | 端末のみ (Android のバックアップ・端末間の移行に含めない。アンインストールで消える) |

「この端末のみ」のデータは、ほかの端末や公式アプリには引き継がれず、ブラウザのサイトデータを消すと消えます。特に次の点に注意してください。

- **期限付きミュート・ブロック**: ミュート・ブロック自体は Bluesky に登録されますが、解除の予定はこの端末だけにあります。期限が来たときの解除は、その端末でそのアカウントを使って redocean を開いている間 (閉じていた場合は次に開いたとき。複数のアカウントでは、そのアカウントに切り替えたとき) に行われます。別の端末や公式アプリでは自動で解除されず、サイトデータを消すと無期限のままになります。
- **予約投稿**: 予約した端末で redocean を開いている間に投稿されます。ブラウザ版とアプリ版の予約は別々です。
  - Android アプリ版は、通知を許可していれば、予約した時刻に通知でお知らせします (アプリを終了していても届きます。省電力の状態によっては大きく遅れることがあります)。通知を押してアプリを開くと投稿します。通知に投稿の内容は入れません。
- 公開される「設定の同期」に、端末だけのデータ (既読位置・メモ・検索のタブ・解除予定など) は入れていません。「端末のデータの同期（スペース）」をオンにしたときだけ、自分だけのスペースに保存します。

Bluesky 以外に送るもの:

- **翻訳** (API キーを設定して使った場合): 投稿の本文を Google Cloud Translation に送ります (あなたの API キーを使います)。
- **アクセス解析**: Google Analytics にページの閲覧状況を送ります。ハンドル・投稿の URI・検索語は含めません。Android アプリ版は送りません (コードと CSP で止めています)。
- **動画の投稿**: 動画は Bluesky の動画サービス (video.bsky.app) に送ります。
- **年齢確認**: 状態の確認・開始のときに、選んだ国・地域とメールアドレスを Bluesky に送ります (保存はしません)。

## 使い方

1. https://redocean.forza7.org/ を開きます。
2. 「Bluesky でログイン」にハンドル（例: `alice.bsky.social`）を入れ、Bluesky の画面で許可します（おすすめ。redocean にパスワードを入力しません）。
3. アプリパスワードでもログインできます。Bluesky の設定画面で[アプリパスワード](https://bsky.app/settings/app-passwords)を作成し、
   ハンドルとアプリパスワードを入力します（DM を使う場合は「ダイレクトメッセージへのアクセスを許可」をオンにして作成）。
   独自サーバ（PDS）のアカウントは、ハンドルから自動で接続先を判定します（「詳細設定」で指定も可）。
4. ほかのアカウントを追加する場合は、右上のアイコン →「アカウントを追加」から行えます。

## 開発

Node.js 24 以上が必要です (Capacitor 9 の条件。#241)。

```sh
npm ci
cp .env.example .env   # 必要に応じて値を設定
npm run dev            # 開発サーバ (http://localhost:5173)
npm run lint           # ESLint + Stylelint
npm run format         # Prettier で書式を整える (format:check で確認のみ)
npm run typecheck      # vue-tsc による型チェック (strict)
npm test               # Vitest
npm run build          # 型チェック後、dist/ に本番ビルドを出力
npm run preview        # ビルド結果の確認
npm run check          # CI と同じチェック (文書・lint・書式・テスト・型チェック・ビルド) をまとめて実行
                       # (コミットのときは、npm ci で有効になるフックが自動で動かす)
npm run e2e            # モック PDS の E2E (先にビルドし、vite preview を 127.0.0.1:4173 で起動)
```

### Android アプリ版

ブラウザ版と同じソースから、[Capacitor](https://capacitorjs.com/) で Android アプリを作ります。ブラウザ版のビルド (`dist/`) とデプロイには影響しません。

```sh
npm run build:android   # 型チェック → dist-android/ にビルド → android/ に取り込む (Service Worker は使わない)
cd android && ./gradlew assembleRelease # 署名前のリリース用 APK (デバッグ不可。Android SDK と JDK 21 が必要。assembleDebug はデバッグ用)
```

- ふだんの APK と AAB は GitLab で作ります。GitHub の `.github/workflows/android.yml` は予備で、手動 (workflow_dispatch) でだけ動きます。main で動かすと、署名した `redocean-<版>.apk`・`redocean-<版>.aab` を、ワークフローの実行ページの「Artifacts」に置きます (zip ではなくそのまま)。
  - 版は `package.json` の version に、時刻から決めた番号 (2026-12-01 0:00 UTC からの 5 分ごとの数) を付けたもの (例: `0.2.0.8200`)。GitLab と GitHub のどちらで作っても増えます (同じ 5 分の間は同じ番号)。アプリの versionName と「redocean について」の画面にも同じ版が出ます。versionCode はこの番号です。
  - 署名の鍵はリポジトリに置きません。GitLab と GitHub で同じ鍵を使い、Google Play のアプリ署名鍵も同じ鍵にします。2026-12-29 に鍵を作り直したので、`v0.2.0.127` までの版を入れている場合は一度削除してから入れてください。
- GitHub の main で動かしたときは、署名した APK と AAB を [GitHub のリリース](https://github.com/forza7taka/redocean/releases) にプレリリース (`v<版>`) として出します。予備のビルドを動かしたときだけ更新されます。
  - 容量を使いすぎないよう、自動で作ったプレリリースは新しいものから 5 件だけ残し、古いものはタグごと消します。Actions の成果物の APK は 7 日で消えます。
- APK・AAB の配布先は、GitLab・GitHub のリリース・Google Play (公開の準備中) の 3 つです。
- 署名のしくみと鍵の扱いは [android/signing/README.md](android/signing/README.md)。
- ログインは「Bluesky でログイン」(OAuth) とアプリパスワードの両方が使えます。OAuth は外部のブラウザで Bluesky にログインして許可し、`org.forza7.redocean:/callback` でアプリに戻ります (client_id は `public/client-metadata-android.json`)。
- 通知は Android の通知で知らせます。アプリを開いている間 (またはバックグラウンドで動いている間) に確認した新しい通知だけで、アプリを終了しているときは届きません。

### iPhone・iPad アプリ版

Android 版と同じソースから、Capacitor で作ります (公開の準備中)。iPad でも画面いっぱいに表示します。

```sh
npm run build:ios       # 型チェック → dist-ios/ にビルド → ios/ に取り込む (アプリのビルドには macOS と Xcode が必要)
```

ストアへの提出 (`vX.Y.Z` のタグで Google Play の内部テストと TestFlight、本番は手動) の手順と、登録する鍵の一覧は [docs/store-release.md](docs/store-release.md)。

### 環境変数

| 変数                                                                        | 用途                                                           |
| --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `VITE_GA_TRACKING_ID`                                                       | Google Analytics 4 の測定 ID（未設定なら読み込まない）         |

### デプロイ

開発の元のリポジトリは GitLab（非公開のネットワーク内）で、GitHub には `main` を同期しています。
GitHub の `main` に同期されると、GitHub Actions（`.github/workflows/static.yml`）が
lint・書式チェック・テスト・ビルドを行い、GitHub Pages に公開します。
同期のあとと GitHub の PR では、`.github/workflows/e2e.yml` がチェックとモック PDS の E2E を実行します。

- リポジトリの Settings → Pages で、公開元（Source）を **GitHub Actions** にしてください。
- 環境変数は同名のリポジトリシークレット（`GA_TRACKING_ID`）から渡します。
- OAuth の client_id は `https://redocean.forza7.org/client-metadata.json`（`public/client-metadata.json`）です。
  公開 URL を変える場合は、このファイルと `src/lib/oauth-env.ts` を合わせて変更してください。

### 構成

| 技術                                                                                                       | 用途                                       |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| [TypeScript](https://www.typescriptlang.org/)（strict）                                                    | 言語                                       |
| [Vite](https://vite.dev/) / [vite-plugin-pwa](https://vite-pwa-org.netlify.app/)                           | ビルド・PWA                                |
| [Vue 3](https://vuejs.org/) / [vue-router](https://router.vuejs.org/) / [Pinia](https://pinia.vuejs.org/) | UI・ルーティング・状態管理                 |
| [Vuetify 4](https://vuetifyjs.com/)                                                                        | UI コンポーネント（DADS のテーマを適用）   |
| [@atproto/api](https://github.com/bluesky-social/atproto/tree/main/packages/api)                           | Bluesky API・RichText・モデレーション判定  |
| [@digital-go-jp/design-tokens](https://github.com/digital-go-jp/design-tokens)                             | DADS のデザイントークン                    |
| [Vitest](https://vitest.dev/) / ESLint / Stylelint / Prettier                                              | テスト・静的解析・書式                     |

```
src/
  views/        画面 (ルートごと)
  components/   部品 (common / post / chat / layout)
  lib/          Bluesky 連携・フィード取得・モデレーション・投稿の制限・下書きなどのロジック
  stores/       Pinia ストア (accounts / settings / bsky)
  styles/       共通スタイルと DADS 用の上書き (配色は styles/dads.css と plugins/vuetify.ts)
  lang/         表示文言 (言語ごとのファイル。ja.ts が基準、一覧は locales.ts)
  types.ts      共通の型定義
public/
  logo.svg      ロゴ (アイコン類はここから生成)
tests/          ユニットテスト
e2e/            モック PDS の E2E (Playwright + axe-core)
docs/
  todo.md       TODO (通し番号で管理)
  minutes/      議事録 (議題ごとに 1 ファイル)
  claude/       Claude 向けの方針・仕様 (CLAUDE.md から参照)
.claude/        Claude のスキル・エージェント (作業の流れ)
```

### デザイン

- レイアウト・文字・フォーカス表示・コントラストは DADS に従います（本文 Noto Sans JP 16px / 行間 1.7）。
- 配色: ヘッダーは「夕焼けの海」（`#CE0000` → `#6C0030` → `#000060`）、キーカラーは深紅 `#A90000`、
  リンクは紺 `#00118F`（赤いエラー表示と区別しやすくするため）。
- ロゴは「夕焼けの海に沈む太陽」（`public/logo.svg`）。

### 作業の記録

TODO は [docs/todo.md](./docs/todo.md)、経緯と判断は [docs/minutes/](./docs/minutes/README.md)（議題ごとの議事録）にまとめています。

## セキュリティ

- ログインは Bluesky の **OAuth**（おすすめ）または**アプリパスワード**で行います。パスワードは保存せず、
  OAuth のトークンと鍵は IndexedDB に、アプリパスワードの場合は
  Bluesky が発行するセッショントークンのみをブラウザの localStorage に保存します。
  旧バージョン（0.1.x）が保存していたパスワードは起動時に削除されます。
- 本番ビルドには Content-Security-Policy を設定しています。インラインスクリプトは使用できません。
- アクセス解析にはハンドル・投稿 URI・検索語などを含む URL を送りません。
- 設定の同期は、あなたの Bluesky アカウントに `org.forza7.redocean.settings` レコードとして保存します（運営者のサーバは使いません）。
  Bluesky のデータは公開されるため、翻訳の API キーなど秘密にすべき情報は保存しません。
- 脆弱性の報告は GitHub の Security Advisories からお願いします。

## ライセンス

MIT License。詳細は [LICENSE](./LICENSE) を参照してください。
