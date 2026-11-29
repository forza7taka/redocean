# 5〜10 枚の画像投稿 (TODO #95)

- 日付: 2026-11-29
- 議題番号: 38

## 要望

- 公式アプリへの要望 (bluesky-social/social-app #10339: 👍 79、#10828: 👍 4)。公式アプリは対応済み。
- redocean はギャラリーの表示には対応していたが、投稿は 4 枚までだった。

## 仕様の確認

- `app.bsky.embed.gallery` (@atproto/api 0.32.9 の lexicon)
  - `items` の maxLength は 20。ただし「作成画面では 10 枚をソフト上限にする」と説明にある。
  - 各画像 (`#image`) は `image` (image/*、maxSize 2,000,000)・`alt`・`aspectRatio` がすべて必須。
  - 投稿の `embed` と、引用の `recordWithMedia` の `media` のどちらにも入る。

## 検討

- 4 枚までは従来の `app.bsky.embed.images` のままにした。ギャラリーに対応していないクライアントでも表示できるようにするため。
- 5 枚以上だけ `app.bsky.embed.gallery` で送る。上限は lexicon の説明に従って 10 枚。
- 画像 1 枚の大きさの上限は、これまでどおり 1,000,000 bytes (古い PDS との互換性のため。image.ts の説明のとおり)。
- 対応していないアプリでは 5 枚以上の投稿が表示されないことがあるため、任意機能にして、設定の説明にもそう書いた。

## 実装

- `src/lib/image.ts`: `MAX_GALLERY_IMAGES` (10) と `imageEmbedOf()` (4 枚まで images、5 枚以上 gallery。11 枚以上は作らない)。
- `src/views/ComposeView.vue`: 付けられる枚数を `settings.features.galleryPost` で 10 / 4 に切り替え、送るときに `imageEmbedOf()` を使う。引用にも付けられる。
- `src/lib/post.ts`: 「ALT のない画像を隠す」と「画像・動画のみ」の判定が、ギャラリーの投稿も見るようにした (これまで見落としていた)。
- 任意機能 `settings.features.galleryPost` (既定オン、まとまりは post)。文言は全 7 言語。

## 確認

- `npm run check` (330 テスト) が通った。
  - 1・4・5・10 枚で作った投稿レコードが lexicon (`assertValidRecord`) に合うことをテストした。
- モック PDS の E2E (`e2e/compose-media.cjs`) に追加した確認がすべて通った。
  - 11 枚選ぶと 10 枚まで付き、追加ボタンが無効になる。
  - 10 枚をアップロードし、gallery の投稿レコードが lexicon に合い、各画像に aspectRatio が付く。
- 10 枚付けた投稿画面を 320px・390px で撮影した。axe 違反 0・横スクロールなし。
- 実アカウント・Android アプリ版では未確認。
- reviewer エージェントのレビュー: 高はなし。
  - 中: プロフィールのメディアタブのグリッド (`src/lib/mediaGrid.ts`) がギャラリーを扱っておらず、5 枚以上の投稿が消えていた。gallery の最初の画像と枚数を出すように直し、テストを足した。
  - 低: 付けたあとに設定で上限を下げた場合は送らないようにした。引用に付けたギャラリーの lexicon のテストを足した。日本語の設定の説明を「最大 10 枚」に直した。
