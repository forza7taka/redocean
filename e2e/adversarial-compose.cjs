// いじわるテスト: 投稿画面の画像の貼り付け・ドロップ・並べ替え (#184)、スレッドの連番 (#195)
// 遅いアップロード / 投稿の間の操作、上限、画像以外のファイル、途中の失敗と続きからの投稿
// 使い方: node e2e/adversarial-compose.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, login } = require('./helpers.cjs')
const { posted, failNextPost } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}
const PDS = 'https://mock.pds.test/xrpc/'
const postsOf = () => posted.filter((p) => p.collection === 'app.bsky.feed.post')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 幅 w の JPEG のバイト列 (送られた画像を aspectRatio.width で見分ける) */
async function jpeg(page, w) {
  return Buffer.from(
    await page.evaluate(async (w) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = 20
      c.getContext('2d').fillRect(0, 0, w, 20)
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))
      return [...new Uint8Array(await b.arrayBuffer())]
    }, w),
  )
}

/** 貼り付け / ドロップを起こす。files: [{name,type,bytes}]、text: 文字も一緒に入れる */
function fire(page, kind, files, { text, selector = '.compose__main textarea' } = {}) {
  return page.evaluate(
    ({ kind, files, text, selector }) => {
      const dt = new DataTransfer()
      for (const f of files) dt.items.add(new File([new Uint8Array(f.bytes)], f.name, { type: f.type }))
      if (text) dt.setData('text/plain', text)
      const target = document.querySelector(selector)
      const ev =
        kind === 'paste'
          ? new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
          : new DragEvent(kind, { dataTransfer: dt, bubbles: true, cancelable: true })
      target.dispatchEvent(ev)
      return ev.defaultPrevented
    },
    { kind, files: files.map((f) => ({ ...f, bytes: [...f.bytes] })), text, selector },
  )
}
const img = (bytes, name = 'x.jpg') => ({ name, type: 'image/jpeg', bytes })
const widthsOf = (rec) => (rec?.embed?.images ?? rec?.embed?.items ?? []).map((i) => i.aspectRatio?.width)
const shownWidths = (page) =>
  page.$$eval('.compose__image img', (els) =>
    Promise.all(els.map((e) => (e.complete ? e.naturalWidth : new Promise((r) => (e.onload = () => r(e.naturalWidth)))))),
  )

async function setFeatures(page, patch) {
  await page.evaluate((patch) => {
    const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
    s.features = { ...(s.features || {}), ...patch }
    localStorage.setItem('redocean-settings', JSON.stringify(s))
  }, patch)
}

async function freshCompose(page) {
  await page.goto(BASE + '/home')
  await page.waitForTimeout(300)
  await page.goto(BASE + '/post')
  await page.getByLabel('本文').waitFor()
  await page.waitForTimeout(500)
}

async function slowUploads(page, ms) {
  const log = []
  await page.route(PDS + 'com.atproto.repo.uploadBlob', async (route) => {
    log.push(Date.now())
    await sleep(ms)
    await route.fallback().catch(() => undefined)
  })
  return log
}

;(async () => {
  const browser = await chromium.launch()
  const { page, errors } = await login(browser)
  await setFeatures(page, { galleryPost: true })
  const W = {}
  for (const w of [101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112]) W[w] = await jpeg(page, w)

  // ---- A1 遅いアップロード (5 秒) の間に並べ替え ----
  {
    await freshCompose(page)
    await fire(page, 'paste', [img(W[101]), img(W[102]), img(W[103])])
    await page.getByLabel('本文').fill('A1 並べ替え')
    const log = await slowUploads(page, 5000)
    const start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(1000)
    const moveBtn = page.getByRole('button', { name: '3 枚目の画像を前へ' })
    const moveEnabled = await moveBtn.isEnabled().catch(() => false)
    if (moveEnabled) await moveBtn.click()
    const shown = await shownWidths(page)
    await page.waitForURL('**/home', { timeout: 40000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.uploadBlob')
    const sent = widthsOf(postsOf()[start]?.record)
    console.log(
      `     A1 送信中の並べ替えボタン: ${moveEnabled ? '押せる' : '押せない'} / 押したあとの表示 ${JSON.stringify(shown)} / 送った順 ${JSON.stringify(sent)} / upload ${log.length}`,
    )
    check(
      !moveEnabled || JSON.stringify(sent) === JSON.stringify(shown),
      'A1 送信中に並べ替えても、表示と送る順が食い違わない (またはボタンが押せない)',
    )
  }

  // ---- A2 遅いアップロードの間に 1 枚目を削除 ----
  {
    await freshCompose(page)
    await fire(page, 'paste', [img(W[101]), img(W[102]), img(W[103])])
    await page.getByLabel('本文').fill('A2 削除')
    await slowUploads(page, 5000)
    const start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(1000)
    const del = page.getByRole('button', { name: '画像を削除' }).nth(1)
    const delEnabled = await del.isEnabled().catch(() => false)
    if (delEnabled) await del.click()
    const shown = await shownWidths(page)
    await page.waitForURL('**/home', { timeout: 40000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.uploadBlob')
    const sent = widthsOf(postsOf()[start]?.record)
    console.log(
      `     A2 削除ボタン: ${delEnabled ? '押せる' : '押せない'} / 削除後の表示 ${JSON.stringify(shown)} / 送った ${JSON.stringify(sent)}`,
    )
    check(!delEnabled || JSON.stringify(sent) === JSON.stringify(shown), 'A2 送信中に消した画像を送らない・消していない画像を落とさない')
  }

  // ---- A3 遅いアップロードの間に貼り付け・ドロップ ----
  {
    await freshCompose(page)
    await fire(page, 'paste', [img(W[101]), img(W[102])])
    await page.getByLabel('本文').fill('A3 貼り付け')
    await slowUploads(page, 5000)
    const start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(1000)
    const accepted = await fire(page, 'paste', [img(W[104])])
    await page.waitForTimeout(6000) // 1 枚目が終わり 2 枚目の途中
    const accepted2 = await fire(page, 'drop', [img(W[105])])
    const shown = await shownWidths(page)
    await page.waitForURL('**/home', { timeout: 60000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.uploadBlob')
    const sent = widthsOf(postsOf()[start]?.record)
    console.log(
      `     A3 送信中の貼り付け: ${accepted} ドロップ: ${accepted2} / 表示 ${JSON.stringify(shown)} / 送った ${JSON.stringify(sent)}`,
    )
    check(
      !(accepted || accepted2) || JSON.stringify(sent) === JSON.stringify(shown),
      'A3 送信中に足した画像が、黙って送られる / 黙って捨てられることがない',
    )
  }

  // ---- A4 遅いアップロード中の連打・送信後の遅い createRecord 中の貼り付け ----
  {
    await freshCompose(page)
    await fire(page, 'paste', [img(W[101])])
    await page.getByLabel('本文').fill('A4 連打')
    await page.route(PDS + 'com.atproto.repo.createRecord', async (r) => {
      await sleep(5000)
      await r.fallback().catch(() => undefined)
    })
    const start = postsOf().length
    const btn = page.getByRole('button', { name: '投稿する' })
    await btn.click()
    for (let i = 0; i < 5; i++) await btn.click({ force: true, timeout: 500 }).catch(() => undefined)
    await page.keyboard.press('Control+Enter').catch(() => undefined)
    await page.waitForTimeout(1500)
    const disabled = await btn.isDisabled()
    const late = await fire(page, 'paste', [img(W[106])])
    const lateShown = await shownWidths(page)
    await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.createRecord')
    await page.waitForTimeout(500)
    const made = postsOf().slice(start)
    check(made.length === 1, `A4 連打しても 1 件だけ (${made.length})、送信中のボタン無効 ${disabled}`)
    console.log(
      `     A4 createRecord 待ちの間の貼り付け: 受け取り ${late} 表示 ${JSON.stringify(lateShown)} / 送った ${JSON.stringify(widthsOf(made[0]?.record))}`,
    )
    check(!late, 'A4 投稿の書き込み待ちの間に貼った画像が、送られずに消える (受け付けない or 知らせる)')
  }

  // ---- A5 送信中に別の画面へ移動 → 終わったときに画面を戻されないか ----
  {
    await freshCompose(page)
    await page.getByLabel('本文').fill('A5 画面移動')
    await page.route(PDS + 'com.atproto.repo.createRecord', async (r) => {
      await sleep(5000)
      await r.fallback().catch(() => undefined)
    })
    const start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(800)
    await page.goto(BASE + '/settings').catch(() => undefined) // フルリロード: 送信は中断される
    await page.waitForTimeout(6000)
    const afterReload = postsOf().length - start
    // SPA 内の移動 (リンク) で離れる
    await freshCompose(page)
    await page.getByLabel('本文').fill('A5b SPA 移動')
    const s2 = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(800)
    await page.evaluate(() => window.history.pushState({}, '', '/notifications') || window.dispatchEvent(new PopStateEvent('popstate')))
    await page.waitForTimeout(500)
    const before = new URL(page.url()).pathname
    await page.waitForTimeout(6000)
    const after = new URL(page.url()).pathname
    await page.unroute(PDS + 'com.atproto.repo.createRecord')
    console.log(
      `     A5 リロードで離れた: 投稿 ${afterReload} 件 / SPA 移動: 移動先 ${before} → 送信完了後 ${after}、投稿 ${postsOf().length - s2} 件`,
    )
    check(before === after, 'A5 送信中に別の画面へ移ったあと、送信完了で勝手に画面を戻さない')
  }

  // ---- B 上限 ----
  {
    await setFeatures(page, { galleryPost: false })
    await freshCompose(page)
    await fire(
      page,
      'paste',
      [101, 102, 103, 104].map((w) => img(W[w])),
    )
    const toast4 = await page
      .getByText('画像は 4 枚までです')
      .isVisible()
      .catch(() => false)
    check((await page.locator('.compose__image').count()) === 4 && !toast4, 'B1 ギャラリーオフ: 4 枚ちょうどは全部付き、知らせは出ない')
    await fire(page, 'drop', [img(W[105])])
    check((await page.locator('.compose__image').count()) === 4, 'B2 5 枚目のドロップは付かない')
    check(
      await page
        .getByText('画像は 4 枚までです')
        .first()
        .isVisible()
        .catch(() => false),
      'B2 上限を超えたことを知らせる',
    )
    await freshCompose(page)
    await fire(
      page,
      'paste',
      [101, 102, 103, 104, 105].map((w) => img(W[w])),
    )
    check(JSON.stringify(await shownWidths(page)) === '[101,102,103,104]', 'B3 一度に 5 枚貼ると先頭 4 枚が付く')
    await setFeatures(page, { galleryPost: true })
    await freshCompose(page)
    await fire(
      page,
      'paste',
      [101, 102, 103, 104, 105, 106, 107, 108, 109, 110].map((w) => img(W[w])),
    )
    check((await page.locator('.compose__image').count()) === 10, 'B4 ギャラリーオン: 10 枚ちょうど')
    await fire(page, 'paste', [img(W[111])])
    check((await page.locator('.compose__image').count()) === 10, 'B5 11 枚目は付かない')
    // 10 枚付けたあとギャラリーをオフにする (別タブで設定を変えた想定)
    await setFeatures(page, { galleryPost: false })
    await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'redocean-settings' })))
    await page.waitForTimeout(300)

    // 画像以外・動画・文字と画像
    await freshCompose(page)
    const pdf = { name: 'a.pdf', type: 'application/pdf', bytes: Buffer.from('%PDF-1.4') }
    const mp4 = { name: 'a.mp4', type: 'video/mp4', bytes: Buffer.from('0000ftypisom') }
    const svg = {
      name: 'a.svg',
      type: 'image/svg+xml',
      bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'),
    }
    const heic = { name: 'a.heic', type: 'image/heic', bytes: Buffer.from('0000ftypheic') }
    check(
      !(await fire(page, 'paste', [pdf])) && (await page.locator('.compose__image').count()) === 0,
      'B6 PDF の貼り付けは無視 (既定の動作を妨げない)',
    )
    const dropPdf = await fire(page, 'drop', [pdf])
    check(
      dropPdf,
      `B7 PDF をドロップしたとき既定の動作 (ブラウザがファイルを開き、書きかけが消える) を止める (defaultPrevented=${dropPdf})`,
    )
    const dropMp4 = await fire(page, 'drop', [mp4])
    check(dropMp4, `B8 動画をドロップしたとき既定の動作を止める / 動画として付ける (defaultPrevented=${dropMp4})`)
    const dropSvg = await fire(page, 'drop', [svg])
    const svgCount = await page.locator('.compose__image').count()
    console.log(`     B9 SVG ドロップ: 受け取り ${dropSvg} 付いた枚数 ${svgCount}`)
    const dropHeic = await fire(page, 'drop', [heic])
    console.log(`     B9 HEIC ドロップ: 受け取り ${dropHeic} 付いた枚数 ${await page.locator('.compose__image').count()}`)
    // 画像の外 (ヘッダー) へのドロップ
    const dropHeader = await fire(page, 'drop', [img(W[101])], { selector: 'header, .v-toolbar, h1' })
    console.log(`     B10 入力欄の外 (ヘッダー) へ画像をドロップ: defaultPrevented ${dropHeader}`)

    await freshCompose(page)
    await page.getByLabel('本文').fill('')
    await page.getByLabel('本文').focus()
    const mixed = await fire(page, 'paste', [img(W[101])], { text: '表の文字' })
    await page.waitForTimeout(200)
    const v = await page.getByLabel('本文').inputValue()
    console.log(
      `     B11 文字と画像を含むクリップボード: 既定を止めた ${mixed} / 本文 ${JSON.stringify(v)} / 画像 ${await page.locator('.compose__image').count()}`,
    )
    check(!mixed || v.includes('表の文字'), 'B11 文字と画像を一緒に貼ったとき、文字が落ちない (Excel・Word のコピーなど)')

    // 続きの欄・ALT 欄に画像を貼る
    await freshCompose(page)
    await page.getByLabel('本文').fill('x')
    await page.getByRole('button', { name: 'スレッドに追加' }).click()
    const intoFollow = await fire(page, 'paste', [img(W[101])], { selector: '.compose__followup textarea' })
    console.log(
      `     B12 2 件目の欄で画像を貼る: 受け取り ${intoFollow} / 1 件目の画像 ${await page.locator('.compose__image').count()} 枚`,
    )

    // 動画を付けた状態での貼り付け (video を直接入れられないので、動画のボタンが使えるか確認のみ)
  }

  // ---- C キーボードの並べ替え・フォーカス ----
  {
    await freshCompose(page)
    await fire(page, 'paste', [img(W[101]), img(W[102]), img(W[103])])
    await page.getByRole('button', { name: '2 枚目の画像を前へ' }).focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    const f1 = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName)
    check(JSON.stringify(await shownWidths(page)) === '[102,101,103]', 'C1 Enter で並べ替え')
    console.log(`     C1 並べ替えたあとのフォーカス: ${f1}`)
    check(f1 && f1 !== 'BODY', `C1 並べ替えたあとフォーカスが失われない (${f1})`)
    await page.getByRole('button', { name: '1 枚目の画像を後ろへ' }).focus()
    await page.keyboard.press('Space')
    await page.waitForTimeout(200)
    const f2 = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName)
    console.log(`     C2 後ろへのあとのフォーカス: ${f2}`)
    // 動かした画像を追い続けられるか (同じ画像のボタンにフォーカスが残るか)
    await page.getByRole('button', { name: '3 枚目の画像を前へ' }).focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    console.log(`     C3 3 枚目で Enter を 2 回: 表示 ${JSON.stringify(await shownWidths(page))}`)
  }

  // ---- D 320px ----
  {
    const { page: p2, ctx: c2 } = await login(browser, { width: 320, height: 700, mobile: true })
    await setFeatures(p2, { galleryPost: true })
    await p2.goto(BASE + '/post')
    await p2.getByLabel('本文').waitFor()
    await fire(
      p2,
      'paste',
      [101, 102, 103, 104, 105, 106, 107, 108, 109, 110].map((w) => img(W[w])),
    )
    await p2.waitForTimeout(500)
    const scroll = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(scroll <= 0, `D1 320px・10 枚で横スクロールなし (${scroll})`)
    const overlap = await p2.$$eval('.compose__image', (figs) =>
      figs.map((f) => {
        const bs = [...f.querySelectorAll('button')].map((b) => b.getBoundingClientRect())
        let o = false
        for (let i = 0; i < bs.length; i++)
          for (let j = i + 1; j < bs.length; j++) {
            const a = bs[i],
              b = bs[j]
            if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) o = true
          }
        const fr = f.getBoundingClientRect()
        return { o, w: Math.round(fr.width), sizes: bs.map((b) => Math.round(b.width)) }
      }),
    )
    console.log(`     D2 320px の画像: ${JSON.stringify(overlap[0])}`)
    check(!overlap.some((x) => x.o), 'D2 320px で並べ替え・削除のボタンが重ならない')
    const small = overlap[0]?.sizes.some((s) => s < 24)
    check(!small, `D3 ボタンが 24px 以上 (WCAG 2.5.8) (${overlap[0]?.sizes})`)
    await p2.screenshot({ path: require('path').join(require('./helpers.cjs').OUT, 'adv-compose-320.png'), fullPage: true })
    await c2.close()
  }

  // ---- E 連番 ----
  {
    const num = () => page.getByLabel(/連番を付ける/)
    const counter = (i) => page.locator('.compose__counter').nth(i).innerText()
    // E1 空の続きを挟む
    await freshCompose(page)
    await page.getByLabel('本文').fill('E1 一')
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'スレッドに追加' }).click()
    await page.getByLabel('2 件目', { exact: true }).fill('二')
    await page.getByLabel('3 件目', { exact: true }).fill('   ')
    await page.getByLabel('4 件目', { exact: true }).fill('四')
    await num().check()
    const c = [await page.locator('.compose__counter').allInnerTexts()]
    let start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForURL('**/home', { timeout: 20000 }).catch(() => undefined)
    const t1 = postsOf()
      .slice(start)
      .map((p) => p.record.text)
    check(
      JSON.stringify(t1) === JSON.stringify(['E1 一\n1/3', '二\n2/3', '四\n3/3']),
      `E1 空の続きは数えない ${JSON.stringify(t1)} カウンタ ${JSON.stringify(c)}`,
    )

    // E2 300 書記素ちょうど + 連番 → 送れない、オフにすると送れる
    await freshCompose(page)
    await page.getByLabel('本文').fill('あ'.repeat(300))
    await page.getByRole('button', { name: 'スレッドに追加' }).click()
    await page.getByLabel('2 件目', { exact: true }).fill('い'.repeat(300))
    const off = await page.locator('.compose__counter').allInnerTexts()
    const canOff = await page.getByRole('button', { name: '投稿する' }).isEnabled()
    await num().check()
    const on = await page.locator('.compose__counter').allInnerTexts()
    const canOn = await page.getByRole('button', { name: '投稿する' }).isEnabled()
    console.log(`     E2 カウンタ オフ ${JSON.stringify(off)} → オン ${JSON.stringify(on)} / 送れる ${canOff} → ${canOn}`)
    check(canOff && !canOn, 'E2 300 書記素ちょうどで連番を付けると送れない')
    check(
      on.some((x) => Number(x) === -4),
      'E2 カウンタは連番の分 (改行+1/2 = 4) 減る',
    )
    // 続きを消す → 連番の欄・カウンタ
    await page.getByRole('button', { name: '2 件目を削除' }).click()
    await page.waitForTimeout(200)
    const afterRemove = await page.locator('.compose__counter').allInnerTexts()
    const numVisible = await num()
      .isVisible()
      .catch(() => false)
    const canAfter = await page.getByRole('button', { name: '投稿する' }).isEnabled()
    console.log(`     E3 続きを消したあと: カウンタ ${JSON.stringify(afterRemove)} 連番の欄 ${numVisible} 送れる ${canAfter}`)
    check(canAfter, 'E3 続きを消して 1 件だけになったら連番を付けずに送れる')
    // 続きが空なら連番のチェックがオンでも 1/1 を付けない
    await page.getByRole('button', { name: 'スレッドに追加' }).click()
    const emptyFollow = await page.locator('.compose__counter').allInnerTexts()
    console.log(`     E4 空の続きを足したとき (連番オン): カウンタ ${JSON.stringify(emptyFollow)}`)

    // E5 本文が空白だけ・画像だけ + 連番
    await freshCompose(page)
    await fire(page, 'paste', [img(W[101])])
    await page.getByRole('button', { name: 'スレッドに追加' }).click()
    await page.getByLabel('2 件目', { exact: true }).fill('続き')
    await num().check()
    start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForURL('**/home', { timeout: 20000 }).catch(() => undefined)
    const t5 = postsOf()
      .slice(start)
      .map((p) => p.record.text)
    console.log(`     E5 画像だけの 1 件目 + 連番: ${JSON.stringify(t5)}`)
    check(!t5[0]?.startsWith('\n'), `E5 本文のない 1 件目の連番が改行で始まらない (${JSON.stringify(t5[0])})`)

    // E6 途中で失敗 → 続きから (通し番号)
    await freshCompose(page)
    await page.getByLabel('本文').fill('F1')
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'スレッドに追加' }).click()
    await page.getByLabel('2 件目', { exact: true }).fill('F2')
    await page.getByLabel('3 件目', { exact: true }).fill('F3')
    await page.getByLabel('4 件目', { exact: true }).fill('F4')
    await num().check()
    let n = 0
    await page.route(PDS + 'com.atproto.repo.createRecord', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}')
      if (body.collection === 'app.bsky.feed.post' && ++n === 3) failNextPost.count = 1
      await route.fallback()
    })
    start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(3000)
    await page.unroute(PDS + 'com.atproto.repo.createRecord')
    const numStill = await num()
      .isChecked()
      .catch(() => 'なし')
    const counters = await page.locator('.compose__counter').allInnerTexts()
    const mainCount = await page.locator('.compose__counter').count()
    console.log(
      `     E6 失敗後: 本文 ${JSON.stringify(await page.getByLabel('本文').inputValue())} 連番 ${numStill} カウンタ ${JSON.stringify(counters)} (${mainCount})`,
    )
    // 失敗後に続きを 1 件足して、合計が変わったときの番号
    const addAfterFail = page.getByRole('button', { name: 'スレッドに追加' })
    check((await addAfterFail.count()) === 0, 'E6 連番を付けて途中から続けるときは、続きを足せない (番号の全体を変えない)')
    if (await addAfterFail.count()) await addAfterFail.click()
    if (await page.getByLabel('3 件目', { exact: true }).count()) await page.getByLabel('3 件目', { exact: true }).fill('F5')
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForURL('**/home', { timeout: 20000 }).catch(() => undefined)
    const t6 = postsOf()
      .slice(start)
      .map((p) => p.record.text.replace(/\n/g, '⏎'))
    console.log(`     E6 送られたもの (失敗した 3 件目を含む): ${JSON.stringify(t6)}`)
    check(
      JSON.stringify(t6) === JSON.stringify(['F1⏎1/4', 'F2⏎2/4', 'F3⏎3/4', 'F3⏎3/4', 'F4⏎4/4']),
      'E6 続きから送るとき番号は通しで、全体の件数は投稿済みの「/4」とそろう (失敗した 3 件目はモックに記録されるため 2 回出る)',
    )

    // E7 1 件目の投稿で失敗 (continueFrom なし) → もう一度
    await freshCompose(page)
    await page.getByLabel('本文').fill('G1')
    await page.getByRole('button', { name: 'スレッドに追加' }).click()
    await page.getByLabel('2 件目', { exact: true }).fill('G2')
    await num().check()
    failNextPost.count = 1
    start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(2000)
    const covered = await page
      .getByRole('button', { name: '投稿する' })
      .click({ timeout: 3000, trial: true })
      .then(
        () => false,
        () => true,
      )
    console.log('     E7 失敗の知らせが投稿ボタンを覆う (マウスを重ねたまま): ' + covered)
    await page.getByRole('button', { name: '投稿する' }).focus()
    await page.keyboard.press('Enter')
    await page.waitForURL('**/home', { timeout: 20000 }).catch(() => undefined)
    const t7 = postsOf()
      .slice(start)
      .map((p) => p.record.text.replace(/\n/g, '⏎'))
    check(JSON.stringify(t7) === JSON.stringify(['G1⏎1/2', 'G1⏎1/2', 'G2⏎2/2']), `E7 1 件目の失敗後の再送 ${JSON.stringify(t7)}`)

    // E8 最後の 1 件で 429
    await freshCompose(page)
    await page.getByLabel('本文').fill('H1')
    await page.getByRole('button', { name: 'スレッドに追加' }).click()
    await page.getByLabel('2 件目', { exact: true }).fill('H2')
    await num().check()
    let m = 0
    await page.route(PDS + 'com.atproto.repo.createRecord', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}')
      if (body.collection === 'app.bsky.feed.post' && ++m === 2)
        return route.fulfill({
          status: 429,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*', 'ratelimit-reset': '9999999999' },
          body: JSON.stringify({ error: 'RateLimitExceeded', message: 'Rate Limit Exceeded' }),
        })
      await route.fallback()
    })
    start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(3000)
    await page.unroute(PDS + 'com.atproto.repo.createRecord')
    const alert = await page.getByRole('alert').allInnerTexts()
    console.log(`     E8 429: 本文 ${JSON.stringify(await page.getByLabel('本文').inputValue())} 知らせ ${JSON.stringify(alert)}`)
    await page.getByRole('button', { name: '投稿する' }).focus()
    await page.keyboard.press('Enter')
    await page.waitForURL('**/home', { timeout: 20000 }).catch(() => undefined)
    const t8 = postsOf()
      .slice(start)
      .map((p) => p.record.text.replace(/\n/g, '⏎'))
    check(JSON.stringify(t8) === JSON.stringify(['H1⏎1/2', 'H2⏎2/2']), `E8 最後で 429 → 続きから ${JSON.stringify(t8)}`)

    // E9 1 件目の書き込みが遅い間に続きを足す / 消す (番号の全体と、実際に送る件数)
    await freshCompose(page)
    await page.getByLabel('本文').fill('J1')
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'スレッドに追加' }).click()
    await page.getByLabel('2 件目', { exact: true }).fill('J2')
    await page.getByLabel('3 件目', { exact: true }).fill('J3')
    await num().check()
    let k = 0
    await page.route(PDS + 'com.atproto.repo.createRecord', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}')
      if (body.collection === 'app.bsky.feed.post' && ++k === 1) await sleep(5000)
      await route.fallback().catch(() => undefined)
    })
    start = postsOf().length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForTimeout(1000)
    let editable = true
    try {
      await page.getByLabel('3 件目', { exact: true }).fill('', { timeout: 1000 })
      await page.getByRole('button', { name: 'スレッドに追加' }).click({ timeout: 1000 })
      await page.getByLabel('4 件目', { exact: true }).fill('J4 (送信中に追加)', { timeout: 1000 })
    } catch {
      editable = false
    }
    await page.waitForURL('**/home', { timeout: 20000 }).catch(() => undefined)
    await page.unroute(PDS + 'com.atproto.repo.createRecord')
    const t9 = postsOf()
      .slice(start)
      .map((p) => p.record.text.replace(/\n/g, '⏎'))
    console.log(`     E9 送信中に続きを編集できる ${editable} / 送られたもの ${JSON.stringify(t9)}`)
    check(
      !editable || t9.every((x) => x.endsWith(`/${t9.length}`)),
      'E9 送信中に続きを変えても、番号の全体と実際の件数が合う (または送信中は続きを変えられない)',
    )
  }

  check(errors.length === 0, `JS エラーなし ${errors.join(' / ')}`)
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
