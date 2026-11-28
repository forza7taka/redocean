# GitHub Pages のデプロイ失敗の修正

- 日付: 2026-11-28
- 議題番号: 10

**報告**
- PR #100 を main にマージ後、デプロイワークフローの `actions/deploy-pages@v4` が
  `No artifacts named "github-pages" were found for this workflow run` で失敗。

**調査結果** (Actions の実行 46114029119)
- lint / test / build / `upload-pages-artifact` までは成功し、アーティファクト `github-pages` (約 8.8MB) は存在する。
- アップロード完了 (05:52:58.48) の約 0.4 秒後に、同じジョブ内で deploy-pages がアーティファクトを検索して 0 件だった。
  同一ジョブ内でアップロード直後に参照したため、反映が間に合わなかったと判断。

**決定事項・実施内容**
- GitHub 公式のひな形と同じく、`build` ジョブと `deploy` ジョブ (`needs: build`) に分割した。
- デプロイ対象を `./dist` に変更した (議題 9 のビルド出力先変更に対応)。

**備考**
- この修正は main にマージ後のプッシュで有効になる。マージ前に公開したい場合は、
  失敗した実行の「Re-run jobs」でも成功する可能性が高い (アーティファクトは残っているため)。
- Node.js 20 で動くアクションの非推奨警告は Dependabot によるアクション更新で解消予定。

**結果**
- PR #107 を main にマージ (`171245b`)。デプロイ実行 46114680360 で `build` / `deploy` とも成功し、公開を確認。
