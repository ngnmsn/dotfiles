#!/bin/bash
# Claude Code status line
# Line 1: directory / git branch / changes / ahead-behind / PR / worktree
# Line 2: model / effort / context bar / 5h & 7d rate limits / vim / agent

export LC_NUMERIC=C
input=$(cat)

if ! command -v jq >/dev/null 2>&1; then
  echo "statusline: jq is required (brew install jq)"
  exit 0
fi

eval "$(printf '%s' "$input" | jq -r '
  @sh "model=\(.model.display_name // "")",
  @sh "cwd=\(.workspace.current_dir // .cwd // "")",
  @sh "ctx=\(.context_window.used_percentage // "")",
  @sh "ctx_size=\(.context_window.context_window_size // "")",
  @sh "five=\(.rate_limits.five_hour.used_percentage // "")",
  @sh "five_reset=\(.rate_limits.five_hour.resets_at // "")",
  @sh "week=\(.rate_limits.seven_day.used_percentage // "")",
  @sh "week_reset=\(.rate_limits.seven_day.resets_at // "")",
  @sh "effort=\(.effort.level // "")",
  @sh "vim=\(.vim.mode // "")",
  @sh "agent=\(.agent.name // "")",
  @sh "pr=\(.pr.number // "")",
  @sh "prkind=\(.pr.kind // "")",
  @sh "wt=\(.workspace.git_worktree // "")"
')"

# ---- colors ----
ESC=$'\033'
RST="${ESC}[0m"
BOLD="${ESC}[1m"
# ANSI 16-color palette so the status line follows the Ghostty theme
# (incl. light/dark switching). GRY = palette 7 for readable secondary text,
# TRACK = palette 8 (the dimmest gray) for the unfilled part of bars.
BLUE="${ESC}[34m"
CYAN="${ESC}[36m"
MAG="${ESC}[35m"
GRN="${ESC}[32m"
YEL="${ESC}[33m"
RED="${ESC}[31m"
GRY="${ESC}[37m"
TRACK="${ESC}[90m"
SEP="${GRY} │ ${RST}"

# ---- helpers ----
color_for() {
  if [ "$1" -ge 80 ]; then printf '%s' "$RED"
  elif [ "$1" -ge 50 ]; then printf '%s' "$YEL"
  else printf '%s' "$GRN"
  fi
}

# Line bar: ━━━━━━━━━━ — filled and track use the same glyph so they align
# vertically; only the color differs (filled = color, track = dim gray)
bar() {
  local pct=$1 w=${2:-10} color=${3:-} filled i fill="" track=""
  filled=$(( (pct * w + 50) / 100 ))
  [ "$filled" -gt "$w" ] && filled=$w
  [ "$filled" -lt 0 ] && filled=0
  for ((i = 0; i < filled; i++)); do fill+="━"; done
  for ((i = filled; i < w; i++)); do track+="━"; done
  printf '%s%s%s%s%s%s' "$color" "$fill" "$RST" "$TRACK" "$track" "$RST"
}

to_int() {
  if [ -n "$1" ]; then printf '%.0f' "$1"; else printf '0'; fi
}

fmt_tokens() {
  local n=$1
  if [ "$n" -ge 1000000 ]; then printf '%dM' $((n / 1000000))
  else printf '%dk' $((n / 1000))
  fi
}

fmt_remaining() {
  local at=${1%.*} s d h m
  s=$((at - $(date +%s)))
  [ "$s" -le 0 ] && return
  d=$((s / 86400)); h=$(((s % 86400) / 3600)); m=$(((s % 3600) / 60))
  if [ "$d" -gt 0 ]; then printf '%dd%dh' "$d" "$h"
  elif [ "$h" -gt 0 ]; then printf '%dh%02dm' "$h" "$m"
  else printf '%dm' "$m"
  fi
}

# Absolute reset time: "HH:MM" if today, otherwise "M/D HH:MM"
fmt_reset() {
  local at=${1%.*} fmt="%H:%M"
  [ "$(date_at "$at" +%F)" != "$(date +%F)" ] && fmt="%-m/%-d %H:%M"
  date_at "$at" "+$fmt"
}

date_at() { # epoch format — BSD (macOS) first, GNU as fallback
  date -r "$1" "$2" 2>/dev/null || date -d "@$1" "$2" 2>/dev/null
}

limit_part() { # label pct [reset_epoch]
  local label=$1 p c rem="" at=""
  p=$(to_int "$2")
  c=$(color_for "$p")
  if [ -n "$3" ]; then rem=$(fmt_remaining "$3"); at=$(fmt_reset "$3"); fi
  printf '%s%s%s %s %s%d%%%s' "$GRY" "$label" "$RST" "$(bar "$p" 8 "$c")" "$c" "$p" "$RST"
  if [ -n "$at" ]; then printf ' %s〜%s%s' "$GRY" "$at" "$RST"; fi
  if [ -n "$rem" ]; then printf ' %s(%s)%s' "$GRY" "$rem" "$RST"; fi
}

# ---- line 1: location ----
case "$cwd" in
  "$HOME"*) dir="~${cwd#"$HOME"}" ;;
  *) dir="$cwd" ;;
esac
short=$(printf '%s' "$dir" | awk -F/ '{ if (NF > 3) printf "…/%s/%s", $(NF-1), $NF; else print $0 }')

line1="${BOLD}${BLUE}${short}${RST}"

branch=""
if [ -n "$cwd" ] && git -C "$cwd" --no-optional-locks rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  branch=$(git -C "$cwd" --no-optional-locks symbolic-ref --short HEAD 2>/dev/null \
    || git -C "$cwd" --no-optional-locks rev-parse --short HEAD 2>/dev/null)
fi

if [ -n "$branch" ]; then
  changes=$(git -C "$cwd" --no-optional-locks status --porcelain 2>/dev/null | wc -l | tr -d ' ')
  counts=$(git -C "$cwd" --no-optional-locks rev-list --left-right --count '@{u}...HEAD' 2>/dev/null)
  behind=${counts%%[[:space:]]*}
  ahead=${counts##*[[:space:]]}
  line1+=" ${MAG}⎇ ${branch}${RST}"
  if [ "${changes:-0}" -gt 0 ]; then line1+=" ${YEL}●${changes}${RST}"; fi
  if [ "${ahead:-0}" -gt 0 ]; then line1+=" ${GRN}↑${ahead}${RST}"; fi
  if [ "${behind:-0}" -gt 0 ]; then line1+=" ${RED}↓${behind}${RST}"; fi
fi

if [ -n "$wt" ]; then line1+="${SEP}${GRY}worktree ${wt}${RST}"; fi
if [ -n "$pr" ]; then
  if [ "$prkind" = "mr" ]; then line1+="${SEP}${CYAN}MR !${pr}${RST}"; else line1+="${SEP}${CYAN}PR #${pr}${RST}"; fi
fi

# ---- line 2: model / usage ----
parts=()

m="${BOLD}${CYAN}${model}${RST}"
if [ -n "$effort" ]; then m+=" ${GRY}${effort}${RST}"; fi
parts+=("$m")

if [ -n "$ctx" ]; then
  cp=$(to_int "$ctx")
  cc=$(color_for "$cp")
  c="${GRY}ctx${RST} $(bar "$cp" 10 "$cc") ${cc}${cp}%${RST}"
  if [ -n "$ctx_size" ]; then c+=" ${GRY}/ $(fmt_tokens "$ctx_size")${RST}"; fi
else
  c="${GRY}ctx${RST} $(bar 0 10) ${GRY}--${RST}"
fi
parts+=("$c")

if [ -n "$five" ]; then parts+=("$(limit_part 5h "$five" "$five_reset")"); fi
if [ -n "$week" ]; then parts+=("$(limit_part 7d "$week" "$week_reset")"); fi
if [ -n "$agent" ]; then parts+=("${MAG}agent ${agent}${RST}"); fi
if [ -n "$vim" ]; then parts+=("${YEL}${vim}${RST}"); fi

line2=""
for p in "${parts[@]}"; do
  if [ -n "$line2" ]; then line2+="$SEP"; fi
  line2+="$p"
done

printf '%s\n%s\n' "$line1" "$line2"
