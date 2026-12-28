'use strict';
const assert=require('node:assert/strict');
const P=require('../Aquarium/src/pond.js');
const {PondWorld,types,defaults,sanitize,offer,traits,bond,life,friendly}=P;
global.Pond=P;
require('../Aquarium/src/archive.js');
const start=1798456700000;
let count=0;
function check(label,fn){fn();console.log('PASS ',label);count++;}
function tank(prefs,save=()=>true,now=start){
  if(!prefs){prefs=defaults(now,13091);prefs.stock=[];}
  const world=new PondWorld(prefs,497,()=>{},save,now);
  world.resize(1280,720);return world;
}
function advance(w,seconds){for(let i=0;i<seconds*30;i++)w.step(1/30);}
const canBuy=(w,kind=12)=>offer(w.prefs,kind);
const copy=obj=>JSON.parse(JSON.stringify(obj));
check('Only a new tank gets the two starter koi. Saved fish and empty tanks stay unchanged',()=>{
  let data=null;
  const archive=new P.Archive(()=>({getItem:()=>data,setItem:(_,json)=>{data=json;}}));
  const fresh=archive.load(start);
  assert.deepEqual(fresh.stock.map(r=>r.kind),[0,1]);
  assert.ok(fresh.stock.every(r=>life(r,start).stage==='鱼苗'));
  const previous=[0,12,2,11,13,1,4,3,11,10,7,7,7,7,7,7];
  fresh.stock=previous.map((kind,i)=>P.fry({kind,seed:501+i},start,'旧友'+i));
  fresh.market.coins=324;
  assert.ok(archive.write(fresh));
  assert.deepEqual(archive.load(start),fresh);
  fresh.stock=[];
  assert.ok(archive.write(fresh));
  assert.deepEqual(archive.load(start),fresh);
});
check('An unreadable, newer or unavailable save is never replaced with a starter tank',()=>{
  for(const json of ['{','{"version":9,"stock":[]}','{"version":2}']){
    let written=false;
    const file=new P.Archive(()=>({getItem:()=>json,setItem:()=>{written=true;}}));
    assert.equal(file.write(file.load(start)),false);
    assert.equal(written,false);
  }
  const blocked=new P.Archive(()=>{throw new Error('denied');});
  assert.equal(blocked.write(blocked.load(start)),false);
});
check('Old preferences, names, feeding history and mature state migrate once',()=>{
  const old={version:1,stock:[
    {kind:5,name:'明月',age:20,bites:0,seed:789,last:start-4000},
    {kind:10,name:'小龟',age:0,bites:1,seed:191,last:start-5}
  ],season:-2,water:.41,apps:'off',fishNames:true};
  const p=sanitize(old,start);
  assert.equal(p.version,3);assert.equal(p.sharpness,.25);
  assert.deepEqual([p.season,p.water,p.apps,p.fishNames],[-2,.41,'off',true]);
  assert.equal(p.stock.length,2);assert.equal(p.stock[0].name,'明月');
  assert.equal(p.stock[0].seed,789);assert.equal(p.stock[1].bites,1);
  assert.equal(life(p.stock[0],start).adult,true);
  p.market.coins=0;
  assert.deepEqual(sanitize(copy(p),start),p);
  assert.equal(sanitize({version:1,stock:[]},start).stock.length,0);
});
check('V2 progress and affection freeze exactly once, with an untouched backup',()=>{
  const old=defaults(start,123);old.version=2;old.market.coins=579;
  old.stock=[{kind:0,seed:13091,bites:2,born:start-50000,last:start-5000,name:'松子',locked:true},
    {kind:1,seed:13093,bites:0,born:start-1000,last:0,raised:true}];
  const legacy=JSON.stringify(old),db=new Map([['pond',legacy],['pond:before-1.2','original']]);
  const archive=new P.Archive(()=>({getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}),'pond');
  const migrated=archive.load(start),[a,b]=migrated.stock;
  assert.equal(a.growth,.3350890393779784);assert.equal(bond(a),40);
  assert.ok(!friendly(a)&&a.locked);assert.equal(b.growth,1);
  assert.deepEqual(migrated.market,old.market);assert.ok(archive.write(migrated));
  assert.equal(db.get('pond:before-1.2'),'original');assert.equal(db.get(archive.backup),legacy);
  assert.deepEqual(archive.load(start+86400000),migrated);
  assert.ok(P.eat(a,start+86400000));assert.equal(bond(a),45);
  assert.ok(archive.write(migrated));assert.equal(db.get(archive.backup),legacy);
});
check('48 stable IDs, 12 butterflyfishes and distinct catalogue entries',()=>{
  assert.deepEqual(types.slice(0,12).map(x=>x.mesh),[0,0,0,0,1,2,1,3,3,4,5,0]);
  assert.equal(new Set(types.map(t=>t.name)).size,48);
  assert.equal(types.filter(t=>t.group===0).length,12);
  assert.ok(types.every((t,i)=>t.kind===i&&t.extent>0&&t.nose>0&&t.cap>0&&t.cost>0));
});
check('Seed controls size, pattern, colour, behaviour and profit across 12288 individuals',()=>{
  for(const t of types){
    const outcomes=Array.from({length:256},(_,i)=>{
      const rec={kind:t.kind,seed:0xfffff001+i};
      const g=traits(rec);
      assert.deepEqual(traits(copy(rec)),g);
      assert.ok(g.max10<=t.cap*10&&g.max10>=t.cap*7);
      assert.ok(g.value>t.cost&&g.value<=t.cost*2.70);
      assert.ok(g.pattern>=0&&g.pattern<=1&&Math.abs(g.tone)<=1);
      return g;
    });
    for(const field of ['max10','value','tone','ink','pattern','finish','temperament']){
      assert.ok(new Set(outcomes.map(g=>g[field])).size>=4,t.name+': '+field);
    }
    assert.notEqual(traits({kind:t.kind,seed:83}).ink,traits({kind:t.kind,seed:595}).ink);
  }
});
check('Each first adoption is a named fry and the exact preview is purchased',()=>{
  const w=tank();w.prefs.market.coins=200000;
  for(const t of types){
    const offer0=canBuy(w,t.kind),before=w.prefs.market.coins;
    const {fish:f}=w.buy(offer0,'  初见  ');
    assert.equal(f.record.name,'初见');assert.equal(f.record.bites,0);
    assert.equal(life(f.record,w.now).p,0);
    assert.equal(w.prefs.market.coins,before-t.cost);
    assert.deepEqual(f.genes,traits(offer0));
    assert.notEqual(canBuy(w,t.kind).seed,offer0.seed);
    assert.ok(w.sell(f).error);
    assert.ok(w.buy(offer0,'重复').error);
  }
  assert.equal(new Set(w.fish.map(f=>f.record.seed)).size,types.length);
});
check('Buying never resets another offer, and relaunch preserves wallet and candidate',()=>{
  let stored=null;const w=tank(undefined,p=>{stored=copy(p);return true;});
  const first=canBuy(w),other=canBuy(w,20);
  const f=w.buy(first,'阿月').fish;
  assert.deepEqual(canBuy(w,20),other);
  assert.equal(w.edit(f,{name:'塘边 <小七>',locked:true}),true);
  const reloaded=tank(sanitize(stored,start));
  assert.deepEqual(canBuy(reloaded),canBuy(w));
  assert.equal(reloaded.fish[0].record.name,'塘边 <小七>');
  assert.equal(reloaded.fish[0].record.locked,true);
  assert.equal(reloaded.prefs.market.coins,P.initialBalance-types[12].cost);
  assert.deepEqual(reloaded.fish[0].genes,f.genes);
});
check('A failed save leaves coins, inventory, name and offer untouched',()=>{
  let ok=false;
  const w=tank(undefined,()=>ok);
  const before=copy(w.prefs);
  assert.ok(w.buy(canBuy(w),'小满').error);
  assert.deepEqual(w.prefs,before);assert.equal(w.fish.length,0);
  ok=true;const f=w.buy(canBuy(w),'小满').fish;ok=false;
  f.record.growth=1;const prior=copy(w.prefs);
  assert.equal(w.edit(f,{name:'已改名'}),false);
  assert.ok(w.sell(f).error);assert.ok(w.release(f).error);assert.deepEqual(w.prefs,prior);
  assert.equal(w.fish[0],f);
});
check('Insufficient coins, invalid offers and a full tank cannot charge the owner',()=>{
  const w=tank();
  w.prefs.market.coins=3;
  assert.ok(w.buy(canBuy(w),'x').error);assert.equal(w.prefs.market.coins,3);
  for(const kind of [-1,33.4,'11',990,undefined])assert.ok(w.buy({kind,seed:1}).error);
  w.prefs.market.coins=200000;
  for(let n=0;n<64;n++)assert.ok(w.buy(canBuy(w,n%48)).fish);
  const prev=copy(w.prefs);assert.ok(w.buy(canBuy(w)).error);
  assert.deepEqual(w.prefs,prev);assert.equal(w.fish.length,64);
});
check('An unfed fry stays a fry indefinitely. Every full interval allows one real meal',()=>{
  const w=tank(),f=w.buy(canBuy(w)).fish;
  const baby=life(f.record,w.now);
  w.step(1/60,w.now+1000*86400*60);
  assert.deepEqual(life(f.record,w.now),baby);assert.equal(baby.hunger,100);
  assert.ok(baby.bitesLeft>=20);assert.ok(w.sell(f).error);
  assert.equal(P.mealInterval,600000);
  for(let n=0;n<baby.bitesLeft;n++){
    assert.equal(life(f.record,w.now).bitesLeft,baby.bitesLeft-n);
    assert.ok(P.eat(f.record,w.now));assert.equal(P.hunger(f.record,w.now),0);
    const fed=copy(f.record);
    assert.equal(P.eat(f.record,w.now+P.mealInterval-1),false);
    assert.deepEqual(f.record,fed);
    w.step(.03,w.now+P.mealInterval);
  }
  assert.ok(life(f.record,w.now).adult);
  assert.equal(life(f.record,w.now).len10,f.genes.max10);
  for(let n=0;n<40;n++){
    assert.ok(P.eat(f.record,w.now));w.step(.03,w.now+P.mealInterval);
  }
  assert.equal(life(f.record,w.now).len10,f.genes.max10);
  assert.equal(bond(f.record),100);assert.equal(f.growth,1);
});
check('A hand-fed pellet is reserved and must reach the chosen mouth, then has a cooldown',()=>{
  const w=tank(),f=w.buy(canBuy(w,12)).fish,other=w.buy(canBuy(w,15)).fish;
  assert.equal(w.handFeed(f),true);assert.equal(w.handFeed(f),false);
  assert.equal(bond(f.record),0);assert.equal(w.food.length,1);
  advance(w,2);
  assert.equal(f.record.bites,1);assert.equal(other.record.bites,0);
  assert.equal(bond(f.record),f.genes.temperament.gain);assert.equal(w.handFeed(f),false);
  assert.ok(w.handFeed(other));advance(w,2);assert.equal(other.record.bites,1);
  const then=f.record.last,fed=copy(f.record);
  assert.ok(!w.feed(f.x,f.y,50));
  w.prefs.speed=2;advance(w,8);assert.ok(!w.handFeed(f));
  w.step(.03,then+P.mealInterval/2);
  assert.equal(P.hunger(f.record,w.now),50);assert.equal(P.mealCountdown(w.nextMeal),'5:00');
  const again=tank(sanitize(copy(w.prefs),w.now),undefined,w.now);
  assert.ok(!again.handFeed(again.fish[0]));assert.equal(again.nextMeal,300000);
  w.step(.03,then+P.mealInterval-1);
  assert.ok(!w.handFeed(f));assert.equal(P.hunger(f.record,w.now),99);
  assert.deepEqual(f.record,fed);
  w.step(.03,then+P.mealInterval);assert.equal(P.hunger(f.record,w.now),100);
  assert.ok(!w.handFeed(other));assert.ok(w.handFeed(f));advance(w,2);assert.equal(f.record.bites,2);
});
check('A full fish ignores scattered food while a hungry neighbour eats',()=>{
  const w=tank(defaults(start,9981)),[full,hungry]=w.fish;
  assert.ok(w.handFeed(full));advance(w,2);
  const before=copy(full.record);
  assert.ok(w.feed(full.x,full.y,18));advance(w,20);
  assert.deepEqual(full.record,before);assert.equal(hungry.record.bites,1);
  assert.ok(!w.feed(hungry.x,hungry.y));
});
check('Releasing any age never credits coins, never touches a different pet and has no quota',()=>{
  let stored;
  const w=tank(defaults(start,472),p=>{stored=copy(p);return true;});
  const keeper=w.fish[0],fry=w.fish[1];
  assert.ok(w.edit(fry,{locked:true}));assert.ok(w.release(fry).error);
  assert.ok(w.edit(fry,{locked:false}));assert.ok(w.handFeed(fry));w.visitors=[fry,keeper];
  const market=copy(w.prefs.market);
  assert.equal(w.release(fry).value,0);
  assert.deepEqual(w.food,[]);assert.equal(w.favorite,null);assert.deepEqual(w.visitors,[keeper]);
  assert.ok(w.release(fry).error&&w.sell(fry).error);
  assert.deepEqual(stored.stock,[keeper.record]);assert.deepEqual(stored.market,market);
  for(let i=0;i<5;i++){
    const {fish:f}=w.buy(canBuy(w,0),'同名');
    f.record.growth=i%2;
    const wallet=copy(w.prefs.market);
    assert.equal(w.release(f).value,0);assert.deepEqual(stored.market,wallet);
    assert.deepEqual(w.fish,[keeper]);
  }
  assert.equal(w.release(keeper).value,0);
  assert.deepEqual(tank(sanitize(stored,start)).fish,[]);
});
check('From fry through care, affection, sale and reinvestment, with no double selling',()=>{
  let stored;
  const w=tank(undefined,p=>{stored=copy(p);return true;});
  const f=w.buy(canBuy(w,13),'溪月').fish,estimated=f.genes.value;
  const paid=w.prefs.market.coins;
  let mouthfuls=0;
  while(f.growth<1&&mouthfuls<40){
    assert.ok(w.handFeed(f));advance(w,2);mouthfuls++;w.step(.03,w.now+P.mealInterval);
  }
  assert.equal(mouthfuls,f.genes.meals);
  assert.equal(f.growth,1);assert.equal(friendly(f.record),bond(f.record)>=75);
  assert.ok(w.edit(f,{locked:true}));assert.ok(w.sell(f).error);
  assert.ok(w.edit(f,{name:'白月',locked:false}));assert.equal(f.genes.value,estimated);
  assert.equal(w.sell(f).value,estimated);
  assert.equal(w.fish.length,0);assert.equal(w.prefs.market.coins,paid+estimated);
  assert.ok(w.sell(f).error);
  assert.equal(stored.stock.length,0);
  const next=tank(sanitize(stored,w.now),undefined,w.now);
  assert.ok(next.buy(canBuy(next,25),'朝阳').fish);
  assert.equal(next.prefs.market.coins,paid+estimated-types[25].cost);
});
check('After releasing the last fish an empty wallet can still start over without free coins',()=>{
  const w=tank();w.prefs.market.coins=0;
  assert.ok(w.buy(canBuy(w,1)).error);
  const f=w.buy(canBuy(w,0)).fish;
  assert.ok(f&&f.growth===0&&w.prefs.market.coins===0);
  assert.ok(w.buy(canBuy(w,0)).error);
  assert.equal(w.release(f).value,0);
  assert.equal(w.prefs.market.coins,0);assert.equal(w.adoptionCost(types[0]),0);
  w.prefs.market.coins=Math.min(...types.map(t=>t.cost));
  assert.equal(w.adoptionCost(types[0]),types[0].cost);
});
check('Companions follow a moving pointer, pause near it and leave when the cursor disappears',()=>{
  const w=tank(),f=w.buy(canBuy(w,13),'溪月').fish;
  const y=f.y,x=f.x+245;
  f.record.affection=74;
  w.pointer(x,y);w.step(.03);assert.ok(!f.following);
  f.record.affection=75;
  const distance=()=>Math.hypot(f.x-x,f.y-y);
  const before=distance();
  for(let n=0;n<125;n++){w.pointer(x,y);w.step(1/30);}
  assert.ok(f.following);assert.ok(distance()<before*.45,'did not approach: '+distance());
  w.pointer();w.step(.03);assert.ok(!f.following);
  w.pointer(f.x-200,f.y);w.step(.03);assert.ok(f.following);
  advance(w,5.3);assert.ok(!f.following);
  w.pointer(f.x,5);assert.equal(w.cursor,null);
});
check('Only three companions greet at once, favouring the recently handled pet',()=>{
  const w=tank();w.prefs.market.coins=20000;
  for(let i=0;i<12;i++)w.buy(canBuy(w,12)).fish.record.affection=100;
  w.favorite=w.fish.at(-1);w.pointer(w.width*.45,w.height*.67);w.step(.03);
  assert.equal(w.fish.filter(f=>f.following).length,3);assert.ok(w.favorite.following);
  w.scatter(w.favorite.x,w.favorite.y);w.step(.03);assert.ok(!w.favorite.following);
});
check('A new arrival has space clear of application bubbles and other fish',()=>{
  const w=tank(),f=w.buy(canBuy(w)).fish;
  const icon={x:f.x+94,y:f.y,r:40};
  const g=w.buy(canBuy(w,13),'三月',[icon]).fish;
  assert.ok(Math.hypot(g.x-f.x,g.y-f.y)>(g.len+f.len)*.5);
  assert.ok(Math.hypot(g.x-icon.x,g.y-icon.y)>icon.r+g.len*.6);
});
check('Picking a fish prefers the nearest visible layer',()=>{
  const w=tank(),a=w.buy(canBuy(w,12)).fish,b=w.buy(canBuy(w,13)).fish;
  a.x=b.x;a.y=b.y;a.z=.1;b.z=.9;
  assert.equal(w.hit(a.x,a.y),b);assert.equal(w.hit(1,1),null);
});
check('All four temperaments make friends at the displayed number of bites',()=>{
  const seen=new Set();
  for(let seed=1;seed<=100;seed++){
    const rec=P.fry({kind:12,seed},start),t=traits(rec).temperament;
    const meals=Math.ceil(75/t.gain);
    assert.ok(meals>=15&&t.gain<=5);
    for(let i=0;i<meals;i++){
      assert.ok(!friendly(rec));assert.ok(P.eat(rec,start+i*P.mealInterval));
    }
    assert.ok(friendly(rec));seen.add(t.label);
  }
  assert.equal(seen.size,4);
});
console.log('passed '+count+' market and companion checks');
