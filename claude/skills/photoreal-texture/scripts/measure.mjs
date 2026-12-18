// 看板の中の物の大きさを測る: 写真=マゼンタ・名前=シアン・一言=緑 の「計測色」で描いた snapshot から、色ごとの外接(px)を数える(画像の左半分・右半分を 1 枚ずつの看板として数える)
//   node measure.mjs <png...>   ※ sharp は hyperframes を npx で動かしたときの ~/.npm/_npx の node_modules のものを使う
//   使い方は references/realism-lessons.md の「大きさを測る」
import { createRequire } from "node:module";
import fs from "node:fs";
const dir = fs.readdirSync(process.env.HOME + "/.npm/_npx").map((d) => process.env.HOME + "/.npm/_npx/" + d + "/node_modules/sharp").find((p) => fs.existsSync(p));
const sharp = createRequire(import.meta.url)(dir);
for (const f of process.argv.slice(2)) {
  const { data, info } = await sharp(f).raw().toBuffer({ resolveWithObject: true });
  const ch = info.channels, W = info.width, H = info.height;
  const cls = { photo: (r, g, b) => r - g > 55 && b - g > 55, name: (r, g, b) => g > 150 && b > 150 && g - r > 25 && Math.abs(g - b) < 40, msg: (r, g, b) => g - r > 40 && g - b > 40 };
  const out = [];
  for (const side of [0, 1]) {
    const o = { side };
    for (const [k, fn] of Object.entries(cls)) {
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
      for (let y = 0; y < 1000; y++) for (let x = side ? W / 2 : 0; x < (side ? W : W / 2); x++) { const i = (y * W + x) * ch; if (fn(data[i], data[i + 1], data[i + 2])) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      o[k] = n > 30 ? `x ${x0}〜${x1} (幅 ${x1 - x0 + 1}) y ${y0}〜${y1} (高 ${y1 - y0 + 1})` : "なし";
    }
    out.push(o);
  }
  console.log(f.split("/").slice(-1)[0]); out.forEach((o) => console.log(" ", o.side ? "右" : "左", "写真", o.photo, "| 名前", o.name, "| 一言", o.msg));
}
