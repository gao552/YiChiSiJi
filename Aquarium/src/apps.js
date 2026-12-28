'use strict';
Pond.Bubbles=(()=>{
 const {randomSeed,TAU,clamp,mix,approach}=Pond,{cos,sin,max,min,hypot,floor,ceil,sqrt,exp}=Math;
 // Render the thin refracting shell once, independently of the program icon.
 function lens(color){
   const c=document.createElement('canvas');c.width=c.height=168;
   const p=c.getContext('2d');p.translate(84,84);p.lineCap='round';
   const grad=p.createRadialGradient(9,-10,1,0,0,75);
   grad.addColorStop(0,'#eefaff05');grad.addColorStop(.46,'#9ce7f70b');
   grad.addColorStop(.76,'#c3ffe91e');grad.addColorStop(.89,'#00372e3f');grad.addColorStop(.97,color+'58');grad.addColorStop(1,'#edfffd9a');
   p.fillStyle=grad;p.beginPath();p.arc(0,0,75,0,TAU);p.fill();
   p.lineWidth=1.9;p.strokeStyle='#ffffffaa';p.stroke();
   p.rotate(-.54);
   p.fillStyle='#ffffffe2';p.beginPath();p.ellipse(-4,-61,23,5.4,-.01,0,TAU);p.fill();
   p.beginPath();p.ellipse(-35,-50,6,4,-.44,0,TAU);p.fill();
   p.lineWidth=3.2;p.strokeStyle='#c4ffffae';p.beginPath();p.arc(0,0,67,.79,1.8);p.stroke();
   p.lineWidth=3.4;p.strokeStyle='#eac5ff84';p.beginPath();p.arc(0,0,69,3.08,3.93);p.stroke();
   return c;
 }
 function shorten(c,text,n){
   if(c.measureText(text).width<=n)return text;
   const a=Array.from(text);while(a.length&&c.measureText(a.join('')+'…').width>n)a.pop();return a.join('')+'…';
 }
 function caption(c,text,x,y,w,maxW,active){
   c.save();c.font=(active?'500 13px':'12px')+' "Microsoft YaHei UI",sans-serif';
   text=shorten(c,text,maxW-10);
   const width=c.measureText(text).width+14;
   x=clamp(x,width/2+2,w-width/2-2);
   c.globalAlpha=active?1:.91;c.fillStyle=active?'#f8f3e5f7':'#0e322fbc';
   c.beginPath();c.roundRect(x-width/2,y,width,active?24:19,active?7:5);c.fill();
   c.fillStyle=active?'#1b3b32':'#fffbe9';c.textAlign='center';c.textBaseline='middle';
   c.fillText(text,x,y+(active?12:9.5));c.restore();
 }
 return class Bubbles {
   constructor(world,open){
     this.world=world;this.open=open;this.apps=[];this.items=[];
     this.rng=randomSeed(1269);this.sheet=false;this.hot=null;this.drag=null;this.bottom=0;this.time=0;
     this.lens=[lens('#f1dfae'),lens('#ffefa5')];
   }
   set(list) {
     const old=new Map(this.apps.map(v=>[v.id,v]));
     this.apps=list.filter(v=>v&&typeof v.id==='string'&&typeof v.title==='string').map(a=>{
       if(old.get(a.id)?.icon===a.icon&&old.get(a.id)?.title===a.title)return old.get(a.id);
       const image=new Image();
       if(a.icon?.startsWith('data:image/png;base64,'))image.src=a.icon;
       return {...a,image};
     });
     this.resize();
   }
   resize(){
     const {width:w,height:h,line,prefs}=this.world;
     this.hot=null;this.drag=null;this.last=null;
     this.area={top:line+4,bottom:max(line+65,h-8-this.bottom),width:w};
     const height=this.area.bottom-this.area.top;
     let count=this.apps.length;
     const capacity=max(5,floor(w*height/19200));
     if(!this.sheet) {
       if(prefs.apps==='auto') count=min(capacity,count);
       if(prefs.apps==='sparse')count=min(count,max(4,min(12,floor(capacity*.58))));
       if(prefs.apps==='off')count=0;
     }
     this.cols=max(1,ceil(sqrt(max(count,1)*w/(height*1.26))));
     this.rows=max(1,ceil(count/this.cols));
     this.dx=w/this.cols;this.dy=height/this.rows;
     this.rad=this.sheet?max(9,min(26,(this.dy-25)*.47,this.dx*.39)):
       min(max(10,clamp(w*.026,16.5,24)*prefs.bubbleSize),min(this.dx,this.dy)*.43);
     this.pool=this.apps.slice(count);
     const r=this.rng;
     this.items=this.apps.slice(0,count).map((app,i)=>{
       const row=floor(i/this.cols),col=i%this.cols;
       const x=(col+.5+(row===this.rows-1?(this.cols-(count-row*this.cols))*.5:0))*this.dx,
         y=this.area.top+(row+.5)*this.dy;
       const radius=this.rad*(this.sheet?1:.82+.27*r());
       return {app,x:x+(this.sheet?0:(r()-.5)*this.dx*.55),y:y+(this.sheet?(this.dy>40?-10:0):(r()-.5)*this.dy*.54),
         vx:(r()-.5)*32,vy:(r()-.5)*21,r:radius,z:r(),phase:r()*TAU,
         age:this.sheet?3:r()*1.5+1,limit:14+r()*23,swapping:false,s:1};
     });
   }
   arrange(show){this.sheet=show;this.resize();}
   hit(x,y) {
     if(this.drag)return this.drag.b;
     let best=null,d=Infinity;
     for(const b of this.items) {
       if(b.swapping)continue;
       let dist=hypot(x-b.x,y-b.y);
       if(dist<d&&dist<=b.r*b.s+6 || this.sheet&&Math.abs(x-b.x)<this.dx*.43&&y>b.y&&y<b.y+this.dy*.45+8){
         if(!this.sheet&&b.clarity<.44&&this.hot!==b&&this.world.hit(x,y))continue;
         d=dist;best=b;
       }
     }
     return best;
   }
   move(x,y,now) {
     this.hot=this.hit(x,y);
     let d=this.drag;
     if(d&&!this.sheet){
       if(hypot(x-d.x0,y-d.y0)>4)d.moved=true;
       if(d.moved){
         let b=d.b,dt=clamp((now-d.last)/1000,.016,.12);
         b.vx=clamp((x+d.dx-b.x)/dt,-320,320);b.vy=clamp((y+d.dy-b.y)/dt,-280,280);
         b.x=x+d.dx;b.y=y+d.dy;d.last=now;this.bound(b);
       }
     }
     return !!this.hot;
   }
   down(x,y,now) {
     const b=this.hit(x,y);
     if(!b)return false;
     this.hot=b;this.drag={b,x0:x,y0:y,dx:b.x-x,dy:b.y-y,last:now,moved:false};return true;
   }
   up(x,y,now){
     if(!this.drag)return false;
     const {b,moved,x0,y0}=this.drag;this.drag=null;
     if(moved||hypot(x-x0,y-y0)>6){
       this.world.burst(b.x,b.y,4);this.last=null;
     }else if(this.last&&this.last.id===b.app.id&&now-this.last.t<535) {
       this.open(b.app);this.last=null;
     }else{this.last={id:b.app.id,t:now};this.world.ring(b.x,b.y,.21);}
     return true;
   }
   bound(b){
     const r=b.r+3;
     if(b.x<r){b.x=r;b.vx=Math.abs(b.vx)*.62+2;}
     if(b.x>this.area.width-r){b.x=this.area.width-r;b.vx=-Math.abs(b.vx)*.62-2;}
     if(b.y<this.area.top+r){b.y=this.area.top+r;b.vy=Math.abs(b.vy)*.7+2;}
     if(b.y>this.area.bottom-r){b.y=this.area.bottom-r;b.vy=-Math.abs(b.vy)*.7-2;}
   }
   step(dt) {
     if(this.sheet||!this.items.length)return;
     const {prefs,fish}=this.world;
     const arr=this.items,shapes=fish.map(Pond.silhouette);
     const s=clamp(dt,0,.070)*prefs.bubbleSpeed,t=(this.time+=s);
     for(let i=0;i<arr.length;i++){
       let b=arr[i],held=b===this.hot||b===this.drag?.b;
       b.s=approach(b.s,held?1.25:1,14,dt);
       if(held){b.clarity=1;continue;}
       b.age+=dt;
       if(b.age>b.limit&&this.pool.length){
         b.swapping=true;
         if(b.age>b.limit+1.) {
           this.pool.push(b.app);b.app=this.pool.shift();b.age=0;b.limit=16+this.rng()*24;b.swapping=false;
           b.x=(.1+this.rng()*.8)*this.area.width;b.y=this.area.top+b.r+3;b.vy=18;
         }
       }
       let ax=sin(t*.43+b.phase)*9+sin(t*.26+b.y*.015)*7;
       let ay=cos(t*.47+b.phase*2)*8+sin(t*.36+b.x*.011)*8;
       let clarity=1;
       for(let j=0;j<fish.length;j++) {
         const f=fish[j],tail=shapes[j];
         let dx=b.x-f.x,dy=b.y-f.y;
         const k=clamp((dx*tail.dx+dy*tail.dy)/tail.d2,-.44,.94);
         dx-=tail.dx*k;dy-=tail.dy*k;
         const d=max(.1,hypot(dx,dy)),gap=b.r+f.len*(k>.4&&tail.veil?.145:f.type.extent*.93);
         const safe=gap+max(18,f.len*.23);
         if(d>=safe)continue;
         clarity=min(clarity,.23+.77*clamp((d-gap*.62)/(safe-gap*.62)));
         const force=(1-d/safe)*116/d;
         ax+=dx*force;ay+=dy*force*1.32;
       }
       b.clarity=approach(b.clarity??1,clarity,8,dt);
       b.vx=(b.vx+ax*s)*exp(-s*.64);b.vy=(b.vy+ay*s)*exp(-s*.71);
       b.x+=b.vx*s;b.y+=b.vy*s;
     }
     for(let i=0;i<arr.length;i++){
       let b=arr[i];
       for(let j=i+1;j<arr.length;j++){
         const a=arr[j],dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;
         const limit=(a.r*a.s+b.r*b.s)+4;
         if(d2>=limit*limit||d2<1e-6)continue;
         const d=sqrt(d2),dd=limit-d,x=dx/d,y=dy/d;
         const impulse=max(0,-.52*((b.vx-a.vx)*x+(b.vy-a.vy)*y));
         if(b!==this.hot){b.x+=.51*x*dd;b.y+=.51*y*dd;b.vx+=impulse*x;b.vy+=impulse*y;}
         if(a!==this.hot){a.x-=.51*x*dd;a.y-=.51*y*dd;a.vx-=impulse*x;a.vy-=impulse*y;}
       }
     }
     for(const b of arr)this.bound(b);
   }
   draw(c) {
     if(!this.items.length)return;
     c.save();
     const w=this.area.width;
     if(this.sheet){
       c.fillStyle='#0b2e2da9';c.fillRect(0,this.area.top-4,w,this.world.height-this.area.top+4);
     }
     for(let i=0;i<=this.items.length;i++){
       const b=i===this.items.length?this.hot:this.items[i];
       if(!b||i<this.items.length&&this.hot===b)continue;
       let {x,y,app}=b,active=b===this.hot;
       const r=b.r*b.s;
       c.save();
       c.globalAlpha=active||this.sheet?1:
         this.world.prefs.opacity*(.54+.36*b.z)*(b.clarity??1)*clamp(b.age*2)*clamp(b.limit+1.-b.age+(this.pool.length?0:1e6));
       if(!this.sheet||active) c.drawImage(this.lens[active?1:0],x-r*1.125,y-r*1.125,r*2.25,r*2.25);
       const ir=r*(this.sheet?.91:.705);
       if(!this.sheet){c.translate(x,y);c.rotate(.095*sin(this.time*.69+b.phase));c.translate(-x,-y);}
       if(app.image.complete&&app.image.naturalWidth>0){
         c.drawImage(app.image,x-ir,y-ir,ir*2,ir*2);
       }else{
         c.fillStyle='#1d524b';c.beginPath();c.roundRect(x-ir*.88,y-ir*.88,ir*1.76,ir*1.76,ir*.38);c.fill();
         c.fillStyle='#fff9dd';c.font='600 '+ir+'px sans-serif';c.textAlign='center';c.textBaseline='middle';
         c.fillText(Array.from(app.title)[0]||'鱼',x,y+.4);
       }
       c.restore();
       if(this.sheet&&this.dy>40&&!active) caption(c,app.title,x,y+r,w,this.dx-2,false);
     }
     if(this.hot) {
       const {x,y,r,app}=this.hot;
       caption(c,app.title,x,y-r*1.31-32,w,min(w-8,278),true);
     }
     c.restore();
   }
 };
})();
