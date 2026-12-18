#!/usr/bin/env node
// 各カットの先頭コマが黒くないかを、書き出した mp4 で確かめる(確認用の書き出しにも本番にも使える)
//   node checkfirst.mjs <mp4> <先頭コマの番号をカンマ区切り>      例: node checkfirst.mjs renders/a.mp4 0,72,150,222
//   終了コード 1 = 黒いコマがある
// 先頭コマとその 2・4コマあとの明るさ(YAVG 0〜255)を比べ、先頭だけが極端に暗ければ「黒いコマ」とする。
// 1カット目や、わざと暗くするカットは先頭が暗いのはおかしくないので、あとのコマとの比で見る。
// 原因と直し方は references/rp-and-preview.md の「カット先頭の黒いコマ」。
import { spawnSync } from "node:child_process";
import path from "node:path";

export function checkFirstFrames(mp4, firstFrames, { quiet = false } = {}) {
  // 全コマの YAVG を出して、必要なコマだけ使う(select の式が長いと ffmpeg が受けつけないため)
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", path.resolve(mp4), "-vf", "scale=480:270,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-an", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error("ffmpeg が失敗しました: " + r.stderr);
  const ys = [...r.stdout.matchAll(/lavfi\.signalstats\.YAVG=([\d.]+)/g)].map((m) => Number(m[1]));
  if (ys.length < Math.max(...firstFrames) + 5) throw new Error(`測れたコマが ${ys.length}。mp4 が短いかもしれません`);
  const rows = firstFrames.map((f, i) => {
    const a = ys[f], ref = Math.max(ys[f + 2], ys[f + 4]);
    const black = (a < 8 && ref > 20) || (a < ref * 0.35 && ref > 25);
    return { i, f, first: a, later: ref, black };
  });
  const bad = rows.filter((x) => x.black);
  if (!quiet) {
    for (const x of rows) console.log(`  #${String(x.i + 1).padStart(2)}  ${String(x.f).padStart(5)}f  先頭 ${x.first.toFixed(1).padStart(6)}  あと ${x.later.toFixed(1).padStart(6)}${x.black ? "  ← 黒いコマ" : ""}`);
    console.log(bad.length ? `[先頭コマ] 黒いコマが ${bad.length}カット` : `[先頭コマ] ${rows.length}カット OK(黒いコマなし)`);
  }
  return { rows, bad };
}
if (process.argv[1] && process.argv[1].endsWith("checkfirst.mjs")) {
  const [mp4, list] = process.argv.slice(2);
  if (!mp4 || !list) { console.error("使い方: node checkfirst.mjs <mp4> <先頭コマ,先頭コマ,...>"); process.exit(2); }
  const { bad } = checkFirstFrames(mp4, list.split(",").map(Number));
  process.exit(bad.length ? 1 : 0);
}
