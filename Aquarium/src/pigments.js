'use strict';
// Species markings in body coordinates. A seed perturbs their spacing, pigment,
// edge, and tone without moving features such as the eye bar off the face.
Pond.ornamentalPigment=`
const vec3 pearl=vec3(.994,.977,.878), night=vec3(.097,.152,.177), lemon=vec3(1.,.782,.135);
const vec3 flame=vec3(.945,.348,.076), teal=vec3(.113,.737,.681), lapis=vec3(.091,.326,.612);
float band(float x,float middle,float width){
  return 1.-smoothstep(width-.010,width+.010,abs(x-middle));
}
float repeatBand(float x,float width){
  return 1.-smoothstep(width-.051,width+.051,abs(fract(x+.5)-.5));
}
float flecks(vec2 p,float r){
  p+=vec2(.12,.15)*(noise(p*.42)-.5);
  p.x+=.5*mod(floor(p.y),2.);
  float w=r*(.88+.22*hash(floor(p)));
  return 1.-smoothstep(w-.093,w+.093,length(fract(p)-.5));
}
vec3 eyespot(vec3 c,vec2 p,vec2 a,vec2 radii){
  float d=length((p-a)/radii);
  return mix(mix(c,pearl,1.-smoothstep(1.,1.11,d)),night,1.-smoothstep(.73,.85,d));
}
float paintedY(int k){
  float ry=k==26||k==30||k==31?.158:k==27?.191:k>=32&&k<=34?.317:.233;
  return local.y/ry;
}
vec3 butterfly(int k,vec2 p,float seed){
  float x=p.x,y=p.y,a=genes.y-.5,w=1.+a*.45;
  float bend=.018*sin(seed)+.012*a,edge=smoothstep(.17,.26,x);
  float stripe=x+.046*y*y+bend*y;
  float m=band(stripe,.191,.045*w);
  vec3 c=pearl;
  if(k==12){ // Ornate
    float t=x-y*(.206+bend);
    c=mix(c,lemon,max(1.-smoothstep(.15,.29,x),smoothstep(.79,1.14,abs(y))));
    float bars=repeatBand((t-.29)*7.4,.19*w)*smoothstep(.208,.248,t)*(1.-smoothstep(.99,1.02,t))*edge;
    c=mix(c,mix(flame,gold,.15+.2*a),bars);
    c=mix(c,night,max(m,band(stripe,.052,.022)*(1.-smoothstep(-.06,.2,y))));
  }else if(k==13){ // Copperband
    float t=x+bend*y;
    float d=min(min(abs(t-.21)-.021,abs(t-.392)-.04*w),min(abs(t-.602)-.045*w,abs(t-.817)-.067*w));
    c=mix(c,night,1.-smoothstep(.007,.016,d));
    c=mix(c,mix(gold,flame,.43+.27*y),1.-smoothstep(-.003,.004,d));
    c=mix(c,night,band(t,.943,.022));
    c=eyespot(c,p,vec2(.79,.704),vec2(.073*w,.227));
    if(y>.35&&x<.18)c=gold;
  }else if(k==14||k==23){ // Threadfin and vagabond
    float crossLine=x-.29*y-.44;
    float t=mix(x+.24*y,x-.35*y,step(0.,crossLine));
    float thin=repeatBand(t*(11.3+a*1.5)+sin(seed),.109*w);
    float tail=smoothstep(.61,.64,x+.147*y);
    c=mix(mix(c,night,thin*edge*.89),lemon,tail);
    c=mix(c,night,band(stripe,.181,.059*w));
    if(k==14)c=eyespot(c,p,vec2(.76,.751),vec2(.067,.199));
    else c=mix(c,night,max(band(x+.056*y*y,.89,.047*w),band(x+.07*y*y,.75,.009)));
  }else if(k==15){ // Raccoon mask
    c=mix(lemon,flame,smoothstep(-.44,1.1,y)*.83);
    float t=x+.06*y+.032*y*y;
    float lines=flecks(vec2(x-.249*y,y*.21)*vec2(10.,26.)+seed,.20*w)*smoothstep(.41,.48,x);
    c=mix(c,bronze,.7*lines);
    c=mix(c,pearl,band(t,.307,.057));
    c=mix(c,night,band(t,.191,.087*w)*smoothstep(-.67,-.26,y));
    c=mix(c,night,band(x-.158*y,.390,.064*w)*smoothstep(-.08,.03,y));
    c=mix(c,night,dotmask(p,vec2(.94,.09),vec2(.046,.38),0.));
  }else if(k==16){
    c=mix(mix(pearl,night,smoothstep(.08,.17,y-.54*x)),lemon,smoothstep(.304,.338,x-.05*y));
    c=eyespot(c,p,vec2(.758,-.773),vec2(.060,.196));
  }else if(k==17||k==19){
    if(k==17){
      float t=x-.146*y+bend*y*y;
      c=mix(c,lemon,smoothstep(.77,.795,x+.14*y));
      c=mix(c,night,max(max(band(t,.284,.099*w),band(t,.70,.097)),band(x-.14*y,.063,.041)));
    }else{
      c=mix(pearl,lemon,smoothstep(-1.3,-.15,y));
      float t=(x+.016*y*y+bend*y-.182)/.1235;
      c=mix(c,night,repeatBand(t,.195*w)*smoothstep(-.65,-.39,t));
    }
  }else if(k==18){
    c=mix(vec3(.663,.795,.862),lemon,1.-smoothstep(.22,.42,x+.19*y));
    c=mix(c,vec3(.15,.29,.424),repeatBand(y*(4.3+a)+x,.155)*smoothstep(.19,.33,x)*(1.-smoothstep(.0,.28,y)));
    vec2 q=(p-vec2(.648,.87))/vec2(.244+.03*a,.85);
    c=mix(c,pearl,1.-smoothstep(.99,1.06,length(q)));
    c=mix(c,night,1.-smoothstep(.835,.88,length(q)));
    c=mix(c,flame,smoothstep(.846,.91,x+.046*y));
  }else if(k==20){
    c=mix(vec3(.267,.393,.458),vec3(.798,.864,.874),flecks(vec2(x*20.,y*6.+seed+.77*x),.423));
    c=mix(c,flame,smoothstep(.722,.75,x+.12*y*y+bend*y));
    c=mix(pearl,c,edge);c=eyespot(c,p,vec2(.368,.891),vec2(.118,.355));
    c=mix(c,pearl,band(stripe,.19,.053));c=mix(c,night,m);
  }else if(k==21){
    c=mix(vec3(.828,.914,.943),vec3(.127,.278,.472),repeatBand((x-.228*abs(y+bend))*(17.+3.*a),.123*w)*edge);
    c=mix(c,lemon,smoothstep(.83,1.09,abs(y)));
    c=mix(c,night,max(m,smoothstep(.923,.942,x)));
  }else{
    c=mix(vec3(1.,.946,.718),gold,smoothstep(.24,.98,x));
    c=mix(c,bronze,.22*(band(stripe,.401,.043*w)+band(stripe,.69,.066*w)));
    c=mix(c,mix(night,lapis,.42*smoothstep(.0,.89,y)),max(m,1.-smoothstep(.03,.058,x)));
  }
  return c;
}
vec3 scalesOf(int k,vec2 p,float seed){
  if(k<=23)return butterfly(k,p,seed);
  float x=p.x,y=p.y,a=genes.y-.5,w=1.+.47*a;
  float t=x+.046*y*y+.02*sin(seed)*y,occ=band(t,.181,.044*w);
  float dr=noise(p*vec2(9.,3.)+seed);
  vec3 c=ivory;
  if(k==24){
    c=mix(flame,vec3(.992,.074,.018),smoothstep(-.4,.87,y));
    c=mix(c,night,max(dotmask(p,vec2(.335,.32),vec2(.072,.461),.17*(dr-.5)),
        repeatBand((t-.53)*(7.5+a),.13*w)*smoothstep(.45,.48,x)*smoothstep(-.54,.17,y)));
    c=mix(c,lapis,smoothstep(.92,1.13,abs(y)));
  }else if(k==25){
    float arc=length((p-vec2(.805,.03))/vec2(.66,2.12));
    vec3 young=mix(night,lapis,.51+.4*y);
    young=mix(young,pearl,repeatBand(arc*(5.+a),.13*w));
    vec3 old=mix(lapis,lemon,repeatBand((y-.52*x-.16*x*x)*6.2,.21*w));
    old=mix(old,teal,.34*(1.-smoothstep(.31,.392,x)));
    old=mix(old,night,max(band(x+.094*y,.185,.071),band(x+.046*y,.384,.065)*smoothstep(.81,1.11,1.-y)));
    c=mix(young,old,smoothstep(.31,.93,genes.w+.085*(dr-.5)));
  }else if(k==26){
    c=mix(vec3(.992,.196,.012),flame,.6+.31*y);
    float d=min(abs(x-.28-.055*y*y)-.057*w,abs(x-.602+.059*(1.-abs(y)))-.058-.018*(1.-abs(y)));
    d=min(d,abs(x-.90)-.037*smoothstep(.18,.55,genes.w));
    c=mix(c,night,1.-smoothstep(.009,.024,d));
    c=mix(c,pearl,1.-smoothstep(-.004,.006,d));
  }else if(k==27){
    c=mix(vec3(.037,.604,1.),vec3(.019,.148,.822),smoothstep(-.94,.57,y));
    float black=max(smoothstep(.19,.27,x)*smoothstep(.27,.35,y+.65*x),
      smoothstep(.7,.74,y+.47*x)*(1.-smoothstep(.05,.096,x)));
    float blue=dotmask(p,vec2(.526,.36),vec2(.17+.044*a,.251),.03*sin(seed));
    c=mix(c,night,black*(1.-blue));c=mix(c,lemon,smoothstep(.82,.84,x-.18*abs(y)));
  }else if(k==28){
    c=mix(vec3(1.,.69,.0),lemon,.48+.47*y);
    c=mix(c,pearl,.25*band(y,.047,.035*w)*smoothstep(.35,.71,x));
    c=mix(c,pearl,dotmask(p,vec2(.855,.0),vec2(.051,.116),0.));
  }else if(k==29){
    float bar=(x+.03*y*y-.186)*6.42;
    c=mix(c,vec3(.334,.149,.068),repeatBand(bar,.29*w));
    c=mix(c,gold,.71*repeatBand(bar*3.,.15)*smoothstep(.21,.39,x));
    c=mix(c,pearl,.48*flecks(vec2(x*21.,y*5.)+seed,.20));
  }else if(k==30){
    float ribbon=sin(x*18.+seed+y*4.+sin(x*6.-y*4.))+sin(10.*y+dr*3.-x*16.);
    c=mix(vec3(.96,.27,.05),vec3(.001,.175,.288),smoothstep(-.49,-.28,ribbon+.25*a));
    c=mix(c,teal,smoothstep(.01,.24,ribbon+.31*a));
    c=mix(c,lapis,smoothstep(1.06,1.37,ribbon));
  }else if(k==31){
    float z=max(occ,max(band(t,.467,.055*w),band(t,.806,.052)));
    c=mix(vec3(.735,.798,.887),night,z);
    c=mix(c,pearl,flecks(p*vec2(10.,3.)+seed,.242));
  }else if(k>=32&&k<=34){
    float maze=(y+sin(x*15.+seed)*.12+sin(y*12.+x*25.)*.051+dr*.25);
    if(k==32)c=mix(vec3(.128,.635,.96),vec3(.27,.984,.947),.54+.21*cos(maze*26.)+.20*y);
    if(k==33)c=mix(vec3(.778,.092,.028),teal,smoothstep(-.28,.21,sin(maze*(25.+a*6.))));
    if(k==34)c=mix(vec3(.879,.114,.097),pearl,smoothstep(.42,.64,noise(p*vec2(18.,5.)+seed)+.09*a));
    c=mix(c,night,.22*repeatBand(x*9.,.12)*(1.-smoothstep(.71,.89,genes.w)));
    c=mix(c,night,band(t,.159,.032*w)*.59);
    c=mix(c,scarlet,smoothstep(.86,1.05,abs(y))*.76);
  }else if(k==35||k==36){
    if(k==35){
      c=mix(pearl,vec3(.449,.566,.671),.44+.34*y);
      c=mix(c,night,max(occ,repeatBand((t-.42)*4.25,.189*w)*smoothstep(.29,.32,x)));
    }else{
      c=mix(c,flame,smoothstep(.42,.57,dr+.46-.73*x+.16*y));
      c=mix(c,night,smoothstep(.65,.75,noise(p*vec2(8.,2.)-seed)+a*.13));
    }
  }else if(k==37){
    c=mix(vec3(.158,.055,.455),vec3(.023,.679,.951),smoothstep(.24,.73,dr));
    c=mix(c,teal,.59*flecks(p*vec2(23.,4.)+seed,.33));
  }else if(k==38){
    c=mix(pearl,vec3(.978,.125,.266),smoothstep(.31,.47,dr+a*.17));
    c=mix(c,lapis,smoothstep(.541,.741,noise(p*vec2(12.,4.)-seed)));
  }else if(k==39)c=mix(pearl,vec3(.083,.213,.452),repeatBand(y*2.9+.15*sin(x*3.+seed),.227*w));
  else if(k==40){
    c=mix(pearl,vec3(.954,.378,.24),.60+.29*y);
    c=mix(c,night,smoothstep(.496,.52,t)*(1.-smoothstep(.15,.18,abs(y+.042)-(.93-x)*.85)));
  }else if(k==41){
    c=mix(pearl,teal,smoothstep(.08,.65,x));
    c=mix(c,lapis,flecks(p*vec2(10.,2.)+seed,.35)*smoothstep(.42,.47,x));
  }else if(k==42||k==44){
    c=mix(pearl,vec3(.179,.320,.478),smoothstep(-.47,.17,y)*smoothstep(.18,.27,x));
    float marking=k==42?1.-smoothstep(-.57,-.42,y+dr*.15):smoothstep(.52,.61,noise(vec2(x*6.,y*1.1)+seed)+y*.18);
    c=mix(c,flame,marking);
    c=mix(c,night,.41*(1.-flecks(p*vec2(17.,3.5),.41))*smoothstep(.2,.29,x));
  }else if(k==43||k==45){
    float clouds=noise(p*vec2(5.,1.48)+seed)+.36*dr+(k==45?.29:.06)*y;
    c=mix(c,k==43?night:flame,smoothstep(.675,.768,clouds+a*.14));
  }else if(k==46){
    c=mix(c,night,max(dotmask(p,vec2(.152,.28),vec2(.108,.56),.24*dr),
        max(smoothstep(.744,.812,x+dr*.10),smoothstep(.74,.81,y+dr*.21))));
  }else if(k==47){
    c=mix(pearl,vec3(1.,.203,.32),smoothstep(.455,.79,dr+.13*y+a*.25));
  }
  return c;
}
vec3 finInk(int k,float u,float v,float seed){
  float y=local.y,a=genes.y-.5;
  vec3 c=pearl;
  if(part==7&&k>=12&&k<=36){
    // Project the flank pattern across the fin roots to meet the stripes.
    float x=(.40-local.x)/(k==31?.668:k==35||k==36?.699:.757);
    c=scalesOf(k,vec2(x,clamp(paintedY(k),-1.24,1.24)),seed);
    if(k==17&&y>.274)c=pearl;
    if(k==14||k==16||k==21||k==23||k==22)c=mix(c,lemon,smoothstep(.56,.96,u));
    if(k==13)c=mix(c,flame,smoothstep(.68,.95,u));
    if(k==24)c=mix(flame,lapis,smoothstep(.41,.69,u));
    if(k==26)c=flame;
    if(k==27)c=lapis;
    if(k==29)c=mix(bronze,gold,.83*repeatBand(v*17.+.26*u,.13));
    if(k==31)c=mix(night,pearl,flecks(uv*vec2(6.,11.)+seed,.22));
    if(k==35)c=mix(c,night,.37);
  }else if(part==6){
    if(k==12)c=mix(lemon,night,max(band(u,.54,.078),band(u,.90,.052)));
    if(k==13||k==20)c=mix(flame,pearl,smoothstep(.22,.84,u));
    if(k==15||k==16||k==17||k==22||k==28||k==29)c=lemon;
    if(k==19||k==23)c=mix(lemon,night,band(u,k==19?.212:.663,.094));
    if(k==21)c=mix(night,lemon,smoothstep(.54,.67,u));
    if(k==24||k==26||k==40)c=flame;
    if(k==25)c=mix(lapis,lemon,smoothstep(.37,.87,genes.w));
    if(k==27)c=mix(lemon,night,smoothstep(.36,.43,abs(v-.5)));
    if(k==30)c=mix(flame,teal,repeatBand(v*5.+.23*sin(u*7.),.222));
    if(k==31)c=mix(night,pearl,flecks(uv*vec2(6.,9.)+seed,.237));
    if(k==35)c=mix(pearl,night,repeatBand(u*6.+.19*sin(v*6.),.108)*.56);
    if(k==39)c=mix(pearl,lapis,.59*repeatBand(v*4.,.214));
  }else c=(k<=24||k==26||k==28)?gold:pearl;
  if(k==37||k==38){
    float r=v+.042*sin(5.*u+v*12.);
    c=k==37?mix(vec3(.129,.04,.493),lapis,smoothstep(.09,.49,u)):
      mix(vec3(.961,.059,.213),lapis,smoothstep(.54,.72,noise(vec2(u*4.,r*6.)+seed)));
    c=mix(c,k==37?teal:pearl,.64*repeatBand(r*(19.+a*7.)+seed,.168)*smoothstep(.17,.92,u));
    c=mix(c,k==37?teal:pearl,smoothstep(.81+.06*sin(v*21.+seed),.987,u));
  }
  if(k==41)c=mix(teal,night,flecks(vec2(u*7.,v*11.)+seed,.254+.11*a));
  if(k==42&&part==8)c=scarlet;
  if(k==43||k==46)c=mix(night,pearl,smoothstep(.15,.85,u));
  if(k==45||k==47)c=mix(k==45?flame:vec3(.996,.453,.55),pearl,smoothstep(.09,.42,u));
  if(part!=8&&(k==26||k==12||k==22))c=mix(c,night,smoothstep(.861,.931,u));
  return c;
}
`;
