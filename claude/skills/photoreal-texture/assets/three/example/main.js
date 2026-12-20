// HyperFrames とのつなぎ。hf-seek で渡される時刻(秒)からコマ番号を出して、そのコマを描く。自分では時計を持たない(乱数・Date.now・requestAnimationFrame なし)。
// プロジェクトの置き方: lib/three/(Three.js 本体)・lib/world/(world.js car.js billboard.js camera.js)・assets/(sky/ と tex/)・この index.html と main.js と scene.js は同じ階層。
import { createWorld, setRoad, rng } from "./lib/world/world.js";
import { buildBoards, finishFace, flatCard, cover, FLAP, FONT, uncovered, checkPunct, checkWidth } from "./lib/world/billboard.js";
import { buildCar } from "./lib/world/car.js";
import { jobAt, board, TOTAL } from "./scene.js";

const ASSETS = "assets";                          // 素材(sky/ と tex/)の置き場所。1か所だけ
const FACE = "flap";                              // 看板の面: "flap" = 反転フラップ(メッセージが替わる)/ "single" = 1枚の面(替わらない)
const ROAD = null;                                // 道を変えるときの値 { cx: (s) => 横ずれ m, hy: (s) => 高さ m, length }。null = 既定の道
const SAMPLE = { m1: ["ここに文字", "一つめ"], m2: ["ここに文字", "二つめ"] };   // 面に載せる文字(差し替える値)。1行 11字までにする

// 面の絵: 2400 × 1200px(200px/m)。呼び出し側が自由に描く。仕上げ(継ぎ目・雨じみ・ふちの暗さ)は finishFace を掛ける
// 反転フラップの面は、同じ大きさのカード 4枚(0 = メッセージ 1 / 1・2 = 途中に見える白 / 3 = メッセージ 2)。字の 1行を 1段(FLAP.ROW = 150px)にそろえる
function drawCard(text, blank) {
  const c = document.createElement("canvas"); c.width = 2400; c.height = 1200; const g = c.getContext("2d");
  g.fillStyle = blank || "#efece2"; g.fillRect(0, 0, 2400, 1200);
  const rects = [], weak = [];
  if (!blank) {
    g.fillStyle = "#b9b2a2"; g.fillRect(64, 64, 820, 1072); rects.push([64, 64, 820, 1072]);   // 写真の場所(見本は灰色の板)
    g.fillStyle = "#161616"; g.font = `800 104px ${FONT}`; g.textBaseline = "top";
    text.forEach((l, i) => g.fillText(l, 958, (3 + i) * FLAP.ROW + 23));                      // 大きな字は 3〜4段目
    weak.push([946, 3 * FLAP.ROW, 1440, 2 * FLAP.ROW]);
  }
  finishFace(g, 2400, 1200, rng(2), { seams: false, rects, weak });                          // フラップのすき間が継ぎ目になるので、継ぎ目は描かない
  return c;
}

// 1枚の面(FACE = "single"): 写真の場所と字を 1枚の canvas に描き、継ぎ目を付けて仕上げる。写真は cover(g, img, x, y, w, h, "50% 40%") で切り出す(見本は灰色の板)
function drawSingle(text) {
  const c = document.createElement("canvas"); c.width = 2400; c.height = 1200; const g = c.getContext("2d");
  g.fillStyle = "#efece2"; g.fillRect(0, 0, 2400, 1200);
  g.fillStyle = "#b9b2a2"; g.fillRect(64, 64, 820, 1072);                                   // 写真の場所
  g.fillStyle = "#161616"; g.font = `800 104px ${FONT}`; g.textBaseline = "top";
  text.forEach((l, i) => g.fillText(l, 958, 450 + i * 150));
  c.faceRects = { photo: [[64, 64, 820, 1072]], text: [[946, 430, 1440, 320]] };           // この上は張ったしわを 3割に弱める
  finishFace(g, 2400, 1200, rng(2), { seams: true, rects: c.faceRects.photo, weak: c.faceRects.text });
  return c;
}

let world = null, lastG = -1, lastTime = 0;
function renderAt(time) {
  lastTime = time;
  if (!world) return;
  const g = Math.min(TOTAL - 1, Math.max(0, Math.floor(time * 30 + 1e-4)));   // コマ番号。1e-4 は割り算の誤差で 1コマ前になるのを防ぐ
  if (g === lastG) return; lastG = g;
  world.draw(jobAt(g));
}
window.addEventListener("hf-seek", (e) => renderAt(e.detail.time));
(async () => {
  const lines = [...SAMPLE.m1, ...SAMPLE.m2], all = lines.join("");
  checkPunct(lines);
  await Promise.all(['800 80px "Noto Sans JP"', '600 80px "Noto Sans JP"'].map((f) => document.fonts.load(f, all).catch(() => [])));
  checkWidth(lines, `800 104px ${FONT}`, 1440);
  const missing = uncovered(all);          // index.html に書いていない字は、代わりのフォントで描かれる
  if (missing) console.warn("[example] Noto Sans JP に入っていない字: " + missing + "(index.html の字の一覧に足す)");
  if (ROAD) setRoad(ROAD);                 // 道を変えるときは、看板の構え(closeUp)・脚を作る board() より前に。createWorld の opts.road では遅い(構えが既定の道で計算される)
  let def;
  if (FACE === "single") def = { ...board(), faceCanvas: drawSingle(SAMPLE.m1) };
  else {
    const cards = [drawCard(SAMPLE.m1), drawCard(null, "#e1ddd0"), drawCard(null, "#d3cec1"), drawCard(SAMPLE.m2)];
    def = { ...board(), cards, flats: [flatCard(cards[0]), flatCard(cards[3])] };          // flats = 遠くから見るときの面 1枚の絵(カード 0 と 3)
  }
  world = await createWorld(document.getElementById("cv"), ["noon"], { assets: ASSETS, sMin: -150, sMax: 400, fastScale: 0.667, bushShadow: false,
    signs: { speed: [20], curve: [], mile: [10] },
    build: (ctx) => { const bd = buildBoards(ctx, [def]), car = buildCar(ctx, {}); return { onView(v) { bd.onView(v); car.onView(v); } }; } });
  // シェーダーの準備(最初の 1コマで固まらないように): 走り・止め絵を 1コマずつ描いておく
  for (const g of [40, 89, 90, 130, 200, 0]) world.draw(jobAt(g));
  window.__world = world;
  lastG = -1; renderAt(lastTime);
})().then(window.__exReady, window.__exFail);
