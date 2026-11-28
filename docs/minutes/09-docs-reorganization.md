# TODO と議事録の docs ディレクトリへの移動

- 日付: 2026-11-28
- 議題番号: 9

**依頼**
- TODO と議事録を `docs` ディレクトリに入れる。
- 議事録はディレクトリを分け、議題ごとにファイルを作る。

**決定事項**
- `docs/` はこれまでビルド成果物の出力先 (.gitignore 対象、GitHub Pages の公開元) だったため、
  ビルドの出力先を `dist/` に変更し、`docs/` をドキュメント用にする。
- 構成:
  - `docs/todo.md` — TODO (通し番号)
  - `docs/minutes/README.md` — 議事録の一覧
  - `docs/minutes/NN-<議題>.md` — 議題ごとの議事録 (NN は議題番号)
- 今後、新しい議題は次の番号でファイルを追加し、一覧に 1 行追記する。

**実施内容**
- `minutes.md` を議題ごとの 8 ファイルに分割し、`todo.md` を `docs/todo.md` に移動。
- Vite の `build.outDir` を `dist` に変更。GitHub Actions のアップロード対象、.gitignore、ESLint の除外設定、README を更新。
