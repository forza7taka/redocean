---
name: ship
description: redocean の変更を出荷する手順。npm run check、コミット、作業ブランチへのプッシュ、PR の作成・更新、マージ後のデプロイの見張りを行う。「PR作って」「プッシュして」「デプロイ見張って」で使う。
---

# 出荷

## 1. チェック

- `npm run check` が通ることを確認する。通らなければ直す。
  - 自動修正: `npx eslint --fix src`、`npx stylelint --fix "src/**/*.{css,vue}"`、`npx prettier --write .`
- `git status` で、意図しないファイルが入っていないか確認する。
  - 対象外: `e2e/out/`、`.env`、秘密情報

## 2. コミット

- **TODO 1 件ごとに 1 コミット**にする。1 行目の先頭に TODO 番号を書く (例: `#42 コードのシンタックスハイライト`)。
  - 複数の TODO の変更が混ざっていたら、ファイル単位 (必要なら `git add -p`) で分けてコミットする。
  - それぞれのコミットで `npm run check` が通ること。

- メッセージは日本語。
  - 1 行目に要約を書く。
  - 本文に箇条書きで変更点を書き、TODO 番号を入れる。
- セッションで指示された署名行 (Co-Authored-By など) があれば末尾に付ける。

## 3. プッシュ

- **TODO 1 件ごとにプッシュして PR を作る。ブランチは作業ブランチ 1 本だけ。**
  - 複数の TODO のコミットが手元にあるときは、最初の 1 件のコミットまでを `git push origin <コミット>:<作業ブランチ>` でプッシュする。
  - PR がマージされたら、`git fetch origin main && git merge origin/main` を作業ブランチで行い (force push しない)、次の 1 件をプッシュする。

- 作業ブランチ (セッションで指定されたもの) へ `git push -u origin <branch>`。
- 通信エラーは間隔を空けて最大 4 回まで再試行する。
- 拒否された場合は fetch してマージする。force push はしない。

## 4. PR

- 作るのは、ユーザーが PR を求めたとき、またはこのリポジトリの流れで毎回作っている場合。
- **1 つの PR に入れるのは TODO 1 件だけ。** 題名の先頭に TODO 番号を書く。前の PR がマージされるまで次の PR は作らない (同じブランチのため)。
- 本文
  - 「## 概要」と「## 確認」の 2 節にする。
  - issue を閉じる場合は `Closes #NN` を書く。
  - 末尾に、セッションで指示された署名を付ける。
- 同じ PR に作業を追加したら、本文も PATCH で更新する。
- `gh api repos/{owner}/{repo}/pulls` (REST) を使う。`gh pr` は使えない環境がある。

## 5. デプロイの見張り (頼まれたとき)

- マージ後、`static.yml` の実行を確認する。
  - `gh api repos/{owner}/{repo}/actions/runs?branch=main&per_page=5`
- build と deploy の両ジョブの成功を確認したら、公開サイト https://redocean.forza7.org/ の反映を確かめる。
- 失敗したらログを読んで原因を直し、議事録に残す。
