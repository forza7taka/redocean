# ストアへの提出の自動化と、iPhone アプリ版

- 日付: 2026-12-31
- 議題番号: 72

**要望**

- ストアへの公開を自動化する (ユーザー)。
  - 正本は GitLab。今の仕組みを壊さずに足す。文書以外の push は今までどおり。
  - `vX.Y.Z` のタグで、Android 版は GitLab CI から Google Play、iOS 版は GitHub への同期のあと GitHub Actions から App Store へ。
  - fastlane を使い、版はタグから決める。最初は内部テストと TestFlight まで。本番は手動の承認。
  - 鍵は CI 変数・シークレットから読む。署名の照合は今の手順に従う。
- iOS 版はまだないので、アプリも作る (ユーザーが選択)。

**検討**

- 今の GitLab のビルドの定義と `forza7/signing` は、この環境から見つからず、読めていない。そのため、今の定義には触れず、`vX.Y.Z` のタグだけで動く別のパイプラインとして足した。ふだんの `vX.Y.Z.番号` のタグでは動かない。
- 署名の照合は、このリポジトリの記録 (議事録 61・06 章) の「証明書の照合はしない。署名前・デバッグ不可は確かめる」に合わせた。
- 鍵は、ビルド・署名・提出のジョブに分ける (`android.yml` の sign ジョブと同じ考え方)。GitLab は変数の範囲で分け、ビルドのジョブに鍵が渡っていたら止める。
- iOS の署名は、署名前のアプリを作ってから別のジョブで `codesign` する。Xcode の exportArchive に任せる方法は、署名前のアーカイブだとアプリの権限が抜けるという報告があり、使わなかった。
- App Store の公開方法が「手動」でないと、審査を通ったとたんに公開される。fastlane の automatic_release は掲載情報を送らない設定では効かないので、提出の前に確かめて止める。
- Google Play のサービスアカウントは、内部テスト用と本番用に分ける (自動で動くジョブから本番に出せないように)。
- App Store への提出は、タグの実行の中で承認を待つ形にせず、手動のワークフローに分けた。Environment の承認者を付け忘れても、タグだけでは審査に出ない。
- OAuth は Android 版の client metadata と戻り先をそのまま使う (AT Protocol のネイティブアプリの仕様は OS によらない)。

**実装 → TODO #270**

- 提出: `.gitlab-ci.yml`・`.gitlab/ci/store-release.yml`、`.github/workflows/ios.yml`・`ios-appstore.yml`、`fastlane/`、`Gemfile`・`Gemfile.lock`。手順と鍵の一覧は [docs/store-release.md](../store-release.md)。
- iPhone 版 (Capacitor、`ios/`、`npm run build:ios`)
  - `__ANDROID_APP__`・`IS_ANDROID_APP` を、Android と iOS の両方で true の `__NATIVE_APP__`・`IS_NATIVE_APP` にし、iOS だけの違いに `__IOS_APP__`・`IS_IOS_APP` を足した。`androidApp.ts` は `nativeApp.ts` にした。
  - 通知チャンネルは iOS にないので作らない。WebView のデータはバックアップから外す。画面は安全な範囲の中に置く。
  - 動画の保存と設定の書き出しは、iOS では共有シートを使う (`src/lib/saveFile.ts`)。共有シートは押した直後でないと開けないので、動画は取得が終わったら「保存」を押してもらう。書き出せなかったときの文言を 7 言語に足した。
  - 対応は iPhone だけにした (iPad は後から足せるが、一度出すと外せないため)。
  - プライバシーポリシーと「redocean について」に iPhone 版を足した。
- 見つけて直した不具合: アプリ版でスペースの招待のリンクが、アプリの中だけの URL になっていた。ブラウザ版の URL にした。

**実装 → TODO #271**

- 作業中に公開された開発用の依存 ws の advisory (high 4 件。happy-dom からだけ入る) を、package-lock.json の更新 (8.23.1 → 8.23.4) で直した。公開サイトとアプリには入らない。

**確認**

- 手元で成功: lint・書式・型・ユニットテスト (630 件)・ブラウザ版のビルド・E2E・CSP の E2E・audit・Android のビルドと Robolectric・`bundleRelease`・iOS 用の画面のビルド。
- iOS 用の画面のビルドを、iOS の機能のモックを付けて PC のブラウザで開き、保存のダイアログ・共有シートの失敗と二重押し・通知・OAuth の戻りを確かめた。390px と 320px で崩れ・横スクロールなし。
- GitLab の `play:sign` のスクリプトを、使い捨ての鍵で手元で実行した。署名できること、鍵がない・署名済み・タグの形が違う・保護されていないタグで止まることを確かめた。
- fastlane は偽の鍵で動かし、Google と Apple に認証を断られるところまで進むこと、鍵がログに出ないことを確かめた。App Store の公開方法の確認は、模擬の応答で確かめた。
- セキュリティレビュー (reviewer): 高 1 (App Store の公開方法が自動のままになる)・中 3・低 7。全部直した。
- いじわるテスト (adversarial-tester): iOS で 5 秒以上かかる動画が保存できない問題などを直した。以前からある 2 件は #273・#274 に分けた。
- **確かめていないこと**: iPhone アプリのビルド・起動・署名 (macOS が要る)、実機での動作、GitLab の Runner でのジョブの実行、ミラーがタグを送ること、ストアの受け付け。今の GitLab のビルドの定義と `forza7/signing` は読めていない。

**決めたこと**

- 本番への公開は手動だけ。App Store は審査を通っても自動では公開しない。
- GitLab のミラーを「保護ブランチだけ」「Keep divergent refs」にした (ユーザー)。
- Claude が操作するのは GitLab で、GitHub を操作するのは iOS のときだけ。CLAUDE.md に書いた (ユーザー)。
