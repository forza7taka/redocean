# Android アプリ版の OAuth ログインと通知 (TODO #137・#138)

- 日付: 2026-11-29
- 議題番号: 34

**要望**
- Android アプリ版 (#136) でも「Bluesky でログイン」(OAuth) と通知を使えるようにする。

**#137 OAuth ログイン**
- 方式: 外部のブラウザ (Chrome の Custom Tabs。@capacitor/browser) で Bluesky の認可画面を開き、許可したら独自スキームでアプリに戻る。
  - アプリの WebView の中で認可画面を開かない (パスワードを入力する画面をアプリが見られる形にしない。RFC 8252 の推奨)。
- ネイティブアプリ用の client metadata を別に公開する: `public/client-metadata-android.json`
  - `application_type: "native"`、`token_endpoint_auth_method: "none"`、DPoP あり。
  - 戻り先 `org.forza7.redocean:/callback`。AT Protocol の仕様で、独自スキームは client_id のホスト名を逆順にしたもの。
  - Bluesky の OAuth サーバ (@atproto/oauth-provider) のコードで、この条件と、WebView (オリジン https://localhost) からのトークン取得が拒否されないこと (PAR・トークンのエンドポイントは CORS がすべてのオリジンを許可) を確かめた。
- 戻りの処理 (`src/lib/androidApp.ts`):
  - アプリが動いているときは `appUrlOpen`、終了していたときは起動時の URL (`getLaunchUrl`) で受け取る。同じ応答は 1 回だけ処理する。
  - `parseAppCallbackUrl` で戻り先と応答の形を確かめてから、OAuth クライアントの `callback` に渡す (state・PKCE・iss の検証はライブラリが行う)。
  - 失敗したらログイン画面に戻し、エラーを出す。
- Android 側: MainActivity に `org.forza7.redocean` スキームの intent-filter を追加。ホストがないため path での絞り込みは効かず、URL の確認は JavaScript 側で行う。
- ほかのアプリが同じスキームを登録して戻りを横取りしても、PKCE の検証用の値はこのアプリにしかないため、トークンは取得できない。
- 公開サイトに `client-metadata-android.json` が出るまで (このPR のマージとデプロイまで)、アプリ版の OAuth は使えない。

**#138 通知**
- Bluesky のサーバからのプッシュ通知 (`app.bsky.notification.registerPush`) は、プッシュを中継するサービスを redocean 側で運用する必要があるため使わない (運営者のサーバを持たない方針)。
- 代わりに、ブラウザ版と同じく、アプリが動いている間の未読の確認 (useNotificationPoller、30 秒ごと) で新しい通知を見つけたら、Android の通知 (@capacitor/local-notifications) で知らせる。
  - `src/lib/notifier.ts` でブラウザ版 (Notification API) とアプリ版を切り替える。
  - 通知を押すと通知の画面を開く。アイコンはロゴの夕日と波 (白一色)。
  - 設定の表示は「端末の通知 / 新しい通知を端末で知らせる（アプリを開いている間）」(7 言語)。
  - 予約した時刻に出す通知は使わないため、プラグインが求める正確なアラームの権限 (SCHEDULE_EXACT_ALARM) はマニフェストで外した。
- 制限: アプリを終了しているときは届かない。バックグラウンドでどのくらい動き続けるかは端末による (実機で確認する)。

**ブラウザ版への影響**
- アプリ版だけの処理は `__ANDROID_APP__` (ビルド時の定数) で分けた。
- ただし動的 import のチャンクはブラウザ版でも出力され、Service Worker の事前キャッシュに入ってしまっていた (約 14 KB)。どこからも読み込まれないチャンクを出力しない処理 (`dropUnreachableChunks`) を足し、ブラウザ版のビルドのファイル一覧が変更前と同じになることを確かめた。

**確認できたこと**
- ユニットテスト: アプリ用の client metadata と公開ファイルの一致、独自スキームが仕様どおりか、戻りの URL の取り出しと不正な URL の拒否、通知の ID。
- Robolectric (8 件): 独自スキームの URL をこのアプリ (MainActivity) が受け取る、App・Browser・LocalNotifications のプラグインが組み込まれている、ほか #136 の項目。
- APK のビルド。
- ブラウザ版: モック PDS の E2E (全画面)、CSP を効かせた E2E。
- アプリ用のビルドで、ログイン画面 (OAuth の説明の追加) と設定画面 (端末の通知) を 390px・320px で撮影して確認。

**確認できていないこと**
- 実機での OAuth ログイン (外部のブラウザ → アプリへの戻り)、通知の表示と押したときの動き。確認項目は docs/real-account-check.md の「Android アプリ版」。
