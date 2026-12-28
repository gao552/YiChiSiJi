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
  const book=typeof module!=='undefined'?require('./fish-book.js'):FishBook;
  const {types,limit,traits,market,newSeed,fry,waitForMeal,eat,bond,friendly}=book;
  const saveVersion=3;
  const defaultStock=[0,1]; // 红白锦鲤、黄金锦鲤
  const seasons=['spring','summer','autumn','winter'];
  const seasonLabel=['春','夏','秋','冬'];
  // The four paintings share one coordinate system. Shore y=1 is the water
  // surface. Crop quiet sky / open lake first when fitting different displays.
  const painting={width:1672,height:941,line:539,src:k=>'assets/ink/'+k+'.png'};
  function framing(w,line){
    const aspect=w*painting.line/(line*painting.width);
    const span=clamp(aspect,.47,1),top=clamp(1-1/aspect,-.13,.09);
    const bend=clamp((aspect*(1-top)-1)*1.52,0,.80);
    const artX=u=>u*(span+bend*(1-u));
    const artY=v=>top+(1-top)*v;
    // Stable inverse of the quadratic above, also for uncropped 16:9.
    const screenX=x=>2*x/(span+bend+Math.sqrt(max(0,(span+bend)**2-4*bend*x)));
    const screenY=y=>(y-top)/(1-top);
    function house(u,v){
      const x=artX(u),y=artY(v);
      return y>=.559&&y<=.81&&abs(x-.201)<(y<.705?.070:.056);
    }
    return {span,bend,top,artX,artY,screenX,screenY,house};
  }
  // Body and long trailing fins occupy different amounts of space in a turn.
  // Project the peduncle and the end of the veil for picking and for bubbles.
  function silhouette(f){
    const veil=f.type.mesh===0||f.type.mesh===2,heading=cos(f.yaw);
    const length=f.len*(veil?.834-.144*(1-f.displayGrowth):.476);
    const c=cos(f.pitch),s=sin(f.pitch);
    const sway=veil?.164*f.bend+.091*sin(f.phase-2.85):0;
    const dx=-length*(heading*c-sin(f.yaw)*sway),dy=-length*s;
    return {x:f.x,y:f.y,dx,dy,d2:max(1,dx*dx+dy*dy),veil};
  }
  const nowSeason=()=>floor(((new Date().getMonth()+10)%12)/3);
  function defaults(now=Date.now(),salt=newSeed()){
    const rng=randomSeed(salt);
    return {
      version:saveVersion,season:1,cycle:180,duration:30,water:.50,light:1,sharpness:.25,particles:1,speed:1,zoom:1,frames:30,quality:1,
      fishNames:false,clock:false,apps:'auto',bubbleSize:1,bubbleSpeed:1,opacity:.86,feedOnClick:true,taskbarGlass:true,
      market:market(null,salt),
      stock:defaultStock.map(kind=>fry({kind,seed:floor(rng()*4294967295)+1},now))
    };
  }
  function sanitize(raw,now=Date.now()) {
    const o=defaults(now);
    if (!raw || ![1,2,saveVersion].includes(raw.version)) return o;
    for (const [k,a,b] of [['season',-2,3],['cycle',15,1800],['duration',15,120],['water',.36,.62],['light',0,1.7],['sharpness',0,1],['particles',0,2],
      ['speed',.25,2],['zoom',.55,1.7],['bubbleSize',.55,1.6],['bubbleSpeed',.1,2.5],['opacity',.25,1],['quality',.55,1.5]])
      if (Number.isFinite(raw[k])) o[k]=clamp(raw[k],a,b);
    o.season=Math.round(o.season);
    if ([24,30,45,60].includes(raw.frames)) o.frames=raw.frames;
    if (['auto','all','off','sparse'].includes(raw.apps)) o.apps=raw.apps;
    for(const key of ['clock','fishNames','feedOnClick','taskbarGlass']) if (typeof raw[key]==='boolean') o[key]=raw[key];
    if(raw.version>=2)o.market=market(raw.market);
    if (Array.isArray(raw.stock)) o.stock=raw.stock.filter(x=>x&&Number.isInteger(x.kind)&&types[x.kind]).slice(0,limit).map((x,i)=>{
      const rec=fry({kind:x.kind,seed:x.seed>>>0||i+23},now,x.name);
      // V1 stored age in hours of active swimming. Carry it forward exactly once.
      if(raw.version===1)rec.born=max(0,now-clamp(+x.age||0,0,99999)*3600000);
      else if(Number.isFinite(x.born))rec.born=clamp(x.born,0,now);
      rec.last=clamp(+x.last||0,0,now);
      rec.bites=floor(clamp(+x.bites||0,0,999999));
      rec.locked=x.locked===true;
      if(raw.version<3){
        const raised=raw.version===1?rec.bites+.9*(+x.age||0)>=12:x.raised===true;
        book.migrateCare(rec,raised,now);
      }else{
        rec.growth=clamp(+x.growth||0);
        rec.affection=floor(clamp(+x.affection||0,0,100));
      }
      return rec;
    });
    return o;
  }
  class PondWorld {
    constructor(prefs,seed,dirty=()=>{},persist=()=>true,now=Date.now()) {
      this.now=now;this.persist=persist;this.cursor=null;this.visitors=[];this.favorite=null;this.onMeal=()=>{};
      this.prefs=prefs;this.rng=randomSeed(seed);this.dirty=dirty;
      this.time=0;this.elapsed=0;this.food=[];this.rings=[];this.air=[];this.fish=[];
      this.width=0; this.height=0; this.throttle=-2;this.feedCount=0;
    }
    resize(w,h) {
      w=max(160,w);h=max(160,h);
      const oldY=this.line,oldH=this.height,oldW=this.width;
      this.width=w;this.height=h;this.tall=w/h<.96;this.line=h*this.prefs.water;
      this.view=framing(w,this.line);
      this.unit=min(w/(this.tall?560:1000),h/(this.tall?930:760));
      this.depth=max(75,min(w*.46,h*.36));
      if (oldH) {
        for (const f of this.fish) {
          f.x*=w/oldW;f.y=this.line+(f.y-oldY)*(h-this.line)/(oldH-oldY); f.timer=0;
          f.len=this.size(f);this.constrain(f);
        }
        this.food=[];this.rings=[];this.air=[];
      } else {
        this.prefs.stock.forEach((record,i)=>this.create(record,i));
      }
    }
    size(f) {
      // Keep the smallest newborns easy to recognise and click at desktop scale.
      const visibleFry=f.type.group===3?.42:clamp(44/f.type.length,.28,.52);
      const scale=f.type.group===3?1.18:1;
      return min(this.width*.32,(this.height-this.line)*(f.type.group===3?.67:.53),
        f.type.length*this.unit*this.prefs.zoom*scale*f.factor*mix(visibleFry,1,f.displayGrowth)*(.65+.45*f.z));
    }
    constrain(f){
      const room=this.height-this.line,len=f.len,veil=f.type.mesh===0||f.type.mesh===2;
      const nose=len*(veil?.375:.17),slope=abs(sin(f.pitch));
      const head=min(len*(f.type.extent+slope*.29),room*.45);
      // When diving, the upper ray of the veil needs extra clearance above
      // the fish. The lower ray needs it below the fish on ascent.
      const tail=veil?max(head,min(room*.627,len*(.226*cos(f.pitch)+(.76+.17*f.displayGrowth)*slope))):head;
      // As the nose turns back into open water, push away from the wall
      // smoothly, leaving the flexible rays in the wake of the turn.
      const bearing=veil?cos(f.yaw)*cos(f.pitch):0;
      f.x=clamp(f.x,nose+len*.295*max(0,bearing)**2,this.width-nose-len*.295*min(0,bearing)**2);
      f.y=clamp(f.y,this.line+(f.pitch>0?tail:head),this.height-(f.pitch<0?tail:head)-room*.026);
    }
    create(record,i=-1) {
      const r=randomSeed(record.seed), type=types[record.kind];
      const points=[ [.30,.35,.90,1],[.71,.25,.83,-1],[.23,.77,.86,1],[.68,.63,.68,-1],
        [.54,.52,.94,-1],[.76,.77,.92,1],[.14,.52,.57,1],[.46,.22,.62,1],[.87,.40,.44,-1],[.59,.73,.45,-1],
        [.45,.14,.20,1],[.50,.19,.27,1],[.43,.24,.31,1],[.39,.16,.12,1],[.53,.125,.29,1],[.35,.255,.24,1] ];
      // The two founding koi enter the shaft of light at different depths.
      const pair=i>=0&&this.prefs.stock.length===2&&this.prefs.stock[0].kind===0&&this.prefs.stock[1].kind===1;
      const [x,y,z,sign]=pair?(i===0?[.485,.421,.934,-1]:[.646,.617,.819,-1]):
        points[i]||[.20+r()*.60,.20+r()*.55,.15+r()*.78,r()>.5?1:-1];
      const genes=traits(record);
      const f={record,type,genes,get growth(){return this.record.growth;},displayGrowth:record.growth,following:false,shyUntil:0,heart:0,x:x*this.width,y:this.line+(this.height-this.line)*y,z,
        yaw:(sign>0?0:PI)+(r()-.5)*.57,pitch:(r()-.5)*.65,phase:r()*TAU,stroke:1,
        bend:0,speed:type.speed*(.6+r()*.4),timer:0,drift:r()*TAU,sense:0,
        factor:genes.max10/(type.cap*8.5),vx:0,vy:0,vz:0,turn:1,tx:0,ty:0,tz:0};
      f.len=this.size(f);
      if(pair){f.pitch=i===0?-.022:-.087;f.yaw=PI+(f.yaw-PI)*.36;}
      if(i>=16||(i>=10&&type.mesh!==3))this.place(f,false);
      this.constrain(f);
      this.fish.push(f);this.goal(f,sign,i>=0);
      return f;
    }
    // Prefer open water near the viewer when introducing a new pet. At load
    // time, spread larger residents across the tank without splitting shoals.
    place(f,arrival,icons=[]){
      const rng=randomSeed(f.record.seed^0x72c3ab9d);
      const room=this.height-this.line,edge=min(room*.39,f.len*f.type.extent+12);
      let best=-Infinity;
      for(let n=0;n<26;n++){
        const x=this.width*(arrival?(n===0?.42:.27+.38*rng()):.10+.80*rng());
        const y=this.line+edge+(room-edge*2)*(arrival?(n===0?.44:.16+.61*rng()):rng());
        let space=Infinity;
        for(const other of this.fish){
          if(other===f)continue;
          const d=hypot(x-other.x,1.24*(y-other.y))-(other.len+f.len)*.53;
          space=min(space,d);
        }
        for(const b of icons)space=min(space,hypot(x-b.x,y-b.y)-b.r-f.len*.6);
        if(space>best){f.x=x;f.y=y;best=space;}
        if(arrival&&best>this.unit*35)break;
      }
    }
    // Coin and stock changes are written together, before changing the live tank.
    transact(stock,market){
      const next={...this.prefs,stock,market};
      if(!this.persist(next))return false;
      Object.assign(this.prefs,{stock,market});
      return true;
    }
    // An empty pond with less than the cheapest fry would otherwise be stranded.
    adoptionCost(type){
      if(type.kind===0&&!this.fish.length&&types.every(t=>t.cost>this.prefs.market.coins))return 0;
      return type.cost;
    }
    buy(candidate,name,icons=[]){
      const kind=candidate?.kind,type=types[kind],{stock,market}=this.prefs;
      if(!Number.isInteger(kind)||!type||book.offer(this.prefs,kind).seed!==candidate.seed)return {error:'这尾鱼已被领走，请重新挑选。'};
      if(stock.length>=limit)return {error:'鱼池已满，可以先放生或出售成鱼。'};
      const cost=this.adoptionCost(type);
      if(market.coins<cost)return {error:'鱼币不足，养大后卖鱼可以赚取鱼币。'};
      const record=fry(candidate,this.now,name||book.nameFor(candidate.seed));
      const turns=market.turns.slice();
      turns[kind]=(turns[kind]+1)>>>0;
      if(!this.transact([...stock,record],{...market,turns,coins:market.coins-cost}))return {error:'未能保存，鱼币没有扣除。'};
      const f=this.create(record);
      f.yaw=0;f.pitch=0;f.z=.86;f.visit=this.elapsed+2;
      f.len=this.size(f);this.place(f,true,icons);this.goal(f,1);this.ring(f.x,f.y,.32);this.burst(f.x,f.y,8);
      return {fish:f};
    }
    sell(f){return this.depart(f,true);}
    release(f){return this.depart(f,false);}
    depart(f,selling){
      const index=this.fish.indexOf(f),{stock,market}=this.prefs;
      if(index<0||stock[index]!==f.record)return {error:'这尾鱼已经离开了。'};
      if(f.record.locked)return {error:'请先取消珍藏。'};
      if(selling&&f.growth<1)return {error:'再养大一点才能出售。'};
      const value=selling?f.genes.value:0;
      if(!this.transact(stock.filter((_,i)=>i!==index),{...market,coins:market.coins+value}))return {error:'未能保存，它还在池中。'};
      this.fish.splice(index,1);this.food=this.food.filter(g=>g.owner!==f);
      this.visitors=this.visitors.filter(v=>v!==f);
      if(this.favorite===f)this.favorite=null;
      this.ring(f.x,f.y,.65);this.burst(f.x,f.y,5);
      return {value};
    }
    edit(f,changes){
      const i=this.fish.indexOf(f);
      if(i<0)return false;
      const record={...f.record};
      if(typeof changes.name==='string')record.name=book.cleanName(changes.name);
      if(typeof changes.locked==='boolean')record.locked=changes.locked;
      const next=this.prefs.stock.slice();next[i]=record;
      if(!this.transact(next,this.prefs.market))return false;
      f.record=record;f.genes=traits(record);return true;
    }
    hit(x,y){
      let best=null;
      for(const f of this.fish){
        const dx=x-f.x,dy=y-f.y,c=cos(f.pitch),s=sin(f.pitch),u=cos(f.yaw)<0?-1:1;
        const a=max(10,f.len*(.15+.31*abs(cos(f.yaw)))),b=max(9,f.len*min(.34,f.type.extent*.84));
        if(best&&f.z<=best.z)continue;
        if(((dx*c+u*dy*s)/a)**2+((dy*c-u*dx*s)/b)**2<=1){best=f;continue;}
        const tail=silhouette(f);
        if(!tail.veil)continue;
        const t=clamp((dx*tail.dx+dy*tail.dy)/tail.d2,.34,1);
        if(hypot(dx-t*tail.dx,dy-t*tail.dy)<=max(7,f.len*(.067+.071*t)))best=f;
      }
      return best;
    }
    pointer(x,y){
      this.cursor=x>=0&&x<=this.width&&y>=this.line&&y<=this.height?{x,y,until:this.elapsed+5}:null;
    }
    companions(){
      const p=this.cursor;
      if(!p||p.until<this.elapsed){this.cursor=null;return [];}
      // A small greeting group leaves space around the pointer. Prefer the fish
      // just hand-fed and remember returning companions while they are in range.
      const near=[];
      for(const f of this.fish){
        if(!friendly(f.record)||f.sense>0||f.shyUntil>this.elapsed)continue;
        const d=hypot(p.x-f.x,p.y-f.y),r=min(this.width,this.height*1.6);
        const range=r*(f.genes.temperament.range+.16*bond(f.record)/100);
        if(d>range*(f.following?1.45:1))continue;
        const score=d/r-.22*bond(f.record)/100-(f.following?.45:0)-(f===this.favorite?.8:0);
        near.push({f,score});
      }
      return near.sort((a,b)=>a.score-b.score).slice(0,3).map(item=>item.f);
    }
    handFeed(f){
      if(!this.fish.includes(f))return false;
      if(waitForMeal(f.record,this.now)>0||this.food.some(g=>g.owner===f))return false;
      const d=f.len*f.type.nose+16*this.unit;
      const x=clamp(f.x+d*cos(f.yaw),8,this.width-8),y=clamp(f.y+d*sin(f.pitch)-12*this.unit,this.line+6,this.height-6);
      this.food.push({x,y,z:f.z,vx:0,vy:0,t:0,seed:0,owner:f});
      this.favorite=f;f.sense=0;this.ring(x,y,.55);this.pointer();
      return true;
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
    get nextMeal(){
      return min(...this.fish.map(f=>waitForMeal(f.record,this.now)));
    }
    feed(x,y,amount=7) {
      if (this.elapsed-this.throttle<.23 || this.food.length>60 || this.nextMeal>0) return false;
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
        this.goal(f,f.x>x?1:-1); f.sense=.89; f.shyUntil=this.elapsed+3;f.ty=clamp(f.y+(f.y-y)*1.6,this.line+60*this.unit,this.height-60*this.unit);
      }
    }
    step(dt,now=this.now+dt*1000) {
      this.now=now;this.visitors=this.companions();
      dt=clamp(dt,0,.10); this.elapsed+=dt;
      for(const f of this.fish)f.displayGrowth=approach(f.displayGrowth,f.growth,1.7,dt);
      const s=dt*this.prefs.speed;
      const n=max(1,Math.ceil(s*42));
      for(let i=0;i<n;i++)this.advance(s/n);
    }
    advance(dt) {
      this.time+=dt;
      const t=this.time,w=this.width,h=this.height,line=this.line,rh=h-line,u=this.unit,depth=this.depth;
      for(let i=this.food.length-1;i>=0;i--) {
        const g=this.food[i];g.t+=dt;g.vx*=exp(-dt*1.7);g.vy=approach(g.vy,9*u,2,dt);
        g.x=clamp(g.x+(g.vx+sin(t*1.25+g.seed)*5*u)*dt,6*u,w-6*u);
        g.y=clamp(g.y+dt*g.vy,line+5*u,h-rh*.08);
        if(g.owner){
          const f=g.owner,d=f.len*f.type.nose,rate=2+g.t*5;
          g.x=approach(g.x,f.x+d*cos(f.yaw)*cos(f.pitch),rate,dt);
          g.y=approach(g.y,f.y+d*sin(f.pitch),rate,dt);
          g.z=f.z;
        }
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
        const nose=len*f.type.nose;
        let mx=f.x+flank*nose*cos(f.pitch),my=f.y+nose*climb;
        let target=null, nearest=Infinity;
        if (this.food.length&&f.sense<.12&&!waitForMeal(f.record,this.now)) for (const g of this.food){
          if(g.owner&&g.owner!==f)continue;
          let d=hypot(g.x-mx,g.y-my,(g.z-f.z)*depth*.43);
          if(g.owner===f){nearest=d;target=g;break;}
          if(d<nearest){nearest=d;target=g;}
        }
        if(target&&nearest<max(9*u,len*.125, .12*depth*(target.t>3?1:.25))&&target.t>.13) {
          const greeted=friendly(f.record);
          if(eat(f.record,this.now)){
            this.food.splice(this.food.indexOf(target),1);this.burst(mx,my,3);f.heart=this.elapsed+1.65;
            this.onMeal(f,!!target.owner,!greeted&&friendly(f.record));
            f.sense=.55;this.goal(f,flank>=0?1:-1);this.dirty();
          }
          target=null;
        }
        const place=this.visitors.indexOf(f);
        const follow=!target&&place>=0&&this.cursor;
        if(f.following&&!follow)this.goal(f);
        if(!f.following&&follow&&this.elapsed>(f.greeted||0)){
          f.heart=this.elapsed+1.35;f.greeted=this.elapsed+12;
        }
        f.following=!!follow;
        const tx=follow?follow.x:target?.x??f.tx;
        const ty=follow?follow.y+([0,-1,1][place]*len*.35+sin(t*2+f.drift)*6*u):target?.y??f.ty;
        const tz=follow ? .79-.12*place : (target?.z??f.tz);
        let dx=tx-f.x,dy=ty-f.y,dz=(tz-f.z)*depth;
        const lenV=max(.001,hypot(dx,dy,dz));dx/=lenV;dy/=lenV;dz/=lenV;
        let drive=f.sense>0?1.85:f.run*(.91+.14*sin(t*1.85+f.drift));
        if(target) drive=clamp(nearest/max(1,len)*1.9,.72,2.8);
        else if(follow){
          const gap=hypot(tx-f.x,ty-f.y)-nose;
          drive=clamp(gap/max(50*u,len)*2.8,.055,2.75)*f.genes.temperament.pace;
          if(gap<.10*len){dx=flank;dy=.14*sin(t*2+f.drift);dz=.04*side;}
        }
        else {dy+=.18*sin(t*.86+f.drift);dz+=.13*sin(t*.64+f.drift*3);}
        let ax=0,ay=0,az=0,allies=0;
        for(const b of this.fish) {
          if(b===f)continue;
          const x=f.x-b.x,y=(f.y-b.y)*1.6,z=(f.z-b.z)*depth;
          const d2=x*x+y*y+z*z;
          const safe=(b.len+len)*(target?.20:follow?.27:.422);
          if(d2<safe*safe&&d2>0.0001) {
            const d=Math.sqrt(d2),avoid=(1-d/safe)*(target||follow?.7:2.42)/d;
            dx+=x*avoid;dy+=y*avoid;dz+=z*avoid;
            if(!target && !follow && !small && Math.abs(y)<safe*.47) dy+=(y>0?1:-1)*.47*(1-d/safe);
          } else if (small && !target && !follow && b.type.kind===f.type.kind && d2<(245*u)**2) {
            ax+=cos(b.yaw)*.58-x/(160*u); ay+=sin(b.pitch)*.48-y/(180*u);az+=sin(b.yaw)*.58-z/(160*u);allies++;
          }
        }
        if(allies>0){dx=dx*.49+ax/allies;dy=dy*.42+ay/allies;dz=dz*.4+az/allies;}
        if(!target&&!follow&&!small&&Math.abs(dy)<.51){
          for(const b of this.fish){
            if(b===f||b.type.mesh===3)continue;
            const sep=Math.abs(f.x-b.x), radius=(f.len+b.len)*.54;
            if(sep>radius||Math.abs(f.y-b.y)>radius*.46)continue;
            let v=clamp(1-sep/radius)*clamp(1-Math.abs(f.y-b.y)/(radius*.46));
            dy+=(f.y<b.y?-1:1)*v*1.9;
          }
        }
        const border=max(len*(f.type.group===3&&!target&&!follow?.89:.52),min(w*.11,speed*.67))*(target?.65:1);
        const headroom=min(rh*.39,len*(f.type.extent+.08)+14*u);
        const bx=clamp((border-f.x)/border)-clamp((f.x-w+border)/border);
        const by=clamp((line+headroom-f.y)/headroom)-clamp((f.y-h+headroom)/headroom);
        dx+=4.5*bx;dy+=by*3.2;dz+=3*(clamp((.18-f.z)/.18)-clamp((f.z-.82)/.18));
        if(!target&&!follow&&abs(bx)>.05&&bx*(f.tx-f.x)<0) this.goal(f,Math.sign(bx));
        // A nonzero third component makes turns follow an arc through depth.
        if(flank*dx<0 && abs(flank)>.74 && abs(dz)<.22) dz=f.turn*.22;
        let turn=angle(atan2(dz,dx)-f.yaw);
        let rate=(small?2.5:turtle?1.32:1.72)*(target||follow?1.55:1)*(1+abs(bx));
        f.yaw=angle(f.yaw+clamp(turn*2.65,-rate,rate)*dt);
        f.bend=approach(f.bend,clamp(turn,-1,1),4.8,dt);
        const slope=target?.93:follow?.79:turtle?.50:.53;
        let pitch=clamp(atan2(dy,hypot(dx,dz)),-slope,slope);
        f.pitch=approach(f.pitch,pitch,3.0,dt);
        if(f.visit>this.elapsed&&!target&&!follow)drive*=.23;
        const pulse=1+.085*cos(2*f.phase);
        f.speed=approach(f.speed,speed*drive*pulse*(1-.38*clamp(abs(turn))),3.1,dt);
        f.stroke=approach(f.stroke,.38+.68*drive+abs(f.bend)*.46,4,dt);
        // Frequencies of the jaw, fins and tail are in hundredths of a
        // swimming cycle. Wrap at their shared period to avoid a visible snap.
        f.phase=(f.phase+dt*TAU*f.type.beat*(.45+.52*f.stroke))%(TAU*100);
        f.vx=f.speed*cos(f.yaw)*cos(f.pitch);f.vy=f.speed*sin(f.pitch);f.vz=f.speed*sin(f.yaw)*cos(f.pitch);
        const cushion=clamp(f.vx>0?(w-f.x)/border:f.x/border,.09,1);
        f.x+=f.vx*dt*cushion;f.y+=f.vy*dt;
        this.constrain(f);
        f.z=clamp(f.z+f.vz*dt/depth,.018,.985);
        if(this.rng()<dt*.016)this.burst(mx,my,1+floor(this.rng()*2));
      }
    }
  }
  return {...book,saveVersion,PI,TAU,clamp,mix,approach,angle,randomSeed,seasons,seasonLabel,nowSeason,painting,framing,silhouette,defaults,sanitize,PondWorld};
})();
if(typeof module!=='undefined') module.exports=Pond;
