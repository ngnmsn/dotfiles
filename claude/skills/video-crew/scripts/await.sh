#!/usr/bin/env bash
# video-crew: 役のエージェントが終わるのを待ち、結果ファイルの STATUS を見る。
# usage: await.sh <crew.json> <role> <result の絶対パス> [timeout 秒(既定 7200)]
# 最後の行: DONE | BLOCKED <理由> | PROMPT | NO_RESULT | TIMEOUT
set -uo pipefail
CREW=${1:?crew.json}; ROLE=${2:?role}; RES=${3:?result}; TO=${4:-7200}
PANE=$(jq -r --arg r "$ROLE" '.[$r] // empty' "$CREW")
[ -n "$PANE" ] || { echo "ERROR: crew.json に $ROLE がない"; exit 2; }
status_line(){ [ -f "$RES" ] && grep -E '^STATUS: (DONE|BLOCKED)' "$RES" | tail -1; }
idle_since=0; t=0
while [ "$t" -lt "$TO" ]; do
  s=$(status_line || true)
  if [ -n "$s" ]; then
    st=$(herdr agent get "$PANE" 2>/dev/null | jq -r '.result.agent.agent_status')
    # 書き終わってから止まるまで少し待つ
    if [ "$st" != working ] || [ "$t" -gt "$TO" ]; then echo "${s#STATUS: }"; exit 0; fi
  fi
  st=$(herdr agent get "$PANE" 2>/dev/null | jq -r '.result.agent.agent_status')
  case "$st" in
    blocked) echo "PROMPT"; exit 0;;
    idle|done) idle_since=$((idle_since+5)); [ "$idle_since" -ge 30 ] && { echo "NO_RESULT"; exit 0; };;
    *) idle_since=0;;
  esac
  sleep 5; t=$((t+5))
done
echo "TIMEOUT"
