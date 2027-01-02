#!/bin/sh
# main へ送る前の E2E と依存の検査。プレビューを起動し、終わったら止める。先に npm run build (コミットのフックでも作られる)。
# 使い方: scripts/e2e-all.sh [ほかの e2e のスクリプト ...] (例: scripts/e2e-all.sh e2e/deck.cjs)
set -u
cd "$(dirname "$0")/.."
# 共用の開発機では順番を待つ (docs/dev/harness.md)。HEAVY_HELD は、順番が来たあとに tools/heavy.py が付ける
if [ -z "${CI:-}" ] && [ -z "${HEAVY_HELD:-}" ] && [ "$(uname)" = Linux ]; then
  exec python3 tools/heavy.py --need 2800 --name "redocean E2E" --wait-max "${HEAVY_WAIT_MAX:-60}" -- timeout -k 30 "${HEAVY_TIMEOUT:-2400}" scripts/e2e-all.sh "$@"
fi
LOG=$(mktemp -d)
port=4173
[ -f dist/index.html ] || { echo "NG dist/ がありません。先に npm run build"; exit 1; }
newer=$(find src public index.html vite.config.ts csp.config.ts package.json package-lock.json patches -newer dist/index.html -type f 2>/dev/null | head -3)
[ -z "$newer" ] || { echo "NG dist/ が古いです。npm run build をやり直す: $newer"; exit 1; }
export BASE_URL="http://127.0.0.1:$port" # 環境に残った値で、別の所を調べないように
if curl -s -o /dev/null "http://127.0.0.1:$port/"; then echo "NG ポート $port は使用中です (別のプレビューを調べてしまうため止めます)"; exit 1; fi
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$port" --strictPort >"$LOG/preview" 2>&1 &
preview=$!
trap 'kill $preview 2>/dev/null; rm -rf "$LOG"' EXIT
trap 'exit 130' INT TERM HUP
i=0
until curl -s -o /dev/null "http://127.0.0.1:$port/"; do
  i=$((i + 1))
  [ $i -lt 30 ] || { echo "NG プレビューが起動しません"; cat "$LOG/preview"; exit 1; }
  sleep 1
done
alive() { kill -0 "$preview" 2>/dev/null || { echo "NG プレビューが止まっています (ほかがポート $port を使った可能性)"; cat "$LOG/preview"; exit 1; }; }
sleep 1
alive
failed=0
run() {
  if "$@" >"$LOG/out" 2>&1; then echo "OK $*"; else echo "NG $*"; tail -40 "$LOG/out"; failed=1; fi
}
run npm run -s audit
for s in e2e/smoke.cjs e2e/csp.cjs "$@"; do run node "$s"; done # E2E は 1 つずつ
alive
exit $failed
