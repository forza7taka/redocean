// レイヤー順序の宣言は他のどの CSS よりも先に読み込む
import '@/styles/layers.css'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createI18n } from 'vue-i18n'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import router from './router'
import vuetify from './plugins/vuetify'
import { analyticsIdFor, installAnalytics } from './plugins/analytics'
import messages from '@/lang/message'
import { useToast } from '@/common/toast'
import { detectLocale } from '@/lang/locales'
import { isNativeMode } from '@/lib/nativeMode'
import '@digital-go-jp/design-tokens/dist/tokens.css'
import '@fontsource-variable/noto-sans-jp/wght.css'
import '@/styles/main.css'
import '@/styles/dads.css'

const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: detectLocale(navigator.languages ?? [navigator.language]),
  fallbackLocale: 'en',
  messages,
})

// 他サイトの iframe 内では動作させない (クリックジャッキング対策。meta CSP では frame-ancestors を指定できない)
const framed = window.top !== window.self

if (framed) {
  document.getElementById('app')!.textContent = 'redocean cannot be displayed in a frame.'
} else {
  createApp(App).use(pinia).use(router).use(vuetify).use(i18n).mount('#app')
  // アプリ版 (Android・iOS) だけの処理 (OAuth の戻り・通知を押したとき)。ブラウザ版のビルドには含まれない
  if (__NATIVE_APP__) {
    void import('@/lib/nativeApp').then(({ setupNativeApp }) =>
      setupNativeApp(
        router,
        (e) => {
          console.warn('OAuth callback failed', e)
          useToast().error(i18n.global.t('login.oauthFailed'))
          void router.replace({ name: 'login' })
        },
        {
          title: i18n.global.t('composePlus.scheduledReminderTitle'),
          body: i18n.global.t('composePlus.scheduledReminderBody'),
        },
      ),
    )
  }
}

if (!framed) installAnalytics(router, analyticsIdFor(import.meta.env.MODE, import.meta.env.VITE_GA_TRACKING_ID))

// アプリ版 (--mode android / ios) では Service Worker を使わない
if (import.meta.env.PROD && !isNativeMode(import.meta.env.MODE)) {
  registerSW({ immediate: true })
}
