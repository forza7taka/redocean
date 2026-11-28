---
name: verify-ui
description: redocean の画面をモック PDS + Playwright で開いて動作・アクセシビリティ (axe-core)・スマートフォン表示を確認する手順。画面や機能を変えたあと、コミット前に使う。
---

# 画面の確認 (モック PDS の E2E)

詳細は docs/claude/07-testing.md。

## 手順

1. ビルドしてプレビューを起動する。
   - `npm run build`
   - `npx vite preview --host 127.0.0.1 --port 4173` をバックグラウンドで起動する。すでに起動していれば再ビルドだけでよい。
2. 主要画面の一括確認: `npm run e2e`
   - PC 1280px とスマートフォン 390px の両方で、次の 3 点を確認する。
     - JS エラー
     - axe-core の違反 (0 件)
     - 横スクロールが出ていないこと
   - スクリーンショットは `e2e/out/` に出る。
3. 変更した機能の確認
   - 必要なら `e2e/` にスクリプトを追加する。
     - `const { login, audit, BASE, OUT } = require('./helpers.cjs')`
   - 操作する: クリック、入力、設定の切り替え。
   - 期待する表示を `locator` で数えたり、文字列で確かめたりする。
   - 書き込みは `require('./mock-pds.cjs')` の `calls` / `posted` / `records` で確認する。
     - `require('@atproto/api/dist/index.js').lexicons.assertValidRecord(collection, value)` でレコードの形式を確認する。
   - 設定でオフにしたときに、入口 (メニュー・ボタン・タブ) が消えることも確認する。
   - モックに足りない API は `e2e/mock-pds.cjs` に追加する。
     - 返す値は lexicon に合わせる (TID・CID・at-uri の形式に注意)。
4. スクリーンショットを Read で開いて目で確認する。崩れ・切れ・重なりがないか見る。
   - 複数の画像は横に並べてまとめて見ると効率がよい。

## 注意

- Playwright の要素の取得
  - ラベルが重複するとき (クリアボタンなど) は `getByRole('textbox', { name })` を使う。
  - `.v-list-item` はサイドメニューにも当たる。範囲を絞ってから取得する。
- スイッチの切り替えが非同期で確定する場合は、`check()` ではなく `click()` を使う。
- 公開 AppView が認証なしで返さない API (投稿検索など) は確認できない。報告にその旨を書く。
- 実アカウントでは確認していないことを、報告に明記する。
