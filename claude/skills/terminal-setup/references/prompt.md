# Starship のプロンプト

設定は `.config/starship.toml`。見た目の例:

```
 ~/dotfiles ▶  main !2⇡10 ▶ ✘ 1 ⌛ 3s
❯
```

## 形
- **2行構成。** 1行目は情報、2行目は入力（`❯`）。パスが長くても、入力はいつも左端から始まる。
- **ブロックは右向きの三角（powerline の `U+E0B0`）でつなぐ。** 以前使っていた bobthefish の形がユーザーの好み。丸いキャップ（`U+E0B6`/`U+E0B4`）は好まれなかった。
- **つながりの順番:** `[user@host]` → ディレクトリ → `[git]`。`[ ]` は条件付きで、user@host は SSH 接続中か root のときだけ表示される。そのあとに、独立した緑の言語ブロック、終了コード、実行時間が続く。

### 三角の色の決め方
三角は「左のブロックの色を前景、右のブロックの色を背景」にして描く。そのため、**次にどのブロックが来るかが決まっていないと色を決められない。**
- user@host の後ろには必ずディレクトリが来るので、黄→青の三角を固定で付ける（`($username$hostname[▶](fg:yellow bg:blue))`）。
- ディレクトリの後ろは git の有無で変わる。
  - git あり → git のグループの先頭に、青→灰の三角を置く。
  - git なし → `custom.dir_end` が、青→背景色の三角で閉じる。
- `custom.dir_end` は `when = "! git rev-parse --is-inside-work-tree >/dev/null 2>&1"` で、**git repo の外のときだけ** 表示されるカスタムモジュール。
  - `shell = ["sh"]` にしているのは、指定しないと `$STARSHIP_SHELL`（fish）が使われ、毎回 config.fish を読み込んで遅くなるため。
  - 判定にかかる時間は1回あたり約6ms。
  - `.git` の中、コミットのない repo、深いサブディレクトリでも、Starship の git モジュールと判定が一致することを確認済み。
- 試してやめた方法: ディレクトリモジュールの `repo_root_format`（repo の中だけで使われる書式）。repo のルートが省略表示（`truncation_length`）で消えると、通常の書式に戻ってしまうので使えない。
- `( ... )` で囲んだ部分は、中のモジュールの変数がすべて空なら丸ごと非表示になる（Starship の仕様）。条件付きのブロックはこれで作る。

## 配色（今の設定）
| 部分 | 背景 | 文字 |
|---|---|---|
| ディレクトリ | `blue` | `black`（太字） |
| git のブランチ | `bright-black`（灰） | `purple`（太字） |
| git の状態（`!2?1⇡3` など） | `bright-black` | `yellow` |
| git の rebase/merge 中の表示 | `bright-black` | `red`（太字） |
| 言語のバージョン | `green` | `black` |
| user@host | `yellow` | `black`（root のときは `red`） |
| 終了コード `✘ 1` | — | `red`（太字） |
| 実行時間 `⌛ 3s` | — | `yellow` |
| 入力の `❯` | — | 成功は `green`、失敗は `red` |

「青 → 紫」の組み合わせは、明るさが近くてぼやけて見えると不評だった。そこで「青 → 灰に色付きの文字」（比較したときの案B）に変えた。配色を変えるときは、`scripts/prompt-colors.sh` で案を見比べてもらう（`references/colors.md` も参照）。

## 注意点
- **右寄せ（`$fill`）を使わない。** herdr のペインの中では、Starship が計算した行の幅と実際の表示幅が2文字分ずれ、右端の `3s` が次の行に折り返した。終了コードと実行時間は、ブロックのすぐ後ろに置いている。
  - 原因（アイコンの幅の扱いか、端末の幅の伝わり方か）は特定できていない。
  - fish の右プロンプト（`right_format`）も、herdr の中で同じずれが起きないか未確認。
- **何も入力せずに Enter を押したとき、古い実行時間が残る問題** は、config.fish で対処している。
  - fish は空の Enter では `CMD_DURATION` を更新しないので、Starship が前回の値を表示し続けていた。
  - `fish_postexec`（空のコマンドでは発生しない）で「実行した」という印を付け、`fish_prompt` イベント（プロンプトを描く前に発生する）で印がなければ `CMD_DURATION` を 0 に戻す。
  - 終了コード（`$status`）は bash の `$?` と同じく空の Enter でも残るが、これは意図どおりとしてそのままにしている。
- **アイコンは文字そのものがファイルに入っている。**
  - エージェントの Write/Edit ツールで `\uE0B0` と書くと、ツールの入力（JSON）の段階で実際の文字に変換される。そのため、結果としてファイルには文字そのものが入る。
  - 既存のアイコンを置き換えるときは、`grep -n` で行を特定し、周りの ASCII 部分で範囲を指定して編集する。
  - 主なコードポイント: `E0B0` 三角、`E0B1` 細い三角、`F07C` フォルダ、`E0A0` ブランチ、`F252` 砂時計、`F00D` ×、`F023` 鍵、`F0AC` 地球（SSH）、`E718` Node、`E256` Java、`E73C` Python。
- **`starship config` を実行しない。** エディタが開いて止まる。

## 確認のしかた
エージェントの Bash は端末（tty）につながっていないので、次のやり方で出力を確かめる。

- 1回分のプロンプトを出す（引数は `=` ではなく空白で区切る。`--status=0` の形では警告が出たことがある）:
  ```bash
  cd ~/dotfiles && starship prompt --terminal-width 100 --status 1 --cmd-duration 3200
  ```
- 色コードを読める形にする:
  ```bash
  ... | perl -pe 's/%\{|%\}//g; s/\e\[J//g; s/\e\[([0-9;]*)m/<$1>/g'
  ```
  `<44;30>` は「背景が青、文字が黒」の意味。40〜47 が背景、30〜37 が文字、100 は背景の bright-black、90 は文字の bright-black。
- 警告を確認する: `STARSHIP_LOG=warn starship prompt 2>&1 >/dev/null`
- 書き換える前に別の設定で試す: `STARSHIP_CONFIG=/path/to/test.toml starship prompt ...`
- TOML として正しいか確かめる: `python3 -I -c 'import tomllib;tomllib.load(open("/Users/ngnmsn/dotfiles/.config/starship.toml","rb"))'`
- 本物の対話シェルの中での動きを確かめる（空の Enter の挙動など）。`script` で疑似端末を作り、キー入力を `\r` で送る:
  ```bash
  (sleep 2; printf 'sleep 2.2\r'; sleep 4; printf '\r'; sleep 1.5; printf 'exit\r'; sleep 1) \
    | env TERM=xterm-256color COLUMNS=100 script -q /dev/null /opt/homebrew/bin/fish -i > out.txt
  ```
- 見た目そのもの（文字の幅、三角のつながり、色の印象）はユーザーにしか見えない。スクリーンショットを頼む。
