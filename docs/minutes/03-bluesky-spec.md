# フェーズ 2: Bluesky 仕様への準拠 (TODO #2) — `ce1d6dc`

- 日付: 2026-11-28
- 議題番号: 3

**決定事項**
- 公式 SDK `@atproto/api` を全面採用し、XRPC の自前呼び出しを廃止。
- 画面を `src/views`、部品を `src/components/{common,post,layout}` に再構成 (実質的な書き直し)。

**実施内容**
- セッション: AtpAgent に更新・失効を任せる。ハンドル → DID → PDS を解決してログイン。2 段階認証に対応。
- 表示: RichText.segments() で facets を描画。images / video (HLS) / gallery / external / record / recordWithMedia に対応。
- いいね等の状態は post.viewer を使用。レコードキーは AtUri から取得。
- モデレーション: moderatePost / moderateProfile による公式判定。ラベル設定・ミュートワードはサーバ側 preferences に移行。
- 投稿: 300 書記素で判定、detectFacets でメンション解決、返信の root を正しく設定、画像に ALT と aspectRatio。
- savedFeedsPrefV2、廃止 API の置き換え、検索・いいね一覧などを追加。

**検証**
- モック PDS (認証系は偽データ、読み取りは public.api.bsky.app の実データに中継) と Playwright で主要画面を操作。
- 投稿レコードの facets のバイト位置 (日本語・絵文字を含む) が正しいことを確認。
