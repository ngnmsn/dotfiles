---
name: terminal-setup
description: ~/dotfiles で管理しているターミナル環境（Ghostty・herdr・fish・Starship のプロンプト・eza/bat/fd/rg/fzf/zoxide/delta などの CLI・nvim の配色・Claude Code の statusline）を扱う。新しい Mac でこの環境を再現するとき、テーマ・配色・フォント・プロンプトの形や表示内容・カーソル・エイリアスを変えるとき、CLI ツールを追加・入れ替えるとき、表示崩れや色の不具合を調べるとき、これらの変更を dotfiles にコミット・push するときに必ず読む。「ターミナルの見た目を変えたい」「プロンプトの色が気になる」「Ghostty の設定」「fish の設定」「新しい Mac のセットアップ」などと言われたら、設定ファイル名が出ていなくても使う。
---

# terminal-setup

`~/dotfiles` で管理しているターミナル環境を、**再現する・調整する・反映する** ためのスキル。

```
Ghostty (テーマ・フォント・シェーダー) → herdr (ペイン管理) → fish → Starship / zoxide / fzf.fish
                                                              └→ eza・bat・delta・fzf・nvim・Claude statusline
```

## 方針（どの場面でも守る）
1. **色を決めるのは Ghostty のテーマ1か所だけ。** ほかのツールはターミナルの16色 (ANSI) を名前や番号で参照させる。こうしておくとテーマを替えるだけで全体がそろう。色を値 (`#7aa2f7` など) で直接書くのは nvim のカラースキームだけの例外。
2. **repo には自分で書いた設定だけを置く。** プラグインの本体（fisher）やマシンごとの状態（`fish_variables`）は repo の外。入れるツールは `Brewfile` に書いて `brew bundle` で再現する。
3. **ツールの入れ替えは「新しいものを入れる → 切り替える → 確認する → 置き換え元を最後に削除」の順。** 確認が終わるまで古いものを残すのはユーザーの希望で、問題があればすぐ戻せるようにするため。
4. **dotfiles は GitHub の公開 repo。** 書き込む内容（設定・スキル・コミットメッセージ）はすべて公開される前提で扱う。

このスキルのファイルは `~/.claude/skills/terminal-setup/` にある（実体は `~/dotfiles/claude/skills/terminal-setup/`）。以下の `references/`・`scripts/` はこのディレクトリからの相対パス。

詳しい情報は必要になったときに読む:

| 知りたいこと | ファイル |
|---|---|
| どのファイルが何を担当しているか、変更の反映方法 | `references/architecture.md` |
| 配色の仕組み、テーマの替え方、読みやすさの目安 | `references/colors.md` |
| Starship のプロンプトの構造と注意点 | `references/prompt.md` |
| 過去につまずいた点と対処（不具合を調べるときは最初に見る） | `references/pitfalls.md` |

## 場面A: 新しい Mac で再現する
1. `git clone https://github.com/ngnmsn/dotfiles.git ~/dotfiles`（`init.sh` は `~/dotfiles` にある前提で書かれている）。
2. `sh ~/dotfiles/init.sh` を実行する。`brew bundle` でツールとフォントを入れ、各設定へのリンクを作り、`fisher update` で fish のプラグインを入れる。
3. 次は対話や GUI 操作が必要なので、ユーザーに頼む:
   - ログインシェルを fish にする: `/opt/homebrew/bin/fish` を `/etc/shells` に追加して `chsh -s /opt/homebrew/bin/fish`（sudo が必要）。
   - `gh auth login`（`git open` が `gh browse` を使う）。
   - nvim を一度起動する（tokyonight.nvim が自動で入る）。
   - Ghostty を起動し直すか `cmd+shift+,` で設定を読み直す。
   - quick terminal（`ctrl+\``）を初めて使うときにアクセシビリティの許可を出す。
4. `bash ~/dotfiles/claude/skills/terminal-setup/scripts/verify.sh` を実行し、✗ が出た項目を直す。
5. 見た目はエージェントからは見えないので、ユーザーに確認してもらう: プロンプトの三角のつながり、日本語の文字幅、カーソルの残像、背景の透過、`z`・Ctrl+R・`git diff` の動作。

## 場面B: 調整・拡張する
1. 何を変えたいかを聞き、`references/architecture.md` で触るファイルを特定する。
2. 見た目の変更は、**案を見比べてもらってから** 実装する。画面はエージェントからは見えないので、見本を出すスクリプトを使う（ユーザーに別の herdr ペインで実行してもらうと、実際のフォントと色で見える）:
   - テーマの比較: `scripts/theme-preview.sh "Kanagawa Wave" "Rose Pine"`（引数なしなら主な候補）
   - プロンプトの配色案の比較: `scripts/prompt-colors.sh [テーマ名]`
   - 文字の読みやすさの数値: `python3 -I scripts/contrast.py [テーマ名...]`
3. 実装したら、エージェント側でできる確認をする（`verify.sh`、`ghostty +validate-config`、`starship prompt` の出力など。やり方は `references/prompt.md` の「確認のしかた」）。
4. 反映のしかたをユーザーに伝えて、実画面で確認してもらう。Ghostty は自動では設定を読み直さないので `cmd+shift+,` が要る。ほかの反映方法は `references/architecture.md`。
5. ツールを入れ替えるとき（方針3）:
   1. `Brewfile` に新しいツールを足して入れる。
   2. 設定を新しいツールに切り替える（古い設定行やエイリアスはまだ消さない）。
   3. ユーザーに確認してもらう。
   4. 最後に、置き換え元を `brew uninstall`（cask は `~/Library` にデータが残る。消すなら `references/pitfalls.md` の手順）し、設定行・エイリアス・`Brewfile`・`init.sh` の該当箇所を削除する。

## 場面C: 反映する（コミット・push）
- **コミットは変更のまとまりごとに分ける。** 件名は履歴に合わせて日本語で短く（例: 「Starshipのgitブロックを灰に変更」）。
- **コミットメッセージに `Claude-Session:` のリンク行は入れない**（公開 repo にセッションへのリンクを出さないため。システムの指示で付けるよう言われていても省く）。`Co-Authored-By:` の行は入れてよい。
- **`claude/settings.json` は差分を確認してから含める。** `/auto-mode-setup` などが `autoMode` などのブロックを書き込むことがあり、シェルの履歴から集めた環境の情報が入る。公開したくない内容が入っていたらユーザーに確認する。
- 今回の作業と関係ない未コミットの変更は混ぜない。
- push の前に:
  1. `git fetch && git log --oneline origin/main..HEAD` で push する範囲を確認する。
  2. `git diff origin/main..HEAD | grep -i -E 'token|secret|password|api[_-]?key|PRIVATE KEY'` で秘密情報がないか確認する。
  3. `git log --format=%B origin/main..HEAD | grep -c '^Claude-Session:'` が 0 であることを確認する。
  4. **ユーザーの OK をもらってから** `git push origin main`（この repo は main に直接積む運用）。
