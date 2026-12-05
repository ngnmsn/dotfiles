# theme-preview.sh / prompt-colors.sh から source する共通の関数 (macOS の bash 3.2 で動く書き方)

THEME_DIRS=("$HOME/.config/ghostty/themes" "/Applications/Ghostty.app/Contents/Resources/ghostty/themes")

E=$'\033'
ARROW=$'\xee\x82\xb0'     # U+E0B0 塗りの右向き三角
THIN=$'\xee\x82\xb1'      # U+E0B1 細い右向き三角
FOLDER=$'\xef\x81\xbc'    # U+F07C フォルダ
BRANCH=$'\xee\x82\xa0'    # U+E0A0 ブランチ
HOURGLASS=$'\xef\x89\x92' # U+F252 砂時計

# テーマ名からファイルのパスを返す (ユーザーのテーマを優先)
theme_file() {
  local d
  for d in "${THEME_DIRS[@]}"; do
    if [ -f "$d/$1" ]; then printf '%s' "$d/$1"; return 0; fi
  done
  return 1
}

# Ghostty で今使っているテーマ名 (light:/dark: 指定のときは dark 側)
current_theme() {
  local t
  t=$(ghostty +show-config 2>/dev/null | sed -n 's/^theme = //p' | head -1)
  case $t in
    *dark:*) t=${t##*dark:}; t=${t%%,*} ;;
  esac
  printf '%s' "${t:-TokyoNight}"
}

rgb() { local h=${1#\#}; printf '%d;%d;%d' 0x${h:0:2} 0x${h:2:2} 0x${h:4:2}; }

# テーマを読み込んで P[0..15] (16色) と BG (背景) に "r;g;b" を入れる。見つからなければ 1 を返す
load_theme() {
  local f i v
  f=$(theme_file "$1") || return 1
  BG=$(rgb "$(awk -F'=' '$1 ~ /^background/ { gsub(/ /, "", $2); print $2; exit }' "$f")")
  for i in 0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    v=$(awk -F'=' -v k="$i" '$1 ~ /^palette/ && $2 ~ /[0-9]/ && $2 + 0 == k { gsub(/ /, "", $3); print $3; exit }' "$f")
    P[$i]=$(rgb "$v")
  done
}

# 色の指定: 0〜15 は16色の番号、bg はテーマの背景色
#   ANSI の名前との対応: 0 black / 1 red / 2 green / 3 yellow / 4 blue / 5 purple / 6 cyan / 7 white / 8 bright-black
col() { if [ "$1" = bg ]; then printf '%s' "$BG"; else printf '%s' "${P[$1]}"; fi; }

# seg <背景> <文字色> <b(太字)|n> <テキスト>
seg() {
  local w=22
  [ "$3" = b ] && w=1
  printf '%s' "${E}[${w};38;2;$(col "$2");48;2;$(col "$1")m$4"
}
# arrow <左の色> <右の色>  … 塗りの三角でブロックをつなぐ
arrow() { printf '%s' "${E}[22;38;2;$(col "$1");48;2;$(col "$2")m${ARROW}"; }
# thin <線の色> <背景>  … 同じ色のブロックの中の区切り
thin() { printf '%s' "${E}[22;38;2;$(col "$1");48;2;$(col "$2")m${THIN}"; }
# 行の左右の余白 (テーマの背景色で塗る) と終わり
margin() { printf '%s' "${E}[48;2;${BG}m  "; }
endline() { printf '%s\n' "${E}[0m"; }
