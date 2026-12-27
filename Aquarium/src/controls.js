'use strict';
Pond.Controls=(()=>{
 const $=s=>document.querySelector(s),ui=$('#ui');
 const esc=t=>String(t).replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const shapes={
   close:'M5 5l14 14M5 19L19 5', plus:'M4 12H20M12 4V20', minus:'M5 12H19',
   gear:'M3 6h8m5 0h5M3 12h2m5 0h11M3 18h9m5 0h4M13.5 4v4M7.5 10v4M14.5 16v4',
   fish:'M2 12c4-7 10-8 16 0-6 8-12 7-16 0ZM18 12l4-4v8zM7 11h.3M10 7c-2 3-2 7 0 10M11 6l-1-2 5 2',
   desktop:'M3 5h18v12H3ZM12 17v3M7 20h10',
   grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
   feed:'M5 14c-1 0-2 1-2 2 0 2 4 3 9 3s9-1 9-3c0-1-1-2-2-2M8 12c-4 2 0 3 4 3s8-1 4-3M7 4a1 1 0 1 0 .1 0M15 6a1 1 0 1 0 .1 0M11 9a.7.7 0 1 0 .1 0',
   pause:'M8 5v14M16 5v14',play:'M6 4l13 8-13 8Z',
   cycle:'M5 8a8 8 0 0 1 14-1l2 3m0-6v6h-6M19 16a8 8 0 0 1-14 1l-2-3m0 6v-6h6',
   window:'M3 4h18v16H3zM3 9h18M6 6.5h.1M9 6.5h.1',
   sun:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2',
   back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',pencil:'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
   check:'M4 12l5 5L20 6',wave:'M2 9c4 0 6-5 10-1s7 2 10 0M2 16c4 0 6-5 10-1s7 2 10 0',
   search:'M16 16l5 5m-3-11a8 8 0 1 1-16 0 8 8 0 0 1 16 0'
 };
 const ico=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`;
 const button=(id,label,icon='',cls='',title='')=>`<button type="button" class="${cls}" data-act="${id}" title="${esc(title||label)}" aria-label="${esc(title||label)}">${icon?ico(icon):''}${label}</button>`;
 const choice=(key,options,chosen)=>`<div class="choices">${options.map(([v,label])=>button(key+'@'+v,label,'',String(v)===String(chosen)?'on':'')).join('')}</div>`;
 const tabNames=[['fish','养鱼'],['season','四季'],['apps','应用'],['settings','设置']];
 const seasonNames=['桃溪初晴','夏山听泉','枫渡斜阳','寒江月雪'];
 const section=(title,end='')=>`<div class="sectionTitle"><h3>${title}</h3>${end}</div>`;
 const hint=t=>`<p class="note">${t}</p>`;
 const art=name=>'assets/shore-'+name+'.png';
 const givenName=(f,i)=>f.record.name||f.type.name+' · '+(i+1);
 class Controls {
   constructor(s) {
     this.s=s;this.tab='fish';this.owned=false;this.opened=false;this.clean=false;
     this.notice=null;this.timer=0;this.query='';
     ui.innerHTML=`
       <div id="clock" hidden><span></span><time></time></div>
       <div id="edge"></div>
       <div id="dockWrap">
         <nav id="dock" aria-label="池边工具"></nav>
         <button type="button" id="seal" data-act="toggle" aria-label="打开鱼池设置" title="一池四时  ·  M"><span>四</span><span>時</span></button>
       </div>
       <section id="panel" hidden aria-label="鱼池设置">
        <header><div class="heading"><i>${ico('fish')}</i><h2>一池四时</h2></div>
          <div class="side">${button('close','','close','quiet','收起面板')}</div></header>
        <nav id="tabs" aria-label="分类"></nav>
        <div id="body"></div>
        <footer id="foot"></footer>
       </section>
       <div id="undo" hidden><span></span>${button('undo','撤销')}</div>
       <div id="ret" hidden></div>`;
     this.panel=$('#panel');this.body=$('#body');
     ui.addEventListener('click',e=>{
       let b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
       this.action(b.dataset.act,e);if(b.isConnected)b.blur();
     });
     this.body.addEventListener('input',e=>this.input(e.target));
     this.body.addEventListener('change',e=>{
       if(e.target.dataset.name!==undefined)this.rename(e.target);
     });
     this.body.addEventListener('keydown',e=>{
       if(e.key==='Enter'&&e.target.dataset.name!==undefined){e.target.blur();this.s.toast('名字已记下',1150);}
       if(e.key==='Enter'&&e.target.id==='lookup'){
         const list=this.filtered();
         if(list.length===1&&e.isTrusted){this.s.send('launch',{id:list[0].id});}
       }
     });
     $('#edge').addEventListener('pointerenter',()=>this.showDock());
     $('#dockWrap').addEventListener('pointerenter',()=>this.showDock());
     document.addEventListener('pointermove',e=>{
       if(this.opened||this.clean)return;
       if(e.clientY<94&&e.clientX>innerWidth-335)this.showDock();
       else if(!this.s.desktop&&!this.s.engine)this.showDock(4000);
     });
     document.addEventListener('focusin',e=>{if(e.target.closest?.('#dockWrap'))this.showDock();});
     this.update();this.showDock(6500);
   }
   showDock(duration=3600){
     if(this.opened)return;
     if(this.clean){this.clean=false;ui.classList.remove('clean');}
     $('#dockWrap').classList.add('active');
     clearTimeout(this.timer);this.timer=setTimeout(()=>$('#dockWrap').classList.remove('active'),duration);
   }
   hideAll(){
     this.clean=!this.clean;this.close();
     ui.classList.toggle('clean',this.clean);
     if(!this.clean)this.showDock();
   }
   toggle(){if(this.opened)this.close();else this.open(this.tab);}
   open(tab='fish'){
     this.tab=tabNames.some(([k])=>k===tab)?tab:'fish';
     this.clean=false;ui.classList.remove('clean');this.opened=true;ui.classList.add('open');
     this.panel.hidden=false;this.s.bubbles.hot=null;this.s.bubbles.drag=null;
     this.update();this.body.scrollTop=0;
   }
   close(){
     this.opened=false;this.panel.hidden=true;ui.classList.remove('open');
     $('#dockWrap').classList.remove('active');
     if(document.activeElement?.blur)document.activeElement.blur();
   }
   update(keep=true){
     const s=this.s;
     const desk=s.host&&!s.proof;
     const deskButton=desk?button(s.desktop?'preview':'apply',s.desktop?'回到窗口':'设为壁纸',s.desktop?'window':'desktop','apply'):'';
     $('#dock').innerHTML=deskButton+button('feed','','feed','tool','撒鱼食  F')+
       (desk?button('grid','',s.bubbles.sheet?'wave':'grid','tool',s.bubbles.sheet?'恢复漂浮  A':'整理应用  A'):'')+
       button('pause','',s.paused?'play':'pause','tool',s.paused?'继续':'暂停')+button('toggle','','gear','tool','设置  M');
     $('#ret').hidden=!(s.bubbles.sheet||s.paused);
     $('#ret').innerHTML=(s.bubbles.sheet?button('grid','恢复漂浮','wave','primary'):'')+(s.paused?button('pause','继续','play','primary'):'');
     this.clock();
     if(!this.opened)return;
     let scroll=keep?this.body.scrollTop:0;
     $('#tabs').innerHTML=tabNames.map(([id,label])=>button('tab@'+id,label,'',this.tab===id?'selected':'')).join('');
     this.body.innerHTML=this.content();
     $('#foot').innerHTML=this.tab==='fish'?button('feed','撒鱼食','feed','primary')+button('close','回到池边','','lineBtn'):
       this.tab==='apps'&&s.host?button('grid',s.bubbles.sheet?'恢复漂浮':'整理全部应用','grid','primary')+button('refresh','','cycle','lineBtn','刷新桌面应用'):
       (desk?deskButton:'')+button('close','完成','check','primary');
     this.body.scrollTop=scroll;this.phase();
   }
   phase(){
     if(this.tab!=='season'||!this.opened)return;
     const {climate,paused}=this.s;
     const phase=$('#stage'),until=$('#remaining'),meter=$('#weatherMeter');
     if(!phase||!meter||!until)return;
     phase.textContent=climate.phase;
     until.textContent=climate.changing?(paused?'暂停中':'余 '+Math.ceil(climate.length*(1-climate.p))+' 秒'):'';
     meter.hidden=!climate.changing;
     meter.style.setProperty('--elapsed',(100*climate.p).toFixed(2)+'%');
   }
   clock(){
     this.phase();
     const el=$('#clock');
     el.hidden=!this.s.prefs.clock;
     if(el.hidden)return;
     const d=new Date(),p=n=>String(n).padStart(2,'0');
     el.querySelector('time').textContent=p(d.getHours())+':'+p(d.getMinutes());
     el.querySelector('span').textContent=(d.getMonth()+1)+'月'+d.getDate()+'日  ·  周'+'日一二三四五六'[d.getDay()];
   }
   slider(key,title,min,max,step=5,unit='%'){
     let v=Math.round(this.s.prefs[key]*100);
     return `<label class="slider"><span>${title}</span><input type="range" data-range="${key}" min="${min}" max="${max}" step="${step}" value="${v}"/><output>${v+unit}</output></label>`;
   }
   check(key,title){
     return `<label class="switch"><span>${title}</span><input type="checkbox" data-check="${key}" ${this.s.prefs[key]?'checked':''}><i></i></label>`;
   }
   list(){
     const {world,portraits}=this.s;
     if(this.owned){
       if(!world.fish.length)return hint('水里还空着，从鱼谱里添几尾吧。');
       return world.fish.map((f,i)=>{
         const sat=Pond.fullness(f.record),rate=Pond.grown(f.record);
         return `<div class="pet">
           <button class="locate" data-act="find@${i}" aria-label="在水中找它" title="在水中找它"><img src="${portraits[f.type.kind]}" alt="${f.type.name}"></button>
           <div><label class="name"><input aria-label="给${f.type.name}取名" maxlength="12" data-name="${i}" value="${esc(f.record.name)}" placeholder="${esc(givenName(f,i))}">${ico('pencil')}</label>
           <small>${sat>.7?'饱足':sat>.33?'悠闲':'等你喂食'}　·　成长 ${Math.round(rate*100)}%</small></div>
           ${button('remove@'+i,'','minus','circle','送回鱼谱')}</div>`;
       }).join('');
     }
     return Pond.types.map(type=>{
       let n=world.fish.filter(f=>f.type.kind===type.kind).length;
       return `<div class="species" title="${type.caption}">
         <button class="specimen" data-act="add@${type.kind}" aria-label="添加${type.name}"><img src="${portraits[type.kind]}" alt=""></button>
         <div class="speciesName"><strong>${type.name}</strong><small>${type.caption}</small></div>
         <div class="stepper"><button class="circle" aria-label="减少${type.name}" data-act="less@${type.kind}" ${n?'':'disabled'}>${ico('minus')}</button><b>${n}</b>${button('add@'+type.kind,'','plus','circle add','添加'+type.name)}</div>
       </div>`;
     }).join('');
   }
   content(){
     const {prefs:p,world,bubbles,host,desktop}=this.s;
     if(this.tab==='fish'){
       return section('池中生灵',`<small>${world.fish.length} / 64</small>`)+choice('fishTab',[[0,'鱼谱'],[1,'我的鱼']],+this.owned)+
       hint(this.owned?'点名字可改名，点小像可在水里找到它。':'轻点水下投食，按住划水能拨开鱼群。')+this.list();
     }
     if(this.tab==='season'){
       return section('时令','<small><span id="stage"></span><span id="remaining"></span></small>')+
       '<div id="weatherMeter" hidden aria-hidden="true"></div>'+
       `<div class="seasons">${Pond.seasons.map((k,i)=>`<button data-act="season@${i}" class="land ${i===p.season?'chosen':''}" aria-label="${seasonNames[i]}"><img aria-hidden="true" src="${art(k)}"><span>${Pond.seasonLabel[i]}</span>${i===p.season?ico('check'):''}</button>`).join('')}</div>`+
       choice('season',[[-1,'跟随月份'],[-2,'四季轮转']],p.season)+
       section('换季用时')+choice('duration',[[15,'15 秒'],[30,'30 秒'],[60,'1 分钟'],[120,'2 分钟']],p.duration)+
       (p.season===-2?section('每季停留')+choice('cycle',[[30,'30 秒'],[180,'3 分钟'],[900,'15 分钟']],p.cycle):'')+
       section('山水')+this.slider('water','水线位置',36,62,1)+this.slider('light','光影',0,170)+
       this.slider('particles','飘落与微光',0,200)+this.check('clock','显示时钟');
     }
     if(this.tab==='apps') {
       if(!host)return section('桌面应用')+hint('用 Windows 版「一池四时」打开，可将程序快捷方式和 Steam 游戏放进鱼缸。这里是独立水景，无法读取本机桌面。');
       return section('应用气泡',`<small>${bubbles.apps.length} 个入口</small>`)+
         choice('mode',[['auto','自适应'],['all','全部'],['sparse','疏落'],['off','关闭']],p.apps)+
         hint((p.apps==='off'?'气泡已收起。':p.apps==='all'?'所有可用应用都会入水。':'整理时可以找到全部应用。')+'壁纸会隐藏固定图标，退出后恢复。')+
         this.slider('bubbleSize','大小',55,160)+this.slider('bubbleSpeed','漂流速度',10,250)+this.slider('opacity','不透明度',25,100)+
         section('查找应用')+`<label class="lookup">${ico('search')}<input id="lookup" type="search" value="${esc(this.query)}" placeholder="按名称查找" autocomplete="off" spellcheck="false"></label>`+
         hint('鼠标悬停可看名称，双击打开，拖动后松手继续漂流。')+
         `<div id="matches">${this.results()}</div>`;
     }
     return section('水中动静')+this.slider('zoom','鱼体大小',55,170)+this.slider('speed','游动速度',25,200)+
       this.check('fishNames','显示鱼名')+this.check('feedOnClick','点击水下投喂')+
       section('画面')+choice('frames',[[24,'24 帧'],[30,'30 帧'],[45,'45 帧'],[60,'60 帧']],p.frames)+
       this.slider('quality','渲染精度',55,150)+
       (host?section('桌面操作')+
       hint('桌面模式下，右击系统托盘里的鱼图标，可切换屏幕或退出。'):'')+
       section('快捷操作')+`<div class="hotkeys"><kbd>M</kbd>设置 <kbd>F</kbd>投喂 ${host?'<kbd>A</kbd>整理应用':''}<kbd>1–4</kbd>四季 <kbd>空格</kbd>暂停 <kbd>H</kbd>隐去控件</div>`+
       hint('点小屋也能打开设置。鱼的名字与成长记录保存在本机。')+
       (desktop?button('exit','退出壁纸','','lineBtn exit'):'');
   }
   filtered(){
     let str=this.query.trim().toLocaleLowerCase();
     return this.s.bubbles.apps.filter(a=>a.title.toLocaleLowerCase().includes(str));
   }
   results(){
     const list=this.filtered();
     if(!list.length)return hint(this.query?'没有匹配的应用。':'桌面暂无可用的应用入口。');
     return list.map(a=>`<button class="found" data-act="launch@${esc(a.id)}" title="打开 ${esc(a.title)}">${a.icon?'<img src="'+a.icon+'" alt="">':'<i></i>'}<span>${esc(a.title)}</span>${ico('next')}</button>`).join('');
   }
   appsChanged(){if(this.opened&&this.tab==='apps')this.update();}
   input(input){
     const s=this.s,{prefs:p}=s;
     if(input.id==='lookup'){this.query=input.value;$('#matches').innerHTML=this.results();return;}
     const key=input.dataset.range,check=input.dataset.check;
     if(key){
       p[key]=Number(input.value)/100;
       input.nextElementSibling.textContent=input.value+'%';
       if(key==='water'||key==='quality'){clearTimeout(this.resizeTimer);this.resizeTimer=setTimeout(()=>s.size(),110);}
       if(key==='bubbleSize')s.bubbles.resize();
     }
     if(check){p[check]=input.checked;this.clock();}
     if(check||key)s.dirty();
   }
   rename(input){
     const rec=this.s.world.fish[+input.dataset.name]?.record;
     if(!rec)return;
     rec.name=input.value.trim();this.s.save();
   }
   remove(i){
     const w=this.s.world;
     if(!w.fish[i])return;
     this.removed=w.fish[i];w.remove(i);
     $('#undo span').textContent=(this.removed.record.name||this.removed.type.name)+' 已送回鱼谱';
     $('#undo').hidden=false;clearTimeout(this.timeout);this.timeout=setTimeout(()=>$('#undo').hidden=true,6500);
     this.update();
   }
   action(code,event) {
     const [key,value]=code.split('@'),i=Number(value);
     const s=this.s,w=s.world;
     switch(key){
       case 'toggle':this.toggle();break;case 'close':this.close();break;
       case 'tab':this.tab=value;this.update(false);break;
       case 'apply':s.save();s.send('apply');this.close();break;
       case 'preview':s.reveal();break;
       case 'exit':s.save();s.send('exit');break;
       case 'feed':s.feedAll();break;
       case 'pause':s.pause(!s.paused);break;
       case 'season':s.choose(i);break;
       case 'fishTab':this.owned=!!i;this.update(false);break;
       case 'grid':s.arrange(!s.bubbles.sheet);this.close();break;
       case 'mode':s.setMode(value);break;
       case 'refresh':s.requestApps();break;
       case 'launch':if(event.isTrusted&&s.bubbles.apps.some(a=>a.id===value))s.send('launch',{id:value});break;
       case 'duration':s.prefs.duration=i;s.climate.length=i;s.dirty();this.update();break;
       case 'frames':case 'cycle':s.prefs[key]=i;s.dirty();this.update();break;
       case 'add':{
         const f=w.add(i);
         if(f)s.highlight(f);else s.toast('鱼池已满，先送回一尾吧。');
         this.update();break;
       }
       case 'undo':if(this.removed&&w.fish.length<64){
         w.fish.push(this.removed);s.prefs.stock.push(this.removed.record);this.removed=null;$('#undo').hidden=true;s.dirty();this.update();
       }break;
       case 'remove':this.remove(i);break;
       case 'less':this.remove(w.fish.map(f=>f.type.kind).lastIndexOf(i));break;
       case 'find':s.highlight(w.fish[i]);this.close();break;
     }
   }
 }
 return Controls;
})();
