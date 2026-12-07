#!/bin/sh

brew bundle --file ~/dotfiles/Brewfile

ln -sf ~/dotfiles/.gitconfig ~/.gitconfig
rm -rf ~/.config/fish
ln -sf ~/dotfiles/.config/fish ~/.config/fish
fish -c 'fisher update'
ln -sf ~/dotfiles/.config/starship.toml ~/.config/starship.toml
rm -rf ~/.config/nvim
ln -sf ~/dotfiles/.config/nvim ~/.config/nvim
rm -rf ~/.config/ghostty
ln -sf ~/dotfiles/.config/ghostty ~/.config/ghostty
mkdir -p ~/.config/herdr
ln -sf ~/dotfiles/.config/herdr/config.toml ~/.config/herdr/config.toml
mkdir -p ~/.claude
ln -sf ~/dotfiles/claude/settings.json ~/.claude/settings.json
ln -sf ~/dotfiles/claude/statusline-command.sh ~/.claude/statusline-command.sh
# herdr 再起動後に Claude Code の会話へ戻るためのフック (~/.claude/hooks に置かれ、settings.json にも登録される)
herdr integration install claude
mkdir -p ~/.claude/skills
for d in ~/dotfiles/claude/skills/*/; do
  name=$(basename "$d")
  rm -rf ~/.claude/skills/"$name"
  ln -s ~/dotfiles/claude/skills/"$name" ~/.claude/skills/"$name"
done