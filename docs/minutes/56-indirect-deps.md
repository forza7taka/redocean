# 間接依存の更新 (cross-spawn の脆弱性) (TODO #154)

- 日付: 2026-12-02
- 議題番号: 56

## 経緯

- 2026-11-29 (議事録 37) に間接依存の更新を見送った。`npm update` で上がる版が、どれも公開から 3 日未満だったため。
- その後、cross-spawn 7.0.6 に critical の脆弱性 GHSA-ghv9-86vm-4v8m が公開された (Windows でバッチファイルを起動するときのコマンドインジェクション。7.1.0 で修正)。CI の `npm run audit` が失敗し、PR #146 をマージできなくなった。
- ユーザーの判断で、公開から 3 日たつ 12/2 に更新して出すことにした。

## 決めたこと

- 公開から 3 日以上たった版だけを入れる (基準は 2026-11-28 19:13 UTC より前の公開)。
- cross-spawn 7.0.6 → 7.1.1。
  - 最新の 7.1.2 は公開から 3 日未満のため、7.1.1 にした。
  - `npm update` では 7.1.2 になってしまう。7.1.1 と 7.1.2 は依存 (which・path-key・shebang-command) が同じなので、lockfile の version・resolved・integrity を 7.1.1 に書き換え、`npx -y npm@10 ci` が通ることを確かめた。
  - 7.1.x には provenance がない。公開者は 7.0.6 までと同じ satazor。
- `npm update` で上げたもの: @babel/runtime 7.29.2 → 7.29.16、muggle-string 1.0.5 → 1.0.6、caniuse-lite 1.0.30001828 → 1.0.30001829。
- 見送ったもの: 公開から 3 日未満のため、次の版は見送った。必要になったら、また日をおいて取り込む。
  - @atproto/oauth-client 0.10.0 と関連する版 (@atproto/jwk・did・oauth-types、@atproto-labs/*。11/30 公開)
  - @vitejs/plugin-vue 6.1.0、vue-router 5.6.0、rollup 4.69.2、eslint-plugin-vue 10.13.0、vue-eslint-parser 10.5.1
  - path-scurry・glob・minimatch・brace-expansion・globals・flatted・eta・source-map-js・regexpu-core・electron-to-chromium・baseline-browser-mapping
- `npm update --before=<日時>` は、@atproto/api ^0.32.11 (公開から 3 日未満) が解決できず使えなかった (議事録 37 と同じ)。

## 確認

- `npx -y npm@10 ci` のあと `npm run check` が通った (57 ファイル・481 テスト)。
- `npm audit`: critical の cross-spawn は消えた。high は既知の除外 GHSA-mrhx-c7xc-m3w5 (zod、TODO #13) と、それを経由して数えられる @atproto/* だけ。
  - Windows では `npm run audit` が動かないため (議事録 37)、`npm audit --json` を直接使った。

## レビュー (reviewer、セキュリティの観点)

- 高・中はなし。
- lockfile の 4 件の integrity は npm レジストリの値と一致した。
- cross-spawn 7.0.6 → 7.1.1 の差分 (取り出して比べただけで、実行はしていない):
  - install スクリプト・ネットワーク・難読化はない。dependencies と engines も変わっていない。
  - 修正の中身は GHSA の内容と合っている。バッチファイル (.bat・.cmd) 用のエスケープ、% の展開の防止、改行を含む引数の拒否、cmd.exe の遅延展開の無効化 (/v:off) など。
- @babel/runtime・muggle-string・caniuse-lite にも、install スクリプトや不審な変更はない。
- 低: 7.1.1 には、PATH から見つけたバッチファイルを起動すると %~dp0 がカレントディレクトリになる不具合がある (7.1.2 で修正。セキュリティの修正ではない)。
  - 今の `build:android` は `cap sync` までで Gradle を起動しないため、当たらない。
  - 7.1.2 の公開から 3 日たったら上げる (TODO #223)。
- 参考: 7.1.x に provenance はないが、公開者は以前と同じで、差分にも不審な点はなく、受け入れてよいと判断した。
