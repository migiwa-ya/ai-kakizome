#!/bin/bash
# 作る → 手元で点検 → 公開 → 公開先を点検
set -e
. "$(dirname "$0")/env.sh"; need KAKIZOME_URL
cd "$ROOT"
[ -z "$(git status --porcelain)" ] || { echo '記録していない変更があります。先に git で記録してください' >&2; exit 1; }
npm test
CI=1 scripts/cf.sh deploy
node scripts/wait-live.mjs "$KAKIZOME_URL"
CHECK="$KAKIZOME_URL" node test/all.mjs
