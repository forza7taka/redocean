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

## Android アプリの署名鍵 (#149・#151)

- **いま (正式リリースまで)**: リポジトリに置いた暫定の鍵 `android/signing/provisional.jks` (公開。パスワードも公開) で、PR も main もリリース用ビルド (デバッグ不可) を署名する。ユーザーの判断による例外 (android/signing/README.md)。
  - 鍵が公開なので、その鍵で署名した偽の APK でも上書きできる。APK はこのリポジトリのリリースからだけ入れるよう案内する。PR の成果物は `redocean-pr<番号>-<版>.apk` にし、fork からの PR の APK は置かない。
  - 同じ鍵のデバッグ用ビルドで上書きできるので、端末に触れられる人ならアプリのデータを読める。デバッグ不可で守れるのは本番用の鍵に替えてから。
  - CI で、暫定の鍵の証明書の指紋と一致するかを確かめる (別の鍵に置き換わったら止める)。この鍵の指紋を App Links の `assetlinks.json` に入れない。
  - この鍵を本番 (正式リリース・ストア) に使わない。
  - Google Play 用の AAB (#227) はこの鍵で署名しない (`-PredoceanUnsignedRelease` で署名前のものを作り、CI で署名がないことを確かめる)。署名前の AAB は成果物に置くだけで、リリースには付けない。
- **Google Play (TODO #227・#228)**: Play アプリ署名を使う (配布用の鍵は Google が持ち、手元で作るのはアップロード用の鍵)。アップロード用の鍵は Environment「android-release」(main だけに制限) のシークレット `ANDROID_UPLOAD_*` に置き、android.yml の sign ジョブで AAB に署名する。sign ジョブはリポジトリの Variables の `ANDROID_UPLOAD_CERT_SHA256` があるときだけ動き (なければスキップ)、署名した証明書がその値と一致するかを確かめる。
- **正式リリースのとき (TODO #152)**: 本番用の鍵を作り、リポジトリに入れず、Environment「android-release」(main だけに制限) のシークレットに置く。署名は、チェックアウトも npm・Gradle も動かさない専用のジョブ (android.yml の sign ジョブ。APK にも署名できるようにしてある) で行う。鍵は一時ファイル (umask 077) に書き出して必ず消し、パスワードはコマンドラインに出さない。署名したら、証明書とデバッグ不可を確かめてからリリースする。切り替え方は android/signing/README.md。
- 残る危険: 署名する中身は npm・Gradle の依存が動くジョブで作るので、依存が乗っ取られると悪意のある APK が署名されうる。依存の固定、`npm run audit`、Gradle wrapper の検証で抑える。

## 事故が起きたとき

- セキュリティ事故を起こした・見つけたときの報告は、CLAUDE.md の「必ず守ること」の手順 (議事録 60) に従う。秘密の値は書かず、公開の場所には書かない。
