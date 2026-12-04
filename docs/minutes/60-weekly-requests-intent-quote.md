# 週次の要望調査と、投稿用リンクでの引用

- 日付: 2026-12-05
- 議題番号: 60

**要望**
- 週次の作業として、新しい要望を調べて TODO に入れ、未着手の TODO から 1 件を実装する。
- 未マージの PR はなかったので、実装 PR を 1 本作る。

**要望の調査 → TODO #235〜#241**
- 調べた範囲
  - forza7taka/redocean の GitHub Issues: 未解決の issue はなく、前回 (2026-11-28) 以降に立った issue もなかった。
  - bluesky-social/social-app: 2026-11-20 以降に立った未解決 issue 17 件 (👍 は最大 4)。需要を 👍 で比べられないため、同じ期間にマージされた PR 59 件 (v1.139・v1.140) から公式アプリの新機能を拾った。
    - 本文は search/issues の結果で読んだ。issue・PR の個別のページとコメントは、このセッションの GitHub の権限の外 (403) で読めなかった。
  - 公式ブログ (11 月以降の新しい記事はなし。最新は 2026-10-30 のモデレーションの受信箱)。
  - SDK @atproto/api 0.32.11 の lexicon と CHANGELOG (`lexicons.getDef` で確認)。
  - Web 検索: 「redocean Bluesky」「Bluesky クライアント 欲しい機能」「Bluesky 要望」、Reddit、Zenn・Qiita・はてな。
- 確認できなかった範囲
  - Web 検索では 2026-11-25 以降の新しい要望の記事・投稿は見つからなかった (2026 年 1 月のロードマップの記事が中心)。redocean への言及もなかった。
  - 5ちゃんねる・Bluesky 上の投稿は、検索で見つからなかった。
  - bluesky-social/atproto の discussions は読んでいない。
  - 他クライアント (deck.blue・TOKIMEKI・Klearsky ほか) の最近の更新は分からなかった。どのアプリも触っていない (状況は「未確認」)。
- 振り分け
  - 実装できる: #235 投稿を DM で送る (公式 PR #12469)、#237 投稿用リンクの at-uri で引用 (公式 PR #12399)、#240 引用した投稿のスレッドの n/m (lexicon)
  - 要検討: #236 モデレーションの受信箱 (tools.ozone.inbox。OAuth の権限と PDS の代理で呼べるか未確認)、#238 新しい投稿検索 API (searchPostsV2。AppView に載っているか未確認)、#239 Atmosphere のアプリの一覧 (unspecced。認証なしでは無効と返る)
  - 見送り: #241 複数の投稿の引用 (social-app #12550。embed.record は 1 件だけで lexicon の変更待ち)
  - 既存の更新
    - #111 (いいねした投稿の検索) に、絞り込みの要望 (social-app #12544) を足した。
    - #112 (投稿を画像に) に、公式アプリが実装したこと (PR #12493) を足した。
    - #118 (閲覧数): 0.32.11 の postView に viewCount がないことを確かめ、「lexicon にある」という記述を直した。
  - 対象外: 閲覧数を消したい (#12479、#118 と重複)、分析 (計測) を減らしたい (#12600、redocean は計測しない)、翻訳ボタンを消したい (#12481、redocean の翻訳は API キーを入れたときだけ)、不具合の報告・翻訳の言語の追加など。
- 出典
  - https://github.com/bluesky-social/social-app/pull/12399
  - https://github.com/bluesky-social/social-app/pull/12469
  - https://github.com/bluesky-social/social-app/pull/12493
  - https://github.com/bluesky-social/social-app/issues/12544
  - https://github.com/bluesky-social/social-app/issues/12550
  - https://bsky.social/about/blog/10-30-2026-moderation-inbox
  - https://alternativeto.net/news/2026/11/bluesky-adds-a-moderation-inbox-and-account-status-in-beta/
- 優先度の案 (需要の大きさ × 実装の軽さ)
  1. #237 投稿用リンクで引用 (公式の新機能。とても軽い) → 今回実装する
  2. #235 投稿を DM で送る (基本的な機能の抜け。中程度)
  3. #125 引用の人気順 (公式の新機能。0.32.11 の getQuotes に sort: latest / top があることを確認。軽い)
  4. #240 引用のスレッドの n/m (表示だけ。とても軽い。ただし AppView が値を返すか未確認)
  5. #236・#238・#239 は、本物のサーバーで呼べるかを確かめてから。
