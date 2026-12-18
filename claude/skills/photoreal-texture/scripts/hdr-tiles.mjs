// HDRI(Radiance .hdr)を「全天の小さい版(光の計算用)」と「映る範囲だけの高解像度タイル」に分ける
//   node hdr-tiles.mjs <in.hdr> <出力の名前(拡張子なし)> <タイル> [<タイル> ...]   (出力の名前は assets/sky/<名前> のように assets/ を含める。json の中のパスは assets/ から始まる)
//   タイル = az0,az1,el0,el1[,縮小倍率]   角度は度。az は HDRI の横位置(0〜360 を 8192 に対応)、el は地平から上の仰角
//   例: node hdr-tiles.mjs in.hdr assets/sky/sky-a 120,200,0,45 0,360,45,90,2
// 出力: <名前>-env.hdr(全天 1024×512・地平より下は行ごとの平均色)・<名前>-t1.hdr ...(タイル)・<名前>.json(太陽の位置とタイルの範囲)
// 空の写真は映る範囲しか使わないので、元の解像度のまま映る範囲だけ残すと 1点 10MB 以下になる(見た目は変わらない)
import fs from "node:fs";

const [, , inp, outBase, ...tileArgs] = process.argv;
const buf = fs.readFileSync(inp);
let p = 0; const line = () => { let s = ""; while (buf[p] !== 10) s += String.fromCharCode(buf[p++]); p++; return s; };
let l; while ((l = line()) !== "") {}
const dim = line().match(/-Y (\d+) \+X (\d+)/); const H = +dim[1], W = +dim[2];
const px = new Float32Array(W * H * 3); const scan = new Uint8Array(W * 4);
for (let y = 0; y < H; y++) {
  if (buf[p] !== 2 || buf[p + 1] !== 2) throw new Error("not new RLE");
  p += 4;
  for (let c = 0; c < 4; c++) { let x = 0; while (x < W) { let n = buf[p++]; if (n > 128) { n -= 128; const v = buf[p++]; while (n--) scan[x++ * 4 + c] = v; } else { while (n--) scan[x++ * 4 + c] = buf[p++]; } } }
  for (let x = 0; x < W; x++) { const e = scan[x * 4 + 3]; const f = e ? Math.pow(2, e - 136) : 0; const o = (y * W + x) * 3; px[o] = scan[x * 4] * f; px[o + 1] = scan[x * 4 + 1] * f; px[o + 2] = scan[x * 4 + 2] * f; }
}
const lum = (i) => px[i * 3] * 0.3 + px[i * 3 + 1] * 0.59 + px[i * 3 + 2] * 0.11;

// 太陽の位置(roadscene.js の getHdr と同じ求め方)
// SUN_EL_MAX=度 を付けると、その仰角より上は太陽の探索から外す(惑星・月などの明るい点を拾わないため)
const yMin = process.env.SUN_EL_MAX ? Math.round((0.5 - Number(process.env.SUN_EL_MAX) / 180) * H) : 0;
let best = 0, bi = 0; for (let i = yMin * W; i < W * H; i++) { const v = lum(i); if (v > best) { best = v; bi = i; } }
let sx = 0, sy = 0, sw = 0; const bx = bi % W, by = (bi / W) | 0;
for (let dy = -40; dy <= 40; dy++) for (let dx = -40; dx <= 40; dx++) { const x = (bx + dx + W) % W, y = Math.min(H - 1, Math.max(0, by + dy)), v = lum(y * W + x); if (v > best * 0.3) { sx += (bx + dx) * v; sy += y * v; sw += v; } }
const su = ((sx / sw) / W + 1) % 1, sunEl = (0.5 - (sy / sw) / H) * Math.PI;

const rgbe = (r, g, b) => { const m = Math.max(r, g, b); if (m < 1e-32) return [0, 0, 0, 0]; const e = Math.ceil(Math.log2(m)); const f = Math.pow(2, -e) * 256; return [Math.min(255, Math.round(r * f)), Math.min(255, Math.round(g * f)), Math.min(255, Math.round(b * f)), e + 128]; };
function writeHdr(file, w, h, get) {
  const parts = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`)];
  for (let y = 0; y < h; y++) {
    const ch = [new Uint8Array(w), new Uint8Array(w), new Uint8Array(w), new Uint8Array(w)];
    for (let x = 0; x < w; x++) { const c = get(x, y); const q = rgbe(c[0], c[1], c[2]); for (let k = 0; k < 4; k++) ch[k][x] = q[k]; }
    const row = [2, 2, (w >> 8) & 255, w & 255];
    for (let c = 0; c < 4; c++) { let x = 0; const a = ch[c]; while (x < w) { let r = 1; while (x + r < w && a[x + r] === a[x] && r < 127) r++; if (r >= 3) { row.push(128 + r, a[x]); x += r; } else { let s = x, n = 0; while (x < w && n < 128 && !(x + 2 < w && a[x] === a[x + 1] && a[x] === a[x + 2])) { x++; n++; } row.push(n); for (let i = s; i < x; i++) row.push(a[i]); } } }
    parts.push(Buffer.from(row));
  }
  fs.writeFileSync(file, Buffer.concat(parts));
  console.log(file, w + "×" + h, (fs.statSync(file).size / 1e6).toFixed(2) + "MB");
}
// 箱で縮小して取り出す(x0,y0 から w×h を k 倍に縮める)
const boxAt = (X0, Y0, k) => (x, y) => { const c = [0, 0, 0]; let n = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const xx = (X0 + x * k + i) % W, yy = Math.min(H - 1, Y0 + y * k + j); for (let q = 0; q < 3; q++) c[q] += px[(yy * W + xx) * 3 + q]; n++; } return [c[0] / n, c[1] / n, c[2] / n]; };

// 全天の小さい版(光用)。地平より下は行ごとの平均色
const EW = 1024, EH = 512, ek = W / EW;
const env = new Float32Array(EW * EH * 3); const ef = boxAt(0, 0, ek);
for (let y = 0; y < EH; y++) {
  for (let x = 0; x < EW; x++) { const c = ef(x, y); for (let q = 0; q < 3; q++) env[(y * EW + x) * 3 + q] = c[q]; }
  if (y >= EH / 2 + 1) for (let q = 0; q < 3; q++) { let s = 0; for (let x = 0; x < EW; x++) s += env[(y * EW + x) * 3 + q]; s /= EW; for (let x = 0; x < EW; x++) env[(y * EW + x) * 3 + q] = s; }
}
writeHdr(`${outBase}-env.hdr`, EW, EH, (x, y) => [env[(y * EW + x) * 3], env[(y * EW + x) * 3 + 1], env[(y * EW + x) * 3 + 2]]);

// 確認用: 地平から天頂までの上半分を 2048×512 の PPM にする(トーンマップ。PNG へは ffmpeg で)
if (process.env.PREVIEW) {
  const pw = 2048, ph = 512, k = W / pw, f = boxAt(0, 0, k), out = Buffer.alloc(pw * ph * 3);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const c = f(x, y); for (let q = 0; q < 3; q++) { let v = c[q] * 0.9; v = v / (1 + v); out[(y * pw + x) * 3 + q] = Math.round(255 * Math.pow(Math.min(1, v * 1.15), 1 / 2.2)); } }
  fs.writeFileSync(process.env.PREVIEW, Buffer.concat([Buffer.from(`P6\n${pw} ${ph}\n255\n`), out]));
}
const tiles = [];
tileArgs.forEach((a, i) => {
  const [az0, az1, el0, el1, kk] = a.split(",").map(Number); const k = kk || 1;
  const X0 = Math.round(az0 / 360 * W), X1 = Math.round(az1 / 360 * W), Y0 = Math.round((0.5 - el1 / 180) * H), Y1 = Math.round((0.5 - el0 / 180) * H);
  const w = Math.floor((X1 - X0) / k), h = Math.floor((Y1 - Y0) / k);
  const file = `${outBase}-t${i + 1}.hdr`; writeHdr(file, w, h, boxAt(X0, Y0, k));
  tiles.push({ file: file.replace(/^.*assets\//, "assets/"), u0: X0 / W, v0: Y0 / H, du: (w * k) / W, dv: (h * k) / H, w, h });
});
const meta = { src: inp.replace(/^.*\//, ""), W, H, su, sunElDeg: sunEl * 180 / Math.PI, env: `${outBase}-env.hdr`.replace(/^.*assets\//, "assets/"), tiles };
fs.writeFileSync(`${outBase}.json`, JSON.stringify(meta, null, 1));
console.log("sun az(HDRI)=", (su * 360).toFixed(1), "el=", meta.sunElDeg.toFixed(1));
