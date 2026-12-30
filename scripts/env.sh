# この PC だけの設定（local.env）を読む。local.env は git に入れない
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$ROOT/local.env" ] && { set -a; . "$ROOT/local.env"; set +a; }
need() { [ -n "${!1}" ] || { echo "$1 がありません。local.env.example を写して local.env を作ってください" >&2; exit 1; }; }
