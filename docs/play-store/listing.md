# Google Play の掲載情報 (下書き) — TODO #230

掲載の文の元はこのファイル。`store-listing/make` が見出しと「日本語 (…):」の形で読むので、形を変えるときは一緒に直す (#297)。

- 作成日: 2026-12-02 (下書き。Play Console に入れる前に、持ち主が文面を確かめる)
- 文字数の上限 (Play Console の表示で要確認): アプリ名 30 文字・短い説明 80 文字・詳しい説明 4000 文字。
  - 下の各文の文字数は (短い説明を除く)、JavaScript の `[...text].length` (コードポイント) で数えた目安。Play Console の数え方とずれることがある。
- 書き方の決まり (Google Play のメタデータのポリシーと、Bluesky の名前の扱い):
  - **Bluesky の公式アプリではない (非公式のクライアント)** ことを、短い説明と詳しい説明の最初にはっきり書く。
  - Bluesky の名前は「Bluesky に対応」「Bluesky (AT Protocol) のクライアント」のような説明的な使い方だけにする。Bluesky のロゴ (蝶) をアイコン・スクリーンショット・画像に使わない。Bluesky の配色やアイコンに似せない。
  - 「No.1」「最高の」「公式」のような誇大・誤解を招く表現、ほかのアプリとの比較、絵文字の多用、キーワードの羅列を使わない。
  - 書いた機能は、今の版で実際に使えるもの (README の「主な機能」) に限る。試験的な機能は「試験的」と書く。

## 基本情報

| 項目 | 内容 |
|---|---|
| パッケージ名 | `jp.forza7.app.redocean` (android/app/build.gradle の applicationId。議事録 62。OAuth の戻り先のスキームとレコードの名前は `org.forza7.redocean` のまま) |
| アプリ / ゲーム | アプリ |
| 無料 / 有料 | 無料 (アプリ内課金なし) |
| 広告 | なし (「広告を含む」: いいえ) |
| カテゴリ | ソーシャル |
| タグ | (Play Console の候補から選ぶ。例: ソーシャル ネットワーク) — 要確認 |
| ウェブサイト | https://redocean.forza7.org/ |
| プライバシーポリシー | https://redocean.forza7.org/privacypolicy |
| メールアドレス | support@forza7.jp (ストアに公開される。持ち主が決めた。2027-01-02) |
| 電話番号 | 任意 (書かなくてよい) |
| ソースコード | https://github.com/forza7taka/redocean (MIT License) |
| 既定の言語 | 日本語 (ja-JP)。翻訳として英語 (en-US) を足す |

## アプリ名 (30 文字以内)

| 言語 | 案 | 文字数 |
|---|---|---|
| 日本語 | `redocean` | 8 |
| 英語 | `redocean` | 8 |

- **決定 (2026-12-02、持ち主の判断): `redocean` だけにする。** 別案の `redocean for Bluesky` は、アプリ名に他社のサービス名を入れると、なりすまし・商標の審査で止まることがあるため採らない。
- アプリの中の表示名 (android/app/src/main/res/values/strings.xml の `app_name`) も `redocean` で、そろっている。

## 短い説明 (80 文字以内)

全角を 2 と数えられるおそれがあるので (要確認)、半角に換算して 80 に収める。価格 (無料) は書かない。

日本語 (半角換算 74):

> Bluesky 用の非公式クライアント。デッキ表示、予約投稿、複数アカウントに対応

英語 (69):

> Unofficial Bluesky client with deck view, scheduled posts and no ads.

## 詳しい説明 (4000 文字以内)

### 日本語 (約 1,600 文字)

```text
redocean は、分散型 SNS の Bluesky（AT Protocol）に対応した、非公式のクライアントアプリです。Bluesky の公式アプリではなく、Bluesky の運営元とは関係のない個人が開発しています。無料で、広告はありません。ソースコードは GitHub で公開しています（MIT License）。

お持ちの Bluesky のアカウントでログインして使います（アプリの中でアカウントを作ることはできません）。「Bluesky でログイン」（OAuth）なら、パスワードをこのアプリに入力せずにログインできます。アプリパスワードでのログインや、独自のサーバー（PDS）のアカウントにも対応しています。

■ タイムライン・フィード
・ホーム、カスタムフィードの検索・保存・並べ替え
・新着は読み進めている途中なら「新しい投稿」ボタンに保留し、表示位置がずれません
・既読位置の記憶（「前回の続きから」）
・デッキ表示（複数の列を並べる。スマートフォンではタブで切り替え）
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
・幅の狭いスマートフォンでも崩れないように確認しています

■ プライバシー
・運営者はサーバーを持たず、あなたのデータを受け取りません。データは、あなたが選んだ Bluesky のサーバーとこの端末に保存します
・アクセス解析や広告の SDK は入っていません
・アプリのデータは Android のバックアップに含めません
・詳しくはプライバシーポリシーをご覧ください：https://redocean.forza7.org/privacypolicy

■ ご注意
・Bluesky のサービスの仕様変更により、一部の機能が使えなくなることがあります
・不具合の報告・要望は GitHub の issue へ：https://github.com/forza7taka/redocean/issues

Bluesky は Bluesky Social, PBC の商標です。redocean は Bluesky Social, PBC が提供・承認するものではありません。
```

### 英語 (約 2,900 文字)

```text
redocean is an unofficial client app for Bluesky, the decentralized social network built on the AT Protocol. It is not an official Bluesky app and is developed by an individual who is not affiliated with Bluesky. It is free and has no ads. The source code is available on GitHub (MIT License).

Sign in with your existing Bluesky account (you cannot create an account in the app). With "Sign in with Bluesky" (OAuth), you can sign in without entering your password into this app. App passwords and accounts on self-hosted servers (PDS) are also supported.

- Timelines and feeds
• Home, and search, save and reorder custom feeds
• New posts wait behind a "new posts" button while you are reading, so your position does not jump
• Remembers where you stopped reading ("continue from last time")
• Deck view (multiple columns side by side; tabs on phones)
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
• App data is excluded from Android backups
• Privacy policy: https://redocean.forza7.org/privacypolicy

- Notes
• Some features may stop working due to changes in Bluesky's services
• Bug reports and requests: https://github.com/forza7taka/redocean/issues

Bluesky is a trademark of Bluesky Social, PBC. redocean is not provided or endorsed by Bluesky Social, PBC.
```

## 画像 (別の TODO)

- アイコン (512×512 PNG)・フィーチャー グラフィック (1024×500)・スクリーンショット (スマートフォン 2〜8 枚) が必要。スクリーンショットは #231 (docs/play-store/screenshots/) で架空のデータで撮る。
- 画像に Bluesky のロゴや、実在の人のアカウント・投稿を写さない。

## 持ち主が決めること

- 決定 (2026-12-02): アプリ名は `redocean` だけ。詳しい説明の最後に商標の注記を入れる (Bluesky の商標・ブランドの扱いは、申請前に Bluesky の規約・案内で確かめる。要確認)。
- 公開する連絡先のメールアドレスは support@forza7.jp に決まった (2027-01-02)。
- 「デジタル庁デザインシステム (DADS) を参考に」の書き方 (README では「準拠」と書いているが、ストアでは控えめに「参考に」とした)。
