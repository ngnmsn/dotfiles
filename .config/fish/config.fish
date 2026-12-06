set fish_greeting ""

# fisher のプラグインは repo の外 (~/.local/share/fisher) に入れる
set -g fisher_path ~/.local/share/fisher
if not contains -- $fisher_path/functions $fish_function_path
    set fish_function_path $fish_function_path[1] $fisher_path/functions $fish_function_path[2..]
    set fish_complete_path $fish_complete_path[1] $fisher_path/completions $fish_complete_path[2..]
end
for file in $fisher_path/conf.d/*.fish
    source $file
end

# abbr: スペースか Enter で中身のコマンドに展開される (alias は関数になり展開されない)
abbr -a ls "eza --icons --group-directories-first"
abbr -a la "eza -a --icons --group-directories-first"
abbr -a ll "eza -l --git --icons --group-directories-first"
abbr -a lla "eza -la --git --icons --group-directories-first"
abbr -a lt "eza --tree --level=2 --icons --group-directories-first"
abbr -a g git
abbr -a cdd "cd ~/Documents/develop"
abbr -a vi "nvim"
abbr -a vifish "nvim ~/.config/fish/config.fish"
abbr -a sfish "source ~/.config/fish/config.fish"
abbr -a bud "brew update && brew upgrade -y && brew upgrade --cask --greedy -y && brew cleanup --prune=all"

# Path (fish_add_path は重複を追加しないので再読込しても PATH が膨らまない)
/opt/homebrew/bin/brew shellenv fish | source
set -gx JAVA_HOME (/usr/libexec/java_home -v 21)
fish_add_path -g -m $JAVA_HOME/bin

# Node
nodenv init - fish | source

# nodenv init や親シェルから受け継いだ PATH の重複を、順序を保って取り除く
set -l uniq_path
for p in $PATH
    contains -- $p $uniq_path; or set -a uniq_path $p
end
set -gx PATH $uniq_path

# set -x PATH $HOME/.nodebrew/current/bin $PATH
# set -x PYENV_ROOT $HOME/.pyenv
# set -x PATH  $PYENV_ROOT/bin $PATH
# pyenv init - | source

# pnpm
set -gx PNPM_HOME "/Users/ngnmsn/Library/pnpm"
if not string match -q -- $PNPM_HOME $PATH
  set -gx PATH "$PNPM_HOME" $PATH
end
# pnpm end

# 配色はターミナルの16色を参照させ、Ghostty のテーマに追従させる
set -gx BAT_THEME ansi
set -gx FZF_DEFAULT_OPTS "--cycle --layout=reverse --border=rounded --height=90% --preview-window=wrap --marker=* --color=16"

if status is-interactive
    starship init fish | source
    zoxide init fish | source

    # 何も入力せずに Enter を押すと fish は CMD_DURATION を更新しないため、
    # 前回の実行時間がプロンプトに出続ける。コマンドを実行しなかったときは 0 に戻す
    # (fish_postexec は空のコマンドでは発生しない)
    function __mark_command_executed --on-event fish_postexec
        set -g __command_executed 1
    end
    function __clear_stale_cmd_duration --on-event fish_prompt
        set -q __command_executed; or set -g CMD_DURATION 0
        set -e __command_executed
    end
end
