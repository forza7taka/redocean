# 64. Capacitor を 9 にそろえる (#241)

- 日付: 2026-12-12
- 関係する TODO: #241

## 経緯

- Dependabot の PR (#155〜#158) で、Capacitor の core・cli・browser・local-notifications だけが 9 になり、android (8.6.3) と app (8.1.2) が 8 のまま main にマージされた。@capacitor/android 8 が core 8 を求めるため、`npm ci` が ERESOLVE で失敗し、main のワークフローが全部止まった。
- ユーザーの判断 (選択肢「全部 9 にそろえる」) で、8 に戻さず、全部 9 にして公式の移行の手順 (https://capacitorjs.com/docs/updating/9-0) を当てた。

## したこと

- Capacitor: core・android・cli 9.2.0、app 9.0.2、browser 9.0.2、local-notifications 9.0.0 (完全一致で固定)。
- `npx cap migrate` を実行した (npm install の段は失敗したので、先に手で入れた)。道具が変えたもの:
  - AGP 9.4.1、Gradle 9.8.2 (wrapper の jar とスクリプトも作り直し、配布物の SHA-256 も新しい版のものにした)。
  - minSdk 24 → 26、compileSdk・targetSdk 36 → 37 (targetSdk は app/build.gradle から消し、compileSdk から決まる)。androidx core 1.19.1、cordova-android 15.1.0。
  - MainActivity で edge-to-edge を有効にする (`EdgeToEdge.enable(this)`)。余白は Capacitor が既定の 'native' で扱う。redocean は `--safe-area-inset-*` の CSS 変数を使っていないので、設定は要らない。
  - Cordova のプラグインは使っていないので、capacitor-cordova-android-plugins の参照を消した。
  - proguard-android.txt (AGP 9 で消えた) を proguard-android-optimize.txt にした。
- 手で直したもの:
  - app/build.gradle で使う変数 (robolectricVersion・androidxTestCoreVersion) も先頭で宣言した (Gradle 10 で暗黙の参照はエラーになる)。
  - **R8 (minifyEnabled) は false のまま**。道具は true にするが、縮小するとプラグインの読み込みなどで実機でしか分からない壊れ方をしうるため、今までどおりにした。使うなら別の TODO で実機で確かめてから。
  - Capacitor 9 は Node.js 24 以上が必要なので、ワークフロー 4 つの node-version を 22 → 24、package.json の engines を >=24 にした。

## 影響

- Android 7.x (API 24・25) の端末では、新しい版を入れられなくなる。

## 確かめたこと・確かめていないこと

- 手元で `build:android`・Robolectric のテスト・リリース用の APK と AAB のビルドが通った。APK は minSdk 26・targetSdk 37、パッケージ名 jp.forza7.app.redocean。
- 実機 (edge-to-edge の表示・OAuth の戻り・通知・ブラウザの起動) では確かめていない。

## セキュリティレビュー (reviewer)

- 高はなし。gradle-wrapper.jar と配布物の SHA-256 は公式の値と一致。マニフェスト (exported・バックアップ・独自スキーム)・WebView の設定は変わっていない。CI の成果物のパスも AGP 9 と合っている。
- 中 (直した): Dependabot が Capacitor をパッケージごとの PR に分けるので、同じ事故がまた起きうる。`@capacitor/*` を 1 本の PR にまとめ、メジャー更新は Dependabot に出させず手で行う (cap migrate が要るため)。
- 低 (直した): targetSdk を明示した (書かないと compileSdk を上げるだけで黙って上がる)。cli 9 は自分で tar ^8.0.2 を求めるので、tar の固定 (overrides) を消した。
- 低 (残した): edge-to-edge の見た目 (上下の帯の色・キーボード・横向きの切り欠き) は実機で確かめる。Robolectric に edge-to-edge のテストはない。
- 手元の Windows では `npm run audit` (scripts/audit-check.mjs) が npm を起動できずに落ちる (CI の Linux では動く)。`npm audit` を直接実行し、high は除外済みの zod だけであることを確かめた。
