/* rp.js — 実写風カットの「描き手」を共有する仕組み(WebGL のコンテキストは 16 前後しか持てない)
 *
 * 各カット(compositions/<id>.html。サブコンポジション)は RP.cut(id, stageId, make, next) で「描き手の作り方」を登録するだけ。
 *   id = カットの data-composition-id / stageId = 描き手の canvas を入れる要素の id / next = 次に映るカットの id の配列(先に作っておく)
 * 絵が要る時刻(そのカットの区間に入った時)に初めて作り、区間を出たら(新しい描き手を作るときに)古いものを捨てる。
 * 同時に生きるカットは MAX_LIVE まで(直前のカットを残すのは、コマを戻して見るときのため)。
 *
 *   RP.cut("cut-08", "c08-stage", async (stage) => ({ draw(t){...}, dispose(){...}, canvases:[...] }), ["cut-09"])
 *   RP.show("cut-08", t)   // timeline の onUpdate から呼ぶ。t は そのカットの中の秒
 *
 * make が返す draw(t) は同期。作っている最中の show は、最後の t だけ覚えておき、できたら描く。
 * 書き出し・Studio が「描き終わるまで待てる」ように window.__hfWaitForSeekCompletion に待ちを足す。
 */
(function () {
  "use strict";
  if (window.RP) return;
  const MAX_LIVE = 2;
  const cuts = {}; // id -> { make, stage, inst, promise, last, used }
  let tick = 0;
  const pending = new Set();

  function disposeCut(c) {
    const inst = c.inst;
    c.inst = null; c.promise = null;
    if (!inst) return;
    try { inst.dispose && inst.dispose(); } catch (e) { console.error("[RP] dispose", e); }
    for (const cv of inst.canvases || []) {
      try { const gl = cv.getContext("webgl2"); gl && gl.getExtension("WEBGL_lose_context") && gl.getExtension("WEBGL_lose_context").loseContext(); } catch (e) {}
      cv.remove();
    }
  }
  function evict(except) {
    const live = Object.values(cuts).filter((c) => c.inst && c !== except);
    live.sort((a, b) => a.used - b.used);
    while (live.length > MAX_LIVE - 1) disposeCut(live.shift());
  }
  function ensure(id) {
    const c = cuts[id];
    if (!c) return null;
    if (c.inst) return null;
    if (!c.promise) {
      evict(c);
      const stage = document.getElementById(c.stageId);
      const p = (async () => c.make(stage))();
      c.promise = p;
      pending.add(p);
      p.then((inst) => {
        if (c.promise !== p) { // 作っている間に捨てられた
          for (const cv of inst.canvases || []) cv.remove();
          return;
        }
        c.inst = inst;
        if (c.last != null) { try { inst.draw(c.last); } catch (e) { console.error("[RP] draw", e); } }
      }).catch((e) => console.error("[RP] make " + id, e)).finally(() => pending.delete(p));
    }
    return c.promise;
  }
  const RP = {
    cut(id, stageId, make, next) { cuts[id] = { id, stageId, make, next: next || [], inst: null, promise: null, last: null, used: 0 }; },
    show(id, t) {
      const c = cuts[id];
      if (!c) return;
      // いま映っているカットだけ描く(runtime がそのカットの clip を visible にしている間)。
      // runtime は onUpdate のあとで visible にすることがあるので、隠れて見えたら、seek が終わった直後に見直す
      const vis = () => { const h = document.getElementById(id); return !h || getComputedStyle(h).visibility !== "hidden"; };
      const go = () => {
        c.last = t; c.used = ++tick;
        if (c.inst) c.inst.draw(t); else ensure(id);
        for (const n of c.next || []) RP.prefetch(n);
      };
      if (vis()) go(); else Promise.resolve().then(() => { if (c.pendingT === t && vis()) go(); });
      c.pendingT = t;
    },
    // 次に映る実写風カットを先に作っておく(書き出しは「作り終わるのを待たず」に次のコマへ進むので、切り替えの数コマが黒くならないように)
    hint(hostId, id) { const h = document.getElementById(hostId); if (h && getComputedStyle(h).visibility !== "hidden") RP.prefetch(id); },
    prefetch(id) { if (cuts[id] && !cuts[id].inst) ensure(id); },
    // いま描いている最中のものを待つ
    async idle() { while (pending.size) await Promise.all([...pending]); },
    live() { return Object.values(cuts).filter((c) => c.inst).map((c) => c.id); },
    get cuts() { return cuts; },
  };
  // ---- 画質(確認用の軽い設定と本番) ----
  // mode.js の window.__HF_MODE: "fast" 確認用(半分の解像度・サンプル 1/4)/ "full" 本番 / "auto"(既定)。
  // auto は、人が開いているブラウザ(Studio。navigator.webdriver が偽)だけ軽く、書き出し・snapshot(自動操縦のブラウザ)は本番。
  // 画面の URL に ?q=fast / ?q=full を付けると、それを優先する
  const qs = new URLSearchParams(location.search).get("q");
  const mode = qs === "fast" || qs === "full" ? qs : (window.__HF_MODE || "auto");
  const fast = mode === "fast" || (mode === "auto" && !navigator.webdriver);
  RP.fast = fast;
  RP.res = fast ? [960, 540] : [1920, 1080];                  // 描く解像度(画面の大きさは同じ 1920×1080 に伸ばす)
  RP.sppK = fast ? 0.25 : 1;                                   // サンプル数にかける倍率
  RP.spp = (n) => Math.max(fast ? 3 : 1, Math.round(n * RP.sppK));
  window.RP = RP;

  // 書き出し・Studio の「描き終わりを待つ」に足す
  let inner = window.__hfWaitForSeekCompletion;
  // 見えているカットの時刻と最後に描いた時刻が違えば描き直す(先頭のコマは gsap の onUpdate が呼ばれず、黒いコマになることがあった)
  const catchUp = () => {
    for (const c of Object.values(cuts)) {
      const h = document.getElementById(c.id);
      if (!h || getComputedStyle(h).visibility === "hidden") continue;
      const tl = window.__timelines && window.__timelines[c.id];
      if (!tl) continue;
      const tt = tl.time();
      if (c.last !== tt || !c.inst) { c.pendingT = tt; RP.show(c.id, tt); }
    }
  };
  const wrapped = async function (...a) {
    if (typeof inner === "function") await inner.apply(this, a);
    catchUp();
    await RP.idle();
    catchUp(); // 作り終わった描き手で、最後の時刻を描く(ensure が last を描く)
  };
  try {
    Object.defineProperty(window, "__hfWaitForSeekCompletion", {
      configurable: true, enumerable: true,
      get() { return wrapped; },
      set(f) { inner = f; },
    });
  } catch (e) { console.error("[RP] hook", e); }
})();
