'use strict';
(async()=>{
 const $=s=>document.querySelector(s),query=new URLSearchParams(location.search),proof=query.has('proof');
 const host=window.chrome?.webview,engine=typeof window.wallpaperRegisterAudioListener==='function';
 const send=(kind,payload={})=>host?.postMessage({kind,...payload});
 const message=$('#message');
 let toastTimer;
 function toast(text,ms=2400){
   clearTimeout(toastTimer);message.hidden=false;message.textContent=text;
   toastTimer=setTimeout(()=>message.hidden=true,ms);
 }
 function fail(reason){
   const error=String(reason?.stack||reason).slice(0,2400);
   clearTimeout(toastTimer);message.hidden=false;message.textContent=error;
   send('error',{error});
 }
 window.addEventListener('error',e=>fail(e.error||e.message));
 window.addEventListener('unhandledrejection',e=>fail(e.reason));
 try {
   const isolated=proof||query.has('probe'),start=Date.now();
   const archive=isolated?null:new Pond.Archive(()=>localStorage);
   const prefs=isolated?Pond.defaults(start,13091):archive.load(start);
   if(query.has('probe')){prefs.season=0;prefs.duration=15;}
   if(proof){
     if(query.has('season'))prefs.season=Pond.clamp(Number(query.get('season'))|0,0,3);
     if(query.has('stock'))prefs.stock=query.get('stock').split(',').map((kind,i)=>({...Pond.fry({kind:Number(kind),seed:(i+3)*317},start-1800000),bites:40,last:start-Pond.mealInterval,growth:1,affection:100}));
     if(query.has('sharpness'))prefs.sharpness=Pond.clamp(+query.get('sharpness'));
     if(query.has('water'))prefs.water=Pond.clamp(+query.get('water'),.36,.62);
     if(query.has('apps'))prefs.apps=query.get('apps');
     if(query.has('zoom'))prefs.zoom=Pond.clamp(+query.get('zoom'),.55,1.7);
     if(query.has('clock'))prefs.clock=true;
   }
   let saveTimer=0;
   const persist=data=>isolated||archive.write(data);
   function save(){
     clearTimeout(saveTimer);saveTimer=0;
     const ok=persist(prefs);
     if(!ok)toast('本次调整未能保存，仅在当前窗口生效。');
     return ok;
   }
   function dirty(){if(!isolated&&!saveTimer)saveTimer=setTimeout(save,300);}
   window.addEventListener('pagehide',save);
   const world=new Pond.PondWorld(prefs,proof?197:Math.floor(Math.random()*2147483647),dirty,persist,start);
   world.onMeal=(f,byHand,first)=>{
     if(!byHand)return;
     const name=f.record.name||f.type.name;
     if(first)toast(name+' 认得你了！把鼠标移到它附近试试。',2600);
     else toast(name+' 吃到了 · 好感 '+Pond.bond(f.record)+' / 100',1450);
   };
   const canvas=$('#water'),renderer=new Pond.Renderer(canvas);
   const effects=new Pond.Effects($('#life'));
   const bubbles=new Pond.Bubbles(world,app=>{
     if(proof){send('launchTest',{id:app.id});return;}
     if(host&&navigator.userActivation.isActive)send('launch',{id:app.id});
   });
   let desktop=false,covered=false,menu,selected=null,selectedUntil=0,shape=false;
   let season=prefs.season===-1?Pond.nowSeason():prefs.season===-2?1:prefs.season;
   const climate=new Pond.Climate(season,prefs.duration,proof?3846:Math.floor(Math.random()*2147483647));
   let cycleTime=0,last=0,acc=0,elapsedSim=0,active=true,nextClock=0,frameCount=0;
   let nativeH=0,bottom=0,glassHeight=0;
   const state={prefs,climate,world,canvas,renderer,effects,bubbles,host,engine,toast,send,dirty,save,proof,
     startup:{enabled:false,available:false,hint:'正在读取 Windows 启动项…'},
     taskbar:{ready:false,hint:'正在读取任务栏…'},
     updates:{version:'',status:'正在读取版本…',action:'wait',automatic:false,packaged:false,percent:-1},
     get season(){return season;},get desktop(){return desktop;},get portrait(){return shape;},
     choose,arrange,size,highlight,setMode,reveal};
   function reveal(){send('preview');}
   function setMode(mode){prefs.apps=mode;arrange(false);dirty();menu?.update();send('appMode',{mode});}
   function arrange(open){world.pointer();bubbles.arrange(open);menu?.update();if(open) menu?.close();}
   function highlight(f){selected=f;selectedUntil=world.elapsed+4;}
   function choose(index){
     prefs.season=index;cycleTime=0;
     if(index>=0)season=index;
     if(index===-1)season=Pond.nowSeason();
     climate.set(season,prefs.duration);
     dirty();menu?.update();
   }
   function syncGlass(){
     const visible=desktop&&state.taskbar.ready&&prefs.taskbarGlass&&glassHeight>0;
     document.body.classList.toggle('glass',visible);
     document.documentElement.style.setProperty('--glass-height',(visible?glassHeight*innerHeight/nativeH:0)+'px');
   }
   function placeIcons(){
     const sy=innerHeight/(nativeH||innerHeight);
     bubbles.bottom=bottom*sy;
     document.documentElement.style.setProperty('--shelf',bubbles.bottom+'px');
     syncGlass();bubbles.resize();
   }
   async function size(){
     const w=Math.max(1,$('#pond').clientWidth),h=Math.max(1,innerHeight),density=devicePixelRatio||1;
     if(w<32||h<32)return;
     // The paper and ink are resolved at the display's physical pixel grid.
     // The old area cap was only 2.6 MP, including on UHD monitors.
     const scale=proof?density:Math.min(density*prefs.quality,Math.sqrt(9380000/(w*h)),3.0);
     canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
     world.resize(w,h);shape=world.tall;
     effects.resize(w,h,proof?density:Math.min(density,Math.sqrt(3350000/(w*h))));
     placeIcons();
     await renderer.init(climate);
     menu?.update();
   }
   function paint(dt){
     renderer.draw(world,climate);
     effects.draw(world,climate,world.elapsed<selectedUntil?selected:null);
     bubbles.draw(effects.ctx);
   }
   function step(dt){
     world.step(dt,proof?world.now+dt*1000:Date.now());bubbles.step(dt);climate.tick(dt,prefs.particles);
     if(prefs.season===-2&&!climate.changing) {
       cycleTime+=dt;
       if(cycleTime>prefs.cycle){season=(season+1)%4;choose(-2);}
     }
   }
   function tick(ms){
     if(!active)return;
     if(!last)last=ms;
     const elapsed=Math.max(0,ms-last);last=ms;
     const interval=1000/(covered?2:prefs.frames);
     acc+=elapsed;elapsedSim+=elapsed;
     if(acc+.55>=interval){
       const dt=Math.min(.10,elapsedSim*.001);elapsedSim=0;
       acc=acc>interval*2?0:Math.max(0,acc-interval);
       if(!covered) {
         step(dt);paint(dt);frameCount++;
       }
     }
     if(ms>=nextClock) {
       nextClock=ms+1050;
       if(query.has('probe')) send('metric',{elapsed:Math.round(ms),w:innerWidth,h:innerHeight,buffer:[canvas.width,canvas.height],from:climate.prev,to:climate.target,pack:climate.snow,flakes:climate.motes.length,frames:frameCount,desktop,webgl:renderer.gl.getError(),apps:bubbles.apps.length,visible:bubbles.items.length});
       if(prefs.season===-1&&season!==Pond.nowSeason())choose(-1);
       menu?.clock();
     }
     if(covered)setTimeout(()=>requestAnimationFrame(tick),480);
     else requestAnimationFrame(tick);
   }
   // All Windows messages are data-only; the native side ignores unknown IDs.
   function receive(e){
     let data=e.data;
     switch(data?.kind){
       case 'apps':
         bubbles.set(data.apps);
         menu?.appsChanged();
         if(proof&&finishLocal)finishLocal();
         break;
       case 'layout':
         desktop=!!data.desktop;nativeH=+data.height;bottom=+data.bottom||0;glassHeight=+data.glass||0;
         document.body.classList.toggle('desktop',desktop);
         placeIcons();menu?.update();menu?.close();break;
       case 'shelf':
         glassHeight=+data.glass||0;
         if(bottom!==data.bottom){bottom=data.bottom;placeIcons();}else syncGlass();
         break;
       case 'visibility':covered=!!data.covered;last=0;world.pointer();break;
       case 'startup':
         state.startup={enabled:!!data.enabled,available:!!data.available,hint:String(data.hint||'')};
         menu?.syncStartup();
         if(data.message)toast(String(data.message));
         break;
       case 'taskbarGlass':
         if(isolated)break;
         state.taskbar={ready:true,hint:String(data.hint||'')};
         if(prefs.taskbarGlass!==!!data.enabled){prefs.taskbarGlass=!!data.enabled;save();}
         syncGlass();menu?.syncTaskbar();break;
       case 'updates':
         state.updates=data;menu?.syncUpdates();break;
       case 'note':toast(String(data.text));break;
       case 'action':
         if(data.what==='grid')arrange(!bubbles.sheet);
         else if(data.what==='menu')menu.toggle();
         else if(data.what==='openFish')menu.open('fish');
         else if(data.what==='restore')setMode(prefs.apps==='off'?'auto':'off');
         else if(data.what==='flush')save();
         else if(data.what==='season')choose(Pond.clamp(+data.index,-2,3)|0);
         break;
     }
   }
   let finishLocal=null;
   host?.addEventListener('message',receive);
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();active=false;save();toast('正在恢复水景…',4500);});
   canvas.addEventListener('webglcontextrestored',()=>location.reload());
   let press=null,lastWater=null;
   const coords=e=>[e.clientX-canvas.getBoundingClientRect().left,e.clientY,e.timeStamp];
   function leave(){
     world.pointer();canvas.style.cursor='';bubbles.hot=null;bubbles.drag=null;press=null;lastWater=null;
   }
   canvas.addEventListener('pointerleave',()=>{if(!press)leave();});
   canvas.addEventListener('pointercancel',leave);window.addEventListener('blur',leave);
   canvas.addEventListener('pointermove',e=>{
     if(!e.isPrimary||menu?.opened)return;
     const [x,y,ms]=coords(e);
     const hot=bubbles.move(x,y,ms);
     const pet=!hot&&!bubbles.sheet&&y>=world.line&&world.hit(x,y);
     const house=!bubbles.sheet&&world.view.house(x/world.width,y/world.line);
     canvas.style.cursor=hot||pet||house?'pointer':'';
     if(!press&&!hot&&!bubbles.sheet)world.pointer(x,y);else world.pointer();
     if(press&&!press.app&&!bubbles.sheet&&y>=world.line&&Math.hypot(x-press.x,y-press.y)>9&&ms-press.start>115){
       if(ms-press.tick>115){press.tick=ms;world.scatter(x,y,.30);press.moved=true;}
     }
   });
   canvas.addEventListener('pointerdown',e=>{
     if(e.button!==0||!e.isPrimary)return;
     if(menu?.opened){menu.close();lastWater=null;return;}
     menu?.fish.hideGreeting();
     if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
     const [x,y,ms]=coords(e);
     const app=bubbles.down(x,y,ms);
     const fish=!app&&!bubbles.sheet&&y>=world.line?world.hit(x,y):null;
     if(app||fish||y<world.line||bubbles.sheet)lastWater=null;
     if(!app)bubbles.last=null;
     press={x,y,start:ms,tick:ms,moved:false,app,fish};
   });
   canvas.addEventListener('pointerup',e=>{
     if(e.button!==0||!e.isPrimary||!press)return;
     const [x,y,ms]=coords(e),p=press;press=null;
     if(bubbles.up(x,y,ms)||p.app)return;
     if(bubbles.sheet){arrange(false);return;}
     if(p.moved||Math.hypot(x-p.x,y-p.y)>9){lastWater=null;return;}
     const above=y<world.line;
     if(above&&world.view.house(x/world.width,y/world.line)){
       menu?.toggle();return;
     }
     if(above){menu?.showDock();return;}
     if(e.shiftKey){world.scatter(x,y);lastWater=null;return;}
     if(p.fish){menu?.fish.greetFish(p.fish);return;}
     const twice=lastWater&&ms-lastWater.ms<=500&&Math.hypot(lastWater.x-x,lastWater.y-y)<=12;
     if(twice&&prefs.feedOnClick){
       lastWater=null;
       if(!world.fish.length)toast('池里还没有鱼，可以点小屋去鱼市挑一尾。');
       else if(!world.feed(x,y,Math.min(18,Math.max(7,Math.ceil(world.fish.length*.6))))&&world.nextMeal>0)
         toast('鱼儿都吃饱了 · 距下次喂食 '+Pond.mealCountdown(world.nextMeal),2000);
     }else{
       lastWater={x,y,ms};world.ring(x,y,.35);
     }
   });
   canvas.addEventListener('contextmenu',e=>{
     e.preventDefault();
     if(menu?.opened)menu.close();
     else if(desktop&&host)send('desktopMenu');else menu?.toggle();
   });
   window.addEventListener('keydown',e=>{
     if(e.target.matches('input,textarea,select,button')&&e.key!=='Escape')return;
     if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
     switch(e.code){
       case 'Escape':if(menu?.fish.greet)menu.fish.hideGreeting();else if(menu?.opened)menu.close();else if(bubbles.sheet)arrange(false);else if(desktop)reveal();break;
       case 'KeyM':menu?.toggle();break;
       case 'KeyA':arrange(!bubbles.sheet);break;
       case 'KeyH':menu?.hideAll();break;
       case 'Digit1':case 'Digit2':case 'Digit3':case 'Digit4':choose(+e.code.slice(5)-1);break;
       default:return;
     }
     e.preventDefault();
   });
   let resizeRequest;
   window.addEventListener('resize',()=>{
     clearTimeout(resizeRequest);resizeRequest=setTimeout(()=>size().catch(fail),105);
   });
   await size();
   if(!proof||query.has('test')||query.has('panel')||query.has('clock')||query.has('dock'))menu=new Pond.Controls(state);
   if(!proof){
     if(host&&!isolated)window.pondPrepareUpdate=()=>{
       if(press||bubbles.drag||menu.fish.greet||world.food.length||menu.opened&&menu.tab!=='settings')return 'busy';
       return save()?'ready':'failed';
     };
     // Wallpaper Engine properties may arrive before this page finishes decoding.
     window.wallpaperPropertyListener={
       applyUserProperties(p){
         if(p.season)choose(Pond.clamp(Number(p.season.value),-2,3)|0);
         for (const [key,lo,hi] of [['water',.36,.62],['light',0,1.7],['speed',.25,2],['zoom',.55,1.7],['particles',0,2]])
           if(p[key])prefs[key]=Pond.clamp(Number(p[key].value)/100,lo,hi);
         if(p.clock)prefs.clock=!!p.clock.value;
         if(p.frames)prefs.frames=Number(p.frames.value)||30;
         if(p.water)size();menu?.update();dirty();
       },
       setPaused(value){covered=!!value;last=0;}
     };
     for(const p of window.pondQueue||[])window.wallpaperPropertyListener.applyUserProperties(p);
     if(archive?.blocked)toast('无法读取原鱼池，已保留旧存档，本次改动不会写入。',6500);
     else if(!isolated)save();
     paint(.01);send('ready',{mode:prefs.apps,taskbarGlass:prefs.taskbarGlass});requestAnimationFrame(tick);
   } else {
     if(query.get('icons')==='local'&&host){
       await new Promise(resolve=>{finishLocal=resolve;send('getIcons');});
       await Promise.allSettled(bubbles.apps.filter(a=>a.image.src).map(a=>a.image.decode()));
     }
     if(query.has('grid'))arrange(true);
     if(query.has('panel')){
       menu.open(query.get('panel'));
       if(query.has('mine'))menu.action('modeFish@mine');
       if(query.has('group'))menu.action('filterFish@'+Number(query.get('group')));
       if(query.has('pick'))menu.action('pick@'+Number(query.get('pick')));
       if(query.has('inspect'))menu.action('inspect@'+Number(query.get('inspect')));
       if(query.has('sale'))menu.action('askSale');
     }
     if(query.has('dock'))menu.showDock();
     // Isolated QA uses this same simulation clock and the live GPU material map.
     if(query.has('to')){
       climate.tick(.001,prefs.particles);
       if(query.has('duration'))prefs.duration=Pond.clamp(+query.get('duration'),15,120);
       choose(Pond.clamp(+query.get('to')|0,0,3));
     }
     const frames=Math.round((Number(query.get('t'))||0)*30);
     for(let i=0;i<frames;i++){
       if(query.has('feed')&&i===Math.round(30*+query.get('feed')))world.feed(world.width*.58,world.height*.62,13);
       if(query.has('then')&&i===Math.round(30*+query.get('at'))){paint(.033);choose(Pond.clamp(+query.get('then')|0,0,3));}
       step(1/30);
     }
     if(!frames)climate.tick(.0001,prefs.particles);
     paint(.033);menu?.clock();
     let checks;
     if(query.has('test')){
       const {exercise}=await import('./interactions.js');
       checks=await exercise(state,menu,step,paint,query.get('test'));
     }
     send('rendered',{checks,width:canvas.width,height:canvas.height,fish:world.fish.length,gl:renderer.gl.getError(),icons:bubbles.items.length,eligible:bubbles.apps.length,season:climate.target,p:climate.p,pack:climate.snow,flakes:climate.motes.filter(a=>!a.kind).length,landed:climate.strikes.filter(a=>!a.wet).length,sites:climate.land.filter(a=>a.length).length});
   }
 }catch(e){fail(e);}
})();
