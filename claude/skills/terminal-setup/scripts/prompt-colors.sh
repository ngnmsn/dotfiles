#!/bin/bash
# Starship プロンプトのブロックの配色案を並べて比較する。
# トゥルーカラーで出力するので、Ghostty (herdr のペイン) の中で実行すると実際の見た目に近い。
#
# 使い方: prompt-colors.sh ["テーマ名" ...]   (引数なし: 今のテーマ)
# 案を足すときは option() と label() に case を追加し、OPTIONS に名前を足す。

. "$(dirname "$0")/_palette.sh"

[ $# -eq 0 ] && set -- "$(current_theme)"

OPTIONS="now purple green gray"

label() {
  case $1 in
    now)    printf '今の配色  青 → 灰(色付き文字)' ;;
    purple) printf '旧        青 → 紫          ' ;;
    green)  printf 'bobthefish風 灰 → 緑       ' ;;
    gray)   printf 'ミニマル  灰 → 灰          ' ;;
  esac
}

option() {
  case $1 in
    now)
      seg 4 0 b " ${FOLDER} ~/dotfiles "; arrow 4 8
      seg 8 5 b " ${BRANCH} main "; seg 8 3 n "!2?9 "; arrow 8 bg ;;
    purple)
      seg 4 0 b " ${FOLDER} ~/dotfiles "; arrow 4 5
      seg 5 0 b " ${BRANCH} main "; seg 5 0 n "!2?9 "; arrow 5 bg ;;
    green)
      seg 8 15 b " ${FOLDER} ~/dotfiles "; arrow 8 2
      seg 2 0 b " ${BRANCH} main "; seg 2 0 n "!2?9 "; arrow 2 bg ;;
    gray)
      seg 8 4 b " ${FOLDER} ~/dotfiles "; thin 7 8
      seg 8 5 b " ${BRANCH} main "; seg 8 3 n "!2?9 "; arrow 8 bg ;;
  esac
}

for t in "$@"; do
  if ! load_theme "$t"; then
    printf '\n%s: テーマが見つからない\n' "$t"
    continue
  fi
  printf '\n== %s\n' "$t"
  for o in $OPTIONS; do
    printf '%s  ' "$(label "$o")"
    margin
    option "$o"
    seg bg 2 b "  ❯  "
    endline
  done
done
echo
