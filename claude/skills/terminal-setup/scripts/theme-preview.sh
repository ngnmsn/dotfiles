#!/bin/bash
# 今の Starship プロンプトの形と配色を、Ghostty のテーマごとの色で再現して並べる。
# トゥルーカラーで出力するので、Ghostty (herdr のペイン) の中で実行すると実際の見た目に近い。
#
# 使い方: theme-preview.sh ["テーマ名" ...]
#   引数なし: 今のテーマと主な候補を表示
#   テーマ名の一覧: ghostty +list-themes

. "$(dirname "$0")/_palette.sh"

if [ $# -eq 0 ]; then
  set -- "$(current_theme)" "Kanagawa Wave" "Rose Pine" "Nord" "Catppuccin Mocha" "Gruvbox Dark" "Carbonfox"
fi

echo
for t in "$@"; do
  if ! load_theme "$t"; then
    printf '%-20s (テーマが見つからない)\n\n' "$t"
    continue
  fi
  printf '%-20s ' "$t"
  margin
  # references/prompt.md の「配色」と同じ: ディレクトリ=青に黒 → git=灰に紫と黄 → 実行時間=黄
  seg 4 0 b " ${FOLDER} ~/dotfiles "
  arrow 4 8
  seg 8 5 b " ${BRANCH} main "
  seg 8 3 n "!2?9 "
  arrow 8 bg
  seg bg 3 n " ${HOURGLASS} 3s"
  seg bg 2 b "   ❯  "
  endline
  echo
done
