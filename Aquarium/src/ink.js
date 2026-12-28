'use strict';
// Pigment coordinates for the five fine-brush studies. Each row traces a
// cross-section (x, back, belly) in the original drawing, excluding the fins.
// The same section wraps over both flanks. Nothing is drawn as a billboard.
Pond.ink=(()=>{
  const {clamp,mix}=Pond;
  const carp=[
    [40,370,405],[55,348,420],[80,333,434],[110,314,445],[150,287,456],
    [210,260,478],[280,238,494],[342,221,492],[420,207,475],[520,199,471],
    [565,196,477],[600,194,494],[648,202,510],[720,210,508],[850,230,499],
    [975,260,494],[1070,293,476],[1150,322,454],[1220,353,455],[1310,370,455],
    [1370,369,461],[1406,362,467]
  ];
  const goldfish=[
    [36,341,355],[44,326,364],[62,312,381],[93,291,408],[126,275,442],[149,246,464],
    [180,222,477],[210,210,479],[245,209,484],[280,213,479],[308,226,465],
    [332,254,431],[353,288,366],[362,292,346]
  ];
  const butterfly=[
    [667,359,366],[687,351,373],[707,336,384],[736,285,411],[760,251,434],
    [788,225,453],[826,200,473],[890,181,485],[946,184,487],[983,192,481],
    [1022,209,465],[1066,249,435],[1092,295,400],[1111,326,379],[1120,325,379]
  ];
  const minnow=[
    [29,890,898],[40,880,906],[56,870,916],[94,858,929],[135,849,937],
    [194,844,943],[256,844,940],[316,849,936],[382,861,920],[438,870,912],[474,871,913]
  ];
  const betta=[
    [631,874,884],[646,867,899],[669,854,911],[694,842,921],[737,831,924],
    [776,824,918],[826,828,914],[872,837,910],[916,851,902],[949,853,893]
  ];
  // Independent outer and inner boundaries for the two lobes of the veil.
  const upper=[[1401,364,404],[1470,338,396],[1550,289,387],[1600,236,384],
    [1650,183,384],[1700,148,373],[1750,128,345],[1800,116,298],[1850,109,237],
    [1900,107,203],[1950,114,181],[2000,130,171],[2050,161,181],[2100,182,191],[2140,168,173]];
  const lower=[[1401,411,465],[1470,413,504],[1550,415,558],[1600,418,590],
    [1650,428,614],[1700,466,634],[1750,507,646],[1800,520,650],[1850,552,646],
    [1900,595,634],[1950,601,626],[2000,583,602],[2050,564,574],[2100,566,569]];
  function trace(rows,t){
    const x=mix(rows[0][0],rows[rows.length-1][0],clamp(t));
    let i=1;while(x>rows[i][0]&&i<rows.length-1)i++;
    const a=rows[i-1],b=rows[i],f=(x-a[0])/(b[0]-a[0]);
    return [x,mix(a[1],b[1],f),mix(a[2],b[2],f)];
  }
  function study(family){
    return family===0||family===2?carp:family===1?goldfish:family===3||family===4?minnow:
      family===18?betta:butterfly;
  }
  function tail(t,side){return trace(side>0?upper:lower,t);}
  function coordinates(family,mesh){
    const data=new Float32Array(mesh.v.length/11*3);
    if(family===5)return data;
    const drawing=study(family);
    for(let i=0,j=0;i<mesh.v.length;i+=11,j+=3){
      const u=mesh.v[i+6],v=mesh.v[i+7],part=mesh.v[i+8],side=mesh.v[i+10];
      if(part===0){
        const [x,a,b]=trace(drawing,u);
        const y=mix(a,b,.5-.5*v);
        const pearl=drawing===carp;
        data[j]=x/(pearl?2172:1254);data[j+1]=y/(pearl?724:1254);
        data[j+2]=pearl?1:0;
      }else if(part>=6&&part<=8){
        // Map the flowing silk strokes along each free ray, from its joint
        // to the tip. The separate fin meshes supply all silhouette and pose.
        const split=part===6&&drawing===carp&&side!==0;
        const [x,a,b]=tail(split?u:.04+.71*u,split?side:1);
        data[j]=x/2172;data[j+1]=mix(a,b,.98-.96*v)/724;
        data[j+2]=1;
      }
    }
    return data;
  }
  return {coordinates,tail};
})();
