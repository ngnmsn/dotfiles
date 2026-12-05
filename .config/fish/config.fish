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

# theme
set -g theme_powerline_fonts no
set -g theme_nerd_fonts yes
set -g theme_display_user yes
set -g theme_display_hostname yes
set -g theme_color_scheme terminal-dark
set -g theme_show_exit_status yes
set -g theme_display_git_default_branch yes
set -g fish_prompt_pwd_dir_length 1
set -g theme_hide_hostname no
set -g theme_hostname always
set -g theme_display_date yes
set -g theme_date_format "+%Y/%m/%d %H:%M:%S"

# aliases
alias ls "eza --icons --group-directories-first"
alias la "eza -a --icons --group-directories-first"
alias ll "eza -l --git --icons --group-directories-first"
alias lla "eza -la --git --icons --group-directories-first"
alias lt "eza --tree --level=2 --icons --group-directories-first"
alias g git
alias t "tmux"
alias tk "tmux kill-server"
alias cdd "cd ~/Documents/develop"
alias vi "nvim"
alias vifish "nvim ~/.config/fish/config.fish"
alias sfish "source ~/.config/fish/config.fish"
alias bud "brew update && brew upgrade && brew upgrade --cask --greedy && brew cleanup --prune=all"

#Color
export LSCOLORS=hxfxcxdxbxegedabagacad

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
end
