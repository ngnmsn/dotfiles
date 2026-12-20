// 全編 3D の世界(Three.js)。道・路肩・地面・茂み・電柱と電線・柵・標識・空・光と影・動きのぶれ・フィルム風の仕上げ・コマごとの描き分け(draw)。
// 3D の看板の試作(T038)の world.js を、映像の中身に依らない形に作り直したもの。使い方は references/three-world.md と film-look.md。
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

const D = Math.PI / 180;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- 時間帯 ----
export const TOD = {
  noon:   { sky: "nowhere_road",        rot: 194, exp: 1.0,  bg: 1.0, sun: 2.6, sunCol: 0xfff1dc, env: 1.0, fog: ["#3a2c20", 40, 1500],  ground: [0.40, 0.36, 0.31], grade: [1.03, 1.0, 0.95], sat: 0.95 },
  golden: { sky: "goegap_road",         rot: 0,   exp: 1.0,  bg: 1.0, sun: 8.0, sunCol: 0xffc58a, env: 0.7, sunEl: 12, fog: ["#a8962f", 40, 950],  ground: [0.52, 0.46, 0.27], grade: [1.05, 1.0, 0.92], sat: 1.0 },
  sunset: { sky: "belfast_sunset",      rot: 0,   exp: 1.0,  bg: 1.0, sun: 1.0, sunCol: 0xff9a5a, env: 1.0, fog: ["#4a2c2c", 60, 1800],  ground: [0.42, 0.34, 0.30], grade: [1.04, 0.98, 0.98], sat: 1.05 },
  dusk:   { sky: "kiara_9_dusk",        rot: 0,   exp: 1.0,  bg: 1.0, sun: 0.0, sunCol: 0xffffff, env: 1.0, fog: ["#3a3038", 60, 1800],  ground: [0.38, 0.34, 0.32], grade: [1.0, 1.0, 1.02], sat: 1.0 },
  night:  { sky: "rogland_clear_night", rot: 0,   exp: 1.0,  bg: 1.0, sun: 0.0, sunCol: 0xffffff, env: 0.5, fog: ["#04060a", 30, 500],   ground: [0.40, 0.36, 0.31], grade: [0.98, 1.0, 1.06], sat: 0.9, head: 1 },
};

// 仕上げの質感。none = いまの仕上げ / L1 弱 / L2 中 / L3 強
// vig 周辺の暗さ / grainC [粗い粒の大きさ px, 粗い粒の幅, 細かい粒の幅] / grainW 粒子を中間の明るさで強くするか(0・1) / halo [強さ, 半径 px]
// lift 黒の浮き / sT 影の色 / hT 明るい所の色 / sat 彩度に掛ける / con コントラスト(1.05)に掛ける / soft [混ぜる量, 半径 px] / ca 色のずれ(すみで px)
// weave [横 px, 縦 px, 回転 度](いちばん大きいとき)/ edge ふちを隠す拡大 / flicker 明るさのゆらぎ(±)/ dust ちりときず
// shoulder [a, cap] 明るい所の肩(色の調整のあと・周辺減光の前。v が a を超えた分を丸めて cap に近づける。[1, 1] = なし)
export const LOOK = {
  none: { vig: 0.35, grainC: [1.0, 0, 0.035],     grainW: 0, halo: [0, 10],    lift: 0,     sT: [1, 1, 1],        hT: [1, 1, 1],           sat: 1,    con: 1,    soft: [0, 1],      ca: 0,   weave: [0, 0, 0],       edge: 1,     flicker: 0,     dust: false, shoulder: [1, 1] },
  L1:   { vig: 0.45, grainC: [1.6, 0.044, 0.040], grainW: 1, halo: [0.06, 10], lift: 0.010, sT: [0.985, 1, 1.02], hT: [1.015, 1, 0.98],    sat: 0.97, con: 1.00, soft: [0.25, 0.8], ca: 0,   weave: [0.4, 0.3, 0],   edge: 1.002, flicker: 0,     dust: false, shoulder: [1, 1] },
  L2:   { vig: 0.60, grainC: [2.2, 0.081, 0.044], grainW: 1, halo: [0.12, 14], lift: 0.022, sT: [0.96, 1, 1.04],  hT: [1.03, 1, 0.965],    sat: 0.92, con: 1.03, soft: [0.5, 0.9],  ca: 0.8, weave: [1.0, 0.7, 0.015], edge: 1.005, flicker: 0.008, dust: false, shoulder: [1, 1] },
  L3:   { vig: 0.85, grainC: [3.0, 0.140, 0.049], grainW: 1, halo: [0.22, 20], lift: 0.045, sT: [0.93, 1, 1.06],  hT: [1.06, 1.005, 0.90], sat: 0.84, con: 1.00, soft: [0.8, 1.3],  ca: 1.8, weave: [1.6, 1.2, 0.03],  edge: 1.008, flicker: 0.02,  dust: true, shoulder: [0.88, 0.97] },
};

// ---- 道の形(s = 進んだ距離 m。−z に進む)----
const S = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 道のカーブ(横ずれ cx)と起伏(高さ hy)。既定は試作の道。createWorld の opts.road = { cx, hy, length } か、setRoad で差し替える(世界を作る前に)
const DEFAULT_ROAD = {
  cx: (s) => 80 * S(s, 900, 1400) - 150 * S(s, 1700, 2300) + 70 * S(s, 2750, 3250),
  hy: (s) => 16 * Math.exp(-(((s - 2650) / 230) ** 2)),
  length: 3600,
};
let ROAD = DEFAULT_ROAD;
export function setRoad(r = {}) { ROAD = { ...DEFAULT_ROAD, ...r }; }
export const cx = (s) => ROAD.cx(s);
export const hy = (s) => ROAD.hy(s);
const dcx = (s) => (cx(s + 0.5) - cx(s - 0.5));
const dhy = (s) => (hy(s + 0.5) - hy(s - 0.5));
export const sMaxOf = () => ROAD.length;
export function frame(s) {
  const fx = dcx(s), f = new THREE.Vector3(fx, 0, -1).normalize();
  const r = new THREE.Vector3(1, 0, fx).normalize();
  return { c: new THREE.Vector3(cx(s), hy(s), -s), f, r, slope: dhy(s) };
}

function ribbon(s0, s1, step, offL, offR, yOff, uL, uR, vLen) {
  const pos = [], uv = [], idx = [];
  let n = 0;
  for (let s = s0; s <= s1 + 1e-6; s += step, n++) {
    const fr = frame(s);
    const L = fr.c.clone().addScaledVector(fr.r, offL), R = fr.c.clone().addScaledVector(fr.r, offR);
    pos.push(L.x, L.y + yOff, L.z, R.x, R.y + yOff, R.z);
    uv.push(uL, s / vLen, uR, s / vLen);
  }
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

let ASSETS_DIR = "assets";
const loadTex = (url) => new THREE.TextureLoader().loadAsync(url);
function tiled(tex, aniso, srgb) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = aniso; tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return tex; }
async function pbr(name, aniso) {
  const [d, n, a] = await Promise.all(["diff", "nor_gl", "arm"].map((k) => loadTex(`${ASSETS_DIR}/tex/${name}_${k}_2k.jpg`)));
  return { map: tiled(d, aniso, true), normalMap: tiled(n, aniso, false), roughnessMap: tiled(a, aniso, false) };
}

// 路面の線と汚れ。幅 7.4m × 長さ 36m。中央は「片側が実線・片側が破線」の黄色
function makeMarkings() {
  const W = 1024, H = 4096, LEN = 36, ppmX = W / 7.4, ppmY = H / LEN;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); const R = rng(20261219);
  const X = (m) => (m + 3.7) * ppmX;
  for (const lane of [-1.85, 1.85]) for (const off of [-0.85, 0.85]) {
    const x = X(lane + off), grd = g.createLinearGradient(x - 0.5 * ppmX, 0, x + 0.5 * ppmX, 0);
    grd.addColorStop(0, "rgba(0,0,0,0)"); grd.addColorStop(0.5, "rgba(0,0,0,0.22)"); grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd; g.fillRect(x - 0.5 * ppmX, 0, 1.0 * ppmX, H);
  }
  for (let i = 0; i < 30; i++) {
    const lane = R() < 0.5 ? -1.85 : 1.85, x = X(lane + (R() - 0.5) * 0.6), y = R() * H, rx = (0.08 + R() * 0.2) * ppmX, ry = (0.2 + R() * 0.7) * ppmY;
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(10,8,6,${0.25 + R() * 0.25})`); gr.addColorStop(1, "rgba(10,8,6,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
  }
  g.strokeStyle = "rgba(12,12,12,0.6)"; g.lineCap = "round";
  for (let i = 0; i < 18; i++) {
    let x = R() * W, y = R() * H; g.lineWidth = 1.5 + R() * 3; g.beginPath(); g.moveTo(x, y);
    const len = 4 + Math.floor(R() * 9);
    for (let k = 0; k < len; k++) { x += (R() - 0.5) * 50; y += 40 + R() * 120; g.lineTo(x, y); }
    g.stroke();
  }
  const lines = document.createElement("canvas"); lines.width = W; lines.height = H;
  const l = lines.getContext("2d");
  l.fillStyle = "#c79a1e";
  l.fillRect(X(0.10 - 0.05), 0, 0.10 * ppmX, H);                       // 実線
  for (let y0 = 0; y0 < LEN; y0 += 12) l.fillRect(X(-0.10 - 0.05), y0 * ppmY, 0.10 * ppmX, 3 * ppmY); // 破線 3m + 9m
  l.fillStyle = "#e8e4d8"; for (const ex of [-3.4, 3.4]) l.fillRect(X(ex - 0.05), 0, 0.10 * ppmX, H);
  l.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 380; i++) {
    const x = R() * W, y = R() * H, w = (0.02 + R() * 0.08) * ppmX, h = (0.03 + R() * 0.5) * ppmY;
    l.fillStyle = `rgba(0,0,0,${0.35 + R() * 0.65})`; l.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 7000; i++) { l.fillStyle = `rgba(0,0,0,${R() * 0.5})`; l.fillRect(R() * W, R() * H, 1 + R() * 3, 1 + R() * 6); }
  g.drawImage(lines, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.wrapS = THREE.ClampToEdgeWrapping;
  return { tex: t, len: LEN };
}

function signTex(kind) {
  const c = document.createElement("canvas"); const g = c.getContext("2d");
  if (kind === "speed") {
    c.width = 380; c.height = 455; g.fillStyle = "#eeeeea"; g.fillRect(0, 0, 380, 455);
    g.strokeStyle = "#111"; g.lineWidth = 12; g.strokeRect(16, 16, 348, 423);
    g.fillStyle = "#111"; g.textAlign = "center";
    g.font = "bold 70px Arial, Helvetica, sans-serif"; g.fillText("SPEED", 190, 105); g.fillText("LIMIT", 190, 180);
    g.font = "bold 190px Arial, Helvetica, sans-serif"; g.fillText("55", 190, 380);
  } else if (kind === "curve") {
    c.width = 512; c.height = 512; g.clearRect(0, 0, 512, 512);
    g.translate(256, 256); g.rotate(Math.PI / 4);
    g.fillStyle = "#e9b800"; g.fillRect(-176, -176, 352, 352); g.strokeStyle = "#111"; g.lineWidth = 9; g.strokeRect(-162, -162, 324, 324);
    g.rotate(-Math.PI / 4); g.strokeStyle = "#111"; g.lineWidth = 34; g.lineCap = "butt"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(-40, 130); g.lineTo(-40, 20); g.quadraticCurveTo(-40, -60, 50, -70); g.stroke();
    g.fillStyle = "#111"; g.beginPath(); g.moveTo(110, -72); g.lineTo(40, -125); g.lineTo(40, -18); g.fill();
  } else if (kind === "mile") {
    c.width = 128; c.height = 512; g.fillStyle = "#0b6b3a"; g.fillRect(0, 0, 128, 512);
    g.strokeStyle = "#eee"; g.lineWidth = 6; g.strokeRect(6, 6, 116, 500);
    g.fillStyle = "#eee"; g.textAlign = "center"; g.font = "bold 40px Arial"; g.fillText("MILE", 64, 70);
    g.font = "bold 120px Arial"; g.fillText("1", 64, 220); g.fillText("7", 64, 350);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

function woodTex() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 512; const g = c.getContext("2d"); const R = rng(5150);
  g.fillStyle = "#6b5646"; g.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 260; i++) { const x = R() * 64, v = 40 + R() * 90; g.fillStyle = `rgba(${v * 1.1 | 0},${v * 0.9 | 0},${v * 0.75 | 0},${0.15 + R() * 0.35})`; g.fillRect(x, R() * 512, 1 + R() * 2, 30 + R() * 200); }
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.8, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.5)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

// 茂み(横から見た形 = 左半分 / 真上から見た形 = 右半分)
function bushTex(seed) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d"); const R = rng(seed);
  const nl = 5 + Math.floor(R() * 4), lobes = [], lt = [];
  for (let i = 0; i < nl; i++) { const r = 26 + R() * 36; lobes.push([128 + (R() - 0.5) * 120, 250 - r * (0.45 + R() * 0.5) - R() * 26, r]); lt.push([384 + (R() - 0.5) * 110, 128 + (R() - 0.5) * 110, 26 + R() * 34]); }
  const dot = (x, y, rad, v) => { g.fillStyle = `rgb(${v | 0},${v * (0.93 + R() * 0.1) | 0},${v * (0.68 + R() * 0.14) | 0})`; g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.fill(); };
  for (let i = 0; i < 5200; i++) {
    const L = lobes[Math.floor(R() * nl)], a = R() * 6.2832, rr = Math.sqrt(R()) * L[2] * (1 + 0.3 * R() * R());
    const x = L[0] + Math.cos(a) * rr, y = Math.min(253, L[1] + Math.sin(a) * rr * 0.85); if (y < 3 || x < 4 || x > 252) continue;
    dot(x, y, 1.5 + R() * 3.5, (120 + R() * 110) * (0.55 + 0.6 * (1 - y / 256)));
  }
  for (let i = 0; i < 4200; i++) {
    const L = lt[Math.floor(R() * nl)], a = R() * 6.2832, rr = Math.sqrt(R()) * L[2] * (1 + 0.3 * R() * R()), x = L[0] + Math.cos(a) * rr, y = L[1] + Math.sin(a) * rr; if (x < 260 || x > 508 || y < 4 || y > 252) continue;
    dot(x, y, 1.5 + R() * 4, (130 + R() * 110) * (1.05 - 0.4 * Math.min(1, rr / L[2]) * R()));
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function bushGeo(flat) {
  const p = [], uv = [], n = [], idx = [];
  const quad = (a, b, c2, d, u0, u1) => { const i = p.length / 3; p.push(...a, ...b, ...c2, ...d); uv.push(u0, 0, u1, 0, u1, 1, u0, 1); for (let k = 0; k < 4; k++) n.push(0, 1, 0); idx.push(i, i + 1, i + 2, i, i + 2, i + 3, i, i + 2, i + 1, i, i + 3, i + 2); };
  if (flat) quad([-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], 0.5, 1);
  else { quad([-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0], 0, 0.5); quad([0, 0, -0.5], [0, 0, 0.5], [0, 1, 0.5], [0, 1, -0.5], 0, 0.5); quad([-0.35, 0, -0.35], [0.35, 0, 0.35], [0.35, 1, 0.35], [-0.35, 1, -0.35], 0, 0.5); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setIndex(idx); return g;
}

function sunFromHDR(tex) {
  const { data, width, height } = tex.image; const half = data instanceof Uint16Array;
  let best = -1, bi = 0;
  for (let i = 0; i < width * height; i += 1) {
    const r = half ? THREE.DataUtils.fromHalfFloat(data[i * 4]) : data[i * 4], g = half ? THREE.DataUtils.fromHalfFloat(data[i * 4 + 1]) : data[i * 4 + 1];
    const l = r + g; if (l > best) { best = l; bi = i; }
  }
  const x = bi % width, y = Math.floor(bi / width);
  const u = (x + 0.5) / width, v = 1 - (y + 0.5) / height;
  const lon = (u - 0.5) * 2 * Math.PI, lat = (v - 0.5) * Math.PI;
  return { dir: new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)), peak: best, u, v };
}

// canvas: 画面に出す <canvas>(1920×1080)。todNames: 使う時間帯の名前。opts: { road({cx, hy, length}), tod, look, sMin, sMax(茂み・電柱・柵を置く範囲 m), signs({speed, curve, mile} = 標識を置く s の配列), build(ctx)(看板・車を足す), assets(素材のフォルダ), width, height, shadowSize, bushK, bushShadow, fastScale(速く動くコマの描き先の大きさ。既定 1) }
export async function createWorld(canvas, todNames, opts = {}) {
  if (opts.road) setRoad(opts.road);
  if (opts.tod) Object.assign(TOD, opts.tod);                          // 時間帯の追加・上書き(sky = assets/sky/<名前>.jpg と <名前>_2k.hdr)
  if (opts.look) Object.assign(LOOK, opts.look);                       // 質感の追加・上書き
  const W = opts.width || 1920, H = opts.height || 1080;
  const sMin = opts.sMin ?? -150, sMax = opts.sMax ?? 1150, ASSETS = opts.assets || "assets";
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(W, H, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.autoClear = false;
  ASSETS_DIR = ASSETS;
  const aniso = r.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  const FG = 1; // 手前に重ねる物のレイヤー
  const fg = (m) => { m.layers.enable(FG); return m; };

  // 空
  const skies = {};
  await Promise.all(todNames.map(async (n) => {
    const t = TOD[n];
    const [sky, hdr] = await Promise.all([loadTex(`${ASSETS}/sky/${t.sky}.jpg`), new HDRLoader().loadAsync(`${ASSETS}/sky/${t.sky}_2k.hdr`)]);
    sky.mapping = THREE.EquirectangularReflectionMapping; sky.colorSpace = THREE.SRGBColorSpace;
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    skies[n] = { sky, hdr, sun: sunFromHDR(hdr) };
  }));

  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.layers.enable(FG);
  sun.castShadow = true; sun.shadow.mapSize.set(opts.shadowSize || 4096, opts.shadowSize || 4096);
  const sc = sun.shadow.camera; sc.left = -110; sc.right = 110; sc.top = 110; sc.bottom = -110; sc.near = 1; sc.far = 1600;
  sun.shadow.bias = -0.00007; sun.shadow.normalBias = 0.04;   // 11cm(俯瞰と同じ値を、すべての絵に)
  scene.add(sun, sun.target);
  const heads = [-0.7, 0.7].map(() => { const s = new THREE.SpotLight(0xfff0d6, 0, 0, 0.30, 0.9, 2); s.layers.enable(FG); scene.add(s, s.target); return s; });

  // 道
  const mkg = makeMarkings();
  const road = await pbr("asphalt_02", aniso);
  const roadMat = new THREE.MeshStandardMaterial({ ...road, color: new THREE.Color(0.62, 0.62, 0.62), roughness: 1, metalness: 0 });
  const roadMesh = new THREE.Mesh(ribbon(0, ROAD.length, 4, -3.7, 3.7, 0.0, 0, 7.4 / 3, 3), roadMat); roadMesh.receiveShadow = true; scene.add(roadMesh);
  mkg.tex.anisotropy = aniso;
  const markMat = new THREE.MeshStandardMaterial({ map: mkg.tex, transparent: true, roughness: 0.85, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mark = new THREE.Mesh(ribbon(0, ROAD.length, 4, -3.7, 3.7, 0.004, 0, 1, mkg.len), markMat); mark.receiveShadow = true; mark.renderOrder = 1; scene.add(mark);

  // 路肩
  const sh = await pbr("sandy_gravel_02", aniso);
  const shMat = new THREE.MeshStandardMaterial({ ...sh, color: new THREE.Color(0.50, 0.46, 0.42), roughness: 1, metalness: 0 });
  for (const sx of [-1, 1]) {
    const a = sx < 0 ? -5.6 : 3.7, b = sx < 0 ? -3.7 : 5.6;
    const m = new THREE.Mesh(ribbon(0, ROAD.length, 4, a, b, -0.004, 0, 1.9 / 2, 2), shMat); m.receiveShadow = true; scene.add(m);
    const v = new THREE.Mesh(ribbon(0, ROAD.length, 4, sx < 0 ? -7.4 : 5.6, sx < 0 ? -5.6 : 7.4, 0, 0, 0.9, 2), shMat);
    // 路肩の外側を地面まで下げる
    const pa = v.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const outer = (sx < 0) ? (i % 2 === 0) : (i % 2 === 1); pa.setY(i, pa.getY(i) + (outer ? -0.09 : -0.004)); }
    v.geometry.computeVertexNormals(); v.receiveShadow = true; scene.add(v);
  }

  // 地面(高さは s だけで決まる。色むらは頂点色)
  const gd = await pbr("gravelly_sand", aniso);
  let gdTopMap = null, gdMapSide = null;   // 地面の絵: 俯瞰のとき・それ以外
  const topOnly = [];                      // 俯瞰の絵のときだけ見せる物(shoot() で切り替える)
  const NX = 60, NZ = 340, GX = 7000, Z0 = 600, Z1 = -ROAD.length - 2600;
  const gpos = [], guv = [], gcol = [], gidx = [];
  const R0 = rng(99); const lat = new Float32Array(64 * 64).map(() => R0());
  const noise = (x, z) => { const fx = ((x % 64) + 64) % 64, fz = ((z % 64) + 64) % 64, x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0, x1 = (x0 + 1) % 64, z1 = (z0 + 1) % 64; const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz); return (lat[z0 * 64 + x0] * (1 - sx) + lat[z0 * 64 + x1] * sx) * (1 - sz) + (lat[z1 * 64 + x0] * (1 - sx) + lat[z1 * 64 + x1] * sx) * sz; };
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const u = i / NX, x = (Math.sign(u - 0.5) * Math.pow(Math.abs(u - 0.5) * 2, 2.2)) * GX / 2, z = Z0 + (Z1 - Z0) * (j / NZ), s = -z;
    gpos.push(x + cx(Math.max(0, Math.min(ROAD.length, s))) * 0, hy(s) - 0.09, z); guv.push(x / 16, z / 16);
    const nn = 0.72 + 0.4 * noise(x / 23, z / 23) + 0.2 * noise(x / 6, z / 6); gcol.push(nn, nn * (0.96 + 0.08 * noise(x / 40 + 9, z / 40)), nn * 0.94);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c2 = a + NX + 1, d = c2 + 1; gidx.push(a, b, c2, b, d, c2); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(gpos, 3)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(guv, 2)); gg.setAttribute("color", new THREE.Float32BufferAttribute(gcol, 3)); gg.setIndex(gidx); gg.computeVertexNormals();
  { const c = document.createElement("canvas"); c.width = c.height = 2048; const g2 = c.getContext("2d"); const RG = rng(31337);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g2.drawImage(gd.map.image, x * 512, y * 512, 512, 512);
    const blotOn = (g2, RG) => (n, r0, r1, colf) => { for (let i = 0; i < n; i++) { const x = RG() * 2048, y = RG() * 2048, rr = r0 + RG() * (r1 - r0), cc = colf(); for (const ox of [-2048, 0, 2048]) for (const oy of [-2048, 0, 2048]) { if (x + ox < -rr || x + ox > 2048 + rr || y + oy < -rr || y + oy > 2048 + rr) continue; const gr = g2.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr); gr.addColorStop(0, cc); gr.addColorStop(1, cc.replace(/[\d.]+\)$/, "0)")); g2.fillStyle = gr; g2.beginPath(); g2.arc(x + ox, y + oy, rr, 0, 6.2832); g2.fill(); } } };
    const blot = blotOn(g2, RG);
    blot(260, 40, 300, () => RG() < 0.6 ? `rgba(40,28,18,${0.12 + RG() * 0.22})` : `rgba(235,215,185,${0.08 + RG() * 0.16})`);
    blot(5200, 1.5, 7, () => `rgba(${30 + RG() * 40 | 0},${24 + RG() * 30 | 0},${18 + RG() * 22 | 0},${0.35 + RG() * 0.5})`);
    blot(1500, 2, 6, () => `rgba(${170 + RG() * 60 | 0},${160 + RG() * 50 | 0},${140 + RG() * 50 | 0},${0.3 + RG() * 0.4})`);
    // 俯瞰の絵のときだけ貼る 2枚目(斑点を大きく・くり返しを約 52m ごとに・斜めに。16m おきに同じ斑点が並ぶのを避ける)
    { const c2 = document.createElement("canvas"); c2.width = c2.height = 2048; const gb = c2.getContext("2d"), R2 = rng(31338), blot2 = blotOn(gb, R2);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) gb.drawImage(gd.map.image, x * 512, y * 512, 512, 512);
      blot2(140, 20, 120, () => R2() < 0.6 ? `rgba(40,28,18,${0.10 + R2() * 0.16})` : `rgba(235,215,185,${0.08 + R2() * 0.12})`);
      blot2(500, 2, 6, () => `rgba(${30 + R2() * 40 | 0},${24 + R2() * 30 | 0},${18 + R2() * 22 | 0},${0.25 + R2() * 0.25})`);
      gdTopMap = new THREE.CanvasTexture(c2); tiled(gdTopMap, aniso, true); gdTopMap.repeat.set(0.31, 0.31); gdTopMap.rotation = 0.6; }
    const t = new THREE.CanvasTexture(c); tiled(t, aniso, true); gdMapSide = t; gd.map = t; gd.normalMap.repeat.set(3.2, 3.2); gd.roughnessMap.repeat.set(3.2, 3.2); }
  const gdMat = new THREE.MeshStandardMaterial({ ...gd, color: new THREE.Color(0.47, 0.41, 0.35), roughness: 1, metalness: 0, vertexColors: true });
  const ground = new THREE.Mesh(gg, gdMat); ground.receiveShadow = true; scene.add(ground);

  // ---- 俯瞰の絵のときだけ見える地面の足し物----
  // 大きなむら: 640 × 640m の板。下の色に絵の色を掛ける(= 明暗のむら・枯れた水の流れた跡)
  { const SZ = 2048, c = document.createElement("canvas"); c.width = c.height = SZ; const g = c.getContext("2d"), RM = rng(20261230), PXM = SZ / 640;
    g.fillStyle = "rgb(204,204,204)"; g.fillRect(0, 0, SZ, SZ);
    const spot = (n, m0, m1, a0, a1) => { for (let i = 0; i < n; i++) {
      const x = RM() * SZ, y = RM() * SZ, rr = (m0 + RM() * (m1 - m0)) * PXM, dark = RM() < 0.6, f = RM(), al = a0 + RM() * (a1 - a0);
      const col = dark ? [168 + f * 26, 158 + f * 26, 146 + f * 26] : [222 + f * 24, 218 + f * 22, 204 + f * 22], cs = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},`;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, cs + al + ")"); gr.addColorStop(1, cs + "0)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 6.2832); g.fill(); } };
    spot(110, 12, 60, 0.5, 0.9); spot(500, 4, 12, 0.3, 0.6);
    // 枯れた水の流れた跡: 板の端から端へ、道(縦方向)に対して 35〜55° で横切る折れ線
    const stroke = (pts, w) => { for (const [lw, al] of [[w, 0.25], [w * 0.5, 0.6]]) { g.strokeStyle = `rgba(244,236,220,${al})`; g.lineWidth = lw; g.lineCap = g.lineJoin = "round"; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); } };
    for (let k = 0; k < 5; k++) {
      const w = (2.5 + RM() * 2.5) * PXM, sgn = RM() < 0.5 ? 1 : -1; let ang = (35 + RM() * 20) * D, x = sgn > 0 ? 0 : SZ, y = RM() * SZ;
      const pts = [[x, y]], branchAt = k < 3 ? 2 + Math.floor(RM() * 6) : -1, base = ang; let bp = null;
      for (let i = 0; i < 80 && x >= 0 && x <= SZ && y >= 0 && y <= SZ; i++) { const st = (20 + RM() * 10) * PXM; ang = Math.max(base - 25 * D, Math.min(base + 25 * D, ang + (RM() - 0.5) * 50 * D)); x += sgn * Math.sin(ang) * st; y += Math.cos(ang) * st; pts.push([x, y]); if (i === branchAt) bp = [x, y, sgn, ang]; }
      stroke(pts, w);
      if (bp) { let [bx, by, bs, ba] = bp; ba += (RM() < 0.5 ? 1 : -1) * (20 + RM() * 20) * D; const q = [[bx, by]]; for (let i = 0; i < 40 && bx >= 0 && bx <= SZ && by >= 0 && by <= SZ; i++) { const st = (20 + RM() * 10) * PXM; ba += (RM() - 0.5) * 30 * D; bx += bs * Math.sin(ba) * st; by += Math.cos(ba) * st; q.push([bx, by]); } stroke(q, w * 0.7); }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = aniso;
    const pg = new THREE.PlaneGeometry(640, 640); pg.rotateX(-Math.PI / 2);
    const pm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    const mud = new THREE.Mesh(pg, pm); mud.position.set(0, -0.075, -380); mud.renderOrder = -1; mud.frustumCulled = false; scene.add(mud); topOnly.push(mud); }

  // 路肩のふち(道の中心から 3.2〜9.2m。右は右へ・左は左へ)
  { const W = 512, H = 4096, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), RS = rng(20261231), PX = W / 6, PY = H / 96;
    const blob = (x, y, rx, ry, col, al) => { for (const oy of [-H, 0, H]) { if (y + oy < -ry || y + oy > H + ry) continue; g.save(); g.translate(x, y + oy); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(${col},${al})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore(); } };
    for (let i = 0; i < 150; i++) { const x = 307 + RS() * 133, y = RS() * H, rx = (0.25 + RS() * 0.85) * PX, st = 1 + RS() * 1.5, al = 0.45 + RS() * 0.4; blob(x, y, rx, rx * st, "138,96,64", al); }
    for (let i = 0; i < 46; i++) { const x = 10 + RS() * 51, y = RS() * H, len = 1.5 + RS() * 7.5, wd = 0.15 + RS() * 0.35, al = 0.25 + RS() * 0.35; blob(x, y, wd * PX / 2, len * PY / 2, "196,150,112", al); }
    for (let i = 0; i < 40; i++) { const x = 51 + RS() * 297, y = RS() * H, len = 4 + RS() * 26, wd = 0.2 + RS() * 0.5, dark = RS() < 0.5, al = 0.08 + RS() * 0.12; blob(x, y, wd * PX / 2, len * PY / 2, dark ? "90,60,40" : "226,190,150", al); }
    g.strokeStyle = "rgba(84,58,42,0.22)"; g.lineWidth = 0.18 * PX; g.lineCap = "round"; g.lineJoin = "round";
    for (let k = 0; k < 3; k++) {   // 路肩に寄った車のタイヤの跡: 26px から外へ出て、まっすぐ進み、また 26px へ戻る
      const out = 154 + RS() * 76, y0 = RS() * H, ramp = (6 + RS() * 4) * PY, run = (8 + RS() * 12) * PY, sm3 = (t) => t * t * (3 - 2 * t);
      for (const oy of [-H, 0, H]) for (const dx of [0, 1.2 * PX]) { g.beginPath(); const N = 40, tot = ramp * 2 + run;
        for (let i = 0; i <= N; i++) { const u = i / N * tot, off = u < ramp ? sm3(u / ramp) : u < ramp + run ? 1 : 1 - sm3((u - ramp - run) / ramp), x = 26 + (out - 26) * off + dx; i ? g.lineTo(x, y0 + u + oy) : g.moveTo(x, y0 + u + oy); }
        g.stroke(); }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapT = THREE.RepeatWrapping; tex.wrapS = THREE.ClampToEdgeWrapping; tex.anisotropy = aniso;
    const texL = tex.clone(); texL.offset.y = 0.37; texL.needsUpdate = true;
    const mk = (t) => new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (const [geo, t] of [[ribbon(0, ROAD.length, 4, 3.2, 9.2, 0.012, 0, 1, 96), tex], [ribbon(0, ROAD.length, 4, -9.2, -3.2, 0.012, 1, 0, 96), texL]]) { const m = new THREE.Mesh(geo, mk(t)); m.receiveShadow = true; m.renderOrder = 1; scene.add(m); topOnly.push(m); } }

  // 茂み(立てた板 = いつも / 寝かせた板 = 真上から見るときだけ)
  const bgV = bushGeo(false), bgF = bushGeo(true); const RB = rng(4242); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sv = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color();
  const palette = [[0.80, 0.72, 0.46], [0.50, 0.54, 0.38], [0.52, 0.44, 0.32], [0.76, 0.68, 0.48], [0.58, 0.58, 0.42], [0.40, 0.38, 0.30], [0.66, 0.58, 0.40]];
  const TOP_BUSH_SHADOW = true, SIDE_BUSH_SHADOW = false;   // 立てた板の茂みが影を落とすか(俯瞰の絵は影あり・車の目線の絵はなし)
  const flats = [], bushMats = [], flatInfo = [], stands = [];
  for (let k = 0; k < 4; k++) {
    const N = Math.round(90000 * (sMax - sMin + 300) / 4600 * (opts.bushK ?? 1)), mat = new THREE.MeshStandardMaterial({ map: bushTex(100 + k), alphaTest: 0.5, roughness: 1, metalness: 0 });
    const im = new THREE.InstancedMesh(bgV, mat, N), imF = new THREE.InstancedMesh(bgF, mat, N);
    for (let i = 0; i < N; i++) {
      const s = sMin - 150 + RB() * (sMax - sMin + 300), zone = RB(), side = RB() < 0.5 ? -1 : 1;
      const d = zone < 0.5 ? 5.8 + Math.pow(RB(), 1.4) * 45 : zone < 0.85 ? 40 + RB() * 140 : 150 + Math.pow(RB(), 1.2) * 600;
      const sc2 = Math.max(0, Math.min(ROAD.length, s)), fx = dcx(sc2), rx = 1 / Math.hypot(1, fx);
      const small = RB() < 0.45;
      const w = small ? 0.2 + RB() * 0.35 : (0.5 + RB() * 0.75) * (zone < 0.5 ? 1 : 1.3), h = w * (0.55 + RB() * 0.4);
      if (d < 7.0 && w > 0.5) { im.setMatrixAt(i, m4.makeScale(0, 0, 0)); imF.setMatrixAt(i, m4); im.setColorAt(i, col.setRGB(0, 0, 0)); imF.setColorAt(i, col); continue; }
      pv.set(cx(sc2) + side * d * rx, hy(s) - 0.11, -s + side * d * fx * rx);
      q.setFromAxisAngle(up, RB() * 6.2832); sv.set(w, h, w); m4.compose(pv, q, sv); im.setMatrixAt(i, m4);
      pv.y += h * 0.15; sv.set(w, h, w); m4.compose(pv, q, sv); imF.setMatrixAt(i, m4);
      const p = palette[Math.floor(RB() * palette.length)], v = 0.75 + RB() * 0.45; col.setRGB(p[0] * v, p[1] * v, p[2] * v); im.setColorAt(i, col); imF.setColorAt(i, col);
    }
    stands.push(im); im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    imF.castShadow = false; imF.receiveShadow = true; imF.frustumCulled = false; imF.visible = false; scene.add(imF); flats.push(imF); bushMats.push(mat); flatInfo.push({ imF, N });
  }

  // 寝かせた板(俯瞰の絵でだけ見える)に、大きさと色のばらつきを足す。茂みを置くループの乱数(RB)は使わない
  { const sm2 = new THREE.Matrix4(), cc = new THREE.Color();
    flatInfo.forEach(({ imF, N }, k) => { const R2 = rng(7000 + k);
      for (let i = 0; i < N; i++) {
        const r = R2(), kk = 0.9 + 1.3 * r * r, u = R2();
        imF.getMatrixAt(i, m4); m4.multiply(sm2.makeScale(kk, 1, kk)); imF.setMatrixAt(i, m4);
        if (u < 0.35 || u >= 0.85) { imF.getColorAt(i, cc); if (u < 0.35) cc.multiply(col.setRGB(0.55, 0.62, 0.45)); else cc.multiply(col.setRGB(1.15, 1.05, 0.85)); imF.setColorAt(i, cc); }
      }
      imF.instanceMatrix.needsUpdate = true; if (imF.instanceColor) imF.instanceColor.needsUpdate = true; }); }

  // 電柱と電線(左側 9.5m)
  const wood = woodTex(); const RP = rng(777);
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 9.8, 12); poleGeo.translate(0, 4.9, 0);
  const armGeo = new THREE.BoxGeometry(2.5, 0.11, 0.13), insGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.16, 8);
  const insMat = new THREE.MeshStandardMaterial({ color: 0x8c8a80, roughness: 0.4 });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.6 });
  const tops = [], wires = [];   // wires = 電線(俯瞰の絵のときは隠す)
  for (let s = 20; s < ROAD.length; s += 50) { if (s < sMin - 200 || s > sMax + 900) continue;
    const fr = frame(s), v = 0.8 + RP() * 0.35;
    const mat = new THREE.MeshStandardMaterial({ map: wood, color: new THREE.Color(0.95 * v, 0.88 * v, 0.80 * v), roughness: 0.95, metalness: 0 });
    const grp = new THREE.Group(); grp.position.copy(fr.c).addScaledVector(fr.r, -9.5); grp.position.y -= 0.1;
    grp.rotation.y = Math.atan2(-fr.f.x, -fr.f.z) + (RP() - 0.5) * 0.06; grp.rotation.z = (RP() - 0.5) * 0.035;
    const p = fg(new THREE.Mesh(poleGeo, mat)), a = fg(new THREE.Mesh(armGeo, mat)); a.position.y = 8.9;
    grp.add(p, a);
    const tp = [];
    for (const ox of [-1.1, 0, 1.1]) { const ins = fg(new THREE.Mesh(insGeo, insMat)); ins.position.set(ox, ox === 0 ? 9.88 : 9.03, 0); grp.add(ins); tp.push(new THREE.Vector3(ox, ox === 0 ? 9.96 : 9.11, 0)); }
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(grp); grp.updateMatrixWorld(true); tops.push(tp.map((t) => t.applyMatrix4(grp.matrixWorld)));
  }
  for (let i = 0; i < tops.length - 1; i++) for (let k = 0; k < 3; k++) {
    const a = tops[i][k], b = tops[i + 1][k], pts = [];
    for (let j = 0; j <= 10; j++) { const t = j / 10, p = a.clone().lerp(b, t); p.y -= 1.1 * 4 * t * (1 - t); pts.push(p); }
    const w = fg(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.018, 5, false), wireMat)); w.castShadow = true; scene.add(w); wires.push(w);
  }

  // 柵(両側 7.6m)
  const postGeo = new THREE.BoxGeometry(0.07, 1.35, 0.07); postGeo.translate(0, 0.675, 0);
  const postMat = new THREE.MeshStandardMaterial({ map: wood, color: new THREE.Color(0.85, 0.8, 0.74), roughness: 1 });
  const F0 = Math.max(0, Math.floor((sMin - 150) / 5) * 5), F1 = Math.min(ROAD.length - 5, sMax + 600);
  const nPost = (Math.floor((F1 - F0) / 5) + 1) * 2, posts = fg(new THREE.InstancedMesh(postGeo, postMat, nPost)); let pi = 0;
  for (let s = F0; s <= F1; s += 5) for (const sx of [-1, 1]) {
    const fr = frame(s); pv.copy(fr.c).addScaledVector(fr.r, sx * 7.6); pv.y -= 0.1;
    q.setFromAxisAngle(up, RP() * 0.6); sv.set(1, 0.92 + RP() * 0.16, 1); m4.compose(pv, q, sv); posts.setMatrixAt(pi++, m4);
  }
  posts.castShadow = true; posts.frustumCulled = false; scene.add(posts);
  const fenceParts = [posts];
  const fwMat = new THREE.MeshBasicMaterial({ color: 0x4a443e, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const h of [0.35, 0.65, 0.95, 1.22]) {
    const g = ribbon(F0, F1, 5, sx * 7.6, sx * 7.6, 0, 0, 1, 1); const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) pa.setY(i, pa.getY(i) - 0.1 + h + (i % 2 ? 0.014 : 0));
    const m = fg(new THREE.Mesh(g, fwMat)); m.frustumCulled = false; scene.add(m); fenceParts.push(m);
  }

  // 標識
  const alu = new THREE.MeshStandardMaterial({ color: 0x9a9da0, roughness: 0.55, metalness: 0.7 });
  const postS = new THREE.MeshStandardMaterial({ color: 0x5d6a5c, roughness: 0.7, metalness: 0.4 });
  const signFaces = [];
  function addSign(kind, s, latOff, w, h, baseH, yawDeg) {
    const fr = frame(s), grp = new THREE.Group(); grp.position.copy(fr.c).addScaledVector(fr.r, latOff); grp.position.y -= 0.08;
    grp.rotation.y = Math.atan2(-fr.f.x, -fr.f.z) + Math.PI + yawDeg * D; grp.rotation.z = 1.2 * D;
    const post = fg(new THREE.Mesh(new THREE.BoxGeometry(0.07, baseH + h, 0.04), postS)); post.position.y = (baseH + h) / 2;
    const face = new THREE.MeshStandardMaterial({ map: signTex(kind), roughness: 0.5, metalness: 0, alphaTest: kind === "curve" ? 0.5 : 0 });
    signFaces.push(face);
    const board = fg(new THREE.Mesh(new THREE.PlaneGeometry(w, h), face)); board.position.set(0, baseH + h / 2, -0.03); board.rotation.y = Math.PI;
    const back = fg(new THREE.Mesh(new THREE.PlaneGeometry(w * (kind === "curve" ? 0.7 : 1), h * (kind === "curve" ? 0.7 : 1)), alu)); back.position.set(0, baseH + h / 2, -0.025); if (kind === "curve") back.rotation.z = Math.PI / 4;
    grp.add(post, board, back); grp.traverse((o) => { if (o.isMesh) o.castShadow = true; }); scene.add(grp);
  }
  for (const s of (opts.signs?.speed ?? [150, 1550, 2450])) addSign("speed", s, 6.0, 0.76, 0.91, 2.1, -4);
  for (const s of (opts.signs?.curve ?? [830, 1630, 2690])) addSign("curve", s, 6.0, 1.1, 1.1, 2.0, -3);
  for (const s of (opts.signs?.mile ?? [90, 690, 1890, 3000])) addSign("mile", s, 6.3, 0.25, 0.9, 1.2, 0);

  // 看板・車など(opts.build)
  const extra = opts.build ? opts.build({ scene, THREE, frame, fg, D, aniso }) : null;

  // カメラと出力
  const cam = new THREE.PerspectiveCamera(40, W / H, 0.08, 9000); cam.rotation.order = "YXZ";
  const rtSharp = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });   // ぶれなし(止め絵)用。MSAA あり
  const FS = Math.min(1, Math.max(0.25, opts.fastScale ?? 1));                                                           // 速く動くコマの描き先の大きさ(1 = 原寸。小さくすると軽くなり、少しやわらかくなる)
  const rtMid = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 0, depthBuffer: true });     // ぶれあり用(原寸)。重ねるので MSAA なし
  const rtFast = FS < 1 ? new THREE.WebGLRenderTarget(Math.round(W * FS), Math.round(H * FS), { type: THREE.HalfFloatType, samples: 0, depthBuffer: true }) : rtMid;   // ぶれあり用(速く動くコマ)    // ぶれあり用。重ねるので MSAA なし
  const rtAcc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
  const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const addMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { t: { value: null }, w: { value: 1 } }, vertexShader: vs, fragmentShader: `uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb * w, w); }` });
  // ハレーションのもと: rtAcc の明るい所だけを取り出して(brightMat)、横・縦にぼかす(blurMat)。480 × 270 の小さい描き先 2つ(rtH0 に出来上がる)
  const rtH0 = new THREE.WebGLRenderTarget(480, 270, { type: THREE.HalfFloatType, depthBuffer: false }), rtH1 = new THREE.WebGLRenderTarget(480, 270, { type: THREE.HalfFloatType, depthBuffer: false });
  r.setRenderTarget(rtH0); r.setClearColor(0x000000, 1); r.clear();   // 中身が決まらないまま読まれないように、黒で消しておく
  const acesGlsl = `vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }`;
  const brightMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: false, blending: THREE.NoBlending,
    uniforms: { t: { value: null }, uExp: { value: 1 } }, vertexShader: vs,
    fragmentShader: `uniform sampler2D t; uniform float uExp; varying vec2 vUv;
      const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
      ${acesGlsl}
      void main(){ vec2 d = vec2(1.0 / 1920.0, 1.0 / 1080.0);
        vec3 c = 0.25 * (texture2D(t, vUv + d).rgb + texture2D(t, vUv - d).rgb + texture2D(t, vUv + vec2(d.x, -d.y)).rgb + texture2D(t, vUv + vec2(-d.x, d.y)).rgb);
        vec3 b = aces(max(c, 0.0) * uExp); float w = smoothstep(0.55, 1.0, dot(b, LUMA));
        gl_FragColor = vec4(b * w, 1.0); }` });
  const blurMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: false, blending: THREE.NoBlending,
    uniforms: { t: { value: null }, uStep: { value: new THREE.Vector2() } }, vertexShader: vs,
    fragmentShader: `uniform sampler2D t; uniform vec2 uStep; varying vec2 vUv;
      void main(){ vec3 acc = vec3(0.0); float ws = 0.0;
        for (int k = -6; k <= 6; k++) { float i = float(k), w = exp(-i * i / 8.0); acc += texture2D(t, vUv + uStep * i).rgb * w; ws += w; }
        gl_FragColor = vec4(acc / ws, 1.0); }` });
  // 仕上げ: コマの揺れ → 色のずれ・やわらかさ → 露出 → ACES → ハレーション → sRGB → 黒の浮き・色・彩度・コントラスト → 肩 → 周辺減光 → カシャの白 → 粒子 → ちり・きず → 黒へのフェード。最後に 1回だけ掛ける。質感は LOOK の値
  const outMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: false, blending: THREE.NoBlending,
    uniforms: { t: { value: null }, tHalo: { value: null }, uExp: { value: 1 }, uGrade: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uVig: { value: 0.35 }, uFlash: { value: 0 }, uFrame: { value: 0 }, uZoom: { value: 1 }, uFade: { value: 1 },
      uEdge: { value: 1 }, uCA: { value: 0 }, uHalo: { value: 0 }, uLift: { value: 0 }, uCon: { value: 1.05 }, uGrainW: { value: 0 }, uSoft: { value: new THREE.Vector2(0, 1) }, uScratch: { value: new THREE.Vector2() },
      uWeave: { value: new THREE.Vector3() }, uShadowTint: { value: new THREE.Vector3(1, 1, 1) }, uHighTint: { value: new THREE.Vector3(1, 1, 1) }, uGrainC: { value: new THREE.Vector3(1, 0, 0.035) }, uShoulder: { value: new THREE.Vector2(1, 1) }, uDust: { value: new THREE.Vector4() } }, vertexShader: vs,
    fragmentShader: `uniform sampler2D t, tHalo;
      uniform float uExp, uSat, uVig, uFlash, uFrame, uZoom, uFade, uEdge, uCA, uHalo, uLift, uCon, uGrainW;
      uniform vec2 uSoft, uScratch, uShoulder;
      uniform vec3 uGrade, uWeave, uShadowTint, uHighTint, uGrainC;
      uniform vec4 uDust;
      varying vec2 vUv;
      const vec2 RES = vec2(1920.0, 1080.0);
      const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
      ${acesGlsl}
      vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c)); }
      float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      vec3 rnd3(vec2 cell){ return vec3(hash13(vec3(cell, uFrame)), hash13(vec3(cell + 17.0, uFrame)), hash13(vec3(cell + 41.0, uFrame))); }
      void main(){
        // 1. コマの揺れ(ずらす・回す)→ 寄り × ふちを隠す拡大
        vec2 p = (vUv - 0.5) * RES; float cs = cos(uWeave.z), sn = sin(uWeave.z);
        p = vec2(cs * p.x - sn * p.y, sn * p.x + cs * p.y) / (uZoom * uEdge) + uWeave.xy;
        vec2 uv = p / RES + 0.5;
        // 2. 色のずれ(R と B を、画面のすみへ向かって逆向きに)・やわらかさ(斜め 4点の平均を混ぜる)
        vec2 ca = p * (uCA / 1101.0) / RES, d = vec2(uSoft.y) / RES;
        vec3 c0 = vec3(texture2D(t, uv + ca).r, texture2D(t, uv).g, texture2D(t, uv - ca).b);
        vec3 cb = 0.25 * (texture2D(t, uv + d).rgb + texture2D(t, uv - d).rgb + texture2D(t, uv + vec2(d.x, -d.y)).rgb + texture2D(t, uv + vec2(-d.x, d.y)).rgb);
        vec3 c = max(mix(c0, cb, uSoft.x), 0.0);
        // 3. 露出 → ACES → 4. ハレーション(赤だいだいを足す)→ sRGB
        c = aces(c * uExp);
        c += dot(texture2D(tHalo, uv).rgb, vec3(0.6, 0.3, 0.1)) * uHalo * vec3(1.0, 0.30, 0.10);
        c = toSRGB(clamp(c, 0.0, 1.0));
        // 5. 黒の浮き → 影と明るい所の色 → 彩度 → コントラスト → 色味
        c = c * (1.0 - uLift) + uLift;
        float l = dot(c, LUMA);
        c *= mix(uShadowTint, uHighTint, smoothstep(0.15, 0.75, l));
        l = dot(c, LUMA); c = mix(vec3(l), c, uSat); c = (c - 0.5) * uCon + 0.5; c *= uGrade;
        // 5b. 明るい所の肩(質感「強」だけ。白の中の汚れや紙の目が飛ばないように、a を超えた分を cap へ向けて丸める)
        { float a = uShoulder.x, dd = max(uShoulder.y - uShoulder.x, 1e-4); c = mix(c, a + dd * (1.0 - exp(-max(c - a, 0.0) / dd)), step(vec3(a), c)); }
        // 6. 周辺の暗さ → カシャの白
        vec2 q = vUv - 0.5; c *= 1.0 - uVig * dot(q, q);
        c = mix(c, vec3(1.0), uFlash);
        // 7. 粒子: 粗い粒(格子の乱数をなめらかにつなぐ。格子はコマごとにずらす。色ごとの差は 3割)+ 細かい粒(1画素ごと)。中間の明るさで強く
        float lg = clamp(dot(c, LUMA), 0.0, 1.0), wgt = mix(1.0, 0.35 + 0.65 * 4.0 * lg * (1.0 - lg), uGrainW);
        vec2 gp = (gl_FragCoord.xy + 977.0 * vec2(hash13(vec3(uFrame, 1.5, 2.5)), hash13(vec3(uFrame, 3.5, 4.5)))) / uGrainC.x;
        vec2 gi = floor(gp), gf = gp - gi; gf = gf * gf * (3.0 - 2.0 * gf);
        vec3 nc = mix(mix(rnd3(gi), rnd3(gi + vec2(1.0, 0.0)), gf.x), mix(rnd3(gi + vec2(0.0, 1.0)), rnd3(gi + vec2(1.0, 1.0)), gf.x), gf.y) - 0.5;
        nc = mix(vec3(nc.r), nc, 0.3);
        c += (nc * uGrainC.y + (hash13(vec3(gl_FragCoord.xy, uFrame)) - 0.5) * uGrainC.z) * wgt;
        // 8. ちり(1コマだけの粒)・きず(縦の細い線)→ 黒へのフェード
        if (uDust.z > 0.0) { float m = 1.0 - smoothstep(uDust.z - 0.7, uDust.z + 0.7, length(gl_FragCoord.xy - uDust.xy)); c = mix(c, uDust.w < 0.0 ? c * 0.25 : vec3(0.92), m * 0.85); }
        if (uScratch.y > 0.0) { float m = 1.0 - smoothstep(0.4, 1.2, abs(gl_FragCoord.x - uScratch.x)); c += m * uScratch.y * (0.6 + 0.4 * hash13(vec3(floor(gl_FragCoord.y / 24.0), uFrame, 7.0))); }
        gl_FragColor = vec4(clamp(c, 0.0, 1.0) * uFade, 1.0);
      }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), addMat); quad.frustumCulled = false;
  const pscene = new THREE.Scene(); pscene.add(quad); const pcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let curTod = null, curRot = null, baseExp = 1, baseSat = 1;   // baseExp・baseSat = 時間帯が決めた露出と彩度(質感の値はこれに掛ける)
  function setTod(name, v) {
    const t = { ...TOD[name], ...(v.over || {}) }, k = skies[name];
    let rot = (v.rot ?? t.rot) * D;
    if (v.sunAz !== undefined) { const d0 = k.sun.dir, a0 = Math.atan2(d0.x, -d0.z); rot = -(v.sunAz * D - a0) + (v.heading ?? 0); }
    gdMat.color.setRGB(...t.ground); if (v.top) gdMat.color.multiplyScalar(1.25);   // 俯瞰の絵: 大きなむらの板を掛けると平均 0.8倍になるぶんを戻す
    scene.background = k.sky; scene.environment = k.hdr;
    scene.backgroundRotation.y = rot; scene.environmentRotation.y = rot;
    scene.backgroundIntensity = t.bg; scene.environmentIntensity = t.env;
    if (curTod !== name) { scene.fog = new THREE.Fog(new THREE.Color(t.fog[0]), t.fog[1], t.fog[2]); curTod = name; }
    const sd = (t.sunDir ? new THREE.Vector3(...t.sunDir) : k.sun.dir.clone().applyAxisAngle(up, rot)).normalize();
    if (t.sunEl !== undefined) { const e = t.sunEl * D, hz = Math.hypot(sd.x, sd.z) || 1; sd.set(sd.x / hz * Math.cos(e), Math.sin(e), sd.z / hz * Math.cos(e)); }
    if (sd.y < 0.04) { sd.y = 0.04; sd.normalize(); }
    sun.color.set(t.sunCol); sun.intensity = t.sun; sun.userData.dir = sd;
    for (const h of heads) h.intensity = t.head ? (v.head ?? 2600) : 0;
    for (const f of signFaces) { const on = !!t.head; if (f.userData.on !== on) { f.emissive = new THREE.Color(on ? 0x222222 : 0x000000); f.emissiveMap = on ? f.map : null; f.needsUpdate = true; f.userData.on = on; } }
    baseExp = v.exp ?? t.exp; baseSat = t.sat; outMat.uniforms.uGrade.value.set(...t.grade);
    return sd;
  }

  // v: { s, lat, h, yaw, pitch, roll, fov, lookAt:[x,y,z] }。lookAt があれば、その点を見る(yaw・pitch は使わない)
  function place(v) {
    const fr = frame(v.s);
    const p = fr.c.clone().addScaledVector(fr.r, v.lat ?? 1.85); p.y += v.h ?? 1.25;
    cam.position.copy(p);
    const heading = Math.atan2(-fr.f.x, -fr.f.z), slope = Math.atan(fr.slope);
    cam.rotation.set(((v.pitch ?? 0)) * D + (v.followSlope === false ? 0 : slope * Math.cos((v.yaw ?? 0) * D)), heading + (v.yaw ?? 0) * D, (v.roll ?? 0) * D);
    if (v.lookAt) { cam.up.set(0, 1, 0); cam.lookAt(new THREE.Vector3(...v.lookAt)); if (v.roll) cam.rotateZ(v.roll * D); }
    cam.fov = v.fov ?? 40; cam.near = v.near ?? 0.08; cam.updateProjectionMatrix();   // near: 高い所から見下ろす絵では大きくする(遠くの面どうしの前後が乱れないように)
    return { fr, p };
  }
  function lights(v, fr, p, sd) {
    const tgt = v.shadowS !== undefined ? frame(v.shadowS).c.clone() : p.clone().addScaledVector(fr.f, (v.shadowAhead ?? 40)); if (v.shadowS === undefined) tgt.y = fr.c.y;   // 影を作る範囲の中心(車のカットは車の位置)
    if (v.shadowAt) tgt.set(...v.shadowAt);   // 止め絵: 影を作る範囲の中心を、見ている点にする
    const half = v.shadowHalf ?? 110, sc = sun.shadow.camera;
    if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); }
    sun.target.position.copy(tgt); sun.position.copy(tgt).addScaledVector(sd, 700); sun.target.updateMatrixWorld();
    heads.forEach((hl, k) => { const o = fr.c.clone().addScaledVector(fr.r, (v.lat ?? 1.85) + (k ? 0.7 : -0.7)); o.y += 0.75; hl.position.copy(o); hl.target.position.copy(o).addScaledVector(fr.f, 60); hl.target.position.y -= 1.6; hl.target.updateMatrixWorld(); });
  }
  const hash1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // 3D を描いて rtAcc にためる。viewAt(t) = 時刻 t(コマ単位の小数)の絵の設定。n = 1コマを分ける回数、shutter = シャッターの開いている割合(1 = 1コマぶん全部)
  // lowRes = true のコマは、小さい描き先(opts.fastScale)に描いて引きのばす(速く動いてぶれているコマ用)
  let accKey = null;
  function shoot(viewAt, f, n = 1, shutter = 0.5, lowRes = false, look = "none", sharp = false) {
    const jit = n > 1 ? hash1(f) - 0.5 : 0;                       // コマごとに分ける位置をずらす(柵や破線が、くしの歯のように見えるのを散らす)
    const times = []; for (let i = 0; i < n; i++) times.push(n > 1 ? f + ((i + 0.5 + jit) / n - 0.5) * shutter : f);
    const v0 = viewAt(f), sd = setTod(v0.tod || "noon", v0);
    for (const fl of flats) fl.visible = !!v0.top;
    for (const im of stands) im.castShadow = (opts.bushShadow ?? true) && (v0.top ? TOP_BUSH_SHADOW : SIDE_BUSH_SHADOW);
    sun.shadow.bias = v0.shadowBias ?? -0.00007; sun.shadow.normalBias = v0.shadowNormalBias ?? 0.04;   // 影のずれ: 11cm。止め絵は 3.2cm
    for (const m of topOnly) m.visible = !!v0.top;                      // 俯瞰用の板・路肩のふち
    for (const w of wires) w.visible = !v0.top;                         // 電線は、上から見ると 1px の黒い線になるので隠す
    for (const bm of bushMats) bm.color.setRGB(...(v0.top ? [0.62, 0.66, 0.50] : [1, 1, 1]));   // 上から見た茂みは、地面より暗い緑にする
    gdMat.map = v0.top ? gdTopMap : gdMapSide;
    for (const k of ["map", "normalMap", "roughnessMap"]) { const t = sh[k]; t.center.set(0.5, 0.5); t.rotation = v0.top ? Math.PI / 2 : 0; t.repeat.set(v0.top ? 0.45 : 1, v0.top ? 0.45 : 1); }   // 見下ろす絵のときだけ: 路肩の模様を 90° 回して大きくする(2m おきの横じまが、道に沿った筋になる)
    for (const m of fenceParts) m.visible = v0.fence !== false;
    const rt = n > 1 && !sharp ? (lowRes ? rtFast : rtMid) : rtSharp;   // sharp = 何回かに分けても、止め絵と同じ描き先(MSAA あり)に描く(パタパタのカットが止め絵とつながるように)
    r.setRenderTarget(rtAcc); r.setClearColor(0x000000, 0); r.clear();
    for (let i = 0; i < n; i++) {
      const v = n > 1 ? viewAt(times[i]) : v0;
      if (extra && extra.onView) extra.onView(v, TOD[v.tod || "noon"]);
      const { fr, p } = place(v);
      if (i === 0) { const { fr: f0, p: p0 } = place(v0); lights(v0, f0, p0, sd); r.shadowMap.needsUpdate = true; place(v); }   // 影は 1コマに 1回だけ作り直す
      r.setRenderTarget(rt); r.setClearColor(0x000000, 1); r.clear(); r.render(scene, cam);
      quad.material = addMat; addMat.uniforms.t.value = rt.texture; addMat.uniforms.w.value = 1 / n;
      r.setRenderTarget(rtAcc); r.render(pscene, pcam);
    }
    // ハレーションのもと(質感に halo があるときだけ。止め絵は shoot() を通らないので、作り直されない)
    const hl = (LOOK[look] || LOOK.none).halo;
    if (hl[0] > 0) {
      quad.material = brightMat; brightMat.uniforms.t.value = rtAcc.texture; brightMat.uniforms.uExp.value = baseExp; r.setRenderTarget(rtH0); r.render(pscene, pcam);
      quad.material = blurMat; blurMat.uniforms.t.value = rtH0.texture; blurMat.uniforms.uStep.value.set(hl[1] / 8 / 480, 0); r.setRenderTarget(rtH1); r.render(pscene, pcam);
      blurMat.uniforms.t.value = rtH1.texture; blurMat.uniforms.uStep.value.set(0, hl[1] / 8 / 270); r.setRenderTarget(rtH0); r.render(pscene, pcam);
    }
  }
  // rtAcc の絵に仕上げを掛けて画面へ。post: { flash 0〜1, zoom 1〜, fade 0〜1, look(LOOK の名前), frame(コマ番号。粒子・揺れ・ゆらぎ・ちりの種) }
  function present(post = {}) {
    const u = outMat.uniforms, L = LOOK[post.look] || LOOK.none, F = post.frame ?? 0;
    const h = hash1, s = (hz, ph) => Math.sin(2 * Math.PI * hz * F / 30 + ph);
    const wx = 0.7 * (0.5 * s(0.43, 1.1) + 0.3 * s(0.71, 4.0) + 0.2 * s(0.89, 2.3)) + 0.3 * (2 * h(F + 11.5) - 1);   // −1〜1
    const wy = 0.7 * (0.5 * s(0.47, 3.1) + 0.3 * s(0.67, 0.6) + 0.2 * s(0.83, 5.2)) + 0.3 * (2 * h(F + 57.5) - 1);
    const wr = 0.6 * s(0.41, 2.0) + 0.4 * s(0.59, 4.4);
    const fl = 0.6 * (0.6 * s(0.53, 0.9) + 0.4 * s(0.79, 3.7)) + 0.4 * (2 * h(F + 91.5) - 1);
    // ちり: 15コマごとに 1粒・1コマだけ。暗い粒 7割・明るい粒 3割。半径 1〜2.5px
    const slot = Math.floor(F / 15), on = slot * 15 + Math.floor(h(slot + 0.31) * 15) === F;
    const dust = L.dust && on ? [h(slot + 0.47) * 1920, h(slot + 0.63) * 1080, 1 + h(slot + 0.79) * 1.5, h(slot + 0.91) < 0.7 ? -1 : 1] : [0, 0, 0, 0];
    // きず: 300コマごとに 1本・6〜10コマ。縦の 1px の明るい線
    const k = Math.floor(F / 300), s0 = k * 300 + Math.floor(h(k + 0.13) * 280), len = 6 + Math.floor(h(k + 0.29) * 5);
    const scratch = L.dust && F >= s0 && F < s0 + len ? [Math.floor(h(k + 0.53) * 1920) + 0.5, 0.10] : [0, 0];
    u.t.value = rtAcc.texture; u.tHalo.value = rtH0.texture; u.uFlash.value = post.flash ?? 0; u.uZoom.value = post.zoom ?? 1; u.uFade.value = post.fade ?? 1; u.uFrame.value = F % 1024;
    u.uExp.value = baseExp * (1 + L.flicker * fl); u.uSat.value = baseSat * L.sat; u.uCon.value = 1.05 * L.con; u.uVig.value = L.vig;
    u.uWeave.value.set(L.weave[0] * wx, L.weave[1] * wy, L.weave[2] * D * wr);
    u.uEdge.value = L.edge; u.uCA.value = L.ca; u.uHalo.value = L.halo[0]; u.uLift.value = L.lift; u.uGrainW.value = L.grainW;
    u.uShoulder.value.set(...L.shoulder); u.uSoft.value.set(...L.soft); u.uShadowTint.value.set(...L.sT); u.uHighTint.value.set(...L.hT); u.uGrainC.value.set(...L.grainC);
    u.uDust.value.set(...dust); u.uScratch.value.set(...scratch);
    quad.material = outMat; r.setRenderTarget(null); r.setClearColor(0x000000, 1); r.clear(); r.render(pscene, pcam);
  }
  // 1コマを描く。job: { key, viewAt, f, n, shutter, lowRes, post }。key が前のコマと同じなら 3D は描き直さず、仕上げだけ掛け直す(止め絵)
  function draw(job) {
    if (job.black) { r.setRenderTarget(null); r.setClearColor(0x000000, 1); r.clear(); accKey = null; return; }
    if (job.key == null || job.key !== accKey) { shoot(job.viewAt, job.f, job.n ?? 1, job.shutter ?? 0.5, !!job.lowRes, job.post?.look, !!job.sharp); accKey = job.key ?? null; }
    present(job.post);
  }
  // シェーダーの準備(最初の 1コマで固まらないように)
  async function warm(views) { for (const v of views) { shoot(() => v, 0, 1); present({}); } accKey = null; }
  const info = {}; for (const n of todNames) { const d0 = skies[n].sun.dir; info[n] = { az: Math.atan2(d0.x, -d0.z) / D, el: Math.asin(d0.y) / D }; }
  return { draw, shoot, present, warm, skies, scene, renderer: r, camera: cam, info };
}
