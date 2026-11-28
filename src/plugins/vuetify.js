import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { ja, en } from 'vuetify/locale'

export default createVuetify({
  locale: {
    locale: 'ja',
    fallback: 'en',
    messages: { ja, en },
  },
  theme: {
    defaultTheme: 'light',
  },
})
