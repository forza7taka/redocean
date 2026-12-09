# 暫定の署名鍵をやめる (TODO #152・#150)

- 日付: 2026-12-09
- 議題番号: 61

## 要望

- ユーザーから: Android アプリのビルドで、暫定の鍵での署名をやめる。GitHub でリリースをビルドしたときに署名が正しいかを確かめるのをやめる。確かめるために GitHub に登録しているデータも消す。鍵の Base64 は登録し直したい。

## ユーザーが決めたこと (選択肢で確かめた)

- GitHub のリリースの APK は、**Google Play のアップロード用の鍵で署名する** (APK 用の別の鍵 #150 は作らない → 見送り)。
- 暫定の鍵 `android/signing/provisional.jks` は**リポジトリから消す** (過去の履歴には残る。もともと公開の鍵)。
- 消すのは、署名の照合に使っていた**リポジトリの Variables `ANDROID_UPLOAD_CERT_SHA256` だけ**。署名に使う鍵のシークレット 4 つ (`ANDROID_UPLOAD_*`) は残す。
- 鍵の Base64 (`ANDROID_UPLOAD_KEYSTORE_BASE64`) は、ユーザーが自分のパソコンから登録し直す (値はチャットに出さない。手順は android/signing/README.md の「鍵の Base64 を登録し直す」)。

## 変えたこと

- android/app/build.gradle: 暫定の鍵の署名設定と `-PredoceanUnsignedRelease` を消した。リリース用ビルドは常に署名前 (`app-release-unsigned.apk`・`app-release.aab`)。デバッグ用は Android SDK のデバッグ用の鍵。
- .github/workflows/android.yml:
  - apk ジョブ: 署名前の APK をビルドし、デバッグ不可を確かめる。暫定の鍵の証明書の照合を消した。PR では成果物を置かない (署名前の APK は端末に入れられないため)。main と workflow_dispatch では、署名前の APK と AAB を成果物に置く。
  - sign ジョブ: Variables による起動の条件をやめ、main へのプッシュと main での workflow_dispatch で必ず動く (シークレットが足りなければ失敗する)。アップロード用の鍵で APK (apksigner) と AAB (jarsigner) に署名する。署名した証明書の照合 (jarsigner -verify・証明書の数・Variables との比較・apksigner verify) をやめた。デバッグ不可の確認と、署名前の AAB に既に署名が入っていないかの確認は残した (署名の正しさの照合ではなく、依存を動かすジョブで仕込まれたものに重ねて署名しないため)。
  - release ジョブ: sign ジョブが成功したときだけ、署名した APK と AAB を出す。説明文を、鍵を替えたので一度削除してから入れ直すこと、Play 版とは行き来できないことに書き換えた。
- 暫定の鍵のファイルと、.gitignore・android/.gitignore の例外を消した。CLAUDE.md の例外を消した。06 章・07 章・README・android/signing/README.md・docs/play-store/ を書き換えた。

## 利用者への影響

- GitHub のリリースの APK (暫定の鍵で署名) を入れている人は、次の版を入れる前に一度アンインストールが必要 (端末のデータは消える)。リリースの説明文に書いた。
- GitHub の APK とアップロード用の鍵が同じなので、アップロード用の鍵を Play でリセットすると、GitHub の APK の利用者も入れ直しになる。

## 確かめたこと・確かめていないこと

- 手元で `assembleRelease bundleRelease` が通り、署名前の APK と、署名のない AAB ができることを確かめた。
- GitHub 上での sign ジョブの APK の署名 (ランナーの apksigner) と、リリースは、マージ後の main のビルドで確かめる。

## セキュリティレビュー (reviewer)

- 高・中はなし。鍵は sign ジョブの Sign の段階だけに渡り、PR・fork・main 以外では動かない。一時ファイルは必ず消え、パスワードはコマンドラインに出ない。成果物の名前の受け渡しと release の条件も合っている。
- 低 (直した): 鍵の Base64 に改行 (CR・LF) が混ざっても読めるよう、取り除いてから base64 -d する。README の手動実行は main のときだけ署名することを書いた。
- 低 (残した。ユーザーの判断): 署名の照合をやめたので、Environment に別の鍵を登録し直しても気づかずに公開する (Play への AAB はアップロードのときに弾かれる)。アップロード用の鍵をリセットすると GitHub の APK の利用者も入れ直しになる。
- 低 (ユーザーの判断): 暫定の鍵で署名した古いプレリリースは、手で消さず、新しい版が 5 回出て自動で消えるのを待つ (選択肢「自動で消えるのを待つ」)。

## 鍵の取り違えと登録し直し (2026-12-09)

- マージ後に登録されていた鍵が意図しない鍵だったため、そのリリース (v0.2.0.92) と署名済みの成果物を消し、ユーザーが redocean の鍵を登録し直した。経緯は CLAUDE.md の決まりに従って統括マネージャーの非公開のリポジトリに報告した (公開のこのリポジトリには詳しく書かない)。
- 登録し直した鍵で main を手動実行し、APK と AAB の証明書が CN=redocean (SHA-256 `C3:CF:0A:…:CB:71:28`) であることを手元で確かめた。12/2 の鍵 (`48:50:2A:…:A6:53`) とは違う (ユーザーが新しく作り直した)。
- ユーザーの指示で、Play Console のアップロード鍵をこの新しい鍵にすること (#237) を TODO に入れ、済むまで毎回の報告の最後に知らせる (CLAUDE.md)。
