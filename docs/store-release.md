# ストアへの提出

`vX.Y.Z` のタグを GitLab に付けると、Android 版は GitLab CI から Google Play の内部テストへ、iOS 版は GitHub に同期されたあと GitHub Actions から TestFlight へ出ます (TODO #270、議事録 72)。本番への公開は、どちらも手で動かしたときだけです。

| きっかけ | 起きること | 定義 |
|---|---|---|
| 文書以外の `main` への push | 今までどおり、GitLab で APK・AAB を作る (`vX.Y.Z.番号` のタグ) | このリポジトリの外 (GitLab の今の仕組み) |
| `vX.Y.Z` のタグ | Android 版を Google Play の**内部テスト**へ | `.gitlab-ci.yml`、`.gitlab/ci/store-release.yml` |
| 同じタグが GitHub に同期 | iOS 版を **TestFlight** へ | `.github/workflows/ios.yml` |
| GitLab で `play:production` を手で動かす | 内部テストの版を Google Play の本番へ | `.gitlab/ci/store-release.yml` |
| GitHub で「iOS (App Store)」を手で動かし、承認する | TestFlight の版を App Store の審査へ (通っても自動では公開しない) | `.github/workflows/ios-appstore.yml` |

ストアに送る処理は fastlane (`fastlane/Fastfile`)。版は `Gemfile.lock` で固定しています。

## 版

- 利用者に見える版 (versionName・CFBundleShortVersionString) は、タグの `X.Y.Z`。`package.json` の version は見ない。
- 番号 (versionCode・CFBundleVersion) は、2026-12-01 0:00 (UTC) からの 5 分ごとの数。今までの Android の版と同じ決め方なので、必ず増える。
- 一度ストアに出した版は使い回せない。直したら、次の版のタグを付ける。

## 出し方

1. `main` に入っていて、GitHub に同期されていることを確かめる。
2. `main` のコミットにタグを付けて、GitLab にだけ送る: `git tag v0.3.0 origin/main && git push origin v0.3.0`
   - `main` にないコミットのタグ、保護されていないタグでは、途中で止まる。
   - 一度に送るタグは 1 つにする (GitHub Actions は、4 つ以上のタグを一度に受け取ると動かない)。
3. GitLab のパイプラインと、GitHub の Actions → iOS を見る。iOS の実行の Summary に、版と番号が出る。
4. 内部テストと TestFlight で、実機で確かめる。
5. 本番に出すとき
   - Android: GitLab のパイプラインで `play:production` を動かす。
   - iOS: App Store Connect で新しい版を作り、「このバージョンの新機能」とスクリーンショットを入れ、公開方法で**「このバージョンを手動でリリースする」を選ぶ** (選んでいないと提出を止める)。GitHub の Actions → iOS (App Store) → Run workflow で、`main` を選び、版と番号を入れて動かし、承認する。審査を通ったら App Store Connect で「リリース」を押す。

タグを付ける前に iOS のビルドだけ試すときは、Actions → iOS → Run workflow。鍵を使わず、シミュレーターで起動して画面を撮ります。

## 登録する鍵

値は、チャット・Issue・MR・リポジトリに書かない。画面で直接登録します。

### GitLab (Settings → CI/CD → Variables)

先に、**今のビルドで使っている鍵 (グループの変数も) の Environment scope を確かめます。** `*` のままなら、今の署名ジョブの environment だけに絞ってください。Protected tags に `v*` を足すと、Protected の変数は `vX.Y.Z` のパイプラインにも渡るようになり、`*` のままでは npm・Gradle を動かすジョブに鍵が渡ります。絞れないうちは `v*` を保護しないでください (その間、提出は途中で止まります)。

どれも「Protected」にし、値を出さない設定 (Masked。File 型などでできないものは除く) にして、Environment scope を必ず絞ります (`*` のままだと、npm・Gradle を動かすジョブに渡るので、`play:build` がわざと失敗します)。

| 変数 | 型 | Environment scope | 中身 |
|---|---|---|---|
| `ANDROID_UPLOAD_KEYSTORE_BASE64` | Variable | `play-signing` | 今の署名鍵 (`.jks`) を base64 にしたもの |
| `ANDROID_UPLOAD_KEYSTORE_PASSWORD` | Variable | `play-signing` | そのパスワード |
| `ANDROID_UPLOAD_KEY_ALIAS` | Variable | `play-signing` | 鍵の名前 |
| `ANDROID_UPLOAD_KEY_PASSWORD` | Variable | `play-signing` | 鍵のパスワード |
| `PLAY_SERVICE_ACCOUNT_JSON` | **File** | `play-internal` と `play-production` に 1 つずつ | Google Play のサービスアカウントの JSON。**2 つは別のサービスアカウントにする** (下の「Google Play」4) |
| `PLAY_RELEASE_STATUS` | Variable | `play-internal` | ふだんは作らない。アプリが一度も公開されておらず「draft だけ」と断られたときに `draft` |

`play:build` の検査が見つけられるのは、上の表の名前の鍵だけです。鍵そのものの扱いは GitLab の `forza7/signing` の README が正です。

### GitHub (Settings → Environments)

| Environment | 制限 | シークレット |
|---|---|---|
| `ios-release` | Deployment branches and tags を「タグ `v*.*.*`」だけにする | `IOS_DISTRIBUTION_P12_BASE64`、`IOS_DISTRIBUTION_P12_PASSWORD`、`IOS_PROVISIONING_PROFILE_BASE64`、`ASC_KEY_ID`、`ASC_ISSUER_ID`、`ASC_KEY_P8_BASE64` |
| `app-store` | 「ブランチ `main`」だけ + **Required reviewers に自分** | `ASC_KEY_ID`、`ASC_ISSUER_ID`、`ASC_KEY_P8_BASE64` |

- リポジトリ全体のシークレットには置かない (どのブランチのジョブからも読めるため)。
- base64 は改行があってもよい。例: `base64 -w0 dist.p12 > dist.p12.b64` (Mac は `base64 -i dist.p12 -o dist.p12.b64`)。登録したら消す。

## ストア側の準備 (最初の 1 回)

### Google Play

1. Play Console にアプリ (`jp.forza7.app.redocean`) があり、アプリ署名鍵とアップロード用の鍵が今の署名鍵であることを確かめる ([play-store/checklist.md](./play-store/checklist.md))。
2. **最初の AAB は、Play Console の画面から内部テストに手で上げる** (一度も上げていないアプリには API から出せない)。
3. Google Cloud でプロジェクトを作り、Google Play Android Developer API を有効にして、サービスアカウントを 2 つ (内部テスト用・本番用) と、それぞれの JSON の鍵を作る (Cloud 側の役割は付けない)。
4. Play Console の「ユーザーと権限」で 2 つを招待し、redocean だけに許可する。内部テスト用は「アプリ情報の閲覧」「テスト版トラックへのリリース」、本番用はそれに「製品版へのリリース」を足す (自動で動くジョブの鍵では、本番に出せないようにするため)。
5. 内部テストのテスターを登録する。
6. 本番に出す前に、掲載情報・データ セーフティ・コンテンツのレーティングなどを終える。個人の開発者アカウントでは、製品版の前にクローズドテストが要ることがある (Play Console の表示に従う)。

### Apple

1. Apple Developer Program に登録し、契約に同意する。
2. Identifiers で App ID `jp.forza7.app.redocean` を作る (追加の機能は不要)。
3. Apple Distribution の証明書を作り、`.p12` に書き出す (パスワードを付ける)。Mac なら「キーチェーンアクセス」で作る。Linux の OpenSSL 3 で書き出すときは、`openssl pkcs12 -export` に `-legacy` を付ける (付けないと macOS で読めないことがある)。
4. その証明書で、App Store 用 (App Store Connect) のプロビジョニングプロファイルを作る。証明書とプロファイルは 1 年で切れるので、作り直して登録し直す。
5. App Store Connect でアプリを作る (Bundle ID は上と同じ)。
6. ユーザとアクセス → 統合 → App Store Connect API で、チームキーを「App Manager」で作る。`.p8` は一度しかダウンロードできない。
7. TestFlight の内部グループを作り、「自動配信」をオンにして自分を入れる。
8. 本番に出す前に、App のプライバシー・年齢制限・スクリーンショット・説明・サポート URL・審査用のログイン情報 (アプリパスワード) を入れる。

### GitLab と GitHub

1. GitLab の Protected tags に `v*` を足す。**先に**、今のビルドで `vX.Y.Z.番号` のタグを付けているトークンやユーザーが「Allowed to create」に入ることを確かめる (入らないと今の仕組みが止まる)。
2. GitLab の CI/CD の設定で「CI/CD configuration file」を別の場所にしている場合、このリポジトリの `.gitlab-ci.yml` は読まれない。その定義から `include` する:

   ```yaml
   include:
     - project: forza7/redocean
       ref: main
       file: .gitlab/ci/store-release.yml
   ```

   - include する側の `stages` に `build`・`test`・`deploy` が要る。ないと設定全体がエラーになり、ふだんのビルドも止まる。`workflow: rules` があるときは、`vX.Y.Z` のタグを通すこと。**保存する前に、GitLab の CI Lint (Pipeline editor の Validate) で確かめる。**

   今の定義が、`vX.Y.Z` のタグでふだんのビルドを重ねて動かさないことも確かめる。
3. Runner は Docker (または Kubernetes) で動くものを使う。インターネット (npm・Google・RubyGems・Docker Hub) に出られること。
4. ミラーで `vX.Y.Z` のタグも GitHub に送られることを、最初のタグで確かめる。

## 鍵の守り方

- npm・Gradle・Xcode のビルドを動かすジョブには鍵を渡さない。署名のジョブはチェックアウトせず、`jarsigner`・`codesign` だけを使う。ストアへ送るジョブは fastlane だけを動かす。
- 鍵は一時ファイル (umask 077) に置き、終わったら必ず消す。パスワードは、渡し方のない macOS の `security` を除き、コマンドラインに出さない。
- 署名した証明書の照合はしない (今までの手順と同じ。議事録 61)。署名前であること・デバッグ不可であること・iOS では App Store 用のプロファイルで Bundle ID が合うことは確かめる。
- `v*` のタグを付けられる人は、ストアの内部テストに出せる。GitLab でタグを付けられる人を絞る。
