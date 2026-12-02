// Google Play のフィーチャー グラフィック (1024×500) と、ストア用のアイコン (512×512) を作る (#234)
// 使い方: node e2e/store-feature-graphic.cjs
// - アイコンの図柄は public/img/icons/android-chrome-maskable-512x512.png (角を丸めていない正方形。Play が角を丸める)
// - 値段・宣伝の文句 (無料・広告なしなど) は入れない (Play のストアの画像の指針)
// - Bluesky のロゴ・名前は入れない (docs/play-store/listing.md の書き方の決まり)
// - 外部への通信はしない (フォントは端末にあるもの、画像は data: URI)
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

const ROOT = path.resolve(__dirname, '..')
const OUT = path.join(ROOT, 'docs', 'play-store', 'graphics')
const ICON = path.join(ROOT, 'public', 'img', 'icons', 'android-chrome-maskable-512x512.png')

const TEXT = {
  ja: { tagline: 'デッキ表示・予約投稿・複数アカウント', lang: 'ja' },
  en: { tagline: 'Deck view · Scheduled posts · Multiple accounts', lang: 'en' },
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function html(t, iconUri) {
  return `<!doctype html><html lang="${t.lang}"><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1024px;height:500px;overflow:hidden}
  body{background:linear-gradient(135deg,#c00000 0%,#6a0033 55%,#000060 100%);color:#fff;
    font-family:"BIZ UDPGothic","Yu Gothic UI","Meiryo","Noto Sans JP","Segoe UI",sans-serif;
    display:flex;align-items:center;gap:56px;padding:0 72px;box-sizing:border-box}
  img{width:260px;height:260px;border-radius:58px;box-shadow:0 12px 40px rgba(0,0,0,.35);flex:none}
  h1{font-size:96px;font-weight:700;letter-spacing:.01em;margin:0 0 20px;line-height:1}
  p{margin:0;font-size:${t.lang === 'ja' ? 34 : 30}px;line-height:1.4;font-weight:700}
  </style></head><body><img src="${iconUri}" alt=""><div><h1>redocean</h1><p>${esc(t.tagline)}</p></div></body></html>`
}

;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const iconBuf = fs.readFileSync(ICON)
  fs.copyFileSync(ICON, path.join(OUT, 'icon-512.png'))
  const iconUri = `data:image/png;base64,${iconBuf.toString('base64')}`
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 })
    // 外への通信を止める
    await page.route('**/*', (route) => (route.request().url().startsWith('data:') ? route.continue() : route.abort()))
    for (const [lang, t] of Object.entries(TEXT)) {
      await page.setContent(html(t, iconUri))
      const file = path.join(OUT, `feature-graphic-${lang}.jpg`)
      // Play の要件: JPEG か 24 ビットの PNG (透過なし)
      await page.screenshot({ path: file, type: 'jpeg', quality: 92 })
      console.log('wrote', path.relative(ROOT, file))
    }
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
