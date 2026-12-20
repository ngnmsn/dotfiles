# 素材の入手・準備・出典

画像・HDR などの大きな素材は**スキルに入れない**。プロジェクトの `assets/` に置き、出典と権利を `CREDITS.md` に書く。外部の素材は **CC0 / パブリックドメインのものに限る**(上映・納品の決まりに従う)。フォントは OFL など商用の上映に使えるもの。

## どこから取るか
- **Poly Haven**(CC0): `https://api.polyhaven.com/files/<名前>` の JSON から URL を得る。
  - 土 `dirt_floor`・`sandy_gravel_02`・`brown_mud_dry`、道 `asphalt_02`、草 `grass_ground`: `diff`(色)・`nor_gl`(法線)の 2k jpg
  - 壁: 漆喰 `blue_plaster_weathered`・板壁 `blue_painted_planks` `white_planks_clean`・はがれたペンキ `peeling_painted_wall`
  - 空(HDRI): 雲が少なく濃い青 `rural_asphalt_road`(8k)・午後 `qwantani_late_afternoon_puresky`・夕焼け `pink_sunrise`(8k。低い太陽)・`kloofendal_48d_partly_cloudy_puresky`(4k。雲が少ないと平らな青になる)
- **パブリックドメインの写真**(道・荒野の遠景): 米国議会図書館 Highsmith Archive(Wikimedia Commons の `{{PD-Highsmith}}`)。LOC 本体のページは自動アクセスで開けないことがある。**権利の最終確認は人がブラウザで 1 度見る**(出典欄の "No known restrictions on publication")。Commons の表記だけで進めたときは、CREDITS に「LOC の原ページは未確認」と書く
- Unsplash 由来の人物写真(テスト用)は、Commons で CC0 のものを**プロジェクトの外**で使う。コミットしない

## 全編 3D(`three-world.md`)で使った素材
| 素材 | 元 | 権利 |
|---|---|---|
| 昼の空 `nowhere_road.jpg`・`nowhere_road_2k.hdr` | Poly Haven「Nowhere Road」 https://polyhaven.com/a/nowhere_road | CC0 |
| 夕方の空 `goegap_road.jpg`・`goegap_road_2k.hdr` | Poly Haven「Goegap Road」 https://polyhaven.com/a/goegap_road | CC0 |
| 夜の空 `rogland_clear_night.jpg`・`rogland_clear_night_2k.hdr` | Poly Haven「Rogland Clear Night」 https://polyhaven.com/a/rogland_clear_night | CC0 |
| 路面 `asphalt_02`・路肩 `sandy_gravel_02`・地面 `gravelly_sand`(各 `_diff_2k.jpg` `_nor_gl_2k.jpg` `_arm_2k.jpg`) | Poly Haven の同名のテクスチャ | CC0 |
| `lib/three/`(Three.js 0.187.0) | MIT。`LICENSE` を一緒に置く | MIT |
| 文字 | Noto Sans JP(HyperFrames に入っている物) | OFL |
| 車・看板・標識・柵・電柱・茂み | 素材なし(コードで作った形) | — |

置き場所: `assets/sky/<名前>.jpg`・`assets/sky/<名前>_2k.hdr`・`assets/tex/<名前>_diff_2k.jpg` など。空の jpg と hdr を取り直す URL:
- `https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/<名前>.jpg`
- `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/<名前>_2k.hdr`
- テクスチャは `https://api.polyhaven.com/files/<名前>` の JSON から `diff` `nor_gl` `arm` の 2k jpg の URL を得る

**Three.js 0.187.0(MIT)の入手**: npm の `three@0.187.0`(`npm pack three@0.187.0` で取り出せる)。試作の `lib/three/` は `three.module.js`・`three.core.js`・`LICENSE` と、使う addon だけ(`addons/loaders/HDRLoader.js`)。取り出し元(`three@0.187.0` の npm パッケージ。試作の物と md5 が一致することを確かめた): `package/build/three.module.js` → `lib/three/three.module.js` / `package/build/three.core.js` → `lib/three/three.core.js` / `package/examples/jsm/loaders/HDRLoader.js` → `lib/three/addons/loaders/HDRLoader.js` / `package/LICENSE` → `lib/three/LICENSE`。手順: スクラッチ(プロジェクトの外の新しい空のフォルダ)で `npm pack three@0.187.0` → `tar xzf three-0.187.0.tgz` → 上の 4つをコピー。コピーして置き、import map でローカルの `lib/three/` を指す(CDN は使わない)。サイズの大きい素材(試作では HDRI・テクスチャで 181MB)はスキルに入れない。

## 準備(縮小・タイル化)
| 素材 | 準備 |
|---|---|
| 地面の小さい素材(`RS_TEX` の 8 枚) | 256px に縮める(`ffmpeg -i in.jpg -vf scale=256:-1 rs_xxx.jpg`)。看板の描画(地面の影の計算)に必要だが画面にはほぼ出ない |
| 路面・路肩・土(`driveplane` の `Asph` `Grav` `Dirt`) | 2048px。走る映像で画面に出る |
| 道・荒野の写真(`Photo`) | 3840px に縮める。`front` は消失点(`uSrcVP`)と道の幅(H)を写真から測る(`drive-wall.md`) |
| 壁 | 3072px |
| 空の HDRI | **`scripts/hdr-tiles.mjs` で分ける**(下) |

### HDRI のタイル化
8k の `.hdr` は 41MB あり、そのまま置くとコミットもブラウザの読み込みも重い。空の写真は映る範囲しか使わないので、元の解像度のまま映る範囲だけ残すと 1 点 10MB 以下になる(見た目は変わらない。8k を 4k に落とすと雲の輪郭が甘くなる)。
```
node hdr-tiles.mjs in.hdr assets/sky/sky-a 120,200,0,45 0,360,45,90,2
#   タイル = az0,az1,el0,el1[,縮小倍率]   角度は度。az は HDRI の横位置(0〜360)、el は地平から上の仰角
#   出力: sky-a-env.hdr(全天 1024×512・光の計算用。地平より下は行ごとの平均色)・sky-a-t1.hdr ...(タイル。最大 3)・sky-a.json
#   SUN_EL_MAX=35 を付けると、その仰角より上は太陽の探索から外す(惑星・月の明るい点を太陽と取り違えない)
#   PREVIEW=out.ppm を付けると、確認用の上半分の画像を出す
```
`roadscene.create` の `sky.hdr` に `.json` を渡す。映る範囲(向き・仰角)をカメラの向きから先に決めてタイルを切る。広げすぎるとタイルが 10MB を超える。`sky.small: true`(`alpha` の看板)は光だけに使う。

## 出典の書き方(`CREDITS.md`)
1 行 1 素材: `ファイル | 元素材の名前・作者・URL(縮小・タイル化したことも) | ライセンス(CC0 など。確認した根拠) | 用途`。権利が未確認のものは、そう書いて、納品前の確認項目に残す。人の名前・住所などの個人情報は書かない。

## サイズの目安
素材を足すたびに `du -sh assets/*` を見る。コミットするなら 1 ファイル数 MB まで。HDRI の元(8k)はプロジェクトに置かない。使わなくなった素材は消す(`CREDITS.md` からも)。
