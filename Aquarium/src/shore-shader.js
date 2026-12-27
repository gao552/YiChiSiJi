'use strict';
// The shore is authored as a 3:1 handscroll. Offscreen textures have row 0
// at the painted top, so site coordinates agree with the particle simulator.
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
float inside(vec2 p,vec4 box){
  return step(box.x,p.x)*step(box.y,p.y)*step(p.x,box.z)*step(p.y,box.w);
}
float powder(vec2 p){
  vec3 c=textureLod(frost,p,0.).rgb;
  return smoothstep(.689,.819,lum(c))*smoothstep(.872,.981,c.b)*smoothstep(-.022,.036,c.b-c.r+.035);
}
float hash(vec2 p){return texture(randomTex,p/256.).r;}
float crown(vec2 center,vec2 size){
  return 1.-smoothstep(.72,1.19,length((pt-center)/size));
}
float redLeaf(vec3 c){return smoothstep(.122,.295,c.r-max(c.g,c.b)*.99);}
float freshLeaf(vec3 c){return smoothstep(.028,.126,min(c.g-c.b,c.g-c.r*.846));}
void main(){
  vec2 p=pt;
  float x=p.x,y=p.y;
  vec2 ix=1./vec2(textureSize(frost,0));
  vec3 ice=texture(frost,p).rgb, dry=texture(garden,p).rgb;
  // Material indices: 0 air and mountains, 1 lake, 2 roof, 3 conifer,
  // 4 foreground rock, 5 timber, 6 deciduous canopy, 7 lotus, 8 far bank, 9 cascade.
  int m=0;
  bool lake=(y>.669&&x>.546)||(y>.842&&x<.35)||(x>.35&&x<.45&&y>.864)
    ||(x>=.45&&x<=.55&&y>.818-(x-.45)*.34);
  if(lake)m=1;
  if(inside(p,vec4(.511,.522,1.,.67))>.5)m=8;
  if((x<.17&&y>.780)||(x>.807&&y>.721))m=7;
  if(m==0&&x<.538&&y>max(.34,min(.679,.31+(x-.2)*1.23)))m=4;
  if(x<.195&&y>.13&&m==0&&lum(dry)<.70)m=4;
  if((x<.368&&y<.477&&y>.013)||(x>.767&&y<.343)){
    float same=smoothstep(.62,.84,lum(dry))*smoothstep(.1,.7,abs(ice.r-ice.b)*2.);
    if(lum(dry)<.725||lum(ice)<.365||powder(p)>.56||same<.21)m=3;
    if(x<.165&&y>.348)m=4;
  }
  if(inside(p,vec4(.261,.466,.405,.657))>.5)m=5;
  float roofLine=.377+max(0.,abs(x-.326)-.036)*1.32;
  roofLine=min(roofLine,.448);
  if(inside(p,vec4(.235,.34,.427,.505))>.5&&y>roofLine-.027)m=2;
  bool tree=(x>.373&&x<.55&&y>.296&&y<.65&&(x>.423||y<.43||y>.50&&x>.397))
   ||(x<.100&&y>.14&&y<.384)||(x>.196&&x<.265&&y>.47&&y<.61)
   ||(x<.052&&y>.459&&y<.61);
  if(tree)m=6;
  if(inside(p,vec4(.163,.467,.192,.644))>.5||inside(p,vec4(.208,.676,.254,.831))>.5)m=9;
  if(inside(p,vec4(.247,.596,.296,.676))>.5)m=6;
  // The blue-white ink of winter marks regions which can actually hold snow.
  // Shaded vertical rock, exposed timber, sky and open water never fill.
  float cap=0.;
  if(m>=2&&m!=9){
    cap=powder(p);
    if(m==8&&y<.624)cap*=smoothstep(.755,.93,lum(ice));
    if(m==5)cap*=smoothstep(.622,.647,y);
    if(m==6)cap*=smoothstep(.815,.937,lum(ice));
    if(m==3)cap*=smoothstep(.716,.875,lum(ice));
  }
  // Thin tips catch first, deep banks after. A vertical distance to the
  // nearest exposed lip determines the build-up direction within a cap.
  float depth=0.;
  if(cap>.005) {
    float open=1.;
    for(int i=1;i<=9;i++){
      float a=float(i);
      open*=smoothstep(.20,.9,powder(p-vec2(.0,ix.y*a*(.60+a*.29))));
      depth+=open/9.;
    }
  }
  float n=.47*hash(p*vec2(67.,32.))+.30*hash(p*vec2(179.,69.))+.17*hash(p*vec2(413.,144.))+.06*hash(p/ix);
  float slope=smoothstep(.368,.483,y);
  float load=m==2?.015+.36*slope:m==3?.018:m==4?.154:m==7?.318:m==8?.133:.090;
  float need=clamp(load+.32*n+.295*depth+.068*(1.-cap)+.079*(1.-smoothstep(.58,.96,lum(ice)))-.072,.026,.909);
  // Bud clusters and turning leaves have coherent growth centres. Large and
  // small scales vary separately so a whole tree never changes at once.
  vec2 cell=p/ix/vec2(17.,14.);
  float bud=1.;
  // Continuous distance field, with independently placed blossom centres.
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 tile=floor(cell)+vec2(i,j);
    vec2 seed=tile+.13+.74*texture(randomTex,(tile+.5)/256.).rg;
    bud=min(bud,distance(cell,seed));
  }
  float rank=clamp(n*.51+bud*.40+hash(p*vec2(39.,12.))*.12,.0,1.);
  vec3 pink=texture(springInk,p).rgb,red=texture(autumnInk,p).rgb;
  // Hue isolates buds/leaves from the gaps between them. Nearby sky stays
  // on the same uninterrupted illumination field on both sides of a branch.
  float nearTree=max(crown(vec2(.447,.457),vec2(.094,.187)),
                     crown(vec2(.058,.249),vec2(.062,.135)));
  nearTree=max(nearTree,crown(vec2(.237,.527),vec2(.049,.089)));
  nearTree=max(nearTree,crown(vec2(.022,.55),vec2(.042,.095)));
  nearTree=max(nearTree,crown(vec2(.273,.635),vec2(.043,.068)));
  float bank=smoothstep(.503,.632,p.x)*smoothstep(.505,.602,p.y)*(1.-smoothstep(.635,.672,p.y));
  float nearWater=max(crown(vec2(.037,.96),vec2(.149,.22)),crown(vec2(.97,.948),vec2(.177,.22)));
  float canopy=max(nearTree,bank);
  float plants=max(redLeaf(pink),max(redLeaf(red),freshLeaf(dry)));
  float buds=canopy*plants;
  float lotus=nearWater*max(max(redLeaf(dry),freshLeaf(pink)),max(freshLeaf(dry),redLeaf(red)));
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
  vec2 p=pt;
  vec4 land=texture(sites,p);
  vec3 old=texture(fromScene,p).rgb;
  vec3 next=texture(toScene,p).rgb;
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
  float depth=smoothstep(.14,.64,p.y+.091*(.5-n))*(1.-smoothstep(.35,.63,p.x));
  float water=smoothstep(.632,.73,p.y+.033*(.5-f))*smoothstep(.46,.58,p.x)
        +(1.-smoothstep(.46,.58,p.x))*smoothstep(.765,.888,p.y+.025*(.5-f));
  float clock=mix(mix(dawn,shade,depth),lake,water);
  vec3 pigment=mix(old,next,clock);
  if(land.b>.001){
    float branch=sat(distance((p-vec2(.418,.607))*vec2(2.1,1.),vec2(0.))*2.10);
    float order=.61*rank+.24*branch+.15*n;
    float when=snowing?.058+.45*order:target==0?.24+.59*order:target==1?.12+.46*order:.08+.675*(.47+order-.58*branch);
    if(p.y>.72)when=(snowing?.205:target==1?.46:.315)+.266*rank+.149*(1.-smoothstep(.75,1.,p.y));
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
