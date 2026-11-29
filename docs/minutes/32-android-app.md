# Android アプリ版 (Capacitor) (TODO #136〜#138)

- 日付: 2026-11-29
- 議題番号: 32

**要望**
- Vue のソースから Android アプリを作りたい。PWA (と、PWA をもとにする TWA) は使わない。
- ブラウザ版も残したまま、同じソースから作る。

**検討した方法**
- **Capacitor (採用)**: ビルドした web の資産を Android の WebView に入れる。いまの Vue・Vuetify・Pinia をそのまま使え、ブラウザ版との差が最も小さい。
- Tauri 2: 考え方は同じだが、Rust の環境が要り、Android 向けの情報が少ない。
- React Native・Flutter: 画面を作り直すことになるため見送り。

**対応 (#136)**
- Capacitor 8.6.2 (`@capacitor/core`・`@capacitor/android`・`@capacitor/cli`) を追加。公開から 2 週間以上たった版に固定した。`npm run audit` は既知の除外 (zod) のみ。
- `npm run build:android`: 型チェック → `vite build --mode android` (`dist-android/` に出力) → `cap sync android`。
  - ブラウザ版のビルド (`dist/`) と GitHub Pages へのデプロイは変えていない。
  - アプリ版では Service Worker を使わない (古いファイルが残って更新が反映されなくなるため)。
- Android プロジェクト (`android/`) を追加。アプリ ID は `org.forza7.redocean`。
  - バックアップを無効にした (`allowBackup="false"`、クラウドへのバックアップと端末間の移行も対象外)。ログインのトークンを含むため。
  - http:// の読み込みを許さない (`allowMixedContent: false`)。
  - アイコン (通常・丸形・アダプティブ) と起動画面を redocean のロゴにした。
- ログインはアプリパスワードのみ。WebView のオリジンは `https://localhost` なので、OAuth のボタンは出ない (既存の判定のまま。テストを追加)。
- アクセス解析: アプリ版は Google Analytics に送らない。測定 ID が手元の .env にあっても使わず (`analyticsIdFor`)、CSP でも読み込み先を許可しない。プライバシーポリシー (ja / en) にもアプリ版の扱いを足した。
- CI: `.github/workflows/android.yml` で PR と main へのプッシュのたびにデバッグ用 APK を作り、成果物 `redocean-debug-apk` に 14 日間置く (#143 で `redocean-<版>.apk` に変更)。
- README (Android アプリ版・データの保存先)、CLAUDE.md (コマンド)、02 章 (決まりごと) を更新。
- 設定での切り替え: 機能ではなく配布の形なので、`settings.features` には入れない。

**セキュリティレビュー (reviewer エージェント) の指摘と対応**
- 中: 手元でビルドすると .env の測定 ID で GA が入る → コードと CSP で止めた (上記)。
- 中: 署名鍵のファイルが android/.gitignore で除外されていない → `*.jks`・`*.keystore`・`keystore.properties`・`google-services.json` を除外。
- 低: デバッグ用 APK はデバッグ可能 (USB デバッグでログイン情報を取り出せる) → README とワークフローに「動作確認用で、普段使いには入れない」と明記。配る段階でリリース用のビルドにする。
- 低: Gradle wrapper の検証がない → CI に `gradle/actions/wrapper-validation` を追加し、`distributionSha256Sum` を指定。
- 低: FileProvider の範囲が外部ストレージ全体 → キャッシュの `share/` だけにした。
- 低: アプリ内のプライバシーポリシーがアプリ版に触れていない → ja / en に追記。
- 低: 安全な設定の前提をテストで固定していない → `server.url`・`cleartext`・`allowNavigation` がないこと、exported が MainActivity だけであることをテストに追加。

**確認できたこと**
- このコンテナで Android SDK (platform 36・build-tools 36) を入れ、`./gradlew assembleDebug` でデバッグ用 APK (約 13 MB) を作れた。
- アプリ用のビルド (`dist-android/`) をモック PDS の E2E (PC・スマートフォン幅の全画面) で動かし、すべて OK。Service Worker が登録されないことも確認した。
- `npm run check` が通る。

**Robolectric による確認 (ユーザーの提案)**
- エミュレータなしで Android 側を確かめるため、Robolectric 4.18.1 のテスト (`android/app/src/test/`) を追加し、CI でも実行する。
- 確かめること (6 件、すべて通過):
  - MainActivity が起動し、同梱の画面を `https://localhost` から読み込む
  - `server.url`・`allowNavigation` がなく、http の読み込み (mixed content) を許さない
  - アプリ内の画面 (`https://localhost/...`) への移動はアプリの中で開く
  - 外部のリンク (bsky.app・ほかのサイト・http) は外部のアプリ (ブラウザ) で開き、アプリ内には読み込まない。`target="_blank"` も同じ処理を通る (Capacitor は複数ウィンドウを使わないため)
  - `http://localhost` もアプリ内には読み込まない
  - バックアップを許さない
- Robolectric にない `ServiceWorkerController` はテスト用の代役を作った。WebView の描画と JavaScript の実行は確かめられない。
- 作業中に Maven Central から 429 (リクエストが多すぎる) が返り、間をあけて再試行した。

**確認できていないこと・制限**
- 実機・エミュレータでの動作 (このコンテナにはエミュレータを動かす仕組みがない)。特に次の点:
  - ステータスバー・ナビゲーションバーと画面が重ならないか (Capacitor 8 の既定の処理に任せている)
  - 外部リンクが実際に外部ブラウザで開くか (振り分けの処理は Robolectric で確認済み)
  - 戻るボタン、画像の保存・共有、動画の再生
- Google Play への公開 (デベロッパー登録と署名鍵が必要。署名鍵は秘密情報なのでリポジトリに入れない)。

**残り**
- #137 アプリ版の OAuth ログイン: 外部ブラウザでログインし、ディープリンクでアプリに戻す。ネイティブ用の client-metadata (`application_type: "native"`、戻り先 `org.forza7.redocean:/callback`) を別に用意する。
- #138 アプリ版の通知: Android の通知の仕組みを使う。

**iPhone 版の検討 (2026-11-29、TODO #142)**
- Capacitor の iOS で、同じソースから作れる。OAuth (外部のブラウザで認可して戻る)・アプリへの戻り・通知のプラグインは iOS にも対応している。
- 制約:
  - ビルドには Mac と Xcode が必要。このコンテナ (Linux) ではビルドできない。GitHub Actions の macOS 環境なら、ビルドとシミュレータのテストはできる。実機の確認はユーザーの Mac と iPhone が必要。
  - 配布には Apple Developer Program (年 99 ドル) と App Store の審査が要る。Web をアプリにしただけのものは「機能が少ない」として断られることがある。登録しなくても Xcode で自分の iPhone に入れられるが、7 日ごとに入れ直しが要る。
  - 署名の証明書はユーザーの Apple アカウントで作成・保管する (リポジトリに入れない)。
  - iOS はアプリが裏に回るとすぐ止めるため、通知はアプリを開いている間に限られる。
- 結論: ユーザーの判断で、いまは TODO に入れるだけにする。Apple Developer に登録するか決まってから進める。

**APK の名前と版 (2026-11-29、TODO #143)**
- 要望: 成果物を zip ではなく APK のまま置く。ファイル名から debug を外し、GitHub に連動した版を入れる。
- 対応:
  - upload-artifact の `archive: false` で、APK をそのまま置く (ファイル名がそのまま成果物の名前になる)。
  - 版は `package.json` の version に GitHub Actions の実行番号を付ける (例: `0.2.0.57`)。ファイル名 `redocean-0.2.0.57.apk`、アプリの versionName、「redocean について」の画面に同じ版が出る。versionCode は実行番号 (更新のたびに増え、上書きインストールできる向きになる)。
  - 手元のビルドは `package.json` の version と versionCode 1。
  - `package.json` の version は x.y.z の形だけ受け付け、それ以外 (改行など) ではビルドを止める (GITHUB_ENV に別の値を書き込ませないため)。
- 確認: 手元で版を与えてビルドし、APK の versionName `0.2.0.7`・versionCode 7 と、about 画面の `v0.2.0.7` を確かめた。版を与えないときは `0.2.0`・1。
- レビュー (低): 成果物が見つからないときに失敗させる (`if-no-files-found: error`)。versionCode は実行番号なので、ワークフローを作り直すと 1 に戻り、PR と main で同じ番号の列を使う。デバッグ用 APK では影響がないが、リリース用のビルドを作るとき (#141) に付け方を決め直す。
- 注意: デバッグ用 APK は CI の実行ごとに署名鍵が変わるため、版が上がっても上書きインストールはできない (いったん削除してから入れる)。リリース用の署名鍵ができれば上書きできる (TODO #141 と同じ前提)。

**GitHub のリリースに出す (2026-11-29、TODO #144)**
- 要望: APK をリリースに出したい。
- ユーザーの判断: 署名は当面デバッグ用のまま (リリース用の鍵は作らない)。リリースは main に入るたびに作る。
- 対応:
  - `android.yml` に `release` ジョブを足した。main へのプッシュのときだけ、`apk` ジョブの成果物 (`redocean-<版>.apk`) を受け取り、タグ `v<版>` のプレリリースに付ける。
  - リリースの説明に「動作確認用のデバッグ版。普段使いには入れない」「USB デバッグでログイン情報を取り出せる」「上書きで更新できない」を書く。
  - 書き込み権限 (`contents: write`) はこのジョブだけに与える。このジョブはチェックアウトせず、リポジトリのコード (npm・Gradle) を動かさない。PR では動かない。
  - 同じ実行の再実行では、既存のリリースの APK を差し替える。
- 注意: 公開リポジトリなので、リリースの APK は誰でもダウンロードできる。普段使いに配るときは、リリース用の署名鍵を作り (TODO #141 と同じ前提)、プレリリースではなく正式なリリースにする。
- レビュー (高・中なし、低 5 件。すべて対応):
  - ワークフローを作り直して版が重なると、古いリリースの APK を別のコミットの物で上書きしうる → 差し替えるのはタグが同じコミットを指すとき (再実行) だけにし、違えば止める。
  - 書き込み権限のジョブのアクションをタグで参照し、トークンをジョブ全体に渡していた → download-artifact をコミットで固定し、トークンはリリースを作るステップだけに渡す。
  - main で続けて入ると前の実行が取り消され、その版のリリースが出ない → 取り消すのは PR のときだけにした。
  - 説明文に「削除するとログイン状態と端末のデータが消える」「自動更新はない」「提供元不明のアプリの許可が要る」と APK の SHA-256 を足した。
  - テスト (e2e.yml・security.yml) の結果を待たずにリリースする → 動作確認用のプレリリースなので許容する (Robolectric のテストは同じジョブで通っている)。
- 確認: リリースの手順は、`gh` を差し替えたうえで手元で動かし、作成のコマンドと説明文を確かめた。実際のリリースの作成は、このPR のマージ後に main で確かめる。

**古いリリース・成果物を消す (2026-11-29、TODO #145)**
- 要望: 容量を使い切る前に、消せるものは消す。
- 対応:
  - release ジョブの最後で、このワークフローが自動で作ったプレリリース (作成者が github-actions[bot] で、タグが `v<x.y.z.実行番号>` の形のもの。下書きは除く) を新しいものから 5 件だけ残し、古いものはタグごと消す (`gh release delete --cleanup-tag`)。手で作った正式なリリースや、ほかの形のタグには触れない。
  - Actions の成果物 (APK) の保存期間を 14 日から 7 日にした。main の APK はリリースに残るため。
- レビュー (高なし、中 1・低 4):
  - 中: 一覧の取得に失敗してもステップが成功のまま終わる (pipefail がない) → `shell: bash` にし、いったん変数に受けてから消す。
  - 低: 同じ形のタグを付けた手作りのプレリリースも消える → このワークフロー (github-actions[bot]) が作ったものに限る。
  - 低: `created_at` はコミットの日時 → 公開した日時 (`published_at`) で並べる。
  - 低: 下書きのリリース → 対象外にする。1 件の削除に失敗しても警告にして続ける。
  - 低: 100 件より後ろは見ない → 対象外のリリースが 100 件を超えたときだけの問題なので、そのままにする。
- 確認: 残す・消すを選ぶ条件 (jq) を、自動のプレリリース 8 件・正式なリリース・形の違うタグを並べた例で動かし、古い 3 件だけが選ばれることを確かめた。
