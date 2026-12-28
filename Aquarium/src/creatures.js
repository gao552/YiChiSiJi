'use strict';
// Fish point along local +X. Y points up. Z is across the two flanks.
// Cross-sections and fins are generated once for each anatomical family.
// They share a travelling spine and use separate joint weights when swimming.
Pond.mesh = (() => {
  const {PI,TAU,clamp,mix}=Pond, {cos,sin,sqrt,pow,abs,max,min}=Math;
  function spline(curve,t) {
    const a=clamp(t)*(curve.length-1), k=min(Math.floor(a),curve.length-2),u=a-k;
    const p=curve[max(k-1,0)],q=curve[k],r=curve[k+1],s=curve[min(curve.length-1,k+2)];
    return q+.5*u*((r-p)+u*(2*p-5*q+4*r-s+u*(3*(q-r)+s-p)));
  }
  function norm(v) {const d=Math.hypot(...v)||1;return v.map(c=>c/d);}
  function cross(a,b) {return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  class Mesh {
    constructor(){this.v=[];this.i=[];}
    grid(n,m,material,fn,normalFn) {
      const base=this.v.length/11;
      for(let a=0;a<=n;a++) for(let b=0;b<=m;b++) {
        const u=a/n,v=b/m,pos=fn(u,v);
        const normal=normalFn ? normalFn(u,v) : norm(cross(sub(fn(u+.001,v),fn(u-.001,v)),sub(fn(u,v+.001),fn(u,v-.001))));
        this.v.push(...pos.slice(0,3),...normal,pos[3]??u,pos[4]??v,material,pos[5]??0,pos[6]??0);
        let q=base+a*(m+1)+b;
        if(a<n&&b<m)this.i.push(q,q+m+1,q+1,q+1,q+m+1,q+m+2);
      }
    }
    tube(p0,p1,p2,r0,r1,mat,s=0) {
      this.grid(9,5,mat,(t,v)=>{
        const c=p0.map((p,i)=>(1-t)**2*p+2*t*(1-t)*p1[i]+t*t*p2[i]);
        const r=mix(r0,r1,t);return [c[0]+r*cos(v*TAU),c[1]+r*sin(v*TAU),c[2],t,v,0,s];
      });
    }
    // Reuse the end rings of the body. A short rounded muzzle and tail
    // root close the profile when a fish turns head-on to the viewer.
    caps(n,m,section) {
      for(const u of [0,1]){
        const q=section(u),sign=u?-1:1,tip=this.v.length/11,base=u*n*(m+1);
        this.v.push(q.x+sign*q.rz*.67,q.cy,0,sign,0,0,u,0,0,0,0);
        for(let i=base;i<base+m;i++){
          if(u)this.i.push(tip,i+1,i);
          else this.i.push(tip,i,i+1);
        }
      }
    }
    done(){return {v:new Float32Array(this.v),i:new Uint16Array(this.i),solid:this.solid??this.i.length};}
  }
  function fish(family) {
    const g=new Mesh();
    const gold=family===1,veil=family===2,medaka=family===3,guppy=family===4;
    const carp=family===0||veil;
    const end=veil?.675:guppy?.62:gold?.565:.764;
    const radY=(gold?.209:medaka?.087:guppy?.098:veil?.093:.108);
    const radZ=gold?.139:medaka?.073:guppy?.078:veil?.076:.097;
    const top=gold?[.067,.326,.487,.658,.957,1.10,1.15,1.11,.95,.67,.354]:
      carp?[.145,.573,.814,.963,1.04,.98,.813,.60,.394,.243,.167]:
      [.105,.544,.822,.964,1,1,.946,.796,.635,.46,.42];
    const bottom=gold?[.088,.45,.67,.838,.963,1.04,1.11,1.12,1.038,.792,.272]:
      carp?[.145,.715,.936,1.013,1.008,.889,.688,.477,.296,.214,.165]:
      [.08,.563,.798,.957,.986,.91,.847,.763,.57,.447,.36];
    const width=[.14,.73,.91,1,1,.93,.78,.58,.39,.23,.20];
    function section(u) {
      const a=radY*spline(top,u),b=radY*spline(bottom,u);
      return {x:.34-end*u,ry:(a+b)/2,cy:(a-b)/2+(gold?.008:-.009)*u,rz:radZ*spline(width,u)};
    }
    g.grid(carp?64:48,carp?40:32,0,(u,v)=>{
      const q=section(u),a=v*TAU;
      return [q.x,q.cy+q.ry*cos(a),q.rz*sin(a),u,cos(a)];
    },(u,v)=>{
      const e=.002,p=section(u-e),q=section(u+e),r=section(u),c=cos(v*TAU),s=sin(v*TAU);
      const dx=(q.x-p.x),dy=(q.cy-p.cy)+(q.ry-p.ry)*c,dz=(q.rz-p.rz)*s;
      return norm([-(dy*c/r.ry+dz*s/r.rz)/dx,c/r.ry,s/r.rz]);
    });
    g.caps(carp?64:48,carp?40:32,section);
    // The painted eyes and operculum lie on the face itself. Mouth movement
    // follows the jaw in the vertex shader. Only the barbels leave the skin.
    if(carp)for(const side of [-1,1]){
      g.tube([.326,-.012,.029*side],[.310,-.062,.064*side],[.294,-.081,.079*side],.0045,.0006,5,side);
      g.tube([.33,-.013,.019*side],[.329,-.036,.046*side],[.316,-.051,.056*side],.003,.0004,5,side);
    }
    g.solid=g.i.length;
    const root=section(1);
    if(carp){
      // Two separately cambered lobes, swept back from the peduncle.
      for(const side of [-1,1])g.grid(38,14,6,(t,v)=>{
        const [x,a,b]=Pond.ink.tail(t,side);
        const length=(veil?.573:.491)*(x-1401)/739*(side<0?.887:1.);
        const width=(b-a)*(.60+.36*(1-t)**4);
        const arc=(410-.5*(a+b)+width*(v-.5))*(veil?.000661:.000516)*(side<0?.832:1.);
        const flute=.005*sin(v*PI*8+2.1*t)*t*t;
        return [root.x+.021-length+flute-.028*t*t*sin(v*PI),root.cy+arc+.016*t+.011*t*sin(t*TAU),
          side*(.015*t*sin(v*PI)+flute),t,v,0,side];
      });
      // A pair of short streamers between the main rays.
      for(const side of [-1,1])g.grid(16,5,6,(t,v)=>{
        const lift=side*((.008+.004*sin(PI*t))*(1-t)*v+.037*t*t);
        return [root.x+.009-(.217+.025*side)*t,root.cy+lift+.011*sin(t*PI),
          .014*t*t*side,t,v,0,0];
      });
      // Tapered dorsal and anal fins with a swept leading ray.
      for(const dorsal of [true,false]){
        g.grid(19,26,7,(t,v)=>{
          const q=section(dorsal?.338+.418*v:.697+.134*v);
          const rim=spline([.96,.918,.676,.64,.414,.353,.217,.332,.21,.242,.11],v);
          const h=(dorsal?(veil?.112:.094):.052)*rim;
          const drag=(dorsal?.163:.119)*t*(.85+.28*v+.086*sin(6.4*PI*v+1.3));
          return [q.x-drag,q.cy+(dorsal?1:-1)*(.94*q.ry+h*t+.010*t*sin(v*12.+2.6*t)),
            t*.013*sin(6*v+2*t),t,v,0,dorsal?1:-1];
        });
      }
      // Paired pectoral and pelvic fins. Each leaf has an attached root,
      // a cambered lifting surface and a pointed, free trailing edge.
      for(const side of [-1,1])for(const pelvic of [false,true]){
        const q=section(pelvic?.579:.293);
        g.grid(24,18,8,(t,v)=>{
          const span=(pelvic?.158:veil?.286:.206);
          const arch=pow(max(0,sin(t*PI)),.79),s=v-.5;
          const edge=(.036*(1-t)+.051*arch)*(pelvic?.55:1);
          const fall=pelvic?.077+.058*t:.042+.145*t+.014*sin(PI*1.67*t);
          return [q.x-span*t+.55*s*edge,q.cy-fall-s*edge,
            side*(q.rz*(pelvic?.50:.913)+span*(.44*t+.11*arch*sin(PI*v))),t,v,pelvic?3:2,side];
        });
      }
      return g.done();
    }
    // Caudal fan. Material 6 uses (t, ray index) for the membranous rays.
    for(const leaf of (gold?[-1,1]:[0])){
      g.grid(19,32,6,(t,v)=>{
        const k=v*2-1,a=abs(k),f=gold?.40:guppy?.396:.256;
        const long=guppy?1-.32*a*a:gold?(.818+.248*a-.168*pow(a,8)):(.67+.41*pow(a,1.7)-.1*pow(a,16));
        const depth=guppy?.204:gold?.183:.140;
        let y=k*(.024*(1-t)+depth*t)+(gold?-.033:.006)*t*t;
        const r=t*t*((gold?.018:.009)*sin(v*PI*11)+(gold?.035*sin(v*PI*4+t*1.7):0));
        return [root.x+.025-f*long*t+r*.38+.036*pow(a,19)*t,root.cy+y+r*.39,
          leaf*(.161*t*t+.04*pow(k,2)*t)+.012*t*sin(v*PI*5),t,v,0,leaf];
      });
    }
    // Dorsal sail grows from the arch of the back.
    g.grid(16,22,7,(t,v)=>{
      const start=gold?.29:.32,q=section(mix(start,.83,v));
      let fin=spline([.02,.76,.99,.87,.68,.57,.53,.37,.29,.18,0],v);
      let height=fin*t*(gold?.152:guppy?.122:.082);
      return [q.x-t*(gold?.114:.073)*(.55+v*.68),q.cy+q.ry*.90+height,
        sin(v*TAU+.3)*t*.012,t,v,0,0];
    });
    g.grid(9,12,7,(t,v)=>{
      const q=section(.69+.21*v);
      return [q.x-t*.076,q.cy-q.ry*.92-.062*t*sin(v*PI),t*.004*sin(v*TAU),t,v];
    });
    // Each paired fin rotates about a separate root, not the centre of mass.
    for(const side of [-1,1]) for(const pelvic of [false,true]){
      g.grid(14,18,8,(t,v)=>{
        const root=section(pelvic?.56:.29),a=mix(.02,1.28,v),l=(.80+.20*sin(v*PI))*(pelvic?.088:.145);
        const reach=(.44+.56*pow(max(0,t),.68))*t;
        return [root.x-.018*v-t*l*cos(a),root.cy-root.ry*(pelvic?.46:.18)-v*.019-l*(pelvic?.91:.61)*sin(a)*t,
          side*(root.rz*(pelvic?.38:.82)+reach*l*(.63+.32*sin(v*PI))),t,v,pelvic?3:2,side];
      });
    }
    return g.done();
  }
  // Laterally compressed reef fish, discus, freshwater angels and long-fin
  // bettas. Every fin grows from a cross-section of the same moving body.
  function ornamental(family){
    const g=new Mesh();
    const copper=family===7,thread=family===8,rocket=family===9,banner=family===10;
    const angel=family===11,clown=family===12,tang=family===13,sail=family===14;
    const cardinal=family===15,discus=family===16,scalar=family===17,betta=family===18;
    const long=copper||rocket,round=discus||angel||clown,finny=banner||sail||scalar||cardinal;
    const height=betta?.099:clown?.151:cardinal?.16:tang?.191:discus?.321:scalar?.243:angel?.216:banner?.248:.231;
    const wide=betta?.070:clown?.104:cardinal?.065:tang?.086:discus?.097:.081;
    const nose=betta?.32:.40,span=betta?.569:cardinal?.668:scalar?.699:.757;
    const head=round?[.081,.539,.826,.947,1,.987,.932,.817,.58,.296,.189]:
      betta?[.09,.64,.89,1,.99,.96,.84,.65,.49,.38,.32]:
      [.051,.206,.619,.851,.971,1,.97,.881,.687,.388,.17];
    const belly=discus?[.05,.60,.826,.937,1,.97,.88,.711,.40,.17,.14]:
      betta?[.086,.54,.95,1,.96,.88,.76,.61,.45,.37,.33]:
      [.056,.284,.604,.814,.924,.976,1,.912,.733,.397,.162];
    const girth=[.107,.524,.819,.955,1,.925,.78,.56,.36,.235,.19];
    const mouth=long?-.019:scalar?-.026:betta?.017:round?.008:-.030;
    function section(u){
      const flare=pow(max(0,1-u/.23),2.2);
      const top=height*spline(head,u),bottom=height*spline(belly,u);
      return {x:nose-span*u+(rocket?.156:copper?.095:0)*flare,
        cy:(top-bottom)*.5+mouth*flare,ry:(top+bottom)*.5,rz:wide*spline(girth,u)};
    }
    g.grid(54,32,0,(u,v)=>{
      const q=section(u),c=cos(v*TAU);
      return [q.x,q.cy+q.ry*c,q.rz*sin(v*TAU),u,c];
    });
    g.caps(54,32,section);
    g.solid=g.i.length;
    const root=section(1);
    g.grid(20,40,6,(t,v)=>{
      const k=v*2-1,a=abs(k),wave=sin(34*v+2*t)*t*t;
      if(betta){
        // Half-moon fan with a ruffled edge and uneven radial pleats.
        const angle=k*1.50,r=.36*t*(1+.022*wave+.024*sin(65*v+t));
        return [root.x+.024-r*cos(angle)-.038*t,root.cy+.026*k*(1-t)+r*.79*sin(angle),
          .036*t*sin(28*v+t*1.4)+.011*t*sin(55*v),t,v];
      }
      const l=cardinal?.349:scalar?.257:.221,dy=cardinal?.197:scalar?.173:tang?.148:.127;
      const chord=cardinal?.42+.65*pow(a,1.85):tang?.785+.214*a*a:1-.32*pow(a,2.57)+.048*sin(PI*a);
      return [root.x+.028-t*l*chord+.003*wave,root.cy+k*mix(root.ry*.78,dy,t),
        .010*t*sin(16*v),t,v];
    });
    // Free edges described independently so the sail, paired sickles and
    // dorsal pennant keep their own profiles even when seen mid-turn.
    for(const sign of [-1,1]){
      const dorsal=sign>0;
      const high=scalar?[0,.076,.19,.272,.23,.146,.101,.059,.047,.026,0]:
        cardinal?(dorsal?[0,.142,.172,.091,.01,.104,.162,.092,.044,.015,0]:
        [0,.16,.137,.10,.08,.054,.047,.035,.018,.01,0]):
        sail?[0,.079,.152,.195,.199,.194,.182,.175,.166,.138,0]:
        betta?[0,.091,.123,.131,.139,.145,.162,.174,.165,.122,.018]:
        banner&&dorsal?[0,.048,.088,.114,.089,.066,.072,.085,.119,.121,0]:
        discus?[0,.028,.044,.052,.057,.062,.068,.078,.091,.092,0]:
        clown?[0,.04,.059,.052,.042,.035,.055,.063,.06,.039,0]:
        [0,.036,.064,.081,.086,.09,.104,.121,.133,.114,0];
      const start=dorsal?(betta?.37:clown?.20:.185):betta?.28:scalar?.42:clown?.56:.39;
      g.grid(14,40,7,(t,v)=>{
        const q=section(mix(start,.933,v)),curve=spline(high,v);
        const h=curve*(dorsal||scalar||sail||betta?1:.84);
        const lean=betta?.25:scalar?.20:cardinal?.146:finny?.069:.068;
        const ray=(.17+.83*sin(v*PI*.87))*(betta?(.52+v):1.);
        const edge=sin(v*(betta?50:92)+t*.3)*t*t;
        return [q.x-t*lean*ray,q.cy+sign*(q.ry*.90+(h+edge*(betta?.009:.002))*t),
          (.008*sin(v*11)+edge*(betta?.02:.002))*t,t,v,0,sign];
      });
    }
    if(banner||thread){
      // A trailing dorsal filament with a broad base and a fine tip.
      const q=section(banner?.36:.735);
      g.grid(30,4,7,(t,v)=>{
        const r=(banner?.057:.023)*pow(max(0,1-t),1.4);
        return [q.x-(banner?.62:.36)*t*(.32+.68*t)+r*(2*v-1),
          q.cy+.96*q.ry+(banner?.365:.143)*sin(2.03*t),.009*sin(t*6),t,.24+v*.38,0,1];
      });
    }
    for(const side of [-1,1]){
      for(const pelvic of [false,true]){
        const q=section(pelvic?.424:.33);
        g.grid(12,15,8,(t,v)=>{
          const a=.09+v*1.14,reach=(pelvic?(cardinal?.193:.103):.146)*(.78+.22*sin(v*PI))*t;
          return [q.x-reach*cos(a)-.023*v,q.cy-q.ry*(pelvic?.75:.08)-v*.024-reach*sin(a)*(pelvic?1.:.59),
            side*(q.rz*(pelvic?.39:.92)+reach*(pelvic?.42:.74)),t,v,pelvic?3:2,side];
        });
      }
      if(scalar||discus||betta){
        const q=section(.32);
        g.grid(20,3,8,(t,v)=>[q.x-.17*t*t-(betta?.08:.012)*t+(v-.5)*(.021-.016*t),
          q.cy-q.ry*.87-(scalar?.34:betta?.109:.122)*t,
          side*(.037+t*.043),t,v,3,side]);
      }
    }
    return g.done();
  }
  function turtle() {
    const g=new Mesh();
    // Trace the domed carapace and the moving neck independently. The shell
    // rolls as a unit but the neck can extend and the four feet paddle.
    function volume(part,xs,top,bottom,width,bone=0){
      g.grid(38,28,part,(u,v)=>{
        const c=cos(v*TAU),x=spline(xs,u);
        const y=mix(spline(bottom,u),spline(top,u),.5+.5*c);
        return [(x-894)*.000608,(433-y)*.000587,spline(width,u)*sin(v*TAU),x,y,bone];
      });
    }
    volume(10,[217,270,361,490,625,769,917,1058,1174,1284,1350],
      [425,378,303,199,136,110,116,154,212,304,350],
      [437,473,506,535,556,563,552,528,482,426,357],
      [.001,.088,.164,.219,.247,.253,.24,.202,.157,.087,.001]);
    volume(12,[309,465,631,845,1014,1147,1279],
      [481,475,477,456,451,413,399],[482,525,600,620,613,561,402],
      [.003,.127,.191,.206,.199,.143,.002]);
    volume(13,[1225,1336,1407,1454,1513,1587,1643,1693,1710],
      [457,384,337,275,237,196,187,194,232],
      [461,507,491,477,421,366,333,288,241],
      [.002,.062,.067,.069,.073,.079,.066,.043,.002],4);
    volume(13,[62,138,210,260,307],[456,451,420,432,447],[457,476,486,488,452],[0,.012,.024,.021,.001]);
    for(const side of [-1,1])for(const front of [0,1]){
      const x0=front?.134:-.263;
      g.grid(22,24,13,(t,v)=>{
        const u=clamp(t),c=cos(v*TAU),s=sin(v*TAU);
        const radius=spline([.036,.061,.057,.045,.048,.063,.043,.0],u);
        const reach=front?.114*u+.039*sin(u*PI):-.147*u;
        const web=.018*pow(u,6)*(.5+.5*cos(c*PI*3.9));
        const tx=front?1200+58*sin(u*PI)+65*c-24*u:522-117*u+63*c;
        const ty=front?535+204*u-26*c:580+149*u-28*c;
        return [x0+reach+radius*c,-.041-.128*u-web+.042*s*sin(PI*t),
          side*(.108+.207*u+.028*s*sin(PI*t)),tx,ty,front?5:6,side];
      });
    }
    return g.done();
  }
  return family=>family===5?turtle():family>=6?ornamental(family):fish(family);
})();
