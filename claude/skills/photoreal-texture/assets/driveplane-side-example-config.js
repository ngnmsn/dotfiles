const CFGBG={mode:'side',clamp:[],mirror:['Photo'],tex:{Photo:'assets/plates/p15-far-laramie-sundrops.jpg'}};
function bgState(f,Q){
 const t=f/30;
 return {uT:t,uFrame:f,uSeed:20270117,uShutter:1/90,uN:+Q.get('n')||24,uMode:+Q.get('mode')||0,
  uVel:+Q.get('v')||16.7,uHor:770,uF:2240,uH:1.3,uK:1.9,uSrcHor:1496,uSrcCx:1920,uSeam:1.94,uSeamTo:404,uSun:1.0,
  uPhotoSize:[3840,2560],uShake:[0,0],uRoll:0,uFgSpeed:1};
}
// カット16: 横の窓から看板 A を 2枚追いかける(239f)。看板は別々の 2枚。
const FONT='ZK, sans-serif';
const PEOPLE=[{name:'旅野 みちお',msg:['夜中まで','しゃべろうな'],photo:'assets/photoA.jpg'},{name:'風町 たろう',msg:['いつもの店','で乾杯'],photo:'assets/photoB.jpg'}];
const BW=4.7, BH=4.7;               // 板 1枚(枠こみ)。紙は 4.6 × 4.5 m
const GEO={D:13.0, Hc:1.3, hor:770};  // 看板までの距離・カメラの高さ・地平の行
const PXM=165;                       // 看板の面で 165 px/m(計測で 写真 640×400 以上・名前 60px 以上・一言 72px 以上になる値)
const FPX=PXM*GEO.D;                 // 焦点距離 px
const FOV=2*Math.atan(540/FPX);
const BOARDS=[{cx:-399/PXM,cz:3.257,seed:20270116},{cx:399/PXM,cz:3.007,seed:20270117}];
function mkCfg(i){ const P=PEOPLE[i], B=BOARDS[i];
 return {seed:B.seed,
 tex:{dirt:'assets/tex/dirt_floor_diff.jpg',dirtN:'assets/tex/dirt_floor_nor_gl.jpg',gravel:'assets/tex/sandy_gravel_02_diff.jpg',gravelN:'assets/tex/sandy_gravel_02_nor_gl.jpg',mud:'assets/tex/brown_mud_dry_diff.jpg',mudN:'assets/tex/brown_mud_dry_nor_gl.jpg',asphalt:'assets/tex/asphalt_02_diff.jpg',asphaltN:'assets/tex/asphalt_02_nor_gl.jpg'},
 sky:{hdr:'assets/tex/rural8_4k.hdr'}, alpha:true,
 board:{center:[B.cx,GEO.D,B.cz],normal:[0,-1]},
 poster:{w:BW,h:BH,bg:'#ece1c4',
  protect:[[.15,.2,BW-.3,BH-.4]],
  draw:async(g,PX,W,H)=>{
    const m=v=>v*PX; const im=await RoadScene.loadImg(P.photo);
    g.fillStyle='#f3ead0';g.fillRect(m(.05),m(.1),m(BW-.1),m(BH-.2));
    const px=.35,py=.3,pw=4.0,ph=2.5;           // 写真 4.0 × 2.5 m(= 640×400)
    g.fillStyle='#fbf7ea';g.fillRect(m(px-.08),m(py-.08),m(pw+.16),m(ph+.16));
    g.save();g.beginPath();g.rect(m(px),m(py),m(pw),m(ph));g.clip();
    const sc=Math.max(m(pw)/im.width,m(ph)/im.height),dw=im.width*sc,dh=im.height*sc;
    g.drawImage(im,m(px)-(dw-m(pw))*.5,m(py)-(dh-m(ph))*.5,dw,dh);g.restore();
    for(const [txt,y,size,color,lh] of [[P.name,3.38,.375,'#6a140c',1.2],[P.msg.join('\n'),3.95,.45,'#050505',1.2]]){
      g.font=`700 ${m(size)}px ${FONT}`;g.fillStyle=color;g.textAlign='center';g.textBaseline='alphabetic';
      txt.split('\n').forEach((t,k)=>g.fillText(t,m(BW/2),m(y+k*size*lh)));}
  },
  blocks:[{text:'旅野',x:-9,y:-9,size:.1,font:FONT}]}};
}
// 車の揺れ(px)。背景と看板で同じ値を使う
function shake16(t){ const f=(a,b,c)=>Math.sin(t*a+b)*c;
 return {x:f(2.1,.4,2.2)+f(5.7,1.9,1.0)+f(11.3,.7,.5), y:f(2.6,1.1,3.0)+f(7.9,.3,1.3)+f(15.1,2.2,.6), roll:f(1.7,.9,.0012)+f(6.3,2.0,.0005)}; }
function boardState(f,Q,i){
 const t=f/30, sh=shake16(t), u=t/7.9667;
 const pitch=Math.atan((GEO.hor-540)/FPX);
 const tgz=GEO.Hc+GEO.D*Math.tan(pitch);
 // 揺れ px → 目標点のずれ m(看板の面で 160px/m)
 const tg=[-sh.x/PXM, GEO.D, tgz+sh.y/PXM];
 const fov=FOV*(1+0.0*(1-u));
 return {time:t,frame:f,cam:[0,0,GEO.Hc],target:tg,move:[0,0,0],fov,roll:sh.roll,focus:GEO.D,aperture:+Q.get('ap')||0.004,
  sunAz:Q.has('az')?+Q.get('az'):225,post:[0.11,0,0.9],band:0.12,skyDeg:+Q.get('sd')||0,
  sh0:[0.35,-5.2+0.16*t,2.3,0.2*(+Q.get('wire')||0)],sh1:[0.12,-3.0+0.5*t,1.6,0.14],pole:[0,0,0,0],wire:[9.2,.9,.012],flags:[0,0,1,0],
  age:Q.has('age')?+Q.get('age'):0.55,cloud:0.02,cloudAmt:0,shadowK:+Q.get('sk')||0.5,sunSize:0.05,halo:0,grain:0.02,saturation:0.95,exposure:+Q.get('ex')||0.64};
}
