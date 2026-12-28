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
  function skipTo(now){w.step(0,now);menu.clock();}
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
  if(which==='veil'){
    // Draw the real GPU skins on black to measure translucent fins, not just
    // centre points. Stress the shallowest tank and largest adult setting.
    const gl=renderer.gl,{width,height}=canvas,pixels=new Uint8Array(width*height*4);
    prefs.water=.62;prefs.zoom=1.7;w.resize(w.width,w.height);
    const poses=[[0,0,1.4],[.17,.90,3.2],[-.23,-.91,4.1],[Math.PI/2,0,.64],[0,0,6.2]];
    for(const [yaw,pitch,phase] of poses){
      for(const [i,f] of w.fish.entries()){
        f.displayGrowth=1;f.z=.9;f.len=w.size(f);
        f.yaw=i?Math.PI-yaw:yaw;f.pitch=pitch;f.phase=phase;
        f.x=i?w.width:0;f.y=pitch>0?w.line:pitch<0?w.height:(w.line+w.height)/2;
        w.constrain(f);
      }
      gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
      renderer.drawFish(w.fish,w.width,w.height,0,2,1,prefs.water,[.39,.6,.52],w.view);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let left=0,right=0,clipped=0;
      for(let i=0;i<pixels.length;i+=4){
        if(pixels[i]+pixels[i+1]+pixels[i+2]<16)continue;
        const x=(i/4)%width,y=Math.floor(i/4/width);
        if(x===0||x===width-1||y===0||y>=Math.ceil(height*(1-prefs.water)))clipped++;
        if(x<width*.5)left++;else right++;
      }
      assert(left>100&&right>100,'both koi visible at phase '+phase);
      assert(!clipped,'all rays inside water at phase '+phase+' ('+clipped+' clipped pixels)');
    }
    paint(.03);return log;
  }
  const key='lotus:check:'+Date.now();
  const archive=new Pond.Archive(()=>localStorage,key);
  const restore=()=>new Pond.Archive(()=>localStorage,key).load(w.now);
  const index=w.fish.length,initial=prefs.market.coins;
  try{
    const legacy=JSON.stringify({stock:[{kind:3,seed:987,age:12,name:'白露',bites:5,last:w.now}],version:1,apps:'sparse'});
    localStorage.setItem(key,legacy);
    const old=archive.load(w.now);
    assert(old.stock[0].name==='白露'&&old.stock[0].growth===1&&archive.write(old)&&localStorage.getItem(archive.backup)===legacy,'V1 backup');
    w.persist=next=>archive.write(next);
    w.dirty=()=>archive.write(prefs);
    assert(all('#dock button').map(b=>b.dataset.act).join(',')==='grid,toggle','only grid and settings in dock');
    tap(w.width*.335,w.line*.51);
    assert(!menu.opened,'old roof position is now open sky');
    tap(w.width*w.view.screenX(336/1672),w.line*w.view.screenY(393/539));
    assert(menu.opened&&all('.offer').length===12,'house opens butterflyfish');
    assert(all('#tabs button').map(b=>b.textContent).join(',')==='鱼池,四季,应用,设置','pond is the first tab');
    assert(all('.fishTabs button').map(b=>b.dataset.act).join(',')==='modeFish@shop,modeFish@mine'&&!$('#foot button'),'market and fish list with no return button');
    if(which==='release'){
      click('modeFish@mine');fits('pond roster');
      assert(!$('#foot button')&&all('[data-appetite]').every(e=>e.textContent==='可喂食'),'all new fry are hungry');
      click('inspect@0');type('团子');click('keep');
      assert(!el('askRelease'),'locked fish protected');
      click('keep');click('askRelease');fits('release confirmation');
      assert(!el('sell')&&$('.sendOff').textContent.includes('团子')&&$('.releaseNote').textContent.includes('无法找回'),'release identifies the fry and warns of loss');
      assert(restore().stock.length===2&&w.fish.length===2,'no change before confirmation');
      click('cancelDeparture');assert(!!el('askRelease')&&w.fish.length===2,'cancel keeps this fish');
      click('askRelease');tap(w.width*.02,w.line*.15);
      assert(!menu.opened&&w.fish.length===2,'desktop dismisses the panel without releasing');
      menu.open('fish');click('inspect@0');click('askRelease');click('tab@season');click('tab@fish');
      assert(!el('release')&&all('.petRow').length===2,'leaving the tab cancels confirmation');
      click('inspect@0');click('askRelease');click('release');
      const kept=restore();
      assert(kept.stock.length===1&&kept.stock[0].kind===1&&kept.market.coins===initial&&all('.petRow').length===1,'only the chosen fry leaves, no income');
      click('inspect@0');click('askRelease');click('release');
      assert(restore().stock.length===0&&!!$('.fishEmpty'),'empty pond can return to market');
      click('modeFish@shop');click('pick@13');type('小荷');click('buy');
      assert(restore().stock[0].name==='小荷','can adopt after emptying the pond');
      menu.open('fish');click('inspect@0');click('askRelease');
      $('#message').hidden=true;paint(.03);return log;
    }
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
    assert(!el('askSale')&&el('askRelease'),'fry can be released but not sold');
    type('春分');click('writeName');
    assert(restore().stock[index].name==='春分','renamed');
    click('hand');advance(45);
    assert(f.record.bites===1&&Pond.bond(f.record)>0,'first meal landed');
    tap(f.x,f.y);assert(el('snack').disabled&&el('snack').textContent.includes('已饱'),'hand feeding cooldown');
    click('visit');assert(el('hand').disabled&&$('.appetite em').textContent==='0 / 100','full belly in profile');
    const first=Pond.bond(f.record),size=f.growth;
    skipTo(f.record.last+Pond.mealInterval/2);
    assert(el('hand').textContent.includes('5:00')&&$('.appetite em').textContent==='50 / 100','appetite bar and countdown advance');
    assert(restore().stock[index].affection===first&&f.growth===size&&!Pond.friendly(f.record),'no passive growth or affection');
    if(which==='appetite'){
      $('#body').scrollTop=$('#body').scrollHeight;
      $('#message').hidden=true;paint(.03);return log;
    }
    skipTo(f.record.last+Pond.mealInterval-1);assert(el('hand').disabled,'one millisecond before next meal');
    skipTo(f.record.last+Pond.mealInterval);
    assert(!el('hand').disabled&&$('.appetite em').textContent==='100 / 100','ready on time');
    tap(w.width*.03,w.line*.3);tap(f.x,f.y);
    click('snack');advance(48);
    assert(f.record.bites===2&&!Pond.friendly(f.record),'two snacks no longer enough for recognition');
    const t=f.genes.temperament;
    function anotherMeal(){
      skipTo(f.record.last+Pond.mealInterval);
      menu.open('fish');click('inspect@'+index);click('hand');advance(60);
    }
    for(let n=2;n<Math.ceil(Pond.followThreshold/t.gain);n++)anotherMeal();
    assert(Pond.friendly(f.record),'recognition after repeated care');
    const x=f.x+w.width*.145,y=f.y;
    for(let i=0;i<100;i++){pointer('move',x,y);step(1/30);}
    assert(f.following&&Math.hypot(f.x-x,f.y-y)<w.width*.095,'pointer following');
    pointer('leave',x,y);advance(1);
    assert(!f.following,'pointer leaves');
    for(let n=f.record.bites;n<f.genes.meals;n++)anotherMeal();
    assert(f.growth===1&&f.record.bites===f.genes.meals,'fed into adulthood');
    menu.open('fish');click('inspect@'+index);fits('adult profile');
    assert($('#portrait').src===grownImage,'identical to original adult preview');
    click('pose@1');assert($('#portrait').src!==grownImage,'can revisit fry appearance');
    click('pose@0');click('keep');
    assert(restore().stock[index].locked&&!el('askSale')&&!el('askRelease'),'keepsake protected from sale and release');
    click('keep');click('askRelease');assert(!!el('release')&&!el('sell'),'adult release differs from sale');
    click('cancelDeparture');click('askSale');fits('sale');
    assert(restore().stock.length===index+1,'confirmation before sale');
    click('cancelDeparture');assert(w.fish.includes(f),'sale cancellation');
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
    click('tab@apps');fits('compact bubble controls');
    assert(!$('#lookup,#matches,.found')&&!$('#foot button')&&all('#body h3').map(e=>e.textContent).join()==='应用气泡','no app search or duplicate tools');
    assert(all('#body input').map(e=>e.dataset.range).join(',')==='bubbleSize,bubbleSpeed,opacity','three app sliders');
    for(const [key,value] of [['bubbleSize',90],['bubbleSpeed',120],['opacity',75]]){
      const input=$('[data-range="'+key+'"]');
      input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));
      assert(prefs[key]===value/100&&input.nextElementSibling.textContent===value+'%',key+' still updates live');
    }
    click('tab@settings');assert(!$('#body').textContent.includes('暂停'),'no pause item');
    fits('settings with startup preference');
    const login=$('#loginStartup');
    assert(login&&login.disabled&&!login.checked,'startup waits for native status');
    state.startup={enabled:true,available:true,hint:'已开启'};menu.syncStartup();
    assert(login.checked&&!login.disabled&&$('#startupHint').textContent==='已开启','native state controls switch');
    login.click();
    assert(login.checked&&!('loginStartup' in prefs),'synthetic clicks cannot change startup or fish saves');
    state.startup={enabled:false,available:false,hint:'已关闭'};menu.syncStartup();
    assert(!login.checked&&login.disabled,'unavailable setting cannot be toggled');
    const auto=$('#autoUpdate'),update=el('update');
    assert(auto.disabled&&update.disabled,'no updater action without a native host state');
    state.startup={enabled:false,available:true,hint:'登录 Windows 后自动在主屏显示鱼池，仅对当前账户生效。'};
    menu.syncStartup();
    state.updates={version:'1.3.1-preview.2',packaged:true,automatic:false,action:'check',percent:-1,status:'从 GitHub 检查正式版。'};
    menu.syncUpdates();fits('update settings');
    assert(!auto.checked&&!auto.disabled&&!update.disabled&&update.textContent==='检查更新'&&$('#buildVersion').textContent==='v1.3.1-preview.2','manual check is available by default');
    auto.click();update.click();
    assert(!auto.checked&&!update.disabled&&!('automatic' in prefs),'synthetic click cannot start an update or opt in');
    Object.assign(state.updates,{action:'install',status:'发现 v1.3.1 · 62.5 MB，安装后会重启鱼池。'});menu.syncUpdates();
    assert(update.textContent==='下载并重启'&&$('#updateProgress').hidden,'checking and installing are separate choices');
    Object.assign(state.updates,{automatic:true,action:'cancel',percent:48,status:'正在下载 v1.3.1 · 48%'});menu.syncUpdates();
    assert(auto.checked&&update.textContent==='取消'&&!$('#updateProgress').hidden&&$('#updateProgress').value===48,'download progress and cancellation');
    if(which==='updates'){
      $('#body').scrollTop=0;$('#message').hidden=true;paint(.03);return log;
    }
    Object.assign(state.updates,{action:'wait',percent:-1,status:'正在校验并安装，鱼池即将重启…'});menu.syncUpdates();
    assert(update.disabled&&auto.disabled&&$('#updateProgress').hidden,'no duplicate actions while installing');
    Object.assign(state.updates,{action:'check',automatic:false,status:'没有可用更新。最新正式版为 v1.3.0。'});menu.syncUpdates();
    assert(!update.disabled&&update.textContent==='检查更新'&&$('#updateStatus').textContent.includes('v1.3.0'),'native result restored after checking');
    click('close');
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
