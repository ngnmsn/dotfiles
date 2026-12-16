const FONT='ZK, sans-serif';
const CFG={seed:20270117,
 tex:{dirt:'assets/tex/dirt_floor_diff.jpg',dirtN:'assets/tex/dirt_floor_nor_gl.jpg',gravel:'assets/tex/sandy_gravel_02_diff.jpg',gravelN:'assets/tex/sandy_gravel_02_nor_gl.jpg',mud:'assets/tex/brown_mud_dry_diff.jpg',mudN:'assets/tex/brown_mud_dry_nor_gl.jpg',asphalt:'assets/tex/asphalt_02_diff.jpg',asphaltN:'assets/tex/asphalt_02_nor_gl.jpg'},
 sky:{hdr:'assets/tex/kloofendal_48d_partly_cloudy_puresky_4k.hdr'},
 board:{center:[14,95,9.0],normal:[-0.30,-0.954]},
 poster:{w:12,h:4,bg:'#eee2c6',
  photo:{src:'assets/photo-wild.jpg',rect:[.42,.42,4.6,3.16],border:.1,zoom:1,cx:.5,cy:.5},
  blocks:[{text:'旅野 みちお',x:5.6,y:1.75,size:1.15,font:FONT,weight:700,color:'#16284f'},
          {text:'また夜中まで\nしゃべろうな',x:5.6,y:2.75,size:.6,font:FONT,weight:700,color:'#b32a2a',lineHeight:1.3}],
  draw:(g,PX,W,H)=>{g.fillStyle='#b32a2a';g.fillRect(5.5*PX,.5*PX,.12*PX,3.0*PX);g.fillStyle='#16284f';g.fillRect(0,H-.34*PX,W,.34*PX);}}
};
function frameState(t,Q){
 const sh=RoadScene.shake(t,3,1);
 const y=0+2.8*t;
 return {time:t,frame:Math.round(t*30),cam:[1.8+sh.x,y,1.35+sh.z],target:[1.8+sh.x+(+Q.get('tx')||0)+8.2+sh.yaw*100,95,1.35+(95-y)*Math.tan(0.050+0.016*t/8)],move:[0,0.5*2.8/30,0],fov:+Q.get('fov')||0.2,sunAz:Q.has('az')?+Q.get('az'):-95,roll:sh.roll,focus:+Q.get('focus')||85,aperture:+Q.get('ap')||0.011,pole:[-7,40,46,3],wire:[9.2,.9,.012]};
}
