// いじわるテスト (追加): 送信中に送り終えた画像を消す、アップロードの n 枚目の失敗、
// 並べ替えのフォーカス、送信中に続きを足したときの連番
// 使い方: node e2e/adversarial-compose2.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, login } = require('./helpers.cjs')
const { posted } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}
const PDS = 'https://mock.pds.test/xrpc/'
const postsOf = () => posted.filter((p) => p.collection === 'app.bsky.feed.post')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function jpeg(page, w) {
  return page.evaluate(async (w) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = 20
    c.getContext('2d').fillRect(0, 0, w, 20)
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))
    return [...new Uint8Array(await b.arrayBuffer())]
  }, w)
}
const paste = (page, list) =>
  page.evaluate((list) => {
    const dt = new DataTransfer()
    for (const bytes of list) dt.items.add(new File([new Uint8Array(bytes)], 'x.jpg', { type: 'image/jpeg' }))
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
    document.querySelector('.compose__main textarea').dispatchEvent(ev)
  }, list)
const widthsOf = (rec) => (rec?.embed?.images ?? rec?.embed?.items ?? []).map((i) => i.aspectRatio?.width)
const shown = (page) => page.$$eval('.compose__image img', (els) => els.map((e) => e.naturalWidth))
const focused = (page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName)
async function fresh(page) {
  await page.goto(BASE + '/home')
  await page.goto(BASE + '/post')
  await page.getByLabel('本文').waitFor()
  await page.waitForTimeout(400)
}

;(async () => {
  const browser = await chromium.launch()
  const { page, errors } = await login(browser)
  const W = {}
  for (const w of [101, 102, 103, 104]) W[w] = await jpeg(page, w)

  // A2b 2 枚目のアップロード中に、送り終えた 1 枚目を消す
  {
    await fresh(page)
    await paste(page, [W[101], W[102], W[103]])
    await page.getByLabel('本文').fill('A2b')
    const seen = []
    await page.route(PDS + 'com.atproto.repo.uploadBlob', async (r) => {
      seen.push(Date.now())
      await sleep(4000)
      await r.fallback().catch(() => undefined)
    })
    const start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(5500) // 1 枚目は送り終え、2 枚目の途中
    // 送信中は消せない (修正後)。押せる場合だけ押す
    const removeBtn = page.getByRole('button', { name: '画像を削除' }).first()
    const lockedDuringSend = await removeBtn.isDisabled()
    check(lockedDuringSend, 'A2b 送信中は画像を消せない')
    if (!lockedDuringSend) await removeBtn.click()
    const after = await shown(page)
    await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.uploadBlob')
    const sent = widthsOf(postsOf()[start]?.record)
    console.log(`     A2b 消したあとの表示 ${JSON.stringify(after)} / 送った ${JSON.stringify(sent)} / uploadBlob ${seen.length} 回`)
    check(JSON.stringify(sent) === JSON.stringify(after), 'A2b 送り終えた画像を消しても、消した画像を公開せず、残した画像を落とさない')
  }

  // A6 2 枚目の uploadBlob が 500 → 状態が残り、やり直すと全部・同じ順で 1 件だけ
  {
    await fresh(page)
    await paste(page, [W[101], W[102], W[103]])
    await page.getByLabel('本文').fill('A6')
    let n = 0
    await page.route(PDS + 'com.atproto.repo.uploadBlob', async (r) => {
      if (++n === 2)
        return r.fulfill({
          status: 500,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: '{"error":"InternalServerError","message":"blob fail"}',
        })
      await r.fallback()
    })
    const start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(2500)
    const kept = await shown(page)
    const msg = await page.locator('.v-snackbar').allInnerTexts()
    await page.getByRole('button', { name: '投稿する' }).focus()
    await page.keyboard.press('Enter')
    await page.waitForURL('**/home', { timeout: 20000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.uploadBlob')
    const made = postsOf().slice(start)
    console.log(
      `     A6 失敗後の画像 ${JSON.stringify(kept)} 知らせ ${JSON.stringify(msg)} / 投稿 ${made.length} 件 ${JSON.stringify(widthsOf(made[0]?.record))} uploadBlob ${n} 回`,
    )
    check(
      made.length === 1 && JSON.stringify(widthsOf(made[0]?.record)) === '[101,102,103]',
      'A6 n 枚目の失敗のあと、やり直すと 3 枚を同じ順で 1 件だけ投稿',
    )
  }

  // A7 uploadBlob 30 秒: 待っている間の表示 (投稿ボタンが読み込み中・無効)
  {
    await fresh(page)
    await paste(page, [W[101]])
    await page.getByLabel('本文').fill('A7')
    await page.route(PDS + 'com.atproto.repo.uploadBlob', async (r) => {
      await sleep(30000)
      await r.fallback().catch(() => undefined)
    })
    const start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(2000)
    const btn = page.locator('.v-btn--loading')
    const loading = await btn.count()
    const textEditable = await page.getByLabel('本文').isEditable()
    const addImg = await page.getByRole('button', { name: '画像を追加' }).isEnabled()
    if (textEditable) await page.getByLabel('本文').fill('A7 送信中に書き換え')
    await page.waitForURL('**/home', { timeout: 40000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.uploadBlob')
    const rec = postsOf()[start]?.record
    console.log(
      `     A7 30 秒待ち: 読み込み中の表示 ${loading} / 本文の編集 ${textEditable} / 画像の追加 ${addImg} / 送った本文 ${JSON.stringify(rec?.text)}`,
    )
    check(!textEditable || rec?.text === 'A7 送信中に書き換え', 'A7 送信中に本文を書き換えられるなら、書き換えた本文が黙って捨てられない')
  }

  // C3 並べ替えたあとのフォーカス
  {
    await fresh(page)
    await paste(page, [W[101], W[102], W[103]])
    const r = []
    for (const [label, key] of [
      ['3 枚目の画像を前へ', 'Enter'],
      ['1 枚目の画像を後ろへ', 'Enter'],
      ['2 枚目の画像を前へ', 'Enter'],
      ['2 枚目の画像を後ろへ', 'Enter'],
    ]) {
      await page.getByRole('button', { name: label }).focus()
      await page.keyboard.press(key)
      await page.waitForTimeout(150)
      r.push(`${label} → ${JSON.stringify(await shown(page))} focus=${await focused(page)}`)
    }
    for (const x of r) console.log(`     C3 ${x}`)
    check(!r.some((x) => x.endsWith('focus=BODY')), 'C3 並べ替えのたびにフォーカスが動かした画像のボタンに残る')
  }

  // E9b 1 件目の書き込みが遅い間に続きを 1 件足す (連番オン)
  {
    await fresh(page)
    await page.getByLabel('本文').fill('K1')
    await page.getByRole('button', { name: 'スレッドに追加' }).click()
    await page.getByLabel('2 件目', { exact: true }).fill('K2')
    await page.getByLabel(/連番を付ける/).check()
    let k = 0
    await page.route(PDS + 'com.atproto.repo.createRecord', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}')
      if (body.collection === 'app.bsky.feed.post' && ++k === 1) await sleep(4000)
      await route.fallback().catch(() => undefined)
    })
    const start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(1000)
    // 送信中は続きを足せない (修正後)。押せる場合だけ足す
    const addBtn = page.getByRole('button', { name: 'スレッドに追加' })
    const addLocked = (await addBtn.count()) === 0 || (await addBtn.isDisabled())
    check(addLocked, 'E9b 送信中は続きを足せない')
    if (!addLocked) {
      await addBtn.click()
      await page.getByLabel('3 件目', { exact: true }).fill('K3 送信中に追加')
    }
    await page.waitForURL('**/home', { timeout: 20000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.createRecord')
    const t = postsOf()
      .slice(start)
      .map((p) => p.record.text.replace(/\n/g, '⏎'))
    console.log(`     E9b 送られたもの ${JSON.stringify(t)}`)
    check(
      t.every((x) => x.endsWith(`/${t.length}`)),
      'E9b 送信中に続きを足しても番号の全体が実際の件数と合う',
    )
    check(
      t.every((x) => /\d+\/\d+$/.test(x) && Number(x.match(/(\d+)\/(\d+)$/)[1]) <= Number(x.match(/(\d+)\/(\d+)$/)[2])),
      'E9b 「4/3」のような番号にならない',
    )
  }

  check(errors.length === 0, `JS エラーなし ${errors.join(' / ')}`)
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
