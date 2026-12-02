# 署名鍵 (暫定の鍵と、正式リリース・Google Play の鍵)

`provisional.jks` は、正式リリースまでの**暫定の**署名鍵です (TODO #151)。PR と main のどちらの APK もこの鍵で署名し、versionCode (実行番号) が新しいものなら上書きで更新できるようにしています。

- **秘密ではありません。** 公開リポジトリに置いているので誰でも使えます。パスワードも公開しています (`redocean-provisional`、別名 `redocean-provisional`)。
- そのため、この鍵で署名した偽の APK でも、入れたアプリを上書きできてしまいます。APK はこのリポジトリのリリースからだけ入れてください。PR の成果物 (`redocean-pr<番号>-<版>.apk`) は利用者向けではありません。
- 同じ鍵のデバッグ用ビルドで上書きできるので、端末に触れられる人ならアプリのデータを読めます。「デバッグ不可」で守れるのは本番用の鍵に替えてからです。
- リポジトリの設定で「fork からの PR のワークフローには承認を必須にする」をおすすめします。
- この鍵の指紋を App Links の `assetlinks.json` (TODO #141) に入れないでください。誰でも戻り先を横取りできてしまいます。
- **この鍵を Google Play のアップロード用の鍵にしないでください。** 公開の鍵なので、誰でも Play に出すファイルを作れてしまいます。そのため、Play 用の AAB はこの鍵では署名しません (下の「Google Play 用の AAB」)。
- 正式リリースのときに本番用の鍵に替えます (TODO #152)。本番用の鍵はリポジトリに入れず、GitHub の Environment のシークレットに置きます。そのとき、利用者は一度アプリを入れ直す必要があります。
- CLAUDE.md の「秘密情報をコミットしない」の例外として、ユーザーの判断で置いています (議事録 32)。

証明書の SHA-256: `33:A2:4D:37:F1:13:C6:13:FA:EE:5F:B4:A2:26:7F:19:AB:95:56:0F:7F:E6:C0:4C:D2:B6:50:D1:40:E1:C7:56`

## 鍵とパスワードの扱い (必ず守ること)

- 本番用の鍵ファイル (`.jks`) とパスワードは、**リポジトリ・Issue・PR・チャット (Claude などの AI も含む) に書かない・貼らない**。スクリーンショットにも写さない。
  - `.gitignore` で `*.jks`・`*.keystore` は除外していますが、鍵ファイルはリポジトリのフォルダの外で作り、外に置いてください。
- 置き場所は GitHub の **Environment「android-release」のシークレットだけ** (リポジトリのシークレットには置かない。全ブランチのジョブから読めてしまうため)。
- 手元の控えは、パスワードマネージャーや、ネットにつながない保存先 (暗号化した USB メモリなど) に、鍵ファイルとパスワードを一緒に保管する。
- パスワードはコマンドラインに書かない (シェルの履歴に残る)。`keytool` や `gh secret set` が聞いてきたときに入力する。
- CI では、鍵は署名のジョブ (sign) の中だけで一時ファイルに書き出し、終わったら消します。このジョブはリポジトリのコードや依存 (npm・Gradle) を動かしません。

## Google Play 用の AAB (TODO #227・#228)

Google Play には APK ではなく AAB (Android App Bundle) を出します。Google Play では **Play アプリ署名** を使います。

- **配布用の鍵 (アプリ署名鍵)**: Google が持ち、利用者の端末に届く APK はこの鍵で署名されます。手元では作りません。
- **アップロード用の鍵**: 手元で作り、Play Console に出す AAB に署名します。なくしたり漏れたりしても、Play Console でリセットを申請できます。

CI (`.github/workflows/android.yml`) の動き:

| とき | AAB |
|---|---|
| PR | 作らない (今までどおり、暫定の鍵の APK だけ) |
| main へのプッシュ・workflow_dispatch | 署名前の AAB `redocean-<版>-unsigned.aab` を作り、成果物に置く (7 日)。Play にはそのまま出せない |
| 上に加えて、アップロード用の鍵を登録したあと (main だけ) | sign ジョブが署名し、`redocean-<版>.aab` を成果物に置く。main へのプッシュでは、リリース (プレリリース) にも付ける |

- 署名前の AAB は、リリースなど利用者向けの場所には出しません。
- アップロード用の鍵を登録するまで、sign ジョブはスキップされます (CI は失敗しません)。
- versionCode は GitHub Actions の実行番号です。Play では一度使った versionCode は使えず、前より大きい必要があります。ワークフローを作り直したり名前を変えたりすると実行番号が 1 に戻るので、そのときは `android/app/build.gradle` で足す数を決めてください。

### アップロード用の鍵を作って登録する (TODO #228)

1. 鍵を作る (JDK の `keytool`。リポジトリの外のフォルダで実行する)。パスワードは聞かれたときに入力する。
   ```sh
   keytool -genkeypair -v -keystore upload.jks -storetype PKCS12 -alias upload -dname "CN=redocean" -keyalg RSA -keysize 4096 -validity 10000
   ```
   - RSA 4096 ビット、有効期間 10000 日 (約 27 年。Google Play は 2033 年 10 月 22 日より後まで有効な鍵を求めます)。
   - PKCS12 では、鍵のパスワードは鍵ストアのパスワードと同じ値になります。
   - `-dname "CN=redocean"` で、証明書の名前をアプリの名前だけにする。**本名・住所・組織名を入れない** (証明書の中身は、署名した AAB・APK から誰でも読める。リリースにも付く)。
2. 証明書の SHA-256 を調べる (公開してよい値)。
   ```sh
   keytool -list -v -keystore upload.jks -alias upload
   ```
   `SHA256:` の行の値 (例: `AB:CD:…`) を控える。
3. リポジトリの Settings → Environments → New environment で `android-release` を作り、Deployment branches and tags を「Selected branches and tags」にして `main` だけを足す (すでにあれば、`main` だけになっていることを確かめる)。
4. その Environment の **Environment secrets** に 4 つを登録する。
   - `ANDROID_UPLOAD_KEYSTORE_BASE64`: 鍵ファイルを base64 にした文字列。ファイルに保存せず、そのまま登録する。
     - GitHub CLI: `base64 -w 0 upload.jks | gh secret set ANDROID_UPLOAD_KEYSTORE_BASE64 --env android-release` (macOS は `base64 -i upload.jks | …`)
     - Windows PowerShell (GitHub CLI): `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload.jks")) | gh secret set ANDROID_UPLOAD_KEYSTORE_BASE64 --env android-release`
     - クリップボードは使わない (Windows のクリップボードの履歴・端末間の同期がオンだと、鍵が履歴に残ったり Microsoft のサーバーに送られたりする)
   - `ANDROID_UPLOAD_KEYSTORE_PASSWORD`・`ANDROID_UPLOAD_KEY_PASSWORD` (PKCS12 なら同じ値): `gh secret set ANDROID_UPLOAD_KEYSTORE_PASSWORD --env android-release` のように実行すると、値を聞かれる
   - `ANDROID_UPLOAD_KEY_ALIAS`: 上の例では `upload`
5. **最後に**、リポジトリの Settings → Secrets and variables → Actions → **Variables** (Repository variables。Environment の変数ではない) に `ANDROID_UPLOAD_CERT_SHA256` を登録する (2 の値。`:` があってもなくてもよい)。
   - これが sign ジョブを動かすスイッチです。署名した AAB の証明書がこの値と違うときは止まります。
   - Environment より先にこれを登録すると、main で動いたときに制限のない `android-release` が自動で作られます。その場合は、すぐに 3 の制限をかけてください。
6. main にプッシュするか、Actions → Android → Run workflow (main) で動かし、成果物 (またはリリース) の `redocean-<版>.aab` を受け取る。

### Play Console への最初のアップロード

1. Play Console でアプリを作る (パッケージ名は `org.forza7.redocean`。最初のアップロードで決まり、あとで変えられません)。
2. まず「内部テスト」のトラックで新しいリリースを作り、CI で署名した `redocean-<版>.aab` をアップロードする。
   - Play アプリ署名の画面が出たら、**Google が作るアプリ署名鍵を使う** (既定) を選ぶ。
   - 最初にアップロードした AAB の鍵が、アップロード用の鍵として登録されます。以後は同じ鍵で署名した AAB しか受け付けられません。
3. 登録後、Play Console の「アプリの完全性」→「アプリの署名」で、次の 2 つの証明書の SHA-256 を確かめられる。
   - アプリ署名鍵 (Google が持つ): App Links (TODO #141) の `assetlinks.json` に入れるのはこちら
   - アップロード鍵: `ANDROID_UPLOAD_CERT_SHA256` と同じになっていること
- Play から入れたアプリは Google の鍵で署名されるので、GitHub のリリースの APK (暫定の鍵・本番用の APK の鍵) とは上書きで行き来できません。切り替える利用者は、一度アンインストールが必要です。

### 鍵をなくしたとき・漏れたとき

- **アップロード用の鍵**: Play Console の「アプリの署名」から、アップロード鍵のリセットを申請できます (アプリ署名鍵は Google が持っているので、利用者には影響しません)。
  1. 上の手順 1 で新しい鍵を作る
  2. 証明書を書き出す: `keytool -export -rfc -keystore upload-new.jks -alias upload -file upload_certificate.pem` (証明書は公開してよい。鍵ファイルは出さない)
  3. Play Console で `upload_certificate.pem` を添えてリセットを申請する。承認されて使えるようになるまで、しばらくかかる
  4. 4 つのシークレットと `ANDROID_UPLOAD_CERT_SHA256` を新しい鍵のものに替える
- **漏れたかもしれないとき**: すぐに Environment のシークレットを消し (sign ジョブは失敗して止まります)、上のリセットを申請する。
- **GitHub のリリースの APK の鍵 (#150)**: Google はこの鍵を持っていないので、なくすとリセットできず、利用者は入れ直しになります。必ず控えを保管してください。

## 正式リリースのとき (暫定の鍵をやめる。TODO #150・#152)

本番用の鍵はリポジトリに入れず、Environment「android-release」のシークレットに置きます。署名は、上の sign ジョブ (依存を動かさない専用のジョブ) で行います。sign ジョブは、署名前の APK を受け取ったときは APK にも署名するようにしてあります。

鍵の登録 (APK 用。#150):

1. 鍵を作る: `keytool -genkeypair -v -keystore release.jks -storetype PKCS12 -alias redocean -dname "CN=redocean" -keyalg RSA -keysize 4096 -validity 10000`
   - アップロード用の鍵とは別の鍵にすることをおすすめします (アップロード用の鍵をリセットしたとき、GitHub の APK の利用者まで入れ直しにならないように)。
2. Environment `android-release` の Secrets に 4 つを登録する: `ANDROID_KEYSTORE_BASE64`・`ANDROID_KEYSTORE_PASSWORD`・`ANDROID_KEY_ALIAS` (上の例では `redocean`)・`ANDROID_KEY_PASSWORD` (登録のしかたは上のアップロード用の鍵と同じ)
3. (任意) リポジトリの Variables に `ANDROID_CERT_SHA256` を登録すると、違う鍵で署名したときに止まる
- sign ジョブを動かすには、アップロード用の鍵 (`ANDROID_UPLOAD_*` と `ANDROID_UPLOAD_CERT_SHA256`) も登録されている必要があります。

コードで変えるもの:

- `android/app/build.gradle`: `signingConfigs.provisional` と、debug・release の `signingConfig`、`unsignedRelease` を消す (release は署名前のビルド `app-release-unsigned.apk` になる)
- `.github/workflows/android.yml`
  - apk ジョブの「Build APK」: PR はデバッグ用ビルド (`assembleDebug`。利用者向けではない)、main と workflow_dispatch は署名前のリリース用ビルドを `redocean-<版>-unsigned.apk` として置く。暫定の鍵の証明書の確認を消す (コミット c2d7c9a の形)。PR の成果物の名前・fork の PR で置かない設定は残す
  - apk ジョブの outputs の `unsigned_apk` を、main と workflow_dispatch のとき `'true'` にする
  - release ジョブの `if` に `&& needs.sign.outputs.apk == 'true'` を足す (本番用の鍵で署名した APK だけを出す。APK の成果物の名前は同じなので、受け取る部分は変えなくてよい)
  - リリースの説明文を、入れ直しが必要なことに書き替える
  - `-PredoceanUnsignedRelease` は不要になる (付けたままでも害はない)
- `android/signing/provisional.jks` と、`.gitignore`・`android/.gitignore` の `!…provisional.jks` を消す
- CLAUDE.md の例外と、docs/claude/06-security.md の「いま」の節を消す
- 本番用の鍵 (と Play のアプリ署名鍵) の指紋なら、App Links (TODO #141) の `assetlinks.json` に入れてよい
- 暫定の鍵から本番用の鍵に替えると、利用者は一度アプリを入れ直す必要がある
