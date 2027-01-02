<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('nav.about')" />
    <article class="prose pa-4">
      <template v-if="locale === 'ja'">
        <p>
          redocean は分散型ソーシャルネットワーク <a href="https://bsky.social/" target="_blank" rel="noopener noreferrer">Bluesky</a>（AT
          Protocol）のクライアントです。{{ edition.ja }}
        </p>
        <h2>ログインについて</h2>
        <p>
          「Bluesky でログイン」（OAuth）がおすすめです。Bluesky の画面で許可するだけで、redocean にパスワードを入力しません。
          アプリパスワードでもログインできます。どちらの場合もパスワードは保存せず、Bluesky が発行するトークンのみを{{
            IS_NATIVE_APP ? 'このアプリ' : 'この端末のブラウザ'
          }}に保存します。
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
          redocean is a client for <a href="https://bsky.social/" target="_blank" rel="noopener noreferrer">Bluesky</a>, a decentralized
          social network built on the AT Protocol.
          {{ edition.en }}
        </p>
        <h2>Signing in</h2>
        <p>
          We recommend "Sign in with Bluesky" (OAuth): you approve redocean on the Bluesky page and never enter your password here. You can
          also sign in with an <em>app password</em>. Either way, your password is never stored; only the tokens issued by Bluesky are kept
          {{ IS_NATIVE_APP ? 'in this app' : 'in this browser' }}.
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
import { IS_IOS_APP, IS_NATIVE_APP } from '@/lib/platform'

const { locale } = useI18n()
const version = __APP_VERSION__
const edition = IS_IOS_APP
  ? {
      ja: 'これは iPhone・iPad アプリ版です（ブラウザ版もあります）。',
      en: 'This is the iPhone and iPad app (a browser version is also available).',
    }
  : IS_NATIVE_APP
    ? { ja: 'これは Android アプリ版です（ブラウザ版もあります）。', en: 'This is the Android app (a browser version is also available).' }
    : { ja: 'ブラウザで使えます（Android アプリ版もあります）。', en: 'It runs in your browser (an Android app is also available).' }
</script>
