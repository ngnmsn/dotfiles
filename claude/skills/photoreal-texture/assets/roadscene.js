/* roadscene.js — 荒野の一本道と道端のビルボードを、レンズと光を追って「撮影」する(WebGL2、HyperFrames 用)
 * 単位は m。x=右 y=奥(道の進む向き) z=上。道の中心線が x=0。
 * draw(state) は state だけで決まる(乱数は seed 付き、時計・通信なし)。依存なし(phototex.js は要らない)。
 * 使い方は references/roadscene.md。 */
(function () {
  "use strict";
  const VS = "#version 300 es\nin vec2 a;out vec2 vUv;void main(){vUv=a*.5+.5;gl_Position=vec4(a,0,1);}";

  /* ---------------------------------------------------------------- 光線追跡 */
  const TRACE = `#version 300 es
precision highp float; precision highp int;
in vec2 vUv; out vec4 o;
uniform sampler2D tSky,tPost,tD0,tN0,tD1,tN1,tD2,tN2,tAs,tAsN,tEmit,tSkyA,tSkyB,tSkyC;
uniform vec4 uCropA,uCropB,uCropC; // 空の高解像度タイル(u0 v0 du dv。du=0 なら無し)
uniform vec3 uFrameCol,uPostCol; // 外枠・支柱の塗りの色(負なら既定)
uniform float uShape,uPostY,uEmitK,uPostTop; // uShape=1: 薄い切り抜きの板(ポスターの alpha=0 の所は板がない) uPostY: 支柱の奥行き uEmitK: 光る電球の強さ
uniform vec2 uPG; // ポスターの光沢(反射の強さ, つや)。負なら既定
uniform vec2 uRes; uniform int uFrom,uCount,uSpp; uniform uint uSeedI;
uniform vec3 uCam,uMove,uTarget; uniform float uFov,uFocus,uAperture,uRoll,uTime;
uniform vec3 uSun,uSunCol,uBounce,uHaze; uniform float uSunSize,uSkyYaw,uSkyGain,uCloud,uCloudAmt,uSkyMax,uSkyView;
uniform vec3 uBC,uBN,uBR; uniform vec2 uBS; uniform vec2 uSeed;
uniform float uWear,uFade,uDust,uAsTile,uTexM; uniform vec3 uPaper;
uniform vec4 uP; // ポスター: x=強さ(印刷の濃さ) y=継ぎ目の段差 z=しわ w=汚れ
uniform vec4 uFlags; // x=通路と手すり(1 あり) y=照明の腕(1 あり) z=支柱(0 鉄 1 木) w=破れ・めくれ(0〜1)
uniform vec4 uSh0,uSh1; // 板に動いて落ちる影。Sh0=電線(角度 位置m 線の間隔m 濃さ) Sh1=雲のふち(角度 位置m ぼかしm 濃さ)
uniform float uAlpha,uShadowK;uniform vec3 uPost; // post.x<0 なら支柱なし(門型の標識) / 低い看板用の支柱: x=半径(0 なら既定 .30) y=基礎の円板と筋かい(1 あり) z=板の端から支柱までの距離(0 なら既定 1.9)
uniform vec4 uSm0,uSm1,uSm2; // 継ぎ目の位置(ポスターの m。使わない所は 99)
uniform vec4 uPR0,uPR1; // 汚れ・日焼けを弱める範囲(ポスターの m: x,y,w,h)。写真の所
uniform vec4 uPH; // 写真の枠(ポスターの m: x,y,w,h)。0 なら写真なし
float photoMaskM(vec2 m){if(uPH.z<=0.)return 0.;vec2 a=abs(m-vec2(uPH.x+uPH.z*.5,uPH.y+uPH.w*.5))-vec2(uPH.z,uPH.w)*.5;return smoothstep(.05,-.02,max(a.x,a.y));}   // 写真の部分(1)とそれ以外(0)
const float PI=3.14159265;
uint st;
float rnd(){st=st*747796405u+2891336453u;uint w=((st>>((st>>28u)+4u))^st)*277803737u;return float((w>>22u)^w)/4294967296.;}
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float h21(vec2 p){uvec2 q=uvec2(ivec2(floor(p))+ivec2(32768));return float(pcg(q.x+pcg(q.y)))/4294967295.;}
vec2 h22(vec2 p){uvec2 q=uvec2(ivec2(floor(p))+ivec2(32768));uint a=pcg(q.x+pcg(q.y));return vec2(float(a)/4294967295.,float(pcg(a))/4294967295.);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float gn(vec2 p){return vn(p)*2.-1.;}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;} // 0..1 中心 .5
float fbm3(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
vec2 disk(vec2 u){float r=sqrt(u.x),a=6.2831853*u.y;return r*vec2(cos(a),sin(a));}
void basis(vec3 n,out vec3 t,out vec3 b){t=normalize(abs(n.z)<.9?cross(vec3(0,0,1),n):cross(vec3(1,0,0),n));b=cross(n,t);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}

/* ---- 空 */
vec3 envRaw(vec3 d,float lod){
  float az=atan(d.x,d.y);vec2 uv=vec2(fract(az/(2.*PI)+uSkyYaw),clamp(.5-asin(clamp(d.z,-1.,1.))/PI,.001,.999));
  return min(textureLod(tSky,uv,lod).rgb*uSkyGain,vec3(uSkyMax));}
vec3 env(vec3 d,float lod){ // 地平より下は照り返しの色
  if(d.z<0.){float k=smoothstep(0.,-.25,d.z);return mix(envRaw(vec3(d.xy,.004),lod),uBounce,k);}
  return envRaw(d,lod);}
float tileW(vec4 c,vec2 uv,out vec2 t){ // タイルの中の位置 t(0..1)と、ふちからの重み
  t=vec2(-1.);if(c.z<=0.)return 0.;
  float tx=fract(uv.x-c.x)/c.z,ty=(uv.y-c.y)/c.w;
  if(tx<0.||tx>1.||ty<0.||ty>1.)return 0.;
  t=vec2(tx,ty);return smoothstep(0.,28.,min(min(tx,1.-tx)*c.z*8192.,min(ty,1.-ty)*c.w*4096.));}
vec3 envView(vec3 d){ // カメラに映る空: HDRI は拡大するとぼやけるので、雲のふちを乱し細部を足す
  float az=atan(d.x,d.y);vec2 uv=vec2(fract(az/(2.*PI)+uSkyYaw),clamp(.5-asin(clamp(d.z,-1.,1.))/PI,.001,.999));
  vec2 f=uv*vec2(1400.,700.);
  vec2 wp=(vec2(fbm3(f),fbm3(f+7.3))-.5)*.0022;
  vec3 c0=textureLod(tSky,uv+wp,0.).rgb;vec2 tt;
  float wA=tileW(uCropA,uv+wp,tt);if(wA>0.)c0=mix(c0,textureLod(tSkyA,tt,0.).rgb,wA);
  float wB=tileW(uCropB,uv+wp,tt);if(wB>0.)c0=mix(c0,textureLod(tSkyB,tt,0.).rgb,wB);
  float wC=tileW(uCropC,uv+wp,tt);if(wC>0.)c0=mix(c0,textureLod(tSkyC,tt,0.).rgb,wC);
  vec3 c=min(c0*uSkyGain,vec3(uSkyMax));
  float lc=dot(c,vec3(.3,.59,.11)),cl=smoothstep(.45,1.3,lc);
  float dt=fbm(uv*vec2(3600.,1800.))-.5;c*=1.+cl*dt*.42;
  float l2=dot(c,vec3(.3,.59,.11));c=mix(vec3(l2),c,1.+1.1*(1.-cl));c=mix(c*vec3(.80,.94,1.22),c,cl);
  return c*uSkyView;}
float ridge(float az){ // 遠くの山の稜線(仰角)
  return .006+.018*fbm3(vec2(az*3.1,2.))+.010*fbm3(vec2(az*9.3,5.))*fbm3(vec2(az*1.3,8.));}

uniform vec4 uRoad; // x=道の半幅 y=レーン中心 z=線のかすれ w=ひび
float covAt(vec2 w){float dE=abs(w.x)-uRoad.x-.1;return smoothstep(1.2,5.,dE)*(.28+.95*smoothstep(.34,.62,fbm3(w*.012+4.)));}
// 高さのある草むら・低木: 格子ごとに1つの楕円体を置き、光線を格子沿いにたどって当てる
bool vegTrace(vec3 ro,vec3 rd,float tmax,int layer,out float th,out vec3 nrm,out vec2 cid){
  float C=layer==0?3.6:1.15,Hm=layer==0?.95:.34,dens=layer==0?.34:.42;
  float t0=0.,t1=tmax;
  if(rd.z<-1e-6){if(ro.z>Hm)t0=(ro.z-Hm)/(-rd.z);t1=min(t1,ro.z/(-rd.z));}
  else if(rd.z>1e-6){if(ro.z>Hm)return false;t1=min(t1,(Hm-ro.z)/rd.z);}
  else if(ro.z>Hm)return false;
  if(t0>=t1)return false;
  vec2 p=ro.xy+rd.xy*t0;vec2 cell=floor(p/C);
  vec2 sg=vec2(rd.x>=0.?1.:-1.,rd.y>=0.?1.:-1.);
  vec2 inv=vec2(abs(rd.x)>1e-7?1./abs(rd.x):1e9,abs(rd.y)>1e-7?1./abs(rd.y):1e9);
  vec2 nxt=(cell+step(vec2(0),sg))*C;
  vec2 tN=vec2((nxt.x-ro.x)*(abs(rd.x)>1e-7?1./rd.x:1e9),(nxt.y-ro.y)*(abs(rd.y)>1e-7?1./rd.y:1e9));
  int maxN=layer==0?90:40;
  for(int i=0;i<90;i++){
    if(i>=maxN)break;
    vec2 cc=(cell+.5)*C;float pr=h21(cell*1.13+float(layer)*17.+uSeed.x);
    if(pr<dens*covAt(cc)*(1./.6)){
      vec2 r2=h22(cell+5.+float(layer)*3.);vec2 ctr2=(cell+.5+(h22(cell+3.)-.5)*.36)*C;
      float rr=layer==0?mix(.38,1.0,r2.x*r2.x*r2.x):mix(.10,.26,r2.x),rz=layer==0?mix(.16,.46,r2.y)*(.5+.6*r2.x):mix(.26,.62,r2.y);
      vec3 rad=vec3(rr,rr,rz);
      for(int it=0;it<2;it++){ // 1回目: 楕円体、2回目: ふくらみを乱した形
        vec3 oc=(ro-vec3(ctr2,0.))/rad,dd=rd/rad;
        float a=dot(dd,dd),b=dot(oc,dd),c=dot(oc,oc)-1.,hh=b*b-a*c;
        if(hh<=0.)break;
        float tt=(-b-sqrt(hh))/a;
        if(tt>=t0-1e-3&&tt<t1&&tt>0.){
          vec3 q=ro+rd*tt;
          vec3 dr=normalize((q-vec3(ctr2,0.))/rad);float ang=atan(dr.y,dr.x);
          if(it==0){float lump=layer==0?.55+.9*fbm3(vec2(ang*1.9+r2.x*30.,dr.z*2.6+r2.y*9.)):(.75+.55*fbm3(vec2(ang*6.+r2.x*30.,r2.y*9.)))*(1.25-.85*clamp(dr.z,0.,1.));rad=vec3(rr,rr,rz)*lump;continue;}
          float fz;
          if(layer==0)fz=.6*fbm3(vec2(ang*7.+r2.y*40.,q.z*7.))+.5*fbm3(q.xy*21.+q.z*17.)-.1+.12*dr.z;
          else fz=.7*(gn(vec2(ang*13.+r2.y*50.,r2.x*9.))*.5+.5)+.5*fbm3(q.xy*30.+q.z*10.)-.2*(1.-dr.z);
          if(q.z>0.&&fz>.42){th=tt;nrm=normalize((q-vec3(ctr2,0.))/(rad*rad));cid=ctr2;return true;}
        }
        break;}
    }
    if(tN.x<tN.y){if(tN.x>t1)break;cell.x+=sg.x;tN.x+=C*inv.x;}else{if(tN.y>t1)break;cell.y+=sg.y;tN.y+=C*inv.y;}
  }
  return false;}
vec3 vegAlb(vec3 p,vec2 cid,int layer){
  float r1=h21(cid*1.37+float(layer)*5.),r2=h21(cid+float(layer)*11.7+3.);
  vec3 sage=vec3(.115,.125,.085),olive=vec3(.10,.10,.055),straw=vec3(.60,.50,.29),dry=vec3(.44,.35,.19);
  vec3 c=layer==0?mix(mix(sage,olive,r1),dry,smoothstep(.5,.9,r2)*.75):mix(straw,dry,r1)*mix(.8,1.15,r2);
  float st=fbm3(vec2(p.x*13.+p.y*7.,p.z*34.+p.y*5.));c*=.55+.9*st;
  float st2=gn(p.xy*60.+p.z*80.);c*=1.+.25*st2;
  return c;}


/* ---- 形 */
float capsule(vec3 ro,vec3 rd,vec3 pa,vec3 pb,float ra){
  vec3 ba=pb-pa,oa=ro-pa;float baba=dot(ba,ba),bard=dot(ba,rd),baoa=dot(ba,oa),rdoa=dot(rd,oa),oaoa=dot(oa,oa);
  float a=baba-bard*bard,b=baba*rdoa-baoa*bard,c=baba*oaoa-baoa*baoa-ra*ra*baba,h=b*b-a*c;
  if(h>=0.){float t=(-b-sqrt(h))/a,y=baoa+t*bard;if(y>0.&&y<baba)return t;
    vec3 oc=(y<=0.)?oa:ro-pb;b=dot(rd,oc);c=dot(oc,oc)-ra*ra;h=b*b-c;if(h>0.)return -b-sqrt(h);}
  return -1.;}
vec3 capN(vec3 p,vec3 pa,vec3 pb){vec3 ba=pb-pa;return normalize(p-(pa+ba*clamp(dot(p-pa,ba)/dot(ba,ba),0.,1.)));}
bool boxHit(vec3 ro,vec3 rd,vec3 lo,vec3 hi,out float tn,out float tf,out int ax){
  rd=vec3(abs(rd.x)<1e-7?1e-7:rd.x,abs(rd.y)<1e-7?1e-7:rd.y,abs(rd.z)<1e-7?1e-7:rd.z);
  vec3 iv=1./rd,a=(lo-ro)*iv,b=(hi-ro)*iv,mn=min(a,b),mx=max(a,b);
  tn=max(max(mn.x,mn.y),mn.z);tf=min(min(mx.x,mx.y),mx.z);ax=(mn.x>=mn.y&&mn.x>=mn.z)?0:(mn.y>=mn.z?1:2);
  return tf>max(tn,0.);}

/* ビルボードの局所座標: x=板の右 y=板の前(道側) z=上。板の中心が原点、ポスター面が y=0 */
vec3 toL(vec3 p){vec3 q=p-uBC;return vec3(dot(q,uBR),dot(q,uBN),q.z);}
vec3 toLd(vec3 d){return vec3(dot(d,uBR),dot(d,uBN),d.z);}
vec3 fromLd(vec3 d){return uBR*d.x+uBN*d.y+vec3(0,0,d.z);}
uniform float uBandU,uFin; // uFin: 看板の仕上げ(ボルト・はげ・へこみ・金具)を使う
#define BAND (uBandU>0.?uBandU:.20)
const float FR=.13,DEP=.40;
// 部品(局所): 支柱 筋かい 照明の腕
const int NCAP=15;
void capDef(int i,out vec3 a,out vec3 b,out float r){
  float px=uBS.x*.5,pz=uBS.y*.5,gz=-uBC.z,pl=px-(uPost.z>0.?uPost.z:1.9);
  if(i<2){float s=i==0?-1.:1.;a=vec3(s*pl,uPostY,gz);b=vec3(s*pl,uPostY,uShape>.5?uPostTop:-pz+.1);r=uPost.x>0.?uPost.x:.30;}
  else if(i==2){a=vec3(-pl,-.62,gz+2.3);b=vec3(pl,-.62,gz+2.3);r=.09;}
  else if(i==3){a=vec3(-pl,-.62,gz+.5);b=vec3(pl,-.62,gz+3.9);r=.06;}
  else if(i==4){a=vec3(pl,-.62,gz+.5);b=vec3(-pl,-.62,gz+3.9);r=.06;}
  else if(i<9){float k=float(i-5)-1.5;float x=k*(uBS.x*.285);a=vec3(x,FR,pz+.02);b=vec3(x,2.25,pz+.5);r=.04;}
  else if(i>12){float s=i==13?-1.:1.;a=vec3(s*pl,-.62,gz);b=vec3(s*pl,-.62,gz+.16);r=.50;}
  else {float k=float(i-9)-1.5;float x=k*(uBS.x*.285);a=vec3(x,2.0,pz+.52);b=vec3(x,2.78,pz+.38);r=.12;}
}
// 電柱と電線(世界座標)。柱 x=uPoleX、y=uPoleY0+uPoleDY*i
uniform vec4 uPole; // x, y0, dy, 本数(0 なら無し)
uniform vec3 uWire; // 高さ(上段) 垂れ 線の太さ

float wires(vec3 ro,vec3 rd,float tmax){
  if(uPole.w<.5)return -1.;
  float best=-1.;
  for(int k=0;k<3;k++){float wx=uPole.x+(k==0?-.95:(k==1?.95:0.)),z0=uWire.x-(k==2?-.75:.0)-(k==2?0.:.25);
    if(abs(rd.x)<1e-5)continue;float t=(wx-ro.x)/rd.x;if(t<=0.||t>=tmax)continue;
    vec3 p=ro+rd*t;float s=fract((p.y-uPole.y)/uPole.z);float zw=z0-uWire.y*4.*s*(1.-s);
    float inSpan=step(uPole.y,p.y)*step(p.y,uPole.y+uPole.z*(uPole.w-1.));
    float slope=abs(uWire.y*4.*(1.-2.*s)/uPole.z);
    if(inSpan>.5&&abs(p.z-zw)<uWire.z*(1.+slope)*.75*(1.+rd.z*0.)){if(best<0.||t<best)best=t;}}
  return best;}
float poles(vec3 ro,vec3 rd,float tmax,out vec3 n){
  float best=-1.;n=vec3(0,0,1);
  if(uPole.w<.5)return -1.;
  for(int i=0;i<4;i++){if(float(i)>=uPole.w)break;vec3 c=vec3(uPole.x,uPole.y+uPole.z*float(i),0.);
    float t=capsule(ro,rd,c,c+vec3(0,0,9.6),.23);if(t>0.&&t<tmax&&(best<0.||t<best)){best=t;n=capN(ro+rd*t,c,c+vec3(0,0,9.6));}
    t=capsule(ro,rd,c+vec3(-1.15,0,8.9),c+vec3(1.15,0,8.9),.085);if(t>0.&&t<tmax&&(best<0.||t<best)){best=t;n=capN(ro+rd*t,c+vec3(-1.15,0,8.9),c+vec3(1.15,0,8.9));}
    t=capsule(ro,rd,c+vec3(-.85,0,8.15),c+vec3(.85,0,8.15),.07);if(t>0.&&t<tmax&&(best<0.||t<best)){best=t;n=capN(ro+rd*t,c+vec3(-.85,0,8.15),c+vec3(.85,0,8.15));}   // 下の横木
    for(int j=0;j<2;j++){float sx=j==0?-.62:.62;t=capsule(ro,rd,c+vec3(sx*1.3,0,7.55),c+vec3(sx*.28,0,8.15),.04);if(t>0.&&t<tmax&&(best<0.||t<best)){best=t;n=capN(ro+rd*t,c+vec3(sx*1.3,0,7.55),c+vec3(sx*.28,0,8.15));}}   // 斜めの腕木
    t=capsule(ro,rd,c+vec3(0,0,9.6),c+vec3(0,0,9.95),.05);if(t>0.&&t<tmax&&(best<0.||t<best)){best=t;n=capN(ro+rd*t,c+vec3(0,0,9.6),c+vec3(0,0,9.95));}}   // 先の細い金具
  return best;}

/* ---- 板の裏の骨組み(uBack>.5): 横桁・縦の補強・筋かい。局所座標 */
uniform float uBack;
bool backHit(vec3 lo,vec3 ld,float tmax,out float tb,out vec3 nb){
  tb=1e9;nb=vec3(0,1,0);if(uBack<.5)return false;
  float px=uBS.x*.5,pz=uBS.y*.5;float tn,tf;int ax;
  for(int i=0;i<3;i++){float zc=(float(i)-1.)*pz*.64;
    if(boxHit(lo,ld,vec3(-px,-DEP-.34,zc-.11),vec3(px,-DEP,zc+.11),tn,tf,ax)&&tn>0.&&tn<min(tb,tmax)){tb=tn;nb=ax==0?vec3(-sign(ld.x),0,0):(ax==1?vec3(0,-sign(ld.y),0):vec3(0,0,-sign(ld.z)));}}
  for(int i=0;i<7;i++){float xc=-px+(float(i)+.5)*(2.*px/7.);
    if(boxHit(lo,ld,vec3(xc-.055,-DEP-.2,-pz),vec3(xc+.055,-DEP,pz),tn,tf,ax)&&tn>0.&&tn<min(tb,tmax)){tb=tn;nb=ax==0?vec3(-sign(ld.x),0,0):(ax==1?vec3(0,-sign(ld.y),0):vec3(0,0,-sign(ld.z)));}}
  for(int i=0;i<2;i++){float s=i==0?1.:-1.;vec3 a=vec3(-s*px*.82,-DEP-.2,-pz*.64),b=vec3(s*px*.5,-DEP-.2,pz*.64);
    float t=capsule(lo,ld,a,b,.045);if(t>0.&&t<min(tb,tmax)){tb=t;nb=capN(lo+ld*t,a,b);}}
  return tb<1e8;}
// 薄い切り抜きの板(uShape=1)。ポスター面(y=0)の、alpha の立っている所だけが板
bool plateHit(vec3 lo,vec3 ld,float tmax,out float t,out vec2 m){
  t=0.;m=vec2(0);if(abs(ld.y)<1e-6)return false;t=-lo.y/ld.y;if(t<=.0005||t>=tmax)return false;
  vec3 q=lo+ld*t;float px=uBS.x*.5,pz=uBS.y*.5;if(abs(q.x)>=px||abs(q.z)>=pz)return false;
  m=vec2(q.x+px,pz-q.z);if(textureLod(tPost,m/uBS,0.).a<.5)return false;return true;}
/* 当たり: id 1=地面 2=ポスター 3=鉄 4=電柱 5=格子(通路) */
struct Hit{float t;int id;vec3 p,n;vec2 m;float a;};
// 遮るものがあるか(影・空の遮蔽用)。skipPoster: ポスター面の点から出るとき
bool blocked(vec3 ro,vec3 rd,float tmax,int self){
  float t;vec3 n;
  if(self!=4){t=poles(ro,rd,tmax,n);if(t>0.)return true;t=wires(ro,rd,tmax);if(t>0.)return true;}
  if((self==1||self==8)&&uAlpha<.5){float th;vec3 vn;vec2 cid;
    if(vegTrace(ro,rd,tmax<9.?tmax:9.,0,th,vn,cid))return true;
    if(vegTrace(ro,rd,tmax<3.?tmax:3.,1,th,vn,cid))return true;}
  vec3 lo=toL(ro),ld=toLd(rd);
  if(dot(ro-uBC,ro-uBC)>1600.&&dot(rd,uBC-ro)<0.)return false;
  float px=uBS.x*.5,pz=uBS.y*.5;
  if(uShape>.5){if(self!=2){float tp;vec2 mp;if(plateHit(lo,ld,tmax,tp,mp))return true;}}
  else{
  if(self!=2&&self!=6){float tn,tf;int ax;if(boxHit(lo,ld,vec3(-px-BAND,-DEP,-pz-BAND),vec3(px+BAND,FR,pz+BAND),tn,tf,ax)&&tn>.002&&tn<tmax)return true;}
  if(self==2){ // ポスター面から出る光: 外枠のふちで遮られる
    if(ld.y>0.){float tt=FR/ld.y;vec3 q=lo+ld*tt;if(tt<tmax&&(abs(q.x)>px||abs(q.z)>pz))return true;}}}
  if(uBack>.5&&self!=2){float tbb;vec3 nbb;if(backHit(lo,ld,tmax,tbb,nbb)&&tbb>.002)return true;}
  for(int i=0;i<NCAP;i++){if(uPost.x<0.&&(i<5||i>12))continue;if(uPost.x>0.&&uPost.y<.5&&(i>12||(i>1&&i<5)))continue;if(self==3&&(i<5||i>12))continue;if(uFlags.y<.5&&i>4&&i<13)continue;vec3 a,b;float r;capDef(i,a,b,r);
    t=capsule(lo,ld,a,b,r);if(t>.002&&t<tmax)return true;}
  return false;}
float cloudMask(vec3 p,vec3 l){
  vec2 c=p.xy+l.xy/l.z*(1900.-p.z);float n=fbm3(c/700.+vec2(uTime*uCloud,uTime*uCloud*.35))+.3*fbm3(c/170.);
  return 1.-uCloudAmt*smoothstep(.50,.62,n);}
float sunVis(vec3 p,vec3 n,int self){
  vec3 t,b;basis(uSun,t,b);vec2 d=disk(vec2(rnd(),rnd()))*uSunSize;vec3 l=normalize(uSun+t*d.x+b*d.y);
  float nl=dot(n,l);if(nl<=0.)return 0.;
  if(blocked(p+n*.01,l,1e4,self))return 0.;
  return nl*cloudMask(p,l);}
vec3 skyLight(vec3 p,vec3 n,int self,float lod){
  vec3 t,b;basis(n,t,b);vec2 c=disk(vec2(rnd(),rnd()));vec3 w=normalize(t*c.x+b*c.y+n*sqrt(max(0.,1.-dot(c,c))));
  if(blocked(p+n*.01,w,60.,self))return uBounce*.8;
  return env(w,lod);}

/* ---- 地面 */
vec3 stoch(sampler2D T,vec2 p,float lod,float k){
  vec3 a=textureLod(T,p,lod).rgb;vec3 b=textureLod(T,rot(p,.9)*.713+vec2(.37,.11),lod-.45).rgb;
  return mix(a,b,smoothstep(.3,.7,fbm3(p*k)));}
void ground(vec3 p,float t,float foot,vec3 rd,out vec3 alb,out vec3 n,out float gloss,out float spec){
  vec2 w=p.xy+uSeed*3.;vec2 W=p.xy;
  float lodT=max(log2(max(foot*uTexM,1e-4)),0.);
  float ax=abs(W.x);
  float edge=uRoad.x+.10*gn(vec2(W.y*.31,3.))+.06*gn(vec2(W.y*1.9,9.));
  float dEdge=ax-edge;
  // 土: 3種を大きなむらで混ぜる
  float zone=fbm3(w*.045),zone2=fbm3(w*.17+9.);
  vec2 su=w/3.3;
  vec3 cD=lin(stoch(tD0,su,lodT,.6)),cG=lin(stoch(tD1,w/2.4,lodT,.6)),cM=lin(stoch(tD2,w/2.0,lodT,.6));
  vec3 nD=textureLod(tN0,su,lodT).xyz*2.-1.,nG=textureLod(tN1,w/2.4,lodT).xyz*2.-1.,nM=textureLod(tN2,w/2.0,lodT).xyz*2.-1.;
  float wG=.30+smoothstep(.40,.62,zone)*.6,wM=smoothstep(.5,.3,zone2)*.55*smoothstep(1.5,.2,dEdge*.3)+smoothstep(3.2,.0,dEdge)*.6;
  vec3 soil=mix(cD,cG,wG);soil=mix(soil,cM,clamp(wM,0.,1.));
  vec3 nn=mix(mix(nD,nG,wG),nM,clamp(wM,0.,1.));
  soil*=vec3(.92,.84,.70)*(.80+.55*fbm3(w*.02)+.25*fbm3(w*.0035));
  float lg=dot(soil,vec3(.3,.59,.11));soil=mix(vec3(lg),soil,.78)*1.0; // 彩度を落とす(乾いた色)
  vec3 nrm=normalize(vec3(nn.xy*2.4,nn.z));
  soil*=1.+.28*gn(w*38.)*smoothstep(25.,2.,t)+.12*gn(w*9.)*smoothstep(80.,5.,t);
  // 草と低木は高さのある形として別に描く(vegTrace)。ここは地面の色だけ
  float cov=covAt(p.xy);float sh=1.;
  vec3 land=soil*mix(1.,.86,cov*.6);

  // 遠くの広いむら: 低木の帯と明るい砂
  float far=smoothstep(8.,120.,t);
  float band=fbm3(w*.0045+vec2(7.,2.));
  land=mix(land,vec3(.24,.23,.12)*(.8+.4*fbm3(w*.9)),far*cov*.22);
  land=mix(land,land*vec3(.74,.78,.60),far*smoothstep(.45,.7,band)*.5);
  land=mix(land,land*vec3(1.18,1.12,1.0),far*smoothstep(.55,.3,fbm3(w*.012+3.))*.5);
  land*=sh*(.9+.2*fbm3(w*.35));
  // 道(アスファルト)
  vec2 au=rot(w,.2)/uAsTile;
  float lodA=max(log2(max(foot*512.*(2.6/uAsTile),1e-4)),0.);
  vec3 aA=lin(stoch(tAs,au,lodA,.5));vec3 aN=textureLod(tAsN,au,lodA).xyz*2.-1.;
  float la=dot(aA,vec3(.3,.59,.11));aA=mix(vec3(la),aA,.7)*vec3(1.06,1.0,.92)*1.6; // 日に焼けた灰色
  float lane=abs(ax-uRoad.y);
  float track=exp(-pow((lane-.85)/.32,2.))+exp(-pow((lane+.85)/.32,2.));          // タイヤの通る筋
  float centre=exp(-pow(lane/.45,2.));
  float rubber=track*(.6+.5*fbm3(vec2(W.x*3.,W.y*.4)));
  aA*=1.-.30*rubber;aA=mix(aA,aA*vec3(1.06,1.05,1.0)*1.25,centre*.35*smoothstep(.3,.7,fbm3(w*.9)));   // 中央は白っぽく
  aA*=.78+.55*fbm3(w*.55);aA*=.85+.35*fbm3(w*.045);
  float oil=smoothstep(.6,.8,fbm3(vec2(W.x*1.3,W.y*.25)+3.))*exp(-lane*lane/.18);aA*=1.-.45*oil;
  aA*=1.-.25*smoothstep(.55,.75,fbm3(w*vec2(.7,.18)+9.));
  // 継ぎ目の補修(横切るタールの線)と補修跡
  float yk=W.y/17.3+.3*h21(vec2(floor(W.y/17.3),5.));
  float seam=smoothstep(.035,.0,abs(fract(yk)-.5)*17.3-.06+.05*gn(vec2(W.x*1.7,floor(yk))));
  float seamOn=step(.45,h21(vec2(floor(yk),7.)));
  aA=mix(aA,aA*.28,seam*seamOn*.85);
  vec2 pg=vec2(ax-1.3,W.y-61.)*vec2(1.,1.);float patch1=smoothstep(.05,.0,max(abs(pg.x)-1.9,abs(pg.y)-4.2)+.12*gn(w*1.7));
  aA=mix(aA,aA*.62,patch1);
  // ひび
  vec2 cg=rot(w,.5)/1.35,cid=floor(cg);float d1=9.,d2=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 q=cid+vec2(i,j);vec2 pt=q+h22(q);float dd=length(cg-pt);if(dd<d1){d2=d1;d1=dd;}else if(dd<d2)d2=dd;}
  float ck=smoothstep(.06+foot*.5,.0,(d2-d1)*1.35)*smoothstep(.44,.58,fbm3(w*.21+5.))*uRoad.w*smoothstep(260.,20.,t);
  float lx=ax-(uRoad.y+.35+.5*gn(vec2(W.y*.11,2.)));float lcr=smoothstep(.035+foot*.5,.0,abs(lx))*smoothstep(.3,.6,fbm3(vec2(W.y*.05,4.)));
  aA=mix(aA,aA*.32,max(ck*.8,lcr*.55));
  // 塗装: 中央の黄色い2本線と外側の白線。かすれは下地の粒と広いむらで決める
  float lum=dot(lin(textureLod(tAs,au,lodA).rgb),vec3(.33));
  float chipN=fbm3(w*vec2(9.,2.5))*.6+fbm3(w*vec2(45.,15.))*.5+.6*lum*3.;
  float chip=smoothstep(.55+.12*uRoad.z,.95,chipN*(1.+uRoad.z*.3)+.25*fbm3(w*.08)*uRoad.z);
  float fw=foot*.7+.004;
  float yl=smoothstep(.052+fw,.052-fw,abs(ax-.17))*(1.-chip*.8);
  float wl=smoothstep(.062+fw,.062-fw,abs(ax-(uRoad.x-.35)))*(1.-chip*1.0)*step(.3,fbm3(vec2(W.y*.12,3.))+.35);
  vec3 yel=vec3(.56,.40,.07),wht=vec3(.55,.55,.52);
  vec3 road=aA;road=mix(road,yel*(.75+.5*lum*3.),yl);road=mix(road,wht*(.8+.4*lum*3.),wl);
  vec3 rn=normalize(vec3(aN.xy*1.2,aN.z));
  // 道の縁: 砂が舞い込む
  float edgeDust=smoothstep(.35,-.05,dEdge)*smoothstep(-.9,.0,dEdge)*(.5+.5*fbm3(w*.9));
  float onRoad=smoothstep(.04+foot,-.04-foot,dEdge);
  float dustBleed=smoothstep(.0,-.7,dEdge)*(.45+.55*fbm3(vec2(W.x*.8,W.y*.6+3.)))*smoothstep(-.7,-.1,dEdge);
  road=mix(road,soil*1.15,dustBleed*.55*uDust+edgeDust*.2);
  alb=mix(land,road,onRoad);n=normalize(mix(nrm,rn,onRoad));
  gloss=mix(.03,mix(.06,.11,rubber*.4),onRoad)*(1.+yl*1.2);
  spec=mix(.02,.04,onRoad);
}

/* ---- ポスター(紙に印刷されたもの) */
float seamX(int i,float y){float f=float(i);float x=i<5?uSm0[i-1]:(i<9?uSm1[i-5]:uSm2[i-9]);
  return x>90.?99.:x+.004*sin(y*3.3+f*2.1)+.003*(y/uBS.y-.5)*(h21(vec2(f,9.))-.5)*4.;}
vec3 underLayer(vec2 m,float seed){ // 破れた下から見える古いポスター
  float b=fbm3(m*vec2(.9,1.3)+seed);vec3 c=mix(vec3(.58,.68,.74),vec3(.83,.80,.70),smoothstep(.35,.6,b));
  c=mix(c,vec3(.55,.18,.14),smoothstep(.62,.7,fbm3(m*.6+seed+4.))*.6);
  c*=.7+.3*fbm3(m*5.);c=mix(c,vec3(.26,.26,.28),smoothstep(.48,.53,fbm3(m*vec2(3.,6.)+seed+9.))*.35);return c;}
float paperH(vec2 m){ // 紙の起伏(しわ・泡・繊維)
  return uP.z*(.020*gn(m*vec2(1.7,.5))+.005*gn(m*vec2(4.7,1.6))+.0012*gn(m*vec2(11.,11.))+.00012*gn(m*90.)+.00005*gn(m*260.));}
void poster(vec2 m,float foot,out vec3 alb,out vec3 pn,out float spec,out float edgeAO){
  float W=uBS.x,H=uBS.y;
  int id=0;float dmin=9.,dsg=0.;
  for(int i=1;i<12;i++){float d=m.x-seamX(i,m.y);if(d>0.)id=i;if(abs(d)<abs(dmin)){dmin=d;}}
  float fid=float(id);float hs=h21(vec2(fid,31.)),hs2=h21(vec2(fid,57.)),hs3=h21(vec2(fid,83.));
  // 貼り合わせのずれ
  vec2 pq0p=abs(m-vec2(uPR0.x+uPR0.z*.5,uPR0.y+uPR0.w*.5))-vec2(uPR0.z,uPR0.w)*.5,pq1p=abs(m-vec2(uPR1.x+uPR1.z*.5,uPR1.y+uPR1.w*.5))-vec2(uPR1.z,uPR1.w)*.5;
  float protP=max(uPR0.z>0.?smoothstep(.30,.0,max(pq0p.x,pq0p.y)):0.,uPR1.z>0.?smoothstep(.30,.0,max(pq1p.x,pq1p.y)):0.);
  vec2 off=(vec2(hs,hs2)-.5)*vec2(.030,.024)*uP.y*2.*(1.-protP);
  float skew=(hs3-.5)*.004*uP.y*(1.-protP);
  vec2 mm=m+off+vec2(skew*(m.y-H*.5),0.);
  float lodP=max(log2(max(foot*341.,1e-4)),0.)+.55;
  vec2 pu=mm/vec2(W,H);float rg=.00045*(.5+hs2);
  vec3 pc=lin(vec3(textureLod(tPost,pu+vec2(rg,0.),lodP).r,textureLod(tPost,pu,lodP).g,textureLod(tPost,pu-vec2(rg,rg*.6),lodP).b));   // 版ずれ
  pc=mix(pc,vec3(dot(pc,vec3(.33))),.16*(1.-photoMaskM(m)));   // 写真の色は薄めない
  // 紙への印刷: 白は紙の白、黒はインクの黒
  vec3 pap=uPaper*(.93+.1*hs)*vec3(1.,1.,1.-.05*hs2);
  alb=pap*(.032+.78*pc);
  // 日焼けと色あせ: 上と、ある紙ほど強い。青が先に抜ける
  vec2 pq0=abs(m-vec2(uPR0.x+uPR0.z*.5,uPR0.y+uPR0.w*.5))-vec2(uPR0.z,uPR0.w)*.5,pq1=abs(m-vec2(uPR1.x+uPR1.z*.5,uPR1.y+uPR1.w*.5))-vec2(uPR1.z,uPR1.w)*.5;
  float prot=max(uPR0.z>0.?smoothstep(.25,-.05,max(pq0.x,pq0.y)):0.,uPR1.z>0.?smoothstep(.25,-.05,max(pq1.x,pq1.y)):0.);
  float fade=clamp(uFade*(.35+.9*hs2)*(.7+.6*(1.-m.y/H))*(1.-.72*prot),0.,.9);
  float ll=dot(alb,vec3(.3,.59,.11));
  alb=mix(alb,vec3(ll)*vec3(1.08,.96,.78),fade*.75);alb.b*=1.-.18*fade;
  alb*=.88+.18*hs;alb*=.95+.10*fbm3(m*vec2(5.,5.))+.05*gn(m*70.);
  // しわ・泡
  float e=.01;float h0=paperH(m);vec2 g=vec2(paperH(m+vec2(e,0.))-h0,paperH(m+vec2(0.,e))-h0)/e;
  vec3 bub=vec3(0.);for(int k=0;k<4;k++){vec2 c=vec2(W*(.15+.7*h21(vec2(float(k),3.))),H*(.25+.5*h21(vec2(float(k),4.))));float r=.28+.25*h21(vec2(float(k),5.));vec2 d=m-c;float q=exp(-dot(d,d)/(r*r));g+=-2.*d/(r*r)*q*.012*uP.z;}
  // 継ぎ目: 重なった紙の縁(右の紙が上)
  float ed=exp(-abs(dmin)/.011);float sg=dmin>0.?1.:-1.;
  g.x+=-sg*(.55+.5*hs)*uP.y*ed*(dmin>0.?.6:.0)+.10*uP.y*smoothstep(.05,.0,abs(dmin))*sg;g.y+=.02*sin(m.y*5.+fid)*ed;
  float step_=dmin<0.&&dmin>-.012?1.:0.;alb*=1.-.28*step_*uP.y;                              // 下の紙に落ちる縁のかげ
  float lite=dmin>0.&&dmin<.007?1.:0.;alb*=1.+.07*lite*uP.y;alb=mix(alb,alb*vec3(.80,.76,.68),lite*.3);
  alb=mix(alb,vec3(.50,.45,.38)*ll,smoothstep(.02,.0,abs(dmin))*.18*uP.y); // 縁に溜まったほこり
  pn=normalize(vec3(-g.x*1.0,-g.y*1.0,1.));
  // 汚れ
  float w4=uP.w*(1.-.7*prot);
  float ws=fbm3(m*.62+vec2(hs*20.,3.)+vec2(fid*3.,0.)),wi=smoothstep(.60,.64,ws),wr=smoothstep(.57,.60,ws)*(1.-smoothstep(.60,.66,ws));
  alb=mix(alb,alb*vec3(.86,.78,.64),wi*.5*w4);alb*=1.-.22*wr*w4;               // 雨じみ(ふちが濃い)
  if(id==4&&abs(dmin)<.007)alb=mix(alb,underLayer(m,2.)*.55,.85);               // 継ぎ目のすきま
  float drip=smoothstep(.52,.80,gn(vec2(m.x*7.+hs*30.,m.y*.16))*.5+.5)*exp(-m.y*.55)*(.5+.5*gn(vec2(m.x*40.,m.y*.9)));
  alb*=1.-.30*w4*drip;alb=mix(alb,alb*vec3(.80,.62,.46),w4*drip*.25);
  for(int k=0;k<4;k++){float lx=W*(.5+((float(k)+.5)/4.-.5)*.57*1.0);float dx=(m.x-lx);float s=exp(-dx*dx/.05)*smoothstep(.0,.2,m.y)*exp(-m.y*.45)*(.6+.6*gn(vec2(m.y*2.,float(k))));alb*=1.-.28*w4*s;}
  float xb=m.x;for(int k=0;k<7;k++){float bx=W*(float(k)+.5)/7.+.3*h21(vec2(float(k),2.));float s=exp(-pow((m.x-bx)/.05,2.))*smoothstep(.0,.15,m.y)*exp(-m.y*.9)*(.5+.5*gn(vec2(m.y*3.,float(k)+5.)));alb=mix(alb,alb*vec3(.55,.30,.14),s*.45*w4);}
  float rain=smoothstep(.55,.85,fbm3(vec2(m.x*10.,m.y*.3+m.x*.4)))*.35;alb*=1.-w4*rain*.22;
  float dust=exp(-(H-m.y)/.28)*(.6+.6*gn(m*vec2(3.,9.)))*w4;alb=mix(alb,vec3(.42,.35,.26)*ll+.04,clamp(dust*.45,0.,.6));
  alb*=1.-.14*w4*smoothstep(.55,.8,fbm3(m*vec2(.8,1.2)+4.));
  alb*=.94+.12*fbm3(m*.7);
  // 破れ(下辺)と、めくれた右上の角
  float tear=H-(.20+.34*fbm3(vec2(m.x*1.8,2.)));float inT=step(2.5,m.x)*step(m.x,4.7)*smoothstep(0.,.03,m.y-tear)*uFlags.w;
  float ang=smoothstep(2.5,3.1,m.x)*smoothstep(4.7,4.1,m.x);inT*=ang;
  float tearEdge=smoothstep(.035,.0,abs(m.y-tear)+.0)*step(2.5,m.x)*step(m.x,4.7)*ang*uFlags.w;
  alb=mix(alb,underLayer(m,3.),inT);alb=mix(alb,vec3(.86,.83,.76),tearEdge*.8);alb*=1.-.4*smoothstep(.0,-.06,tear-m.y)*(1.-inT)*0.;
  alb*=1.-.45*inT*smoothstep(.14,.0,m.y-tear)*0.+0.;
  float cdx=(W-m.x)/1.05,cdy=m.y/.62;float cc=cdx+cdy+.06*gn(m*5.);
  float miss=step(cc,.78)*uFlags.w;float flap=step(.78,cc)*step(cc,.95)*uFlags.w;
  alb=mix(alb,underLayer(m,7.)*.85,miss);alb=mix(alb,vec3(.78,.74,.66)*(.94+.06*gn(m*30.)),flap);
  pn=normalize(mix(pn,normalize(vec3(.35,-.25,.9)),flap));
  alb*=1.-.35*smoothstep(.07,.0,cc-.78)*step(.78,cc)*0.;
  alb*=mix(1.,.55,smoothstep(.1,.0,.78-cc)*step(cc,.78)*miss);                                      // 下の紙の縁のかげ
  alb*=1.-.40*smoothstep(.08,.0,cc-.95)*step(.95,cc)*.0;
  alb*=mix(.6,1.,smoothstep(.0,.12,inT>0.?(m.y-tear):1.)+(1.-inT));                               // 破れの縁のかげ
  float md=min(min(m.x,W-m.x),min(m.y,H-m.y));
  edgeAO=1.-.26*exp(-md/.25);
  spec=.045+.03*gn(m*3.);
  { // 写真の部分: 日なたの印刷物として、色(彩度)と明るさを保つ。紙の黄ばみ・光で白く飛ぶのを抑える
    float pk=photoMaskM(m);float lp=dot(alb,vec3(.3,.59,.11));
    alb=mix(vec3(lp),alb,1.+.25*pk);alb*=1.-.10*pk;}
  alb=clamp(alb,0.,.92);
}

float pz0(){return uBS.y*.5;}
/* ---- 外枠の仕上げ: 角のボルト・塗装のはげ・小さなへこみ(局所座標 lp。前面の帯 |x|>px か |z|>pz) */
float boltD(vec3 lp){ // いちばん近いボルトまでの距離(m)。帯の中心線に、ふぞろいな間隔で並べる
  float px=uBS.x*.5,pz=uBS.y*.5,bc=BAND*.5;vec2 q=lp.xz;
  bool horiz=abs(q.y)-pz>abs(q.x)-px; // 上下の帯
  float a=horiz?q.x:q.y,half_=horiz?px:pz,fixd=horiz?sign(q.y)*(pz+bc):sign(q.x)*(px+bc);
  float sp=.86,k=floor((a+half_)/sp+.5);float d=9.;
  for(int j=-1;j<=1;j++){float kk=k+float(j);float c=-half_+kk*sp+(h21(vec2(kk,horiz?3.:5.)+uSeed)-.5)*.12;
    vec2 cp=horiz?vec2(c,fixd):vec2(fixd,c);if(abs(c)<=half_+.01)d=min(d,length(q-cp));}
  return d;}
float dentH(vec2 q){ // へこみ(ごく浅い)。0.55m の格子に 1つあるかないか
  vec2 c=floor(q/.55);float s=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 cc=c+vec2(i,j);vec2 r=h22(cc+uSeed*3.);if(r.x<.42)continue;
    vec2 ctr=(cc+.15+.7*h22(cc+9.))*.55;float rad=.025+.05*r.y;vec2 d=q-ctr;s-=exp(-dot(d,d)/(rad*rad))*(.4+.6*h21(cc+4.))*.020;}
  return s;}
vec3 frameFinish(vec3 c,vec3 lp,out float chipOut){
  float px=uBS.x*.5,pz=uBS.y*.5,bnd=BAND;
  // 縁までの距離(外へ向かって) — 外の縁と、板に接する内の縁
  float dx=abs(lp.x)-px,dz=abs(lp.z)-pz;float din=min(max(dx,dz),bnd); // 内の縁からの距離(帯の中で 0..BAND)
  float dout=bnd-max(dx,dz);dout=clamp(dout,0.,bnd);
  float edge=min(dout,din);
  // 塗装のはげ: 縁と角に集まり、帯の途中にも小さく
  float cn=fbm(lp.xz*vec2(4.5,4.5)+uSeed.x*5.)*.55+fbm3(lp.xz*26.+3.)*.45;
  float en=smoothstep(.018,.0,edge);                                  // 縁のごく近く
  float chip=smoothstep(.66,.74,cn+.20*en+.08*uP.w*(.5+.5*fbm3(lp.xz*.9)));
  chip=min(1.,chip*(.25+.75*en)*(.5+.7*uWear)*1.15);
  float rustM=smoothstep(.40,.72,fbm3(lp.xz*13.+11.));
  vec3 bare=mix(vec3(.30,.31,.31),vec3(.34,.15,.06),rustM);
  c=mix(c,bare*(.6+.8*fbm3(lp.xz*60.)),chip*.9);
  // 縁の塗装は少し明るく擦れる
  c*=1.+.35*smoothstep(.012,.0,edge)*(1.-chip);
  // ボルト
  float d=boltD(lp);
  float head=smoothstep(.034,.028,d);float ring=smoothstep(.058,.034,d)*(1.-head);
  c*=1.-.45*ring;c=mix(c,vec3(.22,.215,.20)*(.8+.5*fbm3(lp.xz*90.)),head);
  c=mix(c,vec3(.30,.13,.05),head*.5*smoothstep(.5,.8,fbm3(lp.xz*20.+d*30.)));
  // ボルトからの錆びだれ(下へ)
  chipOut=chip;return c;}
/* ---- 鉄 */
vec3 steelAlb(vec3 lp,int kind,vec3 p,vec3 nw){
  vec3 c=kind==5?vec3(.19,.20,.20):kind==1?(uFrameCol.x>=0.?uFrameCol:vec3(.13,.15,.14)):kind==2?(uPostCol.x>=0.?uPostCol:vec3(.20,.205,.20)):kind==4?vec3(.045,.05,.055):vec3(.22,.23,.22); // 1 外枠 2 支柱 3 腕
  float n=fbm3(vec2(lp.x*1.1+lp.y*3.,lp.z*.6));c*=.8+.45*n;
  if(kind==1){c*=.62+.7*fbm3(vec2(lp.x*9.+lp.y*5.,lp.z*.35));c=mix(c,c*vec3(.55,.5,.45),smoothstep(.55,.8,fbm3(vec2(lp.x*3.,lp.z*.2)+7.))*.6); // 外枠: 汚れの筋・色むら
    if(uFin>.5&&lp.y>.05){float co;c=frameFinish(c,lp,co);}}
  if(kind==5){c*=.6+.8*fbm3(vec2(lp.x*5.+lp.y*3.,lp.z*.5));float dr=smoothstep(.45,.8,fbm3(vec2(lp.x*14.,lp.z*.25)+lp.y*3.))*smoothstep(-pz0(),pz0(),lp.z);
    c=mix(c,vec3(.32,.15,.07),dr*.55*(.4+.6*uP.w));c=mix(c,c*vec3(1.6,1.5,1.4)+.03,smoothstep(.68,.85,fbm3(lp.xz*3.+8.))*.35);
    float rv=smoothstep(.022,.015,length(vec2(fract(lp.x/.42+.5)-.5,fract(lp.z/.42+.5)-.5)*.42));c=mix(c,c*.5,rv*step(.55,h21(floor(vec2(lp.x/.42+.5,lp.z/.42+.5))+uSeed)));}
  float rust=smoothstep(.55,.78,fbm3(vec2(lp.x*2.2,lp.z*1.3)+lp.y*4.))*uP.w;
  c=mix(c,vec3(.30,.14,.06),rust*.55);
  float ch=smoothstep(.45,.75,fbm3(p.xy*.9+p.z*.4));c=mix(c,c*1.7+.05,ch*.25);
  if(kind==2&&uFlags.z>.5){float an=atan(nw.x,nw.y);float g1=fbm3(vec2(an*7.+lp.x*.3,lp.z*.55)),g2=fbm3(vec2(an*46.,lp.z*.10+3.)),g3=gn(vec2(an*120.,lp.z*.05));
    vec3 w=mix(vec3(.15,.10,.065),vec3(.26,.22,.18),smoothstep(.3,.8,g1)*.8)*(uFin>.5?1.7:1.);w*=.62+.7*g2;w*=.78+.3*smoothstep(.2,.8,fbm3(vec2(an*2.,lp.z*.08)));                  // 木: 灰色に焼けた所と、黒ずんだ所
    float crk=smoothstep(.07,.0,abs(fract(an*2.1+g1*.7+lp.z*.03)-.5)-.34)*smoothstep(.4,.7,g2);w*=1.-.55*crk;w*=.92+.16*g3;
    float bz=smoothstep(.0,2.2,lp.z+uBC.z);w=mix(w*vec3(.55,.5,.45),w,bz);
    float pzz=uBS.y*.5;float bd=smoothstep(.10,.07,abs(lp.z+pzz+.17))+smoothstep(.10,.07,abs(lp.z+pzz+1.0));w=mix(w,vec3(.10,.085,.07)*(.6+.8*g2)+vec3(.12,.05,.02)*smoothstep(.5,.8,g1),bd*.9);
    if(uFin>.5){float rr=uPost.x>0.?uPost.x:.30;float an2=an*rr;
      for(int bi=0;bi<2;bi++){float bz=lp.z+pzz+(bi==0?.17:1.0);
        for(int bj=-1;bj<=1;bj++){float bx=float(bj)*.15+(h21(vec2(float(bj),float(bi))+uSeed)-.5)*.03;vec2 dd=vec2(an2-bx,bz);float d=length(dd);
          w*=1.-.4*smoothstep(.05,.03,d)*(1.-smoothstep(.03,.026,d));w=mix(w,vec3(.20,.19,.18)*(.8+.4*g2),smoothstep(.03,.024,d));
          float dr=smoothstep(.028,.0,abs(an2-bx))*smoothstep(.0,-.5,bz)*step(bz,0.)*(.4+.6*fbm3(vec2(bx*9.,bz*4.+float(bi))));w=mix(w,w*vec3(.5,.34,.25),dr*.55);}}}
    return w;}   // 鉄の帯
  if(kind==2){float an=atan(nw.x,nw.y);float stk=fbm3(vec2(an*5.,lp.z*.22));c*=.70+.7*stk;
    c=mix(c,c*2.0+.04,smoothstep(.62,.8,fbm3(vec2(an*2.,lp.z*.35)+4.))*.5);                // 塗装のはげ・色あせ
    float seamL=smoothstep(.02,.0,abs(an-1.2));c*=1.-.45*seamL;                                   // 縦の溶接線
    float wz=abs(fract(lp.z/3.05)-.5)*3.05;float weld=smoothstep(.07,.02,abs(wz-1.52)); c=mix(c,c*vec3(.55,.5,.45)+.02,weld*.8);
    float bz=smoothstep(.0,2.8,lp.z+uBC.z);c=mix(c*.75+vec3(.07,.045,.02)*(1.-bz),c,bz);
    c=mix(c,vec3(.32,.15,.06),smoothstep(.5,.8,fbm3(vec2(an*3.,lp.z*.8)))*(1.-bz)*.6+weld*.0);}
  return c;}

/* ---- 当たり判定 */
bool scene(vec3 ro,vec3 rd,float tgr,out Hit h){
  h.t=1e9;h.id=0;h.a=0.;h.m=vec2(0);h.n=vec3(0,0,1);h.p=vec3(0);
  float tbest=tgr>0.?tgr:1e9;
  if(tgr>0.){h.t=tgr;h.id=1;h.p=ro+rd*tgr;h.n=vec3(0,0,1);}
  vec3 n;float t;
  if(tgr>0.&&uAlpha<.5){float th;vec3 vn;vec2 cid;
    if(vegTrace(ro,rd,min(tgr,900.),0,th,vn,cid)&&th<h.t){h.t=th;h.id=8;h.p=ro+rd*th;h.n=vn;h.m=cid;h.a=0.;}
    if(tgr<75.&&vegTrace(ro,rd,min(h.t,75.),1,th,vn,cid)&&th<h.t){h.t=th;h.id=8;h.p=ro+rd*th;h.n=vn;h.m=cid;h.a=1.;}}
  t=poles(ro,rd,tbest,n);if(t>0.&&t<h.t){h.t=t;h.id=4;h.p=ro+rd*t;h.n=n;}
  t=wires(ro,rd,h.t);if(t>0.&&t<h.t){h.t=t;h.id=7;h.p=ro+rd*t;h.n=-rd;}
  vec3 lo=toL(ro),ld=toLd(rd);float px=uBS.x*.5,pz=uBS.y*.5;
  bool near=dot(ro-uBC,ro-uBC)<1e9;
  float tn,tf;int ax;
  if(uShape>.5){float tp;vec2 mp;if(ld.y<0.&&plateHit(lo,ld,h.t,tp,mp)){h.t=tp;h.id=2;h.p=ro+rd*tp;h.n=uBN;h.m=mp;}}
  else if(boxHit(lo,ld,vec3(-px-BAND,-DEP,-pz-BAND),vec3(px+BAND,FR,pz+BAND),tn,tf,ax)&&tn>0.&&tn<h.t){
    vec3 q=lo+ld*tn;
    bool front=(ax==1&&ld.y<0.);
    if(front&&abs(q.x)<px&&abs(q.z)<pz){
      float t2=-lo.y/ld.y;vec3 q2=lo+ld*t2;
      if(abs(q2.x)<px&&abs(q2.z)<pz){h.t=t2;h.id=2;h.p=ro+rd*t2;h.n=uBN;h.m=vec2(q2.x+px,pz-q2.z);}
      else{ // 凹みの内側の壁
        vec3 tw=vec3(ld.x>0.?(px-lo.x)/ld.x:(-px-lo.x)/ld.x,0.,ld.z>0.?(pz-lo.z)/ld.z:(-pz-lo.z)/ld.z);
        bool xw=tw.x<tw.z;float tt=xw?tw.x:tw.z;h.t=tt;h.id=3;h.p=ro+rd*tt;h.a=1.;
        vec3 ln=xw?vec3(-sign(ld.x),0,0):vec3(0,0,-sign(ld.z));h.n=fromLd(ln);h.m=vec2(1.,0.);}
    } else {
      h.t=tn;h.id=3;h.p=ro+rd*tn;h.a=1.;vec3 ln=vec3(0);if(ax==0)ln.x=-sign(ld.x);else if(ax==1)ln.y=-sign(ld.y);else ln.z=-sign(ld.z);
      h.n=fromLd(ln);h.m=vec2(0.,0.);}
  }
  {float tbb;vec3 nbb;if(backHit(lo,ld,h.t,tbb,nbb)&&tbb<h.t){h.t=tbb;h.id=3;h.p=ro+rd*tbb;h.n=fromLd(nbb);h.a=5.;}}
  for(int i=0;i<NCAP;i++){if(uPost.x<0.&&(i<5||i>12))continue;if(uPost.x>0.&&uPost.y<.5&&(i>12||(i>1&&i<5)))continue;if(uFlags.y<.5&&i>4&&i<13)continue;vec3 a,b;float r;capDef(i,a,b,r);t=capsule(lo,ld,a,b,r);
    if(t>0.&&t<h.t){h.t=t;h.id=3;h.p=ro+rd*t;h.n=fromLd(capN(lo+ld*t,a,b));h.a=(i<2||i>12)?2.:(i<9?3.:4.);}}
  // 通路: 格子の床と手すり
  float zd=-pz-.62;float yb=1.18;
  if(uFlags.x>.5){
  if(abs(ld.z)>1e-5){float t3=(zd-lo.z)/ld.z;if(t3>0.&&t3<h.t){vec3 q=lo+ld*t3;
      if(abs(q.x)<px-.4&&q.y>-.1&&q.y<yb){float g=step(.35,fract(q.x*8.))*.6+step(.35,fract(q.y*8.))*.4;float edgeb=step(abs(q.y-yb),.05);
        if(g>.5||edgeb>.5){h.t=t3;h.id=3;h.p=ro+rd*t3;h.n=uBN*0.+vec3(0,0,1);h.a=3.;}}}}
  if(abs(ld.y)>1e-5){float t4=(yb-lo.y)/ld.y;if(t4>0.&&t4<h.t){vec3 q=lo+ld*t4;float rz=q.z-zd;
      if(abs(q.x)<px-.4&&rz>0.&&rz<1.05){bool rail=abs(rz-1.)<.03||abs(rz-.5)<.02;bool post=abs(fract(q.x/1.6+.5)-.5)*1.6<.03;
        if(rail||post){h.t=t4;h.id=3;h.p=ro+rd*t4;h.n=fromLd(vec3(0,sign(-ld.y),0));h.a=3.;}}}}
  }
  return h.id!=0;}

float filmY(vec3 c){return dot(c,vec3(.3,.59,.11));}

vec3 shadeSurf(Hit h,vec3 rd,float foot,out float rough){
  rough=.5;vec3 alb=vec3(.3),n=h.n;float spec=.03,gloss=.05,ao=1.;int self=h.id;
  float lodE=2.;
  if(h.id==1){ground(h.p,h.t,foot,rd,alb,n,gloss,spec);
    // 法線マップは地面の座標(x,y,z)に直接当てる
    self=1;}
  else if(h.id==2){vec3 pn;poster(h.m,foot,alb,pn,spec,ao);
    vec3 tb=uBR,tt=uBN;n=normalize(uBR*pn.x+vec3(0,0,1)*pn.y+uBN*pn.z);n=normalize(vec3(n));self=2;gloss=uPG.y>=0.?uPG.y:.02;if(uPG.x>=0.)spec=uPG.x;}
  else if(h.id==3){vec3 lp=toL(h.p);int kind=h.a>4.5?5:(h.a>3.5?4:(h.a>2.5?3:(h.a>1.5?2:1)));alb=steelAlb(lp,h.a>.5&&h.a<1.5?1:kind,h.p,n);spec=.06;gloss=.25;
    if(uFin>.5&&h.a>.5&&h.a<1.5&&lp.y>.05){float e=.004;float h0=dentH(lp.xz),hx=dentH(lp.xz+vec2(e,0.)),hz=dentH(lp.xz+vec2(0.,e));n=normalize(n-fromLd(vec3((hx-h0)/e,0.,(hz-h0)/e))*1.6);}if(uFlags.z>.5&&h.a>1.5&&h.a<2.5){spec=.02;gloss=.05;}self=3;}
  else if(h.id==4){vec3 c=vec3(.050,.040,.032);c*=.7+.6*fbm3(vec2(h.p.z*1.3,atan(h.n.x,h.n.y)*4.));alb=c;spec=.02;gloss=.05;self=4;}   // 電柱は空に黒く浮かぶ影絵
  else if(h.id==8){alb=vegAlb(h.p,h.m,int(h.a));n=normalize(h.n+.45*vec3(gn(h.p.xy*17.+h.p.z*9.),gn(h.p.yx*19.+h.p.z*7.),.0));spec=.02;gloss=.04;self=8;
    float hz=clamp(h.p.z/(h.a<.5?.45:.5),0.,1.);ao=mix(h.a<.5?.18:.5,1.,hz);}
  else if(h.id==7){return vec3(.012,.012,.014);}
  vec3 ng=n;
  // 光
  vec3 sv=uSunCol*sunVis(h.p,n,self);
  if(self==2||self==3){vec3 lq=toL(h.p);
    float d0=lq.x*cos(uSh0.x)+lq.z*sin(uSh0.x)-uSh0.y;float wl=smoothstep(.16,.02,abs(d0))+smoothstep(.16,.02,abs(d0-uSh0.z));
    float d1=lq.x*cos(uSh1.x)+lq.z*sin(uSh1.x)-uSh1.y;float cl=smoothstep(-uSh1.z,uSh1.z,d1);
    float pmk=h.id==2?photoMaskM(h.m):0.;sv*=(1.-uSh0.w*wl*(1.-.7*pmk))*(1.-uSh1.w*cl*(1.-.7*pmk));}   // 動く影は写真の上では薄く
  vec3 sk=skyLight(h.p,n,self,3.)*1.0;
  vec3 L=alb*(sv+sk*ao);
  // 反射
  vec3 r=reflect(rd,n);float fr=spec+(1.-spec)*pow(1.-clamp(dot(n,-rd),0.,1.),5.)*(h.id==1?.55:.5);
  if(h.id==2)fr*=uPG.x>=0.?uPG.x*3.:.2;
  vec3 hv=normalize(uSun-rd);float ndh=max(dot(n,hv),0.);float sp=exp2(mix(4.,10.,1.-gloss*2.));
  float vis=sv.x>0.?1.:0.;
  L+=uSunCol*sv.x/max(uSunCol.x,1e-3)*0.+uSunCol*(vis>.5?1.:0.)*pow(ndh,sp)*gloss*(h.id==2?.35:1.)*(sp+8.)/(8.*PI)*.08*cloudMask(h.p,uSun)*min(1.,sv.x/max(.001,uSunCol.x)*2.);
  vec3 rs=env(normalize(r+(rnd()-.5)*vec3(.2,.2,.1)*(1.-gloss*4.)),3.);
  if(h.id==3||h.id==1)L+=fr*rs*(h.id==3?.6:1.);else if(h.id==2)L+=fr*rs*.5;
  if(h.id==2&&uEmitK>0.){vec3 em=textureLod(tEmit,h.m/uBS,0.).rgb;L+=lin(em)*uEmitK;}
  rough=gloss;return L;}

void main(){
  vec3 fw0=normalize(uTarget-uCam);
  float k=tan(uFov*.5);vec3 acc=vec3(0);float accA=0.;
  uvec2 ip=uvec2(gl_FragCoord.xy);
  float pixA=2.*k/uRes.y;
  for(int s=0;s<uCount;s++){
    int i=uFrom+s;
    st=ip.x*1973u+ip.y*9277u*131u+uint(i)*26699u+uSeedI*104729u;rnd();rnd();
    float sh=rnd();                                                    // シャッターの中の時刻(動きのぶれ)
    vec3 cam=uCam+uMove*(sh-.5),tgt=uTarget+uMove*(sh-.5);
    vec3 fw=normalize(tgt-cam),rt=normalize(cross(fw,vec3(sin(uRoll),0,cos(uRoll)))),up=cross(rt,fw);
    vec2 j=vec2(rnd()+rnd()-1.,rnd()+rnd()-1.)*.85;
    vec2 q=((gl_FragCoord.xy+j)/uRes-.5)*2.;q.x*=uRes.x/uRes.y;
    // 熱のゆらぎ(地平の近くだけ)
    float hz=exp(-abs(q.y+.15)*5.);q.y+=hz*.0014*gn(vec2(q.x*38.+uTime*1.7,q.y*90.-uTime*3.1));q.x+=hz*.0007*gn(vec2(q.x*20.-uTime,q.y*70.));
    vec3 d0=normalize(fw+(q.x*rt+q.y*up)*k);
    vec3 fp=cam+d0*(uFocus/dot(d0,fw));
    vec2 u=vec2((float(i)+rnd())/float(uSpp),rnd()),a=disk(u)*uAperture*.5;
    vec3 ro=cam+rt*a.x+up*a.y,rd=normalize(fp-ro);
    float foot=pixA*.7;
    float tg=rd.z<-1e-5?-ro.z/rd.z:-1.;
    float tgr=(tg>0.&&tg<4000.)?tg:-1.;
    Hit h;vec3 L;float rough;
    float aS=1.;
    if(scene(ro,rd,tgr,h)){
      float t=h.t;
      if(uAlpha>.5&&h.id==1){ // 透明出力: 地面は影だけを受ける(色は 0・濃さが透明度)
        float vis=sunVis(h.p,vec3(0,0,1),1);float un=max(uSun.z*cloudMask(h.p,uSun),1e-3);
        aS=uShadowK*(1.-clamp(vis/un,0.,1.));L=vec3(0);
      } else
      L=shadeSurf(h,rd,foot*t/max(abs(dot(h.n,rd)),.18)*.9,rough);
      float tt=t;float ext=1.-exp(-tt/22000.);
      if(!(uAlpha>.5&&h.id==1)) L=mix(L,env(vec3(normalize(rd.xy),.012),5.)*1.05*uSkyView,ext);
    }else{
      if(uAlpha>.5){L=vec3(0);aS=0.;} else {
      float az=atan(rd.x,rd.y);float rg=ridge(az);
      vec3 hz2=env(vec3(normalize(rd.xy),.012),4.)*.95*uSkyView;
      float rg2=.0035+.55*ridge(az*1.9+4.)+.003*fbm3(vec2(az*40.,1.));
      if(rd.z<rg2){ // 近い方の山
        float d=clamp((rg2-rd.z)/rg2,0.,1.);float lay=fbm3(vec2(az*15.,3.))+.4*fbm3(vec2(az*53.,5.));
        vec3 col=mix(vec3(.36,.33,.30),vec3(.50,.42,.33),smoothstep(.0,.9,d)*.6+lay*.25);
        col*=.8+.4*fbm3(vec2(az*44.,d*7.));L=mix(col*1.15,hz2,.70-.36*d);
      } else if(rd.z<rg){ // 遠い山
        float d=clamp((rg-rd.z)/rg,0.,1.);float lay=fbm3(vec2(az*7.,3.))+.4*fbm3(vec2(az*21.,5.));
        vec3 col=mix(vec3(.34,.38,.48),vec3(.45,.41,.38),smoothstep(.0,.8,d)*.5+lay*.2);
        col*=.85+.3*fbm3(vec2(az*30.,d*5.));L=mix(col*1.2,hz2,.88-.30*d);
      } else L=envView(rd);
      if(rd.z<.0) L=env(vec3(normalize(rd.xy),.004),4.)*uSkyView;
      }
    }
    acc+=min(L,vec3(40.));accA+=aS;}
  o=vec4(acc/float(uSpp),accA/float(uSpp));}`;

  /* ---------------------------------------------------------------- 現像 */
  const POST = `#version 300 es
precision highp float; precision highp int; in vec2 vUv; out vec4 o;
uniform float uAlphaMode; uniform sampler2D tHdr; uniform vec2 uRes; uniform float uExposure,uGrain,uHalo,uVig,uSat,uContrast; uniform uint uSeedI; uniform vec3 uBalance;
float h(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return float(v.z>>8u)/16777216.;}
float tri(vec2 p,uint c){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);uvec2 u=uvec2(i);uint s=uSeedI*3u+c;
  return mix(mix(h(uvec3(u,s)),h(uvec3(u+uvec2(1,0),s)),f.x),mix(h(uvec3(u+uvec2(0,1),s)),h(uvec3(u+1u,s)),f.x),f.y)-.5;}
vec3 blur(float r){vec3 s=vec3(0);float w=0.,l=log2(max(r*uRes.y*.45,1.));
  for(int i=0;i<20;i++){float a=float(i)*2.39996,q=sqrt((float(i)+.5)/20.);float k=exp(-q*q*2.);s+=k*textureLod(tHdr,vUv+vec2(cos(a),sin(a))*q*r*vec2(uRes.y/uRes.x,1.),l).rgb;w+=k;}return s/w;}
vec3 tone(vec3 x){x=max(x,0.);return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 c=vUv-.5;vec3 x;
  x.r=texture(tHdr,.5+c*1.0006).r;x.g=texture(tHdr,vUv).g;x.b=texture(tHdr,.5+c*.9994).b;
  float aa=texture(tHdr,vUv).a; if(uAlphaMode>.5){ x/=max(aa,1e-3); }
  vec3 b1=blur(.012),b2=blur(.07);
  x=mix(x,b1,uHalo*.4)+uHalo*vec3(1.,.7,.5)*max(b2-.8,0.)*.25+uHalo*.012*b2;
  float r=length(c*vec2(uRes.x/uRes.y,1.));x*=mix(1.,1./pow(1.+r*r*.6,2.),uVig);
  x=tone(x*uExposure*uBalance);
  x=pow(x,vec3(1./2.2));
  float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,uSat);
  x=(x-.5)*uContrast+.5;x=x*.97+vec3(.016,.015,.014);
  vec2 g=gl_FragCoord.xy/1.3;float m=tri(g,0u)*.75+tri(g*2.1,1u)*.45;vec3 cg=vec3(tri(g,2u),tri(g,3u),tri(g,4u))*.30;
  x+=(m+cg)*uGrain*(.4+1.3*sqrt(max(l*(1.-l),0.)));
  if(uAlphaMode>.5){ o=vec4(clamp(x,0.,1.)*aa,aa); } else o=vec4(clamp(x,0.,1.),1.);}`;

  /* ---------------------------------------------------------------- 補助 */
  function toHalf(f32) {
    const out = new Uint16Array(f32.length), i32 = new Int32Array(f32.buffer, f32.byteOffset, f32.length);
    for (let i = 0; i < f32.length; i++) {
      const x = i32[i], s = (x >> 16) & 0x8000, e = ((x >> 23) & 0xff) - 112, m = (x >> 13) & 0x3ff;
      out[i] = e <= 0 ? s : e >= 31 ? s | 0x7bff : s | (e << 10) | m;
    }
    return out;
  }
  /* Radiance .hdr(RGBE、RLE 付き)を読む。float32 の RGBA で返す */
  function parseHDR(buf) {
    const u = new Uint8Array(buf); let p = 0;
    const line = () => { let s = ""; while (u[p] !== 10) s += String.fromCharCode(u[p++]); p++; return s; };
    line(); let l; while ((l = line()) !== "") { /* ヘッダ */ }
    const m = line().match(/-Y (\d+) \+X (\d+)/); const H = +m[1], W = +m[2];
    const out = new Float32Array(W * H * 4), sc = new Uint8Array(W * 4);
    for (let y = 0; y < H; y++) {
      if (u[p] === 2 && u[p + 1] === 2 && ((u[p + 2] << 8) | u[p + 3]) === W) {
        p += 4;
        for (let c = 0; c < 4; c++) { let x = 0; while (x < W) { let n = u[p++]; if (n > 128) { n -= 128; const v = u[p++]; while (n--) sc[(x++) * 4 + c] = v; } else { while (n--) sc[(x++) * 4 + c] = u[p++]; } } }
      } else { for (let x = 0; x < W * 4; x++) sc[x] = u[p++]; }
      for (let x = 0; x < W; x++) {
        const e = sc[x * 4 + 3], f = e ? Math.pow(2, e - 136) : 0, o = (y * W + x) * 4;
        out[o] = sc[x * 4] * f; out[o + 1] = sc[x * 4 + 1] * f; out[o + 2] = sc[x * 4 + 2] * f; out[o + 3] = 1;
      }
    }
    return { W, H, data: out };
  }
  const loadImg = (src) => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error("roadscene: 画像が読めない: " + src)); i.src = src; });
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };

  /* ポスターの絵を 2D canvas に印刷する。差し替えるのは poster の中身だけ */
  async function bakePoster(P) {
    const PX = 341, W = Math.round(P.w * PX), H = Math.round(P.h * PX);
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    if (!P.transparent) { g.fillStyle = P.bg || "#efe4cb"; g.fillRect(0, 0, W, H); }
    const m = (v) => v * PX;
    if (P.draw) await P.draw(g, PX, W, H);
    if (P.photo) {
      const ph = P.photo, im = await loadImg(ph.src), [x, y, w, h] = ph.rect, z = ph.zoom || 1, cx = ph.cx ?? .5, cy = ph.cy ?? .5;
      const bd = ph.border ?? .1;
      g.save(); g.shadowColor = "rgba(0,0,0,.0)";
      g.fillStyle = ph.borderColor || "#f7f2e6"; g.fillRect(m(x - bd), m(y - bd), m(w + bd * 2), m(h + bd * 2));
      g.beginPath(); g.rect(m(x), m(y), m(w), m(h)); g.clip();
      const sc = Math.max(m(w) / im.width, m(h) / im.height) * z, dw = im.width * sc, dh = im.height * sc;
      g.drawImage(im, m(x) - (dw - m(w)) * cx, m(y) - (dh - m(h)) * cy, dw, dh); g.restore();
    }
    for (const b of P.blocks || []) {
      await document.fonts.load(`${b.weight || 700} 100px ${b.font}`, b.text);
      if (!document.fonts.check(`${b.weight || 700} 100px ${b.font}`, b.text)) throw new Error("roadscene: フォントが読めない: " + b.font);
      g.save(); g.font = `${b.weight || 700} ${m(b.size)}px ${b.font}`; g.fillStyle = b.color || "#14274e"; g.textAlign = b.align || "left"; g.textBaseline = "alphabetic";
      if (b.tracking) g.letterSpacing = m(b.tracking) + "px";
      const lines = b.text.split("\n");
      lines.forEach((t, i) => g.fillText(t, m(b.x), m(b.y + i * b.size * (b.lineHeight || 1.2))));
      g.restore();
    }
    if (P.after) await P.after(g, PX, W, H);
    return c;
  }

  // 光る部分の絵(電球など)。黒い所は光らない。P.emit(g, PX, W, H) で描く
  async function bakeEmit(P) {
    const PX = 341, W = Math.round(P.w * PX), H = Math.round(P.h * PX);
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    if (P.emit) await P.emit(g, PX, W, H);
    return c;
  }
  // 空の HDRI は 1 回だけ読んで(半精度で持つ)、同じ空を使う板どうしで共有する
  const hdrCache = {};
  function getHdr(url) {
    return hdrCache[url] || (hdrCache[url] = (async () => {
      const hdr = parseHDR(await (await fetch(url)).arrayBuffer());
      let best = 0, bi = 0; const lum = (i) => hdr.data[i * 4] * 0.3 + hdr.data[i * 4 + 1] * 0.59 + hdr.data[i * 4 + 2] * 0.11;
      for (let i = 0; i < hdr.W * hdr.H; i++) { const l = lum(i); if (l > best) { best = l; bi = i; } }
      let sx = 0, sy = 0, sw = 0; const bx = bi % hdr.W, by = (bi / hdr.W) | 0;
      for (let dy = -40; dy <= 40; dy++) for (let dx = -40; dx <= 40; dx++) { const x = (bx + dx + hdr.W) % hdr.W, y = Math.min(hdr.H - 1, Math.max(0, by + dy)), l = lum(y * hdr.W + x); if (l > best * 0.3) { sx += (bx + dx) * l; sy += y * l; sw += l; } }
      // 空が見えない板(alpha)用の小さい版(1/4)。光だけに使うので十分
      const sW = hdr.W >> 2, sH = hdr.H >> 2, sm = new Float32Array(sW * sH * 4);
      for (let y = 0; y < sH; y++) for (let x = 0; x < sW; x++) for (let c = 0; c < 4; c++) { let a = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) a += hdr.data[(((y << 2) + j) * hdr.W + (x << 2) + i) * 4 + c]; sm[(y * sW + x) * 4 + c] = a / 16; }
      return { W: hdr.W, H: hdr.H, half: toHalf(hdr.data), sW, sH, sHalf: toHalf(sm), su: ((sx / sw) / hdr.W + 1) % 1, sunEl: (0.5 - (sy / sw) / hdr.H) * Math.PI };
    })());
  }
  // 空: 光用の全天の小さい版(env)と、映る範囲の高解像度タイル(最大 2つ)を .json の目録から読む(scripts/prep/hdr-tiles.mjs)
  const skyCache = {};
  function getSky(url) {
    return skyCache[url] || (skyCache[url] = (async () => {
      const man = await (await fetch(url)).json();
      const env = parseHDR(await (await fetch(man.env)).arrayBuffer());
      const tiles = [];
      for (const t of man.tiles.slice(0, 3)) { const h = parseHDR(await (await fetch(t.file)).arrayBuffer()); tiles.push({ ...t, W: h.W, H: h.H, half: toHalf(h.data) }); }
      return { man, env: { W: env.W, H: env.H, half: toHalf(env.data) }, tiles, su: man.su, sunEl: man.sunElDeg * Math.PI / 180 };
    })());
  }
  async function create(cv, opt) {
    const [W, H] = opt.res || [1920, 1080], spp = opt.spp || 32, BATCH = opt.batch || 4, seed = opt.seed;
    if (!Number.isInteger(seed)) throw new Error("roadscene: seed は整数の定数で渡す");
    cv.width = W; cv.height = H;
    const gl = cv.getContext("webgl2", { alpha: !!opt.alpha, antialias: false, preserveDrawingBuffer: true });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("roadscene: WebGL2 の浮動小数バッファが使えない");
    gl.getExtension("OES_texture_float_linear");
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    const prog = (fs) => {
      const p = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("roadscene: " + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("roadscene: " + gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const x = gl.getActiveUniform(p, i); u[x.name.replace(/\[0\]$/, "")] = [gl.getUniformLocation(p, x.name), x.type]; }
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
    const mktex = (wrap, setup, mip = true) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); setup(); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (aniso && mip) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return t;
    };
    const T = opt.tex, imgs = await Promise.all([T.dirt, T.dirtN, T.gravel, T.gravelN, T.mud, T.mudN, T.asphalt, T.asphaltN].map(loadImg));
    const texImg = (im) => () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    const [tD0, tN0, tD1, tN1, tD2, tN2, tAs, tAsN] = imgs.map((im) => mktex(gl.REPEAT, texImg(im)));

    /* 空: HDRI。太陽の位置を探して、明るすぎる所は切る(太陽は別に足す) */
    const manifest = /\.json$/.test(opt.sky.hdr);
    const hdr = manifest ? await getSky(opt.sky.hdr) : await getHdr(opt.sky.hdr);
    const su = hdr.su, sunEl = hdr.sunEl;
    const skyMax = opt.sky.max ?? 6;
    const useSmall = !manifest && !!opt.sky.small, skyW = manifest ? hdr.env.W : useSmall ? hdr.sW : hdr.W, skyH = manifest ? hdr.env.H : useSmall ? hdr.sH : hdr.H, skyD = manifest ? hdr.env.half : useSmall ? hdr.sHalf : hdr.half;
    const tSky = mktex(gl.REPEAT, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, skyW, skyH, 0, gl.RGBA, gl.HALF_FLOAT, skyD); });
    gl.bindTexture(gl.TEXTURE_2D, tSky); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // 高解像度タイル(空が見える板だけ。光だけの板(alpha)は env で足りる)
    const tileTex = [], crops = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    if (manifest && !opt.alpha) hdr.tiles.forEach((t, i) => {
      tileTex[i] = mktex(gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, t.W, t.H, 0, gl.RGBA, gl.HALF_FLOAT, t.half), false);
      crops[i] = [t.u0, t.v0, t.du, t.dv];
    });
    const dummy = mktex(gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.HALF_FLOAT, new Uint16Array(4)), false);

    /* ポスター */
    const P = opt.poster, pc = await bakePoster(P);
    const tPost = mktex(gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pc));
    const ec = P.emit ? await bakeEmit(P) : (() => { const c = document.createElement("canvas"); c.width = c.height = 1; c.getContext("2d").fillRect(0, 0, 1, 1); return c; })();
    const tEmit = mktex(gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ec), !!P.emit);

    const tHdr = mktex(gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null));
    const fbH = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbH);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tHdr, 0);
    const trace = prog(TRACE), post = prog(POST);
    const px = new Uint8Array(4);
    // 太陽の向き: 高さは HDRI のとおり。向きは sunAz(度。+y から +x へ)で決め、空をそれに合わせて回す
    const B = opt.board;
    const base = {
      cam: [1.8, 0, 1.35], target: [10, 100, 7], move: [0, 0, 0], fov: 0.36, roll: 0, aperture: 0.016, focus: 80, time: 0, frame: 0,
      sunAz: -95, sunColor: [5.6, 5.0, 4.1], sunSize: 0.02, skyGain: 1, skyView: 1.5, skyDeg: 0, bounce: [0.42, 0.34, 0.24], haze: [0.6, 0.7, 0.85],
      cloud: 0.012, cloudAmt: 0.5, exposure: 0.62, grain: 0.03, halo: 0.12, vignette: 1, saturation: 0.84, contrast: 1.04, balance: [1.02, 1, 0.97],
      wear: 1, fade: 0.3, dust: 1, asphaltTile: 2.6, road: [3.75, 1.8, 1.0, 1.0], paper: [0.90, 0.89, 0.84],
      sh0: [0, 0, 1, 0], sh1: [0, 0, 1, 0], age: 1, flags: [1, 1, 0, 1], poster: [1, 1, 0.3, 1], pole: [-7, 38, 46, 3], wire: [9.2, 0.9, 0.012],
      frameCol: [-1, -1, -1], postCol: [-1, -1, -1], postY: -0.62, postTop: 0, emitK: 0, pg: [-1, -1],
    };
    const sunDir = (az, el) => { const a = az * Math.PI / 180, e = el == null ? sunEl : el * Math.PI / 180, c = Math.cos(e); return [Math.sin(a) * c, Math.cos(a) * c, Math.sin(e)]; };
    const rr = ((seed >>> 0) % 997) / 7;
    const PR = [0, 1].map((i) => (P.protect && P.protect[i]) || [0, 0, 0, 0]);
    const sm = (P.seams || []).slice(0, 11), SM = [0, 1, 2].map((k) => [0, 1, 2, 3].map((j) => (k * 4 + j - (k > 0 ? 0 : 0) < sm.length ? sm[k * 4 + j] : 99)));
    SM[0] = [0, 1, 2, 3].map((j) => (j < sm.length ? sm[j] : 99)); SM[1] = [0, 1, 2, 3].map((j) => (4 + j < sm.length ? sm[4 + j] : 99)); SM[2] = [0, 1, 2, 3].map((j) => (8 + j < sm.length ? sm[8 + j] : 99));

    function draw(state = {}) {
      const s = { ...base, ...(opt.look || {}), ...state }, t = s.time;
      const sd = (seed * 7919 + Math.round(s.frame) * 6151) >>> 0;
      const fw = norm(s.target.map((v, i) => v - s.cam[i]));
      const focus = s.focus ?? s.target.reduce((a, v, i) => a + (v - s.cam[i]) * fw[i], 0);
      const az = s.sunAz, skyYaw = su - (az / 360) + s.skyDeg / 360;
      gl.useProgram(trace.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fbH); gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      [tSky, tPost, tD0, tN0, tD1, tN1, tD2, tN2, tAs, tAsN, tEmit, tileTex[0] || dummy, tileTex[1] || dummy, tileTex[2] || dummy].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
      const bnv = norm([B.normal[0], B.normal[1], 0]), rgt = [-bnv[1], bnv[0], 0]; // 板の右 = 上 × 法線
      trace.set({ tSky: 0, tPost: 1, tD0: 2, tN0: 3, tD1: 4, tN1: 5, tD2: 6, tN2: 7, tAs: 8, tAsN: 9, tEmit: 10, tSkyA: 11, tSkyB: 12, tSkyC: 13,
        uCropA: crops[0], uCropB: crops[1], uCropC: crops[2], uFrameCol: s.frameCol, uPostCol: s.postCol, uShape: opt.shape ? 1 : 0, uPostY: s.postY, uPostTop: s.postTop, uEmitK: s.emitK, uPG: s.pg,
        uRes: [W, H], uSpp: spp, uSeedI: sd, uCam: s.cam, uMove: s.move, uTarget: s.target, uFov: s.fov, uFocus: focus, uAperture: s.aperture, uRoll: s.roll, uTime: t,
        uSun: sunDir(az, s.sunEl), uSunCol: s.sunColor, uBounce: s.bounce, uHaze: s.haze, uSunSize: s.sunSize, uSkyYaw: skyYaw, uSkyGain: s.skyGain, uSkyView: s.skyView, uSkyMax: skyMax, uCloud: s.cloud, uCloudAmt: s.cloudAmt,
        uBC: B.center, uBN: bnv, uBR: rgt, uBS: [P.w, P.h], uSeed: [rr, rr * 0.37],
        uBandU: s.band || 0, uFin: opt.finish ? 1 : 0, uBack: opt.back ? 1 : 0, uPost: s.post || [0, 1, 0], uAlpha: opt.alpha ? 1 : 0, uShadowK: s.shadowK ?? 0.7, uWear: s.wear * s.age, uFade: s.fade * s.age, uFlags: s.flags, uSh0: s.sh0, uSh1: s.sh1, uPH: P.photoRect || [0, 0, 0, 0], uPR0: PR[0], uPR1: PR[1], uSm0: SM[0], uSm1: SM[1], uSm2: SM[2], uDust: s.dust, uAsTile: s.asphaltTile, uTexM: 512 / 3.0, uPaper: s.paper, uP: [s.poster[0], s.poster[1], s.poster[2], s.poster[3] * s.age], uRoad: s.road, uPole: s.pole, uWire: [s.wire[0], s.wire[1], s.wire[2]] });
      for (let i = 0; i < spp; i += BATCH) { trace.set({ uFrom: i, uCount: Math.min(BATCH, spp - i) }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); }
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tHdr); gl.generateMipmap(gl.TEXTURE_2D);
      gl.useProgram(post.p);
      post.set({ uAlphaMode: opt.alpha ? 1 : 0, tHdr: 0, uRes: [W, H], uExposure: s.exposure, uGrain: s.grain, uHalo: s.halo, uVig: s.vignette, uSat: s.saturation, uContrast: s.contrast, uSeedI: sd, uBalance: s.balance });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // 描き終わるまで待つ
    }
    return { draw, sunElevationDeg: sunEl * 180 / Math.PI, su: su * 360 };
  }

  /* 走る車の揺れ(秒 → m と ラジアン)。seed が同じなら同じ揺れ */
  function shake(t, seed = 1, amp = 1) {
    const f = (a, b, c) => Math.sin(t * a + seed * b) * c;
    return { z: amp * (f(7.1, 1.3, .0022) + f(13.7, 2.1, .0011) + f(3.1, 0.7, .0016)), x: amp * (f(2.3, 1.9, .0030) + f(5.9, .4, .0012)),
      pitch: amp * (f(6.3, .9, .00055) + f(11.3, 3.1, .0003)), yaw: amp * (f(2.9, 2.2, .0010) + f(4.7, 1.1, .0005)), roll: amp * (f(3.7, 1.7, .0012) + f(8.9, .3, .0004)) };
  }
  window.RoadScene = { create, shake, loadImg };
})();
