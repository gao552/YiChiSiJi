'use strict';
const assert=require('node:assert/strict');
global.Pond=require('../Aquarium/src/pond.js');
require('../Aquarium/src/creatures.js');
require('../Aquarium/src/apps.js');
const {PondWorld,defaults,types,mesh,Bubbles,randomSeed,sanitize}=Pond;
const check=(condition,summary)=>{assert.ok(condition,summary);console.log('PASS ',summary)};
const families=new Set(types.map(t=>t.mesh));
check(types.length===48&&families.size===19,'47 fish varieties and one turtle in nineteen mesh families');
for(const n of families){
  const g=mesh(n);
  check(g.v.length%11===0&&g.i.length%3===0&&g.v.every(Number.isFinite)&&g.i.every(i=>i<g.v.length/11)&&g.v.length>1000,'Family '+n+' vertices and triangle indices');
}
const prefs=defaults(10000000,61117);
let saved=0;
const w=new PondWorld(prefs,197,()=>saved++,()=>true,10000000);
w.resize(2560,1440);
check(w.line===720&&!w.tall,'Front-facing landscape start with half the height underwater');
assert.deepEqual(w.fish.map(f=>f.type.name),['红白锦鲤','黄金锦鲤']);
check(w.fish.every(f=>f.growth===0&&f.record.bites===0)&&prefs.market.coins===1800,
  'Start with only a red-and-white koi fry, a gold koi fry and 1800 coins');
const before=w.fish.reduce((t,f)=>t+f.record.bites,0);
check(w.feed(1380,950,18)&&!w.feed(1000,780,18),'Feeding with quick duplicate suppression');
for(let i=0;i<1950;i++) w.step(1/30);
const eaten=w.fish.reduce((t,f)=>t+f.record.bites,0)-before;
check(w.fish.every(f=>f.record.bites>=2&&f.growth>0)&&saved>0&&!w.food.length,
  'Both koi eat, grow and request saving ('+eaten+' bites)');
const young=w.buy(Pond.offer(prefs,9),'朝露').fish;
const copy=sanitize(JSON.parse(JSON.stringify(prefs)));
check(copy.stock.at(-1).name==='朝露'&&copy.stock.length===w.fish.length,'Custom fish names and feeding history survive round-trip');
young.record.bites=young.genes.meals;
check(w.sell(young).value>0&&prefs.stock.length===2,'Sell by individual, including the matching record');
prefs.market.coins=100000;
for(let n=0;n<Pond.limit;n++)w.buy(Pond.offer(prefs,n%48),'');
check(w.fish.length===64&&prefs.stock.length===64,'Tank limit applies to simulation and storage');
for(const f of w.fish){f.record.bites=20;f.displayGrowth=1;}
for(const [width,height,level,zoom] of [[3840,2160,.5,1],[2560,1600,.62,1.7],[1366,768,.36,.55],[3440,1440,.5,1],[800,500,.62,1.65]]){
  prefs.water=level;prefs.zoom=zoom;
  w.resize(width,height);
  for(let i=0;i<90;i++){if(i%25===0)w.scatter(width*.45,height*.74);w.step(.067);}
  check(w.fish.every(f=>[f.yaw,f.vx,f.vy,f.vz,f.pitch,f.bend,f.phase,f.len].every(Number.isFinite)&&
    f.x>=0&&f.x<=width&&f.y>=height*level&&f.y<=height&&f.z>=0&&f.z<=1),'64 animals stay submerged on resize '+width+' x '+height);
}
prefs.water=.5;w.resize(2560,1440);
let launched=[];
const icons=Object.assign(Object.create(Bubbles.prototype),{
  world:w,open:v=>launched.push(v.id),rng:randomSeed(1269),
  apps:Array.from({length:72},(_,i)=>({id:String(i),title:'App '+i})),items:[],
  bottom:48,time:0,sheet:false
});
icons.resize();
check(icons.items.length===72,'All 72 eligible programs fit the main screen');
for(let i=0;i<800;i++)icons.step(1/30);
check(icons.items.every(b=>b.x>=b.r&&b.x<=w.width-b.r&&b.y>=w.line+b.r&&b.y<=w.height-icons.bottom-b.r),
  'Program icons float within the tank and stay above the taskbar');
const a=icons.items[5], x=a.x,y=a.y;
icons.down(x,y,5);icons.up(x,y,45);
check(launched.length===0,'No launch on single click');
icons.down(x,y,145);icons.up(x,y,196);
check(launched.length===1&&launched[0]===a.app.id,'Double click launches just that icon');
icons.down(x,y,390);icons.move(x-55,y-35,480);icons.up(x-55,y-35,580);
check(launched.length===1&&!icons.drag,'Drag releases without launch');
prefs.apps='sparse';icons.resize();
check(icons.items.length===12&&icons.pool.length===60,'Sparse mode keeps the rest in rotation');
const appeared=new Set();
for(let n=0;n<7200;n++){
  icons.step(1/30);
  for(const b of icons.items)appeared.add(b.app.id);
}
check(appeared.size===72,'Sparse mode eventually displays every program');
icons.arrange(true);
check(icons.items.length===72&&icons.items.every(b=>icons.hit(b.x,b.y)===b),'All apps remain reachable in a stationary grid');
prefs.apps='off';icons.arrange(false);
check(!icons.items.length,'Turning off bubbles leaves an unobstructed wallpaper');
