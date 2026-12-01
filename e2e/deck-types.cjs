// デッキの列の種類 (#165) の確認: いいね・ブックマーク・チャット・画像だけ (ギャラリー)
// いじわるな場合: 空の列・読み込みの失敗・列を上限まで足す・機能をオフにしたあとに残った列
// 使い方: node e2e/deck-types.cjs  (BASE_URL でプレビューの URL を指定)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { ME } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'OK ' : 'NG '} ${label}`, detail)
}

async function auditHere(page, label) {
  const violations = await audit(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  check(violations.length === 0 && !overflow, `${label}: axe 0 件・横スクロールなし`, [violations, overflow ? 'overflow' : ''])
}

const columnTitles = (page) => page.locator('.deck-column__title').allInnerTexts()
const column = (page, title) => page.locator('.deck-column').filter({ has: page.locator('.deck-column__title', { hasText: title }) })

async function openAdd(page) {
  await page.locator('.deck__toolbar').getByRole('button', { name: '列を追加' }).click()
  await page.waitForTimeout(300)
  return page.getByRole('dialog')
}

async function addSimple(page, type) {
  const dialog = await openAdd(page)
  await dialog.getByRole('radio', { name: type }).check()
  await dialog.getByRole('button', { name: '列を追加' }).click()
  await page.waitForTimeout(1500)
}

/** 端末に保存した設定を書き換えて読み込み直す */
async function patchSettings(page, fn) {
  await page.evaluate(
    ([src, did]) => {
      const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
      // eslint-disable-next-line no-new-func
      new Function('s', 'did', src)(s, did)
      localStorage.setItem('redocean-settings', JSON.stringify(s))
    },
    [fn, ME],
  )
  await page.reload()
  await page.waitForTimeout(3000)
}

;(async () => {
  const browser = await chromium.launch()

  // PC: 4 種類の列を足す
  {
    const { page, errors } = await login(browser, { width: 1440 })
    // いいねの取得は失敗させる (再試行のボタンが出る)。2 回目からは成功させる
    let likeCalls = 0
    await page.route('https://mock.pds.test/xrpc/app.bsky.feed.getActorLikes**', (route) => {
      likeCalls++
      if (likeCalls === 1) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"InternalServerError"}' })
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"feed":[]}' })
    })
    await page.goto(BASE + '/deck')
    await page.waitForTimeout(2500)

    const dialog = await openAdd(page)
    for (const name of ['いいねした投稿', 'ブックマーク', 'メッセージ（チャット）', '画像だけ（ギャラリー）']) {
      check((await dialog.getByRole('radio', { name }).count()) === 1, `PC: 種類に「${name}」がある`)
    }
    await dialog.getByRole('radio', { name: '画像だけ（ギャラリー）' }).check()
    await page.waitForTimeout(300)
    check((await dialog.getByRole('radiogroup', { name: '画像を集める元' }).count()) === 1, 'PC: 画像だけは元を選べる')
    await auditHere(page, 'PC: 画像だけの列を追加するダイアログ')
    await page.screenshot({ path: `${OUT}/deck-types-pc-dialog.png` })
    // 元をユーザーにして不正なハンドル → エラー
    await dialog.getByRole('radiogroup', { name: '画像を集める元' }).getByRole('radio', { name: 'ユーザーの投稿' }).check()
    await dialog.getByRole('textbox', { name: 'ハンドル' }).fill('not a handle')
    await dialog.getByRole('button', { name: '列を追加' }).click()
    check(await page.getByText('ハンドルまたは DID の形式ではありません').isVisible(), 'PC: 画像だけの元の不正なハンドルはエラー')
    await dialog.getByRole('radiogroup', { name: '画像を集める元' }).getByRole('radio', { name: 'Following（フォロー中）' }).check()
    await dialog.getByRole('button', { name: '列を追加' }).click()
    await page.waitForTimeout(3000)

    await addSimple(page, 'いいねした投稿')
    await addSimple(page, 'ブックマーク')
    await addSimple(page, 'メッセージ（チャット）')
    let titles = await columnTitles(page)
    check(
      JSON.stringify(titles.slice(2)) === JSON.stringify(['画像: Following', 'いいねした投稿', 'ブックマーク', 'メッセージ']),
      'PC: 4 種類の列を追加',
      titles,
    )

    // 画像だけ: グリッドで表示し、押すと投稿を開くリンク
    const cells = column(page, '画像: Following').locator('.media-grid__cell')
    const cellCount = await cells.count()
    check(cellCount > 0, 'PC: 画像だけの列にサムネイルが並ぶ', cellCount)
    check((await column(page, '画像: Following').locator('.post-item, article').count()) === 0, 'PC: 画像だけの列は投稿の本文を出さない')

    // いいね: 1 回目は失敗 → 再試行で空の表示
    const likes = column(page, 'いいねした投稿')
    check(
      await likes.getByRole('button', { name: '再読み込み', exact: true }).isVisible(),
      'PC: いいねの読み込みに失敗したら再試行のボタン',
    )
    await likes.getByRole('button', { name: '再読み込み', exact: true }).click()
    await page.waitForTimeout(1500)
    check(
      await likes.locator('.text-medium-emphasis', { hasText: '表示する項目がありません' }).isVisible(),
      'PC: いいねが 0 件なら空の表示',
      await likes.innerText(),
    )
    // ブックマーク: 0 件の案内
    check(
      await column(page, 'ブックマーク').locator('.text-medium-emphasis', { hasText: 'ブックマークした投稿はありません' }).isVisible(),
      'PC: ブックマークが 0 件なら案内',
    )
    // チャット: 会話の一覧
    const chat = column(page, 'メッセージ')
    check((await chat.locator('.deck-chat__convo').count()) === 2, 'PC: チャットの列に会話が並ぶ')
    check(await chat.getByText('redocean 開発').isVisible(), 'PC: グループの名前を表示')
    await auditHere(page, 'PC: 4 種類の列')
    await page.screenshot({ path: `${OUT}/deck-types-pc.png` })
    // 押すと会話を開く
    await chat.locator('.deck-chat__convo').first().click()
    await page.waitForTimeout(1500)
    check(/\/messages\/c1$/.test(page.url()), 'PC: チャットの列から会話を開く', page.url())
    await page.goBack()
    await page.waitForTimeout(1500)

    // 列を上限 (10) まで足すと追加できない
    for (const q of ['a', 'b', 'c', 'd']) {
      const d = await openAdd(page)
      await d.getByRole('radio', { name: '投稿の検索' }).check()
      await d.getByRole('textbox', { name: '検索語' }).fill(q)
      await d.getByRole('button', { name: '列を追加' }).click()
      await page.waitForTimeout(600)
    }
    titles = await columnTitles(page)
    check(titles.length === 10, 'PC: 10 列まで足せる', titles.length)
    check(await page.locator('.deck__toolbar').getByRole('button', { name: '列を追加' }).isDisabled(), 'PC: 10 列で追加のボタンが押せない')
    await auditHere(page, 'PC: 10 列')
    await page.screenshot({ path: `${OUT}/deck-types-pc-10.png` })

    // 機能をオフにしたあと: 残った列は中身を出さず、追加の候補からも消える
    await patchSettings(page, 's.features.bookmarks = false; s.features.chat = false; s.deck[did] = s.deck[did].slice(0, 6)')
    titles = await columnTitles(page)
    check(titles.length === 6 && titles.includes('ブックマーク') && titles.includes('メッセージ'), 'PC: オフにしても列は残る', titles)
    check(
      await column(page, 'ブックマーク').getByText('この列の機能は設定でオフになっています。').isVisible(),
      'PC: オフにしたブックマークの列は案内だけ',
    )
    check(
      (await column(page, 'メッセージ').locator('.deck-chat__convo').count()) === 0 &&
        (await column(page, 'メッセージ').getByText('この列の機能は設定でオフになっています。').isVisible()),
      'PC: オフにしたチャットの列は会話を出さない',
    )
    const d2 = await openAdd(page)
    check((await d2.getByRole('radio', { name: 'ブックマーク' }).count()) === 0, 'PC: オフならブックマークは選べない')
    check((await d2.getByRole('radio', { name: 'メッセージ（チャット）' }).count()) === 0, 'PC: オフならチャットは選べない')
    check((await d2.getByRole('radio', { name: 'いいねした投稿' }).count()) === 1, 'PC: いいねは選べる')
    await d2.getByRole('button', { name: 'キャンセル' }).click()
    await page.waitForTimeout(300)
    await auditHere(page, 'PC: 機能をオフにしたあとの列')
    await page.screenshot({ path: `${OUT}/deck-types-pc-off.png` })

    // 壊れた保存値 (元が両方・不正) の画像だけの列は捨てる
    await patchSettings(
      page,
      "s.deck[did] = [{ id: 'x1', type: 'media', uri: 'https://evil.example', width: 'medium' }, { id: 'x2', type: 'media', actor: 'bsky.app', width: 'medium' }]",
    )
    titles = await columnTitles(page)
    check(titles.length === 1 && titles[0] === '画像: @bsky.app', 'PC: 壊れた画像だけの列は捨て、ユーザーの画像だけの列は表示', titles)
    check(errors.length === 0, 'PC: ページのエラーなし', errors)
  }

  // 画像のない投稿ばかりの元: 自動の読み込みは数回で止まり、「さらに読み込む」で再開する (レビューの指摘 2)
  {
    const { page, errors } = await login(browser, { width: 1280 })
    let calls = 0
    await page.route('https://mock.pds.test/xrpc/app.bsky.feed.getTimeline**', (route) => {
      calls++
      const feed = Array.from({ length: 30 }, (_, i) => ({
        post: {
          uri: `at://did:plc:textonly/app.bsky.feed.post/3k${calls}x${i}`,
          cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
          author: { did: 'did:plc:textonly', handle: 'text.example.com' },
          record: { $type: 'app.bsky.feed.post', text: 'text only', createdAt: new Date().toISOString() },
          indexedAt: new Date(Date.now() - (calls * 30 + i) * 60e3).toISOString(),
        },
      }))
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ feed, cursor: `c${calls}` }) })
    })
    await page.goto(BASE + '/deck')
    await page.waitForTimeout(1000)
    await patchSettings(page, "s.deck[did] = [{ id: 'm1', type: 'media', width: 'medium' }]")
    calls = 0
    await page.getByRole('button', { name: '画像: Following を再読み込み' }).click()
    await page.waitForTimeout(6000)
    const pausedText = page.getByText('画像・動画のある投稿が続けて見つからないため、自動の読み込みを止めました')
    check(await pausedText.isVisible(), '画像のない元: 自動の読み込みを止める', calls)
    check(calls <= 4, '画像のない元: 取得し続けない', calls)
    const before = calls
    await page.waitForTimeout(3000)
    check(calls === before, '画像のない元: 止めたあとは取得しない', [before, calls])
    await page.locator('.deck-column').getByRole('button', { name: 'さらに読み込む' }).click()
    await page.waitForTimeout(4000)
    check(calls > before, '画像のない元: 「さらに読み込む」でまた読み込む', [before, calls])
    await auditHere(page, '画像のない元の画像だけの列')
    await page.screenshot({ path: `${OUT}/deck-types-pc-media-paused.png` })
    check(errors.length === 0, '画像のない元: ページのエラーなし', errors)
  }

  // スマートフォン: 1 列ずつ
  for (const width of [390, 320]) {
    const { page, errors } = await login(browser, { width, mobile: true })
    await page.goto(BASE + '/deck')
    await page.waitForTimeout(1500)
    await patchSettings(
      page,
      "s.deck[did] = [{ id: 'm1', type: 'media', width: 'medium' }, { id: 'l1', type: 'likes', width: 'medium' }, { id: 'b1', type: 'bookmarks', width: 'medium' }, { id: 'c1', type: 'chat', width: 'medium' }]",
    )
    const tabs = page.getByRole('tab')
    check((await tabs.count()) === 4, `${width}px: 列のタブが 4 つ`)
    await auditHere(page, `${width}px: 画像だけの列`)
    await page.screenshot({ path: `${OUT}/deck-types-sp${width}-media.png` })
    await tabs.nth(3).click()
    await page.waitForTimeout(1500)
    check((await page.locator('.deck-column:visible .deck-chat__convo').count()) === 2, `${width}px: チャットの列`)
    await auditHere(page, `${width}px: チャットの列`)
    await page.screenshot({ path: `${OUT}/deck-types-sp${width}-chat.png` })
    await tabs.nth(1).click()
    await page.waitForTimeout(1500)
    await auditHere(page, `${width}px: いいねの列`)
    await page.screenshot({ path: `${OUT}/deck-types-sp${width}-likes.png` })

    const dialog = await openAdd(page)
    await dialog.getByRole('radio', { name: '画像だけ（ギャラリー）' }).check()
    await dialog.getByRole('radiogroup', { name: '画像を集める元' }).getByRole('radio', { name: '保存したフィード・リスト' }).check()
    await page.waitForTimeout(300)
    await auditHere(page, `${width}px: 列を追加するダイアログ`)
    await page.screenshot({ path: `${OUT}/deck-types-sp${width}-dialog.png` })
    const fits = await page.evaluate(() => {
      const d = document.querySelector('.v-overlay--active .v-card')
      const r = d.getBoundingClientRect()
      return r.right <= window.innerWidth + 1 && r.left >= -1
    })
    check(fits, `${width}px: ダイアログが画面の幅に収まる`)
    check(errors.length === 0, `${width}px: ページのエラーなし`, errors)
  }

  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
