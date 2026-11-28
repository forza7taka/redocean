# redocean

[Bluesky](https://bsky.social/)（AT Protocol）の Web クライアントです。
画面デザインは[デジタル庁デザインシステム](https://design.digital.go.jp/)（DADS）に準拠しています。

## 主な機能

- 複数アカウントの切り替え（アカウントごとの識別色）
- ホーム（ピン留めしたフィードをタブで表示）・カスタムフィードの検索 / 保存 / 並べ替え
- スレッド表示、投稿・返信・引用（画像 4 枚まで・ALT テキスト・投稿言語）
- いいね・リポスト・ブックマーク・フォロー・ミュート・ブロック・通報
- 返信できる人・引用の制限、下書き (サーバ保存)、プロフィールへの固定、スレッドのミュート
- 認証バッジ・ライブ表示・新着投稿の通知・トレンド
- 投稿 / ユーザー検索、通知（ブラウザ通知にも対応）
- Bluesky 公式のモデレーション設定（ラベル・成人向けコンテンツ・ミュートワード）
- Google Cloud Translation API による翻訳（任意）
- Parse Server による設定の同期（任意）
- PWA（オフラインでもアプリシェルを表示）

## 開発

Node.js 20.19 以上が必要です。

```sh
npm ci
cp .env.example .env   # 必要に応じて値を設定
npm run dev            # 開発サーバ (http://localhost:5173)
npm run lint           # ESLint + Stylelint
npm run format         # Prettier で書式を整える (format:check で確認のみ)
npm run typecheck      # vue-tsc による型チェック (strict)
npm test               # Vitest
npm run build          # 型チェック後、dist/ に本番ビルドを出力 (GitHub Pages 用)
npm run preview        # ビルド結果の確認
```

### 環境変数

| 変数 | 用途 |
| --- | --- |
| `VITE_GA_TRACKING_ID` | Google Analytics 4 の測定 ID（未設定なら読み込まない） |
| `VITE_PARSE_APP_ID` / `VITE_PARSE_JAVASCRIPT_KEY` / `VITE_PARSE_SERVER_URI` | 設定同期用の Parse Server（未設定なら同期機能を無効化） |

GitHub Actions（`.github/workflows/static.yml`）では同名のリポジトリシークレット（`GA_TRACKING_ID` など）から渡します。

## 構成

| 技術 | 用途 |
| --- | --- |
| [TypeScript](https://www.typescriptlang.org/) (strict) | 言語 |
| [Vite](https://vite.dev/) | ビルド |
| [Vue 3](https://vuejs.org/) / [vue-router](https://router.vuejs.org/) / [Pinia](https://pinia.vuejs.org/) | UI・ルーティング・状態管理 |
| [Vuetify 4](https://vuetifyjs.com/) | UI コンポーネント（DADS のテーマを適用） |
| [@atproto/api](https://github.com/bluesky-social/atproto/tree/main/packages/api) | Bluesky API・RichText・モデレーション判定 |
| [@digital-go-jp/design-tokens](https://github.com/digital-go-jp/design-tokens) | DADS のデザイントークン |

```
src/
  views/        画面 (ルートごと)
  components/   部品 (common / post / layout)
  lib/          Bluesky 連携・フィード取得・モデレーションなどのロジック
  stores/       Pinia ストア (accounts / settings / bsky)
  styles/       共通スタイルと DADS 用の上書き
  lang/         表示文言 (日本語 / 英語)
  types.ts      共通の型定義
tests/          ユニットテスト
docs/
  todo.md       TODO (通し番号で管理)
  minutes/      議事録 (議題ごとに 1 ファイル)
```

## セキュリティ

- ログインには Bluesky の**アプリパスワード**を使ってください。パスワードは保存せず、
  Bluesky が発行するセッショントークンのみをブラウザの localStorage に保存します。
  旧バージョン（0.1.x）が保存していたパスワードは起動時に削除されます。
- 本番ビルドには Content-Security-Policy を設定しています。インラインスクリプトは使用できません。
- 脆弱性の報告は GitHub の Security Advisories からお願いします。

## ライセンス

[LICENSE](./LICENSE) を参照してください。
