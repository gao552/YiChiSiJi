'use strict';
// Registered full-frame paintings. Only the shore contains snow shelves.
// All material labels are evaluated in the source painting, before projection.
Pond.siteVertex=`#version 300 es
precision highp float;
out vec2 pt;
void main(){
  pt=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(pt*2.-1.,0.,1.);
}`;
Pond.siteShader=`#version 300 es
precision highp float;
in vec2 pt;
uniform sampler2D frost;
uniform sampler2D garden;
uniform sampler2D springInk;
uniform sampler2D autumnInk;
uniform sampler2D randomTex;
out vec4 site;
float lum(vec3 c){return dot(c,vec3(.22,.67,.11));}
float hash(vec2 p){return texture(randomTex,p/256.).r;}
float crown(vec2 a,vec2 b){
  return 1.-smoothstep(.76,1.09,length((pt*vec2(textureSize(garden,0))-a)/b));
}
float snow(vec3 c){
  return smoothstep(.65,.807,lum(c))*smoothstep(.799,.909,c.b)*smoothstep(-.013,.023,c.b-c.r);
}
float redLeaf(vec3 c){return smoothstep(.138,.277,c.r-max(c.g,c.b));}
void main(){
  vec2 ix=1./vec2(textureSize(frost,0));
  vec2 px=pt/ix;
  float x=px.x,y=px.y;
  // Nothing can accumulate on the empty lake or in the mist.
  if(x>695.||y<98.||y>530.){site=vec4(0.,1.,0.,.5);return;}
  vec3 ice=textureLod(frost,pt,0.).rgb, dry=textureLod(garden,pt,0.).rgb;
  bool roof=x>222.&&x<451.&&y>301.&&y<373.;
  bool pine=x<578.&&y<318.&&!roof;
  bool stone=(y>=320.&&y<480.&&x<669.&&!(x>249.&&x<429.&&y<426.))||x<78.&&y>314.&&y<475.;
  bool stream=x>274.&&x<325.&&y>451.;
  // Compare with exposed material in summer. Bright blue-white sky is close
  // to the colour of snow but never grows a cap or attracts a flake.
  float cap=0.,depth=0.;
  if((roof||pine||stone)&&!stream){
    float exposed=1.-smoothstep(.66,.86,lum(dry));
    float lip=smoothstep(.904,.954,ice.r)*(1.-smoothstep(.047,.075,ice.b-ice.r));
    cap=snow(ice)*max(exposed,lip);
    if(cap>.005) {
      float open=1.;
      for(int i=1;i<=8;i++){
        float a=float(i);
        vec3 up=textureLod(frost,pt-vec2(0.,ix.y*a*(.66+a*.27)),0.).rgb;
        open*=smoothstep(.22,.92,snow(up)*smoothstep(.806,.926,up.r));
        depth+=open/8.;
      }
    }
  }
  float n=.43*hash(px/17.)+.30*hash(px/9.)+.21*hash(px/4.)+.06*hash(px);
  float load=roof?.079+.235*smoothstep(309.,364.,y):pine?.018:.183;
  float need=clamp(load+.34*n+.202*depth+.073*(1.-cap)+.069*(1.-smoothstep(.59,.96,lum(ice)))-.064,.028,.901);
  // Pink blossoms, red maple leaves and the lotus emerge in small clusters.
  vec2 cell=px/vec2(11.,10.);
  float bud=1.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 tile=floor(cell)+vec2(i,j);
    vec2 seed=tile+.13+.74*texture(randomTex,(tile+.5)/256.).rg;
    bud=min(bud,distance(cell,seed));
  }
  float rank=clamp(n*.51+bud*.40+hash(px/32.)*.12,.0,1.);
  vec3 pink=textureLod(springInk,pt,0.).rgb,red=textureLod(autumnInk,pt,0.).rgb;
  float grove=max(crown(vec2(485.,391.),vec2(83.,63.)),crown(vec2(194.,370.),vec2(70.,56.)));
  grove=max(grove,crown(vec2(57.,309.),vec2(75.,60.)));
  float buds=grove*max(redLeaf(pink),redLeaf(red));
  float lotus=crown(vec2(116.,490.),vec2(149.,52.))*max(redLeaf(dry),redLeaf(red));
  site=vec4(cap,need,max(buds,lotus),rank);
}`;
Pond.growingSeason=`#version 300 es
precision highp float;
in vec2 pt;
out vec4 ink;
uniform sampler2D fromScene;
uniform sampler2D toScene;
uniform sampler2D sites;
uniform sampler2D impacts;
uniform sampler2D randomTex;
uniform vec4 path; // normalized weather clock, initial pack, current mass, incoming season
uniform vec2 wind; // peak gust time and transient clouds
float lamp(vec3 c){return dot(c,vec3(.23,.65,.12));}
float sat(float x){return clamp(x,0.,1.);}
float soft(float a,float width,float v){return smoothstep(a-width,a+width,v);}
float noise(vec2 p){return texture(randomTex,p/256.).g;}
void main(){
  vec2 p=pt*vec2(1.,${Pond.painting.height/Pond.painting.line});
  vec4 land=texture(sites,pt);
  vec3 old=texture(fromScene,pt).rgb;
  vec3 next=texture(toScene,pt).rgb;
  int target=int(path.w+.5);
  float t=path.x;
  if(t<=0.){ink=vec4(old,1.);return;}
  if(t>=1.){ink=vec4(next,1.);return;}
  bool snowing=target==3;
  bool thaw=!snowing&&path.y>.0001;
  float n=noise(p*vec2(16.,8.)),f=noise(p*vec2(40.,32.));
  float edge=(1.-p.x)*.60+.19*n+.12*sin(6.*p.y+1.35)+.09*f;
  float sky=smoothstep(.023+.16*edge,.34+.28*edge,t);
  float mountain=smoothstep(.094+.19*edge,.45+.26*edge,t);
  float shade=smoothstep(.079+.17*edge,.47+.22*edge,t);
  float lake=smoothstep(.18+.145*edge,.71+.19*edge,t);
  float dawn=mix(sky,mountain,smoothstep(.16,.58,p.y));
  // Weather drives one continuous field of light over the whole shore.
  // Semantic masks only affect pigment on the actual leaves and snow caps.
  float rank=land.a;
  float depth=smoothstep(.20,.66,p.y+.091*(.5-n))*(1.-smoothstep(.24,.43,p.x));
  float bank=mix(.89,.844,smoothstep(.31,.44,p.x));
  float water=smoothstep(bank-.019,bank+.018,p.y+.021*(.5-f));
  float clock=mix(mix(dawn,shade,depth),lake,water);
  vec3 pigment=mix(old,next,clock);
  if(land.b>.001){
    float branch=sat(distance((p-vec2(.227,.81))*vec2(2.1,1.),vec2(0.))*2.10);
    float order=.61*rank+.24*branch+.15*n;
    float when=snowing?.058+.45*order:target==0?.24+.59*order:target==1?.12+.46*order:.08+.675*(.47+order-.58*branch);
    if(p.y>.821)when=(snowing?.205:target==1?.46:.315)+.266*rank+.149*(1.-smoothstep(.75,1.,p.y));
    when=clamp(when,.093,.92);
    float grow=soft(when,.033+.024*n,t);
    // A bare twig still takes on the light of the sky behind it. The pigment
    // change in a bud happens locally and quicker than the change in light.
    float lumOld=lamp(old),lumNew=lamp(next);
    vec3 warm=old,changing=next;
    if(snowing){
      warm=mix(old,old*vec3(.61,.782,.94)+vec3(.035,.049,.087),clock);
      changing=mix(next+vec3(.22,.111,.026)*smoothstep(.24,.76,lumNew),next,clock);
    }else if(thaw){
      warm=mix(old,old+vec3(.24,.156,.052)*smoothstep(.23,.721,lumOld),clock);
      changing=mix(next*vec3(.63,.81,.94)+vec3(.034,.052,.081),next,clock);
    }
    vec3 foliage=mix(warm,changing,grow);
    pigment=mix(pigment,foliage,land.b);
  }
  // Snow is a separate physical cover. During its early stages the exposed
  // material remains visible in cold light, even after the sky has darkened.
  if(land.r>.001&&(snowing||thaw)){
    float impactsHere=texture(impacts,p).r;
    float need=land.g;
    float pack=path.z+impactsHere*.122;
    float coating=soft(need,.037+.028*rank,pack);
    float sun=smoothstep(.16,.8,p.x);
    if(thaw)coating=soft(need,.05,pack-.14*sun*sin(3.141593*t));
    vec3 bare=snowing?old:next;
    vec3 white=snowing?next:old;
    vec3 overcast=bare*vec3(.56,.71,.92)+vec3(.012,.035,.080);
    float air=snowing?shade:1.-shade;
    vec3 revealed=mix(bare,overcast,air*(1.-coating));
    if(snowing&&path.y>.0){
      // Re-selecting winter while snow is thawing preserves already covered tips.
      float was=soft(need,.06,path.y);
      coating*=mix(1.-was,1.,smoothstep(.0,.57,t));
      revealed=mix(revealed,bare,was*(1.-t));
    }
    if(thaw){
      float coveredAtStart=max(.0001,soft(need,.05,path.y));
      coating=clamp(coating/coveredAtStart,0.,1.);
    }
    float rim=4.*coating*(1.-coating);
    vec3 icing=mix(revealed,white,coating)+vec3(.047,.078,.115)*rim;
    float onset=snowing?smoothstep(.029,.134,t):smoothstep(.0,.13,t);
    pigment=mix(pigment,icing,land.r*onset);
  }
  // A veil of moving cloud leads the weather front across the distant peaks.
  if(p.y<.72){
    float fog=noise(p*vec2(7.,25.)+vec2(wind.x*.041,0.));
    float wisp=smoothstep(.32,.92,fog)*smoothstep(.0,.34,p.y)*(1.-smoothstep(.54,.72,p.y));
    pigment=mix(pigment,vec3(.88,.937,.96),.185*wisp*wind.y*(1.-depth));
  }
  ink=vec4(pigment,1.);
}`;
