#!/bin/bash
# AI に実際に書かせて試す：scripts/try-ai.sh 名前 claude|codex "頼む文"
# つなぐ先は URL（省くと手元）、モデルは MODEL で指定する。結果は work/ai/名前/ に残る
. "$(dirname "$0")/env.sh"
[ $# -ge 3 ] || { sed -n 2,3p "$0"; exit 1; }
URL="${URL:-http://localhost:8790}"; need MODEL
mkdir -p "$ROOT/work/ai/$1"; cd "$ROOT/work/ai/$1"
if [ "$2" = claude ]; then
  timeout 580 claude -p "$3" --model "$MODEL" --strict-mcp-config --mcp-config "{\"mcpServers\":{\"kakizome\":{\"type\":\"http\",\"url\":\"$URL/mcp\"}}}" --tools "" --allowedTools "mcp__kakizome__*" --output-format json < /dev/null > out.json 2> err.txt
  echo "終わり $?"; node -p "JSON.parse(require('fs').readFileSync('out.json','utf8')).result"
else
  timeout 580 codex exec --skip-git-repo-check -m "$MODEL" -c model_reasoning_effort=medium -c "mcp_servers.kakizome.url=\"$URL/mcp\"" -c 'mcp_servers.kakizome.default_tools_approval_mode="approve"' -o last.txt "$3" < /dev/null > out.txt 2> err.txt
  echo "終わり $?"; cat last.txt
fi
