#!/bin/bash
# このアプリ専用の Cloudflare 操作。ログイン情報は、ほかのアプリと別の場所に置く
# 使い方：scripts/cf.sh deploy ／ scripts/cf.sh tail
. "$(dirname "$0")/env.sh"
need KAKIZOME_CF_CONFIG; need KAKIZOME_CF_ACCOUNT; need WRANGLER
cd "$ROOT"
unset CLOUDFLARE_API_TOKEN CF_API_TOKEN
# アカウントを必ず指定する（同じログインで、別のアプリのアカウントも見えるため）
CLOUDFLARE_ACCOUNT_ID="$KAKIZOME_CF_ACCOUNT" XDG_CONFIG_HOME="$KAKIZOME_CF_CONFIG" WRANGLER_SEND_METRICS=false exec node "$WRANGLER" "$@"
