# 03 Bluesky / AT Protocol

## 基本

- 公式 SDK `@atproto/api` を使う。
  - リッチテキスト: `RichText.detectFacets`
  - モデレーション: `moderatePost` / `moderateProfile`
  - 書記素数: `RichText.graphemeLength`
- 上限値は lexicon から確認して定数にする。
  - 確認方法: `node -e "const {lexicons}=require('@atproto/api');console.log(JSON.stringify(lexicons.getDef('NSID')))"`
- `app.bsky.unspecced.*` は廃止されうる。
  - 使う場合は失敗しても画面が成り立つようにする (例: トレンド)。
  - 廃止された `getPopular` は使わない (issue #96)。「話題」は公式の Discover フィードを表示する。
- 書き込むレコードは lexicon の検証を通す形にする。
  - E2E では `lexicons.assertValidRecord` で確認する。
  - TID・CID・datetime の形式に注意する。
- 公開 AppView (`public.api.bsky.app`) は、認証なしでは一部 API (searchPosts など) が結果を返さない。

## ログイン

- **OAuth (おすすめ)**: `src/lib/oauth.ts` (動的に読み込む) と `src/lib/oauth-env.ts` (設定)。
  - 本番の client_id: `https://redocean.forza7.org/client-metadata.json` (`public/client-metadata.json`)
    - 内容はアプリ内の `CLIENT_METADATA` と一致させる。テストで確かめる。
  - 戻り先: 本番のオリジンのルート (fragment)。起動時 (bootstrap) に `#code=` を処理する。
  - 権限: `atproto transition:generic transition:chat.bsky`
    - 権限を足すときは、client-metadata とループバックの両方に反映する。
  - 開発は 127.0.0.1 で開いたときだけループバック クライアントを使う (戻り先が 127.0.0.1 固定のため、localhost から始めると state が見えず失敗する)。
    client_id のクエリで戻り先と権限を宣言する。
  - 戻り先のパスは `safeRedirectPath` で検証する (`//`・`/\\` など他のオリジンへ出るものを拒否)。
  - オフラインやサーバの一時的な不調ではログアウトにしない。失効・取り消し (`isOAuthSessionGone`) のときだけログアウト扱い。
  - トークンと DPoP の鍵は SDK が IndexedDB に保存する。アカウントには `oauth: true` だけを持つ。
- **アプリパスワード**: `AtpAgent`。セッション (JWT) を accounts ストアに保存する。
- 画面側は共通の `Agent` 型で扱う (`useAgent()`)。DID は `agent.did` / `agent.assertDid` で得る。
- ログイン中かどうかは `isSignedIn(account)` で判定する。

## 主な機能と仕様

| 機能 | API / レコード | 上限・注意 |
|---|---|---|
| 投稿 | app.bsky.feed.post | 300 書記素、画像 4 枚 |
| 返信・引用の制限 | threadgate / postgate | 初期値は Bluesky の「投稿の既定設定」 |
| 下書き | app.bsky.draft.* | サーバ保存。本文と設定のみ (画像は保存しない) |
| ブックマーク | app.bsky.bookmark.* | |
| DM | chat.bsky.convo.* / chat.bsky.group.* | 本文 1000 書記素、リアクション 1 書記素、グループ名 50 書記素。下記参照 |
| DM の受信設定 | chat.bsky.actor.declaration (rkey self) | allowIncoming 既定 following |
| スターターパック | app.bsky.graph.starterpack + list (referencelist) + listitem | 名前 50・説明 300 書記素、フィード 3。メンバー 150 (作成者を含む) |
| まとめてフォロー | app.bsky.graph.follow (via にスターターパック) | applyWrites |
| 新着通知の購読 | app.bsky.notification.putActivitySubscription | |
| 設定の同期 | org.forza7.redocean.settings (rkey self) | 独自レコード。公開されるので秘密を入れない (04 章) |

### DM の注意

- 呼び出しは `atproto-proxy` ヘッダーで PDS 経由で行う。
- アプリパスワード作成時に「ダイレクトメッセージへのアクセスを許可」が必要。
  - 権限がないと `InvalidToken` などのエラーになるため、`isChatPermissionError` で判定して案内する。

## できないこと (見送り)

- サーバ・プロトコル側の対応が必要なものは TODO の「見送り」欄にある (#56〜#62)。
  - 例: 投稿の編集、鍵アカウント、2 要素認証。
- 自分が追加されたリストの逆引きは、公式 API ではできない (#76)。
