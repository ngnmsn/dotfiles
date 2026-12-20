# billboard-3d: 3D の看板(`assets/three/billboard.js`)

全編 3D(`three-world.md`)で使う看板。枠・足場・吊った照明・腕木・支柱を 3D で作り、**面の絵は呼び出し側が canvas に描いて渡す**(写真・名前・一言などの割り付けは映像の中身なのでスキルに入れていない)。`roadscene.js` の看板(`roadscene.md`)とは別の部品。

## 使い方
```js
import { buildBoards, finishFace, flatCard, FLAP, FONT, uncovered, checkPunct, checkWidth } from "./lib/world/billboard.js";
const def = { id: "A", s: 140, lat: 15, toe: 14, W: 12, H: 6, bottom: 5.0, trim: "#213a31", seed: 3, faceCanvas };   // 1枚の面
// フラップなら faceCanvas の代わりに cards(4枚の canvas)と flats: [flatCard(cards[0]), flatCard(cards[3])]
createWorld(canvas, ["noon"], { build: (ctx) => { const bd = buildBoards(ctx, [def]); return { onView(v) { bd.onView(v); } }; } });
```
| `def` | 意味 |
|---|---|
| `id` `s` `lat` | 名前・道を進んだ距離 m・道の中心から右へ m(試作は 15) |
| `W` `H` `bottom` | 面の幅・高さ・下の高さ m。面 12m × 6m、下 5.0m(試作)。面の絵は 2400 × 1200px = 200px/m |
| `toe` / `parallel` | 道へ向ける角度(度。試作 14)/ 道に平行に立てる |
| `poleX` `trim` `seed` `glowK` | 支柱の位置(面の幅に対する割合)・枠の色・乱数の種(整数)・夜の灯りの強さ |
| `faceCanvas` | 面の絵。`.faceRects = { photo: [[x,y,w,h]…], text: […] }` を付けると、その上は張ったしわを 3割に弱める |
| `cards` `flats` | 反転フラップの 4枚のカードと、遠くから見るときの面 1枚の絵 |

`onView(v)` が見る値: `v.boards`(出す看板の id の配列。なければ全部)・`v.glow`(夜の灯り 0〜1)・`v.faceLift` `v.faceK`(面の明るさ)・`v.flapT` `v.flapMode`。**止め絵は自分の看板だけを描く**(`boards: [id]`。次の看板の端がのぞくため)。

`finishFace(g, W, H, rng(seed), { seams, rects, weak })` は面の canvas に紙の継ぎ目・雨じみ・下の汚れ・ふちの暗さを掛ける。`drawBeam` `beamGeo` は枠の角材の部品。

## 看板を作り込むと「紙 1枚」に見えなくなる
症状 → 原因 → 直しは `realism-lessons.md` の「全編 3D のときの看板」。数値の要点:
- 枠は角材 4本(30 × 20cm、前の角 1.5cm 面取り)を面より 6cm 前へ出し、面に枠の影を落とす
- 面は紙の継ぎ目 8枚(濃さ 10〜15%・写真の上は 4%)・紙ごとの明るさ ±3%・雨じみ(掛け算。足し算だと暗い写真の上で白く浮く)・下 5cm を 8% 暗く・ふち 4cm を 15% 暗く
- 面の張ったしわは法線の絵(1cm 刻み)。上と下のふちに沿った 0.4m おきの波(ふちから 0.25m で消える。斜面 0.05 以下)+ 面全体のゆるい斜めの波(斜面 0.03 以下)
- 足場は厚み 5cm・奥行き 0.9m。床の上の面を下の角材の下の面にぴったり付ける(すき間 0)。下から見ると格子
- 照明 4つ: 足場の前のふちの下から腕で吊る。笠は前 1.6m・下 0.6m。色 #7a7d80、位置・向きを ±8cm・±4° ばらつかせる
- 支柱: 円柱(上半径 0.38・下 0.42)。鉄の灰色 #6f6a62 に ±5% のむら・3m ごとの継ぎ目の輪・縦の溶接線・さびの筋・根もとの汚れ。日陰でも真っ黒にしない `emissiveIntensity 0.25`

## 面の canvas
- 2400 × 1200px(200px/m)の canvas 2D に描いて `CanvasTexture`(看板の面は `PlaneGeometry` の既定の UV でそのまま正しい向き。画素を引くときの上下は `three-world.md` の「画像の上下」)
- 写真は `billboard.js` の `cover(g, img, x, y, w, h, "50% 40%")` で枠いっぱいに切り出す(`saturate(1.12) contrast(1.04)` を掛ける)
- 1枚の面の描き方の見本は `assets/three/example/main.js` の `drawSingle`(`FACE = "single"` で使う): 写真の場所・字を描き、`.faceRects` を付け、`finishFace(…, { seams: true })` を掛ける。反転フラップは `drawCard`(`FACE = "flap"`、`seams: false`)

## 反転フラップ(パタパタ。ソラリー式)
面が 16 列 × 8 段の板(0.75m 角)になり、1枚ずつ倒れて **カード 0 → 1 → 2 → 3** の順に替わる。2つのメッセージを 1枚の看板で切り替えるのに使った(写真もカードごとに替わる)。
| 項目 | 値 |
|---|---|
| 板 | 16 × 8 枚・すき間 1.2cm |
| 1枚の始まり | 開始 + 0.6 × 列 + 1.0 × 段 + hash(コマ) |
| 1回 | 4コマで 180° × τ²(後半が速い)。3回でカード 3 まで。最後に 8° はね返って 3コマで止まる |
| 面 | 表 = カード k の上半分 / 裏 = カード k+1 の下半分(倒れきったとき正しい向きで読める) |
| 字の置き方 | **字の 1行を 1段(`FLAP.ROW` = 150px)にそろえる**(大きな字 104px は段の上から 23px、名前 70px は段の上から 40px に置いた) |
| 時刻 | `v.flapT` = パタパタが始まってからのコマ(負は始まる前)。`flapTiming()` が、いちばん遅い板が倒れきる・止まる時刻を返す(最後の板の始まり + 12 コマで倒れきり、+ 15 コマで止まる)。**パタパタのカットは `lastSettled` より長くする**(試作は 33コマ。見本は `FLAP0 + ceil(lastSettled) + 1`)。短いと、はね返りの途中から止まった絵へ 1コマで飛ぶ |
| `v.flapMode` | `"flat"` = 面 1枚の絵 / `"tiles"` = 板 1枚ずつ |

- **遠くではすき間がちらつく** → 遠いカット(走って近づく間)は面 1枚の絵(`flat`。`flatCard` がカードにすき間の線を描いた物)に替え、切り替えはカシャかカットで隠す
- 止めている間、すき間が方眼の罫線に見えることがある(見本の止め絵でも出る。見た目を決めるときに依頼した人に見てもらう)
- パタパタのカットは `n: 4`・`sharp: true`・`shutter: 0.5` で描く(止め絵と同じ描き先)
- 継ぎ目(紙の継ぎ目)は面に描かない(`seams: false`)。フラップのすき間が継ぎ目になる。汚れは 4枚とも同じ絵(seed を同じに)

## フォント・字の検査
- HyperFrames は **index.html に書いてある字だけ**を Noto Sans JP として取り込む。JS の中にしかない字は代わりのフォントで描かれて、字の形が混ざる → canvas に描く字を `index.html` に並べる
- `uncovered(chars)` が `document.fonts` の unicodeRange で抜けを検査する。起動時に呼んで警告を出す
- 描く前に `document.fonts.load('800 80px "Noto Sans JP"', chars)` で読み込んでおく(太さごとに)
- `checkPunct(lines)`(句読点)・`checkWidth(lines, font, maxPx)`(列に収まるか)は**起動時に検査して止める**。字数の上限は、最悪の入力(いちばん長い名前・最大行数)で通るかを確かめる

## セーフティゾーン
canvas に描いた文字は HyperFrames の check の文字検査に出ない。**字の外接を測る**(`references/realism-lessons.md` の「大きさを測る」)。列の幅から計算した値は、実際の字より 11〜34px 外にずれていた。寄りと揺れの分も見込む。
