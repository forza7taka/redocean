# 開発用の依存 tar の脆弱性

- 日付: 2026-12-30
- 議題番号: 71

**要望**

- #267 を GitHub に送ったあと、`security.yml` の npm audit が失敗した。直して GitHub まで送る (ユーザー)。

**検討**

- 原因は新しく公開された tar の advisory。high は GHSA-q6pp-gp3x-fc7h (8.1.3 以下) と GHSA-qxp6-2fh7-hvwj (8.1.4 以下)。#267 では依存を変えていない。
- tar は開発用の @capacitor/cli 9.2.1 からだけ入る (`npm ls tar --omit=dev` は空)。公開サイトとアプリの中身には入らない。
- @capacitor/cli の指定は `^8.0.2` なので、overrides は使わず、package-lock.json の更新だけで 8.2.3 (最新) にできる。moderate・low の tar の指摘 (8.2.0 以下) もまとめて直る。

**実装 → TODO #269**

- `npm update tar` で package-lock.json の tar を 8.0.2 → 8.2.3 にした。package.json は変えていない。

**確認**

- 手元で成功: audit (high 以上の未対応なし)・lint・書式・ユニットテスト・ビルド・E2E・CSP の E2E・Android のビルド・Robolectric。
- セキュリティレビュー (reviewer): 高・中なし、低 2。lockfile の変更は tar の 3 行だけで、integrity は公式レジストリの値と一致。依存の増減と install スクリプトなし。
- 確かめていないこと: `npx cap add` など、tar を実際に使う @capacitor/cli の操作 (取り込みの `cap sync` は Android のビルドで動いた)。

**決めたこと**

- ミラーを設定するまで、GitHub の `main` への手での push は毎回ユーザーに確かめる (01 章の決まりのまま。ユーザー)。
