# 構成と各ファイルの役割

## 層の構成
```
Ghostty            TERM=xterm-ghostty。テーマ・フォント・透過・カーソルのシェーダー・quick terminal
 └ herdr           ペイン管理。ペインの中では自分で TERM=xterm-256color, COLORTERM=truecolor を設定する
    └ fish         default_shell。Starship・zoxide・fzf.fish を読み込む
       ├ Starship  プロンプト
       ├ zoxide    `z` / `zi` でディレクトリ移動
       ├ fzf.fish  Ctrl+R 履歴、Ctrl+Alt+F ファイル、Ctrl+Alt+L git log、Ctrl+Alt+S git status
       └ CLI       eza (ls 系のエイリアス)・bat・fd・rg・delta (git の pager)・lazygit・btop・gh
nvim               tokyonight.nvim（vim.pack で管理）
Claude Code        statusline は claude/statusline-command.sh
```

Ghostty を直接開いたウィンドウと quick terminal では herdr を通らないので、`TERM=xterm-ghostty` のまま fish が動く。

## ファイルと反映方法

| repo 内のパス | リンク先 | 役割 | 変更の反映 |
|---|---|---|---|
| `.config/ghostty/config.ghostty` | `~/.config/ghostty/`（ディレクトリごと） | テーマ・フォント・透過・カーソル・キー | Ghostty で `cmd+shift+,`。`macos-titlebar-style` は新しいウィンドウから |
| `.config/ghostty/shaders/cursor_trail.glsl` | 同上 | カーソルの残像（先頭の `DURATION`・`OPACITY`・`MIN_JUMP` で調整） | `cmd+shift+,` |
| `.config/herdr/config.toml` | `~/.config/herdr/config.toml` | herdr のテーマ・キー・シェル | `herdr server reload-config`（`prefix+shift+r`）。コメントに「要サーバー再起動」とあるものは再起動 |
| `.config/fish/config.fish` | `~/.config/fish/`（ディレクトリごと） | エイリアス・PATH・環境変数・各ツールの初期化 | 新しいペインを開くか `sfish` |
| `.config/fish/fish_plugins` | 同上 | fisher で入れるプラグインの一覧（今は fzf.fish だけ） | `fisher update` |
| `.config/fish/conf.d/fish_frozen_*.fish` | 同上 | fish 4.3 の移行で作られた配色・キー設定（ANSI 名なのでテーマに追従） | 新しいペイン |
| `.config/starship.toml` | `~/.config/starship.toml` | プロンプト | 次のプロンプトから即時 |
| `.config/nvim/`（`init.lua`・`lua/*.lua`・`nvim-pack-lock.json`） | `~/.config/nvim/` | nvim の設定。プラグインはカラースキームだけ | nvim の再起動 |
| `.gitconfig` | `~/.gitconfig` | git のエイリアス（`a`・`df`・`find` は fzf、`open` は gh）と delta | 即時 |
| `claude/statusline-command.sh` | `~/.claude/statusline-command.sh` | Claude Code の statusline | 即時 |
| `claude/settings.json` | `~/.claude/settings.json` | Claude Code の設定 | Claude Code の再起動 |
| `claude/skills/*/` | `~/.claude/skills/*/` | スキル（このスキルも含む） | 次のセッション |
| `Brewfile` | — | 入れるツール・フォント・アプリの一覧 | `brew bundle --file ~/dotfiles/Brewfile` |
| `init.sh` | — | 新しい Mac でのセットアップ（brew bundle → リンク → fisher update） | — |

## repo に置かないもの
| もの | 場所 | 理由 |
|---|---|---|
| fisher のプラグイン本体 | `~/.local/share/fisher`（`config.fish` の `fisher_path`） | 自分で書いたものではないため。`fish_plugins` があれば `fisher update` で戻せる |
| `fish_variables` | `~/.config/fish/fish_variables`（`.gitignore` 済み） | マシンごとの状態が書かれるため |
| zoxide の履歴 | `~/.local/share/zoxide/` | マシンごとの状態 |
| nvim のプラグイン本体 | `~/.local/share/nvim/site/pack/core/opt/` | `nvim-pack-lock.json` からいつでも戻せる |

## 置き換えの経緯（古い名前が出てきたら）
| 旧 | 新 | メモ |
|---|---|---|
| bobthefish（fish のテーマ） | Starship | 区切りの三角の形は bobthefish に寄せている |
| jethrokuan/z | zoxide | コマンド名は同じ `z` |
| peco | fzf | git のエイリアスも fzf に置き換え済み |
| hub | gh | `git open` = `gh browse` |
| BSD の `ls` + `LSCOLORS` | eza | |
| tmux | herdr | tmux はアンインストール済み |
| iTerm2 | Ghostty | iTerm2 はアンインストール済み |

## 主なキー操作
- herdr の prefix は `ctrl+q`。ペイン分割は `prefix+.`（`split_horizontal`）と `prefix+/`（`split_vertical`）。
- Ghostty: `cmd+shift+,` 設定の読み直し、`ctrl+\`` quick terminal。
- fzf.fish の Ctrl+Alt 系は、Ghostty の `macos-option-as-alt = left` により **左** option で押す。
