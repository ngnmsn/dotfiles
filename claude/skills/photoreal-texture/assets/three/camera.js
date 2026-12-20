// カメラの動き。看板へ寄る(legIn)・止め絵から次の看板へ(legG)・止め絵から道へ戻る(legOut)の弧、止め絵の構え(closeUp)、手持ちの揺れ(shake)、カシャの白(FLASH)。
// 3D の看板の試作(T038)の timeline.js から、映像の中身(時間割・文言・人名)を外して作り直したもの。単位: 時間 = コマ(30fps)、距離 = m、角度 = 度。
// 寄りも引きも「smoothstep で始めと終わりの速さ 0 の 1本の弧」。向きは slerp、画角は ln tan(fov/2) で補間する(速さが一定に見える)。
import * as THREE from "three";
import { frame } from "./world.js";
import { closeUp as closeUpOf, camPos as camPosOf } from "./billboard.js";

export const D = Math.PI / 180;
export const sm = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const smI = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * t - t * t * t * t / 2; };   // smoothstep を 0〜t で積分したもの(加速の途中の進んだ距離)
export const lnTan = (fov) => Math.log(Math.tan(fov * D / 2)), fovOf = (ln) => 2 * Math.atan(Math.exp(ln)) / D;
const UP = new THREE.Vector3(0, 1, 0);
const V = (a) => new THREE.Vector3(...a);
export function slerp(a, b, t) {   // 2つの単位ベクトルの球面補間
  const w = Math.acos(Math.min(1, Math.max(-1, a.dot(b))));
  if (w < 1e-6) return a.clone();
  const s = Math.sin(w);
  return a.clone().multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(b, Math.sin(t * w) / s).normalize();
}

// カシャ: 止め絵の 0〜1コマ目を白く飛ばし、7コマ目で元に戻る。post.flash にコマごとに渡す
export const FLASH = [0.85, 0.6, 0.417, 0.267, 0.15, 0.067, 0.017];
// 黒からの入り(6コマ)。post.fade に渡す
export const FADE_IN = [0.12, 0.3, 0.52, 0.72, 0.88, 0.97];
// 止めている間の寄り(1.00 → 1 + PUSH 倍)。post.zoom に渡す。走り出しは寄りきった画角から始める(pushed)
export const PUSH = 0.02;
export const pushed = (p, k = 1 + PUSH) => ({ ...p, fov: 2 * Math.atan(Math.tan(p.fov * D / 2) / k) / D });

// 手持ちの揺れ(コマ f の関数。角度は度、y は m)。止め絵は描き直さないので、揺れは仕上げ(post.frame から LOOK の weave)が担う
export function shake(f) {
  const t = f / 30, s = (a, hz, ph) => a * Math.sin(2 * Math.PI * hz * t + ph);
  return { pitch: s(0.06, 0.31, 1.3) + s(0.035, 0.83, 4.1) + s(0.012, 2.9, 0.7), yaw: s(0.05, 0.23, 2.2) + s(0.03, 0.71, 5.0), roll: s(0.05, 0.19, 0.4) + s(0.02, 1.1, 3.3), y: s(0.006, 0.9, 2.6) };
}
export const NOSHAKE = { pitch: 0, yaw: 0, roll: 0, y: 0 };

// 止め絵の構え。看板の stopBack m 手前から、面が画面の幅の frac を占める画角で撮る。
// dx = 見る点を看板の右へずらす量(m。走っている間に次の看板が端からのぞくのを避ける。0.45〜0.6)、dy = 上下(m)。
// 戻り値 { s, lat, h, lookAt, fov }。world.draw の viewAt が返す値のもとになる
export function closeUp(def, o = {}) { return closeUpOf(def, def.s - (o.stopBack ?? 35), o); }
export const camPos = camPosOf;

// ---- 走りの設定。rig = createRig({ lane, eye, cruise, pitchRoad, fovRoad })。lane = 右車線の中央(道の中心から m)・eye = 目の高さ・cruise = 走る速さ(m/コマ。24.46/30 = 時速 88km)
// pitchRoad = 走っているときの上向き(度)・fovRoad = 走っているときの縦の画角(度)
// 各 leg の view(u, fAbs, { noShake }) は、脚の u コマ目の絵の設定 { s, lat, h, lookAt, fov, roll, dir } を返す。fAbs = 曲(全体)のコマ(揺れの位相)。fast(u) = 小さい描き先で描いてよいコマか
export function createRig({ lane = 1.85, eye = 1.25, cruise = 24.46 / 30, pitchRoad = 6, fovRoad = 40 } = {}) {
  const roadDirAt = (fr) => fr.f.clone().multiplyScalar(Math.cos(pitchRoad * D)).addScaledVector(UP, Math.sin(pitchRoad * D));
  const eyeAt = (s, sh, amp) => { const fr = frame(s), p = fr.c.clone().addScaledVector(fr.r, lane); p.y += eye + sh.y * amp; return { fr, p }; };
  const shaken = (dir, sh, amp) => {
    const right = new THREE.Vector3().crossVectors(dir, UP).normalize(), upv = new THREE.Vector3().crossVectors(right, dir);
    return dir.clone().addScaledVector(right, Math.tan(sh.yaw * amp * D)).addScaledVector(upv, Math.tan(sh.pitch * amp * D)).normalize();
  };
  const out = (s, p, dir, fov, roll, h) => { const la = p.clone().addScaledVector(dir, 100); return { s, lat: lane, h, lookAt: [la.x, la.y, la.z], fov, roll, dir }; };

  // legG: 看板から看板へ(止め絵 → 道 → 次の止め絵を 1本の弧に)。from = 寄りきった止め絵の構え(pushed)・to = 次の止め絵の構え・dist = 進む距離
  // U = 長さ・rel = 道へ向き直る長さ・app = 次の看板へ向く長さ・relZ/appZ = 画角が替わる長さ(コマ)・bankRel/bankApp = 傾き(度)
  // 試作の値(G1): U 60・rel 24・app 40・relZ 30・appZ 34・fovRun 40・bankRel 0.3・bankApp −0.4(最大 向き 39°/秒・画角 0.060/コマ)
  function legG({ U, from, to, dist, rel, app, relZ, appZ, fovRun = fovRoad, bankRel = 0.3, bankApp = -0.4, shakeK = 3 }) {
    const s0 = to.s - dist, lnR = lnTan(fovRun), lnB = lnTan(to.fov), lnA = lnTan(from.fov), dStop = V(from.lookAt).sub(V(camPos(from.s, lane, eye))).normalize(), tB = V(to.lookAt);
    const view = (u, fAbs, o = {}) => {
      u = Math.min(U, Math.max(0, u));
      const s = s0 + dist * sm(u, 0, U), sh = o.noShake ? NOSHAKE : shake(fAbs), e1 = sm(u, 0, rel), e2 = sm(u, U - app, U);
      const fov = fovOf(lnA + (lnR - lnA) * sm(u, 0, relZ) + (lnB - lnR) * sm(u, U - appZ, U));
      const amp = shakeK * (fov / fovRoad) * Math.min(sm(u, 0, 1.5 * rel), 1 - sm(u, U - app / 2, U));
      const { fr, p } = eyeAt(s, sh, amp);
      let dir = slerp(dStop, roadDirAt(fr), e1);
      if (e2 > 0) dir = slerp(dir, tB.clone().sub(p).normalize(), e2);
      dir = shaken(dir, sh, amp);
      return out(s, p, dir, fov, bankRel * 4 * e1 * (1 - e1) + bankApp * 4 * e2 * (1 - e2) + sh.roll * amp, eye + sh.y * amp);
    };
    return { U, s0, dist, view, fast: (u) => u >= 3 && sm(u, U - app, U) < 0.6 };
  }
  // legIn: 走っている所から、終わりの app コマで止まりながら看板へ向く。試作の値(G1): U 60・app 40・appZ 34・fovRun 40
  function legIn({ U, to, app, appZ, fovRun = fovRoad, shakeK = 3 }) {
    const dist = cruise * (U - app / 2), s0 = to.s - dist, lnR = lnTan(fovRun), lnB = lnTan(to.fov), tB = V(to.lookAt);
    const view = (u, fAbs, o = {}) => {
      u = Math.min(U, Math.max(0, u));
      const x = Math.min(1, Math.max(0, (u - (U - app)) / app)), s = s0 + cruise * (Math.min(u, U - app) + app * (x - smI(x)));
      const sh = o.noShake ? NOSHAKE : shake(fAbs), e2 = sm(u, U - app, U), fov = fovOf(lnR + (lnB - lnR) * sm(u, U - appZ, U));
      const amp = shakeK * (fov / fovRoad) * (1 - sm(u, U - app / 2, U));
      const { fr, p } = eyeAt(s, sh, amp);
      let dir = roadDirAt(fr);
      if (e2 > 0) dir = slerp(dir, tB.clone().sub(p).normalize(), e2);
      dir = shaken(dir, sh, amp);
      return out(s, p, dir, fov, -0.3 * 4 * e2 * (1 - e2) + sh.roll * amp, eye + sh.y * amp);
    };
    return { U, s0, dist, view, fast: (u) => sm(u, U - app, U) < 0.6 };
  }
  // legOut: 止め絵から道へ向き直り、走る速さまで上げる(tAcc コマで加速)。試作の値(G1): rel 24・relZ 30・tAcc 40・fovRun 40
  function legOut({ from, rel, relZ, tAcc, fovRun = fovRoad, shakeK = 3 }) {
    const lnR = lnTan(fovRun), lnA = lnTan(from.fov), dStop = V(from.lookAt).sub(V(camPos(from.s, lane, eye))).normalize();
    const view = (u, fAbs, o = {}) => {
      u = Math.max(0, u);
      const s = from.s + cruise * (u <= tAcc ? tAcc * smI(u / tAcc) : tAcc / 2 + (u - tAcc)), sh = o.noShake ? NOSHAKE : shake(fAbs), e1 = sm(u, 0, rel);
      const fov = fovOf(lnA + (lnR - lnA) * sm(u, 0, relZ)), amp = shakeK * (fov / fovRoad) * sm(u, 0, 1.5 * rel);
      const { fr, p } = eyeAt(s, sh, amp);
      const dir = shaken(slerp(dStop, roadDirAt(fr), e1), sh, amp);
      return out(s, p, dir, fov, 0.25 * 4 * e1 * (1 - e1) + sh.roll * amp, eye + sh.y * amp);
    };
    return { view, fast: (u) => u >= 3 };
  }
  // 脚の動きの数値(向きの速さ °/コマ・画角の変わり方 ln tan の差/コマ・進む速さ m/コマ)。激しすぎないかを数で確かめる(揺れなし)
  function walk(leg, U) {
    let pv = null, mA = 0, mZ = 0, mV = 0;
    for (let u = 0; u <= U; u++) {
      const v = leg.view(u, 0, { noShake: true });
      if (pv) { mA = Math.max(mA, Math.acos(Math.min(1, v.dir.dot(pv.dir))) / D); mZ = Math.max(mZ, Math.abs(lnTan(v.fov) - lnTan(pv.fov))); mV = Math.max(mV, v.s - pv.s); }
      pv = v;
    }
    return { ang_deg_per_frame: +mA.toFixed(3), lnfov_per_frame: +mZ.toFixed(4), speed_m_per_frame: +mV.toFixed(3) };
  }
  return { legG, legIn, legOut, walk, lane, eye, cruise };
}
