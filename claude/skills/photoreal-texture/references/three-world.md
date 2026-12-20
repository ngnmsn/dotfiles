# three-world: 全編 3D の世界(Three.js)

道・路肩・地面・茂み・電柱と電線・柵・標識・看板・車をすべて Three.js で作り、**空と光だけ HDRI から取る**。`roadscene.js`(景色は写真、描くのは看板だけ)とは別の作り方。迷ったら「景色は本物の写真」が第一候補(`SKILL.md` の「どちらで描くか」)。全編 3D を選ぶのは、カメラを自由に動かしたい・俯瞰や車の目線の絵が要る・看板の 3D の作り込みを活かしたいとき。

動く見本: `assets/three/example/`(走る → 看板に寄る → カシャ → 止め → パタパタ → 止め。10秒。HyperFrames 0.9.104 で check エラー・警告 0、snapshot の逆順二度撮りで md5 一致を確認済み)。当時の試作のコードは `assets/three/reference-t038/`(読むだけ。dotfiles の git には入れていない。この Mac の中にだけある)。

## 部品と置き方
| ファイル | 中身 |
|---|---|
| `assets/three/world.js` | 世界: 道・路肩・地面・茂み・電柱・柵・標識・空・時間帯 `TOD`・影・動きのぶれ `shoot`・仕上げ `present`・`draw(job)`・`warm`。質感 `LOOK`(`film-look.md`) |
| `assets/three/car.js` | 丸い昔の小さな車(長さ 3.00m)。色は opts。ロゴ・字なし |
| `assets/three/billboard.js` | 3D の看板・反転フラップの面・面の仕上げ・字の検査(`billboard-3d.md`) |
| `assets/three/camera.js` | 寄りと引きの弧・止め絵の構え・手持ちの揺れ・カシャの白 `FLASH` |
| `assets/three/example/` | `index.html`(import map・`__hf.buildReady`・空の paused timeline)+ `main.js`(hf-seek → コマ → draw)+ `scene.js`(コマごとの job) |

プロジェクトの置き方(**コピー**。シンボリックリンクは書き出しで配信されない):
```
index.html  main.js  scene.js          ← example/ の 3つ
lib/three/                              ← Three.js 本体(three.module.js・three.core.js・addons/)。入手は sources.md
lib/world/                              ← world.js car.js billboard.js camera.js
assets/sky/  assets/tex/                ← 素材(sources.md)
```
example の `import` はこの置き方が前提(`./lib/world/world.js`)。素材のフォルダは `main.js` の `ASSETS` の 1か所。

## world.js
```js
const world = await createWorld(canvas, ["noon"], { assets: "assets", sMin: -150, sMax: 400, fastScale: 0.667,
  road: { cx, hy, length }, signs: { speed: [20], curve: [], mile: [10] }, build: (ctx) => ({ onView(v) {} }) });
world.draw(job);   // 1コマを描く
```
| opts | 意味 |
|---|---|
| `road` | `{ cx(s), hy(s), length }`。道のカーブ(横ずれ m)・起伏(高さ m)・長さ。s = 道を進んだ距離 m(−z に進む)。既定は試作の道(900m 先から曲がり、2650m 付近に丘)。**道を変えるときは、看板の構え・脚(`closeUp` `createRig` `boardCenter`)を作る前に `setRoad(road)` を呼ぶ**。`opts.road` は `createWorld` の中で入るので、それより前に作った構えは既定の道で計算され、止め絵のカメラが看板からずれる(エラーは出ない)。見本は `main.js` の `ROAD` |
| `tod` / `look` | 時間帯・質感の追加と、**名前ごとの丸ごとの置き換え**(1段のまぜ方)。`tod: { noon: { exp: 1.1 } }` と書くと `noon` から `sky` などが消えて止まる(`look` も同じ)。一部だけ変えるなら `viewAt` の `over`(時間帯)か、`{ ...LOOK.L3, vig: 0.7 }` のように広げて渡す。`TOD` の `sky` は `assets/sky/<名前>.jpg`(見える空)と `<名前>_2k.hdr`(光) |
| `sMin` `sMax` | 茂み・電柱・柵を置く範囲(s の m)。**使う範囲だけ**にすると軽い |
| `signs` | 標識を置く s の配列。`speed`(速度制限)・`curve`(カーブ)・`mile`(マイルの標識。英語のマイル表示)。**書かなかった種類は試作の位置に置かれる**(speed 150・1550・2450 / curve 830・1630・2690 / mile 90・690・1890・3000)ので、止め絵に写ることがある。要らない種類は `[]`。止め絵に写らない所に置く(下の `camera.js` の節の「標識が止め絵に写る」) |
| `build(ctx)` | 看板・車を足す。`ctx = { scene, THREE, frame, fg, D, aniso }`。返す `onView(v, tod)` が毎コマ、描く前に呼ばれる |
| `assets` | 素材のフォルダ。`width` `height`(既定 1920 × 1080)・`shadowSize`(既定 4096)・`bushK`(茂みの数の倍率)・`bushShadow`・`fastScale`(速く動くコマの描き先の大きさ。1 = 原寸) |

返す値: `{ draw, shoot, present, warm, skies, scene, renderer, camera, info }`。`info[時間帯]` は HDRI の太陽の向き `az`・高さ `el`(度)。`frame(s)` と `rng(seed)`・`setRoad`・`cx`・`hy` も export する。

### 空と光
- 見える空は 8k JPG、光は 2k HDR。HDR の読み込みは `HDRLoader`(`RGBELoader` は旧名)
- `scene.backgroundRotation.y` と `scene.environmentRotation.y` に**同じ値**を入れる。符号は絵で確かめる
- 太陽の向きは HDR の一番明るい画素から出す(`sunFromHDR`)。`viewAt` が返す `sunAz`(太陽の方位 度。0 は世界の −z = 道の始まりの進む向き。`heading` を足すと回せる)で向きを決められる
- 昼の例(試作): `sunAz -120`(進む向きから左うしろ 120°。看板の面に日が当たり、全天写真に写っている電柱が止め絵に入らない向き)・`over: { sunEl: 38, env: 0.56, sun: 6.0, sunCol: 0xfff5ed, bg: 2.2 }`。HDRI どおりの高い太陽(77°)では看板の面に光が当たらず、38°に下げると面の光が約 3.5 倍
- 地平線: `THREE.Fog` の色を写真の地平線すぐ下の色にして、地面の遠い端を背景に溶かす。それでも遠い丘が霧色の帯になり、写真の柵と二重に見えることがある
- 影: `shadow.bias` は影カメラの near〜far に対する割合。**far 1600m で −0.0005 ≒ 0.8m ずれる**ので −0.00007(約 11cm)、`normalBias` 0.04。止め絵は影の範囲を ±12m に絞り `shadowBias: -0.00002`(3.2cm)。影は 1コマ 1回だけ作り直す(`shadowMap.autoUpdate = false`)
- 影が薄いときは光の配分も疑う: HDRI の環境光の 92% が写真の太陽で、影を作らない光が影を埋めていた(env 1.0→0.56、sun 2.6→4.5 で 影÷日なた 0.94→0.466)。HDR を積分して計算で確かめられる

### 画像の上下(シェーダーで画素を引くとき)
`TextureLoader` で読んだ画像と `CanvasTexture` は `flipY = true`(画像の上の行が v = 1)。`DataTexture` は `flipY = false`(配列の最初の行が v = 0)。上から y 行目の画素は、写真なら `(x/W, 1 − y/H)`、上の行から詰めた DataTexture なら `(x/W, y/H)` で引く。看板の面は `PlaneGeometry` の既定の UV でそのまま正しい向きになる。

### 道・地面・茂み・柵・電柱
- **道**: 幅 7.4m のリボン(`frame(s)` でカーブ・起伏)に `asphalt_02` を 3m で繰り返す。白線・かすれ・わだち・油じみは seed 付き canvas に描き、1mm 上に `polygonOffset` で重ねる
- **地面**: 16m ごとに同じ斑点が並び、俯瞰では格子に見えた。**俯瞰のとき(`v.top`)だけ**別の絵を約 52m・傾けて貼り、30〜120m の明暗むらを乗算の板(`NoColorSpace`・blendSrc `DstColorFactor`・blendDst `ZeroFactor`)で重ねる
- **茂み**: 交差した板の `InstancedMesh`。大きさ 0.9〜2.2 倍・暗い緑を混ぜる。**足すときは別の乱数の別ループにする**(元のループの乱数を引く回数を変えると、他の絵まで変わる)
- **電線**: 俯瞰では 1px の線になるので隠す(`v.top` で自動)
- 立てた茂みの影は、俯瞰の絵ではあり・車の目線の絵ではなし(`bushShadow`)
- 時間帯 `TOD`: `noon`(昼)`golden`(夕方)`sunset` `dusk` `night`。試作で使ったのは noon・golden・night だけ。**`sunset` `dusk` は名前だけで試していない**(素材は `sources.md` にない)。それぞれ `sky` `rot` `exp` `bg` `sun` `sunCol` `env` `fog` `ground` `grade` `sat`

### 1コマの描きかた(`draw(job)`)
`job = { key, viewAt, f, n, shutter, lowRes, sharp, post }` / 黒は `{ black: true }`。
| 値 | 意味 |
|---|---|
| `viewAt(t)` | 時刻 t(コマ単位の小数)の絵の設定。`{ tod, s, lat, h, yaw, pitch, roll, fov, lookAt:[x,y,z], boards, car, top, over, sunAz, shadowAt, shadowHalf, shadowBias, shadowNormalBias, fence, near, … }`。`lookAt` があればその点を見る(yaw・pitch は使わない) |
| `n` `shutter` | 1コマを `n` 回に分けて描いて平均する(動きのぶれ)。`shutter` = シャッターの開いている割合(0.5 = 1/2 コマ)。試作は速い所 8回・遅い所 5回 |
| `key` | **前のコマと同じなら 3D を描き直さず、仕上げだけ掛け直す**(止め絵)。粒子と揺れは止めている間も動く。`null` なら毎コマ描く |
| `lowRes` | 速く動くコマを小さい描き先(`fastScale`)に描いて引き伸ばす。30fps に収めるため |
| `sharp` | 何回かに分けても止め絵と同じ描き先(MSAA あり)に描く。パタパタのカットが止め絵とつながる |
| `post` | `{ flash, zoom, fade, look, frame }`。`look` は LOOK の名前、`frame` は粒子・揺れ・ゆらぎ・ちりの種(コマ番号) |

動きのぶれは「1コマを 8回(遅い所 5回)描いて平均。分ける位置をコマごとに hash でずらす(柵・破線がくしの歯に見えるのを散らす)。途中は HalfFloat の線形で、ACES と sRGB は最後に 1回」。

## camera.js
```js
const rig = createRig({ lane: 1.85, eye: 1.25, cruise: 24.46 / 30, pitchRoad: 6, fovRoad: 40 });
const pose = closeUp(board, { frac: 0.76, dy: -0.30, dx: 0.6 });           // 止め絵の構え { s, lat, h, lookAt, fov }
const legIn = rig.legIn({ U: 90, to: pose, app: 40, appZ: 34 });            // 走る → 看板へ向きながら止まる
legIn.view(u, fAbs)   // → { s, lat, h, lookAt, fov, roll, dir }。viewAt に混ぜる
```
| 部品 | 使い方 |
|---|---|
| `rig.legIn({ U, to, app, appZ })` | 走っている所から、終わりの `app` コマで止まりながら看板へ向く |
| `rig.legG({ U, from, to, dist, rel, app, relZ, appZ, bankRel, bankApp })` | 看板から看板へ(止め絵 → 道 → 次の止め絵を 1本の弧に)。`from` は `pushed(pose)` |
| `rig.legOut({ from, rel, relZ, tAcc })` | 止め絵から道へ向き直り、走る速さまで `tAcc` コマで加速 |
| `rig.walk(leg, U)` | 向きの速さ・画角の変わり方・進む速さの最大を数で出す(激しすぎないかの確認) |
| `closeUp(def, { stopBack: 35, frac, dx, dy })` | 看板の `stopBack` m 手前から、面が画面の幅の `frac` を占める画角で撮る構え |
| `FLASH` `FADE_IN` `PUSH` `pushed` `shake` | カシャの白(7コマ)・黒からの入り(6コマ)・止めている間の寄り 0.02・寄りきった構え・手持ちの揺れ |

- 寄りも引きも **smoothstep で始めと終わりの速さ 0 の 1本の弧**。向きは slerp、画角は ln tan(fov/2) で補間する
- 試作の値(G1): legG は U 60・rel 24・app 40・relZ 30・appZ 34・fovRun 40・bankRel 0.3・bankApp −0.4。legIn は U 60・app 40・appZ 34。legOut は rel 24・relZ 30・tAcc 40。「激しい」と言われた後の最大値は、向き 113→39°/秒、画角 0.219→0.060/コマ(ln tan の差)
- 看板の間は 80m を 1小節。2拍で 80m は速すぎた
- 止めている間は 1.00→1.02 倍(`PUSH`)。**走り出しは寄りきった画角から始める**(`pushed`。でないと 2% 戻る)
- カシャ: 0〜1コマで白、7コマで戻す(`FLASH`)。手持ちの揺れはカシャで 0
- 止める直前に次の看板が端からのぞく → 止め絵で見る点を 0.45〜0.6m 右へずらす(`dx`)
- 標識が止め絵に写る → 止め絵カメラの 7〜15m 先に物を置かない。**置き場所は看板の位置から式で出す**(看板を動かしたあとも古いままにならない)
- 走り出しの 1〜3コマで看板が段々に見えるのはサンプル数不足(既知)

### 俯瞰の絵(車を上から)
`viewAt` が `top: true` を返すと、地面の足し物・電線が俯瞰用に切り替わる(上の「道・地面・茂み・柵・電柱」)。カメラの値は試作のもの(`assets/three/reference-t038/timeline.js` の `AIR` と `air()`。この Mac の中にだけある。値はコードからの写しで、新しく決めた値ではない):
- 高さ 46→36m・車のうしろ −4→62m(`back` の負は車の**前**。−4 は車の 4m 前)・道の中心から右へ 1.85→8m・道の向きから左へ 25→5°・車を画面のまん中より 5.5→7.5° 下に置く(見下ろす角度は高さと距離から式で出す)・画角 30・`near: 5`・`top: true`
- `car: { s, lat, color }` と `shadowS` = 車の位置・`over: { sunEl: 38, env: 0.56, sun: 4.5, sunCol: 0xfff5ed }`・手持ちの揺れ 1.5 倍・`flapMode: "flat"`・車が主役なので原寸で描く(`lowRes` なし)
- **動き方**: 各値は `a[0] + (a[1] − a[0]) × k`。`k = sm((t − f0)/(f1 − f0), 0.1, 1.15) / sm(1, 0.1, 1.15)`(`sm` = smoothstep。`sm(x, a, b) = t²(3 − 2t)`、`t = clamp((x − a)/(b − a), 0, 1)`)。カットの頭から 10% までは動かず、終わりは止まりきらない(次のカットへ速さを残したままつながる)
- **車の位置**: `cs = 次の走りの脚の s0 − cruise × (f1 − t)`。車は走る速さで進み、カットの終わりに次の脚の頭の位置に着く。カメラの `s = cs − back`
- **見下ろす角度**: `pitch = max(−89, off − atan2(h, back) / D)`(`D` = π/180。下限 −89°)。手持ちの揺れの倍率 `shakeK` は pitch・yaw・roll に掛ける
- **書き出し**: `shutter: 0.5`・`fast: false`(原寸)
- 試作のカットの長さは 3小節(約 180コマ = 約 6秒)
- **太陽の強さが 2つある**: 俯瞰は 4.5、車の目線の絵は 6.0。試作のコメント: 「4.5 と 6.0 を比べて、車の目線の絵を 6.0 に決めた」

## HyperFrames とのつなぎ
GSAP の `onUpdate` 方式(`photoscene.js` など)とは別。`example/index.html` と `main.js` のとおり。
1. **import map** で three(ローカルの `lib/three/`)を読む。CDN は使わない
2. `hf-seek` の `e.detail.time` → `floor(t × 30 + 1e-4)` のコマを描く。**自分で時計を持たない**。同じコマは描き直さない
3. 準備は `window.__hf.buildReady["id"] = Promise`(素材の読み込み・フォント・シェーダー準備が終わったら resolve)。`window.__timelines["id"]` は空の paused timeline を置くだけ。0.9.104 で動作確認済み
4. canvas 1枚・renderer 1つで全カット(コンテキスト上限を避ける)。`preserveDrawingBuffer: true`・`setPixelRatio(1)`・`shadowMap.autoUpdate = false`(`createWorld` が設定済み)
5. **ウォームアップ**: 起動時に区間ごとに 1コマずつ描いて、シェーダーを先にコンパイルする(最初の 1コマで固まらない)
6. 決定論: `Math.random` `Date.now` `requestAnimationFrame` を使わない。乱数は seed 付き(`rng(seed)`)。絵はコマ番号だけで決まる
7. フォント・字の検査は `billboard-3d.md`

### 30fps に収める(Studio で再生できる軽さ)
- 茂みは使う範囲だけ(`sMin` `sMax`)・影は 1コマ 1回
- 速く動くコマは 2/3 の描き先で引き伸ばす(`fastScale: 0.667`。試作で 100ms → 20〜22ms、Apple M4)
- 読む看板と止め絵は原寸 MSAA。**描き先はカットのつながりでそろえる**(変えるとやわらかさが変わる)
- 車のカットは車が主役なので原寸

### 確認
- `npx --yes hyperframes@<プロジェクトの版> check` と snapshot(`--at` の秒)。版はプロジェクトの決まりに従う(試作は 0.9.104)
- **snapshot を逆順で 2回撮り、md5 が一致すること**。変えていないコマが前の版と md5 一致することも毎回確認する
- 直す前の絵が撮り直されず残ることがある → ファイルの更新時刻と撮った時刻を比べる
