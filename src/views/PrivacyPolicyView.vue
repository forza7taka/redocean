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
        <h2>3. 端末に保存する情報</h2>
        <p>
          Bluesky のセッショントークン（OAuth の場合はトークンと署名用の鍵を IndexedDB
          に）、アプリ設定はこの端末のブラウザ（localStorage）に保存されます。パスワードは保存しません。ログアウトまたはアカウントの削除で消去できます。
        </p>
        <h2>4. 情報の保護</h2>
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
        <h2>3. Data stored on your device</h2>
        <p>
          Bluesky session tokens (for OAuth, tokens and a signing key in IndexedDB) and app settings are stored in this browser
          (localStorage). Passwords are never stored. You can erase them by signing out or removing the account.
        </p>
        <h2>4. Data protection</h2>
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
