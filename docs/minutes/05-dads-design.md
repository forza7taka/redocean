# フェーズ 4: DADS 準拠のデザイン (TODO #4) — `7cc9380`

- 日付: 2026-11-28
- 議題番号: 5

**決定事項**
- 公式トークン `@digital-go-jp/design-tokens` (MIT) を使用。Vuetify は残し、テーマと上書き CSS で DADS に合わせる。
- フォントは Noto Sans JP を自前ホスト (CSP を緩めない・Google への通信を発生させないため)。

**実施内容**
- キーカラー blue-900、セマンティックカラー、角丸 8px、本文 16px / 行間 1.7、DADS のフォーカスリング (黒 + yellow-300)。
- Vuetify 4 の `!important` (レイヤー内) に負けないよう、フォーカスリングは先頭のレイヤーで定義。
- axe-core (WCAG 2.2 AA) で主要 7 画面・PC / スマートフォン幅とも違反 0 件。
