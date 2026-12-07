# つまずいた点と対処

不具合を調べるときは、まずここに同じ症状がないかを見る。

## 表示・端末
- **Ghostty は設定ファイルを変えても自動では読み直さない。** テーマも、ライト/ダークの切り替えも、フォントもシェーダーも、`cmd+shift+,` を押すまで反映されない。「設定したのに変わらない」と言われたら、最初にこれを疑う。`macos-titlebar-style` は、読み直したあとに開いた新しいウィンドウから反映される。
- **シェーダーを読み込んで画面が真っ黒になったら、** `config.ghostty` の `custom-shader` の行をコメントアウトして読み直してもらう。コンパイルに失敗したシェーダーは無視されるだけで、エラーはログにしか出ない（エージェントからは Ghostty のログを読めなかった）。
- **`TERM` を上書きしない。** 以前は config.fish で `TERM=xterm-256color` に固定していたが、削除した。
  - herdr はペインの中で自分で `TERM=xterm-256color` を設定する。
  - Ghostty を直接開いたウィンドウでは `xterm-ghostty` のままにする。
  - SSH 先の表示崩れは、Ghostty の `shell-integration-features = ssh-terminfo,ssh-env` で防ぐ。
- **herdr の中では、行の右端まで文字を並べると折り返す**（`references/prompt.md`）。
- **fzf.fish の Ctrl+Alt 系のキーには、** Ghostty の `macos-option-as-alt = left` が必要。押すのは **左** option。
- **ライトモードは読みにくい。** TokyoNight Day のコントラストの低さと背景の透過が重なるため、今はダークに固定している（`references/colors.md`）。macOS の外観は「自動」になっている。
- **herdr でペインを移ると、カーソルの残像が画面を横切る線になる。** Ghostty からはペインの切り替えが「カーソルが遠くへ飛んだ」ようにしか見えず、シェーダーでは区別できない。`cursor_trail.glsl` の `MAX_JUMP`（行の高さの何倍より遠ければ残像を出さないか）で抑えている。同じペインの中の遠い移動（長いコマンドのあとの Enter、nvim の `gg` など）でも残像が出なくなる。

## fish
- **PATH の重複。**
  - `nodenv init` は読み込むたびに shims を先頭へ足し、herdr のペインは親のシェルの PATH を受け継ぐ。そのため、config.fish の最後で、順序を保ったまま重複を取り除いている。
  - Homebrew は `brew shellenv fish | source` で読み込む（`fish_add_path` を使うので重複しない）。
  - Java は `$JAVA_HOME` ではなく `$JAVA_HOME/bin` を PATH に入れる。
- **プラグインが関数で設定を上書きすることがある。** 以前、`set fish_greeting ""` としても起動時のあいさつが出続けた。bobthefish が `fish_greeting` 関数を定義していて、変数より優先されていたため。関数の定義元は `functions --details <名前>` で確認できる。
- **fisher のプラグインの置き場所。**
  - `config.fish` の先頭で `fisher_path` を `~/.local/share/fisher` にして、`fish_function_path` などに追加している。
  - `fisher remove` は、インストール時に記録したパスのファイルを消すので、置き場所を変えたあとでも古いプラグインを正しく削除できる。
  - `fish_plugins` は置き場所に関係なく `~/.config/fish/` に書かれる（repo で管理する）。
- **`fish_variables` は `.gitignore` 済み。** fisher の状態などマシンごとの値が書き込まれるため。
- **zoxide 0.11 で z の履歴を取り込む書き方:** `_Z_DATA=<z のデータファイル> zoxide import z`。`--from` という引数はない。
- **短縮コマンドは `alias` ではなく `abbr -a` で書く。** fish の `alias` は関数を作るだけで、打った文字は展開されない（ユーザーは展開されるほうを好む）。`abbr` はコマンドの位置でだけ、スペースか Enter で展開され、履歴にも展開後のコマンドが残る。スクリプトの中には効かない。

## Homebrew・アンインストール
- **`brew uninstall` は、ほかから使われなくなった依存パッケージも自動で消す**（tmux を消したとき libevent も消えた）。
- **cask を消しても `~/Library` にデータが残る。** 消すときの手順:
  1. `brew info --cask <名前> --json=v2 | jq -r '.casks[0].artifacts[] | select(.zap) | .zap[] | .trash? // empty | .[]?'` で、消す対象の一覧を出す。
  2. 実際にあるものだけを確認してユーザーに見せる。
  3. すぐには消さずに `~/.Trash/` へ移す。
  4. 環境設定は `defaults export` で書き出してから `defaults delete` で消す。plist のファイルを直接消すだけだと、macOS のキャッシュに残ることがある。
- `brew bundle check --verbose` は、古いバージョンのまま入っているだけのものも「要インストール」として出す。本当に足りないものと区別して読む。

## エージェントの環境での制約
- **画面は見えない。** 見た目の確認はユーザーにスクリーンショットを頼む。
- **Bash は端末（tty）につながっていない。** 対話シェルの動きは `script -q /dev/null fish -i` で疑似端末を作って確かめる（`references/prompt.md`）。`fish -i -c '...'` の出力は、`< /dev/null` を付けてファイルに書き出してから読むと、制御文字に邪魔されずに読める。
- **自動モードの判定に止められることがある。** nvim を headless で起動してプラグインをダウンロードしようとしたときに止められた。その場合は、ユーザーに nvim を一度起動してもらい、できた `nvim-pack-lock.json` をコミットする。
- **`ghostty +show-config` は、キー設定の `global:` を表示しない。** 書き方が正しいかは `ghostty +validate-config` と、`ghostty +list-keybinds` に登録されているかで確かめる。
- macOS には `timeout` コマンドがない。

## Claude Code の設定
- **`/auto-mode-setup` は `~/.claude/settings.json` に `autoMode` のブロックを書き込む。** その内容には、git の remote やシェルの履歴から集めた環境の情報が含まれる。このファイルは dotfiles（公開 repo）へのリンクなので、コミットする前に必ず差分を確認する。以前は、ユーザーの判断でブロックを削除した。
- **herdr を再起動したあとに Claude Code の会話へ戻るには、herdr の Claude 連携が要る。** `herdr integration install claude` で `~/.claude/hooks/herdr-agent-state.sh` が作られ、`settings.json` に SessionStart のフックが登録される（`init.sh` で実行）。入っているかは `herdr integration status` で確かめる。`settings.json` が書き換わったときにフックが消えると、ペインとディレクトリだけが戻り、会話には戻らなくなる。
