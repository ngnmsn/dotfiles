// driveplane.js — 本物の写真を「地面の平面」に投影して走らせる(WebGL2)。
// 前から見る道(mode 'front') と 横の窓(mode 'side') の 2 つ。draw(state) は state だけで決まる。
const DrivePlane = (() => {
const VS = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
out vec4 oc;
uniform vec2 uRes; uniform float uPS; uniform float uT, uSeed, uFrame, uShutter;
uniform int uN;
const float PI2=6.2831853; const float PI=3.14159265;
uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
float hf(uint x){ return float(pcg(x))*(1.0/4294967295.0); }
float h21(ivec2 i){ return hf(uint(i.x+40000)*73856093u ^ uint(i.y+40000)*19349663u ^ uint(uSeed*7919.0)); }
float vnoise(vec2 p){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+ivec2(1,0)),f.x), mix(h21(i+ivec2(0,1)),h21(i+ivec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.1,9.3); a*=.5; } return s/0.96875; }
vec3 S(vec3 c){ return pow(c/255.0, vec3(2.2)); }
// 継ぎ目のないタイル: セルごとにずらし・反転して混ぜる(iq の方法。勾配は渡す)
vec4 hash4(ivec2 p){ uint b=pcg(uint(p.x+40000)*1597334677u ^ uint(p.y+40000)*3812015801u ^ 0xA5A5u);
  return vec4(hf(b),hf(b+1u),hf(b+2u),hf(b+3u)); }
vec3 texNT(sampler2D s, vec2 uv, vec2 gx, vec2 gy){
  ivec2 iuv=ivec2(floor(uv)); vec2 f=fract(uv); vec2 b=smoothstep(0.25,0.75,f);
  vec3 r[4];
  for(int k=0;k<4;k++){ ivec2 o=ivec2(k&1,k>>1); vec4 h=hash4(iuv+o); vec2 sg=sign(h.zw-0.5);
    r[k]=textureGrad(s, uv*sg+h.xy, gx*sg, gy*sg).rgb; }
  return mix(mix(r[0],r[1],b.x), mix(r[2],r[3],b.x), b.y);
}
`;

const FRONT = COMMON + `
uniform float uV, uH, uF, uLat, uK, uSun, uZ, uLine, uBush, uSky, uShk, uDusk;
uniform float uFlip, uOff; // 写真の遠景(山と雲)を左右反転(1)・横へずらす(px)。同じ写真の場面が並んで同じに見えないように
uniform vec2 uVP, uSrcVP, uPhotoSize;
uniform sampler2D uPhoto, uAsph, uGrav, uDirt;
const float SL=3.2;
const vec2 LD=vec2(-0.8,0.6);   // 光が進む向き(道の座標 X,Z)。後ろ右から前左へ
struct Sp{ float x,z,rx,hh,typ,sd; };
float R(uint b,uint n){ return hf(b*(2u*n+1u)+n*2654435769u); }
const int NK=7;
Sp getSp(int i,int k){
  uint b=pcg(uint(i+70000)*2654435761u ^ uint(k+1)*40503u ^ uint(uSeed*131.0));
  float side=R(b,0u)<0.5?-1.:1.; float dist=4.7+38.0*pow(R(b,1u),2.4);
  Sp s; s.x=side*dist; s.z=(float(i)+R(b,2u))*SL; s.sd=R(b,7u)*100.;
  float dens=mix(1.0,0.7,dist/43.); float pres=R(b,3u)<dens?1.:0.;
  float tr=R(b,4u); s.typ=tr<0.42?0.:(tr<0.64?1.:2.);
  float sz=pow(R(b,5u),1.7);
  if(s.typ<0.5){ s.rx=0.3+0.85*sz; s.hh=min(1.25, s.rx*(0.85+0.6*R(b,6u))+0.12); }
  else if(s.typ<1.5){ s.rx=0.3+0.7*sz; s.hh=min(1.1, s.rx*(0.8+0.5*R(b,6u))+0.1); }
  else { s.rx=0.22+0.45*sz; s.hh=0.25+0.4*R(b,6u); }
  s.rx*=pres; return s; }
vec4 spriteCol(Sp s,float xr,float yh,float Zb){
  vec2 uv=vec2((xr-s.x)/s.rx, yh/s.hh);
  float rs1=fract(s.sd*0.137), rs2=fract(s.sd*0.311), rs3=fract(s.sd*0.577);
  uv.x-=(rs1-0.5)*0.9*uv.y;                                  // 傾き
  uv.x*=1.0+(rs2-0.5)*0.5*uv.y;                              // 上で広がる・すぼまる
  if(abs(uv.x)>1.45||uv.y<0.||uv.y>1.3) return vec4(0.);
  float v=uv.y;
  vec2 sc=vec2(s.rx,s.hh);
  float n1=fbm(uv*sc*vec2(3.0,3.0)+s.sd);
  float n2=fbm(uv*sc*vec2(11.,11.)+s.sd*2.1);
  float n3=vnoise(uv*sc*vec2(34.,34.)+s.sd*3.3);
  float cov,leaf;
  if(s.typ<1.5){
    float w=(0.32+0.68*smoothstep(0.0,0.55,v))*(1.-0.35*smoothstep(0.75,1.1,v));
    float e=abs(uv.x)/w; float top=smoothstep(1.05,0.75,v);
    float lobes=sin(uv.x*(2.4+rs2*3.5)+s.sd)*(0.16+0.16*rs3)+sin(uv.x*(6.+rs1*5.)+v*3.+s.sd*2.)*0.08;   // 数個のふくらみ(1本ごとに違う)
    float env=(1.-e*e)+ (n1-0.5)*1.5 + (n2-0.5)*0.7 + lobes*smoothstep(0.1,0.6,v);
    cov=smoothstep(0.0,0.09,env)*top;
    leaf=smoothstep(0.34,0.60,n2*0.5+n3*0.6+ (1.-v)*0.05);
    cov*=mix(0.12,1.0,leaf);
    if(cov<0.02) return vec4(0.);
    // 下の枝・幹のすきま
    cov*=mix(0.55,1.0,smoothstep(0.0,0.22,v));
  } else {
    float w=0.25+0.75*smoothstep(0.0,0.7,1.-v*0.9);
    float e=abs(uv.x)/(w*1.1);
    float blade=fbm(vec2(uv.x*sc.x*30.+n1*3.,uv.y*sc.y*2.)+s.sd);
    cov=smoothstep(0.0,0.2,(1.-e*e)*0.9+(n1-0.5)*0.5)*smoothstep(1.0,0.5,v+(blade-.5)*0.6);
    cov*=smoothstep(0.30,0.55,blade+0.25*(1.-v));
    if(cov<0.02) return vec4(0.);
  }
  vec3 base;
  if(s.typ<0.5) base=mix(mix(S(vec3(50,62,26)),S(vec3(98,100,46)),n2), mix(S(vec3(92,84,44)),S(vec3(128,108,58)),n2), smoothstep(0.55,0.9,rs3));
  else if(s.typ<1.5) base=mix(mix(S(vec3(88,92,64)),S(vec3(132,130,92)),n2), mix(S(vec3(110,98,66)),S(vec3(150,128,84)),n2), smoothstep(0.4,0.9,rs1));
  else base=mix(S(vec3(138,118,84)),S(vec3(190,168,124)),n2);
  vec2 e2=vec2(uv.x,(v-0.5)/0.6);
  vec3 nr=normalize(vec3(e2.x*0.85, e2.y*0.45+0.35, 0.65));
  float sh=0.30+0.95*max(dot(nr,normalize(vec3(0.55,0.5,0.7))),0.);
  sh*=mix(0.30,1.0,smoothstep(0.0,0.6,v))*(0.6+0.8*n2)*(0.55+0.7*leaf*(s.typ<1.5?1.:0.5)+0.2*n3);
  vec3 c=base*sh*uSun;
  return vec4(c, cov*(1.-smoothstep(110.,150.,Zb)));
}
float shadowAt(vec2 g){
  int iz=int(floor(g.y/SL)); float sh=0.; vec2 ld=normalize(LD);
  for(int di=-1;di<=1;di++){ for(int k=0;k<NK;k++){ Sp s=getSp(iz+di,k); if(s.rx<=0.) continue;
    vec2 dd=g-vec2(s.x,s.z); if(abs(dd.x)>s.hh*2.6+s.rx||abs(dd.y)>s.hh*2.6+s.rx) continue;
    float L=s.hh*2.3; float tau=dot(dd,ld); float pp=dot(dd,vec2(-ld.y,ld.x));
    float w=s.rx*(1.-0.45*clamp(tau/L,0.,1.))*(s.typ<1.5?1.:0.8);
    float m=smoothstep(w,w*0.55,abs(pp)+0.15*w*(fbm(dd*4.)-.5)*2.)*smoothstep(-s.rx*0.3,s.rx*0.2,tau)*smoothstep(L,L*0.7,tau);
    float ao=smoothstep(s.rx*1.3,s.rx*0.35,length(dd))*0.55;
    sh=max(sh,max(m*0.85,ao)); } }
  return sh; }

vec3 photoAt(vec2 q, vec2 pv, float H, float lat, float tt){
  float dypx=q.y-pv.y; float shift=dypx>0.? lat*dypx/H:0.;
  float shim=1.3*sin(q.x*0.021+tt*3.1)*sin(q.x*0.0073-tt*1.7+1.)*exp(-abs(dypx)/30.);
  vec2 src=uSrcVP+(vec2(q.x+shift, q.y+shim)-pv)*uK;
  if(uFlip>.5) src.x=2.*uSrcVP.x-src.x; src.x+=uOff;
  return texture(uPhoto, clamp(src/uPhotoSize, vec2(0.001), vec2(0.999))).rgb; }

vec3 asphaltCol(float Xr,float Zw,vec2 gx,vec2 gy,float dyv){
  vec2 uv=vec2(Xr,Zw);
  vec3 t1=texNT(uAsph, uv/2.2, gx/2.2, gy/2.2);
  vec3 t2=texNT(uAsph, uv/0.43+7.3, gx/0.43, gy/0.43);
  vec3 m=textureLod(uAsph,vec2(.5),11.).rgb+1e-4;
  vec3 det=pow(clamp((t1/m)*0.55+(t2/m)*0.45, 0.2, 3.0), vec3(1.15));
  vec3 base=S(vec3(63,57,52));
  float tone=0.8+0.45*fbm(uv*vec2(0.5,0.12)+3.)+0.15*(fbm(uv*vec2(2.,0.5))-.5);
  // 車輪の通るところ(磨かれて少し暗い・粒が減る)
  float wp=0.; for(int k=0;k<4;k++){ float cx=(k==0?-2.6:k==1?-0.9:k==2?0.9:2.6); wp=max(wp,smoothstep(0.38,0.1,abs(Xr-cx))); }
  tone*=1.-0.16*wp;
  float oil=smoothstep(0.55,0.8,fbm(vec2((Xr-1.75)*5.,Zw*0.35)+9.))*smoothstep(0.5,0.1,abs(Xr-1.75))*0.35;
  tone*=1.-oil;
  vec3 c=base*det*tone;
  c+=S(vec3(120,116,110))*pow(clamp(t2/m-1.5,0.,2.),vec3(2.))*0.5*smoothstep(0.05,0.0,dyv-0.05);
  // 横方向の継ぎ目(タールのヘビひび)と中央の縦の継ぎ目
  float tar=0.;
  for(int ci=0;ci<2;ci++){ float CL=ci==0?6.1:9.7; float cell=floor(Zw/CL+float(ci)*0.37); float h0=hf(uint(cell+9000.+float(ci)*500.)), h1=hf(uint(cell+3000.+float(ci)*700.)), h2=hf(uint(cell+6000.+float(ci)*900.));
    float zc=cell*CL+h0*(CL-0.8)+0.4-float(ci)*0.37*CL;
    float zo=zc+(0.35+0.5*h2)*Xr*(h1<0.5?1.:-1.)+0.22*sin(Xr*(1.3+2.*h2)+cell)+0.10*sin(Xr*5.1+cell*2.);
    float wd=0.02+0.04*h2; float on=step(ci==0?0.55:0.72,h1)*smoothstep(0.0,0.35,abs(Xr+3.2-6.4*h0))*(0.25+0.45*h2);
    tar=max(tar,smoothstep(wd,0.0,abs(Zw-zo))*on); }
  float lj=smoothstep(0.07,0.0,abs(Xr-0.22))*0.4+smoothstep(0.06,0.0,abs(Xr+0.22))*0.25;
  c*=1.-clamp(tar+lj,0.,0.8);
  return c; }

// 夕暮れ: 空は上が濃い藍・地平が橙。山と地面は暗く赤みを帯びる(写真の明るさのむらは残す)
vec3 duskPhoto(vec3 c, float yTop){
  float l=dot(c,vec3(0.3,0.59,0.11)); float sk=clamp((c.b-c.r)*5.+0.15,0.,1.);
  vec3 sky=mix(vec3(1.05,0.40,0.17),vec3(0.05,0.06,0.20),pow(clamp(yTop,0.,1.),0.55));
  vec3 skyc=sky*(0.55+0.75*clamp(l*1.4,0.,1.2))*0.6;
  vec3 grd=c*vec3(0.30,0.20,0.19);
  return mix(grd,skyc,sk); }
vec3 scene(vec2 p, float tt, vec2 jit){
  float camZ=uZ+uV*(tt-uT);
  float H=uH+uShk*(0.008*sin(PI2*2.1*tt+1.3)+0.004*sin(PI2*5.3*tt+0.4)+0.0025*sin(PI2*11.7*tt+2.2));
  float pitchPx=uShk*(1.8*sin(PI2*2.3*tt+0.7)+1.1*sin(PI2*6.1*tt+2.9)+0.5*sin(PI2*13.3*tt+0.2));
  float yawPx=uShk*(2.0*sin(PI2*0.7*tt+0.3)+0.8*sin(PI2*3.1*tt+1.9));
  float roll=uShk*(0.0012*sin(PI2*1.1*tt+0.5)+0.0006*sin(PI2*4.3*tt+1.1));
  float lat=uLat+uShk*(0.10*sin(PI2*0.27*tt+0.9)+0.04*sin(PI2*0.71*tt+2.0));
  vec2 pv=uVP+vec2(yawPx,pitchPx);
  vec2 c0=uRes*0.5; vec2 d0=p+jit-c0; float cr=cos(roll),sr=sin(roll);
  vec2 q=c0+vec2(cr*d0.x-sr*d0.y, sr*d0.x+cr*d0.y);
  float dxr=(q.x-pv.x)/uF, dyv=(q.y-pv.y)/uF;
  vec3 bd=photoAt(q,pv,H,lat,tt);
  if(uDusk>0.){ vec3 dk=duskPhoto(bd,(pv.y-q.y)/max(pv.y,1.)); bd=mix(bd,dk,uDusk); }
  if(dyv<=0.0005) return bd;
  float Z=H/dyv; float Xr=lat+dxr*Z; float Zw=camZ+Z;
  float dypx=q.y-pv.y;
  float wb=smoothstep(4.,15.,dypx);
  vec3 col=bd;
  if(wb>0.0){
    float dZ=Z*Z/(H*uF); vec2 gx=vec2(Z/uF,0.)*0.7, gy=vec2(dxr*dZ,dZ)*0.7;
    float edge=3.64+0.02*(vnoise(vec2(Zw*1.7,3.))-0.5)*2.;
    float aX=abs(Xr);
    vec3 g;
    vec3 asp=asphaltCol(Xr,Zw,gx,gy,dyv);
    // 路肩の砂利と荒れ地
    vec2 uvg=vec2(Xr,Zw);
    vec3 tg=texNT(uGrav, uvg/2.6, gx/2.6, gy/2.6)/(textureLod(uGrav,vec2(.5),11.).rgb+1e-4);
    vec3 tg2=texNT(uGrav, uvg/0.5+3.1, gx/0.5, gy/0.5)/(textureLod(uGrav,vec2(.5),11.).rgb+1e-4);
    vec3 grav=S(Xr>0.?vec3(158,143,128):vec3(140,128,114))*pow(clamp(tg*0.6+tg2*0.4,0.25,2.5),vec3(1.1))*(0.9+0.2*fbm(uvg*vec2(0.6,0.3)));
    vec3 td=texNT(uDirt, uvg/3.4+1.7, gx/3.4, gy/3.4)/(textureLod(uDirt,vec2(.5),11.).rgb+1e-4);
    vec3 dirt=S(vec3(142,122,90))*pow(clamp(td,0.3,2.2),vec3(0.9))*(0.8+0.5*fbm(uvg*vec2(0.25,0.15)+11.));
    // 路肩の端(舗装の縁)と荒れ地
    float toDirt=smoothstep(6.0,12.0,aX+3.0*(fbm(uvg*0.3)-0.5));
    vec3 side=mix(grav,dirt,toDirt);
    // 荒れ地の低い草木のおおい(遠いほど多い)
    float cvDen=clamp(0.12+0.95*smoothstep(8.,70.,Z),0.,0.95)*smoothstep(4.2,8.,aX);
    float cvN=fbm(uvg*vec2(0.9,0.9)+2.)*0.6+fbm(uvg*vec2(3.5,3.5))*0.5+vnoise(uvg*vec2(14.,14.))*0.3;
    float cv=smoothstep(0.62-cvDen*0.45,0.78-cvDen*0.45,cvN);
    vec3 cvC=mix(mix(S(vec3(74,76,36)),S(vec3(128,112,60)),fbm(uvg*vec2(2.,2.)+7.)),S(vec3(104,92,46)),smoothstep(30.,110.,Z));
    side=mix(side,cvC*(0.7+0.5*vnoise(uvg*30.)),cv*0.9);
    float isRoad=1.-smoothstep(edge-0.03,edge+0.03,aX);
    g=mix(side,asp,isRoad);
    // 舗装の縁の砂だまり
    g=mix(g,grav*0.95,smoothstep(edge-0.35,edge,aX)*isRoad*0.35*fbm(uvg*vec2(3.,1.)));
    // 白線 外側線
    float fx=gx.x*1.2, fz=gy.y*1.2;
    float wl=1.-smoothstep(0.065-fx,0.065+fx,abs(aX-3.52));
    // 黄色い破線(40ft 周期: 3.05m の線 + 9.14m のすき間)
    float P=12.19, Ld=3.05; float pz=mod(Zw+0.9,P);
    float dd=pz<Ld?min(pz,Ld-pz):-min(pz-Ld,P-pz);
    float along=clamp(0.5+dd/max(fz,1e-3),0.,1.);
    float yl=(1.-smoothstep(0.055-fx,0.055+fx,abs(Xr)))*along;
    if(uLine>.5){ float yw=0.052+0.004*(vnoise(vec2(Zw*0.7,5.))-0.5);
      yl=max(1.-smoothstep(yw-fx,yw+fx,abs(abs(Xr)-0.19)), 0.)*(0.9+0.1*vnoise(vec2(Zw*3.,1.))); }
    float wear=smoothstep(0.18,0.55,fbm(uvg*vec2(5.,2.5)+4.)*0.8+vnoise(uvg*vec2(23.,9.))*0.35)*0.75+0.25;
    float pit=clamp(dot(asp/(S(vec3(63,57,52))+1e-4),vec3(0.33)),0.3,1.4);
    float paintGrain=smoothstep(0.35,0.95,pit+0.25*(fbm(uvg*40.)-0.5));
    vec3 white=S(vec3(222,222,214))*(0.8+0.2*fbm(uvg*8.));
    vec3 yellow=S(vec3(232,186,70))*(0.85+0.2*fbm(uvg*9.+5.));
    g=mix(g,white,wl*wear*paintGrain*isRoad*0.95);
    g=mix(g,yellow,yl*wear*paintGrain*0.95);
    // 影
    float shd=shadowAt(vec2(Xr,Zw));
    g*=mix(1.,0.42,shd)*uSun*mix(vec3(1.),vec3(0.34,0.24,0.24),uDusk); // 影は暗く(空の色で少し青く)
    g=mix(g,g*vec3(0.85,0.92,1.1),shd*0.5);
    // 路面の空の映り込み(遠いほど白っぽい)
    vec3 sky=S(vec3(190,204,218));
    float fr=0.46*pow(1.-clamp(dyv*8.0,0.,1.),4.0)+0.015;
    float rough=mix(1.,0.35,clamp(wl+yl,0.,1.));
    g=mix(g,sky,fr*rough*mix(0.05,1.,isRoad));
    // 茂み(正面を向いた板)
    float Zend=min(Z,150.);
    vec4 acc=vec4(0.); float Tr=1.;
    int i0=int(floor((camZ+2.5)/SL)); int i1=int(floor((camZ+Zend)/SL));
    vec3 haze=S(vec3(176,186,196));
    for(int ii=0;ii<56;ii++){ if(uBush<.5) break; int i=i0+ii; if(i>i1) break;
      for(int k=0;k<NK;k++){ Sp s=getSp(i,k); if(s.rx<=0.) continue;
        float Zb=s.z-camZ; if(Zb<2.5||Zb>Zend) continue;
        float xr=lat+dxr*Zb; if(abs(xr-s.x)>s.rx*1.25) continue;
        float yh=H-dyv*Zb; if(yh<0.||yh>s.hh*1.2) continue;
        vec4 sc=spriteCol(s,xr,yh,Zb);
        if(sc.a>0.){ vec3 cc=mix(sc.rgb,mix(haze*0.8,vec3(0.23,0.085,0.06),uDusk),smoothstep(60.,170.,Zb)*0.4); cc*=mix(vec3(1.),vec3(0.17,0.115,0.12),uDusk);
          acc.rgb+=Tr*sc.a*cc; Tr*=1.-sc.a; } }
      if(Tr<0.04) break; }
    col=mix(bd,g,wb);
    col=acc.rgb+Tr*col;
  }
  return col;
}

void main(){
  vec2 p=gl_FragCoord.xy*uPS; p.y=uRes.y-p.y; // 左上原点(論理 1920×1080 の座標)
  vec3 sum=vec3(0.);
  for(int j=0;j<64;j++){ if(j>=uN) break;
    float s=(float(j)+hf(uint(j)*9781u+uint(uFrame)*6271u+uint(p.x)*31u+uint(p.y)*17701u))/float(uN);
    vec2 jit=fract(vec2(0.7548777,0.5698403)*float(j)+vec2(hf(uint(p.x)*7u+uint(p.y)*13u+3u),hf(uint(p.x)*5u+uint(p.y)*11u+9u)))-0.5;
    sum+=scene(p,uT+(s-0.5)*uShutter,jit); }
  vec3 c=sum/float(uN);
  vec2 rr=(gl_FragCoord.xy*uPS/uRes-0.5); c*=1.-0.22*dot(rr,rr)*1.6;
  c=pow(max(c,0.),vec3(1./2.2));
  c+=(hf(uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uFrame)*26699u)-0.5)*0.016;
  oc=vec4(c,1.);
}`;


const GROUND = COMMON + `
uniform float uHc, uTh, uF, uV, uKind, uSunK;
uniform float uSunR, uEdge, uTexS;
uniform vec3 uL, uTint, uSunCol, uAmb;
uniform sampler2D uTexA, uTexB;
// 地面: 車に付けたカメラが横下を見下ろす。X = 進む向き(画面の右)・Y = 車から離れる向き・Z = 上
vec2 gmap(vec2 p){
  vec2 d=(p-uRes*0.5)/uF; float u=d.x, v=-d.y; float st=sin(uTh), ct=cos(uTh);
  float den=max(st-ct*v,0.02); float t=uHc/den; return vec2(t*u, t*(ct+v*st)); }
// --- 車(影を落とすものだけ)。箱・楕円体との交差 ---
bool boxHit(vec3 o, vec3 d, vec3 lo, vec3 hi){
  vec3 inv=1./d; vec3 t0=(lo-o)*inv, t1=(hi-o)*inv; vec3 tn=min(t0,t1), tf=max(t0,t1);
  float a=max(max(tn.x,tn.y),tn.z), b=min(min(tf.x,tf.y),tf.z); return b>max(a,0.); }
bool ellHit(vec3 o, vec3 d, vec3 c, vec3 r){
  vec3 oc=(o-c)/r, dd=d/r; float A=dot(dd,dd), B=dot(oc,dd), C=dot(oc,oc)-1.; float D=B*B-A*C; if(D<0.) return false;
  float t=(-B-sqrt(D))/A, t2=(-B+sqrt(D))/A; return t2>0.; }
bool carHit(vec3 o, vec3 d){
  if(boxHit(o,d,vec3(-2.45,-1.95,0.28),vec3(2.45,-0.15,0.78))) return true;          // 車体の下半分
  if(boxHit(o,d,vec3(-2.45,-1.92,0.78),vec3(-1.45,-0.18,0.96))) return true;         // トランク
  if(boxHit(o,d,vec3(1.15,-1.92,0.78),vec3(2.40,-0.18,0.92))) return true;           // ボンネット
  if(boxHit(o,d,vec3(-1.1,-1.95,0.78),vec3(1.1,-0.15,1.0))) return true;             // ドアの上(幌をたたんだ車)
  if(boxHit(o,d,vec3(1.04,-1.80,1.0),vec3(1.20,-0.30,1.40))) return true;            // フロントガラスの枠
  if(boxHit(o,d,vec3(-0.65,-1.05,0.95),vec3(-0.45,-0.30,1.30))) return true;         // シートの背(手前)
  if(boxHit(o,d,vec3(-0.65,-1.80,0.95),vec3(-0.45,-1.10,1.30))) return true;         // シートの背(奥)
  if(ellHit(o,d,vec3(-0.30,-0.66,1.12),vec3(0.17,0.24,0.30))) return true;           // 肩(手前)
  if(ellHit(o,d,vec3(-0.30,-1.44,1.12),vec3(0.17,0.24,0.30))) return true;           // 肩(奥)
  if(ellHit(o,d,vec3(-0.28,-0.66,1.43),vec3(0.115,0.115,0.135))) return true;        // 頭(手前)
  if(ellHit(o,d,vec3(-0.28,-1.44,1.43),vec3(0.115,0.115,0.135))) return true;        // 頭(奥)
  return false; }
float carShadow(vec2 g, vec2 pix){
  // 太陽の円盤の中を 16 点で調べる(遠い影ほど縁がぼける)
  vec3 w=normalize(uL); vec3 a=normalize(cross(w,vec3(0.,0.,1.))), b=cross(w,a);
  float ang=hf(uint(pix.x)*1973u+uint(pix.y)*9277u+uint(uFrame)*26699u)*PI2; float sum=0.;
  for(int i=0;i<16;i++){ float r=sqrt((float(i)+0.5)/16.)*uSunR, th=float(i)*2.39996+ang;
    vec3 dir=normalize(w+(a*cos(th)+b*sin(th))*r); sum+=carHit(vec3(g,0.003),dir)?1.:0.; }
  return sum/16.; }
vec3 asph(vec2 uv, vec2 gx, vec2 gy){
  vec3 t1=texNT(uTexA, uv/uTexS, gx/uTexS, gy/uTexS), t2=texNT(uTexA, uv/(uTexS*0.21)+7.3, gx/(uTexS*0.21), gy/(uTexS*0.21));
  vec3 m=textureLod(uTexA,vec2(.5),11.).rgb+1e-4;
  return clamp((t1/m)*0.55+(t2/m)*0.45,0.2,3.0); }
vec3 groundCol(vec2 gw, vec2 gx, vec2 gy){
  // gw: 世界の座標(X は走った分を足したもの)
  vec3 tA=texNT(uTexA, gw/uTexS, gx/uTexS, gy/uTexS);
  vec3 mA=textureLod(uTexA,vec2(.5),11.).rgb+1e-4;
  vec3 tB=texNT(uTexB, gw/(uTexS*0.8)+3.1, gx/(uTexS*0.8), gy/(uTexS*0.8));
  vec3 mB=textureLod(uTexB,vec2(.5),11.).rgb+1e-4;
  float lo=fbm(gw*vec2(0.35,0.5)+3.), mid=fbm(gw*2.1+9.);
  if(uKind<0.5){ // 乾いた土: 主の土に砂利の斑
    vec3 base=S(vec3(148,124,92))*pow(clamp(tA/mA,0.25,2.4),vec3(0.95));
    vec3 gr=S(vec3(150,136,116))*pow(clamp(tB/mB,0.25,2.4),vec3(1.0));
    float m=smoothstep(0.45,0.62,lo*0.6+mid*0.5); return mix(base*(0.82+0.4*lo),gr,m*0.55); }
  if(uKind<1.5){ // 路肩: 舗装(Y が小さい側)→ 砂利。縁は欠けて不ぞろい
    float edge=uEdge+0.28*(fbm(vec2(gw.x*0.9,2.))-0.5)+0.10*(fbm(vec2(gw.x*5.,7.))-0.5);
    vec3 as=S(vec3(66,60,56))*pow(asph(gw,gx,gy),vec3(1.1))*(0.8+0.4*lo);
    vec3 gr=S(vec3(156,142,124))*pow(clamp(tB/mB,0.25,2.4),vec3(1.0))*(0.85+0.3*lo);
    float roadMask=1.-smoothstep(edge-0.03,edge+0.05,gw.y);
    float lw=1.-smoothstep(0.045,0.075,abs(gw.y-(edge-0.38)));                       // 白い外側線(かすれる)
    float wear=smoothstep(0.30,0.62,fbm(gw*vec2(6.,3.))*0.8+vnoise(gw*22.)*0.4);
    vec3 c=mix(gr,as,roadMask);
    c=mix(c,S(vec3(214,212,202)),lw*wear*roadMask*0.9);
    c=mix(c,gr*0.9,smoothstep(edge-0.5,edge,gw.y)*roadMask*0.45*fbm(gw*vec2(3.,1.))); // 縁の砂だまり
    return c; }
  // 草: 主の草の写真に、枯れ草の斑と、ところどころの低い茂み
  vec3 base=S(vec3(120,118,60))*pow(clamp(tA/mA,0.3,2.2),vec3(1.0));
  float dry=smoothstep(0.40,0.70,lo*0.7+mid*0.35);
  vec3 c=mix(base*vec3(0.92,1.05,0.8),base*vec3(1.25,1.08,0.7),dry);
  float tuft=smoothstep(0.62,0.78,fbm(gw*vec2(1.5,1.5)+13.)*0.6+vnoise(gw*9.)*0.5);
  return mix(c,c*vec3(0.55,0.62,0.4),tuft*0.55); }
vec3 sceneG(vec2 p, float tt, float shd){
  vec2 g0=gmap(p), g1=gmap(p+vec2(1.,0.)), g2=gmap(p+vec2(0.,1.));
  vec2 gx=g1-g0, gy=g2-g0;
  vec2 gw=vec2(g0.x+uV*tt, g0.y);
  vec3 alb=groundCol(gw,gx,gy);
  vec3 L=normalize(uL);
  float lit=(1.-shd)*L.z;
  vec3 c=alb*(uSunCol*lit*uSunK+uAmb);
  return c; }
void main(){
  vec2 p=gl_FragCoord.xy*uPS; p.y=uRes.y-p.y;
  vec2 g=gmap(p);
  float shd=carShadow(g, gl_FragCoord.xy);
  vec3 sum=vec3(0.);
  for(int j=0;j<64;j++){ if(j>=uN) break;
    float s=(float(j)+hf(uint(j)*9781u+uint(uFrame)*6271u+uint(p.x)*31u+uint(p.y)*17701u))/float(uN);
    sum+=sceneG(p,uT+(s-0.5)*uShutter,shd); }
  vec3 c=sum/float(uN)*uTint;
  vec2 rr=(gl_FragCoord.xy*uPS/uRes-0.5); c*=1.-0.20*dot(rr,rr)*1.6;
  c=pow(max(c,0.),vec3(1./2.2));
  c+=(hf(uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uFrame)*26699u)-0.5)*0.018;
  oc=vec4(c,1.);
}`;

function compile(gl,src,type){ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error('shader: '+gl.getShaderInfoLog(s)); return s; }
function loadImg(src){ return new Promise((ok,ng)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>ng(new Error('img '+src)); i.src=src; }); }

async function create(canvas, cfg){
  const W=cfg.res?cfg.res[0]:1920, Hh=cfg.res?cfg.res[1]:1080;
  canvas.width=W; canvas.height=Hh;
  const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true,antialias:false,alpha:!!cfg.alpha});
  if(!gl) throw new Error('no webgl2');
  const ext=gl.getExtension('EXT_texture_filter_anisotropic');
  const prog=gl.createProgram();
  gl.attachShader(prog,compile(gl,VS,gl.VERTEX_SHADER));
  gl.attachShader(prog,compile(gl,cfg.mode==='side'?SIDE:(cfg.mode==='ground'?GROUND:FRONT),gl.FRAGMENT_SHADER));
  gl.bindAttribLocation(prog,0,'a'); gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw new Error('link: '+gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const vb=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,vb);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const texs={}; let unit=0; const sizes={};
  for(const [name,src] of Object.entries(cfg.tex)){
    const img=await loadImg(src); const t=gl.createTexture(); gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.generateMipmap(gl.TEXTURE_2D);
    const rep=!(cfg.clamp||[]).includes(name); const mir=(cfg.mirror||[]).includes(name);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,mir?gl.MIRRORED_REPEAT:(rep?gl.REPEAT:gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,rep?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    if(ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,16);
    gl.uniform1i(gl.getUniformLocation(prog,'u'+name),unit); sizes[name]=[img.width,img.height]; texs[name]=t; unit++;
  }
  const U=n=>gl.getUniformLocation(prog,n);
  gl.viewport(0,0,W,Hh);
  return { sizes, draw(st){
    gl.useProgram(prog);
    gl.uniform2f(U('uRes'),1920,1080); gl.uniform1f(U('uPS'),1920/W);
    for(const [k,v] of Object.entries(st)){ const l=U(k); if(l===null) continue;
      if(k==='uN') gl.uniform1i(l,v); else if(Array.isArray(v)) (v.length===2?gl.uniform2f(l,...v):gl.uniform3f(l,...v)); else gl.uniform1f(l,v); }
    gl.drawArrays(gl.TRIANGLES,0,3);
  }};
}

const SIDE = COMMON + `
uniform sampler2D uPhoto;
uniform float uMode, uVel, uHor, uF, uH, uK, uSrcHor, uSrcCx, uSeam, uSeamTo, uSun;
uniform vec2 uPhotoSize, uShake;
uniform float uRoll, uFgSpeed, uFgPx, uPxk, uWinFrame, uFgH, uFenceOff, uNoFence; uniform vec3 uTint; // uFenceOff: 杭の位置のずらし / uNoFence=1: 杭なし(場面ごとに杭の並びを変える)

vec3 grab(float sx,float sy,float kx,float ky){
  return textureGrad(uPhoto, vec2(sx,sy)/uPhotoSize, vec2(kx,0.)/uPhotoSize, vec2(0.,ky)/uPhotoSize).rgb; }

// 写真を「地面の平面」として左へ流す。横の窓の外: 近い地面ほど速く、地平は遅い
vec3 bg(vec2 q,float tt){
  float u=uVel*tt; float dyp=q.y-uHor;
  float sh0=u*uF/2500.0;                              // 遠い地平(2.5km)のわずかな流れ
  float kx=uK*0.6;
  if(dyp<=0.0){
    float sy=uSrcHor+dyp*uK;
    vec3 stat=grab(uSrcCx+(q.x-960.)*uK, sy, kx, kx);
    float w=smoothstep(-105.,-55.,dyp);               // 地平の帯だけ流す。空は動かさない
    vec3 mov=grab(uSrcCx+(q.x+sh0-960.)*uK, sy, kx, kx);
    return mix(stat,mov,w);
  }
  float shift=sh0+u*dyp/uH;
  float sx=uSrcCx+(q.x+shift-960.)*uK;
  // 近い所は uSeam〜uSeamTo の間の帯(柵と杭)を飛ばして、手前の花の原へつなぐ
  float syA=uSrcHor+dyp*uSeam;                         // 遠い野原
  float syB=uSrcHor+uSeamTo+(dyp-100.)*uK;             // 手前の花の原
  float w=smoothstep(92.,114.,dyp);
  float ky=uK*(0.6+dyp*0.05);
  vec3 a=grab(sx,syA,kx,uSeam*(0.6+dyp*0.03));
  vec3 b=grab(sx,syB,kx,ky);
  vec3 col=(w<=0.0)?a:mix(a,b,w);
  // 世界に固定した草のむら(近いほど速く左へ流れる。ぼかしの長さより大きいので流れが見える)
  float Zr=uH*uF/dyp; float Xw=(q.x+shift-960.)*uH/dyp;
  float bl=fbm(vec2(Xw*0.22,Zr*0.12))*0.65+fbm(vec2(Xw*0.9+3.,Zr*0.5))*0.35;
  vec3 tint=mix(vec3(0.80,0.84,0.62),vec3(1.22,1.14,0.78),smoothstep(0.30,0.70,bl));
  col*=mix(vec3(1.),tint,smoothstep(8.,40.,dyp));
  return col;
}

vec3 fgCol(vec2 p,float tt,out float al){
  // 手前の大きくぼけた草(ほぼ横にちぎれた帯)と窓枠
  float y=p.y;
  float t8=tt*7.0;
  float hgt=132.+24.*(vnoise(vec2(t8,1.7))-.5)*2.+14.*(vnoise(vec2(t8*3.1,5.3))-.5)*2.;
  float tall=smoothstep(.78,.92,vnoise(vec2(tt*2.3,9.1)))*16.;
  float xs2=(p.x+uFgPx*tt)*0.0035;                    // 手前の草は、近いので速く横へ流れる(uFgPx px/s)
  if(uFgH>0.) hgt=uFgH+(hgt-132.)*0.6;
  // 草の上の縁: 横に流れる低い起伏だけ(斜めの筋は描かない)。縁は大きくぼかして、草の葉先のむらに見せる
  float rag=(fbm(vec2(xs2*9.,3.1))-.5)*46.+(fbm(vec2(xs2*40.,8.7))-.5)*14.;
  float edge=1080.-hgt-tall*vnoise(vec2(xs2*12.,tt*0.7+1.));
  float uu=uVel*tt; float pxk=uPxk>0.?uPxk:268.; float sp=3.2;
  float xs=(p.x-960.)/pxk+uu+uFenceOff; float kq=floor(xs/sp+0.5); float dxm=xs-kq*sp;
  float postTop=874.+14.*(hf(uint(kq+500.))-.5);
  float pa=smoothstep(0.06,0.04,abs(dxm))*smoothstep(postTop-5.,postTop+5.,y)*(1.-uNoFence);
  vec3 pcol=S(vec3(52,42,30))*(0.8+0.5*vnoise(vec2(y*0.05,kq)));
  float a=smoothstep(-46.,38.,y-edge-rag);
  a*=0.86+0.14*fbm(vec2(xs2*30.,2.3));
  // 色は写真の手前の草そのもの。近いので速く横へ流れ、大きくぼける(葉の一本一本は見えない)
  float fx=uSrcCx+(p.x+uFgPx*tt*1.0-960.)*uK*0.9;
  float fy=uSrcHor+uSeamTo+(y-900.)*uK*0.5;
  vec3 gc=grab(fx,fy,uK*5.,uK*3.)*vec3(0.80,0.78,0.62);
  gc=mix(pcol,gc,a); a=a+(1.-a)*pa;   // 杭は草の後ろ(草が杭の根もとを隠す)
  // 窓枠: 上と左右だけ(下は草で隠れる)。暗くぼけた縁
  vec2 c=abs(p-vec2(960.,540.)); vec2 hb=vec2(960.-30.,540.-18.); float r=14.;
  if(p.y>540.) c.y=0.;
  vec2 qd=c-(hb-r); float sd=length(max(qd,0.))+min(max(qd.x,qd.y),0.)-r;
  float fa=smoothstep(-28.,24.,sd)*0.88*uWinFrame;
  vec3 fc=S(vec3(14,14,15));
  al=fa+(1.-fa)*a;
  return (fc*fa+gc*a*(1.-fa))/max(al,1e-3);
}

void main(){
  vec2 p=gl_FragCoord.xy*uPS; p.y=uRes.y-p.y;
  vec2 c0=uRes*0.5;
  if(uMode>0.5){
    vec3 sum=vec3(0.); float asum=0.;
    for(int j=0;j<64;j++){ if(j>=uN) break;
      float s=(float(j)+hf(uint(j)*9781u+uint(uFrame)*6271u+uint(p.x)*31u+uint(p.y)*17701u))/float(uN);
      float al; vec3 c=fgCol(p,uT+(s-0.5)*uShutter,al); sum+=c*al; asum+=al; }
    float al=asum/float(uN); vec3 col=sum/max(asum,1e-3);
    col=pow(max(col,0.),vec3(1./2.2));
    oc=vec4(col*al,al); return; }
  vec3 sum=vec3(0.);
  for(int j=0;j<64;j++){ if(j>=uN) break;
    float s=(float(j)+hf(uint(j)*9781u+uint(uFrame)*6271u+uint(p.x)*31u+uint(p.y)*17701u))/float(uN);
    vec2 jit=fract(vec2(0.7548777,0.5698403)*float(j)+vec2(hf(uint(p.x)*7u+uint(p.y)*13u+3u),hf(uint(p.x)*5u+uint(p.y)*11u+9u)))-0.5;
    float tt=uT+(s-0.5)*uShutter;
    float cr=cos(uRoll),sr=sin(uRoll); vec2 d0=p+jit-c0;
    vec2 q=c0+vec2(cr*d0.x-sr*d0.y, sr*d0.x+cr*d0.y)+uShake;
    float dyq=max(q.y-uHor,0.); q.y+=jit.y*(0.4+dyq*0.05)+ (hf(uint(j)*131u+uint(p.x)*7u+uint(p.y)*29u)-0.5)*dyq*0.16;
    sum+=bg(q,tt); }
  vec3 c=sum/float(uN);
  c*=uSun*uTint;
  vec2 rr=(gl_FragCoord.xy*uPS/uRes-0.5); c*=1.-0.18*dot(rr,rr)*1.6;
  c=pow(max(c,0.),vec3(1./2.2));
  c+=(hf(uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uFrame)*26699u)-0.5)*0.016;
  oc=vec4(c,1.);
}`;
return { create, loadImg };
})();
