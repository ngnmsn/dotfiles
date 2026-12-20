// 見本の場面(約 10秒 = 300コマ): 黒から入る → 走る → 看板に寄る → カシャ(白く飛ぶ)→ 止める(ごくゆっくり寄る)。
// 試作の timeline.js の jobAt と同じ形で、world.draw に渡す job をコマごとに返す。絵はコマ番号だけで決まる。
import { createRig, closeUp, pushed, FLASH, FADE_IN, PUSH } from "./lib/world/camera.js";
import { flapTiming } from "./lib/world/billboard.js";

export const TOTAL = 300;
const RUN = 90;                                   // 走って看板に寄る長さ(コマ)。カシャは 90 コマ目
export const LOOK_NAME = "L3";                    // 質感(none / L1 弱 / L2 中 / L3 強)

// 看板 1枚。s = 道を進んだ距離。面の絵は main.js が canvas に描いて def.cards(フラップ)か def.faceCanvas(1枚の面)に入れる
export const BOARD = { id: "A", s: 140, lat: 15, toe: 14, W: 12, H: 6, bottom: 5.0, trim: "#213a31", seed: 3 };

// 昼の光(試作で選んだ値。太陽を進む向きの左うしろ 120°・高さ 38°に下げ、全天の光を弱め、太陽を強くする)
const NOON = { tod: "noon", sunAz: -120, over: { sunEl: 38, env: 0.56, sun: 6.0, sunCol: 0xfff5ed, bg: 2.2 } };

void pushed;   // 看板から看板へ進む脚(rig.legG)・止め絵から道へ戻る脚(rig.legOut)を足すときは、止め絵の構えを pushed(POSE) にして渡す
const rig = createRig();
let POSE = null, LEG = null;
function setup() {
  if (POSE) return;
  POSE = closeUp(BOARD, { frac: 0.76, dy: -0.30, dx: 0.6 });                      // 看板の 35m 手前から、面が画面の幅の 76% を占める構え
  LEG = rig.legIn({ U: RUN, to: POSE, app: 40, appZ: 34 });                         // 走る → 看板へ向きながら止まる
}
export const board = () => (setup(), BOARD);

// 区間: 0〜89 走って寄る(面は 1枚の絵 flat)/ 90 カシャ → 止め(板 1枚ずつの面 tiles。メッセージ 1)/ FLAP0〜FLAP1 パタパタ(4回に分けて止め絵と同じ描き先に描く)/ FLAP1〜 止め(メッセージ 2)
// パタパタの長さは、いちばん遅い板が止まりきる時刻(flapTiming().lastSettled)+ 1コマ(試作は 33コマ)。短いと、はね返りの途中で止まった絵に飛ぶ
// 止めている間の寄りは、3つの止め(止め・パタパタ・止め)を通して 1本
const FLAP0 = 120, FLAP1 = FLAP0 + Math.ceil(flapTiming().lastSettled) + 1;
const zoomAt = (g) => 1 + PUSH * (g - RUN) / (TOTAL - RUN);

// コマ g の job を返す。{ key, viewAt, f, n, shutter, lowRes, sharp, post }。key が同じなら world.draw は 3D を描き直さず仕上げだけ掛け直す
export function jobAt(g, quality = { n: 8, nSlow: 5 }) {
  setup();
  g = Math.min(TOTAL - 1, Math.max(0, Math.floor(g)));
  if (g < RUN) {
    const view = (t) => { const v = LEG.view(t, t); return { ...NOON, boards: ["A"], ...v, flapMode: "flat", flapT: 0, car: { s: v.s + 30, lat: rig.lane, color: "#9cc0c6" } }; };   // t = コマ(小数)。車は 30m 前を走る
    const fast = LEG.fast(g);
    return { key: null, viewAt: view, f: g, n: fast ? quality.n : Math.min(quality.n, quality.nSlow), lowRes: fast, shutter: 0.5,
      post: { frame: g, look: LOOK_NAME, fade: g < FADE_IN.length ? FADE_IN[g] : 1, zoom: 1 } };
  }
  const d = g - RUN, pose = { ...NOON, ...POSE, boards: ["A"], shadowAt: POSE.lookAt, shadowHalf: 12, shadowBias: -0.00002, shadowNormalBias: 0.01, flapMode: "tiles" };   // 止め絵: 影の範囲を ±12m に絞り、bias を 3.2cm に
  const post = { flash: d < FLASH.length ? FLASH[d] : 0, zoom: zoomAt(g), frame: g, look: LOOK_NAME };
  if (g >= FLAP0 && g < FLAP1) return { key: null, viewAt: (t) => ({ ...pose, flapT: t - FLAP0 }), f: g, n: 4, shutter: 0.5, sharp: true, post };
  const ft = g < FLAP0 ? 0 : 400;
  return { key: "stop:A:" + ft, viewAt: () => ({ ...pose, flapT: ft }), f: g < FLAP0 ? RUN : FLAP1, n: 1, post };
}
