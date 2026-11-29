# 06 セキュリティ・プライバシー

- **ログイン**: OAuth (おすすめ) またはアプリパスワード。パスワードは保存しない。
  - OAuth: トークンと DPoP の鍵は SDK が IndexedDB に保存する。ログアウト時は revoke する。
  - アプリパスワード: セッショントークンだけを localStorage に保存する。
  - 旧版が平文で保存したパスワードは、起動時に削除する (`legacyMigration`)。
- **CSP**: 本番ビルドで `csp.config.ts` の内容を meta タグに入れる (`vite.config.ts` のプラグイン)。
  - 入れる場所 (`<meta charset>`) が見つからないとビルドを失敗させる。以前は置換が黙って空振りし、本番に CSP がなかった (#139)。
  - CSP を効かせた E2E (`e2e/csp.cjs`) を CI で実行する。外部のスクリプトや接続先を足すときは CSP も見直す。
  - インラインスクリプトは使えない。
  - 外部スクリプトは Google Analytics のみ。
- **URL**
  - 外部リンクは `safeHttpUrl` で http(s) だけを許可する。
  - `target="_blank"` には `rel="noopener noreferrer"` を付ける。
- **アクセス解析**: ハンドル・投稿 URI・検索語を含む URL を送らない。
- **設定の同期**: 公開レコードなので、秘密を入れない (04 章)。読み込む値は型と形式を検証する。
- **外部データ**
  - 他人が書いたレコードや AppView の値は、表示前に検証・エスケープする。
  - Vue のテンプレートで `v-html` を使わない。
- **秘密情報**: API キー・トークンをコミットしない。CI のシークレットはビルド時の環境変数としてのみ渡す。
- 依存の脆弱性で修正できないものは、影響を評価して TODO の見送り欄に記録する (例: #13 zod)。
- 脆弱性の報告先は GitHub の Security Advisories。

## 必ず行うチェック

- **CI (`.github/workflows/security.yml`)**: PR・main へのプッシュ・毎週月曜に実行する。
  - `npm audit` (`npm run audit`): 重大度 high 以上で失敗する。
    - 修正できない既知の指摘は、`scripts/audit-check.mjs` の `ALLOWED` に理由と TODO 番号を書いて除外する (例: zod、#13)。
  - gitleaks: 秘密情報 (API キー・トークンなど) がコミットに入っていないか、履歴全体を調べる。
  - CodeQL (`security-extended`): JavaScript / TypeScript の静的解析。結果は GitHub の Security タブに出る。
- **PR を出す前のセキュリティレビュー**: `reviewer` エージェントに、セキュリティの観点に絞ってレビューを依頼する。
  - 観点: XSS (v-html・外部データ・URL のスキーム)、外部データ・ファイルの解析での DoS、他人のレコードを書き換えないか、公開の同期や localStorage に載せてよいか、複数アカウントでの取り違え、破壊的な操作の確認。
  - 指摘 (高・中) は直してから PR を出す。直さないものは理由を議事録に書く。

## Android アプリの署名鍵 (#149)

- 署名鍵はリポジトリに入れない (`*.jks`・`*.keystore` は .gitignore 済み)。GitHub の Environment「android-release」(main だけに制限) のシークレットに置く。
- 鍵を使うのは `android.yml` の `sign` ジョブだけ。このジョブはチェックアウトせず、npm・Gradle・キャッシュを使わない。鍵は一時ファイルに書き出し (umask 077)、終わったら必ず消す。パスワードはコマンドラインに出さない (`apksigner --ks-pass env:…`)。
- PR では鍵を使わない (デバッグ用ビルド)。署名したものは、デバッグ不可であること・証明書 (`ANDROID_CERT_SHA256` があれば) を確かめてからリリースする。
- 残る危険: 署名する中身 (リリース用ビルド) は、npm・Gradle の依存が動く `apk` ジョブで作る。依存が乗っ取られると、悪意のある APK が正規の鍵で署名されうる (鍵そのものは漏れない)。依存の固定 (package-lock・版の固定)、`npm run audit`、Gradle wrapper の検証で抑える。
