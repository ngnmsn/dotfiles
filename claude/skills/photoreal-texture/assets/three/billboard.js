// 3D の看板。枠(面取りした角材 4本)・足場・吊った照明・腕木・支柱・日陰の持ち上げ・面の張ったしわ・反転フラップ(パタパタ)の面。
// 3D の看板の試作(T038)の boards.js から、映像の中身(写真・宛名・一言の割り付け)を外して作り直したもの。
// 面の絵(canvas)は呼び出し側が描いて渡す: def.faceCanvas(1枚の面)か def.cards(フラップの 4枚)。質感はすべて canvas に描く(乱数は rng(seed)。Math.random は使わない)
import { frame, rng } from "./world.js";

export const FONT = '"Noto Sans JP", "Hiragino Sans", sans-serif';   // Noto Sans JP は HyperFrames に同梱(OFL)。後ろの 2つは読めなかったときの代わり
export const PPM = 200;                                                // 面の絵の 1mあたりの画素(面 12m × 6m = 2400 × 1200px)
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const mkCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

// 写真を枠(x, y, w, h)いっぱいに切り出して描く(縦横比を保つ)。pos = 切り出しの中心 "50% 50%"。写真らしい色(彩度 1.12・コントラスト 1.04)を掛ける。img は読み込み済みの Image
export function cover(g, img, x, y, w, h, pos = "50% 50%") {
  const [px, py] = pos.split(" ").map((v) => parseFloat(v) / 100);
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / s, sh = h / s;
  g.save(); g.filter = "saturate(1.12) contrast(1.04)";
  g.drawImage(img, (img.naturalWidth - sw) * px, (img.naturalHeight - sh) * py, sw, sh, x, y, w, h);
  g.restore();
}

// ---- 面の仕上げ(紙の継ぎ目・雨じみ・下の汚れ・ふちの暗さ)。canvas の面の絵の上に掛ける。rects = 写真の枠 [x,y,w,h]、weak = 文字の箱(写真と文字の上は雨じみを 3割に)。o.seams = 継ぎ目を描くか ----
export function finishFace(g, W, H, R, o) {
  const inRect = (x, rs) => rs.some((r) => x > r[0] && x < r[0] + r[2]);
  if (o.seams) {
    // 紙の継ぎ目 8枚: 濃さ 10〜15%(写真の上は 4%)。紙ごとに明るさ ±3%
    for (let i = 1; i < 8; i++) { const x = Math.round(W * i / 8 + (R() - 0.5) * 8); g.fillStyle = `rgba(0,0,0,${inRect(x, o.rects) ? 0.04 : 0.10 + R() * 0.05})`; g.fillRect(x, 0, 2, H); g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(x + 2, 0, 2, H); }
    for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(${R() < 0.5 ? "255,255,255" : "40,30,20"},${R() * 0.03})`; g.fillRect(Math.round(W * i / 8), 0, Math.round(W / 8), H); }
  }
  // 雨じみ: 上のふちから 6〜10本、長さ 0.3〜1.2m、3〜6% 暗く少し黄み(写真と文字の上は 3割)。掛け算で重ねる(暗い写真の上で明るく浮かないように)
  g.save(); g.globalCompositeOperation = "multiply";
  const nr = 6 + Math.floor(R() * 5);
  for (let i = 0; i < nr; i++) {
    const x = R() * W, w = 10 + R() * 30, len = (0.3 + R() * 0.9) * PPM, a = (0.03 + R() * 0.03) / 0.56 * (inRect(x + w / 2, o.rects.concat(o.weak || [])) ? 0.3 : 1);
    const gr = g.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, `rgba(153,120,61,${a})`); gr.addColorStop(1, "rgba(153,120,61,0)"); g.fillStyle = gr; g.fillRect(x, 0, w, len);
  }
  g.fillStyle = "rgba(102,76,38,0.14)"; g.fillRect(0, H - 10, W, 10);                  // 下 5cm を 8% 暗く
  g.restore();
  const e = 8, edge = (x0, y0, x1, y1, rx, ry, rw, rh) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.15)"); g.fillStyle = gr; g.fillRect(rx, ry, rw, rh); };   // 内側のふち 4cm(8px)を、ふちへ向かって 15% 暗く
  edge(0, e, 0, 0, 0, 0, W, e); edge(0, H - e, 0, H, 0, H - e, W, e); edge(e, 0, 0, 0, 0, 0, e, H); edge(W - e, 0, W, 0, W - e, 0, e, H);
}

// 面 1枚の絵(遠くから見るとき用)。カードの絵に、フラップのすき間(1.2cm = 2.4px の暗い線)を描いた物。縦は 0.75m おき、横は段のまん中
export function flatCard(card) {
  const c = mkCanvas(card.width, card.height), g = c.getContext("2d"); g.drawImage(card, 0, 0);
  g.fillStyle = "rgba(17,17,17,0.95)";
  for (let x = FLAP.ROW; x < c.width; x += FLAP.ROW) g.fillRect(x - 1.2, 0, 2.4, c.height);
  for (let y = FLAP.ROW / 2; y < c.height; y += FLAP.ROW) g.fillRect(0, y - 1.2, c.width, 2.4);
  return c;
}

// フラップの面の割り付けの定数(カード 1枚 = 2400 × 1200px。1段 = 150px = 0.75m)。字の 1行を 1段にそろえる
export const FLAP = { ROW: 150 };

// ---- 面の張ったしわの法線の絵(1cm 刻み)。上と下のふちに沿った 0.4m おきの波(ふちから 0.25m で消える。斜面 0.05 以下)+ 面全体のゆるい斜めの波(斜面 0.03 以下)。weak の上は 3割 ----
function wrinkleTex(THREE, Wm, Hm, weak) {
  const NW = Math.round(Wm * 100), NH = Math.round(Hm * 100), c = mkCanvas(NW, NH), g = c.getContext("2d"), im = g.createImageData(NW, NH), d = im.data;
  const A = 0.003, k = 2 * Math.PI / 0.4, Bm = 0.0124, kb = 2 * Math.PI / 2.6, ca = Math.cos(0.5), sa = Math.sin(0.5);
  for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) {
    const xm = (x + 0.5) / 100, ym = (y + 0.5) / 100, wt = clamp01(1 - ym / 0.25), wb = clamp01(1 - (Hm - ym) / 0.25);
    const ph = kb * (xm * ca + ym * sa) + 0.8;
    let sx = A * k * Math.cos(k * xm + 0.3) * wt + A * k * Math.cos(k * xm + 1.7) * wb + Bm * kb * ca * Math.cos(ph);
    let sy = -A * Math.sin(k * xm + 0.3) / 0.25 * (wt > 0 ? 1 : 0) + A * Math.sin(k * xm + 1.7) / 0.25 * (wb > 0 ? 1 : 0) + Bm * kb * sa * Math.cos(ph);   // 下向きの斜面
    const px = xm * PPM, py = ym * PPM; if (weak.some((r) => px >= r[0] && px <= r[0] + r[2] && py >= r[1] && py <= r[1] + r[3])) { sx *= 0.3; sy *= 0.3; }
    const l = Math.hypot(sx, sy, 1), i = (y * NW + x) * 4;
    d[i] = (-sx / l * 0.5 + 0.5) * 255; d[i + 1] = (sy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
}

// ---- 枠の角材 1本の色の絵と、粗さの絵。L = 長さ・h = 断面の高さ(m)。vertical = 縦の角材(絵を縦長に描く)。bolts = ボルトの位置(長さ方向の m)----
export function drawBeam(THREE, { L, h, vertical, trim, seed, bolts, kind }) {
  const a2 = Math.round(L * PPM), b2 = Math.round(h * PPM), cw = vertical ? b2 : a2, ch = vertical ? a2 : b2, c = mkCanvas(cw, ch), g = c.getContext("2d"), R = rng(seed);
  const X = (a, b) => (vertical ? b : a), Y = (a, b) => (vertical ? a : b), rect = (a, b, da, db) => (vertical ? [b, a, db, da] : [a, b, da, db]);   // a = 長さ方向・b = 断面の方向(横の角材では上から下)
  g.fillStyle = trim; g.fillRect(0, 0, cw, ch);
  // 地の色に ±6% の大きな色むら
  for (let i = 0; i < Math.max(6, L * 2.4); i++) { const a = R() * a2, da = (0.5 + R() * 1.5) * PPM; g.fillStyle = `rgba(${R() < 0.5 ? "255,255,255" : "0,0,0"},${0.02 + R() * 0.04})`; g.fillRect(...rect(a, 0, da, b2)); }
  // 雨だれ(上から下への暗い筋。長さ 10〜30cm・濃さ 8〜15%)
  for (let i = 0; i < L * 2.5; i++) { const a = R() * a2, w = 1 + R() * 3, len = (0.1 + R() * 0.2) * PPM, al = 0.08 + R() * 0.07, b0 = vertical ? 0 : 0;
    const y0 = vertical ? a : b0, gr = g.createLinearGradient(0, y0, 0, y0 + len); gr.addColorStop(0, `rgba(0,0,0,${al})`); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr;
    if (vertical) g.fillRect(R() * b2, a, w, len); else g.fillRect(a, 0, w, Math.min(len, b2)); }
  // 縁と角のはげ(縁から 4cm 以内に 0.5〜3cm の明るい下地 #8a8a80 かさび #7a4a2a。1本に 20〜40個、角に多く)
  const nChip = 20 + Math.floor(R() * 21);
  for (let i = 0; i < nChip; i++) {
    const corner = R() < 0.4, size = (0.5 + R() * 2.5) * 2, col = R() < 0.6 ? "#8a8a80" : "#7a4a2a", al = 0.5 + R() * 0.4;
    let a, b;
    if (corner) { a = (R() < 0.5 ? R() * 0.2 : L - R() * 0.2) * PPM; b = (R() < 0.5 ? R() * 0.04 : h - R() * 0.04) * PPM; }
    else if (R() < 0.6) { a = R() * a2; b = (R() < 0.5 ? R() * 0.04 : h - R() * 0.04) * PPM; }
    else { a = (R() < 0.5 ? R() * 0.04 : L - R() * 0.04) * PPM; b = R() * b2; }
    g.fillStyle = col; g.globalAlpha = al; g.fillRect(X(a, b), Y(a, b), size * (0.6 + R()), size * (0.6 + R())); g.globalAlpha = 1;
  }
  // 継ぎ目(上下と左右の角材が突き当たる所に 3mm の暗い線)
  g.fillStyle = "rgba(0,0,0,0.6)";
  if (kind === "top") { g.fillRect(0, b2 - 1, 0.3 * PPM, 1.2); g.fillRect(a2 - 0.3 * PPM, b2 - 1, 0.3 * PPM, 1.2); }
  else if (kind === "bottom") { g.fillRect(0, 0, 0.3 * PPM, 1.2); g.fillRect(a2 - 0.3 * PPM, 0, 0.3 * PPM, 1.2); }
  else { g.fillRect(...rect(0, 0, 1.2, b2)); g.fillRect(...rect(a2 - 1.2, 0, 1.2, b2)); }
  // 下の角材の上の面は汚れて少し暗い。上の角材の上の角には明るい細い線(日の当たる面取り)
  if (kind === "bottom") { const gr = g.createLinearGradient(0, 0, 0, 14); gr.addColorStop(0, "rgba(20,14,8,0.28)"); gr.addColorStop(1, "rgba(20,14,8,0)"); g.fillStyle = gr; g.fillRect(0, 0, cw, 14); }
  if (kind === "top") { g.fillStyle = "rgba(255,248,230,0.35)"; g.fillRect(0, 0, cw, 3); }
  // ボルトの下のさびの筋(2割。長さ 8〜20cm・濃さ 10%)
  for (const m of bolts) if (R() < 0.2) { const len = (0.08 + R() * 0.12) * PPM, a = m * PPM, b = h / 2 * PPM;
    const x = X(a, b), y = Y(a, b), gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, "rgba(122,74,42,0.10)"); gr.addColorStop(1, "rgba(122,74,42,0)"); g.fillStyle = gr; g.fillRect(x - 1.5, y, 3, Math.min(len, ch - y)); }
  // 粗さ(0.6〜0.8)
  const rc = mkCanvas(64, 64), rg = rc.getContext("2d"), RR = rng(seed + 77); rg.fillStyle = "rgb(178,178,178)"; rg.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 40; i++) { const v = 153 + RR() * 51; rg.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; rg.fillRect(RR() * 64, RR() * 64, 4 + RR() * 24, 4 + RR() * 24); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const rough = new THREE.CanvasTexture(rc); rough.colorSpace = THREE.NoColorSpace; rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  return { map, rough };
}
// 角材の形: 長方形(lx × ly)を押し出し、前の 4辺を 1.5cm 面取りする。奥行き depth。前の面が +z。UV は位置から出す(角材の絵の端から端)
export function beamGeo(THREE, lx, ly, depth = 0.20, bv = 0.015) {
  const hx = (lx - 2 * bv) / 2, hy = (ly - 2 * bv) / 2, sh = new THREE.Shape();
  sh.moveTo(-hx, -hy); sh.lineTo(hx, -hy); sh.lineTo(hx, hy); sh.lineTo(-hx, hy); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: depth - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, steps: 1, curveSegments: 1 });
  g.translate(0, 0, -(depth - 2 * bv) / 2);
  const pa = g.attributes.position, uv = new Float32Array(pa.count * 2);
  for (let i = 0; i < pa.count; i++) { uv[i * 2] = (pa.getX(i) + lx / 2) / lx; uv[i * 2 + 1] = (pa.getY(i) + ly / 2) / ly; }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

// ---- 足場の床の下から見た格子(不透明。黒いすき間の線と鉄の色)----
function grateTex(THREE) {
  const c = mkCanvas(128, 128), g = c.getContext("2d"), R = rng(4411);
  g.fillStyle = "#0e0e0d"; g.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = 96 + R() * 26; g.fillStyle = `rgb(${v | 0},${(v * 0.97) | 0},${(v * 0.9) | 0})`; g.fillRect(i * 32 + 3, j * 32 + 3, 26, 26); }
  g.fillStyle = "rgba(122,74,42,0.18)"; for (let i = 0; i < 14; i++) g.fillRect(R() * 128, R() * 128, 6 + R() * 18, 2 + R() * 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// 足場の前のふち(山形鋼の立ち上がり・床の前の面)の絵: 古い鉄の色むら・さびの筋・はげ・継ぎ目とボルト・下の汚れ。1m = 200px
function edgeTex(THREE, L, h, seed, riser) {
  const cw = Math.round(L * PPM), ch = Math.round(h * PPM), c = mkCanvas(cw, ch), g = c.getContext("2d"), R = rng(seed);
  g.fillStyle = "#5e5a53"; g.fillRect(0, 0, cw, ch);
  for (let i = 0; i < Math.max(6, L * 2.4); i++) { const a = R() * cw, da = (0.5 + R() * 1.5) * PPM; g.fillStyle = `rgba(${R() < 0.5 ? "255,255,255" : "0,0,0"},${0.02 + R() * 0.04})`; g.fillRect(a, 0, da, ch); }
  const nS = 14 + Math.floor(R() * 9); for (let i = 0; i < nS; i++) { const w = (1 + R() * 2) * 2, a = R() * cw; g.fillStyle = `rgba(107,74,51,${0.15 + R() * 0.2})`; g.fillRect(a, 0, w, ch); }
  const nP = 6 + Math.floor(R() * 5); for (let i = 0; i < nP; i++) { const len = (0.05 + R() * 0.15) * PPM, a = R() * cw, b = R() * ch; g.fillStyle = `rgba(122,74,42,${0.2 + R() * 0.2})`; g.fillRect(a, b, len, 1 + R() * 3); }
  if (riser) { let a = (3.2 + (R() - 0.5) * 0.6) * PPM * 0.5; while (a < cw) { g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(a, 0, 0.8, ch); g.fillStyle = "rgba(170,164,152,0.5)"; g.fillRect(a - 4, ch * 0.3, 2, 2); g.fillRect(a + 3, ch * 0.3, 2, 2); a += (3.2 + (R() - 0.5) * 0.6) * PPM; } }
  const gr = g.createLinearGradient(0, ch * 0.6, 0, ch); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.18)"); g.fillStyle = gr; g.fillRect(0, ch * 0.6, cw, ch * 0.4);
  if (riser) { g.fillStyle = "rgba(255,248,230,0.22)"; g.fillRect(0, 0, cw, 1); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
}
// 笠の外の絵: 下のふち側(u 0)が暗く、汚れとさびの点・上のふちからの筋
function lampTex(THREE, seed) {
  const c = mkCanvas(64, 128), g = c.getContext("2d"), R = rng(seed);   // 横 = 弧の向き(u 0 = 下のふち・u 1 = 上のふち)・縦 = 長さの向き
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 64, 128);
  const gr = g.createLinearGradient(0, 0, 64 * 0.4, 0); gr.addColorStop(0, "rgba(0,0,0,0.25)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64 * 0.4, 128);
  const nD = 4 + Math.floor(R() * 5); for (let i = 0; i < nD; i++) { const sz = 2 + R() * 4; g.fillStyle = R() < 0.5 ? `rgba(107,74,51,${0.3 + R() * 0.2})` : "rgba(30,28,25,0.3)"; g.fillRect(R() * 64, R() * 128, sz, sz); }
  const nR = 2 + Math.floor(R() * 3); for (let i = 0; i < nR; i++) { const len = (0.2 + R() * 0.2) * 64, y = R() * 128, w = 1 + R() * 1; g.fillStyle = `rgba(0,0,0,${0.1 + R() * 0.1})`; g.fillRect(64 - len, y, len, w); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function poleTex(THREE, height, seed) {
  const CW = 512, CH = 2048, c = mkCanvas(CW, CH), g = c.getContext("2d"), R = rng(seed), circ = 2 * Math.PI * 0.4, ppmU = CW / circ, ppmV = CH / height;   // 画素/m
  g.fillStyle = "#6f6a62"; g.fillRect(0, 0, CW, CH);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${R() < 0.5 ? "255,255,255" : "0,0,0"},${0.02 + R() * 0.035})`; g.fillRect(R() * CW, R() * CH, 20 + R() * 160, 40 + R() * 340); }
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${R() < 0.5 ? "255,255,255" : "0,0,0"},${0.03 + R() * 0.05})`; g.fillRect(R() * CW, R() * CH, 1 + R() * 3, 1 + R() * 6); }
  const yOf = (m) => CH - (m + 0.15) * ppmV;                                  // 地面からの高さ m → 画素(v は上が 0)。円柱の下はしは −0.15m
  const rings = [3, 6].filter((m) => m < height - 0.3);
  const weldU = 0.9;
  for (const m of rings) {
    const y = yOf(m);
    g.fillStyle = "rgba(20,18,15,0.85)"; g.fillRect(0, y - 1, CW, 2); g.fillStyle = "rgba(200,194,182,0.55)"; g.fillRect(0, y - 3, CW, 1.5);
    const n = 6 + Math.floor(R() * 5);                                         // 継ぎ目の輪から下へのさびの筋 6〜10本(0.3〜1.5m・#6b4a33・濃さ 15〜25%)
    for (let k = 0; k < n; k++) { const x = R() * CW, len = (0.3 + R() * 1.2) * ppmV, w = 2 + R() * 5, gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, `rgba(107,74,51,${0.15 + R() * 0.10})`); gr.addColorStop(1, "rgba(107,74,51,0)"); g.fillStyle = gr; g.fillRect(x, y, w, len); }
  }
  const gb = g.createLinearGradient(0, yOf(0.5), 0, yOf(-0.15)); gb.addColorStop(0, "rgba(22,18,12,0)"); gb.addColorStop(1, "rgba(22,18,12,0.55)"); g.fillStyle = gb; g.fillRect(0, yOf(0.5), CW, yOf(-0.15) - yOf(0.5));   // 根もと 0.5m は暗い汚れ
  g.fillStyle = "rgba(28,26,23,0.8)"; g.fillRect(weldU * CW - 1.5 * ppmU / 100 * 1.5, 0, 3, CH); g.fillStyle = "rgba(170,164,152,0.35)"; g.fillRect(weldU * CW + 2, 0, 1.5, CH);   // 縦の溶接線(幅 1.5cm)
  // 法線: 溶接線の盛り上がり(高さ 4mm・幅 1.5cm)と、継ぎ目の輪の溝
  const nc = mkCanvas(CW, CH), ng = nc.getContext("2d"), im = ng.createImageData(CW, CH), d = im.data;
  for (let y = 0; y < CH; y++) {
    const hm = (CH - y - 0.5) / ppmV - 0.15; let sv = 0;                       // 高さ方向の斜面(上向き)
    for (const m of rings) { const dy = hm - m; sv += -0.003 * (-2 * dy / 0.0001) * Math.exp(-(dy * dy) / 0.0001) * -1; }
    for (let x = 0; x < CW; x++) {
      const du = (x + 0.5) / CW - weldU, s = du * circ, su = 0.004 * (-2 * s / (0.008 * 0.008)) * Math.exp(-(s * s) / (0.008 * 0.008));   // 周方向の斜面
      const l = Math.hypot(su, sv, 1), i = (y * CW + x) * 4;
      d[i] = (-su / l * 0.5 + 0.5) * 255; d[i + 1] = (-sv / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  }
  ng.putImageData(im, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const nor = new THREE.CanvasTexture(nc); nor.colorSpace = THREE.NoColorSpace; nor.anisotropy = 8;
  return { map, nor };
}

// 看板の面の中心(世界座標)。def: { s, lat, bottom, H }
export function boardCenter(def, dx = 0, dy = 0) {
  const fr = frame(def.s), p = fr.c.clone().addScaledVector(fr.r, def.lat);
  const yaw = boardYaw(def); p.x += Math.cos(yaw) * dx; p.z += -Math.sin(yaw) * dx;
  return [p.x, p.y - 0.08 + def.bottom + def.H / 2 + dy, p.z];
}
function boardYaw(def) {
  const fr = frame(def.s), heading = Math.atan2(-fr.f.x, -fr.f.z);
  if (def.parallel) return heading + (def.lat > 0 ? -Math.PI / 2 : Math.PI / 2);
  return heading + (def.toe || 0) * Math.PI / 180 * (def.lat > 0 ? -1 : 1);
}
export function camPos(s, lat = 1.85, h = 1.25) { const fr = frame(s), p = fr.c.clone().addScaledVector(fr.r, lat); return [p.x, p.y + h, p.z]; }
// 看板が画面の幅の frac を占めるように、カメラの向きと画角を決める
export function closeUp(def, s, o = {}) {
  const lat = o.lat ?? 1.85, h = o.h ?? 1.25, c = camPos(s, lat, h), t = boardCenter(def, o.dx || 0, o.dy || 0);
  const d = Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2]), th = def.W / (2 * d * (o.frac ?? 0.78));
  return { s, lat, h, lookAt: t, fov: 2 * Math.atan(th / (16 / 9)) * 180 / Math.PI };
}
// ---- 照明・足場の定数 ----
const LAMP = { X: [-4.5, -1.5, 1.5, 4.5], DZ: 1.6, DROP: 0.60, R: 0.17, LEN: 0.70, TILT: 40,   // 笠の中心 = 足場の前のふち(fzF)から前へ DZ・足場の上の面(fy)から下へ DROP(カメラが低く見上げるので、手前へ出した物は画面では上へ動く。前へ 1.6m・下へ 0.6m で笠の上と床の下の線の間があき、腕が見える)
               JIT: { x: 0.08, tilt: 4, yaw: 3, drop: 0.03, col: 0.06 } };                     // 1つずつのばらつき(±)。seed で決める
const UNDER_EMIT = 0.25;                              // 足場の下の鉄(腕木・照明の腕)の明るさ。支柱の POLE_EMIT と同じわけ(日陰でも真っ黒にしない)
const POLE_EMIT = 0.25;                               // 支柱の明るさ(日陰側でも真っ黒にしない。質感「強」で G 40〜70)。昼の全天の光は scene.environment で material.envMapIntensity が効かないので、絵そのものを少し光らせて持ち上げる
// ---- 反転フラップ(ソラリー式。16 列 × 8 段の板が 1枚ずつ倒れて、面の絵が カード 0 → 1 → 2 → 3 の順に替わる)----
// 時刻 v.flapT は「パタパタが始まってからのコマ数」(負なら始まる前)。v.flapMode: "flat" = 面 1枚の絵(遠くから見るとき。すき間のちらつきを避ける)/ "tiles" = 板 1枚ずつ
const TW = 0.75;   // 板 1枚の大きさ(正方形 0.75m)。面 12m × 6m = 16 列 × 8 段
// 板 1枚ごとの乱数(始まりのばらつき h・明るさ・傾き)。列 0〜15 × 段 0〜7 の順(行ごと)。描くコードと、時刻を測るコード(flapTiming)が同じ物を使う
function tileRand() { const R = rng(20261219), a = []; for (let row = 0; row < 8; row++) for (let col = 0; col < 16; col++) { const h = R(), br = 1 + (R() - 0.5) * 0.04, tilt = (R() - 0.5) * 0.6; a.push({ col, row, h, br, tilt, st: 0.6 * col + 1.0 * row + h }); } return a; }
// いちばん早い板が動き出す時刻・いちばん遅い板が倒れきる時刻・止まる時刻(パタパタが始まってからのコマ)
export function flapTiming() { const a = tileRand(), m = Math.max(...a.map((t) => t.st)), n = Math.min(...a.map((t) => t.st)); return { firstStart: n, lastStart: m, lastLanded: m + 12, lastSettled: m + 15 }; }
// 1枚の板の状態(曲のコマ ft・始まり st から): { top, bot, fl: null | { cur, next, deg } }
function tileState(ft, st) {
  const tt = ft - st;
  if (tt <= 0) return { top: 0, bot: 0, fl: null };
  if (tt < 12) { const j = Math.floor(tt / 4), tau = (tt - 4 * j) / 4; return { top: j + 1, bot: j, fl: { cur: j, next: j + 1, deg: 180 * tau * tau } }; }   // 角度 180° × τ²(重力で落ちるように後半が速い)
  if (tt < 15) return { top: 3, bot: 3, fl: { cur: 2, next: 3, deg: 180 - 8 * Math.sin(Math.PI * (tt - 12) / 3) } };                                          // 3回めのあと 8° はね返って 3コマで止まる
  return { top: 3, bot: 3, fl: null };
}
function buildFlapFace(ctx, def, g, faceMats) {
  const { THREE, aniso } = ctx, W = def.W, H = def.H, cy = def.bottom + H / 2, FZ = 0.04;
  const texOf = (c) => { if (!c.__tex) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; c.__tex = t; } return c.__tex; };   // 同じ絵は 1枚のテクスチャを使い回す
  const cardTex = def.cards.map(texOf), flatTex = def.flats ? [texOf(def.flats[0]), texOf(def.flats[1])] : [];
  const mk = (map, o = {}) => { const m = new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, emissive: new THREE.Color(0xffffff), emissiveMap: map, emissiveIntensity: 0, ...o }); faceMats.push(m); return m; };
  const root = new THREE.Group(); g.add(root);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 })); back.position.set(0, cy, FZ - 0.02); root.add(back);   // うしろの暗い下地(板より 2cm 奥)
  const out = { update() {} };
  // ---- ソラリー式 16 × 8 枚----
  const PW = 0.738, PH = 0.369;
  const cardMat = def.cards.map((_, i) => mk(cardTex[i], { vertexColors: true }));
  const edge = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
  const flipMat = {}; const flipOf = (a, b) => (flipMat[a * 4 + b] = flipMat[a * 4 + b] || [edge, edge, edge, edge, cardMat[a], cardMat[b]]);
  const uvOf = (cxT, cyT, x, y) => [(cxT + x + W / 2) / W, (cyT + y - cy + H / 2) / H];   // 板の中の点(板の中心からの x・y)→ 面の絵の UV
  const colorAttr = (n, k) => new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(k), 3);
  const flatMat = flatTex.map((t) => mk(t)), flat = new THREE.Mesh(new THREE.PlaneGeometry(W, H), flatMat[0] || edge); flat.position.set(0, cy, FZ); flat.visible = false; root.add(flat);
  const tiles = new THREE.Group(); root.add(tiles);
  const list = [];
  for (const { col, row, h, br, tilt, st } of tileRand()) {
    const xT = -W / 2 + TW / 2 + TW * col, yT = cy + H / 2 - TW / 2 - TW * row;
    const tg = new THREE.Group(); tg.position.set(xT, yT, FZ); tg.rotation.z = tilt * Math.PI / 180; tiles.add(tg);
    const half = (sign) => {   // 上半分(sign +1)・下半分(−1)の止まっている板
      const geo = new THREE.PlaneGeometry(PW, PH); geo.translate(0, sign * (0.006 + PH / 2), 0);
      const pa = geo.attributes.position, uv = new Float32Array(pa.count * 2); for (let i = 0; i < pa.count; i++) { const [u, v] = uvOf(xT, yT, pa.getX(i), pa.getY(i)); uv[i * 2] = u; uv[i * 2 + 1] = v; }
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setAttribute("color", colorAttr(pa.count, br));
      const m = new THREE.Mesh(geo, cardMat[0]); m.castShadow = false; m.receiveShadow = true; tg.add(m); return m;
    };
    const top = half(1), bot = half(-1);
    const pivot = new THREE.Group(); pivot.position.set(0, 0, 0.004); tg.add(pivot);   // 倒れる板の軸は、止まっている板より 4mm 手前
    const fg = new THREE.BoxGeometry(PW, PH, 0.003); fg.translate(0, 0.006 + PH / 2, 0);
    { const pa = fg.attributes.position, na = fg.attributes.normal, uv = new Float32Array(pa.count * 2);
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), nz = na.getZ(i); let uvv = [0, 0]; if (nz > 0.5) uvv = uvOf(xT, yT, x, y); else if (nz < -0.5) uvv = uvOf(xT, yT, x, -y); uv[i * 2] = uvv[0]; uv[i * 2 + 1] = uvv[1]; }   // 表 = カード k の上半分 / 裏 = カード k+1 の下半分(倒れきったとき正しい向きで読める)
      fg.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); fg.setAttribute("color", colorAttr(pa.count, br)); }
    const fm = new THREE.Mesh(fg, flipOf(0, 1)); fm.castShadow = true; fm.receiveShadow = true; fm.visible = false; pivot.add(fm);
    list.push({ st, top, bot, pivot, fm });
  }
  out.update = (v) => {
    const mode = v.flapMode ?? "flat", ft = v.flapT ?? 400;
    const isFlat = mode === "flat" && flatTex.length > 0;
    flat.visible = isFlat; tiles.visible = !isFlat; back.visible = !isFlat;
    if (isFlat) { flat.material = ft >= 32 ? flatMat[1] : flatMat[0]; return; }
    for (const t of list) {
      const s = tileState(ft, t.st);
      t.top.material = cardMat[s.top]; t.bot.material = cardMat[s.bot];
      if (s.fl) { t.fm.visible = true; t.fm.material = flipOf(s.fl.cur, s.fl.next); t.pivot.rotation.x = s.fl.deg * Math.PI / 180; } else t.fm.visible = false;
    }
  };
  return out;
}
// 看板を作って scene に足す。ctx = world の opts.build に渡される { scene, THREE, aniso }。
// defs の 1つ = { id, s(道を進んだ距離 m), lat(道の中心から右へ m), W, H(面の幅・高さ m。12 × 6), bottom(面の下の高さ m), toe(道へ向ける角度 度)/ parallel(道に平行に立てる), poleX(支柱の位置。面の幅に対する割合), trim(枠の色), seed, glowK,
//   faceCanvas(面の絵 2400 × 1200 の canvas。.faceRects = { photo: [[x,y,w,h]…], text: […] } を付けると、その上はしわを弱める)か、cards(フラップのカード 4枚の canvas)と flats(カード 0 と 3 の面 1枚の絵 = flatCard) }
// 返す onView(v): v.boards(出す看板の id の配列。なければ全部)・v.glow(夜の灯り 0〜1)・v.faceLift・v.faceK(面の明るさ)・v.flapT・v.flapMode
export function buildBoards({ scene, THREE, aniso }, defs) {
  const steel = new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 0.82, metalness: 0.15 });
  const items = [];
  const grate = grateTex(THREE), boltMat = new THREE.MeshStandardMaterial({ color: 0x5b5b57, roughness: 0.6, metalness: 0.5 });
  const lampIn = new THREE.MeshStandardMaterial({ color: 0xb8b8b0, roughness: 0.6, metalness: 0.1, side: THREE.BackSide });
  const lampRim = new THREE.MeshStandardMaterial({ color: 0xa6a9ab, roughness: 0.35, metalness: 0.6 });
  const under = new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 0.8, metalness: 0.15, emissive: new THREE.Color(0x6f6a62), emissiveIntensity: UNDER_EMIT });   // 足場の下の鉄(腕木・照明の腕)。真っ黒にしない
  for (const def of defs) {
    const { W, H, bottom } = def, g = new THREE.Group(), R = rng(def.seed ?? 11), faceMats = [];
    const fr = frame(def.s); g.position.copy(fr.c).addScaledVector(fr.r, def.lat); g.position.y -= 0.08;
    g.rotation.y = boardYaw(def); g.rotation.z = (R() - 0.5) * 0.012;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    const cy = bottom + H / 2, tw = 0.30, FZ = 0.04, BF = 0.10;   // tw = 角材の断面の高さ・FZ = 面の位置(角材の前の面より 6cm 奥)・BF = 角材の前の面
    const seed = (def.seed ?? 7) * 101;
    // ---- 枠: 面取りした角材 4本(上下は左右の端まで通る突き付け)。前の面は面より 6cm 手前 ----
    const bolt = (L) => { const a = []; for (let m = 0.5; m < L; m += 1) a.push(m); return a; };
    const bT = drawBeam(THREE, { L: W + 2 * tw, h: tw, vertical: false, trim: def.trim || "#e9e6dc", seed: seed + 1, bolts: bolt(W + 2 * tw), kind: "top" });
    const bB = drawBeam(THREE, { L: W + 2 * tw, h: tw, vertical: false, trim: def.trim || "#e9e6dc", seed: seed + 2, bolts: bolt(W + 2 * tw), kind: "bottom" });
    const bL = drawBeam(THREE, { L: H, h: tw, vertical: true, trim: def.trim || "#e9e6dc", seed: seed + 3, bolts: bolt(H), kind: "side" });
    const bR = drawBeam(THREE, { L: H, h: tw, vertical: true, trim: def.trim || "#e9e6dc", seed: seed + 4, bolts: bolt(H), kind: "side" });
    const bm = (b) => new THREE.MeshStandardMaterial({ map: b.map, roughness: 1, roughnessMap: b.rough, metalness: 0.1 });
    const gH = beamGeo(THREE, W + 2 * tw, tw), gV = beamGeo(THREE, tw, H);
    add(gH, bm(bT), 0, bottom + H + tw / 2, BF - 0.10); add(gH, bm(bB), 0, bottom - tw / 2, BF - 0.10);
    add(gV, bm(bL), -(W / 2 + tw / 2), cy, BF - 0.10); add(gV, bm(bR), W / 2 + tw / 2, cy, BF - 0.10);
    // ボルト(1m おき・直径 4cm・1cm 出る)
    { const pts = []; for (const m of bolt(W + 2 * tw)) { pts.push([-(W / 2 + tw) + m, bottom + H + tw / 2], [-(W / 2 + tw) + m, bottom - tw / 2]); } for (const m of bolt(H)) { pts.push([-(W / 2 + tw / 2), bottom + m], [W / 2 + tw / 2, bottom + m]); }
      const geo = new THREE.CylinderGeometry(0.02, 0.02, 0.01, 8); geo.rotateX(Math.PI / 2);
      const im = new THREE.InstancedMesh(geo, boltMat, pts.length), m4 = new THREE.Matrix4(); pts.forEach((p, i) => im.setMatrixAt(i, m4.makeTranslation(p[0], p[1], BF + 0.005))); im.castShadow = false; im.frustumCulled = false; g.add(im); }
    // ---- 面(枠の前の面から 6cm 奥)----
    const mkTex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
    if (def.faceCanvas) {
      const fr0 = def.faceCanvas.faceRects || { photo: [], text: [] }, tex = mkTex(def.faceCanvas), nor = wrinkleTex(THREE, W, H, [...fr0.photo, ...fr0.text]);
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, normalMap: nor, roughness: 0.92, metalness: 0, emissive: new THREE.Color(0xffffff), emissiveMap: tex, emissiveIntensity: 0 }); faceMats.push(faceMat);
      add(new THREE.PlaneGeometry(W, H), faceMat, 0, cy, FZ);
    }
    // ---- うしろの骨組みと支柱 ----
    const ph = bottom + H * 0.62, px = (def.poleX ?? 0) * W, fy = bottom - tw;   // fy = 下の角材の下の面の高さ
    const pole = poleTex(THREE, ph + 0.3, seed + 9);
    const poleMat = new THREE.MeshStandardMaterial({ map: pole.map, normalMap: pole.nor, roughness: 0.7, metalness: 0.1, emissive: new THREE.Color(0xffffff), emissiveMap: pole.map, emissiveIntensity: POLE_EMIT });
    add(new THREE.CylinderGeometry(0.38, 0.42, ph + 0.3, 48), poleMat, px, ph / 2 - 0.15, -0.66);
    const tq = add(new THREE.CylinderGeometry(0.24, 0.24, W * 0.94, 12), steel, 0, cy, -0.45); tq.rotation.z = Math.PI / 2;
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.1, H + 0.1, 0.26), steel, -W * 0.47 + W * 0.94 * i / 6, cy, -0.2);
    // ---- 足場: 床は上の面を下の角材の下の面にぴったり付ける(すき間 0)。厚み 5cm・奥行き 0.9m。下から見ると格子 ----
    const FD = 0.9, fz0 = -0.05, fzF = fz0 + FD, FW = W + 0.7;
    { const gm = new THREE.MeshStandardMaterial({ map: grate, roughness: 0.7, metalness: 0.3 }); grate.repeat.set(FW / 0.3, FD / 0.3);
      const eMat = (L, h, sd, riser) => new THREE.MeshStandardMaterial({ map: edgeTex(THREE, L, h, sd, riser), roughness: 0.75, metalness: 0.2 });   // 前のふちの絵
      add(new THREE.BoxGeometry(FW, 0.05, FD), [steel, steel, steel, gm, eMat(FW, 0.05, seed + 52, false), steel], 0, fy - 0.025, fz0 + FD / 2);
      // 前のふちの山形鋼(8 × 8cm・厚み 8mm。薄い箱 2つ)。立ち上がりの前の面に絵
      add(new THREE.BoxGeometry(FW, 0.008, 0.08), steel, 0, fy + 0.004, fzF - 0.04); add(new THREE.BoxGeometry(FW, 0.08, 0.008), [steel, steel, steel, steel, eMat(FW, 0.08, seed + 51, true), steel], 0, fy + 0.04, fzF - 0.004);
      // 腕木x −6・−3・0・3・6 の 5か所に三角(縦の柱 0.5m + 斜め材)。上は下の角材の下の面・床の前のふちから下がる
      for (const x of [-6, -3, 0, 3, 6]) {
        add(new THREE.BoxGeometry(0.08, 0.50, 0.08), under, x, fy - 0.25, -0.06);
        const A = [fzF - 0.04, fy - 0.05], B = [-0.02, fy - 0.47], dz = A[0] - B[0], dy = A[1] - B[1], len = Math.hypot(dz, dy);
        const m = add(new THREE.BoxGeometry(0.06, len, 0.06), under, x, (A[1] + B[1]) / 2, (A[0] + B[0]) / 2); m.rotation.x = Math.atan2(dz, dy);
      } }
    // ---- 照明 4つ足場の前のふちの下から腕で吊る。笠は前へ DZ・下へ DROP。向き・位置・色は seed で少しずつばらつく ----
    const LR = rng(seed + 31), D2R = Math.PI / 180;
    for (let i = 0; i < 4; i++) {
      const dx = (LR() - 0.5) * 2 * LAMP.JIT.x, dt = (LR() - 0.5) * 2 * LAMP.JIT.tilt, dyaw = (LR() - 0.5) * 2 * LAMP.JIT.yaw, dd = (LR() - 0.5) * 2 * LAMP.JIT.drop, dc = (LR() - 0.5) * 2 * LAMP.JIT.col;
      const x = LAMP.X[i] + dx, C = new THREE.Vector3(x, fy - LAMP.DROP + dd, fzF + LAMP.DZ), R2 = LAMP.R, LEN = LAMP.LEN;
      const outMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x7a7d80).multiplyScalar(1 + dc), roughness: 0.5, metalness: 0.5, map: lampTex(THREE, seed + 41 + i) });
      const sh = new THREE.Group(); sh.position.copy(C); sh.rotation.set((LAMP.TILT + dt) * D2R, dyaw * D2R, 0, "YXZ"); g.add(sh);
      const sg = new THREE.CylinderGeometry(R2, R2, LEN, 20, 1, true, -Math.PI / 2, Math.PI); sg.rotateZ(Math.PI / 2);
      sh.add(new THREE.Mesh(sg, outMat), new THREE.Mesh(sg, lampIn));
      for (const sx of [-1, 1]) { const cap = new THREE.CircleGeometry(R2, 20, -Math.PI / 2, Math.PI); cap.rotateY(-Math.PI / 2); const cm = new THREE.Mesh(cap, new THREE.MeshStandardMaterial({ color: outMat.color, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide })); cm.position.x = sx * LEN / 2; sh.add(cm); }
      for (const [yy, mat] of [[R2, lampRim], [-R2, outMat]]) { const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, LEN, 6), mat); rim.rotation.z = Math.PI / 2; rim.position.set(0, yy, 0); sh.add(rim); }
      sh.updateMatrix(); const P2 = new THREE.Vector3(0, -R2, 0).applyMatrix4(sh.matrix), P0 = new THREE.Vector3(x, fy - 0.03, fzF + 0.01), P1 = new THREE.Vector3(x, fy - 0.28, fzF + 0.55 * LAMP.DZ);
      const tube = (a, b) => { const len = a.distanceTo(b), m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 8), under); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m); };
      tube(P0, P1); tube(P1, P2);
      add(new THREE.SphereGeometry(0.035, 10, 8), under, P1.x, P1.y, P1.z); add(new THREE.BoxGeometry(0.08, 0.10, 0.03), under, P0.x, P0.y, P0.z);
    }
    // ---- 面の中身(フラップ)----
    const flapFace = def.cards ? buildFlapFace({ THREE, aniso }, def, g, faceMats) : null;
    g.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) { o.castShadow = true; o.receiveShadow = true; } });
    if (flapFace) g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === "PlaneGeometry" && o.material && o.material.vertexColors) o.castShadow = false; });
    scene.add(g); items.push({ def, g, faceMats, flapFace });
  }
  return { onView(v) {
    const gl = v.glow ?? 0; // 0 = 昼(灯りなし) 〜 1 = 夜
    for (const it of items) { it.g.visible = !v.boards || v.boards.includes(it.def.id); if (!it.g.visible) continue;
      for (const m of it.faceMats) { m.emissiveIntensity = gl * (it.def.glowK ?? 0.9) + (v.faceLift ?? 0); m.color.setScalar(v.faceK ?? 1); }
      if (it.flapFace) it.flapFace.update(v); }
  } };
}
// ---- 面に載せる字の検査(canvas に焼く字は、HyperFrames の check の文字検査に出ない。起動時に自分で検査して止める)----
// 文字 chars のうち、ページの Noto Sans JP(@font-face の unicode-range)に入っていない字を返す。HyperFrames は index.html に書いてある字だけを Noto Sans JP として取り込む
export function uncovered(chars) {
  const faces = [...document.fonts].filter((f) => f.family.replace(/["']/g, "") === "Noto Sans JP");
  const has = (f, cp) => f.unicodeRange.split(",").some((r) => { const m = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(r); if (!m) return false; return cp >= parseInt(m[1].replace(/\?/g, "0"), 16) && cp <= parseInt(m[2] || m[1].replace(/\?/g, "f"), 16); });
  return [...new Set(chars)].filter((c) => c.trim() && !faces.some((f) => has(f, c.codePointAt(0)))).sort().join("");
}
// 句読点(、。,.)を含む行があれば例外(上映先の決まりで使えないとき)
export function checkPunct(lines) { for (const l of lines) if (/[、。,.]/.test(l)) throw new Error("句読点がある: " + l); }
// 各行を font(例 `800 92px ${FONT}`)で測り、maxPx を超えたら例外。フォントを読み込んだあとに呼ぶ
export function checkWidth(lines, font, maxPx) { const g = mkCanvas(1, 1).getContext("2d"); g.font = font; for (const l of lines) if (g.measureText(l).width > maxPx) throw new Error("面からはみ出す: " + l); }
