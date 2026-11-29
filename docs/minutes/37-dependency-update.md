# 依存の更新 (TODO #153)

- 日付: 2026-11-29
- 議題番号: 37

## 要望

- バージョンを上げられる部品は、すべて最新にする。

## 検討

- npm (`npm outdated`): 古いのは Capacitor (8.6.2 → 8.6.3) と TypeScript (6.0.3 → 7.0.2) だけだった。
- Android: AndroidX・AGP・google-services・Gradle・Robolectric・Cordova の最新を、Google Maven と Maven Central で確認した。
  - 各 AAR の `aar-metadata.properties` で、必要な compileSdk と AGP を確かめた。

## 更新したもの

- npm
  - `@capacitor/android`・`@capacitor/core`・`@capacitor/cli`: 8.6.2 → 8.6.3 (ピン留めのまま)。
  - lockfile は CI と同じ npm 10 (10.9.11) で書いた (npm 11 では `dev` の印が消える差分が出るため)。
- Android
  - androidx.activity 1.11.0 → 1.13.0、appcompat 1.7.1 → 1.8.0、core 1.17.0 → 1.18.0、fragment 1.8.9 → 1.9.1、webkit 1.14.0 → 1.18.0
  - AGP 8.13.0 → 8.13.2、google-services 4.4.4 → 4.6.0
  - Gradle 8.14.3 → 8.14.8 (`distributionSha256Sum` も services.gradle.org の値に更新)

## 見送り

- TypeScript 7: typescript-eslint (8.74.0) が TypeScript 6.1 未満までしか対応していない。対応したら上げる。
- androidx.core 1.19: compileSdk 37 と AGP 9.1 以上が必要。
- AGP 9 / Gradle 9 / compileSdk 37: Capacitor 8 の Android 部分は AGP 8.13・compileSdk 36 を前提にしている。Capacitor が対応してから上げる。
- Cordova (cordova-android) 15: Capacitor が既定にしている 14.0.1 に合わせる。
- Robolectric: 4.18.1 が最新の安定版 (4.19 はベータ)。
- 間接依存 (TODO #154 に分離): 一度 `npm update` で最新にしたが、reviewer のレビューで中の指摘が出た。
  - 上がった版 (cross-spawn 7.1.2・rollup 4.69.0・lru-cache 11.5.4・path-scurry 3.0.3・muggle-string 1.0.6・@babel/runtime 7.29.16・caniuse-lite) は、どれも公開から 3 日未満だった。
  - cross-spawn は 2 年止まっていたのに 1 日で 8 版出ており、provenance もない。中身の差分は Windows の cmd.exe 向けのエスケープ修正で、不審な点は見つからなかったが、乗っ取りと同じ兆候のため待つ。
  - 乗っ取られた版は数時間〜数日で取り下げられることが多い。数日たってから取り込む。
  - `npm update --before=<日時>` は、今の lockfile にすでに新しい版 (vite など) があると解決できず使えなかった。

## 確認

- 間接依存を戻した状態で、`npm ci` のあと `npm run check` (326 テスト)・`npm run build:android`・`npm run e2e` が通った。
- `npm audit`: high は既知の除外 GHSA-mrhx-c7xc-m3w5 (zod、TODO #13) だけで、更新前と同じ。
  - `npm run audit` は Windows では `npm` を呼べず失敗する (scripts/audit-check.mjs の execFileSync)。CI (Linux) では動くため、ここでは `npm audit` を直接実行した。
- Gradle (JDK 21 = Temurin 21.0.13.1、Windows):
  - `./gradlew testDebugUnitTest`: Robolectric の 8 テストが成功。`:capacitor-local-notifications:compileDebugKotlin` も警告なしで通り、Kotlin の版の心配 (レビューの低) は問題なかった。
  - `./gradlew assembleRelease`: 成功。APK の署名の証明書 (SHA-256 `33:A2:4D:…:C7:56`) が、android/signing/README.md の暫定の鍵と一致した。
  - compileSdk 36 の SDK Platform は、Gradle が自動で入れた (ライセンスは受け入れ済みだった)。
- reviewer のレビュー: 高はなし。中 2 件 (公開直後の版) は、間接依存の更新を見送って対応した。低は次のとおり。
  - Kotlin: activity 1.13.0・core 1.18.0 は kotlin-stdlib 2.1.20 を要求し、local-notifications は KGP 2.0.21 でコンパイルする。手元のビルドで警告なしに通ることを確かめた。
  - gradle-wrapper.jar と gradlew は 8.14.3 のときのまま (動作には影響しない)。JDK 21 のある環境で `./gradlew wrapper` を実行してそろえるとよい。
- 今後、依存の更新では公開から数日たった版を使う。決まり (06 章) にするかはユーザーと相談する。
- 実機 (Galaxy Tab SM-X400、Android 16、ポップアップ表示) に assembleRelease の APK を入れて確認した。
  - 以前のデバッグ版 (別の鍵で署名) は上書きできなかったため、ユーザーの了承を得て削除してから入れた。
  - 起動・ログイン画面の表示: 問題なし。
  - OAuth: ユーザーがログインし、外部ブラウザから redocean に戻ってタイムラインが表示された。
  - スレッドの「先頭の投稿へ」(#129): 返信を開くと返信の位置までスクロールし、ボタンが出た。押すと先頭の投稿へ戻り、ボタンが消えた。
  - Android の戻る操作: アプリを終了せず、ホームに戻った。
  - ログに強制終了・JavaScript のエラーはなかった。
  - 未確認: ステータスバーとの重なり (ポップアップ表示のため)、外部リンク、通知・予約投稿の通知、ファイルの書き出し・動画のダウンロード。
