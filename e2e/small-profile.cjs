// プロフィール・モデレーションの小さな機能の動作確認
// #102 登録日 / #105 アカウントの自己ラベル / #107 期限付きブロック
// 使い方: BASE_URL=http://127.0.0.1:4173 node e2e/small-profile.cjs
const { chromium } = require('playwright')
const { lexicons, jsonToLex } = require('@atproto/api')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { calls, records, posted, blockRecords } = require('./mock-pds.cjs')

const ALICE = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'

let failed = 0
function check(ok, label, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? 'OK ' : 'NG '} ${label}`, extra)
}
function valid(nsid, record) {
  try {
    lexicons.assertValidRecord(nsid, jsonToLex(record))
    return true
  } catch (e) {
    console.log(`  ${nsid}: ${e.message}`)
    return false
  }
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
async function a11y(page, tag, what) {
  const violations = await audit(page)
  check(violations.length === 0, `${tag} ${what}: axe 違反 0 件`, violations)
  check(!(await overflow(page)), `${tag} ${what}: 横スクロールなし`)
}

// #102 登録日
async function joined(page, tag) {
  await page.goto(BASE + '/profile/atproto.com')
  await page.waitForTimeout(2500)
  const text =
    (await page
      .locator('.profile__joined')
      .textContent()
      .catch(() => '')) || ''
  check(/^\s*\d{4}年\d{1,2}月に登録\s*$/.test(text), `${tag} 登録日を表示`, text.trim())
  await page.screenshot({ path: `${OUT}/small-${tag}-joined.png` })
  await a11y(page, tag, 'プロフィール')
}

// #105 アカウントの自己ラベル
async function selfLabels(page, tag) {
  delete records['app.bsky.actor.profile']
  await page.goto(BASE + '/profileEdit')
  await page.waitForTimeout(2500)
  const section = page.locator('section', { has: page.getByRole('heading', { name: '成人向けの自己ラベル' }) })
  check(await section.isVisible(), `${tag} 自己ラベルの欄を表示`)
  await section.getByRole('radio', { name: /ヌード/ }).check()
  await section.getByRole('checkbox', { name: /刺激の強いメディア/ }).check()
  await section.screenshot({ path: `${OUT}/small-${tag}-selflabels.png` })
  await a11y(page, tag, 'プロフィール編集')
  const before = calls.length
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.waitForTimeout(2500)
  const put = calls.slice(before).find((c) => c.nsid === 'com.atproto.repo.putRecord' && c.body.collection === 'app.bsky.actor.profile')
  const values = put?.body.record.labels?.values?.map((v) => v.val)
  check(JSON.stringify(values) === JSON.stringify(['nudity', 'graphic-media']), `${tag} labels に nudity と graphic-media を書く`, values)
  check(put && valid('app.bsky.actor.profile', put.body.record), `${tag} プロフィールのレコードが lexicon の検証を通る`)
  check(Boolean(put?.body.record.displayName && put.body.record.avatar && put.body.record.banner), `${tag} 表示名・アイコン・バナーは残す`)

  // もう一度開くと保存した値が選ばれていて、「付けない」に戻すと labels を消す
  await page.goto(BASE + '/profileEdit')
  await page.waitForTimeout(2500)
  check(await section.getByRole('radio', { name: /ヌード/ }).isChecked(), `${tag} 保存した申告を読み込む`)
  await section.getByRole('radio', { name: '付けない' }).check()
  await section.getByRole('checkbox', { name: /刺激の強いメディア/ }).uncheck()
  const before2 = calls.length
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.waitForTimeout(2500)
  const put2 = calls.slice(before2).find((c) => c.nsid === 'com.atproto.repo.putRecord' && c.body.collection === 'app.bsky.actor.profile')
  check(put2 && put2.body.record.labels === undefined, `${tag} 付けないに戻すと labels を消す`)
}

/** 端末に保存した設定 (localStorage の redocean-settings) */
const storedSettings = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('redocean-settings') || '{}'))

// #107 期限付きブロック
async function timedBlock(page, tag) {
  for (const k of Object.keys(blockRecords)) delete blockRecords[k]
  await page.goto(BASE + '/profile/atproto.com')
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'その他の操作' }).first().click()
  await page.locator('.v-overlay--active .v-list-item-title').getByText('ブロック', { exact: true }).click()
  const dialog = page.getByRole('dialog')
  check(await dialog.getByText('ブロックする期間').isVisible(), `${tag} ブロックの期間を選べる`)
  await dialog.getByRole('radio', { name: '1 日' }).check()
  await page.screenshot({ path: `${OUT}/small-${tag}-block-dialog.png` })
  await a11y(page, tag, 'ブロックのダイアログ')
  const before = posted.length
  await dialog.getByRole('button', { name: 'ブロックする' }).click()
  await page.waitForTimeout(2500)
  const block = posted.slice(before).find((p) => p.collection === 'app.bsky.graph.block')
  check(block?.record.subject === ALICE && valid('app.bsky.graph.block', block.record), `${tag} ブロックのレコードを作る`)
  const entry = (await storedSettings(page)).blockExpiry?.['did:plc:z72i7hdynmk6r22z27h6tvur']?.[ALICE]
  const hours = entry ? (Date.parse(entry.until) - Date.now()) / 3600e3 : 0
  check(entry && hours > 23.5 && hours <= 24 && /app\.bsky\.graph\.block/.test(entry.uri), `${tag} 解除予定 (1 日後) を端末に保存`, entry)
  check(
    await page
      .getByText(/にブロックを解除します/)
      .first()
      .isVisible(),
    `${tag} プロフィールに解除予定を表示`,
  )
  await page.getByRole('button', { name: 'その他の操作' }).first().click()
  await page.waitForTimeout(600)
  check(
    await page
      .locator('.v-overlay--active .v-list-item')
      .filter({ hasText: /ブロック解除.*にブロックを解除します/ })
      .isVisible(),
    `${tag} メニューに解除予定を表示`,
  )
  await page.screenshot({ path: `${OUT}/small-${tag}-block-menu.png` })
  await page.keyboard.press('Escape')

  // 管理画面に出る
  await page.goto(BASE + '/settings/softMutes')
  await page.waitForTimeout(1500)
  check(await page.getByRole('heading', { name: '期限付きブロック' }).isVisible(), `${tag} 管理画面に期限付きブロックの欄`)
  check(await page.getByRole('button', { name: 'atproto.com のブロックを今すぐ解除' }).isVisible(), `${tag} 管理画面に一覧`)
  await page.screenshot({ path: `${OUT}/small-${tag}-block-manage.png`, fullPage: true })
  await a11y(page, tag, '管理画面')

  // 期限を過ぎたら、開いたときにブロックのレコードを消す
  await page.evaluate((alice) => {
    const s = JSON.parse(localStorage.getItem('redocean-settings'))
    for (const e of Object.values(s.blockExpiry)) if (e[alice]) e[alice].until = new Date(Date.now() - 60e3).toISOString()
    localStorage.setItem('redocean-settings', JSON.stringify(s))
  }, ALICE)
  const before2 = calls.length
  await page.reload()
  await page.waitForTimeout(4000)
  const del = calls.slice(before2).find((c) => c.nsid === 'com.atproto.repo.deleteRecord' && c.body.collection === 'app.bsky.graph.block')
  check(del && entry && entry.uri.endsWith('/' + del.body.rkey), `${tag} 期限を過ぎたらブロックのレコードを消す`, del?.body)
  const left = (await storedSettings(page)).blockExpiry?.['did:plc:z72i7hdynmk6r22z27h6tvur']?.[ALICE]
  check(!left, `${tag} 解除したら解除予定を消す`)
  check(await page.getByText('期限付きのブロックはありません').isVisible(), `${tag} 管理画面の一覧から消える`)
}

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    await joined(page, tag)
    await selfLabels(page, tag)
    await timedBlock(page, tag)
    check(errors.length === 0, `${tag} JS エラーなし`, errors)
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `\n${failed} failure(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
