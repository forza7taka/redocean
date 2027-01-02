# E2E (モック PDS)

Playwright でビルド済みの redocean を開き、**モック PDS** でログインして画面を確認する。

- `mock-pds.cjs`: `https://mock.pds.test` へのリクエストを横取りする。
  - 認証・書き込み系は偽データを返す。書き込みは `calls` / `posted` / `records` に記録する。
  - DM (`chat.bsky.*`) は固定の会話を返す。
  - 読み取り系は公開 AppView (`public.api.bsky.app`) に中継する。そのため実在のデータが表示される。ネットワークが必要。
- `helpers.cjs`: `login()` (新しい端末としてログイン)、`audit()` (axe-core で WCAG 2.2 AA を検査)
- `smoke.cjs`: 主要画面を PC / スマートフォン幅で開き、JS エラー・axe の違反・横スクロールを確認する
- `shots.cjs`: 指定した画面を PC・390px (`--narrow` で 320px も) で撮影し、axe と横スクロールを確認する。
  追加・変更した画面の確認に使う。
  - 例: `npm run e2e:shots -- /settings /messages --narrow`
  - ログイン前の画面は `--logged-out` を付ける。
- `app-review.cjs`: メッセージの通報と、アプリ版の成人向けの設定 (#291)。アプリ版のビルドは `APP_BUILD=1` で確かめる
- `store-shots.cjs`: Google Play と App Store の掲載用のスクリーンショットを、架空の人・投稿だけで撮る (#231。`docs/play-store/screenshots/README.md`)。

```sh
npm run build
npx vite preview --host 127.0.0.1 --port 4173 &   # 別ターミナルでも可
npm run e2e                       # = node e2e/smoke.cjs (スクリーンショットは e2e/out/)
```

- Playwright は devDependencies に入れていない (環境に合ったものを別途用意する)。CI は `.github/workflows/e2e.yml` で版を固定して入れる。
- ログインはアプリパスワード (モック) で行う。OAuth は実際の認可画面が必要なため対象外。
- ログインはモックなので、実アカウントでの書き込み確認 (TODO #12) の代わりにはならない。
- 機能ごとの確認スクリプトは、必要に応じてこのディレクトリに追加する。
  - 例: 書き込んだレコードを `lexicons.assertValidRecord` で検証する。
