'use strict';
const assert=require('node:assert/strict');
global.Pond=require('../Aquarium/src/pond.js');
require('../Aquarium/src/climate.js');
let count=0;
const ok=(v,label)=>{assert.ok(v,label);count++;console.log('PASS ',label);};
const near=(a,b)=>Math.abs(a-b)<1e-6;
const advance=(c,t,amount=1,fps=30)=>{
  for(let i=0;i<Math.round(t*fps);i++)c.tick(1/fps,amount);
};
const testShelf=c=>{
  const w=360,h=120,sites=new Uint8Array(w*h*4);
  for(let x=0;x<w;x++){
    for(const y of [23,52,90])sites.fill(255,(y*w+x)*4,(y*w+x)*4+4);
    for(const y of [24,53,91])sites.fill(255,(y*w+x)*4,(y*w+x)*4+4);
  }
  c.connectSites(sites,w,h);
};
const C=Pond.Climate;
const spring=new C(0);
testShelf(spring);
advance(spring,1);
spring.set(3);
ok(spring.snow===0&&spring.p===0&&spring.water[0]===1&&spring.air[0]===1,'No snow-cover or water change on selecting winter');
advance(spring,1.5);
const first=spring.motes.filter(a=>a.kind===0);
ok(first.length>1&&first.every(a=>a.y<.42)&&spring.snow===0,'Snow enters through the sky before collecting');
advance(spring,4.5);
ok(spring.snow>.02&&spring.snow<.14&&spring.water[0]>.997,'Light deposit precedes cooling of the pool');
ok(spring.strikes.some(a=>a.kind===0&&!a.wet)&&spring.map.some(v=>v>0),'Individual flakes add to painted shelves');
advance(spring,9);
ok(spring.snow>.42&&spring.snow<.61&&spring.motes.filter(a=>a.kind===0).length>200,'Midwinter storm and partial accumulation');
const save=[spring.snow,...spring.water,...spring.air];
spring.set(0);
ok([spring.snow,...spring.water,...spring.air].every((v,i)=>v===save[i]),'Picking another season preserves live weather and temperature');
advance(spring,7);
const thaw=spring.snow;
ok(thaw>0&&thaw<save[0]&&spring.thaw>0,'Return to spring starts with meltwater');
spring.set(3,15);
ok(spring.snow===thaw,'Second interruption resumes from the existing cover');
advance(spring,15);
ok(spring.snow>.99999&&!spring.changing&&spring.water[3]===1,'15 second storm reaches full winter');
const serial=spring.serial;
spring.set(3);
ok(spring.serial===serial&&!spring.changing,'Choosing the current season never resets it');
for(const duration of [15,30,60,120]){
 for(let from=0;from<4;from++)for(let to=0;to<4;to++){
   if(from===to)continue;
   const c=new C(from,duration);
   c.set(to);
   let last=c.snow,clocks=new Set(),maxRain=0,maxGlow=0;
   for(let i=0;i<30*duration;i++){
     c.tick(1/30,0);
     assert.ok(to===3?c.snow+1e-9>=last:c.snow-1e-9<=last);
     for(const w of [c.air,c.water]){
       assert.ok(near(w.reduce((a,b)=>a+b),1)&&w.every(v=>v>=-1e-7&&v<=1+1e-7));
     }
     last=c.snow;clocks.add(c.phase);maxRain=Math.max(c.rain,maxRain);maxGlow=Math.max(c.glow,maxGlow);
     if(i<30*duration-1)assert.ok(c.changing);
   }
   if(to===1)assert.ok(maxRain>.98&&maxGlow>.98);
   assert.ok(clocks.size>=5&&c.p===1&&near(c.snow,+(to===3))&&c.water[to]===1);
 }
 ok(true,'All 12 directed changes complete in '+duration+' seconds with ordered phases');
}
for(let fps of [24,30,45,60]){
 const a=new C(0);a.set(3);advance(a,15,0,fps);
 assert.ok(near(a.snow,(.5-.1505)/.695));
}
ok(true,'Equal deposition after 15 seconds across all four frame rates');
const busy=new C(2,30);
testShelf(busy);
for(let i=0;i<8;i++){
 busy.set([3,0,1,2][i%4]);
 advance(busy,17,2);
 for(const a of busy.motes)assert.ok([a.x,a.y,a.stop,a.phase,a.spin].every(Number.isFinite));
 assert.ok(busy.motes.length<=1550&&busy.strikes.length<=530);
}
ok(true,'Repeated changes with maximum particle density remain bounded');
ok(Pond.sanitize({version:1,stock:[{kind:9,name:'云雀',seed:352,age:1,last:Date.now(),bites:3}],apps:'all',water:.44}).duration===30,
   'Version 1 saves gain a default 30 second weather clock');
console.log('passed '+count+' climate checks');
