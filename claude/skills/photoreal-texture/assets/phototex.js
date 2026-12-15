/* phototex.js — 画像素材なしで、光の当たる質感を WebGL2 で描く(HyperFrames 用)
 * - 乱数はすべて seed 付き。時計・requestAnimationFrame・devicePixelRatio は使わない
 * - draw(state) は state だけで決まる。どの順番で呼んでも同じ絵になる
 * 使い方は SKILL.md、素材を足すときは references/new-material.md */
(function () {
  "use strict";

  function rng(seed) {
    let s = seed | 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- GLSL の共通部分 ---------- */
  const COMMON = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv; out vec4 o;
uniform sampler2D T;    // 1回だけ作るテクスチャ
uniform vec2 uRes;      // canvas の px
uniform vec2 uSize;     // 素材の大きさ(単位)
uniform float uMargin;  // 素材のまわりの余白(単位)
uniform vec2 uSeed;
uniform vec3 uLamp;     // 点光源。素材の左上が原点、z は面からの高さ(単位)
uniform vec3 uLampColor;
uniform float uAmbient; // 影の中の明るさ
uniform float uFall;    // 距離による減衰の強さ
vec2 hsh(vec2 p){uvec2 q=uvec2(ivec2(p)+ivec2(40000));q*=uvec2(1597334673u,3812015801u);uint n=(q.x^q.y)*1597334673u;uvec2 r=uvec2(n,n*48271u);return vec2(r)/2147483647.5-1.;}
float gn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(dot(hsh(i),f),dot(hsh(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(hsh(i+vec2(0,1)),f-vec2(0,1)),dot(hsh(i+1.),f-1.),u.x),u.y);}
float fbm(vec2 p,int oc){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int k=0;k<6;k++){if(k>=oc)break;s+=a*gn(p);p=m*p+vec2(17.1,9.3);a*=.5;}return s;}
float h1(vec2 p){return hsh(floor(p)).x*.5+.5;}
vec3 mx(vec3 c,vec3 t,float k){return mix(c,t,clamp(k,0.,1.));}
vec2 pos(){return vec2(vUv.x,1.-vUv.y)*(uSize+2.*uMargin)-uMargin;}
float unitPx(){return (uSize.x+2.*uMargin)/uRes.x;}
float rbox(vec2 p,float r){vec2 c=uSize*.5,q=abs(p-c)-(c-r);return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
// x: 拡散光×減衰  y: 反射光(gloss 乗数の前)
vec2 lit(vec3 n,vec2 p,float shin){
  vec3 Lv=uLamp-vec3(p,0.);float d=length(Lv);vec3 L=Lv/d;
  float fall=pow(clamp(uLamp.z*uLamp.z/(d*d),0.,1.3),uFall);
  vec3 R=reflect(-L,n);
  return vec2((uAmbient+(1.1-uAmbient)*max(dot(n,L),0.))*fall,pow(max(R.z,0.),shin));}
// 机に落ちる影の濃さ。lift: 浮いている高さ(単位)
float castShadow(vec2 p,float lift,float r){
  vec3 Lc=normalize(uLamp-vec3(uSize*.5,0.));vec2 so=-Lc.xy/max(Lc.z,.2)*lift;
  float b=12.+lift;
  return (1.-smoothstep(-b,b,rbox(p-so,r+3.)))*.55+(1.-smoothstep(-3.,4.,rbox(p-so*.15,r)))*.35;}
`;
  const NORMAL = `
vec3 normalAt(vec2 p,float px){float h=hgt(p);return normalize(vec3(-vec2(hgt(p+vec2(px,0))-h,hgt(p+vec2(0,px))-h)/px,1.));}
`;

  const FRAG = {
    /* 古紙・手紙。T: R=繊維 G=斑点 B=黒い粒 A=インク */
    paper: `
uniform float uAge,uInk,uStain,uFoldAmt; uniform vec2 uFold; uniform vec3 uTint;
float foldX(vec2 p){return p.x-uFold.x-8.*gn(vec2(p.y*.01,3.3));}
float foldY(vec2 p){return p.y-uFold.y-8.*gn(vec2(p.x*.01,7.7));}
float hgt(vec2 p){vec2 q=p+uSeed;
  float h=.16*fbm(q*.33,3)+.05*gn(q*1.1+50.)+14.*fbm(q*.004+9.,3);
  h+=.45*texture(T,p/uSize).r;
  return h+uFoldAmt*(6.*exp(-abs(foldX(p))/26.)-4.*exp(-abs(foldY(p))/22.));}
${NORMAL}
void main(){
  vec2 p=pos(),q=p+uSeed;float px=unitPx();
  float shd=castShadow(p,14.,9.);
  float d=rbox(p,9.)+fbm(q*.02,4)*7.+gn(q*.45)*1.6,a=1.-smoothstep(-px*.7,px*.7,d);
  if(a<=0.){o=vec4(0,0,0,shd);return;}
  float de=max(-d,0.);vec4 t=texture(T,p/uSize);
  vec3 c=uTint;
  c=mx(c,vec3(220,198,152)/255.,(fbm(q*.0028,4)+.15)*1.6*(.35+.65*uAge));
  c=mx(c,vec3(226,208,170)/255.,fbm(q*.03+3.,3)*.5);
  float en=fbm(q*.006+30.,3)+.5,e=max(0.,1.-de/(22.+60.*en));
  c=mx(c,vec3(192,148,92)/255.,e*e*(.2+.6*uAge));
  vec2 w=vec2(fbm(q*.003+5.,2),fbm(q*.003+vec2(0,5),2))*120.;
  float sn=fbm((q+w)*.0042+vec2(uStain,40.),5)+.5,th=.7-.05*uAge;
  if(sn>th){float k=min(1.,(sn-th)/.006),rim=exp(-(sn-th)/.009);
    c=mx(c,vec3(212,180,128)/255.,.3*k*uAge+.04*k*uAge);c=mx(c,vec3(150,98,48)/255.,.55*rim*k*uAge);}
  float fg=exp(-abs(foldX(p))/2.2)+exp(-abs(foldY(p))/2.2);
  c=mx(c,vec3(140,105,70)/255.,uFoldAmt*min(1.,fg)*(.1+.22*uAge)*(.5+en));
  c=mx(c,vec3(160,98,42)/255.,t.g*(.05+uAge));
  c=mx(c,vec3(70,58,48)/255.,t.b*(.25+.6*uAge));
  c*=1.-vec3(.05,.06,.08)*t.r;
  c=mx(c,vec3(40.+45.*uAge,30.+22.*uAge,26.+4.*uAge)/255.,uInk*t.a*(.62+.45*(gn(q*.6+11.)+.5))*(1.-.25*uAge));
  c=mx(c,vec3(140,104,66)/255.,exp(-de/1.6)*.18);
  vec2 l=lit(normalAt(p,px),p,28.);
  c=c*l.x*uLampColor+l.y*.06*(1.-.5*uAge)+(h1(gl_FragCoord.xy)-.5)*.02;
  o=vec4(c*a,a)+vec4(0,0,0,shd)*(1.-a);}
`,
    /* 招待状の厚紙。T: R=型押しの深さ(ぼかした文字) A=インク */
    card: `
uniform float uPress,uInk,uThick; uniform vec3 uTint,uInkColor;
float hgt(vec2 p){vec2 q=p+uSeed;
  float d=-rbox(p,5.);
  float h=.22*fbm(q*.16,3)+.12*gn(q*.5+50.)+5.*fbm(q*.003+9.,2);
  h-=uPress*texture(T,p/uSize).r;
  return h-uThick*exp(-max(d,0.)/1.3);}
${NORMAL}
void main(){
  vec2 p=pos(),q=p+uSeed;float px=unitPx();
  float shd=castShadow(p,20.,5.);
  float d=rbox(p,5.)+gn(q*.05)*.6,a=1.-smoothstep(-px*.7,px*.7,d);
  if(a<=0.){o=vec4(0,0,0,shd);return;}
  vec3 c=uTint*(1.+.05*fbm(q*.01,3)+.035*gn(q*.35+7.));
  vec4 t=texture(T,p/uSize);
  c=mx(c,uInkColor,uInk*t.a*(.86+.2*gn(q*.6+11.)));
  c*=1.-.16*t.r*min(uPress*.12,1.);
  vec2 l=lit(normalAt(p,px),p,34.);
  c=c*l.x*uLampColor+l.y*.05+(h1(gl_FragCoord.xy)-.5)*.014;
  o=vec4(c*a,a)+vec4(0,0,0,shd)*(1.-a);}
`,
    /* リネン。画面いっぱいの背景・台紙。不透明 */
    linen: `
uniform float uThread; uniform vec3 uTint;
vec3 weave(vec2 p){ // x: 高さ  y: 糸ごとの色の差  z: 縦糸が上なら1
  vec2 q=p+uSeed;
  q+=vec2(gn(q*.013),gn(q*.013+40.))*uThread*1.1+vec2(gn(q*.07+9.),gn(q*.07+70.))*uThread*.22;
  vec2 g=q/uThread,i=floor(g),f=fract(g)-.5;
  float wv=.5+.38*gn(vec2(i.x*.73,g.y*.06)),wh=.5+.38*gn(vec2(g.x*.06,i.y*.73+90.));
  float v=sqrt(max(0.,1.-pow(abs(f.x)/(wv*.98),2.))),h=sqrt(max(0.,1.-pow(abs(f.y)/(wh*.98),2.)));
  float up=mod(i.x+i.y,2.)<.5?1.:-1.;
  float s=cos(f.y*3.14159)*up,r=cos(f.x*3.14159)*-up;
  float hv=v*(.62+.38*s),hh=h*(.62+.38*r);
  float top=step(hh,hv);
  float tone=top>.5?gn(vec2(i.x*.91+3.,g.y*.05)):gn(vec2(g.x*.05,i.y*.91+60.));
  float fib=top>.5?gn(vec2(q.x*1.3,q.y*.18)):gn(vec2(q.x*.18,q.y*1.3));
  return vec3(max(hv,hh)+.08*fib,tone,top);}
float hgt(vec2 p){vec2 q=p+uSeed;return uThread*.13*weave(p).x+.22*gn(q*.8)+22.*fbm(q*.0022+9.,3);}
${NORMAL}
void main(){
  vec2 p=pos(),q=p+uSeed;float px=unitPx();vec3 w=weave(p);
  vec3 c=uTint*(.74+.28*smoothstep(.2,1.,w.x))*(1.+.34*w.y)*(1.+.16*fbm(q*.004,3))*(1.+.10*gn(q*.9+31.));
  vec2 l=lit(normalAt(p,px),p,12.);
  o=vec4(c*l.x*uLampColor+l.y*.015+(h1(gl_FragCoord.xy)-.5)*.014,1.);}
`,
    /* ボケた光の玉。背景。不透明。時間は state.time(秒) */
    bokeh: `
uniform float uTime,uCount,uGain; uniform vec3 uBg,uWarm,uCool;
void main(){
  vec2 p=pos();float H=uSize.y;
  // 背景は真っ黒にせず、遠くの灯りがにじんだムラにする
  float glow=fbm(p/H*1.3+uSeed,3)+.5;
  vec3 c=uBg*(.35+2.2*glow*glow)+uWarm*.05*exp(-pow((p.y/H-.46)/.28,2.));
  for(int i=0;i<90;i++){if(float(i)>=uCount)break;
    vec2 s=vec2(float(i)*3.+1.,uSeed.x);
    vec2 a=hsh(s)*.5+.5,b=hsh(s+vec2(1,9))*.5+.5,e=hsh(s+vec2(2,17))*.5+.5;
    float z=b.x*b.x*b.x;                   // 0=奥(小さい) 1=手前(大きい)
    float r=H*mix(.012,.085,z);
    // 奥の玉は電飾のように帯に集め、手前の玉は散らす
    float band=.36+.10*sin(a.x*5.+uSeed.y)+(a.y-.5)*.22;
    vec2 m=vec2(a.x*1.2-.1,mix(band,mix(.05,.98,a.y),smoothstep(.03,.3,z)))*uSize;
    m+=vec2(sin(uTime*.11+e.x*6.28),cos(uTime*.09+e.y*6.28))*H*mix(.004,.022,z);
    vec2 d=p-m,ctr=(m-uSize*.5)/uSize.x;
    // レンズの口径食: 画面の端ほど、玉が外側で欠けて楕円になる
    float cut=length(d+ctr*r*1.1)/(r*1.12),an=atan(d.y,d.x);
    float rr=max(length(d)/(r*(1.+.006*sin(an*7.+e.x*6.28))),cut);
    float soft=mix(.16,.30,z);
    float disc=1.-smoothstep(1.-soft,1.,rr);
    float rim=.22*smoothstep(.55,.9,rr)*disc;
    float lum=mix(.12,1.9,pow(b.y,3.5))*mix(1.,.28,sqrt(z)); // 明るい玉は少しだけ
    float tw=.88+.12*sin(uTime*(.4+.5*e.y)+e.x*6.28);
    vec3 col=mix(uWarm,uCool,smoothstep(.55,1.,e.x)*.8);
    float halo=.05*exp(-pow(length(d)/(r*1.9),2.));
    c+=col*(disc*(.8+.12*gn(d*.05+s))+rim+halo)*lum*tw*uGain;}
  c=1.-exp(-c*1.25);
  o=vec4(c+(h1(gl_FragCoord.xy)-.5)*.02,1.);}
`,
  };

  /* ---------- 1回だけ作るテクスチャ ---------- */
  function ctx2d(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return c.getContext("2d", { willReadFrequently: true });
  }
  const FS = (b, size) => `${b.weight || 600} ${size}px ${b.font || '"Klee One"'},serif`;

  // 文字を1字ずつ置く。戻り値は文字が占める範囲(素材の単位)
  function drawText(q, blocks, S, R, hand) {
    const bounds = [];
    for (const b of blocks) {
      const size = b.size, lh = size * (b.lineHeight || 1.7), tr = b.tracking || 0;
      const adv = (ch) => { q.font = FS(b, size * S); return q.measureText(ch).width / S + tr; };
      const lines = [];
      for (const para of String(b.text).split("\n")) {
        let cur = "", w = 0;
        for (const ch of para) {
          const a = adv(ch);
          if (b.maxWidth && w + a > b.maxWidth && cur) { lines.push([cur, w]); cur = ""; w = 0; }
          cur += ch; w += a;
        }
        lines.push([cur, w]);
      }
      let x0 = 1e9, x1 = -1e9;
      lines.forEach(([line, w], li) => {
        let x = b.x - (b.align === "center" ? (w - tr) / 2 : b.align === "right" ? w - tr : 0);
        const y = b.y + li * lh; // y は1行目のベースライン
        x0 = Math.min(x0, x); x1 = Math.max(x1, x + w - tr);
        for (const ch of line) {
          const a = adv(ch), k = hand ? 0.96 + R() * 0.08 : 1, sz = size * k;
          q.save();
          q.translate((x + (a - tr) / 2) * S, (y + (hand ? (R() - 0.5) * size * 0.055 : 0)) * S);
          if (hand) q.rotate((R() - 0.5) * 0.06);
          q.font = FS(b, sz * S); q.textAlign = "center";
          q.shadowColor = "rgba(0,0,0,.45)";
          q.shadowBlur = hand ? (1.2 + R() * 1.6) * S : 0;
          q.fillStyle = `rgba(0,0,0,${hand ? 0.72 + R() * 0.28 : 1})`;
          q.fillText(ch, 0, 0);
          q.restore();
          x += a;
        }
      });
      bounds.push({ x: x0, y: b.y - size, w: x1 - x0, h: (lines.length - 1) * lh + size * 1.25 });
    }
    return bounds;
  }

  function paperLayers(TW, TH, S, seed, blocks) {
    const R = rng(seed), f = ctx2d(TW, TH), x2 = ctx2d(TW, TH), s2 = ctx2d(TW, TH), q = ctx2d(TW, TH);
    const area = (TW * TH) / (S * S) / 1380000; // 資料の紙(1000×1380)に対する面積の比
    f.lineCap = "round";
    for (let i = 0; i < 3600 * area; i++) {
      const x = R() * TW, y = R() * TH, l = (6 + R() * 34) * S, an = R() * 7, b = (R() - 0.5) * l * 0.8;
      const ex = x + Math.cos(an) * l, ey = y + Math.sin(an) * l;
      f.strokeStyle = `rgba(0,0,0,${0.05 + R() * 0.16})`; f.lineWidth = (0.4 + R() * 0.8) * S;
      f.beginPath(); f.moveTo(x, y);
      f.quadraticCurveTo((x + ex) / 2 - Math.sin(an) * b, (y + ey) / 2 + Math.cos(an) * b, ex, ey); f.stroke();
    }
    const blot = (x, y, r, a) => {
      for (let k = 0; k < 3; k++) {
        const ox = x + (R() - 0.5) * r * 0.8, oy = y + (R() - 0.5) * r * 0.8, rr = r * (0.5 + R() * 0.6);
        const g = x2.createRadialGradient(ox, oy, 0, ox, oy, rr);
        g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.6})`); g.addColorStop(1, "rgba(0,0,0,0)");
        x2.fillStyle = g; x2.beginPath(); x2.arc(ox, oy, rr, 0, 7); x2.fill();
      }
    };
    for (let c = 0, nc = 3 + Math.floor(R() * 4); c < nc; c++) {
      const cx = R() * TW, cy = R() * TH, sp = (60 + R() * 160) * S, n = 8 + Math.floor(R() * 35);
      for (let i = 0; i < n; i++) {
        const r = R() * R() * sp, a2 = R() * 7;
        blot(cx + Math.cos(a2) * r, cy + Math.sin(a2) * r, (0.6 + R() ** 3 * 5) * S, 0.2 + R() * 0.45);
      }
    }
    for (let i = 0; i < 30; i++) blot(R() * TW, R() * TH, (1 + R() * 3) * S, 0.06 + R() * 0.12);
    for (let i = 0; i < 90 * area; i++) {
      s2.fillStyle = `rgba(0,0,0,${0.35 + R() * 0.5})`; s2.beginPath();
      s2.ellipse(R() * TW, R() * TH, (0.3 + R() * 1.1) * S, (0.3 + R() * 0.7) * S, R() * 3, 0, 7); s2.fill();
    }
    // 文字は別の乱数列。文面を変えても紙の模様は変わらない
    const bounds = drawText(q, blocks, S, rng(seed ^ 0x5bd1e995), true);
    return { layers: [f, x2, s2, q], bounds };
  }

  /* 手書き。書体を下敷きにして、1字ずつ形・太さ・濃さ・並びを変える。
   * 同じ字も、出てくるたびに違う形になる。戻り値はインクの layer(アルファ)
   * b.hand: { weight, wobble, pressure, drift, tight } すべて 1 が標準 */
  function handLayer(TW, TH, S, seed, blocks) {
    const R = rng(seed ^ 0x2c1b3c6d), ink = new Float32Array(TW * TH), g = ctx2d(8, 8);
    const noise = () => { // なめらかなノイズ(−1〜1)
      const T = Float32Array.from({ length: 256 }, () => R() * 2 - 1);
      return (x, y) => {
        const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h);
        const t = (a, b) => T[((a & 15) + ((b & 15) << 4)) & 255];
        return (t(i, j) * (1 - u) + t(i + 1, j) * u) * (1 - v) + (t(i, j + 1) * (1 - u) + t(i + 1, j + 1) * u) * v;
      };
    };
    const isKana = (c) => /[぀-ヿ]/.test(c), j = (a) => (R() + R() - 1) * a;
    for (const b of blocks) {
      const H = { weight: 1, wobble: 1, pressure: 1, drift: 1, tight: 1, ...(b.hand || {}) }, lh = b.size * (b.lineHeight || 1.7);
      String(b.text).split("\n").forEach((line, li) => {
        const cs = [...line].map((ch) => {
          const k = (isKana(ch) ? 0.87 : 1) * (1 + j(0.075)), sz = b.size * k;
          g.font = FS(b, sz);
          return { ch, sz, a: g.measureText(ch).width * (1 - 0.07 * H.tight + j(0.05)) + (b.tracking || 0) };
        });
        const w = cs.reduce((n, c) => n + c.a, 0), slope = j(0.014) * H.drift - 0.004, dn = noise(), press = j(0.05);
        let x = b.x - (b.align === "center" ? w / 2 : b.align === "right" ? w : 0) + j(0.14) * b.size * H.drift;
        const x0 = x, y0 = b.y + li * lh;
        for (const c of cs) {
          if (c.ch.trim()) {
            const px = c.sz * S, B = Math.ceil(px * 1.5), cv = g.canvas;
            cv.width = cv.height = B;
            g.filter = `blur(${px * (0.010 + 0.008 * H.weight)}px)`; g.font = FS(b, px); g.textAlign = "center"; g.fillStyle = "#000";
            g.fillText(c.ch, B / 2, B * 0.76); g.filter = "none";
            const src = g.getImageData(0, 0, B, B).data, n1 = noise(), n2 = noise(), n3 = noise(), n4 = noise();
            const at = (X, Y) => {
              const i = Math.floor(X), k = Math.floor(Y); if (i < 0 || k < 0 || i >= B - 1 || k >= B - 1) return 0;
              const f = X - i, h = Y - k, o = (k * B + i) * 4 + 3;
              return ((src[o] * (1 - f) + src[o + 4] * f) * (1 - h) + (src[o + B * 4] * (1 - f) + src[o + B * 4 + 4] * f) * h) / 255;
            };
            const rot = j(0.05), sl = 0.035 + j(0.05), sx = 1 + j(0.05), sy = 1 + j(0.05), A = px * 0.040 * H.wobble, A2 = px * 0.006 * H.wobble;
            const L = px * 0.42, L2 = px * 0.12, ox = (x + c.a / 2) * S - B / 2;
            const oy = (y0 + (x - x0) * slope + dn((x - x0) / (b.size * 3.2), 3) * b.size * 0.06 * H.drift + j(0.025) * b.size) * S - B * 0.76;
            const bx = Math.floor(ox), by = Math.floor(oy), fx = ox - bx, fy = oy - by;
            for (let Y = 0; Y < B; Y++) for (let X = 0; X < B; X++) {
              const tx = bx + X, ty = by + Y; if (tx < 0 || ty < 0 || tx >= TW || ty >= TH) continue;
              let u = X - fx - B / 2, v = Y - fy - B * 0.5;
              const u1 = (u + v * rot + v * sl) / sx, v1 = (v - u * rot) / sy;
              u = u1 + A * n1(X / L, Y / L) + A2 * n1(X / L2 + 5, Y / L2); v = v1 + A * n2(X / L, Y / L) + A2 * n2(X / L2, Y / L2 + 5);
              const s0 = at(u + B / 2, v + B / 2); if (s0 < 0.02) continue;
              const pr = n3(X / (px * 0.26), Y / (px * 0.26)), th = 0.46 - 0.15 * H.weight - press - 0.15 * H.pressure * pr; // 筆圧: 線の太さ
              const e = Math.min(1, Math.max(0, (s0 - th + 0.16) / 0.32)), cov = e * e * (3 - 2 * e);
              const den = 0.92 + 0.12 * pr * H.pressure + 0.12 * n4(X / (px * 0.5), Y / (px * 0.5)); // インクの濃淡
              const o = ty * TW + tx; ink[o] = Math.max(ink[o], cov * Math.min(1, den));
            }
          }
          x += c.a;
        }
      });
    }
    const q = ctx2d(TW, TH), im = q.createImageData(TW, TH);
    for (let i = 0; i < ink.length; i++) im.data[i * 4 + 3] = ink[i] * 255;
    q.putImageData(im, 0, 0);
    return q;
  }

  function cardLayers(TW, TH, S, seed, blocks) {
    const q = ctx2d(TW, TH), e = ctx2d(TW, TH);
    const bounds = drawText(q, blocks, S, rng(seed), false);
    e.filter = `blur(${0.9 * S}px)`; e.drawImage(q.canvas, 0, 0); // 型押しの肩を丸める
    return { layers: [e, null, null, q], bounds };
  }

  /* ---------- WebGL ---------- */
  const DEFAULTS = {
    paper: { margin: 50, uniforms: { uTint: [0.933, 0.89, 0.784], uAge: 0.4, uInk: 1, uFoldAmt: 1 } },
    card: { margin: 60, uniforms: { uTint: [0.95, 0.93, 0.885], uInkColor: [0.25, 0.2, 0.16], uInk: 1, uPress: 3, uThick: 1.1 } },
    linen: { margin: 0, uniforms: { uTint: [0.8, 0.73, 0.62], uThread: 7.5 } },
    bokeh: { margin: 0, uniforms: { uBg: [0.06, 0.03, 0.018], uWarm: [1, 0.62, 0.28], uCool: [0.95, 0.8, 0.68], uCount: 80, uGain: 1, uTime: 0 } },
  };

  function checkFont(b) {
    const f = FS(b, 40);
    return document.fonts.load(f, b.text).then((faces) => {
      if (!faces.length) throw new Error(`phototex: フォントが読めない: ${f}(@font-face と assets/fonts/ を確認)`);
    });
  }

  /* create(canvas, { material, seed, size:[w,h], scale, text:[...], uniforms, frag, textureScale })
   * canvas の px = (size + 余白×2) × scale。戻り値 { draw, textBounds, width, height, margin } */
  async function create(cv, opt) {
    const mat = opt.material, def = DEFAULTS[mat] || { margin: 0, uniforms: {} };
    const [W, H] = opt.size, M = opt.margin ?? def.margin, scale = opt.scale || 1, seed = opt.seed;
    if (!Number.isInteger(seed)) throw new Error("phototex: seed は整数の定数で渡す");
    const body = opt.frag || FRAG[mat];
    if (!body) throw new Error(`phototex: 素材がない: ${mat}`);
    cv.width = Math.round((W + 2 * M) * scale); cv.height = Math.round((H + 2 * M) * scale);
    const gl = cv.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("phototex: WebGL2 が使えない");
    const blocks = opt.text || [];
    for (const b of blocks) await checkFont(b);

    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("phototex: " + gl.getShaderInfoLog(s));
      return s;
    };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "#version 300 es\nin vec2 a;out vec2 vUv;void main(){vUv=a*.5+.5;gl_Position=vec4(a,0,1);}"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, COMMON + body));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error("phototex: " + gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const al = gl.getAttribLocation(pr, "a");
    gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);

    let built = null;
    const S = opt.textureScale || Math.max(1.1, scale), TW = Math.round(W * S), TH = Math.round(H * S);
    const make = opt.layers || { paper: paperLayers, card: cardLayers }[mat];
    if (make) {
      built = make(TW, TH, S, seed, blocks);
      const A = built.layers.map((c) => c && c.getImageData(0, 0, TW, TH).data), out = new Uint8Array(TW * TH * 4);
      for (let i = 0; i < TW * TH; i++) for (let k = 0; k < 4; k++) if (A[k]) out[i * 4 + k] = A[k][i * 4 + 3];
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TH, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    const R = rng(seed ^ 0x9e3779b9);
    const base = {
      uSeed: [Math.floor(R() * 500), Math.floor(R() * 500)],
      uFold: [W * (0.48 + R() * 0.05), H * (0.31 + R() * 0.07)], uStain: R() * 50,
      uLampColor: [1, 0.98, 0.94], uAmbient: 0.32, uFall: 0.3,
      ...def.uniforms, ...(opt.uniforms || {}),
    };
    const loc = {}, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(pr, i); loc[u.name] = gl.getUniformLocation(pr, u.name); }
    for (const k of Object.keys(opt.uniforms || {})) if (!loc[k]) throw new Error(`phototex: ${mat || "frag"} に uniform がない: ${k}`);
    const set = (k, v) => {
      if (!loc[k]) return;
      if (typeof v === "number") gl.uniform1f(loc[k], v);
      else gl[`uniform${v.length}fv`](loc[k], v);
    };

    /* state: { lampX, lampY, lampZ, age, ink, time, uniforms:{…} } 省いたものは初期値 */
    function draw(st = {}) {
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (loc.T) gl.uniform1i(loc.T, 0);
      const u = { ...base, uRes: [cv.width, cv.height], uSize: [W, H], uMargin: M,
        uLamp: [st.lampX ?? W * 0.15, st.lampY ?? -H * 0.11, st.lampZ ?? Math.max(W, H) * 1.1] };
      if (st.age != null) u.uAge = st.age;
      if (st.ink != null) u.uInk = st.ink;
      if (st.time != null) u.uTime = st.time;
      Object.assign(u, st.uniforms || {});
      for (const k in u) set(k, u[k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // 文字の範囲を canvas の px で返す(check は canvas の中の文字を見られない)
    const textBounds = ((built && built.bounds) || []).map((b) => ({ x: (b.x + M) * scale, y: (b.y + M) * scale, w: b.w * scale, h: b.h * scale }));
    return { draw, textBounds, width: cv.width, height: cv.height, margin: M * scale };
  }

  /* 手持ちカメラの揺れ。時刻だけで決まる。amp は px */
  function sway(t, seed = 1, amp = 2.5) {
    const R = rng(seed), p = Array.from({ length: 6 }, () => R() * 6.283);
    return {
      x: amp * (0.6 * Math.sin(t * 0.83 + p[0]) + 0.3 * Math.sin(t * 1.91 + p[1]) + 0.1 * Math.sin(t * 4.3 + p[2])),
      y: amp * (0.6 * Math.sin(t * 0.71 + p[3]) + 0.3 * Math.sin(t * 2.13 + p[4]) + 0.1 * Math.sin(t * 3.7 + p[5])),
    };
  }

  window.PhotoTex = { create, sway, rng, kit: { COMMON, ctx2d, paperLayers, handLayer, checkFont } };
})();
