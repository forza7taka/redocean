<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('nav.about')" />
    <article class="prose pa-4">
      <template v-if="locale === 'ja'">
        <p>
          redocean は分散型ソーシャルネットワーク <a href="https://bsky.social/" target="_blank" rel="noopener noreferrer">Bluesky</a>（AT
          Protocol）の Web クライアントです。
        </p>
        <h2>ログインについて</h2>
        <p>
          ログインには Bluesky の「アプリパスワード」を使用してください。パスワードはこの端末にも保存されず、ログイン後は Bluesky
          が発行するセッショントークンのみをこの端末のブラウザに保存します。
        </p>
        <h2>設定の同期（任意）</h2>
        <p>
          「設定の同期」画面から Google アカウントでサインインすると、redocean のアプリ設定（表示設定・アカウントの色・投稿言語・翻訳 API
          キーなど）を
          <a href="https://parseplatform.org/" target="_blank" rel="noopener noreferrer">Parse Server</a>
          に保存し、他の端末と同期できます。Bluesky のログイン情報は送信しません。
        </p>
        <p>Google OAuth のプロジェクト ID は <strong>redocean-385711</strong> です。</p>
      </template>
      <template v-else>
        <p>
          redocean is a web client for <a href="https://bsky.social/" target="_blank" rel="noopener noreferrer">Bluesky</a>, a decentralized
          social network built on the AT Protocol.
        </p>
        <h2>Signing in</h2>
        <p>
          Please sign in with a Bluesky <em>app password</em>. Your password is never stored; only the session tokens issued by Bluesky are
          kept in this browser.
        </p>
        <h2>Settings sync (optional)</h2>
        <p>
          On the Sync screen you can sign in with Google to store redocean's app settings (display settings, account colors, post languages,
          translation API key, etc.) on <a href="https://parseplatform.org/" target="_blank" rel="noopener noreferrer">Parse Server</a> and
          sync them across devices. Bluesky credentials are never sent.
        </p>
        <p>The Google OAuth project ID is <strong>redocean-385711</strong>.</p>
      </template>
      <p class="text-medium-emphasis">v{{ version }}</p>
    </article>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'

const { locale } = useI18n()
const version = __APP_VERSION__
</script>
