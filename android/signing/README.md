# 署名鍵 (アップロード用の鍵)

redocean の Android 版は、**Google Play のアップロード用の鍵**ひとつで署名します (TODO #152。2026-12 に暫定の鍵をやめた)。

- Google Play に出す AAB と、GitHub のリリースで配る APK の両方を、この鍵で署名します。
- 鍵はリポジトリに置きません。GitHub の Environment「android-release」(main だけ) のシークレットに置き、CI の sign ジョブ (`.github/workflows/android.yml`) で署名します。
- 署名した証明書が決まった値かどうかの照合はしていません (ユーザーの判断。議事録 61)。デバッグ不可であることは確かめます。
- 以前の暫定の鍵 (`provisional.jks`。公開していた) はリポジトリから消しました。その鍵の指紋は、App Links の `assetlinks.json` などに使わないでください。

## Google Play での署名の仕組み

Google Play では **Play アプリ署名** を使います。

- **配布用の鍵 (アプリ署名鍵)**: Google が持ちます。Play から入れたアプリは、この鍵で署名されています。手元では作りません。
- **アップロード用の鍵**: 手元で作り、Play Console に出す AAB に署名します。なくしたり漏れたりしても、Play Console でリセットを申請できます。
- そのため、**Play から入れたアプリと、GitHub のリリースの APK (アップロード用の鍵で署名) は、上書きで行き来できません**。切り替えるときは一度アンインストールが必要です。

## CI の動き

元のリポジトリは GitLab ですが、署名とリリースは GitHub Actions で行います (鍵が GitHub の Environment にあり、versionCode が Actions の実行番号のため)。下の「main へのプッシュ」は、GitLab の main が GitHub に同期されたときのことです。

| とき | APK | AAB |
|---|---|---|
| GitHub の PR (Dependabot) | 署名前のものをビルドし、デバッグ不可を確かめるだけ (成果物は置かない) | 作らない |
| main へのプッシュ・workflow_dispatch (main) | sign ジョブが署名した `redocean-<版>.apk` を成果物に置く (7 日) | sign ジョブが署名した `redocean-<版>.aab` を成果物に置く (7 日) |
| main へのプッシュ | 上に加えて、リリース (プレリリース) に付ける | 同じ |

- 署名前のもの (`redocean-<版>-unsigned.apk`・`-unsigned.aab`) は成果物に置くだけで、リリースには出しません。
- sign ジョブは、シークレットが足りないと失敗します (そのときはリリースを作りません)。
- sign ジョブはチェックアウトせず、npm・Gradle などリポジトリのコードや依存を動かしません。鍵は一時ファイル (umask 077) に書き出し、必ず消します。パスワードはコマンドラインに出しません。
- versionCode は GitHub Actions の実行番号です。Play では一度使った versionCode は使えず、前より大きい必要があります。ワークフローを作り直したり名前を変えたりすると実行番号が 1 に戻るので、そのときは `android/app/build.gradle` で足す数を決めてください。
- 手元でビルドすると、リリース用は署名前のもの、デバッグ用は Android SDK のデバッグ用の鍵で署名されたものになります。

## 鍵とパスワードの扱い (必ず守ること)

- 鍵ファイル (`.jks`) とパスワードは、**リポジトリ・Issue・MR・PR・チャット (Claude などの AI も含む) に書かない・貼らない**。スクリーンショットにも写さない。
  - `.gitignore` で `*.jks`・`*.keystore` は除外していますが、鍵ファイルはリポジトリのフォルダの外で作り、外に置いてください。
- 置き場所は GitHub の **Environment「android-release」のシークレットだけ** (リポジトリのシークレットには置かない。全ブランチのジョブから読めてしまうため)。
- 手元の控えは、パスワードマネージャーや、ネットにつながない保存先 (暗号化した USB メモリなど) に、鍵ファイルとパスワードを一緒に保管する。
- パスワードはコマンドラインに書かない (シェルの履歴に残る)。`keytool` や `gh secret set` が聞いてきたときに入力する。

## 鍵を作って登録する

1. 鍵を作る (JDK の `keytool`。リポジトリの外のフォルダで実行する)。パスワードは聞かれたときに入力する。
   ```sh
   keytool -genkeypair -v -keystore upload.jks -storetype PKCS12 -alias upload -dname "CN=redocean" -keyalg RSA -keysize 4096 -validity 10000
   ```
   - RSA 4096 ビット、有効期間 10000 日 (約 27 年。Google Play は 2033 年 10 月 22 日より後まで有効な鍵を求めます)。
   - PKCS12 では、鍵のパスワードは鍵ストアのパスワードと同じ値になります。
   - `-dname "CN=redocean"` で、証明書の名前をアプリの名前だけにする。**本名・住所・組織名を入れない** (証明書の中身は、署名した AAB・APK から誰でも読める。リリースにも付く)。
2. リポジトリの Settings → Environments で `android-release` を作り、Deployment branches and tags を「Selected branches and tags」にして `main` だけを足す (すでにあれば、`main` だけになっていることを確かめる)。
3. その Environment の **Environment secrets** に 4 つを登録する。
   - `ANDROID_UPLOAD_KEYSTORE_BASE64`: 鍵ファイルを base64 にした文字列。ファイルに保存せず、そのまま登録する (下の「鍵の Base64 を登録し直す」)。
   - `ANDROID_UPLOAD_KEYSTORE_PASSWORD`・`ANDROID_UPLOAD_KEY_PASSWORD` (PKCS12 なら同じ値): `gh secret set ANDROID_UPLOAD_KEYSTORE_PASSWORD --env android-release --repo forza7taka/redocean` のように実行すると、値を聞かれる
   - `ANDROID_UPLOAD_KEY_ALIAS`: 上の例では `upload`
4. GitLab の main を GitHub に同期するか、GitHub の Actions → Android → Run workflow (main) で動かし、成果物 (またはリリース) の `redocean-<版>.apk`・`redocean-<版>.aab` を受け取る。

### 鍵の Base64 を登録し直す

鍵ファイルのあるフォルダで、次のどれかを実行します (値は画面にもチャットにも出しません)。

- Windows PowerShell:
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("upload.jks")) | gh secret set ANDROID_UPLOAD_KEYSTORE_BASE64 --env android-release --repo forza7taka/redocean
  ```
- Linux: `base64 -w 0 upload.jks | gh secret set ANDROID_UPLOAD_KEYSTORE_BASE64 --env android-release --repo forza7taka/redocean`
- macOS: `base64 -i upload.jks | gh secret set ANDROID_UPLOAD_KEYSTORE_BASE64 --env android-release --repo forza7taka/redocean`
- クリップボードは使わない (Windows のクリップボードの履歴・端末間の同期がオンだと、鍵が履歴に残ったり Microsoft のサーバーに送られたりする)。
- **別の鍵に替えたとき**は、パスワード 2 つと別名 (`ANDROID_UPLOAD_KEY_ALIAS`) も、その鍵のものに登録し直す。Play Console に AAB を上げたあとで鍵を替えるときは、下の「鍵をなくしたとき・漏れたとき」のリセットが必要です (GitHub の APK の利用者も入れ直しになります)。

## Play Console への最初のアップロード

1. Play Console でアプリを作る (パッケージ名は `jp.forza7.app.redocean`。最初のアップロードで決まり、あとで変えられません)。
2. テストのトラックで新しいリリースを作り、CI で署名した `redocean-<版>.aab` をアップロードする。
   - Play アプリ署名の画面が出たら、**Google が作るアプリ署名鍵を使う** (既定) を選ぶ。
   - 最初にアップロードした AAB の鍵が、アップロード用の鍵として登録されます。以後は同じ鍵で署名した AAB しか受け付けられません。
3. 登録後、Play Console の「アプリの完全性」→「アプリの署名」で、アプリ署名鍵 (Google が持つ) とアップロード鍵の証明書の SHA-256 を確かめられる。App Links (TODO #141) の `assetlinks.json` には、アプリ署名鍵と、GitHub の APK を App Links に対応させるならアップロード鍵の指紋を入れる。

## 鍵をなくしたとき・漏れたとき

- Play Console の「アプリの署名」から、アップロード鍵のリセットを申請できます (Play から入れた利用者には影響しません)。
  1. 上の手順 1 で新しい鍵を作る
  2. 証明書を書き出す: `keytool -export -rfc -keystore upload-new.jks -alias upload -file upload_certificate.pem` (証明書は公開してよい。鍵ファイルは出さない)
  3. Play Console で `upload_certificate.pem` を添えてリセットを申請する。承認されて使えるようになるまで、しばらくかかる
  4. 4 つのシークレットを新しい鍵のものに替える
- **GitHub のリリースの APK の利用者は、鍵を替えると入れ直しになります** (Google のリセットは Play から入れたアプリにしか効かない)。
- **漏れたかもしれないとき**: すぐに Environment のシークレットを消し (sign ジョブは失敗して止まります)、上のリセットを申請する。CLAUDE.md の手順で、統括マネージャー (forza7taka/manager) にも報告する。
