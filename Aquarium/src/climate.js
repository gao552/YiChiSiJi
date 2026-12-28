'use strict';
// seconds are measured independently of fish speed. A change of target keeps
// the current atmosphere, water temperature and deposited snow intact.
Pond.Climate=(()=>{
 const {clamp,mix,randomSeed,TAU}=Pond;
 const {sin,cos,min,max,abs,floor}=Math;
 const smooth=(lo,hi,x)=>{x=clamp((x-lo)/(hi-lo));return x*x*(3-2*x);};
 const hump=(a,b,c,d,t)=>smooth(a,b,t)*(1-smooth(c,d,t));
 // Integral of the snowfall rate: dry delay, rising precipitation, steady snow,
 // then a taper. Once deposited, snow persists even when the sky clears.
 function snowfall(x){
   const ramp=(a,b)=>x<a?0:x>b?x-(a+b)/2:(x-a)*(x-a)*.5/(b-a);
   return clamp((ramp(.055,.246)-ramp(.718,.973))/.695);
 }
 const blend=(base,goal,p)=>base.map((v,i)=>mix(v,+(goal===i),p));
 const side=384,rows=128;
 class Climate {
   constructor(index,duration=30,seed=3846){
     this.target=index;this.length=duration;this.p=1;this.t=0;this.serial=0;
     this.air=this.startAir=this.water=this.startWater=blend([0,0,0,0],index,1);
     this.snow=this.startSnow=+(index===3);
     this.map=new Uint8Array(side*rows);this.mapWidth=side;this.mapHeight=rows;
     this.rng=randomSeed(seed);this.rates=[0,0,0,0,0,0];
     this.motes=[];this.strikes=[];this.land=null;this.prev=index;
     this.last=-1;this.temp=0;this.initial=true;this.updateState();
   }
   get changing(){return this.p<1;}
   get seconds(){return this.p*this.length;}
   get phase(){
     const segments=[
       ['暖风初至','溪冰消融','枝头抽芽','桃花次第开','桃溪初晴'],
       ['初雨入湖','山色渐青','新荷舒展','流萤初现','夏山听泉'],
       ['西风起','草木染金','枫叶转红','落叶入水','枫渡斜阳'],
       ['初雪纷飞','松针挂雪','瓦上积白','山石覆雪','寒江暮雪']
     ];
     const part=this.p<.15?0:this.p<.36?1:this.p<.63?2:this.p<1?3:4;
     if(part===1&&this.target===0&&this.startSnow<.01)return '草木回青';
     return segments[this.target][part];
   }
   set(index,duration=this.length){
     if(index===this.target)return false;
     this.prev=this.target;this.target=index;this.length=duration;
     this.startAir=this.air.slice();this.startWater=this.water.slice();this.startSnow=this.snow;
     this.p=0;this.serial++;this.initial=false;this.updateState();
     return true;
   }
   updateState(){
     const p=this.p,k=this.target;
     const winter=k===3,thaw=!winter&&this.startSnow>.005;
     this.air=blend(this.startAir,k,smooth(.03,.68,p));
     // Under the waterline the light responds after the air. The renderer
     // propagates the temperature through the depth of the tank.
     this.water=blend(this.startWater,k,smooth(.20,.98,p));
     this.snow=winter?mix(this.startSnow,1,snowfall(p)):this.startSnow*(1-smooth(.034,.879,p));
     const storm=winter?hump(.004,.27,.68,1,p):0;
     this.falling=winter?.19*smooth(0,.085,p)+.63*storm+.82*this.startSnow*(1-smooth(0,.15,p)):
         this.startSnow*.19*(1-smooth(0,.17,p));
     this.rain=k===1?hump(.032,.185,.368,.62,p):0;
     this.wind=hump(.01,.19,.55,.94,p);
     this.thaw=thaw?hump(.02,.20,.52,.88,p)*this.startSnow:0;
     this.cloud=winter?hump(.01,.21,.6,.96,p):this.rain*.74;
     this.petals=(k===0?smooth(.4,.86,p):0)+this.startAir[0]*(1-smooth(0,.45,p))*(.85+3.2*this.wind);
     this.leaves=(k===2?smooth(.27,.82,p):0)+this.startAir[2]*(1-smooth(0,.45,p))*(.64+3.9*this.wind);
     this.glow=k===1?smooth(.59,.98,p):this.startAir[1]*(1-smooth(.02,.22,p));
     this.temp=this.air[3];
   }
   // Read only upward-facing snow shelves, never the sky, waterfall or lake.
   // Traces use the same coordinates as the painter's surface map on the GPU.
   connectSites(data,w,h){
     this.land=Array.from({length:w},(_,x)=>{
       const stops=[];
       for(let y=2;y<h-4;y++){
         const i=(y*w+x)*4;
         if(data[i]>178&&data[i-w*4]<136&&data[i+w*4]>140)stops.push(y/h);
       }
       return stops;
     });
   }
   mark(x,y,amount){
     const i=floor(x*side),j=floor(y*rows);
     for(let a=max(0,i-2);a<=min(side-1,i+2);a++){
       for(let b=max(0,j-1);b<=min(rows-1,j+1);b++){
         const idx=b*side+a;
         const d=amount/(1+(a-i)**2+2*(b-j)**2);
         this.map[idx]=clamp(this.map[idx]+d,0,255);
       }
     }
   }
   launch(kind,initial=false){
     const r=this.rng;
     const z=r(),seed=r()*TAU;
     let x=r()*1.13-.06,y=-.016,stop=1,wet=false;
     if(kind===0||kind===1){
       const path=this.land?.[floor(x*this.land.length)];
       if(path?.length&&z<.81&&r()>.13){
         const i=floor(r()**1.75*path.length);
         stop=path[i];
       }else{
         stop=(x>.409?.854+.145*r():.905+.094*r());
         wet=true;
       }
     }else if(kind===2||kind===3){
       if(r()<.91){
         const which=r();
         if(which<.62){x=.26+r()*.064;y=.67+r()*.115;}
         else if(which<.84){x=.097+r()*.045;y=.616+r()*.113;}
         else{x=.01+r()*.057;y=.50+r()*.112;}
       }
       stop=.897+.099*r();wet=true;
     }else if(kind===4){
       x=.142+r()*.118;y=.684+r()*.009;stop=.793+r()*.022;
     }
     if(stop<=y+.015)return;
     const velocity=kind===1?1.44+1.83*z:kind===4?.34+.45*z:kind===0?.09+.19*z:.064+.095*z;
     const phase=initial?r():0;
     this.motes.push({kind,x,px:x,py:y,stop,y:mix(y,stop,phase),start:y,v:velocity,z,seed,
        phase:seed,wet,spin:r()*TAU,offset:r(),tone:r()});
   }
   tick(dt,amount=1){
     if(dt<=0)return;
     this.t+=dt;
     if(this.p<1){
       this.p=min(1,this.p+dt/this.length);
       if(this.p>1-1e-7)this.p=1;
       this.updateState();
       if(this.p===1)this.map.fill(0);
     }
     if(!amount){this.motes.length=this.strikes.length=0;this.initial=false;return;}
     const rates=[this.falling*186,this.rain*443,this.petals*4.7,this.leaves*3.5,this.thaw*8];
     for(let i=0;i<5;i++){
       this.rates[i]+=rates[i]*amount*dt;
       if(this.initial)this.rates[i]+=amount*[160*this.falling/.19,0,15*this.petals,11*this.leaves,0][i];
       while(this.rates[i]>=1){this.rates[i]--;if(this.motes.length<1550)this.launch(i,this.initial);}
     }
     this.initial=false;
     const t=this.t;
     for(let i=this.motes.length-1;i>=0;i--){
       const a=this.motes[i],{kind,z}=a;
       a.py=a.y;a.px=a.x;
       if(kind===4)a.v+=2.6*dt;
       a.y+=a.v*dt;
       const d=a.stop-a.y;
       a.phase+=dt*(.86+z+.31*sin(t*.83));
       if(kind===0) {
         // Flakes in the same gust drift together. Curves converge on the
         // selected branch/roof face at impact instead of crossing the house.
         a.x=a.px+(.007*sin(a.phase)+.005*cos(t*.63)+.012+.012*this.wind)*dt;
         if(!a.wet)a.x=mix(a.x,a.anchor??(a.anchor=a.px),1-Math.exp(-dt*.75/max(.022,d)));
       }else if(kind===1){a.x-=dt*.076;}
       else if(kind!==4){
         a.x+=dt*(.024+.031*this.wind+.026*sin(a.phase*2)+.011*sin(t*1.2));
         a.y+=.018*dt*sin(a.phase*3.1);
       }
       a.spin+=dt*(1.5+z*2.8);
       if(a.y<a.stop&&a.x>-.14&&a.x<1.15)continue;
       this.motes.splice(i,1);
       if(a.x<0||a.x>1||a.stop>.996)continue;
       if(!a.wet&&kind===0&&this.target===3&&this.p<1){
         this.mark(a.x,a.stop+.005,32+43*z);
       }
       if(this.strikes.length<530&&(kind!==1||this.rng()<.45)){
         this.strikes.push({x:a.x,y:a.stop,age:0,kind,wet:a.wet,z,tone:a.tone,
           life:!a.wet&&kind===0?2.7+z*2.5:kind>=2?2.5+z:kind===1?.58+z*.34:1.1});
       }
     }
     let n=0;
     for(const a of this.strikes){
       a.age+=dt;if(a.age<a.life)this.strikes[n++]=a;
     }
     this.strikes.length=n;
     if(t-this.last>.85&&this.p<1){
       this.last=t;
       for(let j=0;j<this.map.length;j++)if(this.map[j])this.map[j]*=this.target===3?.94:.60;
     }
   }
 }
 return Climate;
})();
