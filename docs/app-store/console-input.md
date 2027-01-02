# App Store Connect に入れる答え — TODO #290

- 2027-01-02 に Apple のページの原文を読んで書き、同じ日にユーザーが決めて、一部を除いて画面に入れた。入れた物と残りは、下の「入れた物」。
- 掲載の文章は [listing.md](listing.md)。提出の手順は [../store-release.md](../store-release.md)。
- 審査用のアカウントとパスワードは、持ち主が App Store Connect に直接入れる。リポジトリ・チャットには書かない。

## 入れた物 (2027-01-02)

| 項目 | 答え | 状態 |
|---|---|---|
| 版 | 1.0.0 | 済 |
| 著作権・カテゴリ・価格 | [listing.md](listing.md) の「基本情報」のとおり | 済 |
| 配信する国 | 中国本土以外の全部 | 済 |
| App のプライバシー | 下の「答え」の 7 種類 | 入力済み。「公開」は、ポリシーの URL が準備 (`prepare`) で入ったあと |
| 年齢制限 | 下の表のとおり。16+ と表示された | 済 |
| コンテンツ配信権 | 第三者のコンテンツを含む。必要な権利がある | 済 |
| 審査の連絡先 | 持ち主が直接入れた | 済 |
| 審査用のアカウント | 持ち主が直接入れた。同じ値で、実機でログインでき、DM も見えた (ユーザーが確認) | 済 |
| 説明・画像・審査のメモなど | 準備 (`prepare`) が入れる ([../store-release.md](../store-release.md)) | まだ |

## App のプライバシー

出典: [App privacy details](https://developer.apple.com/app-store/app-privacy-details/)。データの事実は [play-store/data-safety.md](../play-store/data-safety.md) と同じ。

### 考え方

- Apple の「収集」は、端末の外に送り、**開発者か、組み込んだコードの提供元が**、その場の処理より長く見られるようにすること。redocean の運営者はデータを受け取らず、広告や解析の SDK もない。言葉どおりに読むと「データを収集していない」とも答えられる。
- それでも、Google Play と同じく「送るものは申告する」。
  - 投稿や DM を送るアプリが「収集していない」と表示すると、利用者にも審査にも分かりにくい。
  - 2027-01-02 に App Store で見た範囲では、公式の Bluesky アプリと Graysky は「ユーザーに関連付けられたデータ」として申告している。
- トラッキング: **していない**。

### 答え

どれも、用途は「アプリの機能」だけ、利用者に関連付け「はい」、トラッキング「いいえ」。

| Apple の種類 | 送るもの |
|---|---|
| 連絡先情報: 名前 | プロフィールの表示名 |
| 連絡先情報: メールアドレス | メールアドレスでログインしたとき・年齢確認を始めるとき。redocean は保存しない |
| ユーザーコンテンツ: メールまたはテキストメッセージ | DM |
| ユーザーコンテンツ: 写真またはビデオ | 投稿・プロフィールの画像と動画 |
| ユーザーコンテンツ: その他のユーザーコンテンツ | 投稿・返信・リスト・下書き・いいね・フォロー・通報の内容など。翻訳を使ったときの投稿の本文 |
| 検索履歴 | 検索した語 (結果を得るために Bluesky に送る。どれだけ残るかは Bluesky による) |
| ID: ユーザー ID | ハンドル・DID |

上にないもの (位置情報・連絡先・健康・財務・閲覧履歴・デバイス ID・購入・使用状況データ・診断など) は「収集しない」。

入れるときに確かめること:

- 「連絡先」の説明に「ソーシャルグラフ」とある。フォローは「その他のユーザーコンテンツ」に含めた。端末の連絡先は読まない。

## 年齢制限

出典: [Age ratings values and definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)。利用者の投稿が見えるアプリとして、公式の Bluesky アプリの表示に近い答えにする。

| 質問 | 答え | 理由 |
|---|---|---|
| ペアレンタルコントロール | いいえ | 保護者用の仕組みはない |
| 年齢確認 | いいえ | Bluesky の年齢確認を始める画面はあるが、アプリ全体の利用を年齢で止める仕組みではない |
| 制限のない Web アクセス | いいえ | リンクは外部のブラウザで開く |
| ユーザー生成コンテンツ | はい | 投稿 |
| ソーシャルメディア | はい | フィード・いいね・リポスト |
| 13 歳未満にはソーシャルメディアを無効にする | いいえ | その仕組みはない |
| メッセージとチャット | はい | DM・返信 |
| 位置情報の共有 | いいえ | 位置の権限がない |
| 広告 | いいえ | |
| 冒とく的な言葉・下品なユーモア | 頻繁 | 投稿に含まれうる |
| ホラー・恐怖 | まれ | 同上 |
| 酒・たばこ・薬物 | まれ | 同上 |
| 出会い・交際 | いいえ | そのための機能はない |
| 医療・治療の情報 | まれ | 投稿に含まれうる |
| 健康・ウェルネス | まれ (「はい / いいえ」なら「はい」) | 同上 |
| 成人向け・きわどいテーマ | 頻繁 | 同上 |
| 性的な内容・ヌード | まれ | 初めは隠す。下の注意 |
| 露骨な性的内容・ヌード | なし | 下の注意 |
| アニメ・空想の暴力 / 現実的な暴力 / 銃などの武器 | まれ | 投稿に含まれうる |
| 長く続く残虐な暴力 | なし | 下の注意 |
| ギャンブル・模擬ギャンブル・ルートボックス | いいえ / なし | 機能がない |
| コンテスト | まれ | 投稿に含まれうる |

- 結果: **16+** (「成人向け・きわどいテーマ」が「頻繁」のため)。iOS 26 より前の表示は 17+ の見込み。公式の Bluesky アプリと主なクライアントは、古い表示で 17+ (2027-01-02 に確かめた)。
- 注意: 「露骨な性的内容」か「長く続く残虐な暴力」を「あり」にすると、App Store に出せない。Bluesky には成人向けの投稿もあるが、そう判定されたものは初めは隠れ、アプリではオンにできない (#291)。

## 審査に関する情報 (App Review Information)

- サインイン: 「サインインが必要です」をオン。ユーザー名と、アカウントの普段のパスワードは持ち主が直接入れる。アプリパスワードは使わない (ユーザー 2027-01-02)。
- アカウントの条件: 個人的な投稿のないもの。2 段階認証はオフ。フォローを何人か入れ、ホームに投稿が出るようにする。
- 審査の人には、アプリの「アプリパスワードでログイン」の欄に普段のパスワードを入れてもらう。この欄は形で断らず、そのままサーバーに送る (アプリパスワードをすすめる説明は出る)。DM も使える。
- そのため、審査用だけのアカウントにし、ほかで使っていないパスワードにする。審査が終わったら変え、覚えのないアプリパスワードがあれば消す。次の版を出す前に、App Store Connect の値も新しくし、その値でログインできるか確かめる。
- Google Play の審査用のログインは別 ([play-store/console-input.md](../play-store/console-input.md)。今はアプリパスワードの前提)。
- DM の通報は、相手から届いたメッセージにだけ出る。審査用のアカウントには、別のアカウントから送った DM を 1 件以上入れておく (個人的な内容は書かない)。「リクエスト」のタブに入っていたら承認し、初めのタブに会話が出ることを確かめる。

### メモ (英語)

```text
redocean is an unofficial client for Bluesky (AT Protocol), made by an individual developer. It is not affiliated with Bluesky Social, PBC.

SIGN IN
1. On the first screen, scroll to "Sign in with an app password" (below "Sign in with Bluesky").
2. Enter the provided user name in "Handle or email" and the provided password in "App password" (the field also accepts the regular account password), then tap "Sign in". Leave "Advanced (custom server)" empty.
No confirmation code is required. The Messages screen contains a sample conversation.

ACCOUNTS
- Accounts cannot be created in the app, so there is no account deletion in the app. Users sign in with an existing Bluesky account. To delete an account, they use the official Bluesky app or website.
- The app is a client for a specific third-party service, and users sign in directly to that service to access their content (Guideline 4.8).
- To sign out or remove an account from the device: menu > Accounts > the menu next to the account.

USER-GENERATED CONTENT (Guideline 1.2)
- Report a post: the "..." menu on the post > "Report". Report an account: the "..." menu on the profile > "Report account". Report a direct message: the "..." menu on the message > "Report message". Reports go to the moderation service of the user's server (Bluesky).
- Block or mute an account: open the profile > the "..." menu > "Mute" or "Block". Also available on posts in Notifications.
- Filtering: Settings > Moderation (content filters) and muted words. Content labeled as adult is hidden by default, and it cannot be turned on in the app. Users can only turn it on in their Bluesky settings on the web.
- Contact: support@forza7.jp, also shown at https://app.forza7.jp/redocean/ios/

SCHEDULED POSTS
The app has no server. Scheduled posts are stored on the device and are posted while the app is open. If the app is closed at the scheduled time, a local notification is shown (if allowed), and the post is sent the next time the app is opened.

PERMISSIONS
Camera and microphone: only when taking photos or videos to attach to a post. Photo library (add only): only when saving images or videos. Notifications: new Bluesky notifications while the app is running, and reminders for scheduled posts. No push server is used.
```

## 審査の決まりとの突き合わせ

出典: [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (2027-01-02 に原文を読んだ)。

| 決まり | 今の状態 |
|---|---|
| 1.2 利用者の投稿 (絞り込み・通報・ブロック・連絡先) | 絞り込み・通報 (投稿・アカウント・メッセージ)・ブロック・連絡先がある。成人向けの表示は、アプリではオンにできず、bsky.app の設定へ案内する (#291) |
| 2.1 ログイン情報 | 審査用のアカウントを持ち主が用意する |
| 4.8 ログインの方法 | 「特定の外部サービスのクライアントで、利用者がそのアカウントで直接ログインするもの」は、別のログインの方法が要らない |
| 5.1.1(v) アカウントの削除 | アプリの中で消せることが要るのは、アカウントを作れるアプリ。redocean では作れない |
| 5.1.1(v) SNS の認証情報 | ログアウトで取り消せる。トークンは端末の中だけに置く |
