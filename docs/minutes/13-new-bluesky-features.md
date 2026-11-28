# Bluesky の新機能への対応

- 日付: 2026-11-28
- 議題番号: 13

**依頼**
- Bluesky の新機能があれば、それを使えるよう実装する。

**調査**
- 導入済みの `@atproto/api` (0.32 系) の lexicon を確認し、redocean で未対応の機能を洗い出した:
  bookmark / draft / threadgate・postgate / verification / actor.status (ライブ) / actor.link /
  notification.activitySubscription / graph.muteThread・getKnownFollowers / feed.getQuotes・getLikes・getRepostedBy /
  unspecced.getTrends / video (分割アップロード) / chat (DM・グループ) / starterpack / contact / ageassurance。

**決定事項**
- 今回実装: ブックマーク、返信・引用の制限、下書き、プロフィール拡張、新着投稿の通知、スレッドのミュート、
  プロフィールへの固定、いいね・リポスト・引用の一覧、トレンド。
- 見送り (TODO #30〜#32): 動画の投稿、DM、スターターパック等。いずれも別サービスとの連携や画面一式が必要で規模が大きい。

**実施内容**
- ブックマーク: 投稿の操作バーにボタン、`/bookmarks` 画面、ナビに追加。
- 投稿画面: 「返信と引用の設定」(誰でも / 返信不可 / メンション・フォロー中・フォロワーのみ、引用不可)。
  Bluesky の「投稿の既定設定」(postInteractionSettingsPref) を初期値にし、投稿と同じレコードキーで threadgate / postgate を作成。
  threadgate はスレッドの最初の投稿のみ。制限の設定に失敗しても投稿は完了扱い (二重投稿防止)。
- 下書き: サーバ保存 (app.bsky.draft)。画像は端末内参照しか保存できないため本文と設定のみ。下書きから投稿すると削除。
- プロフィール: 認証バッジ (認証済み / 信頼された認証者。設定でバッジを隠している場合は非表示)、代名詞 (編集も可)、
  Web サイト・リンク、ライブ配信中の表示、「フォロー中の○○さんがフォロー」、新着投稿の通知の購読。
- 投稿メニュー: スレッドの通知のミュート、プロフィールへの固定 (自分の投稿)、いいね・リポストしたユーザー、引用した投稿の一覧。
- 検索画面: 検索語がないときにトレンドを表示し、トレンドのフィードを開ける。

**検証**
- モック PDS で E2E: ブックマーク作成・一覧、スレッドミュート、いいね/引用一覧、返信不可・引用不可での投稿
  (threadgate `allow: []` と postgate `disableRule` が投稿と同じ rkey で作成されることを確認)、下書きの保存・一覧・投稿後の削除、
  トレンド表示、認証バッジ表示。axe-core で新しい画面も含め違反 0 件。ユニットテスト 20 件。
- 検証中に見つかったモック側の不備 (下書き id が TID 形式でない、CID の形式が不正) は SDK の応答検証で検出されたもので、アプリの不具合ではない。
