# ストアへの提出

**まだ `vX.Y.Z` のタグを付けないでください (#272)。** 鍵の登録と、Protected tags に `v*` を足す準備が終わっていません。今付けると、Android は途中で止まり、同じタグで iOS の提出だけが動きます。

`vX.Y.Z` のタグを GitLab に付けると、Android 版は GitLab CI から Google Play の内部テストへ、iOS 版は GitHub に同期されたあと GitHub Actions から TestFlight へ出ます (TODO #270、議事録 72)。本番への公開は、どちらも手で動かしたときだけです。

| きっかけ | 起きること | 定義 |
|---|---|---|
| 文書以外の `main` への push | 今までどおり、GitLab で APK・AAB を作る (`vX.Y.Z.番号` のタグ) | このリポジトリの外 (GitLab の今の仕組み) |
| `vX.Y.Z` のタグ | Android 版を Google Play の**内部テスト**へ | 共通の CI の `store-aab`・`play-internal` |
| 同じタグが GitHub に同期 | iOS 版を **TestFlight** へ | `.github/workflows/ios.yml` |
| GitLab で `play-production` を手で動かす | 内部テストの版を Google Play の本番へ | 共通の CI の `play-production` |
| GitHub で「iOS (App Store)」を手で動かし、承認する | TestFlight の版を App Store の審査へ (通っても自動では公開しない) | `.github/workflows/ios-appstore.yml` |

Android の提出の定義は、ふだんのビルドと同じ共通の CI (このリポジトリの外) にあります。このリポジトリには置きません。署名前の AAB は、ふだんのビルドと同じく `.github/workflows/android.yml` の段を使って作ります。

ストアに送る処理は fastlane (`fastlane/Fastfile`)。版は `Gemfile.lock` で固定しています。

## 版

- 利用者に見える版 (versionName・CFBundleShortVersionString) は、タグの `X.Y.Z`。`package.json` の version は見ない。
- 番号 (versionCode・CFBundleVersion) は、2026-12-01 0:00 (UTC) からの 5 分ごとの数。今までの Android の版と同じ決め方なので、必ず増える。
- 一度ストアに出した版は使い回せない。直したら、次の版のタグを付ける。

## 出し方

(準備 (#272) が終わってから)

1. `main` に入っていて、GitHub に同期され、`npm run check` が通っていることを確かめる。
2. `main` のコミットにタグを付けて、GitLab にだけ送る: `git tag v0.3.0 origin/main && git push origin v0.3.0`
   - `main` にないコミットのタグ、保護されていないタグでは、途中で止まる。
   - X・Y・Z は、それぞれ 3 桁まで (超えると Android は動かず、iOS だけが出る)。
   - 一度に送るタグは 1 つにする (GitHub Actions は、4 つ以上のタグを一度に受け取ると動かない)。
3. GitLab のパイプラインと、GitHub の Actions → iOS を見る。iOS の実行の Summary に、版と番号が出る。
4. 内部テストと TestFlight で、実機で確かめる。
5. 本番に出すとき
   - Android: GitLab のパイプラインで `play-production` を動かす (組んでから 90 日以内)。`store-aab` をやり直したときは番号が変わるので、`play-internal` もやり直してから。
   - iOS: App Store Connect で新しい版を作り、「このバージョンの新機能」とスクリーンショットを入れ、公開方法で**「このバージョンを手動でリリースする」を選ぶ** (選んでいないと提出を止める)。GitHub の Actions → iOS (App Store) → Run workflow で、`main` を選び、版と番号を入れて動かし、承認する。審査を通ったら App Store Connect で「リリース」を押す。

タグを付ける前に iOS のビルドだけ試すときは、Actions → iOS → Run workflow。鍵を使わず、シミュレーターで起動して画面を撮ります。

## 登録する鍵

値は、チャット・Issue・MR・リポジトリに書かない。画面で直接登録します。

### GitLab (Settings → CI/CD → Variables)

署名鍵と、証明書の指紋 (`ANDROID_CERT_SHA256`) は、今のビルドで登録済みのものを使います。新しく登録しません。登録するのは Google Play の鍵です。

どれも「Protected」にし、Environment scope を必ず絞ります。鍵は「Masked」にもします。

| 変数 | 型 | Environment scope | 中身 |
|---|---|---|---|
| `PLAY_SERVICE_ACCOUNT_JSON_BASE64` | Variable | `play/internal` (本番に出すと決めたら `play/production` にも、別のもの) | Google Play のサービスアカウントの JSON を、`base64 -w0` で 1 行にしたもの (改行があると Masked にできない。Masked にできないときは登録しない)。**2 つは別のサービスアカウントにする** (下の「Google Play」4) |
| `PLAY_RELEASE_STATUS` | Variable | `play/internal` | ふだんは作らない。アプリが一度も公開されておらず「draft だけ」と断られたときに `draft` |

fastlane には、共通の CI がこの 2 つと `STORE_VERSION` (X.Y.Z)・`STORE_VERSION_CODE` (番号)・`STORE_AAB` (署名した AAB の絶対パス) を渡します。

**`v*` を Protected tags に足すのは、提出すると決めて、署名鍵の渡し方を `forza7/signing` の手順で確かめてから (#272)。**

鍵そのものの扱いは GitLab の `forza7/signing` の README が正です。

### GitHub (Settings → Environments)

| Environment | 制限 | シークレット |
|---|---|---|
| `ios-release` | Deployment branches and tags を「タグ `v*.*.*`」だけにする | `IOS_DIST_CERT_P12_BASE64`、`IOS_DIST_CERT_PASSWORD`、`IOS_PROVISIONING_PROFILE_BASE64`、`APPSTORE_API_KEY_ID`、`APPSTORE_API_ISSUER_ID`、`APPSTORE_API_PRIVATE_KEY` |
| `app-store` | 「ブランチ `main`」だけ + **Required reviewers に自分** | `APPSTORE_SUBMIT_KEY_ID`、`APPSTORE_SUBMIT_PRIVATE_KEY`、`APPSTORE_API_ISSUER_ID` |

- リポジトリ全体のシークレットには置かない (どのブランチのジョブからも読めるため)。
- 名前は全アプリ共通 (#277)。`…_BASE64` は base64 にしたもの (改行があってもよい。例: `base64 -w0 dist.p12 > dist.p12.b64`、Mac は `base64 -i dist.p12 -o dist.p12.b64`。画面に出さず、登録したらこのファイルを消す)。`…_PRIVATE_KEY` は `.p8` の中身そのもの (BEGIN と END の行も。base64 にしない)。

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
3. Apple Distribution の証明書は、全アプリで同じ 1 つを使う (新しく作らない)。その `.p12` とパスワードを登録する。Linux の OpenSSL 3 で `.p12` を書き出し直すときは、`openssl pkcs12 -export` に `-legacy` を付ける (付けないと macOS で読めないことがある)。失効させると、同じ証明書を使う全アプリの提出が止まる。
4. その証明書で、App Store 用 (App Store Connect) のプロビジョニングプロファイルを作る。プロファイルは 1 年で切れるので、作り直して登録し直す。証明書の期限が来たら、全アプリでまとめて 1 つ作り直し、各アプリのプロファイルとシークレットも替える。
5. App Store Connect でアプリを作る (Bundle ID は上と同じ)。
6. ユーザとアクセス → 統合 → App Store Connect API で、チームキーを 2 つ作る。TestFlight 用の `redocean-testflight` と、審査に出す用の `redocean-submit` (App Manager。本番に出すと決めてから)。TestFlight 用の役割は Developer か App Manager。App Manager にすると、自動で動くジョブの鍵でも審査に出せるようになる (分ける意味は、片方だけ失効できることになる)。役割はあとから変えられない。`.p8` は一度しかダウンロードできないので、パスワードマネージャーなどに 1 つだけ保管し、ほかの写しは消す。
7. TestFlight の内部グループを作り、「自動配信」をオンにして自分を入れる。
8. 本番に出す前に、App のプライバシー・年齢制限・スクリーンショット・説明・サポート URL・審査用のログイン情報 (アプリパスワード) を入れる。

### GitLab と GitHub

1. 「CI/CD configuration file」の欄は変えない (共通の CI を指している)。
2. 署名鍵の渡し方を確かめてから、GitLab の Protected tags に `v*` を足す。**先に**、今のビルドで `vX.Y.Z.番号` のタグを付けているユーザーが「Allowed to create」に入ることを確かめる (入らないと今の仕組みが止まる)。
3. Runner は Docker (または Kubernetes) で動くものを使う。インターネット (npm・Google・RubyGems・Docker Hub) に出られること。
4. ミラーで `vX.Y.Z` のタグも GitHub に送られることを、最初のタグで確かめる。

## 鍵の守り方

- npm・Gradle・Xcode のビルドを動かすジョブには鍵を渡さない (Android の今の設定は #272 で確かめる)。iOS と、GitHub の予備の Android では、署名のジョブはチェックアウトせず、署名の道具だけを使う。ストアへ送るジョブは fastlane だけを動かす。
- 鍵は一時ファイル (umask 077) に置き、終わったら必ず消す。パスワードは、渡し方のない macOS の `security` を除き、コマンドラインに出さない。
- Android は、共通の CI が署名の証明書の指紋と、AAB の中の版・番号を確かめる。iOS では証明書の照合はしない。署名前であること・デバッグ不可であること・iOS では App Store 用のプロファイルで Bundle ID が合うことは確かめる。
- `v*` のタグを付けられる人は、ストアの内部テストに出せる。GitLab でタグを付けられる人を絞る。
