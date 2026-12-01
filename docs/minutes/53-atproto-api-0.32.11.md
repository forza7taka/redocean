# 公式 SDK 0.32.11 への更新 (TODO #215)

- 日付: 2026-12-01
- 議題番号: 53

## 要望

- ユーザーから: Bluesky に新しい修正が入ったらしい → @atproto/api 0.32.11 のこと。今から入れる。

## 0.32.11 の中身

- 権限付きのデータ「スペース」(proposal 0016 permissioned data) の API と型が加わった ([atproto#6031](https://github.com/bluesky-social/atproto/pull/6031))。
  - `com.atproto.space.*`・`memberspace.*`・`managedspace.*`・`personalspace.policy`。
  - スペースは、許可した人・アプリだけが読み書きできるレコードの集まり。データは各参加者の PDS に置き、持ち主の PDS が読み取りの許可証 (既定 10 分) を出す。暗号化ではない (PDS や許可したアプリは読める)。
  - OAuth に `space:` の権限が加わった。redocean は求めていない。
- 間接依存: @atproto/syntax 0.7 → 0.8.0 (AT URI が `at:space/...` の形も受け付ける。`AtUri#did` は非推奨)、lexicon 0.7.23、xrpc 0.8.22、common-web 0.5.21。
- 0.32.10 はビルドの整理 (テスト用のファイルを配布物から外した) だけ。

## 判断

- 公開から 3 日たった版だけを入れる慣行 (議事録 37) より早いが、ユーザーの判断で取り込んだ。npm の provenance (SLSA) が付いていることは確かめた。
- redocean は今のところスペースを使わない。公式アプリにもまだスペースを使う機能はない。将来、非公開の投稿やグループの機能が出たら検討する。

## レビュー (reviewer、セキュリティの観点)

- 高・中はなし。lockfile は版の変更 5 件だけで新しいパッケージは増えていない。resolved はすべて registry.npmjs.org、integrity は npm の値と一致、5 件とも公式リポジトリの CI から公開された provenance 付き。0.32.10 と 0.32.11 は同じ日に出ている。
- 低 (直した): syntax 0.8.0 から `at:space/{スペースの DID}/.../{作者の DID}/{collection}/{rkey}` が例外にならず、`host` がスペースの DID になる。
  - 「自分のレコードか」の判定 (別のアカウントでのいいね・ブロックの解除・リストから外してもらう記録・プロフィールのリンク) が、自分が持ち主のスペースにある他人のレコードを自分のものと取り違え、自分のリポジトリの同じ rkey のレコードを消すおそれがあった。AppView がそういう URI を返した場合に限る。
  - リストの URI の判定と bsky.app のリンク作りも、スペースの URI を通していた。
  - 対応: `parsePublicAtUri` (`src/lib/uri.ts`) で、スペースの URI と形の崩れた URI を null にし、これらの判定に使う。`tests/spaceUri.test.ts` で確かめた。
- 再レビューで低 2 件 (以前からの問題で、スペースの URI で経路が増えるもの): リストとスターターパックの削除が、AppView から取ったメンバーの URI の collection / rkey をそのまま自分のリポジトリの削除に使っていた。他人の URI でも自分の同じ rkey のレコードを消しうる。
  - 対応: `ownDeleteWrites` (`src/lib/starterPack.ts`) で、自分のリポジトリの starterpack・list・listitem の公開のレコードだけを消す。

## 確認

- `npm run check`、`npm run e2e` (smoke)、`e2e/multi-account-actions.cjs`・`thread-reader.cjs`・`feed-filter.cjs`・`chat-group.cjs`。
- `npm audit` の high 以上は、以前からの cross-spawn (#154 で対応予定) と zod (除外済み、#13) だけで、増えていない。
- 画面は変えていないので、スマートフォン幅の撮影はしていない。
- 実アカウントでは未確認。

## メモ

- ローカルの Windows では `npm run audit` (scripts/audit-check.mjs) が `npm` を見つけられず JSON の読み込みで失敗する (`execFileSync('npm')` は Windows では `npm.cmd` が要る)。CI (Linux) では動く。今回は `npm audit --json` を直接見た。
