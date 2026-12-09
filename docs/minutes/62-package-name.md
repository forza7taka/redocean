# 62. Android のパッケージ名を変える (#238)

- 日付: 2026-12-09
- 関係する TODO: #238

## 決めたこと

- Android のパッケージ名 (applicationId。Google Play での名前) を `org.forza7.redocean` から `jp.forza7.app.redocean` に変える (ユーザーの判断)。Play Console にはまだ上げていないので、今なら変えられる。最初のアップロードのあとは変えられない。
- 次は変えない。
  - OAuth の戻り先のスキーム `org.forza7.redocean:/callback` (client-metadata-android.json の redirect_uris・AndroidManifest の intent-filter・src/lib/oauth-env.ts)。スキームはパッケージ名と別でよく、変えるとログインの設定 (公開中の client metadata) も変えることになる。
  - レコード・スペースの名前 (`org.forza7.redocean.*`)。公開サイトのドメイン forza7.org に結び付いた NSID で、変えると保存済みのデータが読めなくなる。
  - Java のパッケージと namespace (`org.forza7.redocean`)。applicationId とは別にでき、変える必要がない。
- 変えたもの: android/app/build.gradle の applicationId、capacitor.config.ts の appId、strings.xml の package_name、Play Console 向けの文書と署名の README。FileProvider の authorities は `${applicationId}` から作るので自動で変わる。

## 影響

- GitHub のリリースの APK は、パッケージ名が変わるので別のアプリ扱いになる。前の版 (org.forza7.redocean) は自動では消えないので、手で削除してから入れる。鍵の変更 (議事録 61) で入れ直しはどのみち必要だった。

## 確かめたこと

- 手元で `build:android`・Robolectric のテスト・署名前の APK と AAB のビルドが通り、APK のパッケージ名が jp.forza7.app.redocean であることを確かめた。
- 前の版 (org.forza7.redocean) を残したまま新しい版を入れると、両方が同じスキームを受けるので、ログインの戻りで古いアプリが選ばれることがある。前の版は先にアンインストールする (リリースの説明文の「一度削除してから入れてください」と同じ)。

## セキュリティレビュー (reviewer)

- 高: tests/android.test.ts の appId の期待値が古いままだった。直した。中はなし。
- スキーム・FileProvider (`${applicationId}` から作る)・通知・CI にパッケージ名の決め打ちはなく、問題なし。
