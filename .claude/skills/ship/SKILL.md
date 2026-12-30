---
name: ship
description: redocean の変更を出荷する手順。npm run check、コミット、GitLab の作業ブランチへのプッシュ、MR (マージリクエスト) の作成・更新、マージ後の GitHub への同期とデプロイの見張りを行う。「MR作って」「PR作って」「プッシュして」「デプロイ見張って」で使う。
---

# 出荷

元のリポジトリは GitLab (`origin`)。GitHub (`github`) では PR を作らない (docs/claude/01-workflow.md の「リポジトリの役割」)。

## 1. チェック

- `npm run check` が通ることを確認する。通らなければ直す。
  - 自動修正: `npx eslint --fix src`、`npx stylelint --fix "src/**/*.{css,vue}"`、`npx prettier --write .`
- `git status` で、意図しないファイルが入っていないか確認する。
  - 対象外: `e2e/out/`、`.env`、秘密情報
- MR を出す前に、`npm run e2e`・`node e2e/csp.cjs`・`npm run audit` も手元で通す (文書だけの変更では不要)。Android に関わる変更では Robolectric のテストも通す (docs/claude/07-testing.md)。MR の時点で動く CI がまだないため (#265)。

## 1.5 セキュリティ

- MR を出す前に、`reviewer` エージェントでセキュリティの観点のレビューを済ませていること (まだなら依頼する)。指摘 (高・中) は直す。
- **指摘 (高・中) を直す前に、コミット・プッシュしない。** 開いている MR があると、プッシュがそのまま MR に加わるため。
  - レビューの途中で作業ツリーを書き換えない (レビューが別の状態を読んでしまう)。コミットの分割は、指摘を直したあとに行う。
  - 低の指摘も、直すか、直さない理由を議事録に残す。
- 依存を変えたときは `npm run audit` が通ること。
- MR の「確認」欄に、セキュリティレビューの結果 (指摘と対応) を書く。

## 2. コミット

- **TODO 1 件ごとに 1 コミット**にする。1 行目の先頭に TODO 番号を書く (例: `#42 コードのシンタックスハイライト`)。
  - 複数の TODO の変更が混ざっていたら、ファイル単位 (必要なら `git add -p`) で分けてコミットする。
  - それぞれのコミットで `npm run check` が通ること。

- メッセージは日本語。
  - 1 行目に要約を書く。
  - 本文に箇条書きで変更点を書き、TODO 番号を入れる。
- セッションで指示された署名行 (Co-Authored-By など) があれば末尾に付ける。

## 3. プッシュ

- **MR は複数の TODO をまとめてよい** (コミットは TODO ごと)。ブランチは作業ブランチ 1 本だけ。
  - MR がマージされたら、`git fetch origin main && git merge origin/main` を作業ブランチで行う (force push しない)。

- 作業ブランチ (セッションで指定されたもの) へ `git push -u origin <branch>`。プッシュ先は GitLab だけ。`git remote -v` で、`origin` の push 先に GitHub が入っていないか確かめる。
- **プッシュの前に、`origin/main..HEAD` の全コミットに秘密情報がないか調べる。文書だけの変更でも省かない。**
  - gitleaks があれば `gitleaks git --log-opts="origin/main..HEAD"`、なければ `git log -p origin/main..HEAD` を読む。GitHub の gitleaks は、公開されたあとにしか動かない。
  - GitLab の IP アドレス・ホスト名・MR の URL も入れない (MR は `!番号` で書く)。
- `github` へ送ってよいのは `origin/main:main` だけ。`--all`・`--mirror`・`--tags` は使わない。
- 通信エラーは間隔を空けて最大 4 回まで再試行する。
- 拒否された場合は fetch してマージする。force push はしない。

## 4. MR (GitLab)

- 作るのは、ユーザーが MR (PR) を求めたとき、またはこのリポジトリの流れで毎回作っている場合。
- 題名・本文に、含まれる TODO 番号をすべて書く。開いている MR があるあいだは、同じブランチへのプッシュはその MR に加わる (同じブランチのため)。
- 本文
  - 「## 概要」と「## 確認」の 2 節にする。
  - `Closes #NN` で閉じるのは GitLab の issue。GitHub の issue は URL で書く。
  - 末尾に、セッションで指示された署名を付ける。
- `glab` や API トークンがなくても、SSH の push オプションで作れる。MR の URL はプッシュの出力に出る。

  ```sh
  git push -u origin <branch> -o merge_request.create \
    -o merge_request.target=main -o merge_request.title="#NN 題名"
  ```

  - push オプションの値に改行は入れられない。本文はユーザーに渡して、GitLab の画面で貼ってもらう。
- 同じ MR に作業を追加したら、本文の更新分も同じように渡す。
- マージはユーザーが行う。

## 5. 同期とデプロイの見張り (頼まれたとき)

- マージ後、GitLab と GitHub の `main` が同じコミットか確かめる。

  ```sh
  git ls-remote origin refs/heads/main
  git ls-remote github refs/heads/main
  ```

  - 違うままなら、ミラーが止まっているか未設定 (#266)。ユーザーに確かめてから `git fetch origin main && git push github origin/main:main` で送る。拒否されても force push はしない。
- 同じになったら、GitHub Actions の実行を確認する (`static.yml` のほか、`security.yml`・`e2e.yml` の失敗も見る)。
  - `gh api "repos/forza7taka/redocean/actions/runs?head_sha=<main の SHA>"`
  - 文書だけの変更では `static.yml` は動かない。`android.yml` は手動だけの予備で、同期では動かない。
- build と deploy の両ジョブの成功を確認したら、公開サイト https://redocean.forza7.org/ の反映を確かめる。
- 失敗したらログを読んで原因を直し、議事録に残す。
