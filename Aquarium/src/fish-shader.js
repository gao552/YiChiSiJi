'use strict';
Pond.vertexFish=`#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 coord;
layout(location=3) in vec3 extra;
uniform vec2 viewport;
uniform vec4 genes; // hue, pattern, luster, development
uniform vec4 body;   // centre x/y (CSS px), depth, body length
uniform vec4 motion; // yaw, pitch, time along swimming cycle, effort
uniform vec4 info;   // variety, variation seed, bend, opacity
uniform float outline;
out vec3 n;
out vec2 uv;
out vec3 local;
out vec2 screen;
flat out int part;
vec2 rotate2(vec2 a,float b){float c=cos(b),s=sin(b);return mat2(c,s,-s,c)*a;}
void main(){
  float yaw=motion.x, pitch=motion.y, phase=motion.z, force=motion.w;
  float cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch);
  mat3 basis=mat3(vec3(cp*cy,sp,cp*sy),vec3(sp*cy,-cp,sp*sy),vec3(-sy,0.,cy));
  vec3 p=point;
  vec3 nm=normal;
  uv=coord; part=int(extra.x+.5);
  local=p;
  int bone=int(extra.y+.5);float side=extra.z;
  // Shorter fin rays on fry and travelling ripples through betta fins.
  if(part>=6&&part<=8){
    float young=1.-genes.w;
    p.y*=1.-.19*young*coord.x;
    if(part==6)p.x+=.042*young*coord.x;
    if(info.x>=37.&&info.x<=38.){
      p.z+=.033*coord.x*sin(phase*1.9-coord.x*4.+coord.y*10.);
      p.y+=.019*coord.x*sin(phase*1.23+coord.y*7.);
    }
  }
  if (abs(info.x-10.)<.1) {
    if(bone>=5) {
      float pivot=(bone==5?.135:-.268);
      float a=phase+side*1.570796+(bone==6?3.14159:0.);
      vec3 center=vec3(pivot,-.043,.113*side);
      vec3 d=p-center;
      float sweep=(.15+.75*sin(a))*side;
      float sweepY=(-.065+.41*cos(a))*side;
      d.yz=rotate2(d.yz,sweepY);d.xz=rotate2(d.xz,sweep);
      nm.yz=rotate2(nm.yz,sweepY);nm.xz=rotate2(nm.xz,sweep);
      p=center+d;
    }
    if(bone==4){p.y+=.011*sin(phase+.6);p.z+=.021*sin(phase*.5);p.x+=.01*cos(phase);}
    p.yz=rotate2(p.yz,.070*sin(phase));
  } else {
    if(bone==1)p.y-=.0035*(1.+sin(phase*1.55));
    if(bone==2 || bone==3) {
      float sweep=side*coord.x*(.33+.59*sin(phase*1.04+side*.13+float(bone)));
      p.z+=side*coord.x*.019*sin(phase+3.5*coord.y);
      p.x+=coord.x*side*sweep*.047;
      p.y+=coord.x*cos(phase*1.08+float(bone))*.023;
      nm.xz=rotate2(nm.xz,sweep);
    }
    if(part==7)p.z+=.016*uv.x*sin(phase-uv.y*2.8);
    // Integrate local tangents along a curved spine. The tail beat travels
    // backwards and grows in amplitude, with a distinct second harmonic.
    float a=.34-p.x, effort=clamp(force,.4,2.);
    float wave=mix(.58,.90,clamp(effort-.66,0.,1.));
    if(info.x>=12.&&info.x<=36.)wave*=.62;
    float phase0=phase+2.35;
    float q=(p.x-.115);
    float dist=abs(q),sg=sign(q);
    float t=0.; vec2 off=vec2(0.);
    for(int i=0;i<6;i++){
      float arc=dist*(float(i)+.5)/6.;
      float k=.225-sg*arc;
      float wag=sin(phase0-k*6.0)+.13*sin(phase*2.-k*9.0);
      t=wag*wave*(.039+.90*pow(max(k,0.),1.86)) + info.z*(k-.15)*1.32;
      off+=vec2(cos(t),sin(t));
    }
    p.xz=vec2(.115,0.)+sg*dist*off/6.+vec2(-sin(t),cos(t))*p.z;
    nm.xz=rotate2(nm.xz,t);
    p.y+=.013*a*a*cos(phase*.95-a*4.);
    float roll=sin(phase-.2)*.038-info.z*.18;
    p.yz=rotate2(p.yz,roll);nm.yz=rotate2(nm.yz,roll);
  }
  vec3 pos=basis*p;
  n=basis*nm;
  vec2 xy=body.xy+pos.xy*body.w;
  if(outline>0. && (part==0 || part>=10))xy+=n.xy*clamp(body.w*.0068,.42,1.50);
  screen=xy/viewport;
  float z=body.z*.72+.14+pos.z*body.w/viewport.y*.91;
  gl_Position=vec4((screen*2.-1.)*vec2(1.,-1.),clamp(1.-z*2.+outline*.016,-.996,.996),1.);
}`;

Pond.fragmentFish=`#version 300 es
precision highp float;
uniform vec4 info;
uniform vec4 body;
uniform vec4 params; // time, season, lighting, water height
uniform vec3 fog;
uniform vec4 genes;
uniform float outline;
in vec3 n;
in vec2 uv;
in vec3 local;
in vec2 screen;
flat in int part;
out vec4 color;
const vec3 ivory=vec3(.977,.945,.838), scarlet=vec3(.908,.313,.122), sumi=vec3(.144,.183,.194);
const vec3 gold=vec3(1.,.67,.126), bronze=vec3(.525,.352,.123);
const vec3 aqua=vec3(.175,.640,.771);
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float dotmask(vec2 p,vec2 anchor,vec2 r,float grain){
  return 1.-smoothstep(.93,1.07,length((p-anchor)/r)+grain);
}
${Pond.ornamentalPigment}
vec3 pigment(int k,float v,vec2 p,float seed){
  if(k>=12){
    if(k<=36)p.y=paintedY(k);
    return scalesOf(k,p,seed);
  }
  p.y+=.16*(genes.y-.5)*sin(p.x*14.+seed);
  float g=noise(p*vec2(11.,2.)+seed)-.5;
  float a=sin(seed)*.052;
  float blot=(g*.47+(noise(p*vec2(22.,4.)-seed)-.5)*.29);
  vec3 ink=ivory;
  if(k==0||k==2||k==3) {
    float spot=dotmask(p,vec2(.148+a*.35,k==3?.85:.76),vec2(k==3?.087:.159,k==3?.62:.73),blot*.6);
    if(k!=3){
      spot=max(spot,dotmask(p,vec2(.393+a,.58),vec2(.125,.74+cos(seed)*.24),blot));
      spot=max(spot,dotmask(p,vec2(.595-a*.45,.8),vec2(.099,.71),blot));
      spot=max(spot,dotmask(p,vec2(.764-a*.31,.34),vec2(.084,.52),blot));
    }
    ink=mix(ink,scarlet,spot);
    if(k==2) {
      float dark=max(dotmask(p,vec2(.235,.32),vec2(.052,.55),blot),dotmask(p,vec2(.498,-.02),vec2(.096,.62),blot));
      dark=max(dark,dotmask(p,vec2(.702+a,.7),vec2(.078,.79),blot));
      dark=max(dark,dotmask(p,vec2(.892,.0),vec2(.047,.37),blot));
      ink=mix(ink,sumi,dark);
    }
  }else if(k==1) ink=mix(vec3(1.,.919,.644),gold,smoothstep(-.9,.22,v+g*.36));
  else if(k==4||k==11) {
    ink=mix(k==4?ivory:vec3(1.,.697,.294),k==4?scarlet:vec3(1.,.372,.084),smoothstep(-.76,-.33,v+blot));
    ink=mix(ink,gold,.16*g+.09);
  }else if(k==5) ink=mix(vec3(.904,.893,.842),vec3(.853,.937,1.),.5+v*.5);
  else if(k==6) ink=mix(vec3(.368,.264,.204),vec3(.105,.123,.158),smoothstep(-1.,-.2,v));
  else if(k==7) ink=mix(vec3(.984,.943,.812),vec3(.36,.69,.75),smoothstep(-.3,.59,v));
  else if(k==8) {
    ink=mix(vec3(.892,.945,.962),vec3(.084,.169,.313),smoothstep(-.8,.65,v));
    ink=mix(ink,scarlet,smoothstep(.43,.52,p.x)*(1.-smoothstep(-.16,.23,v)));
    ink=mix(ink,vec3(.099,.847,1.),(1.-smoothstep(.1,.35,abs(v-.16)))*(1.-smoothstep(.63,1.,p.x)));
  }else if(k==9) {
    ink=mix(ivory,aqua,smoothstep(.19,.68,p.x));
    ink=mix(ink,scarlet,.89*dotmask(p,vec2(.58,.4),vec2(.143,.48),blot));
    ink=mix(ink,sumi,.92*dotmask(p,vec2(.81,.12),vec2(.093,.47),blot));
  }
  if(k!=0&&k!=2&&k!=3){
    float fleck=noise(p*vec2(19.,5.)+seed);
    ink=mix(ink,k==6?bronze:ivory,.35*smoothstep(.76-.23*genes.y,.964,fleck)*smoothstep(.13,.42,p.x));
  }
  return ink;
}
float shell(vec2 uv){
  // Edges of adjacent scutes
  vec2 p=uv*vec2(2.8,2.38);
  float a=8.,b=8.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
    vec2 cell=round(p)+vec2(i,j);
    vec2 offset=p-cell-vec2(.44*mod(cell.y,2.),0.);
    float d=dot(offset,offset);b=min(b,max(d,a));a=min(d,a);
  }
  return .5*(b-a);
}
void main(){
  if(outline>0.){
    color=vec4(mix(vec3(.224,.25,.197),fog,.60*(1.-body.z)),.74);
    return;
  }
  int k=int(info.x+.5);
  float u=uv.x,v=uv.y,seed=info.y;
  vec3 N=normalize(n+vec3(.00001));float alpha=1.;
  float facing=abs(N.z);
  float t=params.x;
  vec3 ink=ivory;
  float pen=0.,spec=0.;
  float grain=noise(gl_FragCoord.xy*.77);
  bool fin=part>=6&&part<=8;
  if(part==0) {
    vec2 p=vec2(u,v);
    ink=pigment(k,v,p,seed);
    // Offset rows of delicate crescent scales, avoiding aliasing on fry.
    vec2 sc=p*(k>=12&&k<=36?vec2(22.,6.5):vec2(17.,3.5));
    sc.x+=mod(floor(sc.y),2.)*.5;
    float d=length(vec2(fract(sc.x)-.235,(fract(sc.y)-.5)*.81));
    float scales=smoothstep(.241,.36,u)*(1.-smoothstep(.85,1.,u))*(1.-abs(v)*.77);
    scales*=clamp(body.w/142.,.03,1.)*(.43+.57*genes.w);
    ink*=1.+scales*(.115*(hash(floor(sc))-.5)-.110*(1.-smoothstep(.0,.138,abs(d-.53))));
    spec+=.132*scales*(1.-smoothstep(.0,.21,abs(d-.36)))*max(.1,.5+sin(sc.y*6.)*.51);
    float gill=abs(u-(.258-.052*pow(abs(v+.05),2.)));
    pen+=.31*(1.-smoothstep(.001,.011,gill))*(1.-smoothstep(.4,.86,abs(v+.13)));
    pen+=.43*(1.-smoothstep(.005,.019,abs(v+.24+u*.25)))*(1.-smoothstep(.044,.105,u));
    pen+=.51*(1.-smoothstep(.02,.34,facing));
    ink=mix(ink,vec3(1.,.89,.70),.21*smoothstep(.56,.86,-v));
  } else if(fin) {
    vec3 base=k==1?gold:k==4||k==11?scarlet:k==6?sumi:k==9?vec3(.96,.29,.069):k==8?aqua:ivory;
    if(k==2 && part==8)base=mix(sumi,ivory,smoothstep(.01,.45,u));
    ink=mix(base,(k==6?bronze:vec3(1.,.955,.812)),smoothstep(.22,1.,u)*(k==6?.42:.30));
    if(k==9 && part==6){
      vec2 p=uv*vec2(5.,8.);p.y+=.5*mod(floor(p.x),2.);
      float d=length(fract(p)-.5);
      ink=mix(ink,vec3(.049,.279,.424),1.-smoothstep(.14,.28,d));
      ink=mix(ink,aqua,smoothstep(.80,1.,u));
    }
    if(k>=12)ink=finInk(k,u,v,seed);
    float rays=(part==6?11.:part==7?10.:7.);
    float line=v*rays+.13*sin(u*4.+v*5.);
    float edge=min(min(v,1.-v),1.-u);
    float contrast=1.-smoothstep(.22,.64,fwidth(line));
    float vein=.5+.5*contrast*cos(line*6.283);
    pen+=.48*(1.-smoothstep(.0,.06,edge))+.185*vein;
    spec+=.053*(1.-vein);
    alpha=(k==9||k==6?.92:.83)-.28*u+.06*vein+.13*(1.-smoothstep(0.,.06,edge));
    if(k>=12&&k<=38){
      if(part==8)alpha=(k==35||k==36) ? .70 : .21+.13*vein;
      else alpha=.952-.082*u+.062*vein;
      if(k==35||k==36)alpha-=.23*u;
      if(k>=37)alpha-=.14*u;
      pen*=.61;
    }else if(part==8)alpha+=.095;
    alpha*=.72+.28*genes.w;
    if(N.z<0.)N=-N;
  } else if(part==1)ink=vec3(.263,.173,.129);
  else if(part==2)ink=k>=32&&k<=34?scarlet:vec3(.947,.697,.306);
  else if(part==3)ink=vec3(.068,.081,.085);
  else if(part==4)ink=vec3(1.,1.,.983);
  else if(part==5)ink=k==6?sumi:vec3(.86,.558,.393);
  else if(part==10) {
    float d=shell(uv);float edge=length(uv);
    ink=mix(vec3(.21,.273,.107),vec3(.525,.568,.246),.42+.35*sin(d*14.)+.17*noise(uv*14.));
    pen=.58*(1.-smoothstep(.012,.050,d))+.38*(1.-smoothstep(.04,.27,facing));
    spec+=.16*(1.-smoothstep(.006,.035,abs(d-.074)));
    ink=mix(ink,vec3(.544,.582,.254),smoothstep(.92,1.,edge));
  } else if(part==11)ink=vec3(.525,.50,.241);
  else if(part==12)ink=vec3(.792,.718,.411);
  else if(part==13) {
    ink=mix(vec3(.333,.393,.182),vec3(.612,.634,.326),.55+.14*sin(u*37.+v*10.));
    ink=mix(ink,vec3(.884,.76,.298),.27*(1.-smoothstep(.03,.18,abs(sin(v*17.+sin(u*12.))))));
    pen=.58*(1.-smoothstep(.04,.31,facing));
  }
  if(part==0||fin||part>=10){
    // Gentle colour rotation about the neutral axis leaves blacks and whites intact.
    vec3 axis=vec3(.57735027);
    float hue=genes.x*.223,iridescence=smoothstep(.47,.99,genes.z);
    ink=ink*cos(hue)+cross(axis,ink)*sin(hue)+axis*dot(axis,ink)*(1.-cos(hue));
    float chroma=clamp(.62+.46*genes.w+.068*genes.y,.0,1.15);
    ink=mix(vec3(dot(ink,vec3(.24,.61,.15))),ink,chroma);
    ink=mix(ink,pearl,.16*(1.-genes.w));
    float glint=.56+.44*sin(14.*local.x+7.*local.y+seed+N.x*3.);
    vec3 lustre=genes.z>.965?gold:genes.z>.79?teal:pearl;
    ink+=lustre*iridescence*glint*(.042+.135*pow(max(0.,1.-facing),1.4))*genes.w;
    spec+=.095*iridescence*glint*pow(max(N.z,0.),6.);
  }
  // Warm key light through the surface, a cool secondary bounce and ink edge.
  float lit=dot(N,normalize(vec3(.19,-.87,.53)));
  float surf=max(0.,screen.y-params.w);
  float line=screen.x+surf*.16;
  float shaft=.5+.28*sin(line*42.+t*.55)+.22*sin(line*83.-t*.94);
  float diffuse=.84+.175*lit;
  float wave=sin(19.*screen.x+1.3*t+sin(37.*screen.y))+.55*cos(36.*screen.y-t+sin(47.*screen.x));
  vec3 shade=mix(vec3(.68,.86,.92),vec3(1.,.997,.953),.64+.35*lit);
  vec3 rgb=ink*shade*diffuse;
  float scaleLight=.031+.113*shaft+.10*smoothstep(1.19,1.52,wave);
  spec+=(.09*pow(max(0.,lit),5.)+.11*smoothstep(.6,1.,lit)*(1.-facing));
  if(part>0&&part<=4){rgb=ink;spec=0.;scaleLight=.01;}
  else if(fin){rgb=mix(rgb,ink,.39);spec*=.70;}
  rgb+=vec3(1.,.949,.76)*(spec+ink.r*scaleLight)*params.z;
  rgb+=.033*(grain-.5);
  rgb=mix(rgb,vec3(.113,.142,.113),clamp(pen,0.,.94));
  float depth=1.-body.z;
  rgb=mix(rgb,fog,.048+.12*depth+.46*depth*depth);
  rgb*=1.-.119*smoothstep(.26,.5,surf)*(1.-body.z);
  rgb*=mix(vec3(1.),vec3(.895,.941,1.),clamp(params.y-2.,0.,1.));
  color=vec4(rgb,alpha*info.w);
}`;
