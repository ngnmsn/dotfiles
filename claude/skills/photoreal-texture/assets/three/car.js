// 車(丸い昔の小さな車)。
// (1960年代の、うしろにエンジンのある軽自動車のような形。長さ 3.00m・幅 1.30m・高さ 1.36m)。素材は使わない(コードで形と色を作る)。
// ロゴ・エンブレム・車名・ナンバーの字は描かない。
// 車体 = 角の丸い四角(スーパー楕円)の断面 20個を、なめらかにつないで張った 1つの面。窓・タイヤのまわり・うしろの格子は、同じ面を色分けして作る(別の箱を足さないので、つなぎ目が出ない)。
// ライト・バンパー・ミラー・車輪・字のない板は別の部品。車の下には暗いにじみを 1枚敷く。
import * as THREE from "three";

// 断面の表: [x(うしろ 0 → 前 3.00), 下 yb, 上 yt, 半分の幅 hw, 丸み n]
const SECTIONS = [
  [0.000, 0.47, 0.53, 0.03, 2.4], [0.025, 0.39, 0.66, 0.34, 2.4], [0.10, 0.31, 0.78, 0.48, 2.4], [0.25, 0.24, 0.89, 0.57, 2.4],
  [0.45, 0.20, 0.97, 0.62, 2.6], [0.64, 0.18, 1.07, 0.64, 2.8], [0.84, 0.17, 1.20, 0.648, 3.0], [1.04, 0.17, 1.30, 0.65, 3.0],
  [1.28, 0.17, 1.345, 0.65, 3.0], [1.55, 0.17, 1.36, 0.65, 3.0], [1.80, 0.17, 1.345, 0.65, 3.0], [1.98, 0.17, 1.30, 0.65, 3.0],
  [2.13, 0.17, 1.14, 0.65, 3.0], [2.28, 0.17, 0.95, 0.645, 3.0], [2.42, 0.175, 0.885, 0.635, 2.8], [2.60, 0.19, 0.84, 0.61, 2.6],
  [2.76, 0.23, 0.775, 0.555, 2.4], [2.89, 0.30, 0.68, 0.46, 2.4], [2.965, 0.38, 0.585, 0.33, 2.4], [3.000, 0.45, 0.51, 0.03, 2.4],
];
const SUB = 8, NR = (SECTIONS.length - 1) * SUB + 1, NP = 72, L = 3.0;   // NR = 輪の数(153)、NP = 輪 1本の点の数
const sgnPow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

// 表の行の間を Catmull-Rom でつなぎ、輪 153本分の [x, yb, yt, hw, n] を返す
function rings() {
  const out = [], at = (i) => SECTIONS[Math.min(SECTIONS.length - 1, Math.max(0, i))];
  for (let r = 0; r < NR; r++) {
    const i = Math.min(SECTIONS.length - 2, Math.floor(r / SUB)), t = r === NR - 1 ? 1 : (r % SUB) / SUB, p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), row = [];
    for (let k = 0; k < 5; k++) row.push(0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t));
    out.push(row);
  }
  return out;
}

export function buildCar({ scene, frame }, opt = {}) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(opt.color || "#d9d2bf"), metalness: 0, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.22 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1e262b, metalness: 0, roughness: 0.10, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.5 });
  const arch = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 });
  const grille = new THREE.MeshStandardMaterial({ color: 0x4a4740, roughness: 0.8, metalness: 0.2 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd9dcdf, metalness: 1, roughness: 0.22 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.95 });
  const lamp = new THREE.MeshPhysicalMaterial({ color: 0xf2f0e6, roughness: 0.12, clearcoat: 1 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: 0.4 });
  const plate = new THREE.MeshStandardMaterial({ color: 0xe6e2d4, roughness: 0.6 });

  // ---- 車体 ----
  const R = rings(), pos = [], ringIdx = (r, j) => r * NP + (j % NP);
  for (let r = 0; r < NR; r++) {
    const [x, yb, yt, hw, n] = R[r], yc = (yb + yt) / 2, hh = (yt - yb) / 2;
    for (let j = 0; j < NP; j++) { const th = 2 * Math.PI * j / NP, c = Math.cos(th), s = Math.sin(th); pos.push(x - L / 2, yc + hh * sgnPow(s, 2 / n), hw * sgnPow(c, 2 / n)); }
  }
  const cRear = pos.length / 3; pos.push(R[0][0] - L / 2, (R[0][1] + R[0][2]) / 2, 0);
  const cFront = pos.length / 3; pos.push(R[NR - 1][0] - L / 2, (R[NR - 1][1] + R[NR - 1][2]) / 2, 0);
  // 四角 1枚ごとの材質: 0 塗装・1 窓・2 タイヤのまわり・3 格子
  const quadMat = (r, j) => {
    const a = ringIdx(r, j), b = ringIdx(r + 1, j + 1), x = (R[r][0] + R[r + 1][0]) / 2 , yt = (R[r][2] + R[r + 1][2]) / 2, yc = (R[r][1] + R[r][2] + R[r + 1][1] + R[r + 1][2]) / 4;
    const y = (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, z = Math.abs(pos[a * 3 + 2] + pos[b * 3 + 2]) / 2;
    if (z >= 0.50 && ((x - 0.62) ** 2 + (y - 0.25) ** 2 <= 0.09 || (x - 2.42) ** 2 + (y - 0.25) ** 2 <= 0.09)) return 2;
    if (x >= 2.00 && x <= 2.26 && y >= 0.96 && z <= 0.51) return 1;
    if (x >= 0.70 && x <= 1.02 && y >= 1.04 && z <= 0.44) return 1;
    if (x >= 1.08 && x <= 1.92 && !(x >= 1.46 && x <= 1.52) && ((j >= 2 && j <= 7) || (j >= 28 && j <= 33))) return 1;
    if (x >= 0.14 && x <= 0.40 && z <= 0.26 && y >= yc) return 3;
    return 0;
  };
  const idx = [[], [], [], []];
  for (let r = 0; r < NR - 1; r++) for (let j = 0; j < NP; j++) {
    const a = ringIdx(r, j), b = ringIdx(r, j + 1), c = ringIdx(r + 1, j), d = ringIdx(r + 1, j + 1), m = idx[quadMat(r, j)];
    m.push(a, c, b, b, c, d);   // 外を向く順(輪は z・y の面を反時計回り)
  }
  const capR = [], capF = [];
  for (let j = 0; j < NP; j++) { capR.push(cRear, ringIdx(0, j), ringIdx(0, j + 1)); capF.push(cFront, ringIdx(NR - 1, j + 1), ringIdx(NR - 1, j)); }
  idx[0].push(...capR, ...capF);
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const all = []; let start = 0;
  idx.forEach((a, k) => { all.push(...a); geo.addGroup(start, a.length, k); start += a.length; });
  geo.setIndex(all); geo.computeVertexNormals();
  body.add(new THREE.Mesh(geo, [paint, glass, arch, grille]));

  // ---- 部品(x は うしろ 0 → 前 3.00 で、車体と同じく −1.5 する)----
  const add = (geom, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geom, mat); m.position.set(x - L / 2, y, z); parent.add(m); return m; };
  const zcyl = (rad, len) => { const c = new THREE.CylinderGeometry(rad, rad, len, 16); c.rotateX(Math.PI / 2); return c; };   // 軸が z 向きの円柱
  const wheels = [], WR = 0.245;
  const tg = zcyl(WR, 0.115), hg = zcyl(0.14, 0.125);
  for (const x of [0.62, 2.42]) for (const z of [-1, 1]) { const w = new THREE.Group(); w.position.set(x - L / 2, WR, z * 0.535); w.add(new THREE.Mesh(tg, tire), new THREE.Mesh(hg, chrome)); body.add(w); wheels.push(w); }
  // バンパー: 上から見た車体の輪郭を、車体の中の 1点から 1.09倍に広げた線に沿う管(R4)
  const bumper = (r0, r1, cx) => {
    const step = r1 > r0 ? 1 : -1, pts = [], at = (r, sz) => new THREE.Vector3(cx + (R[r][0] - cx) * 1.09 - L / 2, 0.44, sz * R[r][3] * 1.09);
    for (let r = r0; r !== r1 + step; r += step) pts.push(at(r, 1));
    for (let r = r1; r !== r0 - step; r -= step) pts.push(at(r, -1));
    body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.022, 8, false), chrome));
  };
  bumper(136, 152, 2.55); bumper(16, 0, 0.45);
  const lg = new THREE.SphereGeometry(0.09, 20, 14); lg.scale(0.6, 1, 1);
  for (const z of [-1, 1]) { add(lg, lamp, 2.845, 0.60, z * 0.40); add(new THREE.SphereGeometry(0.045, 12, 8), tail, 0.10, 0.62, z * 0.40); add(new THREE.SphereGeometry(0.04, 12, 8), chrome, 2.50, 0.93, z * 0.52); }
  add(new THREE.BoxGeometry(0.012, 0.165, 0.33), plate, 0.0, 0.50, 0);   // うしろの板(字なし)
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // ---- 車の下の暗いにじみ(車体の揺れには付けない)----
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const cg = c.getContext("2d");
  cg.translate(128, 64); cg.scale(1, 0.5); const gr = cg.createRadialGradient(0, 0, 0, 0, 0, 128);
  gr.addColorStop(0, "rgba(0,0,0,0.6)"); gr.addColorStop(0.5, "rgba(0,0,0,0.38)"); gr.addColorStop(0.8, "rgba(0,0,0,0.1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  cg.fillStyle = gr; cg.fillRect(-128, -128, 256, 256);
  const stex = new THREE.CanvasTexture(c); stex.colorSpace = THREE.SRGBColorSpace;
  const sg = new THREE.PlaneGeometry(3.2, 1.45); sg.rotateX(-Math.PI / 2);
  const smat = new THREE.MeshBasicMaterial({ map: stex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false });
  const blob = new THREE.Mesh(sg, smat); blob.position.y = 0.015; blob.renderOrder = 2; g.add(blob);

  g.visible = false; scene.add(g);
  // 使い方: world の opts.build の中で buildCar(ctx, { color }) を呼び、返る onView(v) を world の onView から呼ぶ。
  // v.car = { s, lat(道の中心から右へ m。右車線の中央は 1.85), dir(1 = 進む向き・−1 = 逆), color(車の色) }。v.car がなければ隠す
  return { group: g, onView(v) {
    const car = v.car; g.visible = !!car; if (!car) return;
    paint.color.set(car.color || opt.color || "#d9d2bf");
    const fr = frame(car.s); g.position.copy(fr.c).addScaledVector(fr.r, car.lat ?? 1.85);
    const heading = Math.atan2(-fr.f.x, -fr.f.z); g.rotation.y = heading + Math.PI / 2 + ((car.dir ?? 1) < 0 ? Math.PI : 0);   // 模型は +x が前。進む向き(−z)へ向ける
    body.position.y = 0.012 * Math.sin(car.s * 0.9) + 0.008 * Math.sin(car.s * 2.3 + 1.1);                                       // ごく小さな上下の揺れ
    body.rotation.z = 0.004 * Math.sin(car.s * 0.7 + 0.5);
    for (const w of wheels) w.rotation.z = -car.s / WR;
  } };
}
