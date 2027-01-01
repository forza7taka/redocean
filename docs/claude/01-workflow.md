# 01 作業の流れ

## リポジトリの役割

| リモート | 場所 | 使い道 |
|---|---|---|
| `origin` | GitLab (LAN 内) | 元のリポジトリ。`main` へのプッシュも、作業ブランチ・MR・マージもすべてここ |
| `github` | GitHub `forza7taka/redocean` (公開) | `main` の同期先と、サイト公開 (`static.yml`) |

- `main` の同期は GitLab の push ミラー (保護ブランチだけ) で行う。GitHub の `main` に直接コミットしたり、GitHub で PR を作成・マージしたりしない (GitLab とずれて同期が止まる)。
  - ミラーは 2026-12-31 に「保護ブランチだけ」にした (#266)。反映は数分遅れることがある。
  - ミラーが止まっているときは、ユーザーに確かめてから `git fetch origin main && git push github origin/main:main` で送る。force push はしない。
  - ミラーは「Keep divergent refs」を必ずオンにする。オフだと、ずれた GitHub の `main` を強制で上書きし、GitHub にだけあるリリースのタグを消すおそれがある。オンなら、ずれたときに同期が止まる。
- `github` へ手で送ってよいのは `origin/main:main` だけ。`--all`・`--mirror`・`--tags` は使わない。
- GitLab の IP アドレス・ホスト名・MR の URL は、コミットメッセージ・議事録など公開されるものに書かない (MR は `!番号` で書く)。
- `origin` の push 先に GitHub を足さない (レビュー前の作業ブランチが公開されるため)。
- Claude が GitHub を操作するのは iOS のときだけ (ユーザー 2026-12-31。CLAUDE.md)。下のほかのものは、自動で動くか、ユーザーが動かす。
- GitHub に例外として残すもの
  - `android.yml`: Android のビルド・署名・リリースの予備。手動 (workflow_dispatch) だけで動かす。ふだんの Android のビルドは GitLab で行う (#267)。
  - `ios.yml`・`ios-appstore.yml`: iOS 版の TestFlight・App Store への提出。macOS が要るため GitHub で動かす (#270)。
  - `security.yml`・`e2e.yml`: GitLab CI に移すまで (#265)。
  - Issues と Security Advisories: 外部の人の報告の窓口 (GitLab には外から届かない)。
  - Dependabot: 知らせとして使う。PR は GitHub でマージせず、変更を手元に取り込んで GitLab の `main` へ送る。外部の人の PR も同じ (中身をレビューしてから取り込む)。
- クラウドのセッションからは GitLab に届かない。実装と出荷は、GitLab に届く環境で行う。

## 全体

1. **TODO を確認・追加する** (`docs/todo.md`)
   - 状態は `[ ]` 未着手 / `[~]` 作業中 / `[x]` 完了 / `[-]` 見送り。
   - 番号は通し番号で、完了・見送りでも振り直さない。
   - 一部だけ実装した場合は、残りを新しい番号に分けて「#NN から分離」と書く。
   - 要望から作った TODO には出典 (issue 番号・👍 数)、他クライアントの状況、実装メモ、制約を書く。
2. **仕様を確かめる**
   - Bluesky の lexicon (`node_modules/@atproto/api` の型と `lexicons`) を読み、上限値や必須項目を確認する (03 章)。
3. **画面が変わるときは、作る前にイメージを見せて OK をもらう** ([docs/dev/harness.md](../dev/harness.md) の「2. 画面が変わるとき」)
   - 不具合の直しや文言だけの変更も対象。今の画面と変えたあとの画面を並べた画像を、ユーザーのこの画面に出し、選択肢で聞く。
   - OK が出るまで `src/` などの製品のコードは変えない。待つ間は、ほかの TODO を進めてよい。
   - OK が出たら、日付と決まった形を TODO に書く。
4. **実装する** (02〜06 章の決まりに従う)
   - 基本機能以外は、設定でオン / オフできるようにする (04 章)。
   - 文言は全 7 言語。
5. **確認する** (07 章)
   - `npm run check`
   - ユニットテストの追加
   - モック PDS の E2E: PC 1280px とスマートフォン 390px で、スクリーンショットを目で見る。
   - axe-core の違反 0 件
   - 画面が変わったときは、撮った画面を OK の画像と比べる。違うところがあれば、`main` に入れる前にもう一度聞く。
6. **記録する**
   - `docs/todo.md` を更新する。
   - 議事録を `docs/minutes/NN-題名.md` として新規作成し、索引の `docs/minutes/README.md` に 1 行足す。
   - 利用者に見える機能が変わったら、README の「主な機能」を更新する。
7. **出荷する**
   - コミット → GitLab の `main` へプッシュする。
   - そのあと、GitHub への同期とデプロイを見張る。

## 議事録の書き方

- ファイル: `docs/minutes/NN-英語の短い名前.md`
  - 先頭に `# 題名`、`- 日付:`、`- 議題番号:` を書く。
- 見出しは **要望 / 仕様の確認 (または検討) / 実装 / 確認** を基本とし、必要に応じて「見送り」「注意点」を足す。
- 判断の理由を残す。なぜその方式にしたか、なぜ見送ったか。
- 確認できなかったことも正直に書く。例: 実アカウントで未確認、公開 AppView が認証なしでは返さない。

## コミット・MR

- **ブランチはなるべく作らない** (ユーザー 2027-01-01)。手元の `main` でコミットし、検査・セキュリティレビュー・秘密情報の確認が済んだら `git push origin main` で送る。送るとすぐに公開サイトへ出るので、確認の途中のものは送らない。
  - ブランチと MR を作るのは、ユーザーに先に見てもらいたい変更や、途中の状態を残したいときだけ。マージは Claude が行ってよい (早送りで `main` へ送ると、GitLab は MR をマージ済みにする)。先に見てもらうための MR は、ユーザーの返事を待ってからマージする。マージの前にも、同じ検査・レビュー・確認を済ませる。自分が作ったブランチは、`main` に入ったことを確かめてから消す。
  - 提出のタグ・ストアの本番公開・iOS 以外の GitHub の操作は、毎回ユーザーに確かめる。
- MR を作るときは、複数の TODO をまとめてよい (コミットは TODO ごとに分ける)。ブランチは 1 本だけにする。
  - MR の題名・本文には、含まれる TODO 番号をすべて書く。
  - 開いている間に `main` が進んだら、作業ブランチに取り込む (`git merge origin/main`。force push はしない)。
  - 記録 (TODO・議事録・README) のコミットも同じ MR に含めてよい。
- **コミットは TODO 1 件ごとに分ける。** 1 行目の先頭に TODO 番号を書く (例: `#42 コードのシンタックスハイライト`)。
  - それぞれのコミットで `npm run check` が通ること。
  - 記録 (TODO・議事録・README) は、まとめて最後のコミットにしてよい。
- コミットメッセージは日本語。
  - 1 行目に要約を書く。
  - 本文に箇条書きで変更点を書き、関係する TODO 番号を入れる。
- MR の本文は「概要」「確認」の 2 節。
  - `Closes #NN` で閉じるのは GitLab の issue。GitHub の issue は URL で書き、同期のあとに GitHub で閉じる (閉じる前にユーザーに確かめる)。
  - 同じ MR に作業を追加したら、本文も更新する。
- `main` へ送る前に、手元で `npm run check`・`npm run e2e`・`node e2e/csp.cjs`・`npm run audit` を実行する (文書だけの変更は `npm run check` だけでよい)。
  - Android に関わる変更では、Robolectric のテストも実行する (07 章)。
  - **秘密情報の確認は、文書だけの変更でも省かない。** コミットしたあと、プッシュの前に `origin/main..HEAD` の全コミットを調べる (あとのコミットで消した値も履歴ごと公開されるため)。gitleaks があれば `gitleaks git --log-opts="origin/main..HEAD"`、なければ `git log -p origin/main..HEAD` を読む。
  - GitLab CI がまだなく (#265)、GitHub の CI は `main` に同期されたあとにしか動かないため。
- コミット前に `npm run check` を必ず通す。フック (`.githooks/pre-commit`) が自動で動かし、空きメモリが足りないときと、検査が通らないときは、コミットを止める。`--no-verify` で飛ばさない。
  - cherry-pick・rebase ではフックが動かない。取り込んだあとは、手で `npm run check` を通す。
  - 検査は作業ツリーに対して動く。`main` へ送る前の最後の検査は、`git status` が空の状態で行う。
  - Stylelint の空行ルールや、Prettier による改行で失敗しやすい。
  - Prettier がテンプレート内の複数文のハンドラを改行してビルドが壊れることがある。その場合は関数に切り出す。

## デプロイ

- 流れ: GitLab の `main` に入る → GitHub の `main` に同期 → `static.yml` → 公開サイト
- `.github/workflows/static.yml`
  - build ジョブ: lint → format:check → test → build → Pages 用 artifact の作成
  - deploy ジョブ: Pages へ公開
  - 文書 (docs/・*.md) だけの変更では動かない (#239)。そのときはデプロイの見張りも要らない。
- 見張るときは、GitLab と GitHub の `main` が同じコミットか、GitHub Actions の実行結果、公開サイト (https://redocean.forza7.org/) の順に確認する。
  - `security.yml`・`e2e.yml` も同期のあとに動くので、失敗していないか見る。`android.yml` は同期では動かない。
  - 公開サイトは、ビルドに含まれるバージョンや変更点で確かめる。
- 失敗したら原因を調べて直し、議事録に残す (例: 議事録 10・15)。

## ユーザーへの報告

- 日本語で、何をしたか・どう確認したか・確認できていないことを分けて書く。
- 外部への公開や削除など戻せない操作は、事前に確認する (検査とレビューが済んだ `main` へのプッシュは除く)。
