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
- `npm run check`: ユニットテスト 34 件 (OAuth の設定 4 件を追加)。
- `npm run e2e`: アプリパスワード (モック) のログインと主要画面が、従来どおり動くこと。
- GitHub Actions での E2E の実行は、PR を作った後に確認する。
