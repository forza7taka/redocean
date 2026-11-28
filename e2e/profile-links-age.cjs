// プロフィールのリンク編集 (#93)・年齢確認 (#92) の動作確認
// 使い方: BASE_URL=http://127.0.0.1:4173 node e2e/profile-links-age.cjs
const { chromium } = require('playwright')
const { lexicons, jsonToLex } = require('@atproto/api')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { calls, records, linkRecords, ageAssurance } = require('./mock-pds.cjs')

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

async function addLink(page, url, title) {
  await page.getByRole('button', { name: 'リンクを追加' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('URL').fill(url)
  if (title) await dialog.getByLabel('表示名（省略可）').fill(title)
  await dialog.getByRole('button', { name: '追加', exact: true }).click()
  await page.waitForTimeout(400)
}

async function profileLinks(page, tag) {
  // 前の幅の書き込みを消して、毎回同じ状態から始める
  for (const k of Object.keys(linkRecords)) delete linkRecords[k]
  delete records['app.bsky.actor.profile']
  // 保存前のプロフィール (実データ)。保存後にリンク以外が保たれているかを比べる
  const original = (
    await (
      await fetch(
        'https://bsky.social/xrpc/com.atproto.repo.getRecord?repo=did:plc:z72i7hdynmk6r22z27h6tvur&collection=app.bsky.actor.profile&rkey=self',
      )
    ).json()
  ).value

  await page.goto(BASE + '/profileEdit')
  await page.waitForTimeout(2500)
  check(await page.getByRole('heading', { name: 'リンク' }).isVisible(), `${tag} リンクの欄を表示`)

  await addLink(page, 'example.com', '例のサイト')
  await addLink(page, 'https://blog.example.org/')
  // http は登録できない
  await page.getByRole('button', { name: 'リンクを追加' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('URL').fill('http://insecure.example')
  await dialog.getByLabel('URL').blur()
  await page.waitForTimeout(300)
  check(await dialog.getByText('https:// で始まる URL だけを登録できます').isVisible(), `${tag} http の URL は警告`)
  check(await dialog.getByRole('button', { name: '追加', exact: true }).isDisabled(), `${tag} http の URL は追加できない`)
  await dialog.getByLabel('URL').fill('https://third.example/path')
  await page.screenshot({ path: `${OUT}/links-${tag}-dialog.png` })
  check(!(await overflow(page)), `${tag} ダイアログで横スクロールなし`)
  await dialog.getByRole('button', { name: '追加', exact: true }).click()
  await page.waitForTimeout(400)

  // 並べ替え: 3 件目を一番上へ
  await page.getByRole('button', { name: 'third.example を上へ' }).click()
  await page.getByRole('button', { name: 'third.example を上へ' }).click()
  const labels = await page.locator('.profile-links__label').allTextContents()
  check(JSON.stringify(labels) === JSON.stringify(['third.example', '例のサイト', 'blog.example.org']), `${tag} 上へ移動`, labels)
  await page.screenshot({ path: `${OUT}/links-${tag}-list.png`, fullPage: true })
  const violations = await audit(page)
  check(violations.length === 0, `${tag} axe 違反 0 件`, violations)
  check(!(await overflow(page)), `${tag} 一覧で横スクロールなし`)

  // 保存
  const before = calls.length
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.waitForTimeout(2500)
  const after = calls.slice(before)
  const creates = after.filter((c) => c.nsid === 'com.atproto.repo.applyWrites').flatMap((c) => c.body.writes)
  check(creates.length === 3 && creates.every((w) => w.$type === 'com.atproto.repo.applyWrites#create'), `${tag} リンクを 3 件作成`)
  check(
    creates.every((w) => valid('app.bsky.actor.link', w.value)),
    `${tag} link レコードが lexicon の検証を通る`,
  )
  const put = after.find((c) => c.nsid === 'com.atproto.repo.putRecord' && c.body.collection === 'app.bsky.actor.profile')
  check(Boolean(put), `${tag} プロフィールを更新`)
  if (put) {
    const rec = put.body.record
    check(valid('app.bsky.actor.profile', rec), `${tag} profile レコードが lexicon の検証を通る`)
    const urls = (rec.links || []).map((r) => linkRecords[r.uri.split('/').pop()]?.url)
    check(
      JSON.stringify(urls) === JSON.stringify(['https://third.example/path', 'https://example.com', 'https://blog.example.org/']),
      `${tag} links が表示順の strongRef`,
      urls,
    )
    const kept = ['avatar', 'banner', 'pinnedPost', 'createdAt', 'labels'].filter((k) => original[k] !== undefined)
    check(
      kept.every((k) => JSON.stringify(rec[k]) === JSON.stringify(original[k])),
      `${tag} リンク以外のフィールドを保つ (${kept.join(', ')})`,
    )
  }

  // 開き直すと保存したリンクが並ぶ。下へ移動・削除・編集して保存
  await page.goto(BASE + '/profileEdit')
  await page.waitForTimeout(2500)
  const reloaded = await page.locator('.profile-links__label').allTextContents()
  check(reloaded.length === 3 && reloaded[0] === 'third.example', `${tag} 保存したリンクを読み込む`, reloaded)
  await page.getByRole('button', { name: 'third.example を下へ' }).click()
  await page.getByRole('button', { name: 'blog.example.org を削除' }).click()
  await page.getByRole('button', { name: '例のサイト を編集' }).click()
  const edit = page.getByRole('dialog')
  await edit.getByLabel('表示名（省略可）').fill('例のサイト (新)')
  await edit.getByRole('button', { name: 'OK', exact: true }).click()
  await page.waitForTimeout(400)
  // 他のプロフィール項目の変更でリンクが消えないこと
  await page.getByLabel('自己紹介').fill('リンクのテスト')
  const before2 = calls.length
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.waitForTimeout(2500)
  const after2 = calls.slice(before2)
  const writes2 = after2.filter((c) => c.nsid === 'com.atproto.repo.applyWrites').flatMap((c) => c.body.writes)
  const kinds = writes2.map((w) => w.$type.split('#')[1]).sort()
  check(JSON.stringify(kinds) === JSON.stringify(['delete', 'update']), `${tag} 更新 1 件・削除 1 件`, kinds)
  check(
    writes2.filter((w) => w.value).every((w) => valid('app.bsky.actor.link', w.value)),
    `${tag} 更新した link レコードが lexicon の検証を通る`,
  )
  const put2 = after2.find((c) => c.nsid === 'com.atproto.repo.putRecord' && c.body.collection === 'app.bsky.actor.profile')
  if (put2) {
    const rec = put2.body.record
    const titles = (rec.links || []).map((r) => linkRecords[r.uri.split('/').pop()]?.title ?? linkRecords[r.uri.split('/').pop()]?.url)
    check(
      JSON.stringify(titles) === JSON.stringify(['例のサイト (新)', 'https://third.example/path']),
      `${tag} 並べ替え・削除・編集を反映`,
      titles,
    )
    check(rec.description === 'リンクのテスト' && valid('app.bsky.actor.profile', rec), `${tag} 自己紹介も保存`)
    check(
      after2.indexOf(put2) < after2.findIndex((c) => c.body?.writes?.some((w) => w.$type.endsWith('#delete'))),
      `${tag} 削除はプロフィールの更新後`,
    )
  } else check(false, `${tag} プロフィールを更新 (2 回目)`)
}

async function age(page, tag) {
  ageAssurance.state = { status: 'unknown', access: 'unknown' }
  await page.goto(BASE + '/settings')
  await page.waitForTimeout(2500)
  const section = page.locator('section.age-assurance')
  await section.scrollIntoViewIfNeeded()
  check(await section.getByRole('heading', { name: '年齢確認' }).isVisible(), `${tag} 年齢確認の欄を表示`)
  // 端末の言語 (ja-JP) から日本が選ばれ、日本では不要と表示する
  check(await section.getByText('今のところ年齢確認は求められていません').isVisible(), `${tag} 日本では不要と表示`)

  // 米国は州を選べる
  const country = section.getByRole('combobox', { name: '国・地域' })
  await country.click()
  await country.fill('アメリカ合衆国')
  await page.waitForTimeout(300)
  await page.getByRole('option', { name: /アメリカ合衆国 \(US\)/ }).click()
  await page.waitForTimeout(300)
  check(await section.getByRole('combobox', { name: '州・地域' }).isVisible(), `${tag} 米国は州を選べる`)
  await section.getByRole('combobox', { name: '州・地域' }).click({ force: true })
  await page.getByRole('option', { name: 'TN', exact: true }).click()
  await page.waitForTimeout(300)
  check(await section.getByText('この地域では年齢確認が求められます').isVisible(), `${tag} TN では必要と表示`)

  // 英国を選ぶ
  await country.click()
  await country.fill('イギリス')
  await page.waitForTimeout(300)
  await page.getByRole('option', { name: /イギリス \(GB\)/ }).click()
  await page.waitForTimeout(300)
  check(!(await section.getByRole('combobox', { name: '州・地域' }).isVisible()), `${tag} 英国は州の選択なし`)
  check(await section.getByText('利用できるのは 13 歳以上').isVisible(), `${tag} 英国では必要と表示`)

  const before = calls.length
  await section.getByRole('button', { name: '現在の状態を確認' }).click()
  await page.waitForTimeout(1000)
  const getState = calls.slice(before).find((c) => c.nsid === 'app.bsky.ageassurance.getState')
  check(getState?.params.countryCode === 'GB' && !getState.params.regionCode, `${tag} getState に GB を送る`, getState?.params)
  check(await section.getByText('未確認').isVisible(), `${tag} 状態「未確認」を表示`)

  const email = section.getByLabel('メールアドレス')
  check((await email.inputValue()) === 'x@example.com', `${tag} セッションのメールアドレスを入れておく`)
  await email.fill('bad')
  await email.blur()
  await page.waitForTimeout(300)
  check(await section.getByText('メールアドレスの形式が正しくありません').isVisible(), `${tag} メールアドレスの形式を確認`)
  check(await section.getByRole('button', { name: '年齢確認を始める' }).isDisabled(), `${tag} 形式が違うと始められない`)
  await email.fill('me@example.com')
  await page.waitForTimeout(200)
  await section.screenshot({ path: `${OUT}/age-${tag}-form.png` })
  const before2 = calls.length
  await section.getByRole('button', { name: '年齢確認を始める' }).click()
  await page.waitForTimeout(1000)
  const begin = calls.slice(before2).find((c) => c.nsid === 'app.bsky.ageassurance.begin')
  check(
    begin &&
      begin.body.email === 'me@example.com' &&
      begin.body.countryCode === 'GB' &&
      begin.body.language === 'ja' &&
      !begin.body.regionCode,
    `${tag} begin に email・言語・国を送る`,
    begin?.body,
  )
  check(await section.getByText('確認中（メールの手順を待っています）').isVisible(), `${tag} 状態「確認中」を表示`)
  check(await section.getByText('手順のメールを送りました').isVisible(), `${tag} メールの案内を表示`)
  check(await section.getByRole('button', { name: '手順のメールを送り直す' }).isVisible(), `${tag} 送り直しのボタン`)
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  check(!stored.includes('me@example.com'), `${tag} メールアドレスを保存しない`)
  await section.screenshot({ path: `${OUT}/age-${tag}-pending.png` })
  const violations = await audit(page)
  check(violations.length === 0, `${tag} 設定画面の axe 違反 0 件`, violations)
  check(!(await overflow(page)), `${tag} 設定画面で横スクロールなし`)
}

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    await profileLinks(page, tag)
    await age(page, tag)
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
