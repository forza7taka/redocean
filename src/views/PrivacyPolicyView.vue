<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('nav.privacy')" />
    <article class="prose pa-4">
      <template v-if="locale === 'ja'">
        <h2>1. Google OAuth によるログイン（設定の同期）</h2>
        <p>
          <strong>取得する情報：</strong>設定の同期のために Google OAuth でサインインした場合、Google
          アカウントの基本的なプロフィール情報（ID、メールアドレス等）を取得します。
        </p>
        <p><strong>利用目的：</strong>設定の同期を行うユーザーの認証にのみ使用します。</p>
        <p><strong>第三者提供：</strong>法令に基づく場合またはサービス提供に必要な場合を除き、第三者に提供しません。</p>
        <h2>2. Google Analytics によるアクセス解析</h2>
        <p>
          <strong>取得する情報：</strong>Google Analytics の Cookie により、ページの閲覧状況等の利用情報を収集します。投稿の URI
          やハンドルなど個人を特定しうる URL は送信しません。
        </p>
        <p><strong>利用目的：</strong>サイトの利用状況の分析と改善に使用します。</p>
        <p>収集された情報は Google のプライバシーポリシーに従って取り扱われます。</p>
        <h2>3. 端末に保存する情報</h2>
        <p>
          Bluesky
          のセッショントークン、アプリ設定はこの端末のブラウザ（localStorage）に保存されます。パスワードは保存しません。ログアウトまたはアカウントの削除で消去できます。
        </p>
        <h2>4. 情報の保護</h2>
        <p>収集した情報は、アクセス制御等の適切な安全管理措置を講じて保護します。</p>
      </template>
      <template v-else>
        <h2>1. Signing in with Google OAuth (settings sync)</h2>
        <p>
          <strong>Information collected:</strong> When you sign in with Google for settings sync, we receive basic profile information of
          your Google account (ID, email address, etc.).
        </p>
        <p><strong>Use:</strong> Only to authenticate users of the settings sync feature.</p>
        <p>
          <strong>Sharing:</strong> We do not share it with third parties except when required by law or necessary to provide the service.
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
          Bluesky session tokens and app settings are stored in this browser (localStorage). Passwords are never stored. You can erase them
          by signing out or removing the account.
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
