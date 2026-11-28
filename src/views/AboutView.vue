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
          設定画面で「設定の同期」をオンにすると、redocean の設定（表示・機能のオン / オフ、アカウントの色、投稿言語など）を あなたの
          Bluesky アカウントのデータ（<code>org.forza7.redocean.settings</code>）に保存し、他の端末でも読み込めます。 このデータは Bluesky
          の仕組み上、誰でも見られる公開データです。翻訳の API キーは保存しません。
        </p>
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
          When you turn on settings sync, redocean's settings (display and feature switches, account color, post languages, etc.) are saved
          to your own Bluesky account data (<code>org.forza7.redocean.settings</code>) so other devices can load them. Like all Bluesky
          data, this record is public. The translation API key is never saved.
        </p>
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
