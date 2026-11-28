import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createI18n } from 'vue-i18n'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import router from './router'
import vuetify from './plugins/vuetify'
import { installAnalytics } from './plugins/analytics'
import messages from '@/lang/message'
import '@/styles/main.css'

const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: navigator.language?.startsWith('ja') ? 'ja' : 'en',
  fallbackLocale: 'en',
  messages,
})

createApp(App)
  .use(pinia)
  .use(router)
  .use(vuetify)
  .use(i18n)
  .mount('#app')

installAnalytics(router, import.meta.env.VITE_GA_TRACKING_ID)

if (import.meta.env.PROD) {
  registerSW({ immediate: true })
}
