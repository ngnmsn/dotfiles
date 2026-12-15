/* photoscene.js — 布の上の手紙を、レンズと光を追って「撮影」する(WebGL2、HyperFrames 用)
 * 単位は mm。x=右 y=奥 z=上、紙の中心が原点。1コマごとに spp 本の光線を平均する。
 * draw(state) は state だけで決まる。phototex.js を先に読み込む。 */
(function () {
  "use strict";
  const { rng, kit } = window.PhotoTex;
  const VS = "#version 300 es\nin vec2 a;out vec2 vUv;void main(){vUv=a*.5+.5;gl_Position=vec4(a,0,1);}";

  /* 紙の色と細かい凹凸を1回だけ焼く(光は当てない) */
  const BAKE = kit.COMMON.replace("out vec4 o;", "layout(location=0) out vec4 o; layout(location=1) out vec4 oh;") + `
uniform float uAge,uStain; uniform vec3 uTint,uInkColor;
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y)*uSize,q=p+uSeed;vec4 t=texture(T,p/uSize);
  float d=rbox(p,3.)+fbm(q*.03,4)*2.2+gn(q*.5)*.8,de=max(-d,0.);
  vec3 c=uTint;
  c=mx(c,vec3(220,198,152)/255.,(fbm(q*.0028,4)+.12)*1.5*uAge);
  c*=1.+.035*fbm(q*.012,4)+.025*fbm(q*.2,3);
  float en=fbm(q*.006+30.,3)+.5,e=max(0.,1.-de/(16.+50.*en));
  c=mx(c,vec3(196,156,104)/255.,e*e*.55*uAge);
  vec2 w=vec2(fbm(q*.003+5.,2),fbm(q*.003+vec2(0,5),2))*120.;
  float sn=fbm((q+w)*.0042+vec2(uStain,40.),5)+.5,th=.74-.05*uAge;
  if(sn>th){float k=min(1.,(sn-th)/.01);c=mx(c,vec3(205,172,122)/255.,k*uAge*(.12+.3*exp(-(sn-th)/.012)));}
  c=mx(c,vec3(160,98,42)/255.,t.g*.5*uAge);
  c=mx(c,vec3(90,74,58)/255.,t.b*.45*uAge);
  c*=1.-vec3(.03,.035,.045)*t.r;
  // インク: 紙の目に沿って濃さが変わり、線の縁が少し濃い
  float ink=t.a*(.95+.24*gn(q*.55+11.)+.12*gn(q*.05));
  float rim=smoothstep(.25,.6,t.a)*(1.-smoothstep(.6,.95,t.a));
  c=mix(c,uInkColor,clamp(ink+.12*rim,0.,.97));
  o=vec4(c,1.-smoothstep(-.8,.8,d));
  float h=.5*fbm(q*.16,4)+.30*gn(q*.7+50.)+.45*t.r-.25*t.a;
  oh=vec4(h,t.a,0.,1.);}`;

  const TRACE = `#version 300 es
precision highp float; precision highp int;
in vec2 vUv; out vec4 o;
uniform sampler2D tPaper,tPaperH,tCloth,tClothN,tClothH,tGobo;
uniform vec2 uRes,uPaper,uFoldAt; uniform float uTexel;
uniform int uFrom,uCount,uSpp; uniform uint uSeedI;
uniform vec3 uCam,uTarget; uniform float uFov,uFocus,uAperture,uRoll;
uniform vec3 uSunDir,uSunCol,uSkyCol,uRoomCol; uniform float uSunSize,uGobo; uniform vec4 uSway;uniform vec2 uGoboAt; uniform float uGoboScale;
uniform float uCurl,uFold,uClothTile,uClothRot; uniform vec3 uClothTint; uniform vec2 uSeed;
const float ZMAX=26.;
uint st;
float rnd(){st=st*747796405u+2891336453u;uint w=((st>>((st>>28u)+4u))^st)*277803737u;return float((w>>22u)^w)/4294967296.;}
vec2 disk(vec2 u){float r=sqrt(u.x),a=6.2831853*u.y;return r*vec2(cos(a),sin(a));}
void basis(vec3 n,out vec3 t,out vec3 b){t=normalize(abs(n.z)<.9?cross(vec3(0,0,1),n):cross(vec3(1,0,0),n));b=cross(n,t);}

// ---- 紙の形。平らではなく、折りぐせと角の反りを持つ
float sheetZ(vec2 p){
  vec2 h=uPaper*.5;vec2 f=p-uFoldAt;
  float z=1.1;
  z+=uFold*(1.-exp(-abs(f.x)/34.))*5.+uFold*(1.-exp(-abs(f.y)/30.))*1.6;   // 折り目を谷に、外へ向かって浮く
  vec2 e=p/h;
  z+=uCurl*(13.*pow(smoothstep(.25,1.5,dot(e,vec2(.72,-.62))),2.)+9.*pow(smoothstep(.3,1.5,dot(e,vec2(-.66,.70))),2.)+4.*pow(smoothstep(.4,1.5,dot(e,vec2(-.7,-.7))),2.));
  z+=.55*sin(p.x*.031+uSeed.x)*sin(p.y*.043+uSeed.y)+.28*sin(p.x*.083+p.y*.05+uSeed.y);
  return z;}
vec2 puv(vec2 p){return p/uPaper+.5;}
float inside(vec2 p){vec2 u=puv(p);if(any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1))))return 0.;return textureLod(tPaper,vec2(u.x,u.y),0.).a;}
// 光線と紙の交点。当たらなければ -1
float hitSheet(vec3 ro,vec3 rd,float tmax,int steps,float jit){
  vec3 lo=vec3(-uPaper*.5,0.),hi=vec3(uPaper*.5,ZMAX);
  vec3 iv=1./(rd+vec3(equal(rd,vec3(0)))*1e-6),a=(lo-ro)*iv,b=(hi-ro)*iv,mn=min(a,b),mxx=max(a,b);
  float t0=max(max(mn.x,mn.y),max(mn.z,0.)),t1=min(min(mxx.x,mxx.y),min(mxx.z,tmax));
  if(t0>=t1)return -1.;
  float dt=(t1-t0)/float(steps),tp=t0;vec3 p=ro+rd*t0;float fp=p.z-sheetZ(p.xy);
  for(int i=1;i<=steps;i++){
    float t=t0+dt*(float(i)-(i<steps?jit*.6:0.));p=ro+rd*t;float f=p.z-sheetZ(p.xy);
    if(f*fp<0.){float x=tp,y=t,fx=fp;for(int k=0;k<5;k++){float m=.5*(x+y);vec3 q=ro+rd*m;float fm=q.z-sheetZ(q.xy);if(fm*fx>0.){x=m;fx=fm;}else y=m;}
      float th=.5*(x+y);if(inside((ro+rd*th).xy)>.5)return th;}
    tp=t;fp=f;}
  return -1.;}

// ---- 光
float gobo(vec3 p,vec3 l){ // 600mm 上の面に、窓枠と枝葉がある
  vec2 g=(p+l*((600.-p.z)/l.z)).xy/uGoboScale+uGoboAt;
  float a=textureLod(tGobo,g+uSway.xy,0.).r,b=textureLod(tGobo,g*1.13+.31+uSway.zw,0.).g,w=textureLod(tGobo,g,0.).b;
  return mix(1.,(1.-a)*(1.-b)*(1.-w),uGobo);}
vec3 sun(vec3 p,vec3 n,vec3 ng){
  vec3 t,b;basis(uSunDir,t,b);vec2 d=disk(vec2(rnd(),rnd()))*uSunSize;vec3 l=normalize(uSunDir+t*d.x+b*d.y);
  float nl=dot(n,l);if(nl<=0.||dot(ng,l)<=0.)return vec3(0);
  float g=gobo(p,l);if(g<.004)return vec3(0);
  if(hitSheet(p+ng*.06,l,1e4,10,rnd())>0.)return vec3(0);
  return uSunCol*nl*g;}
vec3 env(vec3 d){ // 左奥に大きな窓、ほかは暖かい部屋
  float w=smoothstep(.35,.85,dot(d,normalize(vec3(-.62,.55,.56))));
  return uSkyCol*w*2.6+uRoomCol*(.55+.45*d.z);}
struct Hit{vec3 p,n,ng,alb;float gloss;};
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
bool shade(vec3 ro,vec3 rd,int steps,float lod,out Hit h){
  float tc=rd.z<0.?-ro.z/rd.z:1e5;
  float ts=hitSheet(ro,rd,tc,steps,rnd());
  if(ts>0.){h.p=ro+rd*ts;vec2 q=h.p.xy,e=vec2(.4,0);
    vec3 ng=normalize(vec3(sheetZ(q-e.xy)-sheetZ(q+e.xy),sheetZ(q-e.yx)-sheetZ(q+e.yx),.8));
    vec2 u=puv(q);vec4 a=textureLod(tPaper,u,lod);vec2 px=vec2(1.5)/vec2(textureSize(tPaperH,0));
    vec2 g=vec2(textureLod(tPaperH,u+vec2(px.x,0),lod).r-textureLod(tPaperH,u-vec2(px.x,0),lod).r,textureLod(tPaperH,u+vec2(0,px.y),lod).r-textureLod(tPaperH,u-vec2(0,px.y),lod).r);
    h.n=normalize(ng-vec3(g*.85,0.));h.ng=ng;h.alb=pow(a.rgb,vec3(2.2))*.92;h.gloss=.035+.03*textureLod(tPaperH,u,lod).g;
    if(dot(ng,rd)>0.){h.ng=-ng;h.n=-h.n;}
    return true;}
  if(tc>1e4)return false;
  h.p=ro+rd*tc;vec2 u=rot(h.p.xy,uClothRot)/uClothTile;
  vec3 nn=textureLod(tClothN,u,lod).xyz*2.-1.;nn.xy=rot(nn.xy*1.25,-uClothRot);
  // 布のゆるいしわ
  vec2 q=h.p.xy;nn.xy+=vec2(.085*cos(q.x*.021+1.7*sin(q.y*.011+uSeed.x)),.07*cos(q.y*.017+1.9*sin(q.x*.009+uSeed.y)));
  h.n=normalize(nn);h.ng=vec3(0,0,1);
  vec3 c=pow(textureLod(tCloth,u,lod).rgb,vec3(2.2));float l=dot(c,vec3(.3,.59,.11));
  float cav=textureLod(tClothH,u,lod).r;
  h.alb=clamp(uClothTint*l*mix(.62,1.12,smoothstep(.25,.75,cav)),0.,.9);h.gloss=.012;return true;}

void main(){
  vec3 fw=normalize(uTarget-uCam),rt=normalize(cross(fw,vec3(sin(uRoll),0,cos(uRoll)))),up=cross(rt,fw);
  float k=tan(uFov*.5);vec3 acc=vec3(0);
  for(int s=0;s<uCount;s++){
    int i=uFrom+s;uvec2 ip=uvec2(gl_FragCoord.xy);
    st=ip.x*1973u+ip.y*9277u*131u+uint(i)*26699u+uSeedI*104729u;rnd();rnd();
    vec2 j=vec2(rnd()+rnd()-1.,rnd()+rnd()-1.)*.85;                     // 画素の平均(レンズの甘さを含む)
    vec2 q=((gl_FragCoord.xy+j)/uRes-.5)*2.;q.x*=uRes.x/uRes.y;
    vec3 d0=normalize(fw+(q.x*rt+q.y*up)*k);
    vec3 fp=uCam+d0*(uFocus/dot(d0,fw));
    vec2 u=vec2((float(i)+rnd())/float(uSpp),rnd()),a=disk(u)*uAperture*.5;
    vec3 ro=uCam+rt*a.x+up*a.y,rd=normalize(fp-ro);
    Hit h;vec3 L=vec3(0);
    if(shade(ro,rd,22,0.,h)){
      L+=h.alb*sun(h.p,h.n,h.ng);
      // 照り返し1回
      vec3 t,b;basis(h.n,t,b);vec2 c=disk(vec2(rnd(),rnd()));vec3 w=normalize(t*c.x+b*c.y+h.n*sqrt(max(0.,1.-dot(c,c))));
      if(dot(w,h.ng)>0.){Hit g;vec3 ind;
        if(shade(h.p+h.ng*.06,w,8,3.,g))ind=g.alb*(sun(g.p,g.n,g.ng)+.22*uSkyCol+.5*uRoomCol);else ind=env(w);
        L+=h.alb*ind;}
      // 弱いつや
      float fr=h.gloss+(1.-h.gloss)*pow(1.-max(dot(h.n,-rd),0.),5.)*.35;
      vec3 hv=normalize(uSunDir-rd);L+=uSunCol*gobo(h.p,uSunDir)*fr*pow(max(dot(h.n,hv),0.),22.)*.55;
    }else L=env(rd);
    acc+=min(L,vec3(12.));}
  o=vec4(acc/float(uSpp),1.);}`;

  /* 現像: にじみ(ハレーション)→ 周辺減光 → トーン → 粒子 */
  const POST = `#version 300 es
precision highp float; precision highp int; in vec2 vUv; out vec4 o;
uniform sampler2D tHdr; uniform vec2 uRes; uniform float uExposure,uGrain,uHalo,uVig; uniform uint uSeedI; uniform vec3 uBalance;
float h(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return float(v.z>>8u)/16777216.;}
float tri(vec2 p,uint c){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);uvec2 u=uvec2(i);uint s=uSeedI*3u+c;
  return mix(mix(h(uvec3(u,s)),h(uvec3(u+uvec2(1,0),s)),f.x),mix(h(uvec3(u+uvec2(0,1),s)),h(uvec3(u+1u,s)),f.x),f.y)-.5;}
vec3 blur(float r){vec3 s=vec3(0);float w=0.,l=log2(max(r*uRes.y*.45,1.));
  for(int i=0;i<20;i++){float a=float(i)*2.39996,q=sqrt((float(i)+.5)/20.);float k=exp(-q*q*2.);s+=k*textureLod(tHdr,vUv+vec2(cos(a),sin(a))*q*r*vec2(uRes.y/uRes.x,1.),l).rgb;w+=k;}return s/w;}
vec3 tone(vec3 x){ // 明るい所をなだらかに寝かせるフィルム風の曲線
  x=max(x,0.);return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 c=vUv-.5;vec3 x;
  x.r=texture(tHdr,.5+c*1.0007).r;x.g=texture(tHdr,vUv).g;x.b=texture(tHdr,.5+c*.9993).b;
  vec3 b1=blur(.018),b2=blur(.09);
  x=mix(x,b1,uHalo*.5)+uHalo*vec3(1.,.55,.32)*max(b2-.35,0.)*.35+uHalo*.02*b2;
  float r=length(c*vec2(uRes.x/uRes.y,1.));x*=mix(1.,1./pow(1.+r*r*.75,2.),uVig);
  x=tone(x*uExposure*uBalance);
  x=pow(x,vec3(1./2.2));
  float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,.93);x=x*.965+vec3(.020,.018,.017);   // 黒を少し浮かせる
  vec2 g=gl_FragCoord.xy/1.35;float m=tri(g,0u)*.75+tri(g*2.1,1u)*.45;vec3 cg=vec3(tri(g,2u),tri(g,3u),tri(g,4u))*.28;
  x+=(m+cg)*uGrain*(.35+1.3*sqrt(max(l*(1.-l),0.)));
  o=vec4(x,1.);}`;

  /* 窓枠と枝葉の影絵。R,G=別々に揺れる枝葉 B=窓枠 */
  function goboLayers(seed) {
    const Sz = 1024, R = rng(seed), leaf = kit.ctx2d(Sz, Sz), leaf2 = kit.ctx2d(Sz, Sz), win = kit.ctx2d(Sz, Sz);
    const branch = (g, x, y, a, len, w, dep) => {
      const n = 7; let px = x, py = y;
      for (let i = 0; i < n; i++) {
        a += (R() - 0.5) * 0.35; const nx = px + Math.cos(a) * len / n, ny = py + Math.sin(a) * len / n;
        g.lineWidth = Math.max(0.8, w * (1 - i / n)); g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
        px = nx; py = ny;
        const side = i % 2 ? 1 : -1;
        if (dep > 0 && R() < 0.75) branch(g, px, py, a + side * (0.5 + R() * 0.5), len * (0.42 + R() * 0.2), w * 0.55, dep - 1);
        else {
          const la = a + side * (0.6 + R() * 0.7), ll = 26 + R() * 30, lw = ll * (0.2 + R() * 0.12);
          g.save(); g.translate(px, py); g.rotate(la); g.beginPath(); g.moveTo(0, 0);
          g.quadraticCurveTo(ll * 0.4, -lw, ll, 0); g.quadraticCurveTo(ll * 0.45, lw * (0.5 + R() * 0.6), 0, 0); g.fill(); g.restore();
        }
      }
    };
    for (const g of [leaf, leaf2]) {
      g.strokeStyle = g.fillStyle = "#000"; g.lineCap = "round";
      for (let i = 0; i < 7; i++) {
        const x = R() * Sz, y = R() * Sz, a = -0.6 + R() * 1.2 + (i % 2 ? Math.PI * 0.75 : 0), len = 260 + R() * 240, snap = R;
        branch(g, x, y, a, len, 7, 2);
      }
    }
    for (const k of [0.12, 0.62]) { win.fillRect(Sz * k, 0, 26, Sz); win.fillRect(0, Sz * (k + 0.1), Sz, 22); }
    return [leaf, leaf2, win, null];
  }

  const loadImg = (src) => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error("photoscene: 画像が読めない: " + src)); i.src = src; });

  async function create(cv, opt) {
    const seed = opt.seed, [W, H] = opt.res || [1920, 1080], spp = opt.spp || 48, BATCH = opt.batch || 4;
    if (!Number.isInteger(seed)) throw new Error("photoscene: seed は整数の定数で渡す");
    cv.width = W; cv.height = H;
    const gl = cv.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("photoscene: WebGL2 の浮動小数バッファが使えない");
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    const prog = (fs) => {
      const p = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("photoscene: " + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("photoscene: " + gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const x = gl.getActiveUniform(p, i); u[x.name] = [gl.getUniformLocation(p, x.name), x.type]; }
      return { p, set(o) {
        for (const k in o) { const e = u[k]; if (!e) continue; const v = o[k];
          if (e[1] === gl.UNSIGNED_INT) gl.uniform1ui(e[0], v >>> 0);
          else if (e[1] === gl.INT || e[1] === gl.SAMPLER_2D) gl.uniform1i(e[0], v);
          else if (typeof v === "number") gl.uniform1f(e[0], v); else gl[`uniform${v.length}fv`](e[0], v); }
      } };
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = (wrap, setup) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); setup(); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    const packed = (layers, w, h) => {
      const A = layers.map((c) => c && c.getImageData(0, 0, w, h).data), out = new Uint8Array(w * h * 4);
      for (let i = 0; i < w * h; i++) for (let k = 0; k < 4; k++) if (A[k]) out[i * 4 + k] = A[k][i * 4 + 3];
      return out;
    };
    const u8 = (d, w, h) => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);

    /* 布(スキャン素材) */
    const c = opt.cloth, imgs = await Promise.all([c.diff, c.nor, c.disp].map(loadImg));
    const [tCloth, tClothN, tClothH] = imgs.map((im) => tex(gl.REPEAT, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im)));
    const tGobo = tex(gl.MIRRORED_REPEAT, () => u8(packed(goboLayers(opt.goboSeed ?? seed), 1024, 1024), 1024, 1024));

    /* 紙。文字と模様は 1mm = 5 単位で描く(phototex の紙と同じ見え方になる大きさ) */
    const K = 5, [pw, ph] = opt.paper, UW = pw * K, UH = ph * K, S = opt.textureScale || 2, TW = Math.round(UW * S), TH = Math.round(UH * S);
    const blocks = (opt.text || []).map((b) => ({ ...b, x: b.x * K, y: b.y * K, size: b.size * K, tracking: (b.tracking || 0) * K, maxWidth: b.maxWidth && b.maxWidth * K }));
    for (const b of blocks) await kit.checkFont(b);
    const built = kit.paperLayers(TW, TH, S, seed, opt.handwriting === false ? blocks : []);
    if (opt.handwriting !== false) built.layers[3] = kit.handLayer(TW, TH, S, seed, blocks);
    const tLayers = tex(gl.CLAMP_TO_EDGE, () => u8(packed(built.layers, TW, TH), TW, TH));
    const tPaper = tex(gl.CLAMP_TO_EDGE, () => u8(null, TW, TH));
    const tPaperH = tex(gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, TW, TH, 0, gl.RGBA, gl.HALF_FLOAT, null));
    const R = rng(seed ^ 0x9e3779b9), seed2 = [R() * 500, R() * 500].map(Math.floor);
    const bake = prog(BAKE), fb = gl.createFramebuffer();
    gl.useProgram(bake.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tPaper, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, tPaperH, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, TW, TH); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tLayers);
    bake.set({ T: 0, uSize: [UW, UH], uSeed: seed2, uAge: opt.age ?? 0.25, uStain: R() * 50, uTint: opt.tint || [0.95, 0.925, 0.86], uInkColor: opt.ink || [0.10, 0.085, 0.10] });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (const t of [tPaper, tPaperH]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }

    const tHdr = tex(gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null));
    const fbH = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbH);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tHdr, 0);
    const trace = prog(TRACE), post = prog(POST);
    const foldAt = opt.foldAt || [pw * (-0.02 + R() * 0.04), ph * (0.1 + R() * 0.06)];
    const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
    const base = { cam: [0, -300, 330], target: [0, -4, 0], fov: 0.42, roll: 0, aperture: 7, focus: null, sun: [-0.55, 0.42, 0.62], sunSize: 0.011,
      sunColor: [3.3, 2.65, 1.85], sky: [0.5, 0.62, 0.8], room: [0.2, 0.15, 0.11], gobo: 0.92, goboAt: [0, 0], goboScale: 1500, time: 0, frame: 0,
      curl: 1, fold: 0, exposure: 0.5, grain: 0.032, halo: 0.14, vignette: 1, balance: [1.02, 1, 0.97] };
    const px = new Uint8Array(4);

    /* state はすべて省略できる。time: 枝葉の揺れ(秒) frame: 粒子の番号(コマ番号) */
    function draw(state = {}) {
      const s = { ...base, ...(opt.look || {}), ...state }, t = s.time;
      const sway = [0.006 * Math.sin(t * 0.9) + 0.003 * Math.sin(t * 2.3 + 1), 0.005 * Math.sin(t * 0.7 + 2), 0.008 * Math.sin(t * 0.8 + 4) + 0.003 * Math.sin(t * 1.9), 0.006 * Math.sin(t * 1.1 + 5)];
      const fw = norm(s.target.map((v, i) => v - s.cam[i]));
      const focus = s.focus ?? s.target.reduce((a, v, i) => a + (v - s.cam[i]) * fw[i], 0);
      gl.useProgram(trace.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fbH); gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      [tPaper, tPaperH, tCloth, tClothN, tClothH, tGobo].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
      const sd = (seed * 7919 + Math.round(s.frame) * 6151) >>> 0;
      trace.set({ tPaper: 0, tPaperH: 1, tCloth: 2, tClothN: 3, tClothH: 4, tGobo: 5, uRes: [W, H], uPaper: [pw, ph], uFoldAt: foldAt, uSpp: spp, uSeedI: sd,
        uCam: s.cam, uTarget: s.target, uFov: s.fov, uFocus: focus, uAperture: s.aperture, uRoll: s.roll, uSunDir: norm(s.sun), uSunCol: s.sunColor, uSkyCol: s.sky, uRoomCol: s.room,
        uSunSize: s.sunSize, uGobo: s.gobo, uSway: sway, uGoboAt: s.goboAt, uGoboScale: s.goboScale, uCurl: s.curl, uFold: s.fold, uClothTile: c.tile || 270, uClothRot: c.rot ?? 0.12, uClothTint: c.tint || [1, 0.9, 0.76], uSeed: seed2.map((v) => v * 0.1) });
      for (let i = 0; i < spp; i += BATCH) { trace.set({ uFrom: i, uCount: Math.min(BATCH, spp - i) }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); }
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tHdr); gl.generateMipmap(gl.TEXTURE_2D);
      gl.useProgram(post.p);
      post.set({ tHdr: 0, uRes: [W, H], uExposure: s.exposure, uGrain: s.grain, uHalo: s.halo, uVig: s.vignette, uSeedI: sd, uBalance: s.balance });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // 描き終わるまで待つ
    }
    return { draw };
  }
  window.PhotoScene = { create };
})();
