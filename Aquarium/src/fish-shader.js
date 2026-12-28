'use strict';
Pond.vertexFish=`#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 coord;
layout(location=3) in vec3 extra;
layout(location=4) in vec3 atlas;
uniform vec2 viewport;
uniform vec4 params;
uniform vec4 genes; // hue, pattern, luster, development
uniform vec4 body;   // centre x/y (CSS px), depth, body length
uniform vec4 motion; // yaw, pitch, time along swimming cycle, effort
uniform vec4 info;   // variety, variation seed, bend, opacity
uniform float outline;
out vec3 n;
out vec2 uv;
out vec3 local;
out vec3 paper;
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
  local=p;paper=atlas;
  int bone=int(extra.y+.5);float side=extra.z;
  bool carp=info.x<3.5||info.x==5.||info.x==11.||(info.x>=42.&&info.x<=45.);
  // Shorter fin rays on fry and travelling ripples through betta fins.
  if(part>=6&&part<=8){
    float young=1.-genes.w;
    p.y*=1.-.19*young*coord.x;
    if(part==6)p.x+=.042*young*coord.x;
    if(carp){
      // The lobes respond after the peduncle. Phase lag increases along
      // individual rays so the two free ends never sweep as a rigid fan.
      float reach=coord.x,ray=coord.y;
      float lag=phase*.89-3.8*reach+info.y*.048;
      if(part==6){
        float lobe=side+.21*(2.*ray-1.);
        float root=(info.x==5.||info.x==45.)?-.335:-.424;
        p.x=root+(p.x-root)*(1.-.24*young);
        p.y+=reach*reach*(.029*sin(lag+lobe)+.015*sin(phase*1.63-5.*reach-lobe*1.7));
        p.z+=reach*reach*(.047*sin(lag-.9*lobe)+.022*cos(phase*1.39+ray*11.));
        nm.yz=rotate2(nm.yz,.125*cos(lag+lobe)*reach);
      }else{
        p.y+=.013*sin(lag+ray*2.8)*reach;
        p.z+=.019*sin(lag+3.9*ray+side)*reach;
      }
    }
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
    if(part==0){
      float jaw=(1.-smoothstep(.0,.079,coord.x))*(1.-smoothstep(-.63,.1,coord.y));
      p.y-=.0037*(1.+sin(phase*1.55))*jaw;
    }
    if(carp&&part==5&&side!=0.)p.x+=.015*coord.x*coord.x*sin(phase+side);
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
    if(carp)wave*=.71;
    float phase0=phase+2.35;
    float q=(p.x-.115);
    float dist=abs(q),sg=sign(q);
    float t=0.; vec2 off=vec2(0.);
    for(int i=0;i<6;i++){
      float arc=dist*(float(i)+.5)/6.;
      float k=.225-sg*arc;
      float wag=sin(phase0-k*6.0)+.13*sin(phase*2.-k*9.0);
      t=wag*wave*(.039+.90*pow(max(k,0.),1.86)) + info.z*(k-.15)*(carp?1.04:1.32);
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
  // At the glass a trailing veil curves away into deeper water. Bend it
  // around a cylinder tangential to the wall, preserving length and normals.
  // Portraits have their own framing and never need a glass boundary.
  if(params.y>1.5&&carp&&point.x<-.02){
    float wall=body.x<.5*viewport.x?1.:-1.;
    float clearance=min(body.x,viewport.x-body.x)/body.w+wall*pos.x;
    if(clearance<.371){
      float angle=(.371-clearance)/.333;
      float flex=1.-smoothstep(-.24,-.02,point.x);
      pos.x+=wall*.333*(angle-sin(angle))*flex;
      pos.z-=.333*(1.-cos(angle))*flex;
      n.xz=rotate2(n.xz,wall*angle*flex);
    }
  }
  vec2 xy=body.xy+pos.xy*body.w;
  if(outline>0. && (part==0 || part>=10))xy+=n.xy*clamp(body.w*.0033,.21,.84);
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
in vec3 paper;
uniform sampler2D pearlMap;
uniform sampler2D studies;
uniform sampler2D terrapin;
in vec2 screen;
flat in int part;
out vec4 color;
${Pond.pondLight}
const vec3 ivory=vec3(1.,.947,.816), scarlet=vec3(.925,.237,.101), sumi=vec3(.166,.193,.198);
const vec3 gold=vec3(.966,.644,.151), bronze=vec3(.571,.383,.163);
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
  float blot=(g*.58+(noise(p*vec2(22.,4.)-seed)-.5)*.31);
  vec3 ink=ivory;
  if(k==0||k==2||k==3) {
    // A red wash stops at the rim of individual scales. Avoid a hard,
    // continuous stripe even where neighbouring red islands almost meet.
    vec2 row=p*vec2(23.,3.72)+seed;
    row.x+=.5*floor(row.y);
    float dab=(hash(floor(row))-.5)*.19+(length(fract(row)-.5)-.39)*.23;
    blot+=dab*smoothstep(.19,.31,p.x);
    float spot=dotmask(p,vec2(.148+a*.35,k==3?.85:.76),vec2(k==3?.087:.144,k==3?.62:.72),blot*.61);
    if(k!=3){
      spot=max(spot,dotmask(p,vec2(.36+a*.45,.54),vec2(.094,.66+cos(seed)*.21),blot));
      spot=max(spot,dotmask(p,vec2(.596-a*.41,.59),vec2(.098,.79),blot));
      spot=max(spot,dotmask(p,vec2(.768-a*.31,.34),vec2(.080,.48),blot));
      spot=max(spot,dotmask(p,vec2(.893,.22),vec2(.055,.32),blot)*.78);
    }
    vec3 vermilion=mix(vec3(.77,.152,.081),vec3(.995,.389,.148),clamp(.29+g*.76+.33*v+dab,0.,1.));
    ink=mix(ink,vermilion,spot);
    if(k==2) {
      float dark=max(dotmask(p,vec2(.235,.32),vec2(.052,.55),blot),dotmask(p,vec2(.498,-.02),vec2(.096,.62),blot));
      dark=max(dark,dotmask(p,vec2(.702+a,.7),vec2(.078,.79),blot));
      dark=max(dark,dotmask(p,vec2(.892,.0),vec2(.047,.37),blot));
      ink=mix(ink,sumi,dark);
    }
  }else if(k==1) ink=mix(vec3(1.,.933,.724),mix(vec3(.89,.548,.112),gold,.55+g*.73),smoothstep(-.82,.23,v+g*.31));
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
void main(){
  if(outline>0.){
    vec3 rim=mix(vec3(.52,.387,.242),vec3(.99,.915,.732),smoothstep(-.44,.95,-n.y));
    color=vec4(mix(rim,fog,.71*(1.-body.z)),.37);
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
  bool carp=k<4||k==5||k==11||(k>=42&&k<=45);
  bool fin=part>=6&&part<=8;
  vec3 silk=pearl;
  float iris=0.,wash=0.,rayInk=0.;
  if(part==0||fin){
    // The stock is uncoloured shell white on warm silk. Its strokes are
    // surface coordinates, including the eye, gills and individual scales.
    vec4 study=paper.z>.5?texture(pearlMap,paper.xy,-.49):texture(studies,paper.xy,-.49);
    silk=mix(vec3(.889,.829,.726),study.rgb,smoothstep(.06,.70,study.a));
    wash=dot(silk,vec3(.25,.61,.14));
    silk=clamp((silk-vec3(.866,.813,.718))*1.63+vec3(.871,.828,.714),.012,1.09);
  }
  if(part==0){
    // A small dry-brush displacement keeps pigment edges soft and attached
    // to the fish through an entire turn, even with a very fine stripe.
    vec2 pos=vec2(u,v);
    float tooth=noise(pos*vec2(53.,13.)+seed)-.5;
    float bloom=noise(pos*vec2(13.,4.3)+seed)-.5;
    vec2 brushPos=pos+vec2(.009,.033)*tooth+vec2(.017,.026)*bloom;
    ink=pigment(k,v,brushPos,seed);
    if(!carp||k==0||k==2){
      // Mineral pigments pool along wet edges rather than forming flat
      // vector stripes. Keep each species' distinctive pattern legible.
      vec2 spread=carp?vec2(.005,.041):vec2(.007,.017);
      ink=.58*ink+.21*(pigment(k,v,brushPos+spread,seed)+pigment(k,v,brushPos-spread,seed));
    }
    vec2 px=paper.xy*(carp?vec2(2172.,724.):vec2(1254.));
    vec3 eye=carp?vec3(212.,362.,32.):px.y<610.?
      (px.x<625.?vec3(94.,339.,16.):vec3(749.,337.,17.)):
      (px.x<625.?vec3(76.,890.,14.):vec3(670.,880.,11.));
    iris=1.-smoothstep(.92,1.23,length(px-eye.xy)/eye.z);
    spec+=.073*smoothstep(.899,.979,wash)*smoothstep(.15,.64,v);
    pen+=(1.-smoothstep(.01,.18,facing))*.26*(1.-smoothstep(.15,.97,v));
    if(carp){
      // A pale muzzle, clear eye and a thin wash of amber at the operculum.
      ink=mix(ink,ivory,(1.-smoothstep(.017,.109,u))*.88);
      ink=mix(ink,ivory,.49*dotmask(pos,vec2(.126,.033),vec2(.046,.34),tooth*.28));
      ink=mix(ink,vec3(1.,.728,.48),.147*dotmask(pos,vec2(.147,-.33),vec2(.109,.54),tooth*.17));
    }
  }else if(fin){
    vec3 base=k==1?gold:k==4||k==11?scarlet:k==6?sumi:k==9?vec3(.96,.29,.069):k==8?aqua:ivory;
    if(k==2&&part==8)base=mix(sumi,ivory,smoothstep(.01,.45,u));
    ink=mix(base,k==6?bronze:ivory,smoothstep(.05,.92,u)*(k==6?.42:.45));
    if(k==9&&part==6){
      vec2 p=uv*vec2(5.,8.);p.y+=.5*mod(floor(p.x),2.);
      ink=mix(ink,vec3(.049,.279,.424),1.-smoothstep(.14,.28,length(fract(p)-.5)));
      ink=mix(ink,aqua,smoothstep(.80,1.,u));
    }
    if(k>=12)ink=finInk(k,u,v,seed);
    float ray=v*(part==6?(carp?3.7:11.):part==7?7.5:4.5)+.119*sin(u*4.+v*5.3)+.058*sin(19.*v-3.*u);
    float vein=(1.-smoothstep(.026,.153+.23*fwidth(ray),abs(fract(ray)-.5)))*(1.-smoothstep(.34,1.1,fwidth(ray)));
    float edge=1.-smoothstep(.0,.081,min(min(v,1.-v),1.-u));
    rayInk=max(.39*vein,smoothstep(.86,.953,wash));
    if(carp){
      ink=mix(ink,ivory,(k==11?.25:.61)+.31*smoothstep(.06,.85,u));
      alpha=clamp(.725-.426*u+.42*rayInk+.177*edge,.20,.94);
      if(part==8)alpha+=.043;
    }else{
      bool reef=k>=12&&k<=36;
      alpha=(reef?.91:.78)-(reef?.087:.32)*u+.168*rayInk+.08*edge;
      if(reef&&part==8)alpha=(k==35||k==36)?.61:.16+.17*vein;
      if(k==35||k==36)alpha-=.17*u;
      pen=.12*edge;
    }
    alpha=clamp(alpha*(.86+.14*genes.w),0.,1.);
    if(N.z<0.)N=-N;
  }else if(part==5){
    ink=vec3(.91,.756,.51);
  }else if(part>=10){
    vec4 turtleshell=texture(terrapin,uv/vec2(textureSize(terrapin,0)),-.47);
    ink=mix(vec3(.576,.524,.352),turtleshell.rgb,smoothstep(.07,.66,turtleshell.a));
    pen=.27*(1.-smoothstep(.02,.32,facing));
    ink=clamp((ink-.5)*1.52+vec3(.40,.45,.402),0.,1.);
    if(part==13)iris=1.-smoothstep(14.,34.,length(uv-vec2(1632.,234.)));
  }
  if(part==0||fin||part>=10){
    vec3 axis=vec3(.57735027);
    float hue=genes.x*(carp?.086:.135);
    ink=ink*cos(hue)+cross(axis,ink)*sin(hue)+axis*dot(axis,ink)*(1.-cos(hue));
    float chroma=carp?.79+.208*genes.w+.038*genes.y:.57+.219*genes.w+.045*genes.y;
    ink=mix(vec3(dot(ink,vec3(.24,.61,.15))),ink,chroma);
    ink=mix(ink,pearl,.083*(1.-genes.w));
    if(!carp)ink=mix(ink,vec3(.92,.836,.676),.076);
  }
  // A translucent wash over drawn scales replaces the polished model shader.
  // Shallow, warm bounce below the operculum. The dorsal edge takes the light.
  float lit=dot(N,normalize(vec3(.19,-.87,.53)));
  float deep=clamp((screen.y-params.w)/(1.-params.w),.0,1.);
  float x=paintedX(screen.x);
  float shaft=shafts(x,deep,t);
  float ripple=caustic(vec2(x*31.,deep*9.7)+.15*N.xy,t*.7);
  vec3 rgb=ink;
  if(part==0||fin){
    vec3 tint=ink/ivory;
    vec3 stained=silk*tint;
    vec3 luminous=ink*(.63+.40*wash);
    rgb=mix(stained,luminous,fin?.10:.108);
    float fade=fin?.34:.64;
    rgb*=1.+fade*(.087*lit+.047*smoothstep(.24,.83,v));
    rgb=mix(rgb,vec3(.996,.943,.781),rayInk*(carp?.79:.31));
    if(part==0){
      rgb=mix(rgb,vec3(.433,.54,.466),.131*smoothstep(.05,.99,-v));
      float edge=smoothstep(.66,.94,v)*(1.-smoothstep(.14,.57,facing));
      float pearlDust=smoothstep(.857,.978,wash)*(.025+.093*genes.z);
      spec+=edge*.125+pearlDust;
      // Preserve the painted eye and its natural glint across all hues.
      rgb=mix(rgb,.83*silk+.17*vec3(.382,.251,.122),iris);
    }
  }else if(part>=10){
    rgb=ink*(.942+.085*lit);
    rgb=mix(rgb,ivory,.044+noise(uv*20.)*.041);
    rgb=mix(rgb,ink,iris);
  }
  float light=spec+(.014+.107*shaft+.052*ripple)*(.26+.74*ink.r);
  if(part>=10)light*=.48;
  rgb+=vec3(1.,.918,.703)*light*params.z*(1.-iris);
  rgb+=.024*(grain-.5);
  rgb=mix(rgb,vec3(.33,.25,.145),clamp(pen,0.,.74));
  float depth=1.-body.z;
  float mist=params.y<1.5?.005:.044+.105*depth+.427*depth*depth+.034*deep;
  rgb=mix(rgb,fog,mist);
  rgb*=mix(vec3(1.),vec3(.927,.967,1.),clamp(params.y-2.,0.,1.));
  color=vec4(rgb,alpha*info.w);
}`;
