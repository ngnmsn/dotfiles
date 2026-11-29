#!/usr/bin/env bash
# video-crew: 依頼メモを役のペインに送る。/clear してから「このメモを読んで」と送る。
# usage: dispatch.sh <crew.json> <director|worker|reviewer> <request の絶対パス>
set -euo pipefail
CREW=${1:?crew.json}; ROLE=${2:?role}; REQ=${3:?request}
die(){ echo "ERROR: $*" >&2; exit 2; }

[ "${HERDR_ENV:-}" = 1 ] || die "herdr のペインの中ではない"
case "$ROLE" in director|worker|reviewer) ;; *) die "役は director|worker|reviewer のどれか: $ROLE";; esac
case "$REQ" in /*) ;; *) die "依頼メモは絶対パスで: $REQ";; esac
[ -f "$REQ" ] || die "依頼メモがない: $REQ"

PANE=$(jq -r --arg r "$ROLE" '.[$r] // empty' "$CREW"); [ -n "$PANE" ] || die "crew.json に $ROLE がない"
WS=$(jq -r '.workspace' "$CREW"); PRODUCER=$(jq -r '.producer' "$CREW")
[ "$PANE" != "${HERDR_PANE_ID:-}" ] || die "自分のペインには送らない: $PANE"
[ "$PANE" != "$PRODUCER" ] || die "producer のペインには送らない: $PANE"

info(){ herdr agent get "$PANE" 2>/dev/null | jq -r ".result.agent.$1 // empty"; }
[ "$(info workspace_id)" = "$WS" ] || die "$PANE は workspace $WS にない(herdr pane list で確かめ、crew.json を直す)"
[ "$(info agent)" = "claude" ] || die "$PANE で claude が動いていない"

st=$(info agent_status)
if [ "$st" = working ]; then
  echo "$ROLE($PANE) は作業中。終わるのを待つ…" >&2
  herdr agent wait "$PANE" --until idle --until done --until blocked --timeout 3600000 >/dev/null
  st=$(info agent_status)
fi
[ "$st" != blocked ] || { echo "PROMPT $ROLE($PANE) は確認待ちで止まっている。送らない"; exit 3; }

# /clear
herdr agent prompt "$PANE" "/clear" >/dev/null
for i in $(seq 1 30); do
  sleep 1
  st=$(info agent_status)
  [ "$st" = idle ] || [ "$st" = done ] && [ "$i" -ge 3 ] && break
done
[ "$st" = idle ] || [ "$st" = done ] || die "/clear のあと idle に戻らない(状態: $st)"

# 依頼
MSG="video-crew の依頼です。次のメモを読んで、書いてあるとおりに進めてください: $REQ"
if ! herdr agent prompt "$PANE" "$MSG" --wait --until working --until blocked --timeout 20000 >/dev/null 2>&1; then
  # すぐ終わった・状態が取れなかった場合もある。画面で確かめられるよう状態を出す
  echo "WARN: 作業が始まったのを確かめられなかった(状態: $(info agent_status))" >&2
fi
echo "SENT $ROLE($PANE) <- $REQ"
