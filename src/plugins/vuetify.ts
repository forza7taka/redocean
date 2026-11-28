import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { ja, en, es, de, pt, fr, ko } from 'vuetify/locale'

/**
 * デジタル庁デザインシステム (DADS) のデザイントークンに合わせた Vuetify テーマ。
 * 色の値は @digital-go-jp/design-tokens の primitive / semantic トークンに対応する。
 *
 * キーカラーは名前「redocean (赤い海)」に合わせ、DADS の red-1000 (深紅) を使う。
 * ヘッダーの赤→紺のグラデーション (夕焼けの海) は styles/dads.css で定義する。
 */
const dadsLight = {
  dark: false,
  colors: {
    background: '#ffffff', // neutral-white
    surface: '#ffffff',
    'surface-bright': '#ffffff',
    'surface-light': '#f2f2f2', // solid-gray-50
    'surface-variant': '#e6e6e6', // solid-gray-100
    'on-surface-variant': '#333333',
    'on-background': '#1a1a1a', // solid-gray-900
    'on-surface': '#1a1a1a',
    primary: '#a90000', // key / red-1000 (白背景とのコントラスト 7.6:1)
    'primary-darken-1': '#850000', // red-1100
    'on-primary': '#ffffff',
    secondary: '#000060', // 深い海の紺 / blue-1200
    'on-secondary': '#ffffff',
    error: '#ec0000', // semantic-error-1 / red-800
    'on-error': '#ffffff',
    success: '#197a4b', // semantic-success-2 / green-800 (白背景でのコントラスト 4.5:1 以上)
    'on-success': '#ffffff',
    warning: '#c74700', // semantic-warning-orange-2 / orange-800
    'on-warning': '#ffffff',
    info: '#00118f', // blue-1000
    'on-info': '#ffffff',
  },
  variables: {
    'border-color': '#000000',
    'border-opacity': 0.2, // opacity-gray-200
    'high-emphasis-opacity': 1,
    'medium-emphasis-opacity': 0.8, // solid-gray-700 相当
    'disabled-opacity': 0.42,
    'hover-opacity': 0.05,
    'focus-opacity': 0.1,
    'activated-opacity': 0.1,
  },
}

const field = { variant: 'outlined', rounded: 'lg', color: 'primary', baseColor: '#666666' }

export default createVuetify({
  locale: {
    locale: 'ja',
    fallback: 'en',
    messages: { ja, en, es, de, pt, fr, ko },
  },
  theme: {
    defaultTheme: 'dadsLight',
    themes: { dadsLight },
  },
  defaults: {
    global: { ripple: false },
    VBtn: { rounded: 'lg', class: 'dads-btn' },
    VTextField: field,
    VTextarea: field,
    VSelect: field,
    VCombobox: field,
    VCard: { rounded: 'lg', elevation: 0, border: true },
    VTabs: { color: 'primary', sliderColor: 'primary' },
    VSwitch: { color: 'primary', inset: true },
    VCheckbox: { color: 'primary' },
    VRadioGroup: { color: 'primary' },
    VRadio: { color: 'primary' },
    VChip: { rounded: 'lg' },
    VAlert: { rounded: 'lg', variant: 'tonal' },
    VMenu: { offset: 4 },
    VList: { rounded: 0 },
    VSnackbar: { rounded: 'lg' },
    VAppBar: { elevation: 0 },
    VExpansionPanels: { flat: true },
    VBottomNavigation: { elevation: 0, height: 64 },
  },
})
