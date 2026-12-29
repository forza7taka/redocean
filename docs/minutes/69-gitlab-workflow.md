# 元のリポジトリを GitLab にした流れ

- 日付: 2026-12-29
- 議題番号: 69

**要望**

- 元のリポジトリは GitLab にし、GitHub は同期とサイト公開 (`static.yml`) だけに使う。CLAUDE.md・docs/claude・スキルの GitHub の PR 前提の流れを、GitLab に合わせる。

**検討**

- 調べたときの状態: `.gitlab-ci.yml` はなく、CI はすべて GitHub Actions。`origin` の push 先は GitLab と GitHub の両方で、作業ブランチも公開の GitHub に出る設定だった。
- 案を出し、ユーザーが次の方針を選んだ。
  - 同期は GitLab の push ミラー (保護ブランチだけ)。`origin` の push 先から GitHub を外す。レビュー前の作業ブランチを公開しないため。
  - E2E・npm audit・gitleaks は GitLab CI に移す (#265)。移すまでは GitHub の `e2e.yml`・`security.yml` を残し、MR の前に手元でチェックする。
  - `android.yml` は例外として GitHub に残す。署名鍵が GitHub の Environment にあり、versionCode が Actions の実行番号なので、移すと番号が戻って Play に出せなくなるおそれがある。
  - 週次のクラウドの作業は調査と報告だけにし、記録・実装・MR は GitLab に届く環境で行う。
- CodeQL は GitHub の機能なので、GitHub に残すことにした (Claude の判断。ユーザーの指定はなし)。
- GitHub の Issues と Security Advisories は、外部の人の窓口として残す。

**実装 → TODO #264**

- CLAUDE.md、docs/claude の 01・06・07 章、スキル (ship・implement-todo)、reviewer エージェント、README、android/signing/README.md を直した。
- 手元の `origin` の push 先から GitHub を外した (手元の設定。ほかの clone には効かない)。
- 週次の予約の指示文を、調査と報告だけに変えた。
- ワークフロー (`.github/workflows/`) は変えていない。

**確認**

- `npm run check` は成功。文書だけの変更なので E2E と audit は省いた。
- セキュリティレビュー (reviewer): 高 1・中 2・低 6。すべて文書に反映した。
  - 高: ミラーの「Keep divergent refs」がオフだと、GitHub の `main` の強制上書きや、リリースのタグの削除が起きうる → 必ずオンにすると明記。GitLab の文書とソースからの判断で、実際のミラーでは試していない。
  - 中: 公開前の秘密情報の検査が弱くなる → プッシュ前の全コミットの確認を、文書だけの変更でも必須にした。
  - 中: ミラー用のトークンの危険 → 権限・期限・GitLab の `main` の保護を #266 と 06 章に書いた。
- push オプションでの MR の作成は、この MR (!176) でできた。
- 確かめていないこと: GitLab Runner の有無、ミラーの設定 (#266)、クラウドのセッションから GitLab に届かないこと (LAN 内のアドレスからの判断)。
