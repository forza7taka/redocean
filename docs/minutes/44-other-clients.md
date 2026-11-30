# ほかのクライアントとの機能の比べ合わせ (TODO #162〜#204)

- 日付: 2026-11-30
- 議題番号: 44

## 要望

- ユーザーから: ほかのアプリにあって redocean にない機能のチェックは終わったか。
  - それまでは公式アプリへの要望 (議事録 17・19・26・28) と Scrapbox の wiki の一部 (議事録 41) が中心で、ほかのクライアントは数えるほどしか見ていなかった。

## 調べ方

- researcher エージェント 4 つで、次のクライアントを同時に調べた。公式サイト・GitHub の README とソース・文言ファイル・リリースノート・ストアの説明・紹介記事から。
  - TOKIMEKI・Klearsky (日本の Web クライアント)
  - deck.blue・SkyFeed・Bluesky Overhaul (デッキ・フィード作成・拡張)
  - Graysky・Skeets・Openvibe (モバイル)
  - Ouranos・Flashes・Skywalker・Blacksky
- redocean にあるかは、README・docs/todo.md・src の grep で確かめた。

## 確認できなかったこと

- どのクライアントも実際には触っていない。機能は文書・ソース・文言から読み取ったもの。
- deck.blue の公式サイトと Patreon は 403 で読めず、検索の抜粋 (二次情報) が中心。SkyFeed は公式ブログ (2023) と解説記事。
- 公式アプリにあるかは、todo.md の記録で確かめたもの以外は推測を含む (TODO の「公式アプリ」欄の「不明」はそのまま)。
- Sora や日本語の比較記事 (機能まで比べたものが見つからなかった) は調べきれていない。

## 開発の状況 (2026-11 時点)

- 開発が続いている: TOKIMEKI、Klearsky、Graysky (v3.0、OAuth 対応)、Skeets、Openvibe、Flashes、Skywalker、deck.blue。
- ほぼ止まっている: Ouranos (2025-11 が最後)、Bluesky Overhaul (2024-10 にアーカイブ)。

## 判断

### TODO に足したもの (公開 API・lexicon・端末側だけで作れる)

- #162〜#197: 投稿の URL を貼ると引用、フォロー数などを隠す、デッキの列の種類 (いいね・ブックマーク・チャット・ギャラリー)、予約リポスト、スレッドの通し読み、プロフィール内の検索、低データモード、返信をいいね数で絞る、通報の送り先、合成タイムライン、定型文、タイムフィード、ハンドルの変更履歴、引用を剥がす、別アカウントでいいね、DM の返信、グループの招待リンク、通知の受け取り条件、ライブ配信の状態、Atmosphere、障害状況、画像の貼り付け、ホバーでプロフィール、設定の検索、同じ URL の投稿、画像の保存、動画の字幕、画像の編集、古い順、文字の大きさ、ドメインのミュート、認証者の一覧、スレッドの連番、古い投稿を薄く、再生速度。
- #198〜#203 は要検討: AppView の切り替え、2 要素認証などの変更、Jetstream のリアルタイム更新、端末内 OCR の ALT、表示文字と URL が違うリンク、YouTube の埋め込み。それぞれ、OAuth の範囲・CSP・外部への送信・なりすましのおそれを先に確かめる。

### 見送り (#204)

- サーバーが要る: 投票、非公開リスト・クラウドブックマーク、サーバーでの AI の ALT、テーマストア・フィードビルダー、株価、Lightning の Zap。
- 公開 API ではできない: 他人のいいね一覧 (getActorLikes は本人だけ)、自分をブロックした人 (逆引きできない)。
- Bluesky の範囲外・独自仕様: 複数 SNS の統合、RSS の購読 (外部サイトの取得に中継が要る)、Blacksky の限定公開投稿、Flashes の独自機能 (ストーリーズ・場所・ポートフォリオ。lexicon の形が分からない)、音楽リンクの変換。
- 並び順を乱す: 投稿日時の任意指定。
- 投稿の編集は #59・#120 のまま (レコードを上書きすると反応の数が消える。Klearsky も危険な機能と明記)。

### 既存の TODO に出典が増えたもの

- #104 リポスト・引用を隠す: TOKIMEKI・Klearsky・Skywalker・deck.blue。lexicon の `app.bsky.graph.muteActor` に onlyReposts / onlyQuoteposts がある (AppView が反映するかは未確認)。
- #114・#126 通知の絞り込み: TOKIMEKI・Klearsky・Skeets・Flashes・Skywalker・deck.blue。
- #128 言語で絞る: TOKIMEKI・deck.blue。#118 閲覧数: Klearsky。#117 おすすめに載せない申告: Flashes・Skywalker。
- #119 リンクを開く前の確認: Klearsky。#125 引用の人気順: Skywalker。#76 自分が入っているリスト: Skywalker。
- #103・#106 複数アカウント: Skywalker・TOKIMEKI。#159 翻訳: Graysky・Skywalker (DeepL)、TOKIMEKI (ブラウザ内蔵の Translator API。中継も API キーも要らない案として #159 に追記)。
- #99 配色・テーマ (見送り): ほとんどのクライアントが対応している。需要は大きいので、DADS との兼ね合いで再検討してもよい。
