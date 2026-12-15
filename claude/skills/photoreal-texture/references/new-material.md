# 素材を足す

`PhotoTex.create` に `frag`(GLSL の本体)を渡すと、共通部分(ノイズ・点光源・影・法線)を使って新しい素材を書ける。
何度も使うものになったら `phototex.js` の `FRAG` と `DEFAULTS` に移す。

## 考え方の順番
1. **実物を言葉にする**: 何でできていて、どこが盛り上がり、どこに汚れや色が溜まるか。写真を見られるなら見る
2. **高さ `hgt(p)` を書く**: 大きなうねり(`fbm(q*.003)`)→ 素材の構造(織り目・折り目)→ 細かい凹凸、の順に足す。細かい凹凸はわずかに
3. **色**: 1色 + 広いムラ + 構造に沿った色の差。均一な所を残さない
4. **光**: `lit(normalAt(p,px), p, shin)` の `.x` を色に掛け、`.y` に小さな係数(0.015〜0.06)を掛けて足す
5. **縁**: 輪郭をノイズで少し崩す。面取りを太くすると画像編集ソフトの「ベベル」に見える
6. 1920×1080 の snapshot を原寸で見て直す。**最初の版は、たいてい凹凸が強すぎ・形が揃いすぎ・明るさが揃いすぎ**

## 使えるもの(共通部分)
| 名前 | 中身 |
|---|---|
| `pos()` | このピクセルの位置(素材の単位、左上が原点) |
| `unitPx()` | 1px が何単位か |
| `uSize` `uSeed` `uLamp` `uLampColor` | 大きさ・seed・ランプ |
| `gn(p)` `fbm(p, n)` `hsh(p)` `h1(p)` | ノイズ(−1〜1)・重ねたノイズ・乱数 vec2(−1〜1)・乱数(0〜1) |
| `mx(c, t, k)` | 色 c を t に k だけ寄せる |
| `rbox(p, r)` | 角丸の四角までの距離(内側が負) |
| `castShadow(p, lift, r)` | 机に落ちる影 |
| `lit(n, p, shin)` | 点光源の光。x=拡散光 y=反射光 |

- 出力 `o` は乗算済みアルファ(`vec4(c*a, a)`)
- `normalAt` は共通部分に入っていない(`hgt` が要るため)。使うときは `hgt` の後に自分で書く:
  `vec3 normalAt(vec2 p,float px){float h=hgt(p);return normalize(vec3(-vec2(hgt(p+vec2(px,0))-h,hgt(p+vec2(0,px))-h)/px,1.));}`
- `frag` に足した uniform は `uniforms` に初期値を書き、`draw({ uniforms: { … } })` で動かす
- 時間が要るときは uniform で受け取る。シェーダーの中で前のコマの結果は使えない

## 例: 水彩のにじみ(出発点)
描けることは確認済み。縁と色だまりは水彩らしいが、内側がやや平らなので、使う場面に合わせて色を2色にするなど詰める。
色が紙に染み広がる。`uGrow` を 0→1 に動かす。乾いた水彩は**縁に色が溜まる**のが本物らしさの鍵。

```js
const wash = await PhotoTex.create(canvas, {
  seed: 21, size: [1920, 1080],
  uniforms: { uGrow: 0, uInkCol: [0.36, 0.5, 0.56] },
  frag: `
uniform float uGrow; uniform vec3 uInkCol;
void main(){
  vec2 p=pos(),q=p+uSeed;
  vec2 w=vec2(fbm(q*.004,4),fbm(q*.004+31.,4))*260.;
  float d=length((p+w-uSize*.5)/vec2(1.35,1.))/uSize.y;   // 中心からの距離をノイズでゆがめる
  float edge=uGrow*.62+.05*fbm(q*.02,4);                  // にじみの先端
  float k=edge-d;                                         // 正なら濡れている
  float body=smoothstep(0.,.012,k);
  float rim=exp(-max(k,0.)/.010)*body;                    // 縁に溜まった色
  float back=smoothstep(.02,.25,fbm(q*.006+w*.004,5));    // 水が戻って薄くなった所
  float grain=.5+.5*gn(q*.55);                            // 紙の目に沈んだ顔料
  float a=body*(.42-.16*back+.10*fbm(q*.012,4)+.07*grain)+rim*.34;
  a=clamp(a,0.,1.)*smoothstep(0.,.04,uGrow);
  o=vec4(uInkCol*(1.-.35*rim)*a,a);}`,
});
tl.to(s, { grow: 1, duration: 3, ease: "power2.out" }, 0);   // paint の中: wash.draw({ uniforms: { uGrow: s.grow } })
```
