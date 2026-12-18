#!/usr/bin/env node
// 画質の切り替え: node mode.mjs fast|full|auto [mode.js のパス]   (既定は ./lib/mode.js を書き換える)
//   auto(既定): Studio(人のブラウザ)は軽く、書き出し・snapshot は本番
//   fast: 解像度 1/2・サンプル 1/4 の確認用 / full: 本番
// プロジェクトの package.json に入れる例:
//   "render": "node scripts/mode.mjs full && npx --yes hyperframes@<固定の版> render; node scripts/mode.mjs auto"
// 書き出しが途中で落ちても mode.js が fast のまま残らないよう、必ず最後に auto へ戻す
import fs from "node:fs";
import path from "node:path";
export function setMode(m, file = "lib/mode.js") {
  if (!["fast", "full", "auto"].includes(m)) throw new Error("mode は fast / full / auto");
  fs.writeFileSync(path.resolve(file), `window.__HF_MODE = "${m}"; // auto: Studio(人のブラウザ)は軽く・書き出しと snapshot は本番。fast / full は scripts/mode.mjs が一時的に書き換える\n`);
}
if (process.argv[1] && process.argv[1].endsWith("mode.mjs")) { const m = process.argv[2] || "auto"; setMode(m, process.argv[3]); console.log("[mode]", m); }
