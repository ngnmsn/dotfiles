const FONT='ZK, sans-serif';
// 看板 1 枚 = 幅 4.6m。2 枚を中央の仕切りでつないだ 9.6 × 4.7 m
const PW=4.6, PXs=[0.1,4.9];
const PEOPLE=[{name:'旅野 みちお',msg:['夜中まで','しゃべろうな'],photo:'assets/photoA.jpg'},{name:'風町 たろう',msg:['いつもの店','で乾杯'],photo:'assets/photoB.jpg'}];
const BOARD={w:9.6,h:4.7};
const CFG={seed:20270117,
 tex:{dirt:'assets/tex/dirt_floor_diff.jpg',dirtN:'assets/tex/dirt_floor_nor_gl.jpg',gravel:'assets/tex/sandy_gravel_02_diff.jpg',gravelN:'assets/tex/sandy_gravel_02_nor_gl.jpg',mud:'assets/tex/brown_mud_dry_diff.jpg',mudN:'assets/tex/brown_mud_dry_nor_gl.jpg',asphalt:'assets/tex/asphalt_02_diff.jpg',asphaltN:'assets/tex/asphalt_02_nor_gl.jpg'},
 sky:{hdr:'assets/tex/'+(new URLSearchParams(location.search).get('sky')||'rural8')+'_4k.hdr'},
 board:{center:[3,26,11.5],normal:[-0.17,-0.985]},
 poster:{w:BOARD.w,h:BOARD.h,bg:'#ece1c4',
  protect:PXs.map(x=>[x+.1,.1,PW-.2,BOARD.h-.2]),
  draw:async(g,PX,W,H)=>{
    const m=v=>v*PX;
    for(let i=0;i<2;i++){
      const x0=PXs[i],P=PEOPLE[i],im=await RoadScene.loadImg(P.photo);
      // 台紙(パネルの紙は少し白い)
      g.fillStyle='#f3ead0';g.fillRect(m(x0),m(.1),m(PW),m(BOARD.h-.2));
      // 写真 4.0 × 2.5 m(= 640×400)
      const px=x0+.3,py=.3,pw=4.0,ph=2.5;
      g.fillStyle='#fbf7ea';g.fillRect(m(px-.08),m(py-.08),m(pw+.16),m(ph+.16));
      g.save();g.beginPath();g.rect(m(px),m(py),m(pw),m(ph));g.clip();
      const sc=Math.max(m(pw)/im.width,m(ph)/im.height),dw=im.width*sc,dh=im.height*sc;
      g.drawImage(im,m(px)-(dw-m(pw))*.5,m(py)-(dh-m(ph))*.5,dw,dh);g.restore();
      for(const [txt,y,size,color,lh] of [[P.name,3.38,.37,'#6a140c',1.2],[P.msg.join('\n'),3.95,.45,'#050505',1.2]]){
        g.font=`700 ${m(size)}px ${FONT}`;g.fillStyle=color;g.textAlign='center';g.textBaseline='alphabetic';
        txt.split('\n').forEach((t,k)=>g.fillText(t,m(x0+PW/2),m(y+k*size*lh)));}
    }
    // 中央の仕切り(板の継ぎ目)
    g.fillStyle='#3d3a34';g.fillRect(m(4.7),0,m(.2),H);
  },
  blocks:[{text:'旅野',x:-9,y:-9,size:.1,font:FONT}]}
};
function frameState(t,Q){
 const D=8,u=t/D, sh=RoadScene.shake(t,5,+Q.get('shake')||1);
 const cam=[-13+sh.x*3,0,1.3+sh.z*3], bc=[3,26,11.5];
 const fov=(+Q.get('fov')||0.244)*(1+0.04*(1-u));
 const tg=[bc[0]+(+Q.get('tx')||0)+sh.yaw*60,bc[1],bc[2]+(+Q.get('tz')||0)+sh.pitch*60];
 return {time:t,frame:Math.round(t*30),cam,target:tg,move:[0,0,0],fov,sunAz:Q.has('az')?+Q.get('az'):235,skyDeg:Q.has('sd')?+Q.get('sd'):165,focus:+Q.get('focus')||28,aperture:+Q.get('ap')||0.006,roll:sh.roll,
  sh0:[0.35,-5.2+0.16*t,2.3,0.2],sh1:[0.12,-3.0+0.55*t,1.6,0.16],pole:[0,0,0,0],wire:[9.2,.9,.012],flags:[0,0,1,0],age:Q.has('age')?+Q.get('age'):0.6,cloud:+Q.get('cs')||0.02,cloudAmt:+Q.get('ca')||0.6};
}
