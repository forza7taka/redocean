#!/bin/sh
# main へ送ったあと、GitHub への同期・GitHub Actions の結果・公開サイトを確かめる (見るだけで、何も変えない)。
# 使い方: scripts/watch-main.sh [待つ分数] (既定 25)
set -u
cd "$(dirname "$0")/.."
export GIT_SSH_COMMAND="ssh -o BatchMode=yes -o ConnectTimeout=8"
end=$(($(date +%s) + ${1:-25} * 60))
wait_or_stop() { [ "$(date +%s)" -lt "$end" ] || { echo "NG 時間切れ: $1"; exit 1; }; sleep 15; }
tip() { git ls-remote "$1" refs/heads/main 2>/dev/null | cut -f1; }

sha=$(git rev-parse HEAD)
[ "$(tip origin)" = "$sha" ] || { echo "NG GitLab の main が手元の HEAD と違います"; exit 1; }
until [ "$(tip github)" = "$sha" ]; do wait_or_stop "GitHub に同期されません (ミラーを確かめる。手で送るときはユーザーに確かめる)"; done
echo "OK 同期: $(git rev-parse --short HEAD)"

while :; do
  runs=$(gh api "repos/forza7taka/redocean/actions/runs?head_sha=$sha&per_page=100" | jq -r '.workflow_runs[] | [.name, .status, (.conclusion // "-")] | @tsv') || runs=
  # 2 つは main に入るたびに動く。どちらも現れて、全部が終わるまで待つ
  if echo "$runs" | grep -q '^Security	' && echo "$runs" | grep -q '^Check and E2E	' && ! echo "$runs" | cut -f2 | grep -qv '^completed$'; then break; fi
  wait_or_stop "GitHub Actions が終わりません"
done
echo "$runs"
if echo "$runs" | cut -f3 | grep -qvE '^(success|skipped|neutral)$'; then echo "NG 失敗した実行があります"; exit 1; fi
# 公開サイトの更新の時刻が、送ったコミットより後になるまで待つ (配信の側に古いものが残るため)
if echo "$runs" | grep -q '^Deploy static'; then
  committed=$(git show -s --format=%ct HEAD)
  until modified=$(curl -sI --max-time 20 https://redocean.forza7.org/ | tr -d '\r' | sed -n 's/^last-modified: //Ip') &&
    [ -n "$modified" ] && [ "$(date -d "$modified" +%s)" -gt "$committed" ]; do
    wait_or_stop "公開サイトが新しくなりません (更新: ${modified:-不明})"
  done
  echo "OK 公開サイト: 更新 $modified"
else
  echo "注意: サイトの公開は動いていません。文書 (docs/・*.md) 以外も変えたなら失敗として扱い、原因を調べる"
fi
