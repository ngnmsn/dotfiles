/* wallscene.js — 壁に寄る場面(壁に付けた看板・壁に直接描いた広告)。壁の写真(CC0 のテクスチャ)に、斜めの日ざしと影をあてる(WebGL2)
 *   WallScene.create(cv, { wall: 画像のパス, signs: <canvas 1920×1080 RGBA>, prot: <canvas>, mode, look }) → { draw(state), dispose() }
 *   state = { t, zoom, shift:[x,y], frame }。draw は state だけで決まる(乱数は seed 付きの hash)。
 * 壁の凹凸は、色の明るさから作る(溝・はげが影を持つ)。看板の落ち影・大きな影(軒・木)はゆっくり動く。
 * mode 'plate' = 壁に付けた板(B)。落ち影・ふちの反り・壁との段差。mode 'paint' = 壁に直接ペンキ(G)。板の目とはげが絵にも出る。
 */
(function () {
  "use strict";
  const VS = "#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}";
  const FS = `#version 300 es
precision highp float; precision highp int; out vec4 oc;
uniform sampler2D tWall,tSign,tProt;
uniform vec2 uRes,uWTex,uShift; uniform float uPS; uniform float uZoom,uT,uFrame,uWScale,uMode,uRecolor,uSeed;
uniform vec3 uL,uSunCol,uSkyCol,uTint; uniform float uExposure;
uniform vec4 uSh1,uSh2; // 大きな影: 角度(度) 位置(px) ぼかし(px) 濃さ
uniform vec4 uP;        // x=板の高さ(px) y=すり減り z=ペンキのはげ w=粒
uniform vec2 uWOff;     // 壁の写真の、画面の中心にくる位置(0..1)
const float PI=3.14159265;
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float h21(vec2 p){uvec2 q=uvec2(ivec2(floor(p))+ivec2(32768));return float(pcg(q.x+pcg(q.y)+uint(uSeed)))/4294967295.;}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
vec3 lin(vec3 c){return pow(max(c,0.),vec3(2.2));}
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);float e=1e-10;return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x);}
vec3 hsv2rgb(vec3 c){vec4 K=vec4(1.,2./3.,1./3.,3.);vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www);return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y);}
vec2 wuv(vec2 s){return uWOff+(s-uRes*.5)*uWScale/uWTex;}
vec3 wallRaw(vec2 s){return texture(tWall,wuv(s)).rgb;}
float wallL(vec2 s,float lod){vec3 c=textureLod(tWall,wuv(s),lod).rgb;return dot(c,vec3(.3,.59,.11));}
vec3 recol(vec3 c){
  if(uRecolor<.5)return c;
  vec3 hsv=rgb2hsv(c);
  if(uRecolor<1.5){ // 納屋の赤: 青い塗装を赤い塗装に。はげて出た木(緑〜茶)は残す
    float blue=smoothstep(.42,.52,hsv.x)*(1.-smoothstep(.72,.80,hsv.x))*smoothstep(.06,.16,hsv.y);
    vec3 red=hsv2rgb(vec3(.016+.012*(hsv.z-.3),clamp(.40+hsv.y*.9,.38,.66),hsv.z*.80));
    return mix(c*vec3(.92,.9,.86),red,blue);}
  // 白い板壁: 白く塗ったあと日に焼け、雨のすじが付く
  float l=dot(c,vec3(.3,.59,.11));vec3 w=vec3(l)*1.06+vec3(.07,.065,.045);return mix(c,w,.8)*1.05;}
// 大きな影(軒・木): 斜めの縁。縁を葉のように乱す。戻りは 光が当たる割合
float bigShadow(vec2 s,vec4 P,float seed){
  float a=P.x*PI/180.;vec2 n=vec2(cos(a),sin(a));
  float d=dot(s-uRes*.5,n)-P.y;
  d+=(fbm(s*.013+seed)-.5)*P.z*1.3+(fbm(s*.05+seed*3.)-.5)*P.z*.35;
  return 1.-P.w*(1.-smoothstep(-P.z,P.z,d));}
vec4 signAt(vec2 s){vec2 uv=s/uRes;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return vec4(0);return textureLod(tSign,uv,0.);}
float signA(vec2 s){return signAt(s).a;}
float protAt(vec2 s){vec2 uv=s/uRes;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return 0.;return texture(tProt,uv).r;}
void main(){
  vec2 p=vec2(gl_FragCoord.x*uPS,uRes.y-gl_FragCoord.y*uPS);
  vec2 c0=uRes*.5; vec2 s=c0+(p-c0)/uZoom+uShift;
  float ps=uWScale; // 壁の写真 1px の大きさ(画面 px)
  // ---- 壁
  vec3 w0=wallRaw(s);
  vec3 wal=lin(recol(w0));
  if(uRecolor>1.5){ // 白壁のよごれ(縦の雨だれ・ほこり)
    float st=fbm(vec2(s.x*.045,s.y*.004)+uSeed)*.7+fbm(vec2(s.x*.2,s.y*.02))*.3;wal*=1.-.30*smoothstep(.45,.8,st);
    float dirt=fbm(s*.006+9.);wal=mix(wal,wal*vec3(.78,.72,.62),smoothstep(.5,.85,dirt)*.5);}
  // 凹凸: 明るさの勾配を法線に
  float e=2.2*ps;
  float l1=wallL(s+vec2(e,0.),1.),l2=wallL(s-vec2(e,0.),1.),l3=wallL(s+vec2(0.,e),1.),l4=wallL(s-vec2(0.,e),1.);
  float k=uMode<.5?3.2:3.8; // 平らな塗り壁より板壁は溝がはっきり
  vec3 nW=normalize(vec3(-(l1-l2)*k,-(l3-l4)*k,1.));
  // ---- 看板の層
  vec4 sg=signAt(s);float sa=sg.a;
  float pr=protAt(s);
  vec3 sAlb=lin(sg.rgb);
  vec3 nS=vec3(0.,0.,1.);vec2 rimG=vec2(0.);
  float hgt=uP.x;
  if(uMode<.5){ // 板: 縁が立ち上がる(縁の勾配から法線)
    float r=3.;float ax=signA(s+vec2(r,0.))-signA(s-vec2(r,0.)),ay=signA(s+vec2(0.,r))-signA(s-vec2(0.,r));
    float r2=7.;float bx=signA(s+vec2(r2,0.))-signA(s-vec2(r2,0.)),by=signA(s+vec2(0.,r2))-signA(s-vec2(0.,r2));
    float r3=14.;float cx3=signA(s+vec2(r3,0.))-signA(s-vec2(r3,0.)),cy3=signA(s+vec2(0.,r3))-signA(s-vec2(0.,r3));
    rimG=vec2(ax*.9+bx*.6+cx3*.4,ay*.9+by*.6+cy3*.4);
    nS=normalize(vec3(-(ax*.9+bx*.5+cx3*.3),-(ay*.9+by*.5+cy3*.3),.9));
    nS=normalize(nS+vec3(nW.xy*.0,0.));
    // 板の細かい面のむら(うねり・塗りのつや)
    float und=fbm(s*.02+uSeed)-.5;nS=normalize(nS+vec3(und*.05,fbm(s*.021+5.)*.05-.025,0.));
  } else {
    // 壁に直接ペンキ: 壁の凹凸がそのまま出る。塗りのはげ(板の目の溝・節・縁から)
    float lo=wallL(s,3.),hi=wallL(s,0.);float grain=hi/max(lo,.02);
    float cm=fbm(s*.035+uSeed*2.)*.55+fbm(s*.18)*.45;
    float chip=smoothstep(.60,.74,cm+(1.-clamp(hi*2.4,0.,1.))*.22)*uP.z*(1.-.9*pr);
    float edge=1.-smoothstep(.0,.9,sa)*0.;
    sa=sa*(1.-chip);
    sAlb*=mix(1.,clamp(grain,.5,1.6),.55*(1.-.98*pr));
    sAlb=mix(sAlb,wal*vec3(1.1,1.05,1.),.10*(1.-pr));       // 下地の色がうっすら透ける
    sAlb*=.88+.24*fbm(s*.05+3.)*(1.-.5*pr);                    // 塗りのむら
    nS=normalize(mix(nW,vec3(0.,0.,1.),.985*pr+.0*(1.-pr)));
  }
  // ---- 光
  vec3 L=normalize(uL);
  float sun1=bigShadow(s,uSh1,1.7),sun2=bigShadow(s,uSh2,4.1);
  float sunVis=sun1*sun2;
  // 看板の落ち影(板だけ)。光と反対へ hgt px ずれ、ふちはぼける
  float csh=0.,cshN=0.;
  if(uMode<.5){
    vec2 off=-L.xy/L.z*hgt;float rad=hgt*.55+2.;
    for(int i=0;i<12;i++){float a=float(i)*2.39996,q=sqrt((float(i)+.5)/12.);csh+=signA(s+off*(.4+.6*q)*1.+vec2(cos(a),sin(a))*q*rad);}
    csh/=12.;
    // 壁に付いたすぐそばの濃い影(板の厚みぶん)
    vec2 off2=-L.xy/L.z*hgt*.16;
    for(int i=0;i<8;i++){float a=float(i)*2.39996,q=sqrt((float(i)+.5)/8.);cshN+=signA(s+off2+vec2(cos(a),sin(a))*q*3.);}
    cshN/=8.;
  }
  float ndlW=max(dot(nW,L),0.)/L.z,ndlS=max(dot(nS,L),0.)/L.z;
  float visW=sunVis*(1.-.80*csh)*(1.-.55*cshN);
  vec3 sunC=uSunCol,skyC=uSkyCol;
  float ao=1.-.45*max(csh,cshN)*(1.-sa);
  // 壁(看板の下)
  vec3 colW=wal*(sunC*ndlW*visW+skyC*ao*(.85+.3*nW.z));
  // 看板
  float aoS=1.-.20*smoothstep(.0,1.,1.-sa);
  float sunVisS=mix(sunVis,1.-(1.-sunVis)*.35,pr);   // 壁の影は写真・文字の上では薄く
  vec3 colS=sAlb*(sunC*ndlS*sunVisS+skyC*(.9));
  if(uMode<.5){ // 板のつや(ごく弱い空の映り込み)・縁のハイライト
    vec3 H=normalize(L+vec3(0.,0.,1.));float sp=pow(max(dot(nS,H),0.),40.)*.12*sunVis;colS+=vec3(sp)*sunC*.5*(1.-pr);
    // 板のふちの厚み: 日の当たる側の縁は明るく、反対側は暗い
    vec2 Ln=normalize(L.xy);float lit=clamp(dot(-rimG,Ln)*1.6,0.,1.),dk=clamp(dot(rimG,Ln)*1.6,0.,1.);
    colS=colS*(1.-.55*dk)+sunC*sAlb*.55*lit*sunVis;
  }
  vec3 col=mix(colW,colS,clamp(sa,0.,1.));
  // 大きな明るさのむら(日の当たりかた)
  col*=.92+.16*fbm(s*.0016+uSeed);
  col*=uTint;
  // 写真・文字の部分: 少し暗めにして色を保つ(白く飛んで肌色が薄くならないように)
  { float lp=dot(col,vec3(.3,.59,.11)); col=mix(vec3(lp),col,1.+.22*pr); col*=1.-.12*pr*sa; }
  // ---- 現像
  col*=uExposure;
  col=clamp((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14),0.,1.);
  col=pow(col,vec3(1./2.2));
  float vg=length((gl_FragCoord.xy*uPS/uRes-.5)*vec2(1.1,1.));col*=1.-.20*vg*vg*1.5;
  col=(col-.5)*1.04+.5;
  col+=(h21(gl_FragCoord.xy*1.3+uFrame*7.1)-.5)*.022;
  oc=vec4(clamp(col,0.,1.),1.);
}`;
  const loadImg = (src) => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error("wallscene: 画像が読めない: " + src)); i.src = src; });
  async function create(cv, opt) {
    const [W, H] = opt.res || [1920, 1080]; cv.width = W; cv.height = H;
    const gl = cv.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("wallscene: WebGL2 が使えない");
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("wallscene: " + gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("wallscene: " + gl.getProgramInfoLog(p));
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const mk = (img, wrap, mip) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (aniso && mip) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
    const wimg = await loadImg(opt.wall);
    const tWall = mk(wimg, gl.REPEAT, true), tSign = mk(opt.signs, gl.CLAMP_TO_EDGE, false), tProt = mk(opt.prot, gl.CLAMP_TO_EDGE, false);
    [tWall, tSign, tProt].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    const L = opt.look || {};
    const U = (n) => gl.getUniformLocation(p, n);
    const set1 = (n, v) => gl.uniform1f(U(n), v), set2 = (n, v) => gl.uniform2f(U(n), v[0], v[1]), set3 = (n, v) => gl.uniform3f(U(n), v[0], v[1], v[2]), set4 = (n, v) => gl.uniform4f(U(n), v[0], v[1], v[2], v[3]);
    gl.uniform1i(U("tWall"), 0); gl.uniform1i(U("tSign"), 1); gl.uniform1i(U("tProt"), 2);
    gl.viewport(0, 0, W, H);
    function draw(st) {
      gl.useProgram(p);
      const t = st.t, f = st.frame ?? Math.round(t * 30);
      set2("uRes", [1920, 1080]); set1("uPS", 1920 / W); set2("uWTex", [wimg.width, wimg.height]); set2("uWOff", L.wOff || [0.5, 0.5]); set1("uWScale", L.wScale || 1.4);
      set1("uZoom", st.zoom ?? 1); set2("uShift", st.shift || [0, 0]); set1("uT", t); set1("uFrame", f); set1("uMode", opt.mode === "paint" ? 1 : 0); set1("uRecolor", L.recolor || 0); set1("uSeed", L.seed || 3);
      set3("uL", L.sun || [-0.62, -0.5, 0.62]); set3("uSunCol", L.sunCol || [3.4, 3.0, 2.5]); set3("uSkyCol", L.skyCol || [0.55, 0.62, 0.78]); set3("uTint", L.tint || [1, 1, 1]); set1("uExposure", L.exposure || 0.7);
      const a = L.sh1 || [62, 0, 40, 0.5], b = L.sh2 || [20, 1e4, 60, 0], v = L.shV || [0, 0];
      set4("uSh1", [a[0], a[1] + v[0] * t, a[2], a[3]]); set4("uSh2", [b[0], b[1] + v[1] * t, b[2], b[3]]);
      set4("uP", L.p || [22, 1, 0.5, 1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }
    return { draw, canvases: [cv] };
  }
  window.WallScene = { create };
})();
