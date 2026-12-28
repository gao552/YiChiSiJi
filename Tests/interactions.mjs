// This module is only embedded when building with -p:FishChecks=true.
// Runs inside the isolated --render WebView, with no access to real pets or app launches.
export async function exercise(state,menu,step,paint,which){
  const {world:w,canvas,renderer,prefs,bubbles}=state;
  const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const log=[];
  function assert(value,label){
    if(!value)throw Error('UI check failed: '+label);
    log.push(label);
  }
  const el=code=>$('[data-act="'+code+'"]');
  function click(code){
    const button=el(code);
    if(!button||button.disabled||!button.getClientRects().length)throw Error('Unavailable action: '+code);
    button.click();
  }
  function type(value){
    const input=$('#petInput');
    input.focus();input.value=value;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
    input.blur();
  }
  function pointer(key,x,y){
    canvas.dispatchEvent(new PointerEvent('pointer'+key,{clientX:x,clientY:y,pointerId:7,pointerType:'mouse',
      button:0,bubbles:true,isPrimary:true,cancelable:true}));
  }
  function tap(x,y){pointer('down',x,y);pointer('up',x,y);}
  function advance(n){for(let i=0;i<n;i++)step(1/30);menu.clock();}
  function fits(label){
    const body=$('#body'),panel=$('#panel'),rect=panel.getBoundingClientRect();
    assert(rect.right<=innerWidth&&rect.height<=innerHeight&&body.scrollWidth<=body.clientWidth+1&&
      $('#foot').scrollWidth<=$('#foot').clientWidth+1,label+' fits');
  }
  if(which==='atlas'){
    const items=Pond.types.map(({kind},i)=>({record:{kind,seed:(i+3)*317}}));
    const portraits=renderer.portraits(items);
    assert(portraits.length===48&&new Set(portraits).size===48,'48 unique portraits');
    const sheet=document.createElement('div');
    sheet.style.cssText='position:fixed;inset:0;background:#e4efe5;display:grid;grid-template:repeat(6,1fr)/repeat(8,1fr);color:#194837';
    items.forEach(({record},i)=>{
      const cell=document.createElement('div'),img=new Image();
      cell.style.cssText='display:grid;place-items:center;border:1px solid #14382711;grid-template-rows:1fr 22px;min-height:0';
      img.src=portraits[i];img.style.cssText='max-height:calc(16.66vh - 25px);max-width:12.4vw';
      cell.append(img,i+'  '+Pond.types[record.kind].name);sheet.append(cell);
    });
    document.body.append(sheet);await Promise.all(all('img').map(img=>img.decode()));return log;
  }
  assert(w.fish.map(f=>f.type.name).join(',')==='红白锦鲤,黄金锦鲤'&&w.fish.every(f=>f.growth===0),'two starter koi fry');
  const key='lotus:check:'+Date.now();
  const archive=new Pond.Archive(()=>localStorage,key);
  const restore=()=>new Pond.Archive(()=>localStorage,key).load(w.now);
  const index=w.fish.length,initial=prefs.market.coins;
  try{
    const legacy=JSON.stringify({stock:[{kind:3,seed:987,age:12,name:'白露',bites:5,last:w.now}],version:1,apps:'sparse'});
    localStorage.setItem(key,legacy);
    const old=archive.load(w.now);
    assert(old.stock[0].name==='白露'&&old.stock[0].raised&&archive.write(old)&&localStorage.getItem(archive.backup)===legacy,'V1 backup');
    w.persist=next=>archive.write(next);
    w.dirty=()=>archive.write(prefs);
    assert(all('#dock button').map(b=>b.dataset.act).join(',')==='grid,toggle','only grid and settings in dock');
    tap(w.width*.335,w.line*.51);
    assert(menu.opened&&all('.offer').length===12,'house opens butterflyfish');
    for(const [i,group] of Pond.categories.entries()){
      click('filterFish@'+i);
      assert(all('.offer').length===Pond.types.filter(t=>t.group===i).length,group);
      fits(group);
    }
    click('filterFish@0');
    const preview=Pond.offer(prefs,13);
    click('pick@13');fits('naming');
    const grownImage=$('#portrait').src;
    click('pose@0');assert($('#portrait').src!==grownImage,'baby and mature previews differ');
    type('  小星星  ');click('buy');
    const f=w.fish[index];
    assert(f?.record.seed===preview.seed&&f.record.name==='小星星'&&f.growth===0&&f.record.bites===0,'named fry entered tank');
    assert(restore().market.coins===initial-f.type.cost&&restore().stock[index].name==='小星星','new balance and fry persisted together');
    $('#message').hidden=true;
    tap(f.x,f.y);assert(!$('#greet').hidden&&menu.fish.greet===f&&!w.food.length,'single click greets');
    if(which==='greet'){advance(6);paint(.03);return log;}
    click('visit');fits('young profile');
    assert(!el('askSale'),'no sale for fry');
    type('春分');click('writeName');
    assert(restore().stock[index].name==='春分','renamed');
    click('hand');advance(45);
    assert(f.record.bites===1&&Pond.bond(f.record)>0,'first meal landed');
    tap(f.x,f.y);assert(el('snack').disabled,'hand feeding cooldown');
    advance(190);
    click('snack');advance(48);
    assert(Pond.friendly(f.record),'recognition after two snacks for friendly temperament');
    const x=f.x+w.width*.145,y=f.y;
    for(let i=0;i<100;i++){pointer('move',x,y);step(1/30);}
    assert(f.following&&Math.hypot(f.x-x,f.y-y)<w.width*.095,'pointer following');
    pointer('leave',x,y);advance(1);
    assert(!f.following,'pointer leaves');
    for(let n=0;n<14&&f.growth<1;n++){
      advance(195);
      menu.open('fish');click('inspect@'+index);click('hand');advance(60);
    }
    assert(f.growth===1&&Pond.bond(f.record)===100,'fed into adulthood');
    menu.open('fish');click('inspect@'+index);fits('adult profile');
    assert($('#portrait').src===grownImage,'identical to original adult preview');
    click('pose@1');assert($('#portrait').src!==grownImage,'can revisit fry appearance');
    click('pose@0');click('keep');
    assert(restore().stock[index].locked&&!el('askSale'),'keepsake cannot be sold');
    click('keep');click('askSale');fits('sale');
    assert(restore().stock.length===index+1,'confirmation before sale');
    click('cancelSale');assert(w.fish.includes(f),'sale cancellation');
    click('askSale');click('sell');
    const income=initial-f.type.cost+f.genes.value;
    assert(restore().market.coins===income&&restore().stock.length===index&&!w.fish.includes(f),'sale paid once');
    click('modeFish@shop');click('filterFish@1');click('pick@25');type('小皇后');click('buy');
    const next=w.fish[index];
    assert(next.record.kind===25&&restore().market.coins===income-next.type.cost,'reinvest in another species');
    const px=w.width*.065,py=w.height*.75;
    assert(!w.hit(px,py),'empty water');
    const feeds=w.feedCount;
    tap(px,py);assert(w.feedCount===feeds,'single tap does not feed');
    tap(px,py);assert(w.feedCount===feeds+1,'double tap feeds once');
    tap(px,py);assert(w.feedCount===feeds+1,'triple tap cannot feed twice');
    menu.open('season');const range=$('[data-range="sharpness"]');
    assert(range?.value==='25','soft defaults');
    range.value='75';range.dispatchEvent(new Event('input',{bubbles:true}));
    assert(prefs.sharpness===.75,'live sharpness change');
    click('tab@settings');assert(!$('#body').textContent.includes('暂停'),'no pause item');click('close');
    let opened=0;bubbles.open=()=>opened++;
    bubbles.set([{id:'only',title:'Demo App',icon:''}]);
    const icon=bubbles.items[0];
    tap(icon.x,icon.y);tap(icon.x,icon.y);
    assert(opened===1&&w.feedCount===feeds+1,'double click bubble launches only');
    menu.open('fish');click('inspect@'+index);
    $('#message').hidden=true;
    paint(.03);
    return log;
  }finally{
    localStorage.removeItem(key);localStorage.removeItem(archive.backup);
  }
}
