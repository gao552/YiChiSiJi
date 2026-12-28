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
    ell(center,radius,material,n=14,m=9,rot=0,joint=0,sign=0) {
      const axis=(u,v)=>[cos(u*TAU)*sin(v*PI),cos(v*PI),sin(u*TAU)*sin(v*PI)];
      const rotate=([x,y,z])=>[x*cos(rot)-y*sin(rot),x*sin(rot)+y*cos(rot),z];
      this.grid(n,m,material,(u,v)=>{
        const p=rotate(axis(u,v).map((k,i)=>k*radius[i]));
        return [...p.map((k,i)=>k+center[i]),u,v,joint,sign];
      },(u,v)=>norm(rotate(axis(u,v).map((k,i)=>k/radius[i]))));
    }
    tube(p0,p1,p2,r0,r1,mat,s=0) {
      this.grid(9,5,mat,(t,v)=>{
        const c=p0.map((p,i)=>(1-t)**2*p+2*t*(1-t)*p1[i]+t*t*p2[i]);
        const r=mix(r0,r1,t);return [c[0]+r*cos(v*TAU),c[1]+r*sin(v*TAU),c[2],t,v,0,s];
      });
    }
    done(){return {v:new Float32Array(this.v),i:new Uint16Array(this.i),solid:this.solid??this.i.length};}
  }
  function fish(family) {
    const g=new Mesh();
    const gold=family===1,veil=family===2,medaka=family===3,guppy=family===4;
    const end=veil?.625:guppy?.62:gold?.61:.764;
    const radY=(gold?.181:medaka?.092:guppy?.105:veil?.100:.114);
    const radZ=gold?.139:medaka?.073:guppy?.078:veil?.076:.097;
    const top=gold?[.082,.51,.88,1.15,1.22,1.17,1.03,.82,.57,.32,.24]:
      [.070,.56,.77,.94,1,1,.88,.69,.49,.32,.28];
    const bottom=gold?[.063,.61,.89,.99,.95,.93,.86,.72,.57,.35,.20]:
      [.085,.67,.86,.985,.99,.88,.69,.49,.32,.24,.26];
    const width=[.14,.73,.91,1,1,.93,.78,.58,.39,.23,.20];
    function section(u) {
      const a=radY*spline(top,u),b=radY*spline(bottom,u);
      return {x:.34-end*u,ry:(a+b)/2,cy:(a-b)/2+(gold?.008:-.009)*u,rz:radZ*spline(width,u)};
    }
    g.grid(48,32,0,(u,v)=>{
      const q=section(u),a=v*TAU;
      return [q.x,q.cy+q.ry*cos(a),q.rz*sin(a),u,cos(a)];
    },(u,v)=>{
      const e=.002,p=section(u-e),q=section(u+e),r=section(u),c=cos(v*TAU),s=sin(v*TAU);
      const dx=(q.x-p.x),dy=(q.cy-p.cy)+(q.ry-p.ry)*c,dz=(q.rz-p.rz)*s;
      return norm([-(dy*c/r.ry+dz*s/r.rz)/dx,c/r.ry,s/r.rz]);
    });
    // Eyes sit on the curved cheeks, with a distinct iris, pupil and catchlight.
    const eu=gold?.154:.135,eq=section(eu),er=gold?.034:medaka?.029:guppy?.028:.021;
    for(const side of [-1,1]) {
      const ez=eq.rz*.96,ey=eq.cy+eq.ry*.18;
      g.ell([eq.x,ey,side*ez],[er*1.10,er,er*.74],1);
      g.ell([eq.x+.002,ey,side*(ez+.52*er)],[er*.78,er*.81,er*.36],2);
      g.ell([eq.x+.003,ey+.0004,side*(ez+.77*er)],[er*.59,er*.625,er*.23],3);
      g.ell([eq.x+.006,ey+er*.33,side*(ez+.96*er)],[er*.20,er*.21,er*.08],4,8,5);
      if(!gold&&!medaka&&!guppy) {
        g.tube([.316,-.019,.026*side],[.30,-.052,.057*side],[.252,-.059,.064*side],.0041,.0005,5,side);
        g.tube([.326,-.016,.016*side],[.328,-.04,.029*side],[.306,-.044,.047*side],.003,.0004,5,side);
      }
    }
    g.ell([.334,.000,.0],[.010,.009,.022],5,14,7);
    g.ell([.333,-.011,0],[.009,.006,.019],5,14,7,0,1);
    g.ell([.341,-.005,0],[.0036,.0028,.018],3,10,6);
    g.solid=g.i.length;
    const root=section(1);
    // Caudal fan. Material 6 uses (t, ray index) for the membranous rays.
    for(const leaf of (gold?[-1,1]:[0])){
      g.grid(19,32,6,(t,v)=>{
        const k=v*2-1,a=abs(k),f=veil?.395:gold?.40:guppy?.396:.256;
        const long=guppy?1-.32*a*a:gold?(.83+.17*a-.12*pow(a,8)):(.67+.41*pow(a,1.7)-.1*pow(a,16));
      const depth=guppy?.204:gold?.183:veil?.162:.140;
        let y=k*(.024*(1-t)+depth*t)+(gold?-.033:veil?-.022:.006)*t*t;
        const r=t*.01*sin(v*PI*11)*t;
      return [root.x+.025-f*long*t+r*.38+.036*pow(a,19)*t,root.cy+y+r*.24,
          leaf*(.14*t*t+.03*pow(k,2)*t)+.012*t*sin(v*PI*5),t,v,0,leaf];
      });
    }
    // Dorsal sail grows from the varying back profile, including the long
    // trailing filament in the veil variety.
    g.grid(16,22,7,(t,v)=>{
      const start=gold?.29:.32,q=section(mix(start,.83,v));
      let fin=spline([.02,.76,.99,.87,.68,.57,.53,.37,.29,.18,0],v);
      let height=fin*t*(gold?.152:veil?.102:guppy?.122:.082);
      return [q.x-t*(veil?.17:gold?.114:.073)*(.55+v*.68),q.cy+q.ry*.90+height,
        sin(v*TAU+.3)*t*.012,t,v,0,0];
    });
    g.grid(9,12,7,(t,v)=>{
      const q=section(.69+.21*v);
      return [q.x-t*.076,q.cy-q.ry*.92-.062*t*sin(v*PI),t*.004*sin(v*TAU),t,v];
    });
    // Each paired fin rotates about a separate root, not the centre of mass.
    for(const side of [-1,1]) for(const pelvic of [false,true]){
      g.grid(14,18,8,(t,v)=>{
        const root=section(pelvic?.56:.29),a=mix(.02,1.28,v),l=(.80+.20*sin(v*PI))*(pelvic?.088:veil?.207:.145);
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
    const head=round?[.08,.61,.84,.965,1,.986,.91,.74,.50,.215,.18]:
      betta?[.09,.64,.89,1,.99,.96,.84,.65,.49,.38,.32]:
      [.057,.30,.69,.941,1,.979,.917,.79,.52,.22,.146];
    const belly=discus?[.05,.60,.826,.937,1,.97,.88,.711,.40,.17,.14]:
      betta?[.086,.54,.95,1,.96,.88,.76,.61,.45,.37,.33]:
      [.07,.435,.758,.94,1,.955,.86,.696,.44,.195,.153];
    const girth=[.107,.524,.819,.955,1,.925,.78,.56,.36,.235,.19];
    const mouth=long?-.012:scalar?-.032:betta?.025:round?.006:-.035;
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
    const eu=long?.212:round?.161:betta?.143:.184,eq=section(eu);
    const er=cardinal?.042:betta?.025:clown?.031:.026;
    for(const side of [-1,1]){
      const y=eq.cy+eq.ry*(long?.33:.24),z=eq.rz*(long?.933:.966);
      for(const [dx,dy,dz,r,part] of [[0,0,0,1.18,1],[.02,0,.43,1,2],[.035,0,.71,.72,3],[.27,.34,1.025,.207,4]]){
        g.ell([eq.x+dx*er,y+er*dy,side*(z+er*dz)],[r*er,r*er,r*er*(part===1?.64:.46)],part,14,8);
      }
    }
    const tip=section(0);
    g.ell([tip.x,mouth+.003,0],[.009,.0065,.013],5,10,7);
    g.ell([tip.x,mouth-.007,0],[.008,.005,.012],5,10,7,0,1);
    g.ell([tip.x+.006,mouth-.0015,0],[.004,.0019,.011],3,10,6);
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
      const l=cardinal?.324:scalar?.246:.213,dy=cardinal?.197:scalar?.173:tang?.148:.127;
      const chord=cardinal?.43+.63*pow(a,1.85):tang?.85+.18*a*a:1-.22*pow(a,2.8);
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
    // Domed carapace, pale plastron and a separate lip.
    g.grid(48,19,10,(u,v)=>{
      const a=u*TAU,b=v*PI*.522;
      let x=sin(b)*cos(a),z=sin(b)*sin(a),rim=1+.013*cos(a*23)*pow(v,6);
      return [-.067+x*.343*rim, .211*cos(b)-.024+.017*x, .246*z*rim,x,z];
    },(u,v)=>norm([cos(u*TAU)*sin(v*PI*.522)/.343,cos(v*PI*.522)/.211,sin(u*TAU)*sin(v*PI*.522)/.246]));
    g.ell([-.067,-.046,0],[.346,.045,.249],11,40,10,.043);
    g.ell([-.05,-.052,0],[.289,.069,.20],12,26,9,.035);
    g.ell([.259,.003,0],[.126,.068,.072],13,21,10,.22,4);
    g.ell([.382,.045,0],[.136,.085,.093],13,22,11,.04,4);
    g.ell([.415,.006,0],[.099,.049,.080],12,18,8,.05,4);
    g.ell([.462,.020,0],[.056,.004,.069],3,12,6,0,4);
    g.ell([-.405,-.057,0],[.105,.027,.025],13,12,6,.14);
    for(const s of [-1,1]) {
      g.ell([.418,.072,.081*s],[.028,.026,.018],2,12,7,0,4,s);
      g.ell([.421,.072,.094*s],[.017,.018,.009],3,10,6,0,4,s);
      g.ell([.425,.078,.102*s],[.006,.006,.003],4,8,5,0,4,s);
      g.ell([.509,.053,.028*s],[.006,.006,.005],3,8,5,0,4,s);
      g.ell([.336,.064,.079*s],[.045,.009,.008],11,12,6,.12,4,s);
      for(const front of [0,1]) {
        const x=front?.135:-.268;
        g.grid(18,12,13,(t,v)=>{
          const a=v*TAU,d=sin(t*PI),fl=clamp(t);
          const l=(.063+.024*fl)*pow(max(0,d),.40);
          return [x+(front?.095:-.145)*t+cos(a)*l,-.043-.145*t+.032*sin(a)*d,
            s*(.113+.247*t+.020*sin(a)*d),t,v,front?5:6,s];
        });
        for(let j=-1;j<2;j++)g.ell([x+(front?.089:-.14)+.033*j,-.185,.349*s],[.009,.022,.018],11,7,4,.12,front?5:6,s);
      }
    }
    return g.done();
  }
  return family=>family===5?turtle():family>=6?ornamental(family):fish(family);
})();
