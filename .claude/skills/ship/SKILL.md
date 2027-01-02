---
name: ship
description: redocean の変更を出荷する手順。npm run check、コミット、GitLab の main へのプッシュ (必要なときだけ MR)、そのあとの GitHub への同期とデプロイの見張りを行う。「MR作って」「PR作って」「プッシュして」「デプロイ見張って」で使う。
---

# 出荷

元のリポジトリは GitLab (`origin`)。GitHub (`github`) では PR を作らない (docs/claude/01-workflow.md の「リポジトリの役割」)。

- 重いもの (`npm run check`・ビルド・E2E・撮影) は、`tools/heavy.py` で順番を待って始める (`docs/dev/harness.md` の表)。

## 1. チェック

- `npm run check` が通ることを確認する。通らなければ直す。コミットのときは、フックが自動で動かす (`--no-verify` で飛ばさない)。
  - 自動修正: `npx eslint --fix src`、`npx stylelint --fix "src/**/*.{css,vue}"`、`npx prettier --write .`
- 画面が変わった変更は、作ったあとの画面を OK の画像と比べ終えていること (docs/dev/harness.md)。
- `git status` で、意図しないファイルが入っていないか確認する。
  - 対象外: `e2e/out/`、`.env`、秘密情報
- `main` へ送る前に、`npm run e2e`・`node e2e/csp.cjs`・`npm run audit` も手元で通す (`scripts/e2e-all.sh` でまとめて動く。文書だけの変更では不要)。Android に関わる変更では Robolectric のテストも通す (docs/claude/07-testing.md)。送る前に動く CI がまだないため (#265)。

## 1.5 セキュリティ

- `main` へ送る前に、`reviewer` エージェントでセキュリティの観点のレビューを済ませていること (まだなら依頼する)。指摘 (高・中) は直す。
- **指摘 (高・中) を直す前に、コミット・プッシュしない。** `main` に入ると、すぐに公開されるため。
  - レビューの途中で作業ツリーを書き換えない (レビューが別の状態を読んでしまう)。コミットの分割は、指摘を直したあとに行う。
  - 低の指摘も、直すか、直さない理由を議事録に残す。
- 依存を変えたときは `npm run audit` が通ること。
- 議事録 (MR を作るときは「確認」欄にも) に、セキュリティレビューの結果 (指摘と対応) を書く。

## 2. コミット

- **TODO 1 件ごとに 1 コミット**にする。1 行目の先頭に TODO 番号を書く (例: `#42 コードのシンタックスハイライト`)。
  - 複数の TODO の変更が混ざっていたら、ファイル単位 (必要なら `git add -p`) で分けてコミットする。
  - それぞれのコミットで `npm run check` が通ること。

- メッセージは日本語。
  - 1 行目に要約を書く。
  - 本文に箇条書きで変更点を書き、TODO 番号を入れる。
- セッションで指示された署名行 (Co-Authored-By など) があれば末尾に付ける。

## 3. プッシュ

- **ブランチはなるべく作らない** (ユーザー 2027-01-01)。手元の `main` でコミットし、`git push origin main` で送る。プッシュ先は GitLab だけ。`git remote -v` で、`origin` の push 先に GitHub が入っていないか確かめる。
- **プッシュの前に、`origin/main..HEAD` の全コミットに秘密情報がないか調べる。文書だけの変更でも省かない。**
  - `git fetch origin main && node scripts/scan-push.mjs` を動かし、さらに `git log -p origin/main..HEAD` を読む (道具は形の決まったものしか見つけない)。gitleaks があれば、それも動かす。GitHub の gitleaks は、公開されたあとにしか動かない。
  - GitLab の IP アドレス・ホスト名・MR の URL も入れない (MR は `!番号` で書く)。
- `github` へ送ってよいのは `origin/main:main` だけ。`--all`・`--mirror`・`--tags` は使わない。
- 通信エラーは間隔を空けて最大 4 回まで再試行する。
- `main` が進んでいて拒否されたら、fetch して取り込み、検査をやり直してから送る。権限で拒否されたら、ほかの方法で送らず、ユーザーに伝える。force push はしない。

## 4. MR (GitLab)

- 作るのは、ユーザーが MR (PR) を求めたとき、先に見てもらいたい変更のとき、途中の状態を残したいときだけ。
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
- マージは Claude が行ってよい (早送りで `main` へ送ると、GitLab は MR をマージ済みにする)。先に見てもらうための MR は、ユーザーの返事を待ってからマージする。自分が作ったブランチは、`main` に入ったことを確かめてから消す。

## 5. 同期とデプロイの見張り

- `main` へ送ったら `scripts/watch-main.sh` を背景で動かす。下の確認 (同期・GitHub Actions・公開サイト) をまとめて行う。
- 手で見るときは、まず GitLab と GitHub の `main` が同じコミットか確かめる。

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
