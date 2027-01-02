# TODO

番号は通し番号で、完了しても振り直さない。状態: `[ ]` 未着手 / `[~]` 作業中 / `[x]` 完了 / `[-]` 見送り
作業の経緯は [議事録](./minutes/README.md) を参照。

## 完了

- [x] #1 基盤のバージョンアップ (Vue CLI → Vite 8、Vuetify 4、Pinia、vue-router 5 ほか) — `93b86ab`
- [x] #2 Bluesky (AT Protocol) の仕様との不整合を修正 (@atproto/api 導入) — `ce1d6dc`
- [x] #3 セキュリティ対策 (平文パスワード削除、CSP、依存の脆弱性対応 ほか) — `8a94a12`
- [x] #4 デザインをデジタル庁デザインシステム (DADS) に準拠 — `7cc9380`
- [x] #5 UI 改善: 新着の保留表示、日付表示の短縮、モバイルでの表示名 — `01b106f`
- [x] #6 不具合修正: セッション失効時の処理、起動時の再開失敗の再試行、通知の二重取得 — `01b106f`
- [x] #7 README を現行の構成に合わせて更新 — `01b106f`
- [x] #8 TypeScript へ移行 (strict、全 .js → .ts、`<script setup lang="ts">`、vue-tsc の型チェックをビルドに組み込み) — `6909bbe`
- [x] #9 第三者視点のコードレビュー (バグ探し) の指摘 10 件を修正 — `6909bbe`
- [x] #10 GitHub へのプッシュ (Claude GitHub App を redocean に設定後に成功)
- [x] #16 TODO 管理 (todo.md) と作業記録 (minutes.md) を追加 — `d75464b`
- [x] #17 TODO と議事録を docs/ に移動し、議事録を議題ごとのファイルに分割 (ビルド出力先は dist/ に変更)
- [x] #18 Pages デプロイ失敗 ("No artifacts named github-pages") を修正: ビルドとデプロイをジョブ分割 — PR #107、デプロイ成功を確認
- [x] #19 旧バージョンの Service Worker を自動解除し、新版へ移行させる (public/service-worker.js) — PR #108
- [x] #20 スマートフォンでの表示崩れを修正 (ヘッダー・下部ナビ・スレッドの横はみ出し・フィード一覧・投稿画面ほか)
- [x] #21 スタイルチェックを導入 (Prettier による書式統一、Stylelint による CSS チェック、CI で実行)
- [x] #22 コードレビュー (2 回目) の指摘を修正 (高 2・中 4・低 10 件)
- [x] #23 新機能: ブックマーク (投稿の保存・一覧)
- [x] #24 新機能: 返信できる人・引用の制限 (threadgate / postgate、既定設定を初期値に)
- [x] #25 新機能: 下書き (app.bsky.draft、サーバ保存で端末間共有。本文と設定のみ)
- [x] #26 新機能: プロフィール拡張 (認証バッジ・代名詞・Web サイト/リンク・ライブ表示・共通のフォロワー)
- [x] #27 新機能: 新着投稿の通知 (activity subscription)
- [x] #28 新機能: スレッドのミュート・プロフィールへの固定・いいね/リポスト/引用の一覧
- [x] #29 新機能: 検索画面にトレンドを表示
- [x] #33 デザインを名前「redocean (赤い海)」に合わせる: 夕焼けの海の配色 (案C)、ロゴ・アイコンを刷新 — PR #109
- [x] #34 スマートフォンでプロフィールのタブが途切れる (「動画」が「¦」のように見え、「いいね」が隠れる) 問題を修正
- [x] #35 プロフィールの「プロフィールを編集」ボタンがバナー画像に食い込む問題を修正
- [x] #36 README を現状に合わせて全面更新 (公開 URL・スクリーンショット・機能一覧・使い方・デプロイ・デザイン)
- [x] #31 新機能: DM / グループチャット (chat.bsky.*。会話一覧・リクエスト・送信・リアクション・ミュート・退出・グループ作成・受信設定)
- [x] #32 新機能: スターターパック (プロフィールのタブ・詳細画面・まとめてフォロー・作成 / 編集 / 削除・投稿内の埋め込み表示)
- [x] #37 デプロイ失敗 (Stylelint のエラー) を修正し、CI と同じチェックを 1 コマンドで流せる `npm run check` を追加
- [x] #55 リポジトリの issue を確認 (#96 getPopular の廃止は対応済み → PR で close)
- [x] #63 同じ投稿の重複リポストを畳む (設定で切り替え、既定はオン)
- [x] #41 ALT のない画像を含む投稿をフィードで隠す設定 (自分の投稿は除く)
- [x] #51 いいね・リポスト・返信の数を隠す設定
- [x] #70 動画の改善: 音量・ミュートの記憶、動画の ALT 表示 (ループはもともとしない)。ダウンロードは #77 に分離
- [x] #71 自分をブロックした相手のフォロー解除 (プロフィールのボタン。自分の follow レコードから探して削除)
- [x] #72 DID 形式の共有リンク (投稿メニュー「変わらないリンクをコピー」)
- [x] #74 検索結果を画像・動画付きの投稿に絞るボタン
- [x] #75 リストの埋め込みにメンバー数を表示。自己ラベルの常時表示は #78 に分離
- [x] #79 新しく追加した機能を設定でオン / オフできるようにした (表示 3 項目・機能 7 項目)
- [x] #80 設定の同期: Bluesky のアカウント (org.forza7.redocean.settings レコード) に保存し、他の端末で読み込む。JSON ファイルの書き出し / 読み込みも追加
- [x] #81 Parse Server による設定の同期を廃止 (画面・依存パッケージ・環境変数・CI のシークレット)
- [-] #15 Parse Server 側の OAuth の state の確認 — #81 で Parse Server を廃止したため不要
- [x] #82 基本機能以外のすべての機能を設定でオン / オフできるようにした (計 20 項目、テストで漏れを検出)
- [x] #83 方針・仕様を CLAUDE.md と docs/claude/ (章ごと) にまとめ、作業の流れをスキル (.claude/skills/) とエージェント (.claude/agents/) にした
- [x] #84 モック PDS の E2E をリポジトリに移した (e2e/、npm run e2e。主要画面 × PC / スマートフォンで JS エラー・axe・横スクロールを確認)
- [x] #11 OAuth ログイン (@atproto/oauth-client-browser)。本番は client_id = https://redocean.forza7.org/client-metadata.json、開発はループバック クライアント。アプリパスワードのログインも残す
- [x] #14 PR と main へのプッシュで、チェック (npm run check) と E2E を実行する (.github/workflows/e2e.yml)
- [x] #85 追加・変更した画面をスマートフォン幅 (390px・320px) でも必ず確認するよう、スキル・エージェント・ガイドを変更 (npm run e2e:shots を追加)
- [x] #86 320px でメッセージ一覧のヘッダーのボタンに余白が残る・下部ナビの「プロフィール」が切れる問題を修正
- [x] #88 Dependabot の整理: GitHub Actions の更新を 1 本の PR にまとめる設定、Actions を最新のメジャー版へ更新 (PR #101〜#105 の内容を取り込み、PR は閉じた)
- [x] #90 コミット・プッシュ・PR を TODO 1 件ごとに分けるルールを CLAUDE.md・作業の流れ・ship スキル・implementer に追加 (ブランチは作業ブランチ 1 本で、マージされたら次の 1 件)
- [x] #30 動画・GIF の投稿 (動画サービスへのアップロード、GIF は presentation: gif。Tenor 等の外部 GIF 検索は API キーが必要なため対象外)
- [x] #38 リストの作成・編集・削除、リストのタイムライン・メンバー、ミュート / ブロックリストの購読、プロフィールからリストに追加
- [x] #39 新着が届いても読んでいる位置を保つ設定 (新着はボタンで表示)
- [x] #40 キーボードショートカット (j/k・l・r・t・o・n・/・?)
- [x] #42 本文中のコードのシンタックスハイライト (highlight.js を遅延読み込み、v-html を使わずに描画)
- [x] #43 ハッシュタグ・検索をホームのタブに追加 (この端末にだけ保存。公開される同期には入れない)
- [x] #44 スレッドの返信の折りたたみ
- [x] #45 ラベラー (モデレーションサービス) の購読・ラベルごとの設定
- [x] #46 マルチカラム (デッキ) 表示 (/deck。スマートフォンではタブで 1 列ずつ)
- [x] #47 詳細検索 (from:・mentions:・since:・until:・lang:・domain: などを画面で指定)
- [x] #48 フォロー用リンク・投稿用リンク (/intent/follow・/intent/compose)
- [x] #49 1MB 以下の画像を再圧縮せずに送る (PNG の透過を保つ、位置情報などのメタデータは除去)
- [x] #50 プロフィールのメディアタブのグリッド表示
- [x] #52 プロフィールへの自分用メモ (この端末だけに保存)
- [x] #53 予約投稿 (この端末に保存し、redocean を開いている間に投稿。画像・動画は対象外)
- [x] #64 既読位置を覚えて「ここまで読みました」「前回の続きから」を表示 (Following・リスト。この端末だけに保存)
- [x] #65 無限スクロールのオン / オフ (ボタン式の読み込み)、既読まで来たら自動の読み込みを止める
- [x] #66 保存したフィードをまとめた「すべて」タブ (先頭 10 件まで)
- [x] #67 期限付きミュート (1 時間・1 日・1 週間。redocean を開いている間に解除)
- [x] #68 弱いミュート (フィードだけ隠し、プロフィール・返信・通知では表示)
- [x] #77 動画のダウンロード (投稿者の PDS から元の mp4 を取得)
- [x] #78 自己ラベル (投稿者が付けたラベル) の常時表示
- [x] #91 6 つのエージェントによる並行実装と統合 (議事録 25)
- [x] #73 「:」で開く絵文字の入力補助 (投稿画面・DM。データは遅延読み込み) — PR #119
- [x] #92 年齢確認 (app.bsky.ageassurance。国・地域の選択、状態の確認、開始) — PR #121
- [x] #93 プロフィールのリンク編集 (app.bsky.actor.link。最大 10 件) — PR #120
- [x] #94 多言語対応: スペイン語・ドイツ語・ポルトガル語 (ブラジル)・フランス語・韓国語を追加 (計 7 言語)。文言を言語ごとのファイルに分割し、抜けをテストで検出
- [x] #124 PR は複数の TODO をまとめて出してよいルールに変更 (コミットは TODO ごとのまま。#90 を更新)
- [x] #97 DM の埋め込み画像を隠す (フォローしていない相手が送った画像・動画入りの投稿を隠し、「表示する」で表示。設定でオフにできる。social-app #6711・#6740) — 議事録 28
- [x] #102 プロフィールに登録日を表示
- [x] #105 プロフィールの自己ラベル (自分のアカウントを成人向けと申告。AppView がアカウント全体に適用するかは未確認)
- [x] #107 期限付きブロック (1 時間・1 日・1 週間。redocean を開いている間に解除)
- [x] #109 通知からそのままブロック・ミュート (確認ダイアログ付き)
- [x] #121 スターターパックの公開表示から自分を外してもらう (app.bsky.graph.referencelistoptout。取り消しも可)
- [x] #113 記事リンクカードの詳細表示 (公開日・読了時間・配信元・書き手)
- [x] #100 自分の投稿への内容ラベル (成人向け・刺激の強いメディア) と付け忘れの注意
- [x] #96 投稿タグ (本文の外に最大 8 個。投稿に表示し、押すと検索)
- [x] #108 画像の埋め込み情報 (EXIF・XMP・PNG のテキスト) から ALT の初期値
- [x] #134 セキュリティチェックを必ず行う仕組み: CI に npm audit・gitleaks・CodeQL (毎週も実行)、PR 前のセキュリティレビューを必須化
- [x] #135 データの保存先を README の表にまとめ、新しいデータを保存するときのルールを CLAUDE.md・04 章に追加、プライバシーポリシーを具体化
- [x] #137 Android アプリ版の OAuth ログイン (外部のブラウザでログインし、`org.forza7.redocean:/callback` でアプリに戻る。ネイティブ用の client-metadata) ([議事録 34](./minutes/34-android-oauth-notifications.md))
- [x] #138 Android アプリ版の通知 (Android の通知。アプリを開いている間) ([議事録 34](./minutes/34-android-oauth-notifications.md))
- [x] #151 正式リリースまでの暫定の鍵 (android/signing/provisional.jks、公開) をリポジトリに置き、PR も main もリリース用ビルド (デバッグ不可) をこの鍵で署名する。どの APK でも上書きで更新できる。ユーザーの判断で CLAUDE.md の例外 ([議事録 32](./minutes/32-android-app.md))
- [x] #149 main の APK を、リリース用の鍵で署名したリリース用ビルドにする (デバッグ不可・上書き更新できる)。署名は依存を動かさない専用のジョブで、鍵は main だけに制限した Environment のシークレットに置く。鍵の作成と登録はユーザー側 ([議事録 32](./minutes/32-android-app.md))
- [x] #148 リリースの説明文から、USB デバッグと上書き更新の 2 つの注意を外す (ユーザーの判断) ([議事録 32](./minutes/32-android-app.md))
- [x] #147 ブラウザ版とアプリ版で合わない文言を直す (About 画面・プライバシーポリシーの書き出し)。アプリ版では効かない「外部サイトから開くリンク」の設定を隠す。reviewer エージェントの確認項目に版ごとの文言を追加 ([議事録 35](./minutes/35-android-scheduled-posts.md))
- [x] #146 Android アプリ版の予約投稿: 予約した時刻に通知でお知らせし、押して開くと投稿する。アプリ版では「ブラウザ」の文言を出さない。README に注意を追記 ([議事録 35](./minutes/35-android-scheduled-posts.md))
- [x] #145 容量を使いすぎないよう、自動で作ったプレリリースは新しいものから 5 件だけ残して古いものをタグごと消す。Actions の成果物の APK は 7 日で消す ([議事録 32](./minutes/32-android-app.md))
- [x] #144 main に入るたびに、APK を GitHub のリリース (プレリリース `v<版>`、動作確認用のデバッグ版と明記) に出す。書き込み権限はリポジトリのコードを動かさないリリース用のジョブだけに与える ([議事録 32](./minutes/32-android-app.md))
- [x] #143 Android の APK を zip ではなく `redocean-<版>.apk` で成果物に置く。版は package.json の version と GitHub Actions の実行番号 (versionName・versionCode・about 画面に反映) ([議事録 32](./minutes/32-android-app.md))
- [x] #140 PR の決まりを強化: レビューの指摘 (高・中) を直す前にコミット・プッシュしない (CLAUDE.md・ship スキル)
- [x] #139 本番に CSP が入っていなかった不具合を修正 (index.html の書き方が変わり置換が空振りしていた)。見つからなければビルドを失敗させ、CSP を効かせた E2E を CI に追加 ([議事録 33](./minutes/33-csp-missing.md))
- [x] #136 Android アプリ版 (Capacitor)。ブラウザ版と同じソースから `npm run build:android` でビルドし、CI でデバッグ用 APK を作る。ログインはアプリパスワード ([議事録 32](./minutes/32-android-app.md))
- [x] #129 スレッドの先頭へ戻るボタン (#12343: 0)。親投稿のあるスレッドで下へスクロールすると「先頭の投稿へ」ボタンを浮かせて出す。設定でオフにできる ([議事録 36](./minutes/36-thread-top-button.md))
- [x] #153 依存の更新 (2026-11-29)。Capacitor 8.6.3、AndroidX (activity 1.13.0・appcompat 1.8.0・core 1.18.0・fragment 1.9.1・webkit 1.18.0)、AGP 8.13.2、google-services 4.6.0、Gradle 8.14.8。TypeScript 7・AGP 9 / Gradle 9 / compileSdk 37・Cordova 15 は対応待ちで見送り。間接依存は #154 ([議事録 37](./minutes/37-dependency-update.md))
- [x] #89 使っていないブランチの削除 (2026-11-29)。dev・staging と、閉じた Dependabot の PR のブランチ 2 本 (同じ変更は main に入っている) を削除した。どれも main にない変更はなかった。戻すときの最後のコミット: dev `a3879d9`、staging `9a7e3dc`、dependabot/github_actions/actions/checkout-7 `353b85a`、dependabot/github_actions/actions/upload-pages-artifact-5 `77d39b5`
- [x] #95 5〜10 枚の画像投稿 (ギャラリー)。5 枚以上は app.bsky.embed.gallery、4 枚までは従来の app.bsky.embed.images で送る。設定でオフにでき、オフでは 4 枚まで ([議事録 38](./minutes/38-gallery-post.md))
- [x] #127 スレッドを続けて書いて一度に投稿。2 件目以降は文字だけで、1 件ずつ前の投稿への返信として投稿する。途中で失敗したら残りを画面に残し、続きから投稿できる。連番は付けない ([議事録 39](./minutes/39-thread-compose.md))
- [x] #156 グループチャットで作成者が抜けられない不具合を修正。作成者はロックしてからでないと抜けられない仕様 (leaveConvo の OwnerCannotLeave) のため、抜けるときに先にロックし、確認の文言でロックされることを知らせる ([議事録 40](./minutes/40-chat-owner-leave.md))
- [x] #160 手元のテスト用 PDS (`tools/dev-pds/`、@atproto/dev-env)。PDS と PLC を手元で動かし、テスト用アカウント 2 つで、ログインと書き込みを本物の PDS で確かめられるようにした ([議事録 42](./minutes/42-dev-pds.md))
- [x] #161 いじわるテストのエージェント (`adversarial-tester`) を追加し、実装の手順 (implement-todo) の確認に組み込んだ。開発の流れを図と表にまとめた ([議事録 43](./minutes/43-adversarial-tester.md))
- [x] #164 通知・DM の時刻にも、マウスを重ねると正確な日時を出す (投稿の一覧は対応済みだった) ([議事録 45](./minutes/45-s-tier.md))
- [x] #163 プロフィールのフォロワー数・フォロー数・投稿数を隠す設定 ([議事録 45](./minutes/45-s-tier.md))
- [x] #193 ドメインのミュート (サブドメインを含む。フィード・リスト・検索・デッキで隠し、プロフィール・ブックマーク・引用の一覧では隠さない。端末に保存) ([議事録 45](./minutes/45-s-tier.md))
- [x] #195 スレッド投稿の連番 (1/n)。番号も 300 書記素に含め、途中から続けるときも通しの番号 ([議事録 45](./minutes/45-s-tier.md))
- [x] #184 投稿画面の画像の貼り付け・ドラッグ&ドロップ・並べ替え (送信中は操作を止める) ([議事録 45](./minutes/45-s-tier.md))
- [x] #211 入力欄のフォーカスの枠がラベルに重なっていたのを修正 ([議事録 45](./minutes/45-s-tier.md))
- [x] #212 アプリやタブを裏から戻したとき・投稿して戻ったときに新着を読み直す (これまでは 60 秒ごとの定期更新だけだった) ([議事録 45](./minutes/45-s-tier.md))
- [x] #126 通知を種類で絞り込むタブ (すべて・返信と引用・メンション・フォロー・新着投稿) ([議事録 46](./minutes/46-notification-filter.md))
- [x] #114 通知のまとめ表示 (同じ投稿へのいいね・リポストを 1 件に) とフォロー中の人だけの絞り込み ([議事録 48](./minutes/48-notification-group.md))
- [x] #104 リスト・カスタムフィードでもリポスト・引用を隠す、人ごとにリポストを隠す ([議事録 49](./minutes/49-repost-filter-thread-reader.md))
- [x] #167 スレッドの通し読み (作者の連投だけを 1 つの文章として読む) ([議事録 49](./minutes/49-repost-filter-thread-reader.md))
- [x] #178 DM の返信 (返信先を吹き出しに引用で表示) ([議事録 50](./minutes/50-chat-reply-group.md))
- [x] #205 グループチャットのメンバーと設定の管理 (一覧・追加・削除・名前の編集・ロックの解除) ([議事録 50](./minutes/50-chat-reply-group.md))
- [x] #165 デッキの列の種類を増やす (いいね・ブックマーク・チャット・画像だけ) ([議事録 51](./minutes/51-deck-types-feed-filter.md))
- [x] #172 ホーム・「すべて」タブの端末側の絞り込み (画像だけ・リンクだけ・たまに投稿する人だけ) ([議事録 51](./minutes/51-deck-types-feed-filter.md))
- [x] #106 投稿画面でアカウントを選んで投稿する ([議事録 52](./minutes/52-multi-account.md))
- [x] #177 別のアカウントでいいね・リポストする ([議事録 52](./minutes/52-multi-account.md))
- [x] #103 複数アカウントの通知をまとめて見る (どのアカウント宛てか・アカウントごとの未読の数) ([議事録 52](./minutes/52-multi-account.md))
- [x] #215 公式 SDK @atproto/api を 0.32.11 に更新 (権限付きのデータ「スペース」の API が加わった版。公開から 3 日未満だが、ユーザーの判断で取り込んだ) ([議事録 53](./minutes/53-atproto-api-0.32.11.md))
- [x] #216 スペース (権限付きのデータ) の調査: 手元のテスト用 PDS (tools/dev-pds を 12/1 以降の版に) で、サーバーを持たないブラウザの OAuth クライアントから `space:` 権限を求め、自分だけのスペースを作って読み書きできるかを確かめる。client metadata の書き方・同意画面・対応していない PDS の見分け方も調べる。#217〜#221 の前提。結果: ブラウザの OAuth で `space:` 権限を求め、スペースを作って読み書きできた (手元の PDS 0.6.1) ([議事録 54](./minutes/54-atproto-spaces.md))
- [x] #222 報告の決まりの見直し: 「本番 (実アカウント) では試していない」を毎回は書かず、本物のサーバーでしか分からない点があるときだけ具体的に書く (CLAUDE.md) ([議事録 55](./minutes/55-report-rule.md))
- [x] #154 間接依存の更新 (2026-12-02)。cross-spawn 7.0.6 → 7.1.1 (critical の GHSA-ghv9-86vm-4v8m の修正。7.1.2 は公開から 3 日未満のため 7.1.1)、@babel/runtime 7.29.16、muggle-string 1.0.6、caniuse-lite 1.0.30001829。ほかは公開から 3 日未満のため見送り ([議事録 56](./minutes/56-indirect-deps.md))
- [x] #217 設定の同期をスペースに保存する (試験的、既定はオフ): 「設定の同期を、自分だけが見られる場所（スペース）に保存する」をオンにすると、自分だけのスペース `org.forza7.redocean.personal` に保存し、公開のレコードにも保存し続ける (ユーザーの判断。スペースが使えなくなっても引き継げる)。読むときは新しいほう。スペースに使えない理由 (対応していないサーバー・権限なし) が分かれば画面に出す。スペースの権限は、スペースの機能を使うときだけ OAuth で求める (client metadata には上限として書く)。使えなくなることがある旨の注意書き (SpaceNotice) を出す ([議事録 57](./minutes/57-spaces-features.md))
- [x] #218 端末だけのデータもスペースで同期する (試験的、既定はオフ): ミュートしたドメイン・リポストを隠す人・自分用メモ・既読位置・期限付きミュート / ブロックの解除予定・弱いミュート・デッキの列・検索のタブを、そのアカウントの自分だけのスペース (`org.forza7.redocean.deviceData`、rkey はカテゴリ名) に保存する。公開のレコードには入れない。動画の音量・通知の許可・API キーは入れない。まとめ方はカテゴリごとの後勝ち (初めての同期は和集合、既読位置はいつも進んだほう)。変えたら 2 秒待って同期し、アカウントを切り替えた直後は書かない。取り込むときは型と上限を検証する ([議事録 57](./minutes/57-spaces-features.md))
- [x] #219 非公開のブックマークのフォルダとメモ (試験的、既定はオフ): 公式のブックマークに、自分だけのスペースでフォルダ分けとメモを足す。フォルダは `org.forza7.redocean.bookmarkFolder` (名前 50 文字まで・100 個まで)、付加情報は `org.forza7.redocean.bookmark` (rkey は投稿の URI の SHA-256 を base32 にしたもの、メモ 1000 文字まで)。ブックマークの画面でフォルダの絞り込み・管理、投稿ごとにフォルダとメモ。データは PDS だけに置き、ブラウザには保存しない。公式のブックマークを外したら付加情報も消す (失敗しても公式は成功)。使えないときは注意書きと理由を出し、公式の一覧はそのまま。参考: Rito の private bookmark ([議事録 57](./minutes/57-spaces-features.md)・[議事録 54](./minutes/54-atproto-spaces.md))
- [x] #220 親しい友だちだけの投稿 (試験的、既定はオフ): 自分の「親しい友だち」のスペース (`org.forza7.redocean.circle`、skey `friends`、メンバーは読むだけ) に、テキストだけの投稿 (`circlePost` に text・createdAt・langs。300 書記素まで) を置く。メニューの「親しい友だち」(/friends) で投稿・自分と参加した親しい友だちの投稿を新しい順に読む・自分の投稿の削除、/friends/members でメンバー (ハンドルで追加・外す)・招待のリンク・DM で招待を送る (内容を見せてから)。招待のリンク (/spaces/join?ref=) で、読めるかを確かめてから参加を記録する。外された・消されたものは知らせて参加の記録を消せる。公式アプリには見えないこと・暗号化ではないことを画面に書く ([議事録 57](./minutes/57-spaces-features.md))
- [x] #221 共同で作るリスト・招待制の掲示板 (試験的、既定はオフ): グループ (`org.forza7.redocean.group`) を作り (名前・説明・種類を `groupInfo` / `self`、持ち主だけが書く)、メンバー (読む・書く) を管理。掲示板はメンバーがそれぞれ自分の PDS の `groupNote` に書き、全員の分を新しい順に。共同のリストはそれぞれ `groupListItem` (subject は DID) を足し、同じ人は 1 つにまとめる。メニューの「グループ」(/groups) に自分のもの・参加したもの、グループの削除 (持ち主)・抜ける (参加の記録を消すだけ) ([議事録 57](./minutes/57-spaces-features.md))
- [x] #224 通知 (スナックバー) が 320px の画面で左に切れる: Vuetify の最小幅 344px のままだったため、画面の幅に収まるようにした (#217・#218 を手元の PDS で確かめたときに見つけた。[議事録 57](./minutes/57-spaces-features.md))
- [x] #225 tar の脆弱性 (GHSA-25mm-r35j-6hgm、high。UnpackSync が止まらない。12/1 公開): 修正版は tar 8 だけで、@capacitor/cli 8.6.3 は tar ^7 を要求する。ユーザーの判断で、overrides で tar 8.0.2 (公開から 3 日以上) を入れた。cap の展開 (extractTemplate) と npm run build:android (cap sync) が動くことを確かめた ([議事録 57](./minutes/57-spaces-features.md))
- [x] #226 スペースを使う機能 (#217〜#221) の残した細かい点: 投稿欄のバイトの上限の表示と理由、文字の数え方 (書記素) をそろえる、メンバーを外している間の他の「外す」、書いた人が 200 人を超えたときの知らせ、全員分の読み込みの期限と打ち切り、設定のレコードに __proto__ があるとき・未来の updatedAt・手動の読み込みの理由の出し方、ログアウトでメモリの状態を消す、同意済みの判定をコレクション・manage まで ([議事録 57](./minutes/57-spaces-features.md))
- [x] #227 Google Play 向けに、CI (main・workflow_dispatch) で署名前の AAB をビルドする (暫定の鍵では署名しない) ([議事録 58](./minutes/58-google-play.md))
- [x] #228 本番用 (Play のアップロード用) の鍵で AAB に署名する準備: Variables ANDROID_UPLOAD_CERT_SHA256 とシークレットがあるときだけ動く、依存を動かさない sign ジョブ。手順は android/signing/README.md。暫定の鍵の APK の切り替え (#152) は鍵ができてから ([議事録 58](./minutes/58-google-play.md))
- [x] #229 プライバシーポリシーの見直し: Android 版・通知・スペースの機能・設定の同期・外部への送信・データの削除・お問い合わせ ([議事録 58](./minutes/58-google-play.md))
- [x] #230 Google Play の掲載情報 (日本語・英語、アプリ名は redocean、商標の注記) とデータ セーフティの回答 (「収集する・共有しない」) の下書き、公開までの手順の一覧 (docs/play-store/) ([議事録 58](./minutes/58-google-play.md))
- [x] #231 ストア用のスクリーンショット (架空のデータ。スマートフォン・7 インチ・10 インチ × 日本語・英語。e2e/store-shots.cjs) ([議事録 58](./minutes/58-google-play.md))
- [x] #232 自分だけのスペースのデータを消すボタン (端末のデータだけ / すべて。消す前に同期をオフにする。端末のデータと公開の設定は消さない) ([議事録 58](./minutes/58-google-play.md))
- [x] #233 ログイン画面に、Bluesky の利用規約・コミュニティガイドラインと、プライバシーポリシーへのリンク (Google Play の UGC のポリシー) ([議事録 58](./minutes/58-google-play.md))
- [x] #234 Play Console に入れる内容の入力表 (アプリのコンテンツ・ストアの設定・掲載情報・クローズド テスト。審査用のログインの英文・レーティングと対象年齢の考え方) と、フィーチャー グラフィック・ストア用のアイコン (docs/play-store/console-input.md・graphics/) ([議事録 59](./minutes/59-play-console-input.md))
- [x] #235 セキュリティ事故の報告の決まり (forza7taka/audit の log/ に書いて push する) と、見回りで止めてはいけない TODO の [要確認] の印を CLAUDE.md に書く ([議事録 60](./minutes/60-incident-report-rule.md))
- [x] #236 セキュリティ事故の報告先を forza7taka/audit (アーカイブ済み) から forza7taka/manager (非公開) に書き換える ([議事録 60](./minutes/60-incident-report-rule.md))
- [x] #238 Android のパッケージ名 (applicationId) を org.forza7.redocean から jp.forza7.app.redocean に変える (Play Console に上げる前。ユーザーの判断)。OAuth の戻り先のスキーム・レコードの名前・Java のパッケージ (namespace) は変えない ([議事録 62](./minutes/62-package-name.md))
- [x] #237 (ユーザー側。2026-12-10 にユーザーが済んだと報告) **Google Play Console のアップロード鍵を、新しい redocean の鍵 (証明書 CN=redocean、SHA-256 `C3:CF:0A:…:CB:71:28`。2026-12-09 に登録し直したもの) にする。** 済むまで、毎回の報告の最後に知らせていた (ユーザー 2026-12-09)。
  - Play Console にまだ AAB を上げていなければ: 最初のアップロードを、新しい鍵で署名した AAB (証明書が CN=redocean・`C3:CF:0A:…` のもの。2026-12-09 に v0.2.0.93 で確かめた) にする。最初に上げた鍵がアップロード鍵になる。
  - 前の鍵 (`48:50:2A:…:A6:53`) や、取り違えた別の鍵の AAB (v0.2.0.92) を上げていたら: Play Console の「アプリの完全性 → アプリの署名」で、アップロード鍵のリセットを申請する (新しい鍵の証明書 `upload_certificate.pem` を添える。手順は android/signing/README.md の「鍵をなくしたとき・漏れたとき」)。リセットが承認されるまで、新しい鍵の AAB は Play に受け付けられない。
  - 済んだので、毎回の報告で知らせる決まり (CLAUDE.md) は消した ([議事録 61](./minutes/61-stop-provisional-key.md))
- [x] #214 gitleaks の指摘: 2023 年のコミット (1bac889) に翻訳用の Google Cloud API キーが残っていた。`.gitleaksignore` で除外した。キーの削除はユーザーが Google Cloud のコンソールで済ませた (2026-12-10) ([議事録 47](./minutes/47-gitleaks-old-key.md))
- [x] #239 文書 (docs/・*.md) だけの変更では、Android のビルドとサイトのデプロイを動かさない (paths-ignore。ユーザーの判断)。セキュリティと check は毎回動かす ([議事録 63](./minutes/63-skip-ci-for-docs.md))
- [x] #240 app.forza7.jp に載せる redocean のページの元は app.forza7.jp の content/redocean/ (ユーザー 2026-12-11)。docs/policy/README.md に直し方を書いた
- [x] #241 Capacitor を 9 にそろえる (Dependabot で一部だけ 9 になり main の CI が止まった)。AGP 9・Gradle 9・minSdk 26・SDK 37・Node 24。R8 はオフのまま ([議事録 64](./minutes/64-capacitor-9.md))
- [x] #243 投稿用リンク `/intent/compose?at-uri=at://…` で、その投稿を引用した投稿画面を開く (公式アプリ PR #12399 に合わせる。読めない・引用が禁止・ブロック・通信の失敗のときは引用を外して理由を知らせる。設定は既存の「外部サイトから開くリンク」) ([議事録 64](./minutes/64-weekly-requests-intent-quote.md))
- [x] #255 Google Play の「児童の性的虐待と搾取 (CSAE) に対する基準」のページを app.forza7.jp に出す (https://app.forza7.jp/redocean/android/child-safety 。元は app.forza7.jp の content/redocean/android/child-safety.*.html) ([議事録 66](./minutes/66-csae-standards.md))
- [x] #249 本文のハッシュタグのメニュー (このタグの投稿を検索・このタグで投稿・タグをコピー)。公式アプリ v1.139.1 (social-app #12635) に合わせる。見えている文字と facet のタグが違うもの・公式 SDK がタグと見なさない形は、これまでどおり検索へのリンク。「このタグで投稿」のタグは履歴の state で渡し、外部のリンクからは入らない。設定「ハッシュタグのメニュー」でオフにできる ([議事録 67](./minutes/67-weekly-requests-hashtag-menu.md))
- [x] #263 開発用の依存 domutils の脆弱性 (GHSA-42h4-gpjh-8xhf・GHSA-67qx-9g9r-35qr、high。postcss-html → htmlparser2 → domutils 3.2.2) を、package.json の overrides (htmlparser2 の下の domutils を ^4.1.2) で直す。本番のバンドルには入らない。.vue の style を stylelint が検査していることを見張るテスト (tests/stylelintVue.test.ts) を足した。postcss-html か htmlparser2 が domutils 4.1.2 以上に対応したら override を外す ([議事録 68](./minutes/68-weekly-requests.md))
- [x] #264 元のリポジトリを GitLab にした流れに、CLAUDE.md・docs/claude・スキル・README を合わせる (PR → MR、GitHub は `main` の同期とサイト公開)。議事録 69
- [x] #267 ふだんの Android のビルドを GitLab にし、GitHub の `android.yml` は手動だけの予備にする。鍵は両方同じ (2026-12-29 に作り直し)、Play のアプリ署名鍵も同じ鍵にする。versionCode は時刻から決める ([議事録 70](./minutes/70-android-build-gitlab.md))
- [x] #269 開発用の依存 tar の脆弱性 (GHSA-q6pp-gp3x-fc7h・GHSA-qxp6-2fh7-hvwj、high。@capacitor/cli → tar 8.0.2) を、package-lock.json の更新 (8.2.3) で直す。公開サイトには入らない ([議事録 71](./minutes/71-tar-audit.md))
- [x] #270 ストアへの提出の自動化 (`vX.Y.Z` のタグで Google Play の内部テストと TestFlight。本番は手動) と、iPhone アプリ版 (Capacitor の iOS。#142 から)。鍵の登録・ストアの準備・実機の確認は #272 ([議事録 72](./minutes/72-store-release.md))
- [x] #271 開発用の依存 ws の脆弱性 (GHSA-rx28-c24h-x234 など 4 件、high。happy-dom → ws 8.23.1) を、package-lock.json の更新 (8.23.4) で直す。公開サイトには入らない ([議事録 72](./minutes/72-store-release.md))
- [x] #275 事故の知らせ方を、全プロジェクト共通の形 (docs/dev/incident.md) にする。ユーザーとセッション「統括」に知らせ、記録は統括が残す (#236 の変更) ([議事録 73](./minutes/73-incident-report-rule.md))

## 作業中

- [~] #12 実アカウントでの動作確認 — 確認項目を docs/real-account-check.md にまとめた。実アカウントでの確認待ち (OAuth の戻りの処理を含む)

## 未着手

- [-] #150 GitHub の APK 用に別の本番用の鍵を作る — 見送り: ユーザーの判断で、APK もアップロード用の鍵で署名する (#152、[議事録 61](./minutes/61-stop-provisional-key.md))
- [x] #152 暫定の鍵 (#151) をやめる: リポジトリから provisional.jks を消し、APK と AAB を Google Play のアップロード用の鍵で、依存を動かさない sign ジョブで署名する (ユーザーの判断で、APK 用の別の鍵 #150 は作らない)。署名した証明書の照合 (Variables の ANDROID_UPLOAD_CERT_SHA256) をやめる。PR は署名しない。利用者は一度入れ直し ([議事録 61](./minutes/61-stop-provisional-key.md))
- [x] #142 iPhone 版 (Capacitor の iOS。Android 版と同じソース)。ビルドには Mac と Xcode が必要 (このコンテナでは不可。GitHub Actions の macOS 環境ならビルドとシミュレータのテストはできる)。配布には Apple Developer Program (年 99 ドル) と App Store の審査、署名の証明書 (ユーザー側で作成・保管) が必要。通知はアプリを開いている間に限られる。Apple Developer に登録するか決まってから進める ([議事録 32](./minutes/32-android-app.md)) → #270 で実装
- [ ] #141 (assetlinks.json には 2026-12-29 に作り直した鍵の指紋を入れる。Play のアプリ署名鍵も同じ鍵。以前の鍵の指紋は入れない) Android アプリ版の OAuth の戻り先を App Links (https://redocean.forza7.org/ 配下) にする。独自スキームと違い、ほかのアプリが横取り・なりすましできない。AT Protocol の仕様でネイティブアプリの https の戻り先は使える (client_id と同じオリジン)。リリース用の署名鍵 (ユーザー側で作成・保管) ができてから、`.well-known/assetlinks.json` に指紋を置く ([議事録 34](./minutes/34-android-oauth-notifications.md))
- [ ] #123 翻訳の自信がない訳語をネイティブスピーカーに確認してもらう (詳細は [議事録 27](./minutes/27-i18n.md) の「確認できていないこと・制限」)
  - 韓国語: 「話題」(인기) を公式の Discover に合わせるか、モデレーションのラベル名 (선정적・자극적인 미디어・비성적 노출)、「弱いミュート」(소프트 뮤트)、通知の「님이 …」の組み立て
  - ドイツ語: 「いいねを取り消す」(Gefällt mir nicht mehr) の長さ、「弱いミュート」(Sanftes Stummschalten)、通知 (Mitteilungen)・ホーム (Startseite) が公式と同じか
  - フランス語: 「話題」「急上昇」(Populaires / En vogue)、性別の一致 (男性形にそろえた)、ミュートの解除日時の言い回し
  - スペイン語: 「ライブ配信中」(En directo / En vivo)、「話題」「急上昇」(Destacados / Popular)、ミュートの解除日時の言い回し
  - ポルトガル語: 投稿欄の案内 (E aí?)、「トレンド」と「急上昇」が同じ訳 (Em alta)、ラベル名 (Mídia explícita)

ユーザー要望から (議事録 17。括弧内は social-app の issue 番号と 👍 数):

- [ ] #54 新機能 (見送り): 連絡先からの友達探し (電話番号の確認など公式アプリ側の手続きが必要) — 年齢確認は #92、リンク編集は #93 に分離



他のクライアントにもない (未確認を含む) 要望から (議事録 19)。

- 要望の強さは social-app の issue の 👍 数 (https://github.com/bluesky-social/social-app/issues/番号)。
- 「他クライアント」は Web 検索での確認のみで、各アプリは実際に触っていない。
- 実装メモは着手時の目安。

- [ ] #69 リスト経由のミュートの例外 (個別に解除・フォロー中の人は表示)
  - 要望: #3186 (👍 8)、#6772 (👍 10)、#6464 (👍 11)
  - 他クライアント: 未確認
  - 実装メモ: `viewer.mutedByList` を見て、表示側で上書きする
  - 制約: ブロックリストは AppView が強制するため、例外を作れない
- [ ] #76 自分が追加されたリスト / スターターパックの確認・通知
  - 要望: #5493 (👍 41)、#6062 (👍 10)、#6297
  - 他クライアント: Web ツールの Clearsky にあり。クライアントは未確認
  - 制約: 公式 API では逆引きできない。外部サービス Constellation (microcosm) のバックリンク API で listitem の subject を逆引きする必要があり、第三者サービスに依存するため要検討

参考: Bluesky Repost Hider (addons.mozilla.org/ja/firefox/addon/bluesky-repost-hider)、Skyscraper の期限付きミュート紹介記事、
Constellation (tangled.org/nekomimi.pet/microcosm-rs/tree/main/constellation)

2026-11-28 の要望調査から (議事録 26)。
- 要望の強さは social-app の issue の 👍 数 (https://github.com/bluesky-social/social-app/issues/番号)。他クライアントの状況はほぼ未確認。

- [ ] #98 フォロー中の人をまとめてリストに追加
  - 要望: #5818 (👍 24)
  - 実装メモ: getFollows + applyWrites (listitem)
- [ ] #101 プロフィールからスターターパックに追加・削除
  - 要望: #6104 (👍 15)
  - 実装メモ: app.bsky.graph.getStarterPacksWithMembership、listitem の作成 / 削除
- [ ] #110 リストの書き出し / 読み込み
  - 要望: #3085 (👍 6)
- [ ] #111 自分がいいねした投稿の検索
  - 要望: #7971 (👍 6)、#12544 (👍 0。画像・動画・返信・引用での絞り込みも。議事録 64)
  - 制約: サーバ側に検索がないため、全件を取得して端末で絞り込む (件数が多いと重い)
- [ ] #112 投稿を画像としてコピー
  - 要望: #11047 (👍 6)。公式アプリが「投稿を画像として共有」を実装した (social-app PR #12493、2026-12-02。議事録 64)
  - 制約: cdn.bsky.app の画像を canvas に描くための CORS の許可は未確認
- [ ] #115 要検討: ラベラーの購読上限 (20) の引き上げ (#5618: 64) — 上限がクライアント側か AppView 側かの確認が先
- [ ] #116 要検討: ブックマークのフォルダ (#1527: 11) — app.bsky.bookmark にフォルダがないため、端末だけの保存になる
- [ ] #117 要検討: おすすめに載らないよう申告 (app.bsky.actor.contentVisibilityDeclaration) — AppView が反映するか未確認
- [ ] #118 要検討: 自分の投稿の閲覧数の表示 / 非表示 (#12479: 4) — SDK 0.32.11 の app.bsky.feed.defs#postView にも viewCount はない (2026-12-05 に確認。議事録 64)。公式の lexicon に入るまで待つ。公式アプリが v1.138 でベータ提供を始めた (自分の投稿のみ。GIGAZINE 2026-11-20。議事録 28)
  - 2026-12-19 追記: @atproto/api 0.34.2 (2026-12-17) にもまだ viewCount はない。公式アプリは閲覧数の説明 (ヒント) を足した (social-app PR #12741) ([議事録 67](./minutes/67-weekly-requests-hashtag-menu.md))
- [ ] #119 要検討: プロフィールのリンクを開く前に行き先を示す (#12155: 5) — redocean は URL をそのまま表示しているため必要か検討
- [ ] #120 再検討: 投稿の編集 (#59) — app.bsky.feed.getPostVersions と postView の editedAt が lexicon に加わった。AppView が編集を反映する可能性
  - 2026-12-12 追記: @atproto/api 0.33.0 (2026-12-03) で getPostVersions と postView・viewRecord の editedAt が SDK に入った (redocean は 0.32.11 で未対応)。他人の投稿の「編集済み」と履歴の表示は、SDK を 0.33 に上げれば作れる。編集の条件 (5 分以内・1 回など) は非公式の記事だけで未確認 ([議事録 65](./minutes/65-weekly-requests.md))
  - 2026-12-19 追記: 公式が 2026-12-15 に編集をベータ公開した (設定の「ベータ機能」で選んだ人だけ。投稿から 5 分以内・本文だけ・履歴は公開。Android Headlines 2026-12-16 https://www.androidheadlines.com/2026/12/bluesky-edit-button-beta-rules.html )。公式アプリは編集の機能の出し分け (gate) を外す変更 (PR #12759。題名から)・編集後の版を返信先に出す (PR #12719) を入れた。AppView が「正しい編集」と認める条件は lexicon に書かれておらず (getPostVersions の説明は「AppView が受け入れた版だけ」)、記事だけでは決められないので、書き込み (編集する側) は引き続き要検討。表示する側は #256 に分けた ([議事録 67](./minutes/67-weekly-requests-hashtag-menu.md))

2026-11-28 の週次の要望調査から (議事録 28)。
- 公式アプリの新機能 (GIGAZINE の記事) と、2026-10 以降に立った social-app の issue から。他クライアントの状況は未確認 (触っていない)。

- [ ] #125 引用の一覧を人気順でも並べる (新しい順 / 人気順の切り替え)
  - 要望: 公式アプリが v1.135 で対応 (GIGAZINE 2026-10-19)
  - 他クライアント: 未確認
  - 実装メモ: app.bsky.feed.getQuotes の sort (`latest` / `top`)。SDK 0.32.9 は対応済み
- [ ] #128 フィードを投稿の言語で絞り込む (#12259: 1)
  - 他クライアント: 未確認
  - 実装メモ: 投稿の langs を見て表示側で絞る。言語の付いていない投稿は表示する
- [ ] #130 動画の画質の選択 (#12333: 0)
  - 実装メモ: hls.js の levels を選べるメニュー (自動 / 各画質)
  - 制約: Safari のネイティブ HLS では画質を選べない
- [ ] #131 要検討: 名前・タグでの自動ブロック (#12124: 0) — 誤ってブロックしやすく、書き込みが多い。ミュートワードで足りるか検討
- [ ] #132 要検討: 自分の投稿の一括管理・一括削除 (#11859: 0) — 戻せない操作のため、確認画面と件数の上限を決めてから
- [x] #223 (2026-12-02 13:00 以降) cross-spawn を 7.1.2 に上げる。7.1.1 は PATH から見つけたバッチファイル (gradlew.bat など) を起動すると %~dp0 がカレントディレクトリになる不具合がある (今の build:android は Gradle を起動しないので当たらない)。公開から 3 日たってから ([議事録 56](./minutes/56-indirect-deps.md))
  - 2027-01-01: 7.1.2 にした (公開から 1 か月)。変更は `lib/parse.js` の 1 か所だけ (バッチファイルを、見つけた場所のパスで起動する)。公開者は前と同じで、integrity はレジストリの値と一致
- [x] #155 通知 (スナックバー) の位置。右上に出るため、見出しの右のボタン (「投稿する」など) を 8 秒間覆い、その間押せない (マウスを重ねるとタイマーも止まる)。#127 の確認中に気づいた ([議事録 39](./minutes/39-thread-compose.md))
  - 案 1 (見出しの下に出す) にした ([議事録 88](./minutes/88-toasts-and-relogin.md))
  - 案 1: 見出しの下に出す (`.v-snackbar--top` を 64px 下げる)。1280・390・320px で投稿ボタンと重ならないことを確認済み。キーボードにも隠れない
  - 案 2: 下に出す (Material の標準)。スマートフォンでは下部のナビと投稿ボタン (✏️) を避けるため下から 150px ほど上になる。Android の Chrome ではキーボードの裏に隠れることがある
  - 追記 (#193 の確認中): 320px の幅では、右上に出る通知の左端が画面から切れていた

- [ ] #157 相互フォローでない相手の一覧 (片思い: 自分だけがフォロー / 片思われ: 相手だけがフォロー)。公式アプリにない。出典: Bluesky Scrapbox wiki「関連ツール」(BBalloon など外部ツールで需要) ([議事録 41](./minutes/41-scrapbox-requests.md))
  - 実装メモ: app.bsky.graph.getFollows と getFollowers をページ送りで全件取り、突き合わせて表示する。件数が多い人向けに上限と進み具合を出す。結果は保存しない
- [ ] #158 フォロー・フォロワーの一覧の書き出し (CSV)。公式アプリにない。出典: 同上 ([議事録 41](./minutes/41-scrapbox-requests.md))
  - 実装メモ: DID・ハンドル・表示名を CSV にして端末に保存する (外部に送らない)。#110 リストの書き出しと仕組みを合わせる
- [ ] #159 要検討: 翻訳で DeepL も選べるようにする。出典: 同上 (翻訳を Google 以外で開きたいという声) ([議事録 41](./minutes/41-scrapbox-requests.md))
  - 追加の案: ブラウザ内蔵の Translator API (Chrome・Edge のデスクトップ版) なら中継も API キーも要らない (TOKIMEKI が対応。議事録 44)
  - 制約: DeepL の API はブラウザからの直接の呼び出し (CORS) を許していないため、中継が要る可能性が高い。API キーを第三者の中継に渡さない方法が見つかるまで進めない

- [ ] #162 投稿の URL を貼り付けたら引用にする。出典: Bluesky Overhaul (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: getPosts で取得し app.bsky.embed.record
- [ ] #166 予約リポスト。出典: deck.blue (予定) (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: #53 の予約の仕組みで app.bsky.feed.repost
- [ ] #168 プロフィール画面から、その人の投稿を検索する入口。出典: Skeets (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: searchPosts の author。#47 の詳細検索を流用
- [ ] #169 低データモード (一覧で画像・動画を読み込まず、押したら読む)。出典: Skeets・Openvibe (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 表示だけ
- [ ] #170 いいね数が一定以上の返信だけを表示する。出典: Skeets (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 表示側で絞る
- [ ] #171 通報の送り先 (購読中のラベラー) を選ぶ。出典: Skeets (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: createReport を atproto-proxy で。src/lib/labelers.ts の proxy を流用
- [ ] #173 定型文 (よく使う文を登録して投稿画面で入れる)。出典: Klearsky (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 端末に保存。README のデータの保存先に足す
- [ ] #174 タイムフィード (ある投稿の前後の時刻の投稿を読む)。出典: Klearsky (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 要確認: 公開 API での取り方
- [ ] #175 ハンドルの変更履歴を見る。出典: Klearsky (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: plc.directory の /{did}/log/audit (公開データ)。CSP の connect-src に注意
- [ ] #176 引用を剥がす (自分の投稿を引用した投稿から外す)。出典: TOKIMEKI (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: app.bsky.feed.postgate の detachedEmbeddingUris
- [ ] #179 グループチャットの招待リンク・参加リクエスト。出典: TOKIMEKI (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: chat.bsky.group.createJoinLink・requestJoin・approveJoinRequest など
- [ ] #180 通知の受け取り条件 (誰から・種類) を Bluesky 側に保存する。出典: Klearsky (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: app.bsky.notification.putPreferencesV2
- [ ] #181 自分のライブ配信の状態を設定する。出典: Klearsky (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: app.bsky.actor.status を putRecord (表示は対応済み)
- [ ] #182 Atmosphere (相手が使っている AT Protocol のほかのアプリのレコードを表示)。出典: TOKIMEKI・Klearsky・Ouranos (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: describeRepo の collections と listRecords。各 lexicon の形の確認が先
- [ ] #183 Bluesky の障害状況の表示。出典: TOKIMEKI・Klearsky (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 要確認: 公式の状況ページの取り方と CSP
- [ ] #185 PC でアイコンにマウスを重ねるとプロフィールを出す。出典: TOKIMEKI (公式アプリ: あり (Web)) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: getProfile。キーボードでも開けるようにする
- [ ] #186 設定の検索。出典: TOKIMEKI (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 端末側だけ
- [ ] #187 同じ URL を含む投稿の一覧。出典: Ouranos (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: app.bsky.feed.searchPosts の url
- [ ] #188 画像の保存。出典: Ouranos (公式アプリ: あり (モバイル)) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: #77 動画の保存と合わせる
- [ ] #189 動画の字幕 (VTT) の添付。出典: Flashes (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: app.bsky.embed.video の captions (20 件まで)
- [ ] #190 画像の編集 (切り抜き・回転・反転)。出典: Skywalker・Flashes (公式アプリ: あり (切り抜き)) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: canvas で送る前に加工
- [ ] #191 フィードを古い順に読む。出典: Skywalker (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: #64 の既読位置と合わせる
- [ ] #192 文字の大きさの設定。出典: Skywalker (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 表示だけ。DADS の文字サイズのトークンに合わせる
- [ ] #194 認証者の一覧・信頼する認証者を足す。出典: Skywalker (公式アプリ: あり (一覧)) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: profileView の verification.verifications[].issuer
- [ ] #196 古い投稿を薄く表示する。出典: Skywalker (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 表示だけ
- [ ] #197 動画の再生速度。出典: Skywalker (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 表示だけ
- [ ] #198 要検討: AppView・チャット・動画サービスの切り替え (Blacksky・Eurosky など)。出典: Skywalker (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: atproto-proxy。OAuth の scope との兼ね合いを確認
- [ ] #199 要検討: 2 要素認証・メールアドレス・パスワードの変更。出典: Skywalker (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: com.atproto.server.requestEmailUpdate など。OAuth で呼べるか確認
- [ ] #200 要検討: リアルタイム更新・全体のフィード (Jetstream)。出典: SkyFeed・TOKIMEKI・Klearsky (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: 公開の Jetstream に WebSocket。CSP・通信量・負荷を確認
- [ ] #201 要検討: 画像の文字から ALT の候補を作る (端末内の OCR)。出典: Skeets・Flashes (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: tesseract.js など。ライブラリが大きい
- [ ] #202 要検討: 表示する文字と URL が違うリンク (Markdown 形式)。出典: deck.blue (公式アプリ: なし) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: facet#link で可能だが、なりすましのリンクに使われるおそれ
- [ ] #203 要検討: YouTube などの埋め込み再生。出典: Bluesky Overhaul (公式アプリ: あり (外部メディアの設定)) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: CSP の frame-src と Google への送信。既定はオフ
- [ ] #206 DM のリクエストの一覧を、グループへの参加リクエストも含めて出す。出典: 公式の lexicon (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: chat.bsky.convo.listConvoRequests (直接のリクエストと、自分が出したグループの参加リクエスト)。今は listConvos の status で分けているだけ
- [ ] #207 DM をすべて既読にする。出典: 公式の lexicon (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: chat.bsky.convo.updateAllRead
- [ ] #208 DM の新着を差分で受け取る (読み込み直しを減らす)。出典: 公式の lexicon (公式アプリ: あり) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: chat.bsky.convo.getLog のカーソルで、新着・削除・リアクションの変化だけを取る。今は getMessages を読み直している
- [ ] #209 プロフィールに、相手と共通のグループチャットを出す。出典: 公式の lexicon (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: chat.bsky.group.listMutualGroups
- [ ] #210 要検討: チャットの利用状況の表示と、チャットのデータの書き出し・削除。出典: 公式の lexicon (公式アプリ: 不明) ([議事録 44](./minutes/44-other-clients.md))
  - 実装メモ: chat.bsky.actor.getStatus・exportAccountData・deleteAccount。削除は戻せないので確認の画面が要る
- [x] #248 引用・返信の投稿画面で、投稿するアカウントを、作者にブロックされている (またはブロックしている) アカウントに替えても警告が出ず、送信できてしまう (引用が禁止の場合は警告が出る)。`targetProblem` (src/lib/multiAccount.ts) がブロックを見ていない。#243 のいじわるテストで見つけた。前からある挙動 ([議事録 64](./minutes/64-weekly-requests-intent-quote.md))
  - 直しは要らなかった。公式のサーバーは、ブロックの関係がある投稿を返さないので、今の画面でも警告が出て送信できない ([議事録 88](./minutes/88-toasts-and-relogin.md))
- [-] #204 見送り: ほかのクライアントにあるが、サーバーが要る・公開 API ではできない・Bluesky の範囲外のもの。投票、非公開リスト・クラウドブックマーク、サーバーでの AI の ALT、テーマストア・フィードビルダー (SkyFeed・TOKIMEKI)、株価の表示、Lightning の Zap、複数 SNS の統合 (Openvibe)、RSS の購読、Blacksky の限定公開投稿、Flashes の独自機能 (ストーリーズ・場所・ポートフォリオ)、他人のいいね一覧 (API が本人だけ)、自分をブロックした人 (逆引きできない)、音楽リンクの変換、投稿日時の任意指定 (並び順を乱す)、投稿の編集 (#59・#120) ([議事録 44](./minutes/44-other-clients.md))

2026-12-05 の週次の要望調査から ([議事録 64](./minutes/64-weekly-requests-intent-quote.md))。
- 2026-11-20 以降の social-app の issue (👍 は最大 4) と、同じ期間にマージされた公式アプリの PR から。他クライアントは未確認 (触っていない)。

- [ ] #241 投稿を DM で送る (投稿のメニューから会話を選び、投稿を埋め込んだメッセージを送る。グループも名前で探す)
  - 要望: 公式アプリ PR #12469 (2026-12-02。「Send post to…」でグループを名前で探す)
  - 他クライアント: 公式あり。ほかは未確認
  - 実装メモ: chat.bsky.convo.sendMessage の message.embed に app.bsky.embed.record (0.32.11 で確認)。送り先は listConvos から選び、名前の絞り込みは端末で。`buildMessageInput` (src/lib/chat.ts) に embed を足す。設定の項目が要る
- [ ] #242 要検討: モデレーションの受信箱 (自分の通報の結果・アカウントへの措置・異議申し立て・アカウントの状態)
  - 要望: 公式ブログ (2026-10-30 ベータ) https://bsky.social/about/blog/10-30-2026-moderation-inbox 、その後も公式アプリで拡充 (PR #12472・#12267・#12595・#12597)
  - 他クライアント: 公式あり (ベータ)。ほかは未確認
  - 実装メモ: tools.ozone.inbox.* (listReports・getActionedSubject・appealActionedSubject・getAccountStatus ほか。0.32.11 で確認)。PDS の代理 (atproto-proxy) で Bluesky のモデレーションサービスへ送る形とみられる
  - 制約: OAuth の権限 (transition:generic) で呼べるか、PDS が代理を許すかは、本物のサーバーでしか確かめられない。ベータのため仕様が変わりうる。0.33.1 で appealedAction・resolutionAction が加わった (議事録 65)
- [ ] #244 要検討: 新しい投稿検索 API (app.bsky.feed.searchPostsV2) で、除外条件 (作者・メンション・ドメイン・タグ・言語)・全期間・フォロー中の人だけ・件数の目安を使う
  - 要望: lexicon のみ (0.32.11 で確認。利用者の要望は見つけていない)。#47 の詳細検索を広げる
  - 制約: AppView に載っているか未確認 (認証なしでは 403)。ログインして確かめてから
- [ ] #245 要検討: Atmosphere のアプリの一覧 (おすすめアプリのカード)
  - 要望: 公式アプリ PR #12503・#12596 (2026-12-02〜03)。API は app.bsky.unspecced.getAtmosphereApps
  - 制約: 認証なしでは「Atmosphere Explore is not enabled」が返る。unspecced で変わりやすい。#182 とは別物 (アプリの紹介)。0.33.3 で category: 'featured' が加わり、getAtmosphereTimeline は消えた (議事録 65)

- [ ] #246 引用した投稿に、スレッドの何番目か (n/m) を出す
  - 要望: lexicon のみ (app.bsky.embed.record#viewRecord の opThreadPostIndex / opThreadPostCount。0.32.11 で確認)
  - 他クライアント: 未確認
  - 制約: AppView が値を入れて返すかは未確認。#195 (連番) と合わせる

2026-12-12 の週次の要望調査から ([議事録 65](./minutes/65-weekly-requests.md))。
- 2026-12-04 以降の social-app の issue (7 件、👍 は 0) と、記事・公式の投稿・@atproto/api の変更履歴から。他クライアントは未確認 (触っていない)。

- [ ] #250 投稿を他のアプリで共有する (OS の共有シート)
  - 要望: 公式アカウントの投稿 (2026-11-19) https://bsky.app/profile/bsky.app/post/3n2opitysuc2j (モバイルで矢印から他のアプリへ直接送る)
  - 他クライアント: 公式あり。ほかは未確認
  - 実装メモ: ブラウザは navigator.share、使えなければ今のリンクのコピー (#72) にする。#112 (画像としてコピー) とメニューをそろえる
  - 制約: Android の WebView で navigator.share が使えない場合は @capacitor/share の追加が要る (未確認)
- [ ] #251 保留 (ユーザーの判断 2026-12-12。週次の作業では選ばない): 記事リンクカードに、推薦の数・推薦したフォロー中の人・出版物の購読者数を出す (#113 を広げる)
  - 要望: lexicon のみ (app.bsky.embed.external#viewArticle の likeCount・viewer.knownLikers・knownLikerCount、出版物の subscriptionCount・knownSubscriberCount。@atproto/api 0.32.7 で追加、0.32.11 で確認)。利用者の要望は見つけていない
  - 他クライアント: deck.blue が standard.site のプレビューに対応 (告知による。数を出すかは未確認)
  - 制約: AppView が値を入れて返すかは未確認。記事を推薦する操作 (site.standard.graph.recommend) は SDK にないので含めない
- [ ] #252 要検討: プロフィールのリンクのラベル (自分のリンクに自己ラベルを付ける・ラベルの付いたリンクを開く前に注意を出す)
  - 要望: lexicon のみ (app.bsky.actor.link の labels・profileLinkView.labels。0.33.3 で確認)
  - 制約: SDK を 0.33 に上げるのが先。AppView が付けるラベルの種類は未確認。#93・#119 と合わせる
- [ ] #253 複数アカウントのタイムラインをまとめて見る (ログインしている各アカウントのフォロー中を時刻順にまぜる)
  - 要望: Skyscraper 1.8.3 の版の履歴「Unified timeline across accounts」(App Store https://apps.apple.com/us/app/skyscraper-for-bluesky/id6754198379 。2026-11-15 の写しで確認)
  - 他クライアント: Skyscraper (ストアの説明による)
  - 実装メモ: 各アカウントの getTimeline を取り、indexedAt でまぜる。同じ投稿は 1 つにまとめ、どのアカウントで見えたかを出す。#103 (通知をまとめて見る) の作りに合わせる
  - 制約: アカウントの数だけ通信が増える。続きの読み込み (cursor) がアカウントごとになる
- [ ] #254 要検討: 複数のアカウントで同時に投稿する
  - 要望: Skyscraper 1.8.3「Cross-Post to several accounts at once」(同上)
  - 制約: 途中で一部だけ失敗したときの扱い (#127 と同じ考え方)。同じ内容を複数のアカウントで出すとスパムに見えるおそれ (Bluesky のコミュニティガイドライン)。#106 を広げる形

2026-12-19 の週次の要望調査から ([議事録 67](./minutes/67-weekly-requests-hashtag-menu.md))。
- 2026-12-11 以降の social-app の issue (6 件、👍 は 0) とマージ済みの PR (46 件)、記事、@atproto/api の変更履歴 (0.33.3 → 0.34.2) から。他クライアントは未確認 (触っていない)。

- [ ] #256 投稿の「編集済み」の表示と、編集の履歴を見る (#120 から分離。表示する側だけ)
  - 要望: 公式が 2026-12-15 に編集をベータ公開 (Android Headlines 2026-12-16 https://www.androidheadlines.com/2026/12/bluesky-edit-button-beta-rules.html)。公式アプリ PR #12719 (返信先に編集後の版を出す)・#12688 (モデレーションの受信箱に編集を出す)
  - 他クライアント: 公式あり。ほかは未確認
  - 実装メモ: postView・viewRecord の editedAt があれば「編集済み」を出し、押すと app.bsky.feed.getPostVersions で版の一覧 (新しい順。各版の本文と日時) を出す。設定の項目が要る
  - 制約: SDK を 0.33 以上に上げるのが先 (Dependabot PR #172 に 0.33.3 が入っていた。#172 は閉じられ、2026-12-19 の PR #174 に 0.34.1 が入っている。0.34.0 は fetchHandler の型が変わる破壊的変更あり。redocean の src は fetchHandler を使っていない)。モック PDS は公開 AppView の中継なので、編集された投稿があれば確かめられる
- [ ] #257 書きかけの投稿があるとき、投稿画面を離れる前に確かめる (タブを閉じる・再読み込み・画面の移動)
  - 要望: social-app #12675 (2026-12-12、👍 0。Web で書きかけのままタブを閉じると消える)
  - 他クライアント: 未確認
  - 実装メモ: ComposeView.vue に onBeforeRouteLeave と beforeunload。本文・画像・動画・スレッドの続きのどれかがあり、送信していないときだけ。下書きに保存した直後・送信後は出さない。設定の項目が要る
  - 制約: beforeunload の文言はブラウザが決める (変えられない)。Android アプリ版の戻るボタンでの扱いは確かめが要る

2026-12-26 の週次の要望調査から ([議事録 68](./minutes/68-weekly-requests.md))。
- 2026-12-18 以降の social-app の issue (12 件、👍 は 0) とマージ済みの PR (70 件。題名と一部の本文)、記事、@atproto/api の変更履歴 (0.34.3 まで) から。他クライアントは未確認 (触っていない)。

- [ ] #258 投稿の時刻を「3 時間前」ではなく、いつも日時で出す設定
  - 要望: social-app #12862 (2026-12-24、👍 0。「昨日」「1 日前」ではなく決まった日時を出したい)
  - 他クライアント: 未確認
  - 実装メモ: src/lib/format.ts の formatDate に日時で出す形を足す (今日は時刻だけ、今年は月日と時刻、それより前は年月日と時刻。Intl.DateTimeFormat)。呼び出し元 (PostItem・通知・DM の一覧・下書きなど) を設定に合わせる。マウスを重ねたときの正確な日時 (#164) はそのまま。設定の項目が要る (既定オフ)
  - 制約: 相対表示より文字が長くなるので、320px で投稿の見出しの行が崩れないか確かめる
- [ ] #259 プロフィールから「この人の投稿を検索」(from:ハンドル を入れた検索を開く) と「ハンドルをコピー」
  - 要望: social-app #12860 (2026-12-24、👍 0。スレッドで見た人の from: 検索をしたいが、プロフィールへ移るか手で打つしかない)
  - 他クライアント: 未確認
  - 実装メモ: プロフィールのメニューに 2 項目を足す。検索は既存の詳細検索 (#47、src/lib/searchQuery.ts) の from: を入れて /search を開く。ハンドルが handle.invalid のときは DID で検索する。投稿のメニューにも出すかは実装時に決める。設定の項目が要る
  - 制約: なし (公開 API と端末の処理だけ)
- [ ] #260 フィードの投稿に、スレッドの何番目か (n/m) を出す
  - 要望: social-app #12791 (2026-12-20、👍 0。通知では 1/N と分からない)。公式アプリはフィードで出している (PR #12776 で番号のバッジの崩れを直している)
  - 他クライアント: 公式あり。ほかは未確認
  - 実装メモ: app.bsky.feed.defs#feedViewPost の opThreadPostIndex / opThreadPostCount (0.32.11 にある) を投稿の見出しに出す。#246 (引用) と同じ部品にする。通知の投稿 (getPosts の postView) には値がないので出せない。設定の項目が要る
  - 制約: AppView が値を返すかは未確認 (公開 AppView の作者のフィードで確かめられる見込み)。#195 (本文の連番) と二重に見えないようにする
- [ ] #261 要検討: 投稿のトピック (投稿画面でトピックを選ぶ・投稿にトピックを出す・トピックのページ)
  - 要望: 公式アプリ PR #12721 (投稿画面でトピックを選ぶ)・#12722 (フィードと投稿に出す)・#12724 (トピックのページ)・#12783 (検索の候補)・#12851・#12812 (返信では選ばない)。2026-12-21〜23 にマージ。2026 年の計画 (Impress Watch 2026-01-27 https://www.watch.impress.co.jp/docs/news/2081110.html) の「トピックタグ」とみられる
  - 他クライアント: 公式あり (公開済みかは未確認)。eurosky-social-app にも同様の PR #379
  - 制約: @atproto/api 0.34.3 にトピックの lexicon がない (getTrendingTopics だけ)。レコードのどこに書くか分からないので、SDK に lexicon が入るまで着手しない。PR の本文は読めなかった (取得の上限)
- [ ] #262 要検討: Android アプリ版で、端末の管理者 (managed configuration) が成人向けの内容をオフに固定できるようにする
  - 要望: social-app #12854 (2026-12-23、👍 0。端末の制限アプリ QuitLock の開発者から、公式 Android アプリへの要望)
  - 他クライアント: 未確認
  - 実装メモ: Android の app restrictions (RestrictionsManager) を読む Capacitor のネイティブ部分が要る。値が true なら成人向けを隠し、設定のスイッチを固定する。アカウントの設定 (adultContentEnabled) は書き換えない
  - 制約: ネイティブのコードが増える。確かめるには端末の管理者 (device owner) の環境が要る。需要は公式アプリ向けの 1 件だけ
- [ ] #265 GitLab の共通の CI に、check・E2E (`e2e.yml`)・npm audit と gitleaks (`security.yml`) を移す
  - 実装メモ: GitLab Runner が要る (有無は未確認)。動くのを確かめてから `e2e.yml` と、`security.yml` の audit・gitleaks を外す。CodeQL・`static.yml` と、手動だけの予備の `android.yml` は GitHub に残す
  - 制約: 移すまで、MR の時点で動く CI がない。手元のチェックで補う
- [ ] #266 [要確認] GitLab から GitHub への push ミラー (保護ブランチだけ) を設定する — ユーザーの作業
  - 2026-12-31: ミラーを「保護ブランチだけ」と「Keep divergent refs」にした (ユーザー)。残りは、下のトークンと `main` の保護の確認
  - 実装メモ: GitLab の Settings → Repository → Mirroring repositories で、方向を Push、「Mirror only protected branches」と「**Keep divergent refs**」の両方を、作成時にオンにする (後者がオフだと、GitHub の `main` の強制上書きや、GitHub にだけあるリリースのタグの削除が起きうる)
  - 2027-01-01: ミラーの認証を、トークンから SSH 鍵に替えた。`main` とタグが届き、サイトの公開も成功した。残りは GitLab の `main` の保護の確認
  - トークン (2027-01-01 から使わない): GitHub の fine-grained PAT。redocean だけに絞り、権限は Contents と Workflows の書き込みだけ、有効期限を付ける。値はチャットやリポジトリに書かない。漏れたら失効して再発行する
  - GitLab の `main`: force push を禁止し、プッシュできる鍵とマージできる人を絞る (直接プッシュの禁止は #282 でやめた)
  - 最初の同期の前: GitLab でマージしたコミットの作者・コミッターのメールと本文に、内部のホスト名や出したくないメールが入っていないか `git log --format=fuller` で確かめる
  - 最初の同期のあと: GitHub のタグとリリースが残っているか確かめる
  - 制約: GitHub の `main` は保護されている。ミラーのプッシュが拒否されないか、最初の同期で確かめる。拒否されても force push は許可しない
- [ ] #268 ふだんの Android の版を、GitLab・GitHub のリリース・Google Play の 3 つに配る (ユーザー 2026-12-30。#267 から分離)
  - 実装メモ: GitLab で組んで署名した同じ APK・AAB を 3 つに出すと、版と中身がそろう。GitHub のリリースへ GitLab から送るには、GitHub のトークン (redocean だけ・Contents の書き込み) が要る。できるまでは、GitHub の予備のビルドを手で動かして出す
  - 制約: GitLab は LAN 内なので、外部の人は GitHub か Google Play から入れる。Google Play は公開の準備中 (登録済みの鍵は 2027-01-01 に確認済み)
- [ ] #272 [要確認] ストアへの提出を動かす準備と、最初の提出の確認 (#270 から分離) — ユーザーの作業
  - iPad の実機で確かめる (#285): 全画面、縦横の回転、ほかのアプリと並べたとき、ウィンドウの左上のボタンとヘッダーの重なり、文字の大きさ、共有シート、写真の選択とカメラ、OAuth の戻り。OK の画像と比べる
  - 実装メモ: 鍵の登録・ストア側の準備・GitLab の設定は [docs/store-release.md](./store-release.md)。`main` に入ったら、まず GitHub の Actions → iOS を手で動かし、シミュレーターで起動するか確かめる
  - 実機で確かめること (iPhone): OAuth ログインの行き来、アプリパスワードのログイン、再起動後もログインが残るか、通知と予約投稿の時刻の通知、カメラでの添付、動画の保存と設定の書き出し (共有シート)、ノッチ・ホームバー・キーボードとの重なり
  - 2027-01-01: 今のビルドは共通の CI の定義で動いていて、提出の定義も共通の CI にある (#276)
  - 2027-01-01: `v*` を保護した。鍵の登録も済み (鍵が正しく動くかは、最初の提出で確かめる)。内部テストに入っている版は 0.2.0.8538 で、これからの番号のほうが大きい
  - 2027-01-01: iPhone 版は、GitHub の Actions → iOS の手動の実行で、シミュレーターで起動することを確かめた
  - 残り: 最初の提出、実機での確認、署名鍵の渡し方の見直し
- [x] #276 Android の提出の定義を、共通の CI に移す
  - `fastlane/Fastfile` の Android の部分を、共通の CI が渡す変数 (`PLAY_SERVICE_ACCOUNT_JSON_BASE64`・`STORE_*`) に合わせた ([議事録 74](./minutes/74-store-release-shared-ci.md))
  - 共通の CI に提出の定義が入ったので、`.gitlab-ci.yml` と `.gitlab/ci/store-release.yml` を消した ([議事録 76](./minutes/76-remove-local-store-ci.md))。提出を動かすまでの残りは #272
- [x] #277 iOS の提出で使うシークレットの名前を、全アプリ共通のものにそろえる ([議事録 75](./minutes/75-ios-key-names.md))
- [x] #278 TestFlight 用の API キーは、全アプリ共通のものを使うことを手順書に反映する ([議事録 77](./minutes/77-shared-testflight-key.md))
- [x] #279 iOS の提出で、組んだアプリを署名のジョブに渡せない不具合を直し、鍵なしで受け渡しを試せるようにする ([議事録 79](./minutes/79-ios-handoff.md))
- [x] #280 iOS 版を iOS 27 SDK (Xcode 27) で組む ([議事録 80](./minutes/80-ios-27-sdk.md))
- [x] #281 起動時、最初の画面が出るまで本文が真っ白なので、読み込み中の印を出す ([議事録 81](./minutes/81-ipad-check.md))
- [x] #282 ブランチと MR をなるべく作らず、`main` へ直接送る流れに変える ([議事録 82](./minutes/82-direct-to-main.md))
- [x] #283 開発の進め方 (全プロジェクト共通) を入れる: 画面を変える前のイメージの OK、同じ処理の道具化、コミット前の検査のフック、文書の検査 ([議事録 83](./minutes/83-harness.md))
- [x] #284 くり返している手作業を道具にする: 送る前の秘密情報の確認・E2E、送ったあとの見張り ([議事録 85](./minutes/85-tools.md)、[一覧](./dev/tools.md))
- [x] #213 2 つのタブで設定を変えると、先に変えたほうが消える不具合を直す (保存するときに、そのタブで変えた所だけを重ねる) ([議事録 87](./minutes/87-settings-tabs.md))
- [~] #287 夜のループ (夜に手元のブランチで TODO を進め、朝に報告して選んでもらう) の準備と昼の通し ([議事録 86](./minutes/86-night-loop.md)) — 残り: 昼の通し。毎日の予約は、その結果を見てユーザーが始めると決めてから作る
- [x] #285 iPhone アプリ版を、iPad では画面いっぱいに表示する ([議事録 84](./minutes/84-ipad-full-screen.md))
  - 2027-01-01 にイメージの OK。決まった形: 小さいウィンドウをやめて画面いっぱいに開く。並べ方はブラウザ版の同じ幅と同じ (幅 840px 未満は下部ナビ、それ以上は左にメニュー。11 インチは縦が下部ナビ・横がメニュー、13 インチは縦でもメニュー)
  - 残りは #272: iPad の実機での確認と、App Store 用の iPad のスクリーンショット
- [x] #286 「redocean について」とプライバシーポリシーの「iPhone アプリ版」を、iPad も含む文言にする (#285 から分離。[議事録 90](./minutes/90-ios-pages.md))
  - App Store のサポート URL は、問い合わせ先が載っている iPhone・iPad アプリ版のページ (https://app.forza7.jp/redocean/ios/) にした。公開サイトの画面に問い合わせ先を足す必要はなくなった
  - App Store のプライバシーポリシーの URL も、足りなかった説明が足されたので、同じページのものにした
- [ ] #288 複数のタブを開いたままのとき、古い内容のタブが残す影響 (#213 から分離。以前から)
  - Bluesky への設定の同期がオンのとき、ほかのタブの変更を知らないタブで設定を変えると、古い内容を含む全体が同期のレコードに書かれ、別の端末に古い設定が伝わる。スペースの同期 (`spaceDeviceSync`) も同じで、ほかのタブで足したドメインやメモが消えうる
  - 期限付きミュート・ブロックの期限をほかのタブで変えても、古い予定で解除される
  - 制約: 開いている画面に設定をそのまま流し込むと、投稿を書いている途中で投稿するアカウントやラベルが変わる (#213 で試してやめた)
- [x] #289 ストアの画像と文章を iOS・Android の両方でまとめる (docs/app-store/・docs/play-store/)。ストアへの登録はまだ ([議事録 89](./minutes/89-store-listing.md))
- [~] #290 App Store の本リリースの準備 (最初の版は 1.0.0。Google Play の本番は、14 日間のテストが済んでいないので見送り。[議事録 91](./minutes/91-app-store-review.md))
  - できたもの: App のプライバシー・年齢制限などの答え (画面に入力済み) と審査のメモ ([app-store/console-input.md](./app-store/console-input.md))
  - iPhone の大きい画面用の画像 (1320×2868、日英 7 枚ずつ): app-store/screenshots/iphone-69。ユーザーが見て OK (2027-01-02)
  - 審査用のアカウントと、審査に出す鍵は用意済み (2027-01-02)
  - iPad で画面いっぱいに表示する直し (#285) は v0.3.2 に入っていなかった。v0.3.4 を TestFlight に出し、ユーザーが iPad の実機で「OK」(2027-01-02)。見てもらったのは、画面いっぱいに表示されるかと、上の端の重なり。v0.3.3 の iOS 版は組めなかった (#296) (ユーザー 2027-01-02)
  - v1.0.0 のタグを付け、TestFlight と内部テストに届いた (2027-01-02。アプリの中身は v0.3.4 と同じ)
  - 1.0.0 の実機 (ユーザー 2027-01-02): メッセージの通報は、bsky.social でも自前の PDS でも相手の発言に出る。成人向けはオンにできない。開いたらログアウトしていた (#299)
  - 最初の版は 1.0.0 のまま進め、#299 は次の版で直す (ユーザー 2027-01-02)
  - 残り: bsky.app のリンクが実機でブラウザで開くかを見る、準備 (`prepare`) で文と画像を入れる、App のプライバシーの「公開」、審査に出す (準備と提出は、それぞれユーザーに確かめてから)
- [x] #291 App Store の審査に備えて、メッセージの通報を足し、アプリ版では成人向けの表示をオンにできないようにする ([議事録 91](./minutes/91-app-store-review.md))
  - 実機で確かめること: bsky.app のリンクが公式アプリで開かないか (公式アプリでもオンにできないため、ブラウザで開く必要がある)
  - 文言を足すならイメージの OK をもらってから: アプリでオフにすると、アプリではオンに戻せないことの案内。本文のないメッセージ (引用だけなど) を通報するときの案内
- [x] #292 Bluesky の設定 (preferences) を読めなかったときも、既定の判定 (成人向けは隠す) を使う (以前から。#291 のレビューで見つけた)
  - イメージの OK: 2027-01-02。ホームでは出さず、投稿を開くと画像の代わりに「アダルト」と出す。設定を読めているときは変えない。ブラウザ版とアプリ版の両方
- [ ] #299 iPhone アプリ版を開くと、「Bluesky でログイン」(OAuth) のアカウントがログアウトしていて、ログインし直しが必要だった (ユーザーの実機。1.0.0。2027-01-02。アカウントは一覧に残っていた)
  - 1.0.1 で直す (ユーザー 2027-01-02)。
  - 原因はまだ分からない。ありえる道 (サーバーと SDK のコードを読んだ): OAuth の更新用のトークンは 1 回しか使えず、古いものをもう一度送るとサーバーがログインごと取り消す。更新の返事を受け取る前にアプリが止まると、次に開いたときにこれが起きる
  - ほかに、サーバーの決まりで、ブラウザやアプリだけで動くクライアントのログインは最長 2 週間 (期限が来れば必ずログインし直しになる)
  - 別の弱い所: OAuth のアカウントは、起動時に通信が失敗しただけでもログイン画面へ移る (`src/router/index.ts`。アプリパスワードではホームのまま)
- [~] #298 App Store Connect に版・文・画像・番号・審査のメモを入れる部品を足し、審査に出す前に読み直して確かめる ([議事録 93](./minutes/93-app-store-prepare.md)) — 残り: 本物の App Store Connect での準備 (ユーザーに確かめてから)
- [x] #297 Google Play の掲載の文と画像を、自動で入れる形に並べる道具 (`store-listing/make`) を足す。送るのは共通の側で、入れても自動では送られない
- [x] #296 Mac でだけ、送信を止めるフックのテストが失敗し、v0.3.3 の iOS 版を組めなかったのを直す (`$名前` の直後に日本語を続けると、Mac の sh が変数名の一部と読む)
  - v0.3.3 の iOS 版は TestFlight に出ていない。Android 版は内部テストへ
- [ ] #295 Bluesky の設定を読んでいる間にアカウントを切り替えると、前のアカウントの設定が入ることがある (以前から。コードを読んだ判断で、再現はしていない。#292 のレビューで見つけた)
- [x] #294 重いテストやビルドを、全プロジェクトで順番待ちにする (同時に 2 つまで。[議事録 92](./minutes/92-heavy-queue.md))
- [ ] #293 送る前の検査に入っていない E2E の失敗を直す (以前から。[議事録 91](./minutes/91-app-store-review.md))
  - 直した (2027-01-02): multi-account-notifications (本文が空の投稿を使っていた)・multi-account-compose (下の「この端末から削除」)
  - ffmpeg がない環境では adversarial-compose-video が失敗する
  - 「この端末から削除」のあとの確認が回によって変わるのは、メニューが開く動きの途中で押しているため (押した位置と離した位置がずれる)。アプリの不具合ではない。動きが終わるのを待ってから押す
  - 回によって変わる: chat-group・chat-embed-guard・feeds-plus・notification-filter。決まった時間だけ待つ書き方と、本物の API への中継の遅れが疑わしい
- [x] #273 アプリ版で、OAuth でログイン済みのアカウントにもう一度 OAuth でログインし、その間にアプリが終了していると、成功したのに「ログインの有効期限が切れました」とも出る (以前から。Android も同じコード)
  - 認可画面からの応答を処理している間の失効の知らせは、結果が出てから扱う。実機での確認は #272 と一緒に行う ([議事録 88](./minutes/88-toasts-and-relogin.md))
  - 実装メモ: 再ログインで SDK が古いセッションを消すとき、`onOAuthSessionDeleted` (src/lib/agent.ts) が一瞬ログアウト扱いにするため
- [x] #274 動画の保存の知らせを、進行中・失敗ですぐ分かるようにする (「ダウンロードしています…」が消えるまで失敗の知らせが出ない・長い取得では途中で消える。以前から)
  - 終わるまで知らせを出し続け、失敗したらすぐ知らせる。30 秒なにも届かなければ失敗にする ([議事録 88](./minutes/88-toasts-and-relogin.md))

## 見送り (サーバ・プロトコル側の対応待ち)

- [-] #99 ダークモード・アクセント色の変更 (#5181: 21) — ユーザーの判断でやらない (2026-11-28)

- [-] #87 TypeScript 7 への更新 (Dependabot PR #106) — typescript-eslint (peer: <6.1) と vue-tsc が未対応で、npm がインストールできない。
  Dependabot ではメジャー更新を無視する設定にした。対応したら設定を外して更新する

- [-] #13 zod 3 系の脆弱性 (GHSA-mrhx-c7xc-m3w5、修正は zod 4.6.6 以降のみ) — 最新の @atproto/api (0.32.9) が zod 3 を要求するため、更新できない。
  影響は「悪意あるサーバの巨大な応答で、このタブのメモリを使い切る」程度 (議事録 23)。@atproto/api が zod 4 に対応したら更新する

Bluesky 側に仕組みができたら着手する (議事録 17。括弧内は social-app の issue 番号と 👍 数)。

- [-] #56 2 要素認証・パスキーでのログイン (#1071: 661、#1164: 128) — PDS の機能。アプリパスワードではなく OAuth 対応 (#11) で間接的に恩恵あり
- [-] #57 フォロワーの削除 (#1160: 282) — プロトコルに他人の follow レコードを消す仕組みがない
- [-] #58 鍵アカウント・フォロー承認制 (#1155: 85、#6791: 16) — 投稿が公開リポジトリに置かれるため、プロトコルに仕組みがない
- [-] #59 投稿の編集・投稿後の ALT 追加 (#673: 106、#659: 44) — レコードは書き換えられるが AppView が反映しない
- [-] #60 コミュニティノート・投票 (#5783: 53、#1098: 29) — 公式の lexicon と集計の仕組みがない
  - 2026-12-19 追記: 公式アプリに投票を付ける変更が入り始めた (social-app PR #12651・#12717・#12737・#12691・#12657。2026-12-11〜18)。@atproto/api 0.34.2 には投票の lexicon がまだないので、SDK に入るまで待つ ([議事録 67](./minutes/67-weekly-requests-hashtag-menu.md))
- [-] #61 DM のエンドツーエンド暗号化・DM での画像送信 (#6601: 24、#5276) — チャット API が未対応
- [-] #122 独自ドメインへのハンドル転送 (#5904: 99)・音声の投稿 (#5869: 46)・リスト / フィードの RSS (#6192: 20 ほか)・トレンドの地域切り替え (#7942: 22)・60fps の動画 (#8356: 22)・rel="me" の相互確認 (#6918: 14)・自分宛ての DM (#4414: 10) — サーバ・プロトコル側の対応が必要 (議事録 26)
- [-] #133 フォロー解除した人をおすすめに出さない (#12335: 0)・「興味」の否定 (#12169: 0)・スレッドの購読 (#12342: 0) — おすすめや通知はサーバ側の処理のため (議事録 28)
- [-] #62 ネタバレ / CW 付きの本文 (#5840: 52) — 独自の記法では他のクライアントで隠れない。公式の仕組み待ち
- [-] #247 複数の投稿を引用する (#12550: 0) — app.bsky.embed.record は 1 件しか持てない。lexicon の変更待ち (議事録 64)
