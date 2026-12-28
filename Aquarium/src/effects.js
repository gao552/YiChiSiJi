'use strict';
Pond.Effects=(()=>{
 const {PI,TAU,clamp,mix,randomSeed}=Pond, {cos,sin,floor,abs,pow,min,max}=Math;
 const frac=x=>x-floor(x), wrap=x=>x>-0.05&&x<1.05?x:frac(x);
 function sprite(size,colors) {
   const cv=document.createElement('canvas');cv.width=cv.height=size;
   const c=cv.getContext('2d'),s=size*.5,grad=c.createRadialGradient(s,s,0,s,s,s);
   colors.forEach(([n,v])=>grad.addColorStop(n,v));c.fillStyle=grad;c.fillRect(0,0,size,size);
   return cv;
 }
 class Effects {
   constructor(canvas){
     this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:true});
     this.glow=sprite(64,[[0,'#fffee7'],[.09,'#fffaadcf'],[.34,'#ffcf5449'],[1,'#fee29100']]);
     this.vapor=sprite(72,[[0,'#edeedec6'],[.4,'#f6fbef68'],[1,'#e0f6f100']]);
     this.bokeh=sprite(36,[[0,'#fffdea'],[.3,'#fffff6da'],[.74,'#fffdf56b'],[1,'#fffcea00']]);
     this.shadow=sprite(80,[[0,'#182d2bb2'],[.53,'#1637346b'],[1,'#1d422c00']]);
     let r=randomSeed(2076);
     this.dust=Array.from({length:300},()=>[r(),r(),r(),r(),r(),r()]);
     this.leaf=new Path2D('M0 1 Q-1.5 .6 -1.25 -.73 Q-.45 -1.3 -.06 -.82 Q.3 -1.35 .97 -1.02 Q1.4 .18 0 1Z');
     this.maple=new Path2D('M0 1 L-.46 .89 -1.24 .32 -.62 .36 -1.50 -.69 -.45 -.35 -.22 -.76 0 -1.69 .26 -.81 .37 -.34 1.46 -.77 .65 .26 1.30 .28 .64 .78 .10 .89 .05 1.46 Z');
   }
   resize(w,h,s){
     this.canvas.width=Math.round(w*s);this.canvas.height=Math.round(h*s);
     this.ctx.setTransform(s,0,0,s,0,0);
   }
   cascade(world) {
     const {width:w,height:h,line,time:t,tall,unit}=world,c=this.ctx;
     const pts=[[.18,.637,.016],[.234,.819,.031]];
     for(const [x,y,z] of pts) {
       const ox=w*x,oy=y*line,rad=z*w;
       c.fillStyle='rgb(255,255,246)';
       for(let i=0;i<42;i++){
         let [a,b,d,e]=this.dust[i];
         let q=frac(t*(1.54+b*1.52)+d),fling=2*(a-.5);
         c.globalAlpha=(1-q)*(.41+e*.43);
         c.beginPath();
         c.arc(ox+fling*rad*(.63+.88*q), oy+rad*(b-.3)*.16-rad*(.22+e*.31)*4*q*(1-q),
           (.42+.85*b)*unit,0,TAU);
         c.fill();
       }
       for(let i=0;i<6;i++){
         let [a,b,d]=this.dust[i+45],q=frac(t*.53+d),s=rad*(.86+q);
         c.globalAlpha=.34*sin(q*PI);
         c.drawImage(this.vapor,ox+rad*(a-.5)*1.48+q*rad*.36-s/2,oy-s*(.32+q*.47),s,s*.93);
       }
       for(let i=0;i<3;i++){
         let q=frac(t*.70+i/3),s=rad*(.65+1.18*q);
         c.lineWidth=(1.55-q)*unit;c.strokeStyle='#fffff0';
         c.globalAlpha=.59*sin(PI*q);
         c.beginPath();c.ellipse(ox,oy+unit*2,s,s*.175,0,.12,PI-.24);c.stroke();
       }
     }
     c.globalAlpha=1;
   }
   above(world,climate,n){
     const c=this.ctx,{width:w,line,unit:u}=world,t=climate.t;
     c.save();
     c.beginPath();c.rect(0,0,w,line);c.clip();
     // Reflected lights drift in the channel between landing, bridge and reeds.
     for(let i=0;i<48*n;i++){
       let [a,b,d,e]=this.dust[16+i];
       let x=.174+.659*a,q=frac(t*(.36+e*.36)+b),y=.883+d*.104;
       if(x>.549&&x<.801)y-=.166*b;
       const v=pow(sin(q*PI),6),r=(4+9*d)*u;
       c.globalAlpha=.54*v;c.drawImage(this.glow,x*w-r,y*line-r*.5,r*2,r);
       c.globalAlpha=v;c.fillStyle='#ffffdf';c.beginPath();
       c.ellipse(x*w+u*sin(t+e),y*line,u*(1+4.6*d)*v+.03,u*.54,0,0,TAU);c.fill();
     }
     if(climate.glow>.002){
       for(let i=0;i<48*n;i++){
         let [a,b,d,e,k]=this.dust[i];
         const phase=TAU*(t*(.054+e*.064)+k);
         const x=frac(a+.022*t*(d-.5)+.023*sin(phase))*w;
         const y=(.345+.53*b+.064*cos(phase*1.4))*line;
         const light=pow(.5+.5*sin(phase*3.4),2);
         const r=(9+d*13)*u*(.78+light*.36);
         c.globalAlpha=light*(.68+.32*k)*climate.glow;
         c.drawImage(this.glow,x-r/2,y-r/2,r,r);
       }
     }
     c.lineCap='round';
     for(const a of climate.strikes){
       const p=a.age/a.life,x=a.x*w,y=a.y*line;
       if(a.wet){
         const r=u*(.5+(6+10*a.z)*p);
         c.globalAlpha=(1-p)*(.35+.49*a.z);
         c.strokeStyle='#ffffe7';c.lineWidth=(.49+.36*(1.-p))*u;
         c.beginPath();c.ellipse(x,y,r,.178*r,0,.28,5.8);c.stroke();
         if(a.kind===2||a.kind===3){
           c.fillStyle=a.kind===2?'#ffc3c0':'#d87c2e';c.beginPath();
           c.ellipse(x+.36*r,y,(2.6+a.z*1.8)*u,1.04*u,.12*sin(a.age*3.),0,TAU);c.fill();
         }
       }else if(a.kind===0){
         // A tiny fresh deposit is visible before the painted cap fills in.
         c.globalAlpha=clamp((1.-p)*2.)*(.65+.34*a.z);
         c.fillStyle='#f4faff';c.beginPath();
         c.ellipse(x,y,(1.26+a.z*1.86)*u,(.6+.7*a.z)*u,.15*(a.tone-.5),0,TAU);c.fill();
       }
     }
     for(const a of climate.motes){
       const {z,kind,spin,phase}=a;
       let x=a.x*w,y=a.y*line;
       if(x<0||x>w)continue;
       const opacity=clamp((a.stop-a.y)*78+.38)*(.46+.51*z);
       c.globalAlpha=opacity;
       if(kind===0){
         // Fine distant snow and near flakes have different fall speeds and focus.
         const r=(.69+z*z*2.98)*u;
         c.drawImage(this.bokeh,x-r*1.32,y-r*1.32,2.64*r,2.64*r);
         if(z>.55){
           c.fillStyle='#ffffff';c.beginPath();
           c.ellipse(x,y,r*.52,r*.40,spin,0,TAU);c.fill();
         }
       }else if(kind===1||kind===4){
         c.globalAlpha=(kind===1?.41:.86)*opacity;
         c.strokeStyle='#f9ffff';c.lineWidth=(.35+z*.65)*u;
         c.beginPath();c.moveTo(x,y);c.lineTo(x+(kind===4?0:2)*u,y-(kind===1?9+z*12:3.8)*u);c.stroke();
       }else{
         const spring=kind===2;
         const r=(spring?1.4+2.5*z:1.75+3.95*z)*u;
         c.save();c.translate(x,y);c.rotate(spin+.48*sin(phase*1.9));
         c.scale(r*(.19+.91*abs(sin(phase*2.7))),r*.83);
         c.fillStyle=(spring?['#ffa9ab','#fff3eb','#ee8e9d','#ffdbce']:['#b83e19','#e5972d','#98311b','#d84d22'])[floor(a.tone*4)];
         c.strokeStyle=spring?'#bc545361':'#6d361a77';c.lineWidth=.119;
         const leaf=spring?this.leaf:this.maple;c.fill(leaf);c.stroke(leaf);
         if(!spring){
           c.lineWidth=.067;c.strokeStyle='#692816b8';c.beginPath();c.moveTo(.04,1);c.lineTo(-.11,-1.1);c.moveTo(.0,.39);c.lineTo(-.81,-.18);c.moveTo(0,.43);c.lineTo(.76,-.24);c.stroke();
         }
         c.restore();
       }
     }
     c.restore();
   }
   bubble(x,y,r,alpha){
     const c=this.ctx;c.globalAlpha=alpha;
     c.strokeStyle='rgba(221,255,248,.75)';c.lineWidth=max(.41,r*.126);
     c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();
     c.fillStyle='rgba(249,255,239,.95)';c.beginPath();c.arc(x-r*.32,y-r*.39,r*.275,0,TAU);c.fill();
   }
   draw(world,climate,selected) {
     const {width:w,height:h,line,unit:u,time:t,prefs,air,food,rings,fish,tall}=world;
     const c=this.ctx,rh=h-line,n=prefs.particles;
     c.clearRect(0,0,w+1,h+1);
     this.cascade(world);
     if(n>0)this.above(world,climate,n);
     c.save();c.beginPath();c.rect(0,line,w,rh);c.clip();
     for(let f of fish) {
       const level=(f.y-line)/rh;
       if(level<.43)continue;
       const len=f.len*(.47+.54*abs(cos(f.yaw)));
       const y=line+rh*(.74+.178*f.z);
       c.globalAlpha=.16*clamp((level-.43)*2);
       c.drawImage(this.shadow,f.x-len*.57,max(f.y+len*.13,y),len*1.18,len*.20);
     }
     for(let i=0;i<floor(n*(tall?84:143));i++){
       const [a,b,d,e,k]=this.dust[i],q=frac(t*(.018+d*.028)+b);
       const x=frac(a+.012*sin(q*8.+d*8)+.008*cos(t*.72+b*6))*w;
       const y=line+(1-q)*rh;
       let r=(.69+d*1.9)*u;
       c.globalAlpha=(.12+.34*e)*(.73+.27*sin(t*1.6+k*8))*sin(q*PI);
       c.drawImage(d>.85?this.glow:this.bokeh,x-r,y-r,2*r,2*r);
     }
     // Pearl bubbles from the base of the plants.
     for(let i=0;i<floor(26*n);i++){
       const [a,b,d,e]=this.dust[56+i],q=frac(t*(.056+.116*e)+a);
       const x=(i%2?.862:.135)*w+u*(14*sin(14*q+e*8)+(b-.5)*65);
       const y=line+rh*(1-q)*.77;
       this.bubble(x,y,(.62+d*2.1)*u*(.59+q),.69*sin(PI*q));
     }
     for(let p of air)this.bubble(p.x,p.y,p.r,clamp(1-p.t/8)*.85*clamp((p.y-line)/14));
     for(let g of food){
       const r=u*(1.85+sin(g.seed)*.45);c.globalAlpha=clamp((17.-g.t)*.5);
       c.fillStyle='#864821';c.beginPath();c.arc(g.x,g.y,r*1.38,0,TAU);c.fill();
       c.fillStyle='#ffc563';c.beginPath();c.arc(g.x-.32*r,g.y-.27*r,r,0,TAU);c.fill();
       c.fillStyle='#ffed94';c.fillRect(g.x-.72*r,g.y-.82*r,r*.85,r*.65);
     }
     c.restore();
     for(let p of rings) {
       const progress=p.t/1.7;
       const r=(1-pow(1-progress,1.6))*u*117;
       c.globalAlpha=(1-progress)**2*p.force*.68;c.strokeStyle='#f9ffec';c.lineWidth=(1-progress)*1.45*u;
       for(let k=0;k<2;k++){
         const s=r-k*u*14;if(s<=0)continue;
         c.beginPath();c.ellipse(p.x,p.y,s,p.flat?s*.14:s*.92,0,0,TAU);c.stroke();
       }
     }
     c.globalAlpha=1;
     for(let f of fish) {
       const top=Math.max(line+10,f.y-f.len*(f.type.extent+.015));
       if(f.heart>world.elapsed){
         const life=clamp((f.heart-world.elapsed)/1.65);
         const k=clamp(u*.74,.7,1.25)*(1.+.13*sin(life*PI*4));
         c.save();
         c.translate(f.x+Math.cos(f.yaw)*f.len*.19+4*sin(life*5),top-16-33*(1-life)*u);
         c.scale(k,k);c.globalAlpha=clamp(life*3.7)*.97;
         c.fillStyle='#ff8273';c.strokeStyle='#fff2d6';c.lineWidth=1.4;
         c.shadowColor='#25474466';c.shadowBlur=5;
         c.beginPath();c.moveTo(0,6);
         c.bezierCurveTo(-14,-2,-6,-11,0,-5);
         c.bezierCurveTo(6,-11,14,-2,0,6);c.closePath();c.fill();c.stroke();
         c.restore();
       }
       if(!prefs.fishNames&&selected!==f)continue;
       const name=f.record.name||f.type.name;
       c.font='500 '+clamp(u*14,11,20)+'px "Microsoft YaHei",sans-serif';
       c.textAlign='center';c.textBaseline='bottom';c.shadowColor='#082e28';c.shadowBlur=4;
       c.fillStyle='#fffce5';c.fillText(name,clamp(f.x,42,w-42),top-4);
       c.shadowBlur=0;
     }
   }
 }
 return Effects;
})();
