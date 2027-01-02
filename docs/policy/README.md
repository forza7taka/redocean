# app.forza7.jp に載せる redocean のページ

**元は app.forza7.jp のリポジトリ (forza7taka/app.forza7.jp、非公開) の `content/redocean/`。** このリポジトリには置かない。

| ページ | 元 | 公開先 |
|---|---|---|
| Android アプリ版のトップ・プライバシーポリシー・利用規約 (ja / en) | `content/redocean/android/` | https://app.forza7.jp/redocean/android/ |
| iPhone・iPad アプリ版のトップ (App Store のサポート URL)・プライバシーポリシー・利用規約 (ja / en) | `content/redocean/ios/` | https://app.forza7.jp/redocean/ios/ |
| 児童の性的虐待と搾取 (CSAE) に対する基準 (ja / en。Google Play の児童の安全の基準。#255) | `content/redocean/android/child-safety.*.html` | https://app.forza7.jp/redocean/android/child-safety |
| ブラウザ版のプライバシーポリシー・利用規約 (ja / en) | `content/redocean/web/` | https://app.forza7.jp/redocean/web/ |
| アプリ名・アイコン・色・ナビ | `content/redocean/app.json` | (各ページの共通部分) |

## 直し方

app.forza7.jp の README「アプリのページを直す・足す」の手順に従う。見た目の決まりは app.forza7.jp の docs/design.md。

1. app.forza7.jp の `content/redocean/` の元を直す (`site/redocean/` は作られる物なので手で直さない)。
2. `python3 tools/build.py` で `site/` を作り直す。
3. `python3 tools/proofread.py --by-app` で redocean の分の文を見て直す。
4. スクリーンショットをユーザーに見せて OK をもらってから、`content/` と `site/` を一緒にコミットして `main` に push する。

- 以前のように、このリポジトリで docs/policy/site を作って写すことはしない (ユーザー 2026-12-11)。
- redocean のアプリの中のプライバシーポリシー (https://redocean.forza7.org/privacypolicy、`src/views/PrivacyPolicyView.vue`) は別のもので、このリポジトリで直す。中身を変えたときは、app.forza7.jp の redocean のページも合わせて直す。
