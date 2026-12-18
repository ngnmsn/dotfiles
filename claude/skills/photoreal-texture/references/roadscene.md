# roadscene.js: 荒野の道と看板(ビルボード・標識)を「撮影」する

単位は m(x=右・y=道の奥・z=上)。1コマごとに spp 本の光線を平均する(WebGL2)。`draw(state)` は state だけで決まり、どの順に seek しても同じ絵(framemd5 で 2回一致を確認済み)。
`assets/roadscene.js` を、プロジェクトの `lib/roadscene.js` に **コピー**して置く(シンボリックリンクは書き出しで配信されない)。

**動く見本**: `assets/example-billboard-road/`(`index.html` + `compositions/road.html`・`board.html`)。道と看板の 2 場面。素材の置き場所は `sources.md`。

## 描くもの
空(HDRI。太陽の位置を読み取り光に使う)/ 看板(外枠・支柱・裏の骨組み・照明の腕・通路と手すり。`finish` でボルト・塗装のはげ・へこみ)/ ポスター(紙の継ぎ目・色あせ・しわ・雨じみ・めくれ。写真・文字を印刷する)/ 影(板の落ち影・動く影・電線・雲)/ 地面(土・草・アスファルト)/ 遠くの山と熱のゆらぎ / カメラ(thin lens・動きのぶれ・揺れ・粒子・周辺減光)。

## 使い方(最小)
```js
const sc = await RoadScene.create(canvas, { seed: 20270116, spp: RP.spp(48), res: RP.res, finish: true,
  tex: RS_TEX,                                  // 地面の小さい素材 8 枚(sources.md)
  sky: { hdr: "assets/sky/sky-a.json" },        // .json = hdr-tiles.mjs で分けた空。.hdr 1 枚でもよい
  board: { center: [x, y, z], normal: [nx, ny] },   // 板の中心と、道(カメラ)側を向く向き
  poster: { w: 9.4, h: 4.75, bg: "#eee2c6",
    photo: { src, rect: [x, y, w, h] /*m*/, zoom: 1, cx: .5, cy: .5, border: .1 },
    photoRect: [x, y, w, h],                    // 写真の範囲(色を保つ。realism-lessons.md)
    blocks: [{ text, x, y, size, font, weight: 700, color, lineHeight, align }],
    draw: async (g, PX, W, H) => {}, after: async (g, PX, W, H) => {} },
  look: { band: .12, post: [.13, 0, 1.0], poster: [1, .6, .45, 1.3], flags: [0, 0, 1, 0], age: .6 } });
sc.draw({ time, frame, cam, target, move, fov, focus, aperture, roll, sh0, sh1, shadowK, ...look });   // 登録の前に 1 回呼ぶ
```
- 動く見本は `assets/example-billboard-road/compositions/board.html`(空を見上げる 1 枚)。ポスターの中身(写真・名前・一言)だけ差し替える。ポスターの焼き込みは `create` で 1 回
- `fov` は縦の画角(rad)。0.2 前後が望遠。`move` は露光中にカメラが進む量(動きのぶれ)。`RoadScene.shake(t, seed, amp)` が手持ちの揺れ(`{x,z,pitch,yaw,roll}`)
- フォントは `@font-face` で読み、`blocks[].font` に同じ名前を渡す(読めなければ `create` が止まる)
- `poster.blocks` の文字は canvas に焼くので、check の文字検査・コントラスト検査は届かない。**はみ出しは自分で測る**(`realism-lessons.md` の「大きさを測る」)

## create のオプション
| オプション | 意味 |
|---|---|
| `seed` | 整数の定数(必須)。紙の模様・汚れが決まる |
| `spp` / `res` / `batch` | 1 コマのサンプル数 / 描く解像度(論理は 1920×1080 のまま伸ばす)/ 1 回の draw 命令で回す本数。確認用は `RP.spp` `RP.res`(`rp-and-preview.md`) |
| `alpha: true` | 看板と地面の影だけを透明な背景で出す。写真の景色(`driveplane.js`)の上に重ねる |
| `finish: true` | 外枠のボルト・塗装のはげ・へこみ・支柱の鉄の帯と木目。近くで見る看板はつける |
| `back: true` | 板の裏の骨組み(横桁・縦の補強・筋かい)。看板の下をくぐる・裏から見上げる |
| `shape: true` | 薄い切り抜きの板(ポスターの alpha=0 の所は板がない)。ひし形の標識など。`poster.transparent: true` と合わせる |
| `sky.hdr` | `.hdr`(1 枚)か、`hdr-tiles.mjs` の出す `.json`(全天の小さい版 + 映る範囲の高解像度タイル)。`sky.small: true` で光だけに使う小さい版(`alpha` の板に) |
| `tex` | `dirt dirtN gravel gravelN mud mudN asphalt asphaltN`(画像のパス。256px の縮小でよい。画面に出るのは地面を映す構図だけ) |

## look(draw の state にも渡せる)
- 光: `sunAz`(太陽の向き度。**空の見え方も変わる**)`sunEl`(太陽の高さ度。HDRI の値を上書き)`sunColor` `sunSize` `bounce` `haze` `exposure` `balance` `saturation` `skyGain` `skyView`(見える空の明るさ)`skyDeg`(見たい雲の位置へ空を回す)`cloud` `cloudAmt` `halo` `grain`
- 看板: `band`(外枠の出っ張り m。.04 薄い〜.20 太い)`post:[支柱の半径(負なら支柱なし), 基礎と筋かい 0/1, 板の端から支柱までの距離]`・`postY`(支柱の奥行き)`postTop`・`postCol` `frameCol`(塗りの色 0〜1。負なら既定)`pg:[反射の強さ, つや]`(ポスターの光沢)`flags:[通路と手すり, 照明の腕, 支柱(0 鉄 1 木), 破れ・めくれ 0〜1]`
- 古び: `age`(0〜1。色あせ・汚れ・さびをまとめて掛ける)`poster:[印刷の濃さ, 継ぎ目の段差, しわ, 汚れ]`。`poster.seams`(紙の継ぎ目の位置 m の配列。最大 11。なければ継ぎ目なし)`poster.protect`(汚れと日焼けを弱める範囲 `[x,y,w,h]` を 2 つまで。写真と文字の所)
- 影: `sh0:[角度, 位置m, 線の間隔m, 濃さ]` 電線の影 / `sh1:[角度, 位置m, ぼかしm, 濃さ]` 雲のふちの影。位置を時刻で動かすと板の上をゆっくり動く。**文字の上を通るので濃さは 0.2 以下**。`shadowK`(地面の影)
- 光る部分: `poster.emit(g, PX, W, H)` で描いた絵が光る(黒は光らない)。`emitK`(強さ)。点灯を時刻で立ち上げる(3 コマで上げ、少し行き過ぎて戻す)と電球の「ぽっ」になる
- 世界の電柱・電線: `pole:[x, y0, 間隔, 本数]` `wire:[…]`(見上げて流す)

## 太陽の向きの選び方
太陽が板の正面に回るように `sunAz` を選ぶ(板の法線と太陽の水平成分の内積が正)。背中側にすると板が影になる。空は `skyDeg` で回して雲の見たい位置を板の背後に置く(`sunAz` を変えたら `skyDeg` も同じだけ足す)。空は雲が少なく濃い青の HDRI(Poly Haven `rural_asphalt_road` など)。`pure sky` 系は雲がなく平らな青になる。

## 時間
1920×1080・48 spp で約 1.0 秒/コマ(Apple M4)。看板を 2〜3 枚重ねる場面や `finish` つきはもっと遅い(1 場面 1〜3 分の書き出し)。確認は `rp-and-preview.md` の軽い設定で。
