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
- 脆弱性の報告先は GitHub の Security Advisories (外部の人は LAN 内の GitLab に届かないため、GitHub に残す)。

## 必ず行うチェック

- **CI (`.github/workflows/security.yml`)**: GitHub で、main への同期のあと・GitHub の PR (Dependabot など)・毎週月曜に実行する。
  - GitLab CI に移すまでの間 (#265)、`main` へ送る前には動かない。送る前 (MR を作るときはその前) に手元で `npm run audit` と、全コミットの秘密情報の確認をする (範囲とやり方は 01 章の「コミット・MR」)。
  - `npm audit` (`npm run audit`): 重大度 high 以上で失敗する。
    - 修正できない既知の指摘は、`scripts/audit-check.mjs` の `ALLOWED` に理由と TODO 番号を書いて除外する (例: zod、#13)。
  - gitleaks: 秘密情報 (API キー・トークンなど) がコミットに入っていないか、履歴全体を調べる。
  - CodeQL (`security-extended`): JavaScript / TypeScript の静的解析。結果は GitHub の Security タブに出る。GitHub の機能なので、移行後も GitHub に残す。
- **Dependabot**: PR は GitHub でマージしない。変更を手元に取り込み、GitLab の `main` へ送る。
- **`main` へ送る前のセキュリティレビュー**: `reviewer` エージェントに、セキュリティの観点に絞ってレビューを依頼する。
  - 観点: XSS (v-html・外部データ・URL のスキーム)、外部データ・ファイルの解析での DoS、他人のレコードを書き換えないか、公開の同期や localStorage に載せてよいか、複数アカウントでの取り違え、破壊的な操作の確認。
  - 指摘 (高・中) は直してから送る。直さないものは理由を議事録に書く。

## Android アプリの署名鍵 (#152)

- 署名鍵はリポジトリに置かない。鍵はひとつで (2026-12-29 に作り直した)、GitLab のビルド・GitHub の予備のビルド・Google Play のアップロード用の鍵・Play のアプリ署名鍵のすべてに同じものを使う (ユーザーの判断。議事録 70)。以前の暫定の鍵 (公開) は 2026-12 にやめ、リポジトリから消した。その鍵や、作り直す前の鍵の指紋を App Links の `assetlinks.json` に入れない。
- **鍵の一覧と、作成・登録・交換の手順は GitLab の `forza7/signing` の README が正。** このリポジトリには写さない。
- GitHub では、鍵を Environment「android-release」(main だけに制限) のシークレット `ANDROID_UPLOAD_*` に置き、android.yml の sign ジョブで署名する。sign ジョブはチェックアウトも npm・Gradle も動かさない。鍵は一時ファイル (umask 077) に書き出して必ず消し、パスワードはコマンドラインに出さない。
- GitHub の予備 (android.yml) では、署名した証明書の照合はしない (ユーザーの判断)。GitLab では共通の CI が指紋を照合する。デバッグ不可であること、署名前の AAB に既に署名が入っていないことは確かめる。
- GitLab でも、鍵は `main` (保護ブランチ) と `vX.Y.Z` (保護タグ) のパイプラインにだけ渡し、ログに出さない。渡し方は `forza7/signing` に従う (見直しは #272)。GitLab の設定はこのリポジトリにないので、`forza7/signing` と GitLab の画面で確かめる。
- ストアへの提出 (`vX.Y.Z` のタグ。#270) でも、鍵は必要なジョブにだけ渡す (Android の定義は共通の CI にある。`v*` は保護済み。#272)。GitLab では Google Play の鍵を変数の Environment scope で、GitHub は Environment「ios-release」「app-store」で絞る。鍵の一覧は docs/store-release.md。
- ふだんのビルドと署名は GitLab で行う。GitHub の android.yml は手動だけの予備で、同期や PR では動かない。
- Play のアプリ署名鍵も同じ鍵にするので、Play から入れたアプリと、同じ鍵で署名した APK は署名が一致する。鍵を替えると、APK の利用者は入れ直しになる。
- 残る危険: 鍵がひとつなので、漏れると Play 版と APK の両方に影響する。アプリ署名鍵でもあるため、アップロード用の鍵のリセットだけでは済まない。漏れた疑いがあれば、GitLab と GitHub の両方の鍵を消して署名を止める (先に控えがあることを確かめる)。
- 残る危険: GitLab のミラー用の SSH 鍵は GitHub の `main` とワークフローに書けるので、GitLab のサーバーや、`main` にプッシュ・マージできるアカウントや鍵が乗っ取られると、公開サイトの改ざんや署名鍵の持ち出しにつながる (GitLab にも同じ署名鍵がある)。鍵は redocean だけに使い、漏れた疑いがあれば GitHub から消して作り直す。GitLab の `main` は force push を禁止し、プッシュできる鍵とマージできる人を絞る (#266・#282)。
- 残る危険: 署名する中身は npm・Gradle の依存が動くジョブで作るので、依存が乗っ取られると悪意のある APK が署名されうる。依存の固定、`npm run audit`、Gradle wrapper の検証で抑える (検証は android.yml にあり、GitHub では手動の実行のときだけ動く。GitLab で行っているかは未確認)。

## 事故が起きたとき

- セキュリティ事故を起こした・見つけたときの報告は、CLAUDE.md の「必ず守ること」の手順 (議事録 60) に従う。秘密の値は書かず、公開の場所には書かない。
