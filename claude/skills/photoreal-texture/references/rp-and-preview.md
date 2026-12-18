# rp.js・mode.js・確認用の軽い書き出し・先頭の黒いコマ

重い WebGL の描き(1 コマ 1〜3 秒)を、カットを数十個つないだ映像で扱うための部品。`assets/rp.js`・`assets/mode.js` を `lib/` に **コピー**し、`index.html` の `<head>` で `mode.js` → `rp.js` → `roadscene.js` / `driveplane.js` の順に読む。

## RP: カットごとの描き手を共有する
WebGL のコンテキストは 1 ページに 16 前後しか持てない。全カットが canvas を持つとすぐ上限に当たる。
- 各カット(`compositions/<id>.html`)は `RP.cut(id, stageId, make, next)` で「描き手の作り方」を登録するだけ。`make(stage)` は async で `{ draw(t), dispose?, canvases }` を返す。`next` は次に映るカットの id(先に作っておく)
- 絵が要る時刻に初めて作り、区間を出たら捨てる(同時に生きるのは `MAX_LIVE = 2`。直前を残すのはコマを戻して見るとき用)
- タイムラインは `tl.to(s, { t: D, duration: D, ease: "none", onUpdate: () => RP.show(id, s.t) }, 0)`。`window.__timelines[id] = tl` を **make より前に同期で**登録する(make は async。登録を await の後に置くと空で書き出される)
- `draw(t)` は同期で、`t`(そのカットの中の秒)だけで決まる。コマに丸める(`Math.round(t*30)/30`)。乱数は seed 付き
- 作っている最中の `show` は最後の `t` だけ覚え、できたら描く。書き出し・Studio が「描き終わるまで待てる」ように `window.__hfWaitForSeekCompletion` を包んである
- **書き出しは作り終わるのを待たずに次のコマへ進む**ので、次のカットを `next`(`RP.prefetch`)で先に作らないと、切り替えの数コマが黒くなる
- 見本: `assets/example-billboard-road/`(`index.html` の 2 カット + `compositions/`)
- サブコンポジションのタイムラインは**親のタイムラインに入れない**(登録だけ)。paused の子を親に add すると進まず、黒いままになる

## 画質を切り替える(確認用は軽く)
`mode.js` の `window.__HF_MODE`: `"fast"`(解像度 1/2・サンプル 1/4)/ `"full"`(本番)/ `"auto"`(既定)。`auto` は人が開いているブラウザ(Studio。`navigator.webdriver` が偽)だけ軽く、書き出しと snapshot(自動操縦)は本番。URL に `?q=fast` / `?q=full` を付けると優先される。
描き手は `RP.res`(`[960,540]` か `[1920,1080]`)・`RP.spp(n)`(サンプル数)・`RP.fast` を使う。**シェーダーの座標は論理 1920×1080 のままなので、軽くしても構図は同じ**。
- 本番の書き出しスクリプトは `scripts/mode.mjs full` → render → `scripts/mode.mjs auto`(落ちても fast が残らないよう、最後に必ず auto に戻す)。`package.json` の例は `mode.mjs` の先頭
- 軽い設定の粒の粗さはレビューの指摘にしない(指摘の確認は本番画質の snapshot で)

## 確認用の速い書き出し(変わったカットだけ)
全編を本番で書き出すと 2 時間近くかかる(1 コマ 1 秒 × 7000 コマ)。確認用は **fast + draft で、変わったカットだけを書き出し、前の書き出しを使って結合**する。全編 50 分 → 約 9 分、1 カットだけ変えたなら 10〜20 秒 + 結合 8 秒。
作り方(プロジェクトのスクリプトに書く。カット表・音源のパスがプロジェクト固有なので、スキルには入れていない):
1. 各カットの hash を取る: そのカットの `compositions/<id>.html`(設定・文字・時刻)+ `rp.js` + `mode.js`(値は除く)+ そのカットが使う描き手の関数と `lib/` のライブラリ(カットの種類ごとに表で持つ)+ 開始・終了フレーム
2. `renders/.cache/<id>-<hash>.mp4` があれば再利用。なければ `mode.mjs fast` にして `hyperframes render -q draft --start <秒> --end <秒>` でそのカットだけ書き出す(終わったら `auto` に戻す。`finally` で)。古い版は消す
3. 書き出したら `ffprobe -count_frames` でコマ数を確認(`終了 - 開始` と一致)
4. `ffmpeg -f concat` で映像を再エンコードせず結合し、音を付ける。全体のコマ数が期待値と一致することを確認
5. 結合した mp4 に先頭コマの検査(下)をかける
- 書き出している最中にファイルを編集しない(`render_cancelled` で落ちる)
- 変えるのが `lib/` のライブラリなら、それを使うカットだけが hash で変わる
- `ffmpeg` に drawtext がない環境がある。番号つきの一覧画像は pillow などで作る

## カット先頭の黒いコマ
症状: カットの先頭の 1 コマが真っ黒になり、切り替えでチカッとする。**本番の書き出しでも出る**。先頭フレームが 3 で割り切れるカットだけで出た(30fps)。
原因: `data-start` が切り捨てなしのちょうどの値になり、カットの中の時刻が 0 のままなので `onUpdate` が呼ばれず描かれない。
直し: `rp.js` の `wrapped`(描き終わりを待つ所)で、見えているカットの `timeline.time()` と最後に描いた時刻 `last` が違えば `RP.show` を呼ぶ(`catchUp`)。`assets/rp.js` に入っている。
検査: `node scripts/checkfirst.mjs <mp4> <先頭コマの番号,...>`。先頭コマと 2・4 コマあとの YAVG を比べ、先頭だけが極端に暗ければ失敗(終了コード 1)。最初のカットとわざと暗くするカットは、あとのコマとの比で見るので誤検出しない。**確認用の書き出しにも本番にも、毎回かける**。
似た症状: 先頭のコマだけ動きぶれがなく止まった写真が一瞬見える → 「カットの前から走っていた」として、時刻 0 から一定の速さ(`uV`)で動かす(止まって走り出すカットだけ例外)。

## 本番の長さ
1 コマ 1〜3 秒。draft の全編(5 workers)で 8〜9 分(fast)。本番画質の全編は未測定だが 2 時間前後と見る。書き出しは**ユーザーの指示があってから**。確認は snapshot と Studio(`auto` で軽い)で。
