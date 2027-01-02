<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('nav.privacy')" />
    <article class="prose pa-4">
      <template v-if="locale === 'ja'">
        <p>
          redocean は、Bluesky（AT Protocol）に対応した非公式のクライアントです（Bluesky
          の公式アプリではありません）。ブラウザ版（https://redocean.forza7.org/）と、Android・iPhone・iPad の
          アプリ版があります。運営者は、あなたの投稿などのデータを受け取るサーバーを持ちません。データは、あなたが選んだ Bluesky
          のサーバー（PDS）と、この端末に保存します。アプリ版では、運営者はあなたのデータを受け取りません。ブラウザ版では、第 2
          節のアクセス解析の情報だけを Google Analytics を通じて受け取ります。また、ブラウザ版のサイトは GitHub Pages
          で配信しているため、GitHub がアクセスの記録（IP アドレスなど）を取ります。
        </p>
        <h2>1. 設定の同期</h2>
        <p>
          設定の同期をオンにした場合、redocean の設定（表示・機能のオン / オフ・アカウントの色・投稿言語・通知の種類）を、あなたの Bluesky
          アカウントのデータ（公開のレコード <code>org.forza7.redocean.settings</code>）として保存します。運営者のサーバーには送信しません。
          Bluesky の仕組み上、このレコードは<strong>誰でも見られます</strong>。そのため、翻訳の API
          キーなど秘密にすべき情報や、この端末だけの状態（既読の位置・自分用メモ・通知の許可・動画の音量など）は保存しません。
        </p>
        <p>
          「スペースにも保存する」（試験的）をオンにすると、同じ設定を、あなたのアカウントの自分だけのスペースにも保存します。この場合も公開のレコードには保存し続けます。スペースについては第
          5 節を見てください。
        </p>
        <p>保存した設定は、設定画面の「Bluesky に保存した設定を削除」で、公開のレコードとスペースの両方から削除できます。</p>
        <h2>2. Google Analytics によるアクセス解析（ブラウザ版のみ）</h2>
        <p>
          <strong>取得する情報：</strong>ブラウザ版では、Google Analytics の Cookie により、ページの閲覧状況等の利用情報を収集します。送る
          URL は画面の種類の名前だけにし、投稿の URI・ハンドル・検索語など個人を特定しうる URL は送信しません。Google Analytics 4 は IP
          アドレスを記録・保存しません（Google の説明による）。
        </p>
        <p><strong>利用目的：</strong>サイトの利用状況の分析と改善に使用します。</p>
        <p>収集された情報は Google のプライバシーポリシーに従って取り扱われます。</p>
        <p>アプリ版では Google Analytics を使わず、アクセス解析の情報を送りません。</p>
        <h2>3. 端末に保存する情報</h2>
        <p>
          次の情報はこの端末（ブラウザ版はブラウザの
          localStorage・IndexedDB、アプリ版はアプリのデータ）にだけ保存され、運営者のサーバーには送信しません。ブラウザ版とアプリ版のデータは別々です。
        </p>
        <ul>
          <li>
            ログイン中のアカウント（DID・ハンドル）と Bluesky のセッショントークン（OAuth
            の場合はトークンと署名用の鍵）。パスワードは保存しません
          </li>
          <li>翻訳の API キー（設定した場合）</li>
          <li>アプリの設定（表示・機能のオン / オフ・言語など）</li>
          <li>
            期限付きミュート・ブロックの解除予定、弱いミュート、ミュートしたドメイン、リポストを隠す人、自分用メモ、検索のタブ、デッキの列、既読位置、予約投稿
          </li>
        </ul>
        <p>
          「端末のデータの同期（スペース）」（試験的）をオンにしたときだけ、このうちミュートしたドメイン・リポストを隠す人・自分用メモ・既読位置・解除予定・弱いミュート・デッキの列を、自分だけのスペースにも保存します（第
          5 節）。翻訳の API キーとトークンは、どこにも送りません。
        </p>
        <h2>4. 外部サービスへの送信</h2>
        <p>
          redocean は、あなたの操作に応じて次の送り先と直接通信します。運営者のサーバーを経由しません。通信はすべて HTTPS で暗号化されます。
        </p>
        <ul>
          <li>
            <strong>Bluesky のサーバー：</strong>投稿・いいね・フォロー・DM・画像などは、あなたのアカウントのサーバー（PDS）と、Bluesky
            のサービス（投稿の一覧などを返す AppView、チャット、画像の配信、アカウントを調べる plc.directory など）に送ります。公開範囲は
            Bluesky
            の仕様に従います（投稿・いいね・フォロー・ブロックなどは公開されます）。画像は、送る前に位置情報などのメタデータを取り除きます。
          </li>
          <li>
            ログインのときに、入力したハンドルまたはメールアドレスとパスワード（アプリパスワードのとき）を、あなたのアカウントのサーバーに送ります。
            OAuth のときは、パスワードは Bluesky の画面に入力し、redocean には入力しません。
          </li>
          <li>
            アカウントを調べるため、ハンドルのドメインや DID の文書を置いているサーバー（did:web
            のアカウントなど）に問い合わせることがあります。 相手のサーバーには、あなたの IP アドレスが伝わります。
          </li>
          <li>動画を投稿すると、動画を Bluesky の動画サービス（video.bsky.app）に送ります。</li>
          <li>
            年齢確認の状態の確認・開始のときに、選んだ国・地域（開始時はメールアドレスも）を Bluesky に送ります。redocean には保存しません。
          </li>
          <li>通報は、あなたのサーバーを通じて Bluesky のモデレーションのサービスに送ります。</li>
          <li>翻訳を使うと、投稿の本文を Google Cloud Translation に送ります（あなたが設定した API キーを使います）。</li>
          <li>ブラウザ版では、第 2 節のアクセス解析の情報を Google Analytics に送ります。</li>
        </ul>
        <h2>5. スペースの機能（試験的）</h2>
        <p>
          スペースは、Bluesky
          の権限付きのデータの仕組み（公開ベータ）です。次の機能は試験的で、設定でオンにしたときだけ使います（既定はオフ）。どれもあなたのサーバー（PDS）などに保存し、運営者のサーバーには送りません。
        </p>
        <ul>
          <li>
            設定の同期をスペースにも保存する・端末のデータの同期・非公開のブックマークのフォルダとメモ：本人と、許可したアプリだけが読めます
          </li>
          <li>親しい友だちだけの投稿：あなたがメンバーに追加した人が読めます（メンバー表は公開しません）</li>
          <li>
            グループ（共同で作るリスト・招待制の掲示板）：グループのメンバーが読み書きできます。書き込みは、書いた人それぞれのサーバーに保存します
          </li>
        </ul>
        <p>
          スペースは<strong>暗号化ではありません</strong>。データを置いたサーバーの運営者と、あなたが許可したアプリは中身を見られます。公開ベータのため、使えなくなったり、保存したデータが読めなくなったりすることがあります。
        </p>
        <p>
          招待のリンクから親しい友だち・グループに参加すると、読めるかを確かめるために、スペースの持ち主のサーバーにあなたのアカウント（DID）が伝わります。参加したあとも、読み込むたびに、持ち主のサーバー（グループでは書き込んだ人のサーバーも）にあなたの
          DID が伝わります。参加したものの記録は、あなたの自分だけのスペースに保存します。
        </p>
        <h2>6. アプリ版（Android・iPhone・iPad）</h2>
        <ul>
          <li>
            アプリのデータ（第 3 節）は端末の中だけに保存します。Android 版はバックアップ（クラウド）や端末間の移行に、iPhone・iPad 版は
            iCloud・パソコンへのバックアップに含めない設定にしています。アンインストールすると消えます。
          </li>
          <li>アクセス解析（Google Analytics）は使いません。広告も表示しません。</li>
          <li>アプリの中で Bluesky のアカウントを作ることはできません（既にあるアカウントでログインします）。</li>
          <li>
            <strong>通知の権限：</strong>許可した場合にだけ、次の 2 つに使います。許可しなくても、ほかの機能は使えます。
            <ul>
              <li>
                新しい通知のお知らせ：アプリを開いている間（またはバックグラウンドで動いている間）に Bluesky
                の新しい通知を見つけたら、相手の名前と種類（いいね・返信など）を端末に表示します。プッシュ通知のサーバーは使いません。
              </li>
              <li>
                予約投稿の時刻のお知らせ：予約した時刻と決まった文言だけを端末（Android・iOS）
                に登録します（投稿の内容は含めません）。Android では、端末を再起動しても届くよう、起動時に登録し直します。
              </li>
            </ul>
            ロック画面では、Android 版は通知の内容を隠す設定にしています。iPhone・iPad
            版は、端末の「設定」の「通知」の「プレビューを表示」に従います。
          </li>
          <li>
            <strong>カメラ・マイク・写真（iPhone・iPad）：</strong
            >投稿に付ける写真や動画を撮るとき、画像や動画を写真に保存するときだけ使います。許可しなくても、ほかの機能は使えます。
          </li>
          <li>インターネットへの接続の権限は、第 4 節の送り先と通信するために使います。</li>
        </ul>
        <h2>7. データの削除</h2>
        <ul>
          <li>
            端末のデータ：ブラウザ版はブラウザのサイトデータを削除すると、アプリ版はアンインストールすると消えます（Android
            では、端末の設定でアプリのストレージを消去しても消えます）。ログアウトまたは「この端末から削除」で、そのアカウントのセッションを消去できます（OAuth
            の場合はサーバー側でも取り消します）。
          </li>
          <li>設定の同期：設定画面の「Bluesky に保存した設定を削除」で削除できます（公開のレコードとスペースの両方）。</li>
          <li>
            スペース：非公開のブックマークのフォルダとメモ、親しい友だちへの自分の投稿、グループ（持ち主は削除、メンバーは自分の書き込み・リストの項目）は、それぞれの画面で削除できます。「抜ける」で参加の記録を消せます。端末のデータの同期で保存したデータは、設定画面の「スペースに保存した端末のデータを削除」で削除できます（この端末のデータは消えません）。設定画面の「自分だけのスペースのデータをすべて削除」で、自分だけのスペースのデータ（スペースに保存した設定・端末のデータ・非公開のブックマークのフォルダとメモ・参加の記録）をまとめて削除することもできます。
          </li>
          <li>
            Bluesky のデータ（投稿・いいね・フォローなど）は、redocean の画面で個別に削除できます。アカウントそのものの削除は、Bluesky
            の公式アプリ・サイト、またはあなたのサーバー（PDS）の運営者の方法で行ってください。サーバーに保存したデータは、redocean
            をアンインストールしても消えません。
          </li>
        </ul>
        <h2>8. 情報の保護</h2>
        <p>
          運営者は、あなたの投稿などのデータを受け取るサーバーを持ちません（ブラウザ版のアクセス解析を除く。第 2
          節）。アプリと送り先との通信は HTTPS で暗号化されます。ログインには OAuth を使え、パスワードを redocean
          に入力せずにログインできます。
        </p>
        <h2>9. お問い合わせ</h2>
        <p>
          このポリシーについてのお問い合わせは、GitHub の issue（<a
            href="https://github.com/forza7taka/redocean/issues"
            target="_blank"
            rel="noopener noreferrer"
            >https://github.com/forza7taka/redocean/issues</a
          >）でお願いします。issue は公開されるため、個人的な情報は書かないでください。
        </p>
        <p>改定日：2027 年 1 月 2 日</p>
      </template>
      <template v-else>
        <p>
          redocean is an unofficial client compatible with Bluesky (AT Protocol). It is not an official Bluesky app. It is available in a
          browser (https://redocean.forza7.org/) and as an app for Android, iPhone, and iPad. We do not run servers that receive your posts
          or other data. Your data is stored on the Bluesky server (PDS) you chose and on your device. In the apps, we receive none of your
          data. In the browser version, we receive only the analytics data described in section 2, through Google Analytics. The browser
          version is served from GitHub Pages, so GitHub keeps access logs (such as IP addresses).
        </p>
        <h2>1. Settings sync</h2>
        <p>
          If you turn on settings sync, redocean's settings (display, feature switches, account colors, post languages, notification types)
          are saved as data in your own Bluesky account (the public record <code>org.forza7.redocean.settings</code>). Nothing is sent to
          our servers. Because of how Bluesky works, this record is <strong>visible to anyone</strong>. Secrets such as the translation API
          key and device-only state (read positions, private notes, notification permission, video volume, etc.) are never saved in it.
        </p>
        <p>
          If you also turn on "save to a space" (experimental), the same settings are also saved in your account's personal space. The
          public record keeps being saved as well. See section 5 for spaces.
        </p>
        <p>
          You can delete the saved settings from both the public record and the space with "Delete settings saved on Bluesky" on the
          settings screen.
        </p>
        <h2>2. Web analytics with Google Analytics (browser version only)</h2>
        <p>
          <strong>Information collected:</strong> In the browser version, Google Analytics cookies collect usage information such as page
          views. Only the name of the screen is sent as the URL; URLs that may identify individuals (post URIs, handles, search terms) are
          not sent. Google Analytics 4 does not log or store IP addresses (according to Google).
        </p>
        <p><strong>Use:</strong> To analyze and improve the website.</p>
        <p>Collected information is handled according to Google's privacy policy.</p>
        <p>The apps do not use Google Analytics and send no analytics data.</p>
        <h2>3. Data stored on your device</h2>
        <p>
          The following is stored only on this device (in the browser's localStorage / IndexedDB for the browser version, or as app data for
          the apps) and is never sent to our servers. The browser version and the apps keep separate data.
        </p>
        <ul>
          <li>
            Signed-in accounts (DID, handle) and Bluesky session tokens (for OAuth, tokens and a signing key). Passwords are never stored
          </li>
          <li>Your translation API key (if set)</li>
          <li>App settings (display, feature switches, language, etc.)</li>
          <li>
            Expiry schedules of timed mutes and blocks, soft mutes, muted domains, people whose reposts you hide, private notes, search
            tabs, deck columns, read positions, scheduled posts
          </li>
        </ul>
        <p>
          Only if you turn on "device data sync (space)" (experimental), muted domains, hidden reposters, private notes, read positions,
          expiry schedules, soft mutes and deck columns are also saved in your personal space (section 5). The translation API key and
          tokens are never sent anywhere.
        </p>
        <h2>4. Data sent to external services</h2>
        <p>
          redocean communicates directly with the following services when you use it. Nothing goes through our servers. All communication is
          encrypted with HTTPS.
        </p>
        <ul>
          <li>
            <strong>Bluesky servers:</strong> Posts, likes, follows, DMs, images and so on are sent to your account's server (PDS) and to
            Bluesky services (the AppView that serves feeds, chat, image delivery, plc.directory for looking up accounts, etc.). Visibility
            follows Bluesky's rules (posts, likes, follows, blocks, etc. are public). Location and other metadata are removed from images
            before upload.
          </li>
          <li>
            When you sign in, the handle or email address you enter and your password (for app passwords) are sent to your account's server.
            With OAuth, you enter your password on Bluesky's screen, not in redocean.
          </li>
          <li>
            To look up accounts, redocean may query the servers of handle domains or servers that host DID documents (for example, did:web
            accounts). Those servers see your IP address.
          </li>
          <li>When you post a video, it is sent to Bluesky's video service (video.bsky.app).</li>
          <li>
            When you check or start age assurance, the country / region you choose (and your email when starting) is sent to Bluesky.
            redocean does not store it.
          </li>
          <li>Reports are sent to Bluesky's moderation service through your server.</li>
          <li>When you use translation, the post text is sent to Google Cloud Translation (using the API key you set).</li>
          <li>In the browser version, the analytics data in section 2 is sent to Google Analytics.</li>
        </ul>
        <h2>5. Space features (experimental)</h2>
        <p>
          Spaces are Bluesky's mechanism for permissioned data (public beta). The following features are experimental and used only if you
          turn them on (off by default). Their data is stored on your server (PDS) and elsewhere in the Bluesky network, never on our
          servers.
        </p>
        <ul>
          <li>
            Saving settings sync to a space, device data sync, private bookmark folders and notes: readable only by you and apps you allow
          </li>
          <li>Close-friends posts: readable by the people you add as members (the member list is not public)</li>
          <li>
            Groups (shared lists and invite-only boards): members can read and write. Each entry is stored on the server of the person who
            wrote it
          </li>
        </ul>
        <p>
          Spaces are <strong>not encrypted</strong>. The operators of the servers holding the data and apps you allow can see the content.
          Because this is a public beta, the features may stop working or saved data may become unreadable.
        </p>
        <p>
          When you join close friends or a group from an invite link, your account (DID) is shared with the space owner's server to check
          that you can read it. After joining, your DID is shared with the owner's server (and, for groups, the servers of members who wrote
          entries) each time content is loaded. A record of what you joined is saved in your personal space.
        </p>
        <h2>6. Apps (Android, iPhone, and iPad)</h2>
        <ul>
          <li>
            App data (section 3) is kept only on the device. On Android it is excluded from (cloud) backups and device-to-device transfers;
            on iPhone and iPad it is set to be excluded from iCloud and computer backups. It is erased when you uninstall the app.
          </li>
          <li>The app does not use analytics (Google Analytics) and shows no ads.</li>
          <li>You cannot create a Bluesky account in the app (you sign in with an existing account).</li>
          <li>
            <strong>Notification permission:</strong> If you allow it, it is used only for the following two purposes. All other features
            work without it.
            <ul>
              <li>
                New notification alerts: while the app is open (or running in the background), when new Bluesky notifications are found, the
                sender's name and the type (like, reply, etc.) are shown on the device. No push notification server is used.
              </li>
              <li>
                Scheduled post reminders: only the scheduled time and a fixed message are registered with the device (not the post content).
                On Android, they are registered again when the device restarts so that they still arrive.
              </li>
            </ul>
            On Android, notification content is hidden on the lock screen. On iPhone and iPad, it follows "Show Previews" in the device's
            notification settings.
          </li>
          <li>
            <strong>Camera, microphone, and photos (iPhone and iPad):</strong> Used only when you take photos or videos to attach to a post,
            or save images or videos to your photo library. All other features work without them.
          </li>
          <li>The internet permission is used to communicate with the services in section 4.</li>
        </ul>
        <h2>7. Deleting your data</h2>
        <ul>
          <li>
            Device data: erased when you clear the site data (browser), or uninstall the app. On Android, clearing the app's storage in the
            device settings also erases it. Signing out or "Remove from this device" erases that account's session (for OAuth, it is also
            revoked on the server).
          </li>
          <li>
            Settings sync: delete it with "Delete settings saved on Bluesky" on the settings screen (both the public record and the space).
          </li>
          <li>
            Spaces: private bookmark folders and notes, your own close-friends posts, and groups (the owner can delete the group; members
            can delete their own entries and list items) can be deleted on each screen. "Leave" removes the record of joining. Data saved by
            device data sync can be deleted with "Delete device data saved in your space" on the settings screen (the data on this device is
            kept). "Delete all data in your personal space" on the settings screen deletes the data in your personal space (settings saved
            in the space, device data, private bookmark folders and notes, and records of joining) all at once.
          </li>
          <li>
            Bluesky data (posts, likes, follows, etc.) can be deleted one by one in redocean. To delete the account itself, use the official
            Bluesky app or website, or the method provided by the operator of your server (PDS). Data stored on servers is not deleted when
            you uninstall redocean.
          </li>
        </ul>
        <h2>8. Data protection</h2>
        <p>
          We do not run servers that receive your posts or other data (except the browser version's analytics; see section 2). Communication
          between the app and the services above is encrypted with HTTPS. You can sign in with OAuth without entering your password into
          redocean.
        </p>
        <h2>9. Contact</h2>
        <p>
          For questions about this policy, please open an issue on GitHub (<a
            href="https://github.com/forza7taka/redocean/issues"
            target="_blank"
            rel="noopener noreferrer"
            >https://github.com/forza7taka/redocean/issues</a
          >). Issues are public, so do not include personal information.
        </p>
        <p>Last updated: January 2, 2027</p>
      </template>
    </article>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'

const { locale } = useI18n()
</script>

<style scoped>
.prose a,
.prose code {
  overflow-wrap: anywhere;
}

.prose li {
  line-height: 1.75;
  margin-bottom: 4px;
}
</style>
