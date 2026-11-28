# 旧 Service Worker の自動解除

- 日付: 2026-11-28
- 議題番号: 11

**経緯**
- デプロイ後、公開サイト (https://redocean.forza7.org/) は新版に切り替わっていることを確認。
- ただし旧版 (Vue CLI PWA) を使っていた端末では、旧 Service Worker (`/service-worker.js`) が
  古い index.html をキャッシュから配信し続け、新版が表示されない可能性がある。
  新版の Service Worker は `/sw.js` と名前が異なるため、自然には置き換わらない。

**決定事項**
- 旧版と同じパス `/service-worker.js` に「キャッシュ削除 → 登録解除 → 開いているページを再読み込み」する
  スクリプトを置く (根本対策)。

**実施内容**
- `public/service-worker.js` を追加。新版の事前キャッシュ (`sw.js`) の対象からは除外。
- 検証: テスト用サーバーで旧 Service Worker が有効な状態 (古いページが表示される) を再現し、
  解除スクリプトに差し替えると、旧アプリの更新確認をきっかけに利用者の操作なしで新版に切り替わり、
  旧 Service Worker とキャッシュが消えて `sw.js` が登録されることを Playwright で確認。
