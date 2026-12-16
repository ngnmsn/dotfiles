const CFG2={mode:'front',clamp:['Photo'],tex:{Photo:'assets/plates/p12-road-mojave-highway.jpg',Asph:'assets/tex/asphalt_02_diff.jpg',Grav:'assets/tex/sandy_gravel_02_diff.jpg',Dirt:'assets/tex/dirt_floor_diff.jpg'}};
function frameState2(f,Q){
 return {uT:f/30, uFrame:f, uSeed:20270117, uShutter:1/60, uN:+Q.get('n')||20,
  uV:+Q.get('v')||22.2, uH:1.31, uF:+Q.get('F')||1700, uLat:1.75, uK:1.96, uSun:1.0,
  uVP:[988,470], uSrcVP:[1976,1405], uPhotoSize:[3840,2536]};
}
