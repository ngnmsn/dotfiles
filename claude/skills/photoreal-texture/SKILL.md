---
name: photoreal-texture
description: HyperFrames の映像に、画像素材なしで実写のような質感(古紙・手紙・便箋、招待状の厚紙と型押し、リネンなどの布、ボケた光の玉、水彩のにじみ)と、手書き風の文字を WebGL シェーダーで描く。光の当たり方・影・ランプの動き・カメラの揺れまで含む。「実写風」「リアルな質感」「紙の質感」「テクスチャ」「手紙の上に文字」「手書き風」「安っぽい」「チープ」「作り物っぽい」「CG っぽい」「アニメーションのクオリティを上げたい」と言われたとき、また HyperFrames で紙・布・カード・台紙・光の背景を作るときは、CSS のグラデーションや feTurbulence で作り始める前に必ず読む。実写映像や写真そのものの色調整は media-use を使う。
---

# 実写風テクスチャ(HyperFrames)

紙や布を CSS の色とノイズで重ねても、作り物に見える。本物らしさを決めるのは模様の細かさではなく、**光の当たり方と動き方**だから。
このスキルは、素材を「高さ」として持ち、点光源から陰影を毎フレーム計算する WebGL2 のライブラリを使う。

HyperFrames の決まり(合成・タイムライン・check)は `/hyperframes` が正。CLI の版やルールはプロジェクトの決まりに従う。

## どちらで描くか
| | `photoscene.js`(撮影) | `phototex.js`(平面) |
|---|---|---|
| 見え方 | 窓辺で撮った実写に近い。遠近・ピント・木漏れ日・落ち影・照り返し | 真上からの絵。よくできた CG に見える |
| 文字 | 手書きの処理つき(1字ずつ形・筆圧・濃淡が変わる) | 書体を少し傾けるだけ |
| 使う場面 | **手紙・カードを見せる場面はまずこちら** | 背景、光の玉、厚紙の型押し、水彩、軽さが要るとき |
| 重さ | 約 0.24 秒/コマ | ほぼリアルタイム |

`photoscene.js` を使うときは `references/photoscene.md` を読む。以下の「使い方」は `phototex.js` のもの。原則・組み込みの約束・確認は両方に当てはまる。

## 屋外の看板・荒野の道は `roadscene.js`
アメリカの田舎の道・道端のビルボード(空の写真・継ぎ目のあるポスター紙・影・草・アスファルト・望遠のレンズ)は `assets/roadscene.js`。紙・布の `photoscene.js` とは別の部品で、使い方・素材の入手先・直した失敗は `references/roadscene.md`。約 1.0 秒/コマ(1920×1080・48 spp)。
本物の写真を地面の平面に投影して走らせる(車載カメラ・横の窓)のは `assets/driveplane.js`(前の一本道 `front`・横の窓 `side`)。看板だけを透明で重ねる出力(`roadscene` の `alpha`)と合わせて使う。`references/roadscene.md` の「追加(T010)」。

## 同梱ファイル
| ファイル | 使い方 |
|---|---|
| `assets/phototex.js` | ライブラリ。プロジェクトの `lib/phototex.js` にコピーして、`index.html` の `<head>` で読み込む |
| `assets/photoscene.js`・`assets/photoscene-example.html` | 撮影して描くライブラリと、動作確認済みの例 |
| `assets/roadscene.js`・`roadscene-example.html`・`roadscene-example-config.js` | 荒野の道とビルボード(`references/roadscene.md`) |
| `assets/driveplane.js`・`driveplane-front-example-config.js`・`driveplane-side-example-config.js`・`driveplane-side-example.html` | 写真を地面の平面に投影して走らせる。前の一本道と横の窓(`references/roadscene.md` の「追加(T010)」) |
| `assets/scene-template.html` | 場面ファイルのひな形(布の上の手紙 + 横切る光)。`compositions/` にコピーして書き換える |
| `references/new-material.md` | ここにない素材を足すときに読む。水彩の例つき |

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
2. 動く値は1つのオブジェクトに集め、GSAP の paused timeline で動かし、`onUpdate` で描く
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
