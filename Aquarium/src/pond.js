'use strict';
const Pond = (() => {
  const PI=Math.PI, TAU=PI*2, {abs,min,max,sin,cos,atan2,hypot,exp,floor}=Math;
  const clamp=(x,a=0,b=1)=>max(a,min(x,b));
  const mix=(a,b,t)=>a+(b-a)*t;
  const approach=(a,b,rate,dt)=>mix(a,b,1-exp(-dt*rate));
  const angle=(x)=>atan2(sin(x),cos(x));
  function randomSeed(seed) {
    return ()=>{seed |= 0;seed = seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);
      t=(t+Math.imul(t^t>>>7,61|t))^t;return ((t^t>>>14)>>>0)/4294967296;};
  }
  const types = [
    // species, painting, mesh, adult length, cruising speed, tail beats/sec
    ['红白锦鲤',0,0,158,42,1.03,'绯红成岛，白底如雪'],
    ['黄金锦鲤',1,0,144,43,1.14,'日光下鳞片泛金'],
    ['昭和三色',2,0,155,39,1.06,'墨斑间有红白相映'],
    ['丹顶锦鲤',3,0,152,41,1.03,'一抹朱砂落在额间'],
    ['朱砂琉金',4,1,114,32,1.28,'圆身双尾，游速舒缓'],
    ['月白蝶鲤',5,2,187,38,0.92,'银白长鳍，舒展如绢'],
    ['墨龙睛',6,1,106,29,1.17,'墨黑鱼身，尾缘透金'],
    ['青鳉',7,3,49,51,2.04,'银青小鱼，喜结伴巡游'],
    ['红莲灯',8,3,53,57,2.16,'水中一笔蓝光与朱红'],
    ['锦尾孔雀',9,4,79,44,1.67,'扇尾上点缀蓝金色斑'],
    ['草龟',10,5,105,22,0.52,'划动四足，偶尔浮上水面'],
    ['橘红和金',11,0,115,47,1.36,'朱橘小鱼，灵动好食']
  ].map(([name,kind,mesh,length,speed,beat,caption])=>({name,kind,mesh,length,speed,beat,caption}));
  const defaultStock=[0,1,2,11,0,1,4,3,11,10,7,7,7,7,7,7];
  const seasons=['spring','summer','autumn','winter'];
  const seasonLabel=['春','夏','秋','冬'];
  const nowSeason=()=>floor(((new Date().getMonth()+10)%12)/3);
  const defaults=()=>({
    version:1,season:1,cycle:180,duration:30,water:.50,light:1,particles:1,speed:1,zoom:1,frames:30,quality:1,
    fishNames:false,clock:false,apps:'auto',bubbleSize:1,bubbleSpeed:1,opacity:.86,feedOnClick:true,
    stock:defaultStock.map((kind,i)=>({kind,seed:(i+3)*317,age:5+i%3,bites:3,last:Date.now(),name:''}))
  });
  function sanitize(raw) {
    const o=defaults();
    if (!raw || raw.version!==1) return o;
    for (const [k,a,b] of [['season',-2,3],['cycle',15,1800],['duration',15,120],['water',.36,.62],['light',0,1.7],['particles',0,2],
      ['speed',.25,2],['zoom',.55,1.7],['bubbleSize',.55,1.6],['bubbleSpeed',.1,2.5],['opacity',.25,1],['quality',.55,1.5]])
      if (Number.isFinite(raw[k])) o[k]=clamp(raw[k],a,b);
    o.season=Math.round(o.season);
    if ([24,30,45,60].includes(raw.frames)) o.frames=raw.frames;
    if (['auto','all','off','sparse'].includes(raw.apps)) o.apps=raw.apps;
    for(const key of ['clock','fishNames','feedOnClick']) if (typeof raw[key]==='boolean') o[key]=raw[key];
    if (Array.isArray(raw.stock)) o.stock=raw.stock.filter(x=>x&&Number.isInteger(x.kind)&&types[x.kind]).slice(0,64).map((x,i)=>({
      kind:x.kind, name:typeof x.name==='string'?x.name.slice(0,18):'', seed:x.seed>>>0||i+23,
      age:clamp(+x.age||0,0,99999), bites:clamp(+x.bites||0,0,99999), last:clamp(+x.last||Date.now(),0,Date.now())
    }));
    return o;
  }
  const fullness=(record,now=Date.now())=>clamp(1-(now-record.last)/86400000);
  const grown=record=>clamp((record.bites+record.age*.9)/12);
  const years=(record)=>record.age;
  class PondWorld {
    constructor(prefs,seed,dirty=()=>{}) {
      this.prefs=prefs;this.rng=randomSeed(seed);this.dirty=dirty;
      this.time=0;this.elapsed=0;this.food=[];this.rings=[];this.air=[];this.fish=[];
      this.width=0; this.height=0; this.throttle=-2;this.biteTimer=0;this.feedCount=0;
    }
    resize(w,h) {
      w=max(160,w);h=max(160,h);
      const oldY=this.line,oldH=this.height,oldW=this.width;
      this.width=w;this.height=h;this.tall=w/h<.96;this.line=h*this.prefs.water;
      this.unit=min(w/(this.tall?560:1000),h/(this.tall?930:760));
      this.depth=max(75,min(w*.46,h*.36));
      if (oldH) {
        for (const f of this.fish) {
          f.x*=w/oldW;f.y=this.line+(f.y-oldY)*(h-this.line)/(oldH-oldY); f.timer=0;
        }
        this.food=[];this.rings=[];this.air=[];
      } else {
        this.prefs.stock.forEach((record,i)=>this.create(record,i));
      }
    }
    size(f) {
      return min(this.width*.32,(this.height-this.line)*.53,
        f.type.length*this.unit*this.prefs.zoom*f.factor*(.725+.275*grown(f.record))*(.65+.45*f.z));
    }
    create(record,i=-1) {
      const r=randomSeed(record.seed), type=types[record.kind];
      const points=[ [.30,.35,.90,1],[.71,.25,.83,-1],[.23,.77,.86,1],[.68,.63,.68,-1],
        [.54,.52,.94,-1],[.76,.77,.92,1],[.14,.52,.57,1],[.46,.22,.62,1],[.87,.40,.44,-1],[.59,.73,.45,-1],
        [.45,.14,.20,1],[.50,.19,.27,1],[.43,.24,.31,1],[.39,.16,.12,1],[.53,.125,.29,1],[.35,.255,.24,1] ];
      const [x,y,z,sign]=points[i]||[.20+r()*.60,.20+r()*.55,.15+r()*.78,r()>.5?1:-1];
      const f={record,type,x:x*this.width,y:this.line+(this.height-this.line)*y,z,
        yaw:(sign>0?0:PI)+(r()-.5)*.57,pitch:(r()-.5)*.65,phase:r()*TAU,stroke:1,
        bend:0,speed:type.speed*(.6+r()*.4),timer:0,drift:r()*TAU,sense:0,
        factor:.90+r()*.18,vx:0,vy:0,vz:0,turn:1,tx:0,ty:0,tz:0};
      f.len=this.size(f); this.fish.push(f); this.goal(f,sign,i>=0);
      return f;
    }
    add(kind) {
      if (!types[kind] || this.fish.length>=64) return;
      const rec={kind, name:'', age:0,bites:0,seed:floor(this.rng()*2147483646)+1,last:Date.now()};
      this.prefs.stock.push(rec);const f=this.create(rec);
      this.ring(f.x,f.y,1);this.burst(f.x,f.y,7);this.dirty();return f;
    }
    remove(i) {
      if(i>=0&&i<this.fish.length) {this.fish.splice(i,1);this.prefs.stock.splice(i,1);this.dirty();}
    }
    goal(f,sign=0,first=false) {
      const r=this.rng,w=this.width,h=this.height,line=this.line, room=h-line;
      const current=cos(f.yaw)>0?1:-1;
      if(!sign) sign=f.x<w*.28?1:f.x>w*.72?-1:r()<.68?current:-current;
      f.tx=w*(sign>0?.63+.23*r():.14+.23*r());
      f.ty=line+room*(.14+.68*r());f.tz=.09+.84*r();
      if(f.type.kind===10) f.ty=line+room*(r()<.23?.10:.54+.32*r());
      if (f.type.mesh===3 && first) {f.ty=line+room*.19;f.tz=.33;}
      if (first && f.type.mesh!==3){f.ty=mix(f.ty,f.y,.72);f.tz=mix(f.tz,f.z,.75);}
      f.timer=(first?2.6:3)+r()*7;
      f.run=.62+r()*.59;
      f.turn=f.z>.62?-1:1;
    }
    ring(x,y,force=1,flat=false) {
      if(this.rings.length>=18)this.rings.shift();
      this.rings.push({x,y,force,t:0,flat});
    }
    burst(x,y,n) {
      for(let i=0;i<n&&this.air.length<160;i++) this.air.push({x,y,y0:y,t:0,a:this.rng()*TAU,
        v:(16+this.rng()*54)*this.unit,r:(.68+this.rng()*2.6)*this.unit});
    }
    feed(x,y,amount=7) {
      if (this.elapsed-this.throttle<.23 || this.food.length>60 || this.fish.length===0) return false;
      this.throttle=this.elapsed;
      const u=this.unit,w=this.width,line=this.line,h=this.height;
      const px=clamp(x,w*.075,w*.925),py=clamp(y,line+u*14,h-.1*(h-line));
      this.ring(px,py,.7);this.ring(px,line,1,true);this.burst(px,py,6);
      for(let i=0;i<amount;i++) {
        this.food.push({x:px+(this.rng()-.5)*20*u,y:py+(this.rng()-.5)*9*u,
          vx:(this.rng()-.5)*72*u,vy:(this.rng()-.26)*22*u,seed:this.rng()*TAU,t:0,z:.38+this.rng()*.34});
      }
      this.feedCount++;
      return true;
    }
    scatter(x,y,force=.75) {
      this.ring(x,y,force);
      for (const f of this.fish) if (hypot(f.x-x,f.y-y)<145*this.unit) {
        this.goal(f,f.x>x?1:-1); f.sense=.89;f.ty=clamp(f.y+(f.y-y)*1.6,this.line+60*this.unit,this.height-60*this.unit);
      }
    }
    step(dt) {
      dt=clamp(dt,0,.10); this.elapsed+=dt;
      const s=dt*this.prefs.speed;
      const n=max(1,Math.ceil(s*42));
      for(let i=0;i<n;i++)this.advance(s/n);
      this.biteTimer+=dt;
      if(this.biteTimer>60){for(const f of this.fish)f.record.age+=this.biteTimer/3600;this.biteTimer=0;this.dirty();}
    }
    advance(dt) {
      this.time+=dt;
      const t=this.time,w=this.width,h=this.height,line=this.line,rh=h-line,u=this.unit,depth=this.depth;
      for(let i=this.food.length-1;i>=0;i--) {
        const g=this.food[i];g.t+=dt;g.vx*=exp(-dt*1.7);g.vy=approach(g.vy,9*u,2,dt);
        g.x=clamp(g.x+(g.vx+sin(t*1.25+g.seed)*5*u)*dt,6*u,w-6*u);
        g.y=clamp(g.y+dt*g.vy,line+5*u,h-rh*.08);
        if(g.t>17)this.food.splice(i,1);
      }
      for(let i=this.air.length-1;i>=0;i--){
        let p=this.air[i];p.t+=dt;p.y-=dt*p.v;p.x+=dt*sin(p.t*3.25+p.a)*7*u;
        if(p.y<line||p.t>9)this.air.splice(i,1);
      }
      for(let i=this.rings.length-1;i>=0;i--){if((this.rings[i].t+=dt)>1.7)this.rings.splice(i,1);}
      for(const f of this.fish) {
        const len=f.len=this.size(f), turtle=f.type.mesh===5, small=f.type.mesh===3;
        const flank=cos(f.yaw), side=sin(f.yaw), climb=sin(f.pitch);
        const speed=f.type.speed*u*(.73+.35*f.z);
        f.timer-=dt;f.sense=max(0,f.sense-dt);
        if (f.timer<=0||hypot(f.tx-f.x,f.ty-f.y)<max(25*u,.28*len)) this.goal(f);
        const nose=len*(turtle?.48:.34);
        let mx=f.x+flank*nose*cos(f.pitch),my=f.y+nose*climb;
        let target=null, nearest=Infinity;
        if (f.sense<.12) for (const g of this.food){
          let d=hypot(g.x-mx,g.y-my,(g.z-f.z)*depth*.43);
          if(d<nearest){nearest=d;target=g;}
        }
        if(target&&nearest<max(9*u,len*.125, .12*depth*(target.t>3?1:.25))&&target.t>.13) {
          this.food.splice(this.food.indexOf(target),1);f.record.bites++;f.record.last=Date.now();this.burst(mx,my,3);
          f.sense=.55;this.goal(f,flank>=0?1:-1);this.dirty();target=null;
        }
        let dx=(target?target.x:f.tx)-f.x,dy=(target?target.y:f.ty)-f.y,dz=((target?target.z:f.tz)-f.z)*depth;
        const lenV=max(.001,hypot(dx,dy,dz));dx/=lenV;dy/=lenV;dz/=lenV;
        let drive=f.sense>0?1.85:f.run*(.91+.14*sin(t*1.85+f.drift));
        if(target) drive=clamp(nearest/max(1,len)*1.9,.72,2.8);
        else {dy+=.18*sin(t*.86+f.drift);dz+=.13*sin(t*.64+f.drift*3);}
        let ax=0,ay=0,az=0,allies=0;
        for(const b of this.fish) {
          if(b===f)continue;
          const x=f.x-b.x,y=(f.y-b.y)*1.6,z=(f.z-b.z)*depth;
          const d2=x*x+y*y+z*z;
          const safe=(b.len+len)*(target?.20:.422);
          if(d2<safe*safe&&d2>0.0001) {
            const d=Math.sqrt(d2),avoid=(1-d/safe)*(target?.7:2.42)/d;
            dx+=x*avoid;dy+=y*avoid;dz+=z*avoid;
            if(!target && !small && Math.abs(y)<safe*.47) dy+=(y>0?1:-1)*.47*(1-d/safe);
          } else if (small && !target && b.type.kind===f.type.kind && d2<(245*u)**2) {
            ax+=cos(b.yaw)*.58-x/(160*u); ay+=sin(b.pitch)*.48-y/(180*u);az+=sin(b.yaw)*.58-z/(160*u);allies++;
          }
        }
        if(allies>0){dx=dx*.49+ax/allies;dy=dy*.42+ay/allies;dz=dz*.4+az/allies;}
        if(!target&&!small&&Math.abs(dy)<.51){
          for(const b of this.fish){
            if(b===f||b.type.mesh===3)continue;
            const sep=Math.abs(f.x-b.x), radius=(f.len+b.len)*.54;
            if(sep>radius||Math.abs(f.y-b.y)>radius*.46)continue;
            let v=clamp(1-sep/radius)*clamp(1-Math.abs(f.y-b.y)/(radius*.46));
            dy+=(f.y<b.y?-1:1)*v*1.9;
          }
        }
        const border=max(len*.52,min(w*.11,speed*.67))*(target?.65:1);
        const headroom=min(rh*.21,len*.33+14*u);
        const bx=clamp((border-f.x)/border)-clamp((f.x-w+border)/border);
        const by=clamp((line+headroom-f.y)/headroom)-clamp((f.y-h+headroom)/headroom);
        dx+=4.5*bx;dy+=by*3.2;dz+=3*(clamp((.18-f.z)/.18)-clamp((f.z-.82)/.18));
        if(!target&&abs(bx)>.05&&bx*(f.tx-f.x)<0) this.goal(f,Math.sign(bx));
        // A nonzero third component makes turns follow an arc through depth.
        if(flank*dx<0 && abs(flank)>.74 && abs(dz)<.22) dz=f.turn*.22;
        let turn=angle(atan2(dz,dx)-f.yaw);
        let rate=(small?2.5:turtle?1.32:1.72)*(target?1.55:1)*(1+abs(bx));
        f.yaw=angle(f.yaw+clamp(turn*2.65,-rate,rate)*dt);
        f.bend=approach(f.bend,clamp(turn,-1,1),4.8,dt);
        const slope=target?.93:turtle?.50:.53;
        let pitch=clamp(atan2(dy,hypot(dx,dz)),-slope,slope);
        f.pitch=approach(f.pitch,pitch,3.0,dt);
        const pulse=1+.085*cos(2*f.phase);
        f.speed=approach(f.speed,speed*drive*pulse*(1-.38*clamp(abs(turn))),3.1,dt);
        f.stroke=approach(f.stroke,.38+.68*drive+abs(f.bend)*.46,4,dt);
        f.phase=(f.phase+dt*TAU*f.type.beat*(.45+.52*f.stroke))%TAU;
        f.vx=f.speed*cos(f.yaw)*cos(f.pitch);f.vy=f.speed*sin(f.pitch);f.vz=f.speed*sin(f.yaw)*cos(f.pitch);
        const cushion=clamp(f.vx>0?(w-f.x)/border:f.x/border,.09,1);
        f.x=clamp(f.x+f.vx*dt*cushion,len*.17,w-len*.17);
        const dyLimit=min(len*(.21+abs(sin(f.pitch))*.30),rh*.26);
        f.y=clamp(f.y+f.vy*dt,line+dyLimit,h-dyLimit-rh*.026);
        f.z=clamp(f.z+f.vz*dt/depth,.018,.985);
        if(this.rng()<dt*.016)this.burst(mx,my,1+floor(this.rng()*2));
      }
    }
  }
  return {PI,TAU,clamp,mix,approach,angle,randomSeed,types,seasons,seasonLabel,nowSeason,
    defaults,sanitize,fullness,grown,years,PondWorld};
})();
if(typeof module!=='undefined') module.exports=Pond;
