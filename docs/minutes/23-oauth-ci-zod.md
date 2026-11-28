# OAuth ログイン・CI での E2E・実アカウント確認・zod (TODO #11〜#14)

- 日付: 2026-11-28
- 議題番号: 23

**要望**
- TODO #11〜#14 を進める。

**#11 OAuth ログイン**

仕様と方式
- AT Protocol の OAuth を使う (公式 SDK `@atproto/oauth-client-browser`)。
  - ブラウザだけで動く公開クライアント (token_endpoint_auth_method: none、DPoP)。
- client_id は公開 URL の `https://redocean.forza7.org/client-metadata.json`。
  - `public/client-metadata.json` を置き、アプリ内の設定 (`src/lib/oauth-env.ts`) と一致することをテストで確かめる。
- 戻り先は `https://redocean.forza7.org/` (fragment モード)。
  - GitHub Pages の SPA でも、ルートなら 404 経由のリダイレクトが要らない。
- 権限は `atproto transition:generic transition:chat.bsky`。
  - アプリパスワードと同等の操作に加えて、DM も使う。
- 開発時 (127.0.0.1 / localhost) は「ループバック クライアント」を使う。
  - client_id のクエリで戻り先と権限を宣言し、metadata の公開を不要にする。
  - SDK の既定では権限が `atproto` だけになり `invalid_scope` で拒否されたため、明示した。
- それ以外のオリジン (プレビュー環境など) では、OAuth の入口を出さない。

実装
- `src/lib/oauth.ts` (OAuth クライアント本体)
  - 大きいため、ログイン時と OAuth のアカウントの再開時だけ動的に読み込む。
  - 軽い設定は `oauth-env.ts` に分けた。
- Agent の扱い
  - 画面側の型を `AtpAgent` から共通の `Agent` に変えた。
  - アプリパスワードは AtpAgent、OAuth は `new Agent(OAuthSession)` を使う。
  - DID は `agent.did` / `agent.assertDid` で得る。
- アカウント
  - OAuth のアカウントは `oauth: true` を持つ。トークンと鍵は SDK が IndexedDB に保存する。
  - ログイン中かどうかは `isSignedIn(account)` で判定する。
  - 失効・取り消し (onSessionDeleted) でログアウト扱いにする。ログアウト時は revoke する。
- 戻りの処理
  - 起動時 (bootstrap) に URL の `#code=` / `#error=` を処理して、そのアカウントでログインする。
  - ログイン前に開こうとしていた画面へ戻る。失敗・キャンセルはログイン画面にエラーを出す。
- ログイン画面
  - 「Bluesky でログイン (おすすめ)」を上に置いた。
  - アプリパスワードのログインは「アプリパスワードでログイン」として残した (独自 PDS・既存の利用者向け)。
- 「redocean について」とプライバシーポリシーに、OAuth と IndexedDB への保存を追記した。

確認
- 開発サーバ (127.0.0.1) で「Bluesky でログイン」を押すと、bsky.social の認可画面 (日本語) へ移動することを確認した。
  - 移動先は `https://bsky.social/oauth/authorize?client_id=...&request_uri=...`。
- 未確認のもの (#12 で確認する)
  - 許可して戻ってきた後の処理: 実際のパスワードが必要なため。
  - 本番の client_id: デプロイ後に Bluesky が metadata を取得できるか。

レビュー (reviewer エージェント) の指摘と対応
- 高: オフライン起動で OAuth のアカウントがログアウト扱いになっていた。
  - 原因: 通信エラーは SDK が `FetchRequestError` に包むため、`TypeError` で判定できない。
  - 対応: 失効・取り消し (`TokenRefreshError` / `TokenRevokedError` / `TokenInvalidError`) のときだけログアウト扱いにした。
  - ログアウト時は、印の有無にかかわらず OAuth のセッションを取り消す。
- 中: 戻りの処理に失敗すると、`#error=` が URL に残っていた。
  - そのため、再読み込みのたびにエラーが出た。
  - 対応: router の最初の遷移で、成功・失敗とも fragment を取り除く (replace)。
- 中: localhost から始めると、戻り先 (127.0.0.1) と IndexedDB のオリジンが違い、必ず失敗していた。
  - 対応: 開発時の OAuth は 127.0.0.1 で開いたときだけ出す。E2E も 127.0.0.1 で開く。
- 中: 戻った直後の設定の読み込みが失敗すると、ログインできているのに「失敗」と表示されていた。
  - 対応: アカウントは有効にし、設定は遷移時に再試行する。
- 低
  - 戻り先の検証で `/\` を拒否した (`safeRedirectPath` に共通化)。
  - PDS の URL を保存するようにした (認可サーバの URL ではなく)。
  - ログアウト状態の OAuth アカウントを押すと、OAuth の欄にもハンドルが入るようにした。
  - 同時の再開を 1 つにまとめた。
  - 同じアカウントでログイン方式を切り替えたとき、前のセッションを終了する。
  - ログイン前の画面を E2E の対象にした。
- テストを追加した: 戻り先の検証、ログイン状態の判定、方式の切り替え時の印。
- 動作の確認
  - `#error=access_denied` の戻りで、エラーが表示され URL から消え、再読み込みでは出ないこと。
  - 認可画面へ移動できること。

**#12 実アカウントでの確認**
- 実アカウントでの確認は、こちらでは行えない (パスワードを扱わない方針)。
- 確認項目を `docs/real-account-check.md` にまとめ、#12 を作業中にした。
  - 項目: ログイン (OAuth・アプリパスワード)、投稿、プロフィール、DM、設定、検索

**#13 zod の脆弱性**
- 内容: GHSA-mrhx-c7xc-m3w5「制約付きの大きなコレクションの検証でメモリを使い切る」。
  - 修正版は zod 4.6.6 以降のみで、3 系には修正がない。
- 最新の @atproto/api (0.32.9) は zod ^3 を要求する。
  - 依存関係の上書き (overrides) で zod 4 にすると、互換性のない API のため SDK が壊れる恐れがある。
- 影響の評価
  - redocean では、SDK がサーバの応答を検証するときに zod を使う。
  - 想定される被害は「悪意ある PDS / AppView の巨大な応答で、このタブのメモリを使い切る」程度。
  - 他人のデータや認証情報には及ばない。
- 結論: 見送り (外部依存待ち)。@atproto/api が zod 4 に対応したら更新する (Dependabot で検知できる)。

**#14 CI での E2E**
- `.github/workflows/e2e.yml` を追加した。PR (main 向け) と main へのプッシュで次を行う。
  - `npm run check`: これまで PR では CI が走らず、マージ後に初めて失敗に気付く状態だった。
  - モック PDS の E2E
- Playwright は版を固定して CI でインストールする (1.63.0)。
- スクリーンショットは artifact として 7 日間保存する。
- E2E は公開 AppView のデータに依存するため、デプロイ (static.yml) の条件にはしていない。

**確認**
- `npm run check`: ユニットテスト 38 件 (OAuth の設定・戻り先・ログイン状態を追加)。
- `npm run e2e`: ログイン前の画面 (OAuth のフォーム) と、アプリパスワード (モック) でログインした主要画面。すべて OK。
- GitHub Actions での E2E の実行は、PR を作った後に確認する。
