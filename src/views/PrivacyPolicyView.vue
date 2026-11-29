<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('nav.privacy')" />
    <article class="prose pa-4">
      <template v-if="locale === 'ja'">
        <h2>1. 設定の同期</h2>
        <p>
          設定の同期をオンにした場合、redocean の設定をあなたの Bluesky アカウントのデータとして保存します。運営者のサーバには送信しません。
          Bluesky のデータは公開されるため、翻訳の API キーなど秘密にすべき情報は保存しません。同期をやめたときは設定画面から削除できます。
        </p>
        <h2>2. Google Analytics によるアクセス解析</h2>
        <p>
          <strong>取得する情報：</strong>Google Analytics の Cookie により、ページの閲覧状況等の利用情報を収集します。投稿の URI
          やハンドルなど個人を特定しうる URL は送信しません。
        </p>
        <p><strong>利用目的：</strong>サイトの利用状況の分析と改善に使用します。</p>
        <p>収集された情報は Google のプライバシーポリシーに従って取り扱われます。</p>
        <p>Android アプリ版では Google Analytics を使いません。</p>
        <h2>3. 端末に保存する情報</h2>
        <p>
          次の情報はこの端末（ブラウザ版はブラウザの localStorage・IndexedDB、Android
          アプリ版はアプリのデータ）にだけ保存され、運営者のサーバには送信しません。ブラウザ版はサイトデータを削除すると、アプリ版はアンインストールすると消えます。
        </p>
        <ul>
          <li>
            ログイン中のアカウント（DID・ハンドル）と Bluesky のセッショントークン（OAuth
            の場合はトークンと署名用の鍵）。パスワードは保存しません
          </li>
          <li>翻訳の API キー（設定した場合）</li>
          <li>アプリの設定（表示・機能のオン / オフ・言語など）</li>
          <li>期限付きミュート・ブロックの解除予定、弱いミュート、自分用メモ、検索のタブ、デッキの列、既読位置、予約投稿</li>
        </ul>
        <p>ログアウトまたはアカウントの削除でセッションは消去できます。</p>
        <p>
          Android アプリ版のデータは、Android のバックアップや端末間の移行には含めません。予約投稿の時刻の通知は、時刻と決まった文言だけを
          Android に登録します（投稿の内容は含めません）。
        </p>
        <h2>4. 外部サービスへの送信</h2>
        <ul>
          <li>翻訳を使うと、投稿の本文を Google Cloud Translation に送ります（あなたが設定した API キーを使います）。</li>
          <li>動画を投稿すると、動画を Bluesky の動画サービス（video.bsky.app）に送ります。</li>
          <li>
            年齢確認の状態の確認・開始のときに、選んだ国・地域（開始時はメールアドレスも）を Bluesky に送ります。redocean には保存しません。
          </li>
        </ul>
        <h2>5. 情報の保護</h2>
        <p>収集した情報は、アクセス制御等の適切な安全管理措置を講じて保護します。</p>
      </template>
      <template v-else>
        <h2>1. Settings sync</h2>
        <p>
          If you turn on settings sync, redocean's settings are saved as data in your own Bluesky account. Nothing is sent to our servers.
          Because Bluesky data is public, secrets such as the translation API key are never saved. You can delete the saved settings from
          the settings screen.
        </p>
        <h2>2. Web analytics with Google Analytics</h2>
        <p>
          <strong>Information collected:</strong> Google Analytics cookies collect usage information such as page views. URLs that may
          identify individuals (post URIs, handles) are not sent.
        </p>
        <p><strong>Use:</strong> To analyze and improve the website.</p>
        <p>Collected information is handled according to Google's privacy policy.</p>
        <p>The Android app does not use Google Analytics.</p>
        <h2>3. Data stored on your device</h2>
        <p>
          The following is stored only on this device (in the browser's localStorage / IndexedDB for the browser version, or as app data for
          the Android app) and is never sent to our servers. It is erased when you clear the site data (browser) or uninstall the app
          (Android).
        </p>
        <ul>
          <li>
            Signed-in accounts (DID, handle) and Bluesky session tokens (for OAuth, tokens and a signing key). Passwords are never stored
          </li>
          <li>Your translation API key (if set)</li>
          <li>App settings (display, feature switches, language, etc.)</li>
          <li>
            Expiry schedules of timed mutes and blocks, soft mutes, private notes, search tabs, deck columns, read positions, scheduled
            posts
          </li>
        </ul>
        <p>You can erase sessions by signing out or removing the account.</p>
        <p>
          In the Android app, this data is excluded from Android backups and device-to-device transfers. For scheduled post reminders, only
          the time and a fixed message are registered with Android (not the post content).
        </p>
        <h2>4. Data sent to external services</h2>
        <ul>
          <li>When you use translation, the post text is sent to Google Cloud Translation (using the API key you set).</li>
          <li>When you post a video, it is sent to Bluesky's video service (video.bsky.app).</li>
          <li>
            When you check or start age assurance, the country / region you choose (and your email when starting) is sent to Bluesky.
            redocean does not store it.
          </li>
        </ul>
        <h2>5. Data protection</h2>
        <p>We protect collected information with appropriate safeguards such as access control.</p>
      </template>
    </article>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'

const { locale } = useI18n()
</script>
