'use strict';
// All coordinates in these two passes run downward from the top of the artwork.
Pond.vertexWater=`#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 xy=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(xy*2.-1.,0.,1.);
  vUv=vec2(xy.x,1.-xy.y);
}`;
Pond.fragmentWater=`#version 300 es
precision highp float;
uniform sampler2D shore;
uniform sampler2D springWater;
uniform sampler2D summerWater;
uniform sampler2D autumnWater;
uniform sampler2D winterWater;
uniform vec4 waterStart;
uniform vec4 waterGoal;
uniform vec4 weather; // cloud, cold, thaw, rain
uniform vec3 skyLight;
uniform float sharpness;
uniform sampler2D randomTex;
uniform vec4 params;    // time, season, intensity, desired waterline
uniform vec4 scene;     // tall pool, width, height, local season clock
uniform vec4 ripples[5];
uniform int hits;
uniform vec3 sunlight;
in vec2 vUv;
out vec4 color;
float lum(vec3 value){return dot(value,vec3(.23,.64,.13));}
float sat(float v){return clamp(v,0.,1.);}
vec2 rnd(vec2 st){return texture(randomTex,st/256.).rg-.5;}
float bell(vec2 pt,vec2 center,vec2 radius){
  vec2 a=(pt-center)/radius;return exp(-dot(a,a));
}
float lines(vec2 p,float t) {
  // Two different velocity fields produce focusing folds in shallow water.
  vec2 q=p+vec2(.56*sin(p.y*.93+t*.56),.67*cos(p.x*.86-t*.52));
  q+=.26*sin(q.yx*1.7+vec2(1.3,-1.1)*t);
  vec2 b=abs(sin(q+vec2(.31*t,-.18*t))+.47*cos(q.yx*1.62-t*.23));
  float x=min(b.x,b.y)+.07*max(b.x,b.y);
  return .4*exp(-14.*x)+.6*exp(-62.*x*x);
}
float falls(vec2 a,vec4 span,float width,float t){
  vec2 d=span.zw-span.xy;
  float y=(a.y-span.y)/d.y;
  if(y<-.025||y>1.02)return 0.;
  float x=(a.x-span.x-d.x*(1.-pow(max(.0,1.-y),2.1)))/(width*(.59+y*.57));
  if(abs(x)>1.)return 0.;
  float b=sqrt(max(.01,y+.03));
  vec2 p=vec2(x*4.8,b*5.2-t*8.1);
  vec2 r=rnd(p),s=rnd(p*.58+vec2(1.,t));
  float flow=.17*r.x+.21*s.x+.035*sin(x*13.+s.y*2.+t*2.)+.093*r.y+.064;
  return smoothstep(-.03,.13,y)*(1.-smoothstep(.86,1.03,y))*(1.-smoothstep(.66,1.,abs(x)))*flow;
}
// Only the ink above the waterline is filtered. At the soft end, let the
// paper texture diffuse more than the roofline and other strong edges.
vec3 brush(vec2 p){
  vec2 texels=vec2(textureSize(shore,0));
  vec2 tab=p*texels-.5, f=fract(tab);
  vec2 q=(floor(tab)+.5+mix(f,f*f*(3.-2.*f),.21*smoothstep(.50,1.,sharpness)))/texels;
  vec3 ink=textureLod(shore,q,0.).rgb;
  vec2 d=mix(1.45,1.,smoothstep(.0,.48,sharpness))/texels;
  vec3 n=textureLod(shore,q+vec2(0.,d.y),0.).rgb;
  vec3 s=textureLod(shore,q-vec2(0.,d.y),0.).rgb;
  vec3 e=textureLod(shore,q+vec2(d.x,0.),0.).rgb;
  vec3 w=textureLod(shore,q-vec2(d.x,0.),0.).rgb;
  vec3 detail=ink-.25*(n+s+e+w);
  float contrast=abs(lum(n-s))+abs(lum(e-w))+.4*length(detail);
  float soften=.79*(1.-smoothstep(.0,.58,sharpness))*(1.-.37*smoothstep(.22,.78,contrast));
  float gain=.46*smoothstep(.55,1.,sharpness)*smoothstep(.027,.16,contrast)*(1.-.40*smoothstep(.47,1.25,contrast));
  return ink-detail*soften+clamp(detail*gain,vec3(-.065),vec3(.061));
}
vec3 beneath(vec2 uv,float deep){
  // The warmer/cooler light follows a refracting depth front. Surface light
  // arrives first. There is no visible boundary passing over the fish.
  float start=.143+.19*deep+.028*cos(uv.x*11.+2.1*deep);
  vec4 w=mix(waterStart,waterGoal,smoothstep(start,.774+.207*deep,scene.w));
  vec3 paint=vec3(0.);
  if(w.x>.00001)paint+=w.x*textureLod(springWater,uv,0.).rgb;
  if(w.y>.00001)paint+=w.y*textureLod(summerWater,uv,0.).rgb;
  if(w.z>.00001)paint+=w.z*textureLod(autumnWater,uv,0.).rgb;
  if(w.w>.00001)paint+=w.w*textureLod(winterWater,uv,0.).rgb;
  return paint;
}
void main(){
  float t=params.x,L=params.z,line=params.w;
  bool tall=scene.x>.5;
  float ar=scene.y/scene.z;
  vec2 p=vUv;
  float y0=tall?.547:.579;
  float under=(p.y-line)/(1.-line);
  vec2 src=vec2(p.x,p.y<line?p.y*y0/line:y0+under*(1.-y0));
  float x=p.x*ar;
  vec2 offset=vec2(0.);
  float shine=0.;
  float dy=p.y-line;
  float wave=.00165*sin(x*22.+t*1.08)+.0009*sin(x*40.-t*1.47)+.0012*sin(x*7.+t*.71);
  float layer=exp(-abs(dy)*33.);
  offset.y+=wave*layer;
  float effect=0.;
  for(int i=0;i<5;i++) {
    if(i>=hits)break;
    vec4 ring=ripples[i];
    vec2 v=(p-ring.xy)*vec2(ar,1.);
    float d=length(v);
    float radius=ring.z*.168;
    float crest=d-radius;
    float amount=exp(-crest*crest*1089.)*(1.-smoothstep(.0,1.65,ring.z))*ring.w;
    offset+=v/max(.01,d)*vec2(1./ar,1.)*.0058*amount*sin(crest*203.);
    effect+=.33*amount*cos(crest*203.);
  }
  vec2 sun=vec2(.746,.119),house=vec2(.334,.559),foot=vec2(.234,.819);
  float above=0.,below=0.,cool=0.,lamp=0.;
  vec2 landPt=vec2(p.x,p.y/line);
  if(dy<.012){
    float y=landPt.y;
    // Protect the dock, lotus pads and reeds when refracting the lake.
    float bank=mix(.839,.666,smoothstep(.525,.552,p.x));
    bank-=.035*smoothstep(.443,.52,p.x)*(1.-smoothstep(.52,.56,p.x));
    float wet=smoothstep(bank,bank+.025,y)*(1.-smoothstep(.000,.009,dy));
    wet*=1.-smoothstep(.77,.88,y)*max(1.-smoothstep(.115,.191,p.x),smoothstep(.80,.919,p.x));
    wet*=1.-smoothstep(.335,.353,p.x)*(1.-smoothstep(.431,.452,p.x))*(1.-smoothstep(.843,.891,y));
    vec2 ca=vec2(x*46.,y*117.);
    vec2 a=rnd(ca*.31+vec2(.65,-1.1)*t),b=rnd(ca+vec2(-1.54,-2.27)*t);
    float glass=.4*sin(ca.y*2.+a.x*12.+1.5*t)+a.x+b.y;
    landPt+=wet*vec2(.00113*glass/ar,.00229*(b.x+a.y))*(1.+.57*weather.w);
    float g=smoothstep(.54,1.2,glass);
    above+=wet*g*(.072+.52*exp(-abs(p.x-sun.x)*21.));
    vec2 d=(landPt-foot)*vec2(ar,1.76);
    float radius=length(d);
    above+=.139*sin(radius*235.-t*7.)*exp(-radius*13.)*smoothstep(.0,.013,y-foot.y);
    float stream=falls(landPt,vec4(.173,.472,.18,.640),.0107,t);
    stream+=falls(landPt,vec4(.216,.683,.234,.822),.0237,t);
    above+=stream*(1.04+weather.z*.59);
    float k=landPt.x+(y-sun.y)*.291;
    float scatter=exp(-abs(k-sun.x)*9.);
    float shaft=.32+.23*sin(k*61.+t*.23)+.16*cos(k*113.-t*.35)+.09*sin(k*214.+t*.62);
    above+=scatter*(.030+.096*shaft)*smoothstep(-.02,.34,y-sun.y);
    above+=bell(landPt,sun,vec2(.092,.22))*(.079+.022*cos(t*.67));
    float fog=bell(landPt,vec2(.657,.483),vec2(.242,.134));
    above+=fog*(.014+.078*rnd(vec2(landPt.x*6.-t*.23,y*19.)).x);
    above*=1.-.6*weather.x;
    lamp=bell(landPt,house,vec2(.078,.074))*(.095+.030*sin(t*1.6)+.011*sin(t*4.9))*(1.+.58*weather.y);
    if(under<0.)cool=.013*(1.-wet)*(1.-sat(scatter));
    // Correct the apparent aspect ratio of the small solar disc on 16:9 panels.
    float disc=1.-smoothstep(.029,.082,length((landPt-sun)*vec2(1.,.334)));
    landPt.x+=disc*(landPt.x-sun.x)*clamp(ar/(3.*line)-1.,-.21,.54);
    landPt+=offset*vec2(1.,1./y0);
  }
  if(dy>-.012){
    float deep=sat(under);
    float level=smoothstep(-.01,.005,dy);
    float ray=x+dy*.38+.040*sin(4.*x+t*.19)+.033*cos(x*6.-t*.31);
    vec2 nt=rnd(vec2(ray*24.+t*.42,2.8+t*.12));
    vec2 nt2=rnd(vec2(ray*65.-t*.27,2.+deep*.4));
    float beams=.13+.82*nt.x+.49*nt2.y+.18*cos(55.*ray+t*.38);
    float opening=.34+.66*smoothstep(.0,.43,p.x)*(1.-smoothstep(.62,1.,p.x));
    below+=level*opening*(.13+.24*beams)*max(.0,1.-1.16*deep);
    below-=level*(.099+.088*deep)*(1.-opening);
    cool+=level*(.065+.09*(1.-opening));
    if(deep>.31){
      float floorLight=smoothstep(.31,.94,deep);
      vec2 floorUV=vec2((x-.5*ar)/(deep*.72+.27),1.06/(.31+deep));
      float ca=lines(floorUV*vec2(21.,30.),t);
      below+=floorLight*opening*(.195*ca-.033);
      offset.y+=.0024*floorLight*ca;
    }
    // Caustic shimmer in the water column and a soft moving meniscus.
    offset+=level*vec2(.0018,.00084)*rnd(vec2(x*9.+t*.42,deep*8.-t*.31));
    shine+=.32*layer*smoothstep(.18,.57,nt.x+nt2.y*.35);
  }
  vec2 uv=clamp(src+offset,vec2(.0001),vec2(.9999));
  float shoreY=(dy+wave*layer*line/y0);
  float atSurface=smoothstep(-.00235,.00032,shoreY);
  vec3 rgb=vec3(0.);
  if(atSurface<1.){
    rgb=brush(landPt);
    float cloudShadow=.50+.23*sin(landPt.x*12.+t*.26)+.23*rnd(landPt*vec2(7.,4.)+vec2(t*.076,0.)).x;
    rgb*=1.-weather.x*(.032+.12*cloudShadow);
  }
  if(atSurface>0.){
    uv.y=max(y0+.0014,uv.y);
    rgb=mix(rgb,beneath(uv,sat(under)),atSurface);
  }
  float margin=smoothstep(.0,.006,abs(shoreY));
  float filament=1.-smoothstep(.00018,.00131,abs(shoreY));
  rgb=mix(rgb,vec3(.885,.999,.951),.67*filament+.063*(1.-margin));
  float l=lum(rgb);
  float mask=smoothstep(-.008,.008,dy);
  rgb*=1.-(.10*mask+.02)*(1.-l);
  rgb+=vec3(-.62,-.15,.13)*cool;
  rgb+=mix(skyLight,sunlight,mask)*L*(mix(above,below,mask)*(1.16-l*.47)+shine);
  rgb+=vec3(1.,.54,.132)*lamp*L*(1.-mask);
  rgb+=effect*vec3(.71,1.,.96);
  float edge=pow(length((vUv-.5)*vec2(1.32,1.30)),3.);
  rgb*=1.-.135*edge;
  rgb+=(rnd(gl_FragCoord.xy).x*.009);
  color=vec4(rgb,1.);
}`;
