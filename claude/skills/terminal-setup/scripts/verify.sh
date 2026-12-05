#!/bin/bash
# terminal-setup の環境が想定どおりかを確認する。読み取るだけで、何も変更しない。
# 使い方: bash verify.sh      (✗ が1つでもあれば終了コード 1)
#
# 見た目 (色・文字幅・三角のつながり・カーソルの残像) はここでは確かめられないので、
# ユーザーに実画面で確認してもらう。

DOT="$HOME/dotfiles"
FISH=/opt/homebrew/bin/fish
pass=0; fail=0; warn=0

ok()      { printf '  \033[32m✓\033[0m %s\n' "$1"; pass=$((pass + 1)); }
ng()      { printf '  \033[31m✗\033[0m %s\n' "$1"; fail=$((fail + 1)); }
note()    { printf '  \033[33m!\033[0m %s\n' "$1"; warn=$((warn + 1)); }
section() { printf '\n\033[1m%s\033[0m\n' "$1"; }

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# ---------------------------------------------------------------------------
section "コマンド"
for c in fish starship eza bat fd rg fzf zoxide delta lazygit btop gh herdr nvim jq ghostty; do
  if command -v "$c" >/dev/null 2>&1; then ok "$c"; else ng "$c がない (brew bundle --file $DOT/Brewfile)"; fi
done

# ---------------------------------------------------------------------------
section "リンク (init.sh で作るもの)"
short() { case $1 in "$HOME"*) printf '%s' "~${1#"$HOME"}" ;; *) printf '%s' "$1" ;; esac; }
check_link() { # <リンク> <リンク先>
  if [ -L "$1" ] && [ "$(readlink "$1")" = "$2" ]; then ok "$(short "$1")"
  else ng "$(short "$1") が $(short "$2") へのリンクになっていない (init.sh)"; fi
}
check_link "$HOME/.gitconfig"                    "$DOT/.gitconfig"
check_link "$HOME/.config/fish"                  "$DOT/.config/fish"
check_link "$HOME/.config/starship.toml"         "$DOT/.config/starship.toml"
check_link "$HOME/.config/nvim"                  "$DOT/.config/nvim"
check_link "$HOME/.config/ghostty"               "$DOT/.config/ghostty"
check_link "$HOME/.config/herdr/config.toml"     "$DOT/.config/herdr/config.toml"
check_link "$HOME/.claude/settings.json"         "$DOT/claude/settings.json"
check_link "$HOME/.claude/statusline-command.sh" "$DOT/claude/statusline-command.sh"
for d in "$DOT"/claude/skills/*/; do
  name=$(basename "$d")
  check_link "$HOME/.claude/skills/$name" "$DOT/claude/skills/$name"
done

# ---------------------------------------------------------------------------
section "Ghostty"
if ghostty +validate-config >"$TMP/ghostty.txt" 2>&1; then ok "設定ファイルにエラーがない"
else ng "設定ファイルにエラーがある: $(head -3 "$TMP/ghostty.txt" | tr '\n' ' ')"; fi
theme=$(ghostty +show-config 2>/dev/null | sed -n 's/^theme = //p' | head -1)
note "テーマ: ${theme:-(未設定)} — 反映には Ghostty で cmd+shift+, が要る"
ghostty +list-fonts 2>/dev/null >"$TMP/fonts.txt"
for font in "SauceCodePro Nerd Font Mono" "PlemolJP Console NF"; do
  if grep -q "^$font\$" "$TMP/fonts.txt"; then ok "フォント: $font"; else ng "フォントがない: $font (brew bundle)"; fi
done
if [ -f "$DOT/.config/ghostty/shaders/cursor_trail.glsl" ]; then ok "カーソルのシェーダーがある"
else ng "shaders/cursor_trail.glsl がない"; fi

# ---------------------------------------------------------------------------
section "fish"
# 親のシェルの環境を受け継がないよう、空の環境でログインシェルとして起動して調べる
env -i HOME="$HOME" USER="$USER" PATH=/usr/bin:/bin:/usr/sbin:/sbin TERM=xterm-ghostty \
  "$FISH" -l -i -c '
    echo "@@TERM=$TERM"
    functions -q _fzf_search_history; and echo "@@FZF=yes"
    functions z 2>/dev/null | string match -q "*zoxide*"; and echo "@@ZOXIDE=yes"
    functions fish_prompt 2>/dev/null | string match -q "*starship*"; and echo "@@STARSHIP=yes"
    functions -q __clear_stale_cmd_duration; and echo "@@DURATION_FIX=yes"
    echo "@@PATH_TOTAL="(count $PATH)
    echo "@@PATH_UNIQUE="(printf "%s\n" $PATH | sort -u | count)
    echo "@@GIT="(command -s git)
  ' >"$TMP/fish.txt" 2>&1 </dev/null
val() { grep -a -o "@@$1=[^[:cntrl:]]*" "$TMP/fish.txt" | head -1 | cut -d= -f2-; }

[ "$(val TERM)" = xterm-ghostty ] && ok "TERM を上書きしていない" || ng "TERM が $(val TERM) に上書きされている (config.fish)"
[ "$(val STARSHIP)" = yes ] && ok "プロンプトは Starship" || ng "fish_prompt が Starship になっていない"
[ "$(val ZOXIDE)" = yes ] && ok "z は zoxide" || ng "z が zoxide になっていない"
[ "$(val FZF)" = yes ] && ok "fzf.fish が入っている" || ng "fzf.fish がない (fish -c 'fisher update')"
[ "$(val DURATION_FIX)" = yes ] && ok "空の Enter で実行時間を消す処理がある" || ng "__clear_stale_cmd_duration がない (config.fish)"
if [ -n "$(val PATH_TOTAL)" ] && [ "$(val PATH_TOTAL)" = "$(val PATH_UNIQUE)" ]; then ok "PATH に重複がない"
else ng "PATH に重複がある ($(val PATH_TOTAL) 件中 $(val PATH_UNIQUE) 種類)"; fi
[ "$(val GIT)" = /opt/homebrew/bin/git ] && ok "git は Homebrew のもの" || note "git が $(val GIT) を指している"

t=$(/usr/bin/time -p "$FISH" -i -c exit 2>&1 >/dev/null </dev/null | awk '/^real/ { print $2 }')
if [ -n "$t" ] && awk -v t="$t" 'BEGIN { exit !(t < 0.3) }'; then ok "起動時間 ${t}s"
else note "起動時間 ${t:-?}s (0.3s 以上)"; fi

if git -C "$DOT" ls-files --error-unmatch .config/fish/fish_variables >/dev/null 2>&1; then
  ng "fish_variables が git の管理下にある (git rm --cached)"
else ok "fish_variables は git の管理外"; fi
if ls "$DOT"/.config/fish/functions/*.fish >/dev/null 2>&1; then
  note "repo の .config/fish/functions/ にファイルがある (fisher のプラグインが repo に入っていないか確認)"
fi

# ---------------------------------------------------------------------------
section "Starship"
if python3 -I -c 'import sys, tomllib; tomllib.load(open(sys.argv[1], "rb"))' "$DOT/.config/starship.toml" 2>"$TMP/toml.txt"; then
  ok "starship.toml は正しい TOML"
else ng "starship.toml を読めない: $(tail -1 "$TMP/toml.txt")"; fi
(cd "$DOT" && STARSHIP_LOG=warn starship prompt --terminal-width 100 --status 0 --cmd-duration 0 >/dev/null 2>"$TMP/starship.txt")
if grep -q -E 'WARN|ERROR' "$TMP/starship.txt"; then ng "starship が警告を出している: $(head -1 "$TMP/starship.txt")"
else ok "starship の警告なし"; fi
# git repo の中では git ブロックへの三角、外では custom.dir_end が出ること (U+E0B0 の個数で確認)
in_repo=$(cd "$DOT" && starship prompt --terminal-width 100 --status 0 --cmd-duration 0 | grep -o $'\xee\x82\xb0' | wc -l | tr -d ' ')
outside=$(cd / && starship prompt --terminal-width 100 --status 0 --cmd-duration 0 | grep -o $'\xee\x82\xb0' | wc -l | tr -d ' ')
[ "$in_repo" = 2 ] && [ "$outside" = 1 ] && ok "三角の数: repo の中 2 / 外 1" \
  || ng "三角の数が想定と違う: repo の中 $in_repo (想定 2) / 外 $outside (想定 1)"

# ---------------------------------------------------------------------------
section "git・gh"
[ "$(git config --global --get core.pager)" = delta ] && ok "git の pager は delta" || ng "core.pager が delta ではない"
git config --global --get alias.a | grep -q fzf && ok "git a は fzf を使う" || ng "git a が fzf を使っていない"
git config --global --get alias.open | grep -q 'gh browse' && ok "git open は gh browse" || ng "git open が gh browse ではない"
if gh auth status >/dev/null 2>&1; then ok "gh にログイン済み"; else note "gh にログインしていない (gh auth login)"; fi

# ---------------------------------------------------------------------------
section "nvim"
[ -f "$DOT/.config/nvim/nvim-pack-lock.json" ] && ok "nvim-pack-lock.json がある" || note "nvim-pack-lock.json がない (nvim を一度起動してコミット)"
[ -d "$HOME/.local/share/nvim/site/pack/core/opt/tokyonight.nvim" ] && ok "tokyonight.nvim が入っている" \
  || note "tokyonight.nvim が入っていない (nvim を一度起動する)"

# ---------------------------------------------------------------------------
section "Homebrew (Brewfile)"
# brew bundle check は「古いだけ」のものも同じ文言で出すので、実際に入っていないものだけを拾う
brew bundle check --file "$DOT/Brewfile" --verbose 2>/dev/null >"$TMP/brew.txt"
missing=""
while read -r kind name; do
  case $kind in
    Formula) brew list --formula "$name" >/dev/null 2>&1 || missing="$missing $name" ;;
    Cask)    brew list --cask "$name" >/dev/null 2>&1 || missing="$missing $name" ;;
  esac
done < <(sed -n -E 's/^→ (Formula|Cask) ([^ ]+) needs.*/\1 \2/p' "$TMP/brew.txt")
[ -z "$missing" ] && ok "Brewfile のものはすべて入っている (古いバージョンのものは除外して判定)" \
  || ng "入っていない:$missing (brew bundle --file $DOT/Brewfile)"

# ---------------------------------------------------------------------------
section "dotfiles の状態"
changes=$(git -C "$DOT" status --porcelain | wc -l | tr -d ' ')
[ "$changes" = 0 ] && ok "未コミットの変更なし" || note "未コミットの変更が $changes 件 (git -C ~/dotfiles status)"
if git -C "$DOT" rev-parse --verify -q origin/main >/dev/null; then
  ahead=$(git -C "$DOT" rev-list --count origin/main..HEAD)
  [ "$ahead" = 0 ] && ok "未 push のコミットなし" || note "未 push のコミットが $ahead 件"
  links=$(git -C "$DOT" log --format=%B origin/main..HEAD | grep -c '^Claude-Session:')
  [ "$links" = 0 ] && ok "未 push のコミットにセッションリンクなし" || ng "未 push のコミットに Claude-Session の行が $links 件ある (push 前に消す)"
fi

# ---------------------------------------------------------------------------
printf '\n結果: \033[32m✓ %d\033[0m  \033[31m✗ %d\033[0m  \033[33m! %d\033[0m\n' "$pass" "$fail" "$warn"
[ "$fail" -eq 0 ]
