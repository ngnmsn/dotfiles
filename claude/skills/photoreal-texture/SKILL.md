---
name: photoreal-texture
description: HyperFrames の映像に、画像素材なしで実写のような質感(古紙・手紙・便箋、招待状の厚紙と型押し、リネンなどの布、ボケた光の玉、水彩のにじみ)と手書き風の文字を WebGL シェーダーで描く。さらに、本物の写真(CC0)の景色に看板だけ描く屋外の場面も扱う: 道端のビルボード・標識・ガソリンスタンドの看板・壁の広告、アメリカの田舎の一本道を走る映像、車の横の窓、空を見上げる看板、壁に寄る場面。光の当たり方・影・動きのぶれ・カメラの揺れまで含む。さらに、Three.js で道・看板・車まで全編 3DCG にする映像も扱う: 3D の看板(枠・足場・照明・支柱)、反転フラップ(パタパタ)の看板、俯瞰の車、看板に寄る・カシャと止める動き、フィルム風・80年代の映画風の仕上げ(粒子・ハレーション・周辺減光)。「実写風」「リアルな質感」「紙の質感」「テクスチャ」「手紙の上に文字」「手書き風」「看板」「ビルボード」「標識」「道を走る」「ロードムービー」「安っぽい」「チープ」「作り物っぽい」「CG っぽい」「アニメーションのクオリティを上げたい」「全編 3D」「3DCG」「Three.js」「WebGL」「フィルム風」「80年代の映画風」「反転フラップ」「パタパタ」「俯瞰の車」と言われたとき、また HyperFrames で紙・布・カード・台紙・光の背景・看板・道を作るときは、CSS のグラデーションや feTurbulence で作り始める前に必ず読む。実写映像や写真そのものの色調整は media-use を使う。
---

# 実写風テクスチャ(HyperFrames)

紙や布を CSS の色とノイズで重ねても、作り物に見える。本物らしさを決めるのは模様の細かさではなく、**光の当たり方と動き方**だから。
このスキルは、素材を「高さ」として持ち、点光源から陰影を毎フレーム計算する WebGL2 のライブラリを使う。

HyperFrames の決まり(合成・タイムライン・check)は `/hyperframes` が正。CLI の版やルールはプロジェクトの決まりに従う。

## どちらで描くか
| | `photoscene.js`(撮影) | `phototex.js`(平面) | 全編 3D(`assets/three/`) |
|---|---|---|---|
| 見え方 | 窓辺で撮った実写に近い。遠近・ピント・木漏れ日・落ち影・照り返し | 真上からの絵。よくできた CG に見える | Three.js で道・看板・車まで作り、空と光だけ HDRI。カメラを自由に動かせる |
| 文字 | 手書きの処理つき(1字ずつ形・筆圧・濃淡が変わる) | 書体を少し傾けるだけ | canvas に描いて看板の面に貼る |
| 使う場面 | **手紙・カードを見せる場面はまずこちら** | 背景、光の玉、厚紙の型押し、水彩、軽さが要るとき | 道を走って看板に寄る・俯瞰の車・フィルム風の仕上げまで 3D で通したいとき |
| 重さ | 約 0.24 秒/コマ | ほぼリアルタイム | 30fps に収める工夫が要る(`three-world.md`) |

`photoscene.js` を使うときは `references/photoscene.md` を読む。以下の「使い方」は `phototex.js` のもの。原則・組み込みの約束・確認は両方に当てはまる。
**屋外の道・看板は「景色は本物の写真」が第一候補**(次の節)。**全編 3D を選んだら `references/three-world.md` を読む**(続けて `billboard-3d.md` `film-look.md`)。

## 屋外の看板・道・壁(本物の写真の景色に、看板だけ描く)
紙・布(`photoscene.js` `phototex.js`)とは別の部品群。**景色は本物の写真(CC0 / パブリックドメイン)、描くのは看板だけ**にすると、描いた景色よりずっと実写に見える。アメリカの田舎の道・道端のビルボード・標識・壁の広告・走る車窓・空を見上げる看板が作れる。

| 作りたい物 | 部品 | 読む |
|---|---|---|
| 空を見上げる看板・道端の看板(空の写真 HDRI・紙の継ぎ目・影・草・望遠のレンズ・看板の裏をくぐる・電球の点灯) | `assets/roadscene.js` | `references/roadscene.md` |
| 道の写真を走らせる(正面の一本道・横の窓)・車から見下ろす地面。看板だけを透明で重ねる(`alpha`) | `assets/driveplane.js` | `references/drive-wall.md` |
| 壁に寄る(板壁・漆喰・ペンキの広告) | `assets/wallscene.js` | `references/drive-wall.md` |
| カットが多い映像で WebGL の描き手を共有・確認用に軽く描く・先頭の黒いコマ | `assets/rp.js` `assets/mode.js` `scripts/mode.mjs` `scripts/checkfirst.mjs` | `references/rp-and-preview.md` |
| 素材(空・地面・壁・道の写真)の入手・縮小・HDRI のタイル化・出典 | `scripts/hdr-tiles.mjs` | `references/sources.md` |
| 作り物に見えた原因と直し方・写真の顔の色・やめた絵・大きさの測り方 | `scripts/measure.mjs` | `references/realism-lessons.md`(**見た目を決める前に読む**) |

動く見本: `assets/example-billboard-road/`(正面の一本道 + 空を見上げる看板。HyperFrames 0.9.104 で check・snapshot 確認済み)。1 コマ 1〜3 秒かかるので、**確認は `references/rp-and-preview.md` の軽い設定で**し、全編の書き出しは指示があってから。
看板の中身の絵(種類ごとの 2D の描画)は映像の中身そのものなのでスキルに入れていない。作り方の決まりは `references/drive-wall.md` の末尾。

## 全編 3D(Three.js。道・看板・車まで 3D)
景色も 3D で作る別の作り方(空と光だけ HDRI)。カメラを自由に動かしたい・俯瞰や車の目線の絵が要る・看板に寄って「カシャ」と止めるときに選ぶ。**選んだら `references/three-world.md` を読む**(続けて `billboard-3d.md` `film-look.md`)。
| 作りたい物 | 部品 | 読む |
|---|---|---|
| **全編 3D**: 道・看板・車・俯瞰を Three.js で作る(空と光だけ HDRI)。看板に寄る・カシャ・止め。30fps | `assets/three/world.js` `camera.js` `car.js` | `references/three-world.md` |
| 3D の看板(枠・足場・照明・支柱)・反転フラップ(パタパタ)の面・面の字の検査 | `assets/three/billboard.js` | `references/billboard-3d.md` |
| フィルム風・80年代の映画風の仕上げ(粒子・ハレーション・周辺減光・肩)・スマホ用の書き出し | `assets/three/world.js` の `LOOK` | `references/film-look.md` |
| 仕様の書き方・見比べ画像・確かめ方(3D の試作の失敗から) | — | `references/spec-and-check.md` |

動く見本は `assets/three/example/`(走る → 看板に寄る → カシャ → 止め → パタパタ。HyperFrames 0.9.104 で check・snapshot 確認済み)。速く動くコマは 1 コマ 20〜22ms(`fastScale` あり・Apple M4)で、写真の見本のような 1〜3 秒/コマの重さはない。

## 同梱ファイル
| ファイル | 使い方 |
|---|---|
| `assets/phototex.js` | ライブラリ。プロジェクトの `lib/phototex.js` にコピーして、`index.html` の `<head>` で読み込む |
| `assets/photoscene.js`・`assets/photoscene-example.html` | 撮影して描くライブラリと、動作確認済みの例 |
| `assets/roadscene.js`・`assets/driveplane.js`・`assets/wallscene.js` | 屋外の看板・走る写真・壁(`lib/` に**コピー**。シンボリックリンクは書き出しで配信されない) |
| `assets/rp.js`・`assets/mode.js` | 描き手の共有・画質の切り替え |
| `assets/three/`(`world.js` `car.js` `billboard.js` `camera.js`)・`assets/three/example/` | 全編 3D の共通部品と見本(`lib/world/` に**コピー**。置き方は `references/three-world.md`)。three 本体・素材は入れていない(`references/sources.md`) |
| `assets/three/reference-t038/` | 3D の看板の試作(T038)の当時のコード。**dotfiles の git には入れていない(この Mac の中だけ)**。あれば読むだけ(`README.md`) |
| `assets/example-billboard-road/` | 道 + 看板の見本(`index.html` と `compositions/`)。素材は `references/sources.md` のとおり用意する |
| `assets/roadscene-example*`・`assets/driveplane-*-example*` | 初期の見本(古い。`example-billboard-road` を先に見る) |
| `assets/scene-template.html` | 場面ファイルのひな形(布の上の手紙 + 横切る光)。`compositions/` にコピーして書き換える |
| `scripts/mode.mjs`・`checkfirst.mjs`・`hdr-tiles.mjs`・`measure.mjs` | 画質の切り替え・先頭コマの検査・HDRI のタイル化・看板の大きさの測定 |
| `references/new-material.md` | ここにない素材を足すときに読む。水彩の例つき |
| `references/three-world.md` `billboard-3d.md` `film-look.md` `spec-and-check.md` | 全編 3D(世界・光と影・カメラ・HyperFrames とのつなぎ / 3D の看板とパタパタ / フィルム風 / 仕様と確かめ方) |

## 質感の原則
1. **光を動かし、素材は動かさない。** 止まった絵を平行移動すると、とたんに安っぽくなる。ランプを数秒かけて横切らせる
2. **光源は位置のある点。** 近い側が明るく、遠い側が暗いムラが写真らしさになる。重ねた素材には**同じ場所のランプ**を当てる(座標の原点が素材ごとに違うので、ずれを足す。ひな形を参照)
3. **不完全さを入れる。** 均一な色、整った輪郭、等間隔の配置、揃った明るさは作り物に見える
4. **控えめにする。** 凹凸が強いと漆喰や粘土、縁の焼けが強いと「焦げた紙の素材集」、面取りが太いと画像編集ソフトのベベルに見える。迷ったら弱いほうにする
5. **カメラが人の手で撮ったように。** 数 px の揺れ(`PhotoTex.sway`)と、1〜3% のゆっくりした寄り。跳ねる・弾む動きは使わない
6. **奥のピントを外す。** 背景の canvas に `filter: blur(1.5px)` 前後
7. **全カットを同じ仕上げで包む。** 粒子・周辺減光・色味は実写と共通に。実写にかける分は `/media-use` の media-treatment で行う

## 使い方
```js
const paper = await PhotoTex.create(canvas, {
  material: "paper",            // paper / card / linen / bokeh
  seed: 20270117,               // 整数の定数。場面ごとに変える。同じ seed なら必ず同じ絵
  size: [1240, 800],            // 素材の大きさ。scale 1 なら 1単位 = 1px
  scale: 1,                     // 寄る場面は、寄りの最大倍率まで上げる(ぼやけ防止)
  uniforms: { uFoldAmt: 0 },    // 下の表の値
  text: [{ text: "ありがとう", x: 620, y: 360, size: 92, align: "center", maxWidth: 1000 }],
});
paper.draw({ lampX: -200, lampY: -250, lampZ: 1300, age: 0.35 });
```
- canvas の大きさは `create` が決める(素材 + 影の余白)。置き場所は、返ってくる `width` / `height` / `margin` から計算する
- `text` の `y` は1行目のベースライン。`\n` で改行、`font` `weight` `lineHeight` `tracking` も指定できる。紙は手書き風に1字ずつ傾き、カードは型押しになる
- 文面を変えても、紙の模様は変わらない
- `draw` は渡した値だけで絵が決まる。ランプの高さ `lampZ` を下げるほど、光のムラが強くなる(1000〜1500 が目安)

| 素材 | 主な値(初期値) | 気をつけること |
|---|---|---|
| `paper` 古紙・手紙 | `age` 0〜1(0.4)、`uFoldAmt` 折り目 0〜1(1)、`uFold` 折り目の位置 [x, y]、`uTint` 紙の色 | 折り目が文字に重なると読みにくい。文字が主役なら `uFoldAmt: 0`。お祝いの映像では `age` 0.2〜0.4 |
| `card` 厚紙 | `uPress` 型押しの深さ(3)、`uInk` 0 にすると空押し、`uInkColor`、`uThick` 断面(1.1) | `uThick` を上げるとベベルに見える |
| `linen` 布 | `uThread` 糸の太さ(7.5)、`uTint` 色 | 12 を超えると粘土や麻袋に見える |
| `bokeh` 光の玉 | `time` 秒、`uCount`(80、最大 90)、`uGain` 明るさ、`uBg` `uWarm` `uCool` 色 | 文字を載せるなら `uGain` を下げる |

## HyperFrames に組み込むときの約束
書き出しはフレームを順番どおりに描くとは限らず、並行して描くこともある。だから「時刻だけで絵が決まる」ことを守る。

1. `Math.random()`・`Date.now()`・`requestAnimationFrame`・`ResizeObserver`・`devicePixelRatio` を使わない。乱数が要るなら `PhotoTex.rng(seed)`
2. 動く値は1つのオブジェクトに集め、GSAP の paused timeline で動かし、`onUpdate` で描く(**全編 3D は別方式**: `hf-seek` + `__hf.buildReady`。`three-world.md` の「HyperFrames とのつなぎ」に従い、2〜4 の代わりにする)
3. **登録の前に1回描く。** 最初の `seek(0)` では `onUpdate` が呼ばれず、0フレーム目が空になることがある
4. `create` は非同期。**タイムラインの登録は、すべての `await` のあと最後に行う**。先に登録すると空のまま書き出される
5. フォントはファイルを `assets/fonts/` に置き、`@font-face` で読む。読めなければ `create` がエラーを出す(黙って別の書体で焼き付くのを防ぐため)。Klee One(OFL)は Google Fonts の GitHub リポジトリ `google/fonts` の `ofl/kleeone/` にある。出典の記録はプロジェクトの決まりに従う
6. カメラの揺れや寄りで端が見えないよう、背景は画面より 40px ずつ大きくする
7. 揺れは canvas を包む要素に `style.transform` で付け、その要素を GSAP では動かさない
8. 使わない場面の canvas は描かない。1ページの WebGL コンテキストは数に限りがある(Chrome で 16 前後)。**同じ紙で文面だけ変わる場面をたくさん作るときは、文字なしの紙を1枚だけ描き、文字は HTML で重ねる**

## 文字の置き方を選ぶ
| | canvas に描く(`text`) | HTML で重ねる |
|---|---|---|
| 見た目 | 紙に染みて光も当たる。いちばん本物らしい | 紙から少し浮く。`mix-blend-mode: multiply` と濃い茶色でなじむ |
| 編集 | Studio で直せない | Studio で直せる |
| check | **文字のはみ出し・コントラスト・セーフティゾーンを検査できない** | 検査される |

canvas に描いたときは、`create` が返す `textBounds`(canvas 内の px)に canvas の位置を足し、寄りと揺れの分も見込んで、セーフティゾーンに入るかを自分で計算して確かめる。

## 確認
1. プロジェクトの check を通す
2. 場面の初め・中ほど・終わりの snapshot を**原寸で**見る: 模様がコマの間で変わっていないか / 文字が狙った書体か / 光が動いているか / 重ねた素材の明るい側がそろっているか
3. 「ベベル・粘土・素材集・等間隔・のっぺり」に見える所がないか見て、あれば弱めて撮り直す
4. 納品が DVD なら、縮めても細かい模様が崩れないかを見る:
   `ffmpeg -i frame.png -vf "scale=720:480:flags=lanczos,scale=1920:1080:flags=bilinear" dvd.png`
   布の織り目は点々とした網目になりやすい。背景を 1.6px ぼかすと収まる
5. 見た目を決めるときは、値を変えた2〜3枚を同じ構図で並べて、依頼した人に選んでもらう
