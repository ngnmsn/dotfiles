set fish_greeting ""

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
alias ls "ls -p -G"
alias la "ls -A"
alias ll "ls -l"
alias lla "ll -A"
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
