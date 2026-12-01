# DM の返信・グループチャットの管理 (TODO #178・#205)

- 日付: 2026-12-01
- 議題番号: 50

## 要望

- ユーザーから「全部進めて」(優先度 A。進め方は議事録 48)。公式アプリとの DM の違い (議事録 44) のうち目に見えるもの。

## 設定の扱い

- どちらも公式アプリにある DM の基本の操作なので、切り替えは足していない。DM 自体は従来どおり `features.chat` で切り替わる。

## #178 DM の返信

- メッセージのメニューの「返信」で、`sendMessage` の `message.replyTo = { messageId }` を付けて送る (lexicon `chat.bsky.convo.defs#replyRef`)。ロック中・削除済み・システムのメッセージには出さない。
- 入力欄の上に返信先を出し、取り消せる。押したときの返信先で送る。
- 受け取ったメッセージの返信先を吹き出しの中に引用で出す (messageView・deletedMessageView・messageBeforeUserJoinedGroupView。形を確かめてから出す)。押すとそのメッセージへ移り、なければ古いメッセージを 5 ページまで読んで探す。
- ReplyTargetNotFound のときは返信をやめ、本文を残して送り直せるようにする。

## #205 グループの管理

- getConvoMembers・group.addMembers・removeMembers・editGroup・convo.unlockConvo。
- 管理できるのは作成者 (owner) だけ (サーバも InsufficientRole で拒否する)。自分と作成者は削除の対象に出さない (自分は「退出」で抜ける)。
- 確認のダイアログはメンバーの削除とロックの解除だけ。名前の編集と追加は戻せるので確認しない。
- ロックの解除は `locked` のときだけ。`locked-permanently` とモデレーションによるロックは解除できない (理由を出す)。
- グループ名は 1 文字以上・50 書記素・500 バイトまで。追加は `memberLimit - memberCount` 人まで。
- ロックする操作 (lockConvo) は管理の画面に入れていない (退出のときだけ使う)。

## レビュー (reviewer)

- 高はなし。セキュリティの指摘もなし (権限はサーバの InsufficientRole が持ち、画面の判定は表示を絞るだけ)。基本機能として切り替えを付けない判断も妥当とされた。
- 中 (直した): メンバーの追加の失敗理由 (NotFollowedBySender・UserForbidsGroups・BlockedActor など) が英語のまま出た → 7 言語の文言を足し、1 人のときは名前入りで知らせる。ブロックの関係・chatDisabled の人は検索結果で選べないようにした。
- 低 (直した): 返信先を探す途中の読み込み失敗でエラーが何度も出る、利用者の読み込みと重なると早まって「見つからない」、名前の保存中の入力が消える、追加した人数の表示、返信できるかの判定。

## 確認

- `npm run check`。`e2e/chat-reply.cjs`・`e2e/chat-group.cjs` (PC・390px・320px、axe 0)。送る内容が lexicon の検証を通ること。
- いじわるな場合: 返信先が消えた・会話にない・削除済み、送信の失敗、二重押し、作成者でない人、サーバの拒否、名前の上限ちょうど・超え、メンバーが上限。
- 実際のチャットサービスでは未確認 (replyTo の実際の形、ロック中の removeMembers)。
- 既存の問題: 320px でトーストが左右で切れる (#155)。
