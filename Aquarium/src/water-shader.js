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
uniform sampler2D pool;
uniform vec4 waterStart;
uniform vec4 waterGoal;
uniform vec4 weather; // cloud, cold, thaw, rain
uniform vec3 skyLight;
uniform float sharpness;
uniform sampler2D randomTex;
uniform vec4 params;    // time, season, intensity, desired waterline
uniform vec2 scene; // aspect ratio, season clock
${Pond.pondLight}
const float waterY=${Pond.painting.line/Pond.painting.height};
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
  float soften=.52*(1.-smoothstep(.0,.58,sharpness))*(1.-.37*smoothstep(.22,.78,contrast));
  float gain=.46*smoothstep(.55,1.,sharpness)*smoothstep(.027,.16,contrast)*(1.-.40*smoothstep(.47,1.25,contrast));
  return ink-detail*soften+clamp(detail*gain,vec3(-.065),vec3(.061));
}
// Underwater botany and stone never change position between seasons.
// The cold front reaches the surface first and the sand last.
vec3 beneath(vec2 uv,float deep){
  vec3 paint=textureLod(pool,uv,0.).rgb;
  float start=.143+.19*deep+.028*cos(uv.x*11.+2.1*deep);
  vec4 w=mix(waterStart,waterGoal,smoothstep(start,.774+.207*deep,scene.y));
  float shade=1.-.54*lum(paint);
  vec3 spring=vec3(.031,.043,-.055);
  vec3 autumn=vec3(.102,.008,-.084);
  vec3 winter=vec3(-.103,-.033,.170);
  paint+=shade*(spring*w.x+autumn*w.z+winter*w.w);
  return mix(paint,vec3(.71,.825,.89),w.w*(.075+.069*deep));
}
void main(){
  float t=params.x,L=params.z,line=params.w;
  float ar=scene.x;
  vec2 p=vUv;
  float x=p.x*ar;
  float dy=p.y-line;
  float layer=exp(-abs(dy)*36.);
  float wave=.00165*sin(x*18.+t*.94)+.0011*sin(x*35.-t*1.27)+.00126*sin(x*8.+t*.64);
  vec2 offset=vec2(0.,wave*layer);
  float effect=0.;
  for(int i=0;i<5;i++){
    if(i>=hits)break;
    vec4 ring=ripples[i];
    vec2 v=(p-ring.xy)*vec2(ar,1.);
    float d=length(v),crest=d-ring.z*.168;
    float amplitude=exp(-crest*crest*1089.)*(1.-smoothstep(.0,1.65,ring.z))*ring.w;
    offset+=v/max(.01,d)*vec2(1./ar,1.)*.0058*amplitude*sin(crest*203.);
    effect+=.22*amplitude*cos(crest*203.);
  }
  float u=paintedX(p.x+offset.x);
  float delta=dy+offset.y;
  float depth=sat(delta/(1.-line));
  float y=1.+(1.-frame.z)*min(delta,0.)/line;
  // When more sky is needed on a narrow monitor, borrow only blank silk.
  vec2 uv=vec2(u,waterY*abs(y)+depth*(1.-waterY));
  float seam=smoothstep(waterY+.005,waterY+.021,uv.y);
  vec3 rgb=vec3(0.);
  if(seam<1.){
    vec2 land=vec2(u,y);
    float bank=mix(.895,.839,smoothstep(.315,.44,u));
    float surface=smoothstep(bank,bank+.028,y)*(1.-smoothstep(.0,.062,depth));
    surface*=smoothstep(.10,.164,u);
    vec2 ca=vec2(u*76.,y*87.);
    vec2 a=rnd(ca*.31+vec2(.65,-1.1)*t),b=rnd(ca+vec2(-1.54,-2.27)*t);
    float glass=.4*sin(ca.y*2.+a.x*12.+1.5*t)+a.x+b.y;
    vec2 shimmer=surface*vec2(.0011*glass,.00179*(b.x+a.y))*(1.+.57*weather.w);
    vec3 ink=brush(uv+shimmer);
    float glow=.062+.24*exp(-abs(u-.805)*18.)+.12*exp(-abs(u-.24)*33.);
    float above=surface*smoothstep(.54,1.2,glass)*glow;
    vec2 d=(land-vec2(.184,.89))*vec2(3.1,1.86);
    float r=length(d);
    above+=.115*sin(r*177.-t*7.)*exp(-r*16.)*smoothstep(.0,.015,y-.889);
    above+=falls(land,vec4(.169,.839,.184,.893),.0096,t)*(1.+weather.z*.56);
    // A soft breath of cloud across distant peaks. Leave the right sky open.
    float haze=bell(land,vec2(.683,.593),vec2(.325,.18));
    float mist=rnd(vec2(u*5.-t*.053,y*21.+.28*sin(u*13.+t*.071))).x;
    ink=mix(ink,vec3(.998,.985,.933),haze*(.14+.22*mist)*(1.-.73*weather.y));
    float cloud=.50+.23*sin(u*12.+t*.26)+.23*rnd(land*vec2(7.,4.)+vec2(t*.076,0.)).x;
    ink*=1.-weather.x*(.02+.112*cloud);
    float lamp=bell(land,vec2(.201,.737),vec2(.046,.052))*(.059+.014*sin(t*1.25)+.007*sin(t*4.2))*(1.+.73*weather.y);
    rgb=ink+L*(skyLight*above*(1.-.64*weather.x)+vec3(1.,.49,.11)*lamp);
  }
  if(seam>0.){
    // Refraction is continuous across the shallow shelf, not a second hard
    // waterline. Restrained low-frequency glints let the brushwork show.
    float beam=shafts(u,depth,t);
    float sand=smoothstep(.24,.93,depth)*smoothstep(.135,.43,u)*(1.-smoothstep(.82,1.,u));
    vec2 floorUV=vec2((u-.5)*1.86/(depth*.72+.27),1.06/(.31+depth));
    float ca=sand*caustic(floorUV*vec2(17.,28.),t*.71);
    vec2 refraction=vec2(.00125,.0011)*rnd(vec2(u*12.+t*.42,depth*8.-t*.31));
    vec3 water=beneath(uv+seam*(refraction+vec2(0.,.00155*ca)),depth);
    float light=.131*beam+.125*ca-.014*sand;
    water+=sunlight*light*L;
    rgb=mix(rgb,water,seam);
  }
  rgb+=effect*vec3(.72,.92,.83);
  rgb+=rnd(gl_FragCoord.xy).x*.009;
  color=vec4(rgb,1.);
}`;
