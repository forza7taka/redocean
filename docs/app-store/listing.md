# App Store の掲載情報 — TODO #289

- 文面と画像は持ち主が確かめた (2027-01-01)。App Store Connect にはまだ入れていない。
- 書き方の決まり (App Store Review Guidelines):
  - 名前・サブタイトル・画像に価格を書かない (2.3.7)。ほかのプラットフォームの名前を書かない (2.3.10)。画像は使っている画面を見せる (2.3.3)。
  - キーワードに、ほかのアプリや他社のサービスの名前を入れない (2.3.7)。Bluesky も入れない。
  - Bluesky の名前は「Bluesky 用の非公式クライアント」のような説明だけに使う。ロゴは使わない。
  - 機能を変えたら、Google Play の文面 ([play-store/listing.md](../play-store/listing.md)) とそろえる。

## 基本情報

| 項目 | 内容 |
|---|---|
| バンドル ID | `jp.forza7.app.redocean` |
| 著作権 | 2026 forza7taka |
| サポート URL | https://app.forza7.jp/redocean/ios/ (英語は https://app.forza7.jp/redocean/ios/#en) |
| プライバシーポリシー URL | https://redocean.forza7.org/privacypolicy (今のまま。https://app.forza7.jp/redocean/ios/privacy に説明がそろったら変える。#286) |
| 使用許諾 (EULA) | Apple の標準のもの (独自のものは登録しない) |
| カテゴリ | ソーシャルネットワーキング |
| 価格 | 無料 (アプリ内課金なし) |
| 第一言語 | 日本語。英語を足す |

- サポート URL は、iPhone・iPad アプリ版のページ。問い合わせ先のメールアドレスがページの上と下に出ている (審査の決まり 1.5)。ページの直し方は [policy/README.md](../policy/README.md)。

## 短い項目

| 項目 (上限) | 日本語 | 英語 |
|---|---|---|
| 名前 (30 文字) | redocean | redocean |
| サブタイトル (30 文字) | Bluesky 用の非公式クライアント | Unofficial client for Bluesky |
| プロモーション用テキスト (170 文字) | デッキ表示で複数のタイムラインを並べて読み、予約投稿や下書きで落ち着いて書けます。使わない機能は設定でオフにして、自分に合った画面にできます。 | Read several timelines side by side in deck view, and write at your own pace with drafts and scheduled posts. Turn off the features you do not use. |
| キーワード (100 バイト) | SNS,デッキ,予約投稿,タイムライン,フィード,リスト,下書き,atproto | social,deck,timeline,schedule,feeds,lists,drafts,threads,atproto,multi account,microblog |

「このバージョンの新機能」は、最初の版では要らない。

## 説明 (4000 文字まで)

### 日本語

```text
redocean は、分散型 SNS の Bluesky（AT Protocol）に対応した、非公式のクライアントアプリです。Bluesky の公式アプリではなく、Bluesky の運営元とは関係のない個人が開発しています。広告はありません。ソースコードは GitHub で公開しています（MIT License）。

お持ちの Bluesky のアカウントでログインして使います（アプリの中でアカウントを作ることはできません）。「Bluesky でログイン」（OAuth）なら、パスワードをこのアプリに入力せずにログインできます。アプリパスワードでのログインや、独自のサーバー（PDS）のアカウントにも対応しています。

■ タイムライン・フィード
・ホーム、カスタムフィードの検索・保存・並べ替え
・新着は読み進めている途中なら「新しい投稿」ボタンに保留し、表示位置がずれません
・既読位置の記憶（「前回の続きから」）
・デッキ表示（画面の幅が広いときは複数の列を並べ、狭いときはタブで切り替え）
・スレッド表示、作者の連投の通し読み
・投稿・ユーザーの検索、トレンド

■ 投稿
・画像（10 枚まで）・動画・GIF、ALT テキスト（代替テキスト）、投稿言語
・スレッドを続けて書いて一度に投稿
・予約投稿（予約した時刻に通知でお知らせ。投稿はアプリを開いたときに行います）
・下書き、ブックマーク、返信できる人・引用の制限

■ プロフィール・メッセージ
・フォロー・ミュート・ブロック・通報、プロフィールの編集
・リスト、スターターパック
・DM・グループチャット

■ 通知・設定
・通知の一覧と、新しい通知の端末へのお知らせ（アプリを開いている間）
・Bluesky のモデレーション設定（ラベル・ミュートワード）、期限付きミュート
・複数アカウントの切り替え、別のアカウントでいいね・リポスト
・表示言語：日本語・English・Español・Deutsch・Português (Brasil)・Français・한국어
・翻訳（任意。ご自身の Google Cloud Translation の API キーが必要）
・設定の同期（Bluesky のアカウントに保存して、ほかの端末で読み込む）
・基本機能以外は、設定でオン / オフを切り替えられます

■ 試験的な機能（既定はオフ）
・Bluesky の「スペース」を使った、自分だけのブックマークのフォルダとメモ、親しい友だちだけの投稿、招待制のグループなど。スペースは公開ベータのため、使えなくなることがあります。暗号化ではありません。

■ デザインとアクセシビリティ
・デジタル庁デザインシステム（DADS）を参考に、見やすさと使いやすさに配慮しています
・幅の狭い画面でも崩れないように確認しています

■ プライバシー
・運営者はサーバーを持たず、あなたのデータを受け取りません。データは、あなたが選んだ Bluesky のサーバーとこの端末に保存します
・アクセス解析や広告の SDK は入っていません
・詳しくはプライバシーポリシーをご覧ください：https://redocean.forza7.org/privacypolicy

■ ご注意
・Bluesky のサービスの仕様変更により、一部の機能が使えなくなることがあります
・不具合の報告・要望は GitHub の issue へ：https://github.com/forza7taka/redocean/issues

Bluesky は Bluesky Social, PBC の商標です。redocean は Bluesky Social, PBC が提供・承認するものではありません。
```

### 英語

```text
redocean is an unofficial client app for Bluesky, the decentralized social network built on the AT Protocol. It is not an official Bluesky app and is developed by an individual who is not affiliated with Bluesky. It has no ads. The source code is available on GitHub (MIT License).

Sign in with your existing Bluesky account (you cannot create an account in the app). With "Sign in with Bluesky" (OAuth), you can sign in without entering your password into this app. App passwords and accounts on self-hosted servers (PDS) are also supported.

- Timelines and feeds
• Home, and search, save and reorder custom feeds
• New posts wait behind a "new posts" button while you are reading, so your position does not jump
• Remembers where you stopped reading ("continue from last time")
• Deck view (multiple columns side by side on wide screens; tabs on narrow ones)
• Threads, and reading an author's whole thread in one view
• Search posts and users, trending topics

- Posting
• Images (up to 10), video, GIFs, ALT text, post languages
• Write a thread and post it all at once
• Scheduled posts (a notification reminds you at the scheduled time; the post is sent when you open the app)
• Drafts, bookmarks, reply and quote controls

- Profiles and messages
• Follow, mute, block, report, edit your profile
• Lists and starter packs
• DMs and group chats

- Notifications and settings
• Notification list, and alerts on your device for new notifications (while the app is open)
• Bluesky moderation settings (labels, muted words), timed mutes
• Switch between multiple accounts, like or repost as another account
• Languages: Japanese, English, Spanish, German, Portuguese (Brazil), French, Korean
• Translation (optional; requires your own Google Cloud Translation API key)
• Settings sync (saved in your Bluesky account and loaded on your other devices)
• Every feature beyond the basics can be turned on or off in settings

- Experimental features (off by default)
• Using Bluesky "spaces": private bookmark folders and notes, close-friends posts, invite-only groups and more. Spaces are a public beta and may stop working. They are not encrypted.

- Design and accessibility
• Designed with readability and usability in mind, based on the Japanese government's Digital Agency Design System (DADS)
• Checked to work on narrow phone screens

- Privacy
• We do not run servers and never receive your data. Your data is stored on the Bluesky server you chose and on your device
• No analytics or advertising SDKs
• Privacy policy: https://redocean.forza7.org/privacypolicy

- Notes
• Some features may stop working due to changes in Bluesky's services
• Bug reports and requests: https://github.com/forza7taka/redocean/issues

Bluesky is a trademark of Bluesky Social, PBC. redocean is not provided or endorsed by Bluesky Social, PBC.
```

## 画像

`screenshots/` にある。すべて架空の人・投稿で、撮り方と写っているものは [play-store/screenshots/README.md](../play-store/screenshots/README.md) と同じ。

| フォルダ | 用途 | 大きさ | 枚数 (日英それぞれ) |
|---|---|---|---|
| `iphone/` | iPhone 6.3 インチ | 1206×2622 | 7 |
| `ipad-13/` | iPad 13 インチ | 2064×2752 (デッキだけ横向きの 2752×2064) | 8 |

```sh
node e2e/store-shots.cjs iphone ipad-13
```

iPhone の画像は、App Store Connect で大きい画面用 (1320×2868) も求められたら、`DEVICES` に 440×956 (3 倍) を足して撮る (要確認)。

ブラウザで撮っているので、端末の時計や電池の表示は写らない。
