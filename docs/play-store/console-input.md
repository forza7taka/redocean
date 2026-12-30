# Play Console に入れる内容 (項目ごとの入力表) — TODO #234

- 作成日: 2026-12-03。Google の公式ヘルプ (末尾の「確かめたページ」) を 2026-12-03 に読んで書いた。**Play Console の画面の文言・並びは変わることがある。画面の表示を優先する。**
- 「要確認」は、公式ページに直接の記述がなく、画面で確かめるもの。「**決める**」は持ち主が決めるもの。
- 文面の元: [listing.md](listing.md) (掲載文)・[data-safety.md](data-safety.md) (データ セーフティ)・[checklist.md](checklist.md) (全体の手順)。
- 画像: [graphics/](graphics/) (アイコン・フィーチャー グラフィック。`node e2e/store-feature-graphic.cjs` で作り直せる)・[screenshots/](screenshots/)。

Play Console のダッシュボードの「アプリをセットアップ」の順に並べた。

## 0. アプリの作成 (「アプリを作成」)

| 項目 | 入れるもの |
|---|---|
| アプリ名 | `redocean` |
| デフォルトの言語 | 日本語 – ja-JP |
| アプリ / ゲーム | アプリ |
| 無料 / 有料 | 無料 (あとから有料にはできない) |
| 申告 | デベロッパー プログラム ポリシー・米国輸出法: 内容を読んで同意 (持ち主が確かめてチェック) |

パッケージ名 (`jp.forza7.app.redocean`。2026-12-09 に変えた、議事録 62) は、最初の AAB を上げたときに決まり、変えられない。

## 1. アプリのコンテンツ (「ポリシー → アプリのコンテンツ」)

### プライバシー ポリシー

- URL: `https://redocean.forza7.org/privacypolicy`
- 要件 (公開・ログイン不要・PDF でない・このアプリのデータの扱いを書いている) を満たす。アプリの中 (ログイン画面・設定) からもリンクしている。

### 広告

- 「いいえ、アプリに広告は含まれていません」。

### アプリのアクセス権 (審査用のログイン情報)

- 「アプリの全体または一部の機能へのアクセスが制限されている」を選ぶ。
- 公式の要件: いつでも使える・繰り返し使える・地域に関係なく使えること。2 段階認証や確認コードが要るなら、それなしで入れる情報にする。**英語で書く**。パスワードが切れて入れないと却下されることがある。
- **決める**: 審査用の Bluesky のアカウント (個人的な投稿・DM のないもの。2 段階認証 (メールのコード) はオフ)。ログインは「アプリパスワード」を使う (OAuth はブラウザでのログインと同意の画面があり、審査で手順が増えるため)。アプリパスワードは審査用に新しく作り、「DM へのアクセスを許可」は付けない (DM の画面は審査で開けなくてよい、と書く)。
  - アカウントとアプリパスワードは Play Console に直接入れる。リポジトリ・チャットには書かない。
- 入れる文面 (案):

| 欄 | 入れるもの |
|---|---|
| 名前 (手順の名前) | `Bluesky account (app password)` |
| ユーザー名 | 審査用アカウントのハンドル (例: `xxxx.bsky.social`) |
| パスワード | 審査用に作ったアプリパスワード (`xxxx-xxxx-xxxx-xxxx`) |
| その他の手順 | 下の英文 |

```text
redocean is a client for Bluesky (AT Protocol). Accounts cannot be created in the app; please use the test account below.
1. On the sign-in screen, scroll to the section "Sign in with an app password" (below "Sign in with Bluesky").
2. Enter the handle in "Handle or email" and the app password in "App password", then tap "Sign in". Leave "Advanced (custom server)" empty.
No one-time code or two-factor authentication is required. The app password does not allow access to direct messages, so the Messages screen shows a notice that an additional permission is needed; this is expected. Please do not create a new app password. All other features are available.
Optional features (e.g. deck view, scheduled posts) can be turned on or off in Settings > Features. Experimental Spaces features may require "Sign in with Bluesky" (OAuth) depending on the server.
```

- 上の英文の見出し・欄・ボタンの名前は、2026-12-03 の `src/lang/en.ts` (login・settings.features) と `src/views/LoginView.vue` の表示に合わせた。画面の文言を変えたら、ここも直す。審査担当者の端末が日本語のときは日本語で表示されるが、欄の並びは同じ。

### コンテンツのレーティング (IARC のアンケート)

- 連絡先のメールアドレス (IARC からの連絡用。公開されない): **決める**。
- カテゴリ: SNS・掲示板・UGC の共有に当たるもの (画面の名前は要確認。例: 「ソーシャル ネットワーキング、フォーラム、ブログ、UGC の共有」)。
- 答え方の考え方: **アプリそのものが用意した内容**ではなく、**利用者の投稿が見える**ことを正直に答える。
  - 暴力・性的表現・言葉・薬物・ギャンブルなど、アプリ自身が用意した内容: すべて「いいえ」。
  - 利用者どうしのやり取り (テキスト・画像・動画の投稿、DM): 「はい」。
  - 利用者が作るコンテンツの共有: 「はい」。モデレーションは Bluesky のサービスが行い、アプリの中で通報・ブロック・ミュートができる。成人向けの投稿は、Bluesky の設定で既定では隠れる。
  - 利用者の現在地を他人に見せる: 「いいえ」(位置の権限がない。画像の位置情報は送る前に消す)。
  - デジタル商品の購入: 「いいえ」。
  - 制限のないインターネットへのアクセス (ブラウザの機能): 「いいえ」(リンクは外部のブラウザで開く)。
- 結果のレーティングは、UGC があるため 12 歳以上〜16 歳以上くらいになる見込み (IARC が決める)。機能が変わったら答え直す。

### 対象年齢と内容

- 公式の選択肢: 5 歳以下・6〜8 歳・9〜12 歳・13〜15 歳・16〜17 歳・18 歳以上。13 歳未満を選ぶとファミリー ポリシーが加わる。9〜12 歳には「利用者どうしの直接のやり取り」を避ける条件がある。
- **決定 (2026-12-03、持ち主の判断): 「18 歳以上」だけを選び、「未成年のアクセスを制限」(Restrict Minor Access) をオンにする。** Google が未成年と判断した人 (Google アカウントの年齢、または 18 歳未満の可能性があるとシステムが判断した人) は、ストアで検索・ダウンロードできない。既に入れている人は使い続けられる (対象年齢と内容のヘルプ answer/9867159 による。2026-12-03 に確認)。
  - 検討した別案: 13〜15 歳・16〜17 歳・18 歳以上 (Bluesky の規約の 13 歳以上に合わせる)。採らなかった。
- 「子どもの興味を引くか」: 「いいえ」。
- 「未成年のアクセスを制限」(Restrict Minor Access) が義務になるのは、ギャンブル・出会い・ランダムなつながり・匿名のやり取りが中心のアプリ。redocean は義務の対象ではないが、持ち主の判断で任意にオンにする。

### データ セーフティ

- [data-safety.md](data-safety.md) の表 (案 B: 収集する・共有しない) のとおり。
- 「アプリでアカウントを作成できるか」: いいえ (ログインだけ)。削除の方法の URL を求められたら `https://redocean.forza7.org/privacypolicy` (第 7 節)。

### 広告 ID

- 「いいえ」。リリースのマニフェスト (2026-12-03 にビルド済みのもので確かめた) に `com.google.android.gms.permission.AD_ID` はない。最終的な権限は INTERNET・POST_NOTIFICATIONS・RECEIVE_BOOT_COMPLETED (と、Android が足す内部用の権限) だけ。

### そのほかの申告

| 申告 | 答え | 理由 |
|---|---|---|
| ニュースアプリ | いいえ | ニュース・雑誌のアプリではない (投稿を読むクライアント) |
| 政府のアプリ | いいえ | — |
| 金融の機能 | 「金融の機能はない」 | 課金・送金・融資なし |
| 健康のアプリ | 「健康の機能はない」 | — |
| 権限の申告 (SMS・通話履歴・位置・連絡先・ストレージなど) | 当たらない | それらの権限を使わない。通知は通常の実行時の権限 |
| 正確なアラーム・フォアグラウンド サービス・全画面のお知らせ | 当たらない | マニフェストから外している / 使っていない |

## 2. ストアの設定 (「ストアでの表示 → ストアの設定」)

| 項目 | 入れるもの |
|---|---|
| アプリのカテゴリ | アプリ / ソーシャル |
| タグ | 候補から 5 つまで (例: ソーシャル ネットワーキング・マイクロブログ。候補の名前は画面で選ぶ) |
| メールアドレス (公開) | **決める** (ストアに公開される。個人のアドレスを避けるなら、このアプリ用のアドレスを作る) |
| 電話番号 | 空欄でよい |
| ウェブサイト | `https://redocean.forza7.org/` |
| 外部マーケティング | 既定のまま (Google の広告でアプリを紹介してよいか) |

## 3. メインのストアの掲載情報 (日本語) と翻訳 (英語)

| 項目 | 上限 | 入れるもの |
|---|---|---|
| アプリ名 | 30 文字 | `redocean` |
| 簡単な説明 | 80 文字 | [listing.md](listing.md) の「短い説明」 |
| 詳しい説明 | 4000 文字 | [listing.md](listing.md) の「詳しい説明」 |
| アプリのアイコン | 512×512、PNG、1 MB まで | [graphics/icon-512.png](graphics/icon-512.png) (角を丸めていない正方形。Play が丸める) |
| フィーチャー グラフィック | 1024×500、JPEG か透過なしの PNG | [graphics/feature-graphic-ja.jpg](graphics/feature-graphic-ja.jpg)・英語は [feature-graphic-en.jpg](graphics/feature-graphic-en.jpg) |
| スマートフォンのスクリーンショット | 2〜8 枚 | [screenshots/phone/ja/](screenshots/phone/) (英語は `en/`) |
| 7 インチ / 10 インチのタブレット | 任意 | `screenshots/tablet-7/`・`screenshots/tablet-10/` |
| 動画 (YouTube) | 任意 | なし |

- 英語の翻訳を「翻訳を管理 → 自分で翻訳を追加」で en-US として足し、listing.md の英語の文面と英語の画像を入れる。
- フィーチャー グラフィックには Bluesky の名前・ロゴを入れていない。

## 4. クローズド テスト (「テスト → クローズド テスト」)

- トラック: 「クローズド テスト - Alpha」を使う。国・地域: 日本 (テスターがいる国を足す)。
- テスター: メールアドレスの一覧か Google グループ。**12 人以上が 14 日間続けて**参加している必要がある (新しい個人のアカウント)。参加の URL をテスターに送る。
- フィードバックの送り先 (テスターに見える): `https://github.com/forza7taka/redocean/issues` か、公開してよいメールアドレス。
- リリース: GitLab のビルドの `redocean-<版>.aab` (署名済み。`-unsigned` ではないほう) を上げる。GitLab で組めないときは、GitHub の予備のビルド (手動) のものを使う。
  - 初回は「Play アプリ署名」で、Google が作る鍵ではなく、署名に使っているのと同じ鍵をアプリ署名鍵にする (手順と鍵の指紋は GitLab の `forza7/signing` の README)。上げた AAB の証明書がその指紋と同じか確かめる。前の鍵を登録済みのときは [checklist.md](checklist.md) の「署名の鍵」。
  - リリース名: 既定 (版の名前) のままでよい。
  - リリースノート (ja-JP / en-US):

```text
<ja-JP>
最初のテスト版です。ログイン、タイムライン、投稿、通知のお知らせ、予約投稿のお知らせを試してください。不具合は GitHub の issue か、テストのフィードバックでお知らせください。
</ja-JP>
<en-US>
First test release. Please try signing in, timelines, posting, notification alerts and scheduled-post reminders. Report problems via GitHub issues or the testing feedback.
</en-US>
```

- テスターに試してもらうこと: 実機での OAuth のログイン (ブラウザから戻ってくるか)・通知のお知らせ・予約投稿のお知らせ・ログイン画面の外部リンクが外部のブラウザで開くか。

## 5. 製品版の公開を申請するとき

- 14 日がたったら、ダッシュボードの「製品版へのアクセスを申請」で、テストについての質問に答える (テスターの集め方・受け取った意見・直したこと)。テスト中に受けた意見と直したことを、docs/minutes に記録しておくと答えやすい。
- 製品版: 国・地域を選ぶ (おすすめ: まず日本だけ。あとで足せる)。段階的な公開 (例: 20%) を使ってもよい。

## 6. 関連して決めておくこと

- **GitHub のリリースの APK の利用者**: 2026-12-29 に作り直した鍵で署名した APK は、Play 版と署名が一致する。`v0.2.0.127` までの版は前の鍵なので、上書きでは入らない (アンインストールして入れ直し。端末のデータは消える)。
- **Android のデベロッパー認証** (Google、2026 年 9 月から一部の国、2027 年に全世界): Play の外で配る APK も、パッケージ名と署名の鍵を Play Console (または Android Developer Console) に登録しないと、認証済みの端末で普通に入れられなくなる。Play で公開すると Play 版は自動で登録される。APK の鍵も Play 版と同じなので、鍵が 2 つになる問題はない見込み (要確認)。
- **App Links (#141)**: Play のアプリ署名鍵も APK の鍵も同じなので、assetlinks.json にはその鍵の SHA-256 を入れる (Play Console の「アプリの完全性 → アプリの署名」に出る値と一致するか確かめる)。

## 確かめたページ (2026-12-03)

- アプリの審査の準備 (アプリのコンテンツ): https://support.google.com/googleplay/android-developer/answer/9859455
- 審査用のログイン情報: https://support.google.com/googleplay/android-developer/answer/15748846
- コンテンツのレーティング: https://support.google.com/googleplay/android-developer/answer/9859655 ・ https://support.google.com/googleplay/android-developer/answer/9898843
- 対象年齢と内容: https://support.google.com/googleplay/android-developer/answer/9867159
- 年齢制限のあるコンテンツ (未成年のアクセスの制限): https://support.google.com/googleplay/android-developer/answer/16302250
- ニュース・雑誌の申告: https://support.google.com/googleplay/android-developer/answer/16189314
- 2026 年 4 月のポリシーの変更 (連絡先・位置の権限など。redocean は当たらない): https://support.google.com/googleplay/android-developer/answer/16926792
- Android のデベロッパー認証: https://developer.android.com/developer-verification/guides
- 読んでいないもの: レーティングのアンケートの質問文そのもの (Play Console の中にだけある)・広告 ID・政府・金融・健康の申告のページ。
