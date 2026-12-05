# 配色

## 仕組み: 色は Ghostty のテーマだけで決める
Ghostty のテーマが16色 (ANSI の0〜15番) と背景色を決め、ほかのツールはその16色を名前や番号で参照する。テーマを替えると全体の色がそろって変わる。

| ツール | 設定 | 場所 |
|---|---|---|
| Starship | 色を `blue`・`bright-black` などの名前で指定 | `.config/starship.toml` |
| bat（fzf のプレビューも） | `BAT_THEME=ansi` | `config.fish` |
| delta | `syntax-theme = ansi`。背景の明暗は自動判定 | `.gitconfig` |
| fzf | `--color=16` | `config.fish` の `FZF_DEFAULT_OPTS` |
| eza | 標準のまま（ANSI 色） | — |
| fish の構文の色 | ANSI 名 | `conf.d/fish_frozen_theme.fish` |
| herdr | `[theme] name = "terminal"`、`panel_bg = "reset"`（透過を通す） | `.config/herdr/config.toml` |
| Claude statusline | `\033[34m` などの ANSI コード。文字色の補助は7番、バーの下地は8番 | `claude/statusline-command.sh` |
| **nvim（例外）** | tokyonight.nvim（色を値で持つ）。`style = 'night'`、`transparent = true` | `.config/nvim/lua/colorscheme.lua` |

**nvim だけはテーマに自動では追従しない。** Ghostty のテーマを替えたら、nvim のカラースキームも合うものに替えるかをユーザーに確認する。

## 今の設定
- Ghostty: `theme = TokyoNight`（ダーク固定。背景 `#1a1b26`）。
  - ライト/ダークの自動切り替え（`theme = light:...,dark:...`）は試したが、TokyoNight Day は文字と背景のコントラスト比が 3 前後と低い。そのうえ背景の透過（`background-opacity = 0.9`）とぼかしで明るいデスクトップが透けて、とても読みにくかったのでやめた。macOS の外観は「自動」なので、昼間は macOS がライトになるが、ターミナルはダークのまま。
- プロンプトの配色は `references/prompt.md` の「配色」。
  - git ブロックの文字は、灰の背景（8番）に対してコントラスト比が 3.4〜4.5 と、目安を少し下回る（ブランチ名の紫 3.86、変更の数の黄 4.47、rebase 中などの赤 3.38）。
  - それでも、ユーザーが案を見比べて選んだ配色なので、数値だけを理由に変えない。変えるときは見本を出して確認してもらう。

## テーマを替える手順
1. 候補を探す: `ghostty +list-themes`（パイプに通すと名前の一覧だけになる）。テーマのファイルは `/Applications/Ghostty.app/Contents/Resources/ghostty/themes/` にあり、`palette = N=#rrggbb` と `background = #rrggbb` が書かれている。
2. 見本を出す: `scripts/theme-preview.sh "テーマA" "テーマB" ...`。今のプロンプトの形と配色を各テーマの色で再現する。色はトゥルーカラーで出力されるので、**ユーザーに別の herdr ペインで実行してもらう**と実際の見た目で比べられる。
3. 読みやすさを確かめる: `python3 -I scripts/contrast.py "テーマA" ...`。
4. `config.ghostty` の `theme =` を書き換え、`ghostty +validate-config` を通す。
5. ユーザーに `cmd+shift+,` で読み直してもらい、実画面で確認してもらう。
6. nvim のカラースキームを合わせるか確認する（上の「例外」）。

## 読みやすさの目安
- 文字と背景のコントラスト比は **4.5 以上** を目安にする（3 前後だとかなり読みにくい）。
- **プロンプトのブロックの文字には16色の0番（「黒」）を使っている。** テーマによっては0番が灰色なので、色付きのブロックの上で文字が読めなくなる。例: Everforest Dark は `#7a8478`、Catppuccin Mocha は `#45475a`。テーマを替える前に `contrast.py` で確認する。
- **隣り合うブロックは明るさに差をつける。** TokyoNight の青 `#7aa2f7` と紫 `#bb9af7` は、背景とのコントラスト比がそれぞれ 6.8 と 7.4 でほぼ同じだった。そのうえ色味も隣り合っているので境目がぼやけ、ユーザーが「バランスが悪い」と感じた。今は「青のブロック → 灰（8番）のブロックに色付きの文字」にして、明るさの差でメリハリを出している。
- 8番（`bright-black`）は TokyoNight では `#414868` で、背景との差が小さい（1.9）。**ブロックの下地には使えるが、文字色にすると読みにくい。** statusline の補助の文字が7番なのはこのため。

## 過去に比べた候補（参考）
| テーマ | 青 / 紫 | 印象 |
|---|---|---|
| TokyoNight（採用） | `#7aa2f7` / `#bb9af7` | パステル調。青と紫は明るさが近い |
| Kanagawa Wave | `#7e9cd8` / `#957fb8` | くすんだ和風。紫が一段暗い |
| Rose Pine | `#9ccfd8` / `#c4a7e7` | 水色とラベンダー |
| Nord | `#81a1c1` / `#b48ead` | 彩度が低く穏やか |
| Catppuccin Mocha | `#89b4fa` / `#f5c2e7` | 以前使っていたテーマ（青とピンク）。0番が灰色 |
