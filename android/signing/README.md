# 暫定の署名鍵 (正式リリースまで)

`provisional.jks` は、正式リリースまでの**暫定の**署名鍵です (TODO #151)。PR と main のどちらの APK もこの鍵で署名し、versionCode (実行番号) が新しいものなら上書きで更新できるようにしています。

- **秘密ではありません。** 公開リポジトリに置いているので誰でも使えます。パスワードも公開しています (`redocean-provisional`、別名 `redocean-provisional`)。
- そのため、この鍵で署名した偽の APK でも、入れたアプリを上書きできてしまいます。APK はこのリポジトリのリリースからだけ入れてください。PR の成果物 (`redocean-pr<番号>-<版>.apk`) は利用者向けではありません。
- 同じ鍵のデバッグ用ビルドで上書きできるので、端末に触れられる人ならアプリのデータを読めます。「デバッグ不可」で守れるのは本番用の鍵に替えてからです。
- リポジトリの設定で「fork からの PR のワークフローには承認を必須にする」をおすすめします。
- この鍵の指紋を App Links の `assetlinks.json` (TODO #141) に入れないでください。誰でも戻り先を横取りできてしまいます。
- 正式リリースのときに本番用の鍵に替えます (TODO #152)。本番用の鍵はリポジトリに入れず、GitHub の Environment のシークレットに置きます。そのとき、利用者は一度アプリを入れ直す必要があります。
- CLAUDE.md の「秘密情報をコミットしない」の例外として、ユーザーの判断で置いています (議事録 32)。

証明書の SHA-256: `33:A2:4D:37:F1:13:C6:13:FA:EE:5F:B4:A2:26:7F:19:AB:95:56:0F:7F:E6:C0:4C:D2:B6:50:D1:40:E1:C7:56`

## 正式リリースのとき (本番用の鍵。TODO #150・#152)

本番用の鍵はリポジトリに入れず、GitHub の Environment のシークレットに置きます。署名は、依存を動かさない専用のジョブで行う形に戻します。

戻すもの:

- `android/app/build.gradle`: `signingConfigs.provisional` と、debug・release の `signingConfig` を消す (release は署名前のビルド `app-release-unsigned.apk` に戻る)
- `.github/workflows/android.yml`: コミット c2d7c9a の形に戻す (PR はデバッグ用ビルド、main は署名前のリリース用ビルドを作り、sign ジョブで署名)。PR の成果物の名前・fork の PR で置かない設定は残す
- `android/signing/provisional.jks` と、`.gitignore`・`android/.gitignore` の `!…provisional.jks` を消す
- CLAUDE.md の例外と、docs/claude/06-security.md の「いま」の節を消す
- リリースの説明文に、入れ直しが必要なことを書く
- 本番用の鍵の指紋なら、App Links (TODO #141) の `assetlinks.json` に入れてよい

鍵の登録:

1. 鍵を作る: `keytool -genkeypair -keystore release.jks -alias redocean -keyalg RSA -keysize 4096 -validity 10000`
2. リポジトリの Settings → Environments → New environment で `android-release` を作り、Deployment branches を `main` だけに制限する
3. その Environment の Secrets に 4 つを登録する
   - `ANDROID_KEYSTORE_BASE64`: `base64 -w 0 release.jks` (macOS は `base64 -i release.jks`) の出力 (ファイルに保存せず、そのまま貼り付ける)
   - `ANDROID_KEYSTORE_PASSWORD`・`ANDROID_KEY_ALIAS` (上の例では `redocean`)・`ANDROID_KEY_PASSWORD` (keytool の既定 (PKCS12) では鍵ストアのパスワードと同じ値)
4. (任意) Variables に `ANDROID_CERT_SHA256` (`keytool -list -v -keystore release.jks` の SHA256。公開してよい値) を登録すると、違う鍵で署名したときに止まる

- シークレットは必ず Environment に置く。リポジトリのシークレットに置くと、全ブランチのジョブから読めてしまう。
- Environment を作る前に main で動くと、制限のない `android-release` が自動で作られる。その場合も、あとで必ず Deployment branches を `main` だけにする。
- 鍵ファイルとパスワードは安全な場所に保管する。なくすと、上書きで更新できる APK を作れなくなる。
- 暫定の鍵から本番用の鍵に替えると、利用者は一度アプリを入れ直す必要がある。
