---
name: research-requests
description: Bluesky クライアントへの機能要望や、他クライアントの機能を調べて、redocean で実装できるものを TODO に入れる手順。「要望探して」「他のクライアントにない機能は」などで使う。
---

# 機能要望の調査

## 調べる先

- 公式クライアント bluesky-social/social-app の未解決 issue を、👍 の多い順に見る。
  - `gh api -X GET search/issues -f q='repo:bluesky-social/social-app is:issue is:open' -f sort=reactions-+1`
  - 検索の範囲外で取れない場合は、Web 検索と WebFetch を使う。
- bluesky-social/atproto の discussions (ideas)
- 他クライアントの機能: deck.blue、TOKIMEKI、SkyFeed、Graysky、Skyscraper、Klearsky など
- 日本語の記事・投稿 (「Bluesky 欲しい機能」など)

調査が広いときは `researcher` エージェントに任せる。その場合は、除外する既存機能の一覧 (docs/todo.md の完了・未着手) を渡す。

## 振り分け

- **実装できる** (公開 API と端末側の処理で作れる): TODO の未着手欄に追加する。
- **要検討** (外部サービスに頼るなど): TODO に追加し、制約を書く。
- **見送り** (サーバ・プロトコル側の対応が必要): TODO の見送り欄に `[-]` で理由を書く。

## TODO の書き方

- 1 行目: `- [ ] #NN 機能名 (説明)`
- その下に次の項目を書く。
  - 要望: `#issue番号 (👍 数)`
  - 他クライアント: あり / なし / 未確認。各アプリは実際に触っていないなら「未確認」と書く。
  - 実装メモ: 使う API ややり方
  - 制約: できないこと、弱点

## 記録

- 議事録に、調査方法と限界 (確認できなかった範囲)、振り分け、優先度の案を書く (`record-work`)。
- 報告では、需要の大きい順と実装の軽さで優先度を提案する。
