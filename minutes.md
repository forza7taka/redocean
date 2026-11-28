# 作業記録 (議事録)

各回の依頼内容・決定事項・実施内容・残課題を記録する。TODO の番号は [todo.md](./todo.md) に対応。

---

## 2026-11-28 #1 全体改修の方針決定

**依頼**: redocean を全体的に修正したい。順序は
1. 基盤のバージョンアップ
2. Bluesky と仕様が合っていないところの修正
3. セキュリティ対策
4. デザインをデジタル庁推奨 (DADS) に変更
5. その後、バグ修正・依存関係・リファクタリング・UI 改善

**現状調査で分かったこと**
- Vue CLI (webpack) + Vuetify 3 beta + Vuex。トーストライブラリが 2 種類重複。
- axios の第 3 引数に認証ヘッダーを渡しており無視されていた (インターセプターで別途付与)。
- アプリパスワードを localStorage に**平文で保存**していた。
- 30 秒ごとに無条件で refreshSession、いいね/リポスト/フォローを全件クロール。
- 投稿 facets の自前実装、返信の root が常に親、レコードキーを末尾 13 文字で切り出し、廃止 API (getPopular / 招待コード) の利用など、AT Protocol 仕様とのずれが多数。

---

## 2026-11-28 #2 フェーズ 1: 基盤のバージョンアップ (TODO #1) — `93b86ab`

**決定事項**
- Vue CLI はメンテナンスモードのため Vite へ移行。
- Vuetify は最新の 4 系を採用 (アップグレードガイドを確認: CSS レイヤー化、グリッド・タイポグラフィの変更)。
- Vuex → Pinia、vue-history-state (保守終了) → KeepAlive + スクロール復元。

**実施内容**
- Vite 8 / Vue 3.5 / Vuetify 4 / vue-router 5 / Pinia / vue-i18n 11 / @vueuse 15 / parse 8 に更新。
- トーストを v-snackbar-queue に統一。vue-gtag-next / push.js / webfontloader 等の不要依存を削除。
- PWA を vite-plugin-pwa、ESLint を flat config に移行。環境変数を `VITE_*` に変更。
- デプロイワークフローで `cat .env` (シークレットをログ出力) を削除。

---

## 2026-11-28 #3 フェーズ 2: Bluesky 仕様への準拠 (TODO #2) — `ce1d6dc`

**決定事項**
- 公式 SDK `@atproto/api` を全面採用し、XRPC の自前呼び出しを廃止。
- 画面を `src/views`、部品を `src/components/{common,post,layout}` に再構成 (実質的な書き直し)。

**実施内容**
- セッション: AtpAgent に更新・失効を任せる。ハンドル → DID → PDS を解決してログイン。2 段階認証に対応。
- 表示: RichText.segments() で facets を描画。images / video (HLS) / gallery / external / record / recordWithMedia に対応。
- いいね等の状態は post.viewer を使用。レコードキーは AtUri から取得。
- モデレーション: moderatePost / moderateProfile による公式判定。ラベル設定・ミュートワードはサーバ側 preferences に移行。
- 投稿: 300 書記素で判定、detectFacets でメンション解決、返信の root を正しく設定、画像に ALT と aspectRatio。
- savedFeedsPrefV2、廃止 API の置き換え、検索・いいね一覧などを追加。

**検証**
- モック PDS (認証系は偽データ、読み取りは public.api.bsky.app の実データに中継) と Playwright で主要画面を操作。
- 投稿レコードの facets のバイト位置 (日本語・絵文字を含む) が正しいことを確認。

---

## 2026-11-28 #4 フェーズ 3: セキュリティ対策 (TODO #3) — `8a94a12`

**実施内容**
- 旧バージョンの平文パスワード (`passwords` 等) を起動時に削除し、パスワード以外の設定だけ移行。
- 本番ビルドに CSP を付与 (インラインスクリプト禁止)。SPA リダイレクト用スクリプトを外部化。
- iframe 内での表示拒否、Referrer-Policy、ログイン後リダイレクト先の検証、OAuth の state 照合。
- 本文リンクは http(s) のみ許可、did:web のホスト検証、翻訳 API キーをヘッダーで送信、画像の EXIF 除去。
- 開発用依存の脆弱性を overrides で解消、Dependabot を追加、セキュリティのユニットテストを追加。

**残課題**: zod 3 系の指摘は @atproto/api 側の対応待ち (TODO #13)。

---

## 2026-11-28 #5 フェーズ 4: DADS 準拠のデザイン (TODO #4) — `7cc9380`

**決定事項**
- 公式トークン `@digital-go-jp/design-tokens` (MIT) を使用。Vuetify は残し、テーマと上書き CSS で DADS に合わせる。
- フォントは Noto Sans JP を自前ホスト (CSP を緩めない・Google への通信を発生させないため)。

**実施内容**
- キーカラー blue-900、セマンティックカラー、角丸 8px、本文 16px / 行間 1.7、DADS のフォーカスリング (黒 + yellow-300)。
- Vuetify 4 の `!important` (レイヤー内) に負けないよう、フォーカスリングは先頭のレイヤーで定義。
- axe-core (WCAG 2.2 AA) で主要 7 画面・PC / スマートフォン幅とも違反 0 件。

---

## 2026-11-28 #6 フェーズ 5: バグ修正・UI 改善 (TODO #5〜#7) — `01b106f`

**実施内容**
- 新着の保留表示 (読み進め中に表示がずれない)、セッション失効時の処理、再開失敗時の再試行、通知の二重取得修正。
- 日付表示の短縮、モバイルでの表示名の省略修正、README 更新。
- 第三者視点のバグレビューを別エージェントに依頼 (TODO #9、結果待ち)。

**問題**: GitHub へのプッシュが 403 (このセッションに書き込み権限なし)。コミットはローカルにある (TODO #10)。

---

## 2026-11-28 #7 TODO 管理と TypeScript 化の依頼

**依頼**
- todo.md を作り、TODO に番号を振って管理する。
- やったことの議事録を残す。
- TypeScript に変更する。

**決定事項**
- TODO は `todo.md` に通し番号で管理 (完了しても番号は振り直さない)。議事録は本ファイル `minutes.md` に追記していく。
- TypeScript 化は strict モードで行い、`vue-tsc` による型チェックを lint / test と同様に CI で実行する (TODO #8)。

**実施内容** (同日)
- TODO #8: TypeScript (strict) へ移行。
  - 全ソースを .ts / `<script setup lang="ts">` に変更し、props は型ベースの `defineProps<...>()` に統一。
  - `@atproto/api` の生成型・型ガード (`AppBskyFeedDefs.isThreadViewPost` 等) を使い、`$type` 文字列比較を削減。
  - `src/types.ts` に共通の型、`src/lib/post.ts` に投稿レコードの取り出し (`recordOf`) を追加。
  - `npm run build` の前に `vue-tsc` の型チェックを実行するよう変更 (CI でも実行される)。
- TODO #9: レビュー指摘を修正。
  1. トークン失効時にセッションが消えない (SDK が session を消してから通知するため DID が取れなかった)
  2. オフライン起動時に「ログイン済みだが通信できない」状態になる
  3. KeepAlive 中のスレッド画面が別スレッドの内容に置き換わる (実画面で修正を確認)
  4. KeepAlive 中の検索画面が検索語を失う
  5. 新着の保留表示で順序が逆転する
  6. 一度の読み込み失敗で以降の読み込みが止まる (再試行ボタンを追加)
  7. 引用投稿の画像に成人向けラベルのぼかしが掛からない
  8. 投稿言語を 4 つ以上選ぶと送信できてしまう (サーバに拒否される)
  9. いいね・リポストの連打でエラー表示が出る
  10. 起動直後に既存の未読がまとめてブラウザ通知される
- useFeed の回帰テストを追加 (テスト 16 件)。E2E (モック PDS) と axe-core の検査も再実施し問題なし。

**問題**: GitHub へのプッシュは引き続き 403。`add_repo` による再紐づけもこのセッションの権限設定で拒否された (TODO #10)。

---

## 2026-11-28 #8 GitHub へのプッシュ (TODO #10)

**経緯**
- プッシュが 403 で失敗していた原因: Claude GitHub App のアクセス対象に `forza7taka/redocean` が含まれていなかった。
- 待っている間に作業を失わないよう、8 コミット分の git bundle とパッチファイル (`git am --keep-cr` で適用) を作成して受け渡し。

**実施内容**
- ユーザーが GitHub App のインストール先に redocean を追加し、claude.ai の GitHub 連携を再接続。
- ブランチ `ccr-a4833c00-k9zg1r` をリモートへプッシュ完了。
