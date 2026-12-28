'use strict';
Pond.Controls=(()=>{
 const $=s=>document.querySelector(s),ui=$('#ui');
 const esc=t=>String(t).replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const shapes={
   close:'M5 5l14 14M5 19L19 5', heart:'M12 20S3 15 3 8.8C3 4.3 8.4 2 12 6.5 15.6 2 21 4.3 21 8.8 21 15 12 20 12 20Z',
   shop:'M3 10l2-6h14l2 6c0 4-6 4-6 0 0 4-6 4-6 0 0 4-6 4-6 0ZM5 13v7h14v-7m-5 7v-4h-4v4',
   growth:'M4 19C3 12 4 6 20 4c0 8-2 16-12 15M3 21l11-11',
   lock:'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
   star:'M12 3l3 6 6.6 1-4.8 4.6 1.2 6.5-6-3.2-6 3.2 1.2-6.5L2.4 10 9 9z',
   gear:'M3 6h8m5 0h5M3 12h2m5 0h11M3 18h9m5 0h4M13.5 4v4M7.5 10v4M14.5 16v4',
   fish:'M2 12c4-7 10-8 16 0-6 8-12 7-16 0ZM18 12l4-4v8zM7 11h.3M10 7c-2 3-2 7 0 10M11 6l-1-2 5 2',
   desktop:'M3 5h18v12H3ZM12 17v3M7 20h10',
   grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
   feed:'M5 14c-1 0-2 1-2 2 0 2 4 3 9 3s9-1 9-3c0-1-1-2-2-2M8 12c-4 2 0 3 4 3s8-1 4-3M7 4a1 1 0 1 0 .1 0M15 6a1 1 0 1 0 .1 0M11 9a.7.7 0 1 0 .1 0',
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
 const tabNames=[['fish','鱼池'],['season','四季'],['apps','应用'],['settings','设置']];
 const seasonNames=['桃溪初晴','夏山听泉','枫渡斜阳','寒江暮雪'];
 const section=(title,end='')=>`<div class="sectionTitle"><h3>${title}</h3>${end}</div>`;
 const hint=t=>`<p class="note">${t}</p>`;
 const art=Pond.painting.src;
 class Controls {
   constructor(s) {
     this.s=s;this.tab='fish';this.opened=false;this.clean=false;
     this.timer=0;
     ui.innerHTML=`
       <div id="clock" hidden><span></span><time></time></div>
       <div id="edge"></div>
       <div id="dockWrap">
         <nav id="dock" aria-label="池边工具"></nav>
         <button type="button" id="seal" data-act="toggle" aria-label="打开鱼池设置" title="一池四时  ·  M"><span>四</span><span>時</span></button>
       </div>
       <section id="panel" hidden aria-label="鱼池设置">
        <header><div class="heading"><i>${ico('fish')}</i><h2>一池四时</h2></div>
          <div class="side"><span id="balance" title="可在鱼市使用的虚拟鱼币" hidden></span>${button('close','','close','quiet','收起面板')}</div></header>
        <nav id="tabs" aria-label="分类"></nav>
        <div id="body"></div>
        <footer id="foot"></footer>
       </section>
       <aside id="greet" aria-label="与鱼互动" hidden></aside>
       <div id="ret" hidden></div>`;
     this.panel=$('#panel');this.body=$('#body');
     this.fish=new Pond.FishPanel(this,{esc,ico,button});
     ui.addEventListener('click',e=>{
       let b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
       if(b.dataset.act==='update'){
         if(e.isTrusted&&s.host&&!s.proof){
           b.disabled=true;s.send('update',{action:s.updates.action});
         }
         return;
       }
       this.action(b.dataset.act);if(b.isConnected)b.blur();
     });
     // A child of the Explorer desktop is shown without activation. Request
     // native keyboard focus only when the owner taps an editable field.
     this.body.addEventListener('pointerdown',e=>{
       if(e.isTrusted&&s.desktop&&e.target.id==='petInput')s.send('typing');
     });
     this.body.addEventListener('input',e=>this.input(e.target));
     this.body.addEventListener('change',e=>{
       if(e.target.id==='petInput')this.fish.saveName();
       if(e.target.id==='loginStartup'){
         if(!s.host||s.proof||!s.startup.available||!e.isTrusted){this.syncStartup();return;}
         e.target.disabled=true;s.send('setStartup',{enabled:e.target.checked});
       }
       if(e.target.id==='taskbarGlass'){
         if(!s.host||s.proof||!s.taskbar.ready||!e.isTrusted){this.syncTaskbar();return;}
         e.target.disabled=true;s.send('setTaskbarGlass',{enabled:e.target.checked});
       }
       if(e.target.id==='autoUpdate'){
         if(!s.host||s.proof||!s.updates.packaged||!e.isTrusted){this.syncUpdates();return;}
         e.target.disabled=true;s.send('setAutoUpdate',{enabled:e.target.checked});
       }
     });
     this.body.addEventListener('keydown',e=>{
       if(e.isComposing)return;
       if(e.key==='Enter'&&e.target.id==='petInput'){this.fish.saveName(true);e.target.blur();}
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
     this.fish.hideGreeting();this.s.world.pointer();
     this.panel.hidden=false;this.s.bubbles.hot=null;this.s.bubbles.drag=null;
     this.update();this.body.scrollTop=0;
     if(this.tab==='settings'&&this.s.host&&!this.s.proof)this.s.send('getStartup');
   }
   close(){
     if(this.tab==='fish'){this.fish.saveName();this.fish.reset();}
     this.opened=false;this.panel.hidden=true;ui.classList.remove('open');
     $('#dockWrap').classList.remove('active');
     if(document.activeElement?.blur)document.activeElement.blur();
   }
   update(keep=true){
     const s=this.s;
     const desk=s.host&&!s.proof;
     const deskButton=desk?button(s.desktop?'preview':'apply',s.desktop?'回到窗口':'设为壁纸',s.desktop?'window':'desktop','apply'):'';
     $('#dock').innerHTML=(s.host?button('grid',s.bubbles.sheet?'恢复漂浮':'整理应用',s.bubbles.sheet?'wave':'grid','tool'):'')+
       button('toggle','设置','gear','tool','设置  M');
     $('#ret').hidden=!s.bubbles.sheet;
     $('#ret').innerHTML=s.bubbles.sheet?button('grid','恢复漂浮','wave','primary'):'';
     if(!this.opened){this.clock();return;}
     this.panel.classList.toggle('fishPanel',this.tab==='fish');
     $('#balance').hidden=this.tab!=='fish';
     let scroll=keep?this.body.scrollTop:0;
     $('#tabs').innerHTML=tabNames.map(([id,label])=>button('tab@'+id,label,'',this.tab===id?'selected':'')).join('');
     this.body.innerHTML=this.content();
     $('#foot').innerHTML=this.tab==='fish'?this.fish.footer():this.tab==='apps'?'':
       deskButton+button('close','完成','check','primary');
     if(this.tab==='settings'){this.syncTaskbar();this.syncUpdates();}
     this.body.scrollTop=scroll;this.clock();
   }
   phase(){
     if(this.tab!=='season'||!this.opened)return;
     const {climate}=this.s;
     const phase=$('#stage'),until=$('#remaining'),meter=$('#weatherMeter');
     if(!phase||!meter||!until)return;
     phase.textContent=climate.phase;
     until.textContent=climate.changing?'余 '+Math.ceil(climate.length*(1-climate.p))+' 秒':'';
     meter.hidden=!climate.changing;
     meter.style.setProperty('--elapsed',(100*climate.p).toFixed(2)+'%');
   }
   clock(){
     this.phase();this.fish.tick();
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
   syncStartup(){
     const input=$('#loginStartup');
     if(!input)return;
     const {enabled,available,hint}=this.s.startup;
     input.checked=enabled;input.disabled=!available;
     $('#startupHint').textContent=hint;
   }
   syncTaskbar(){
     const input=$('#taskbarGlass');
     if(!input)return;
     input.checked=this.s.prefs.taskbarGlass;input.disabled=!this.s.taskbar.ready;
     $('#taskbarHint').textContent=this.s.taskbar.hint;
   }
   syncUpdates(){
     const input=$('#autoUpdate');
     if(!input)return;
     const {version,automatic,packaged,status,action,percent}=this.s.updates;
     const btn=$('[data-act="update"]'),meter=$('#updateProgress');
     input.checked=automatic;input.disabled=!packaged||action==='wait';
     $('#buildVersion').textContent=version?'v'+version:'';
     $('#updateStatus').textContent=status;
     meter.hidden=!(percent>=0);meter.value=percent;
     const label={check:'检查更新',install:'下载并重启',cancel:'取消',wait:'请稍候'}[action]||'检查更新';
     btn.textContent=label;btn.title=label;btn.setAttribute('aria-label',label);btn.disabled=action==='wait';
   }
   content(){
     const {prefs:p,bubbles,host,desktop}=this.s;
     if(this.tab==='fish')return this.fish.content();
     if(this.tab==='season'){
       return section('时令','<small><span id="stage"></span><span id="remaining"></span></small>')+
       '<div id="weatherMeter" hidden aria-hidden="true"></div>'+
       `<div class="seasons">${Pond.seasons.map((k,i)=>`<button data-act="season@${i}" class="land ${i===p.season?'chosen':''}" aria-label="${seasonNames[i]}"><img aria-hidden="true" src="${art(k)}"><span>${Pond.seasonLabel[i]}</span>${i===p.season?ico('check'):''}</button>`).join('')}</div>`+
       choice('season',[[-1,'跟随月份'],[-2,'四季轮转']],p.season)+
       section('换季用时')+choice('duration',[[15,'15 秒'],[30,'30 秒'],[60,'1 分钟'],[120,'2 分钟']],p.duration)+
       (p.season===-2?section('每季停留')+choice('cycle',[[30,'30 秒'],[180,'3 分钟'],[900,'15 分钟']],p.cycle):'')+
       section('山水')+this.slider('sharpness','山景锐度',0,100)+this.slider('water','水线位置',36,62,1)+this.slider('light','光影',0,170)+
       this.slider('particles','飘落与微光',0,200)+this.check('clock','显示时钟');
     }
     if(this.tab==='apps') {
       if(!host)return section('桌面应用')+hint('用 Windows 版「一池四时」打开，可将程序快捷方式和 Steam 游戏放进鱼缸。这里是独立水景，无法读取本机桌面。');
       return section('应用气泡',`<small>${bubbles.apps.length} 个入口</small>`)+
         choice('mode',[['auto','自适应'],['all','全部'],['sparse','疏落'],['off','关闭']],p.apps)+
         hint((p.apps==='off'?'气泡已收起。':p.apps==='all'?'所有可用应用都会入水。':'整理时可以找到全部应用。')+'壁纸会隐藏固定图标，退出后恢复。')+
         this.slider('bubbleSize','大小',55,160)+this.slider('bubbleSpeed','漂流速度',10,250)+this.slider('opacity','不透明度',25,100);
     }
     const login=this.s.startup;
     const startup=host?section('桌面')+
       '<label class="switch"><span>开机自启</span><input id="loginStartup" type="checkbox" aria-describedby="startupHint"'+
       (login.enabled?' checked':'')+(login.available?'':' disabled')+'><i></i></label>'+
       '<p id="startupHint" class="note" aria-live="polite">'+esc(login.hint)+'</p>'+
       '<label class="switch"><span>磨砂任务栏</span><input id="taskbarGlass" type="checkbox" aria-describedby="taskbarHint"><i></i></label>'+
       '<p id="taskbarHint" class="note" role="status"></p>':'';
     const updates=host?section('版本更新','<small id="buildVersion"></small>')+
       '<div class="updateRow"><p id="updateStatus" class="note" role="status"></p>'+button('update','检查更新','','lineBtn')+'</div>'+
       '<progress id="updateProgress" aria-label="下载进度" max="100" hidden></progress>'+
       '<label class="switch"><span>自动更新</span><input id="autoUpdate" type="checkbox" aria-describedby="updateHint"><i></i></label>'+
       '<p class="note" id="updateHint">开启后在启动时及每 24 小时检查 GitHub 正式版。有新版时自动下载，保存鱼池后重启程序。</p>':'';
     return startup+updates+section('水中动静')+this.slider('zoom','鱼体大小',55,170)+this.slider('speed','游动速度',25,200)+
       this.check('fishNames','显示鱼名')+this.check('feedOnClick','双击水下投食')+
       section('画面')+choice('frames',[[24,'24 帧'],[30,'30 帧'],[45,'45 帧'],[60,'60 帧']],p.frames)+
       this.slider('quality','渲染精度',55,150)+
       (host?section('桌面操作')+
       hint('桌面模式下，右击系统托盘里的鱼图标，可切换屏幕或退出。'):'')+
       section('快捷操作')+`<div class="hotkeys"><kbd>M</kbd>设置 ${host?'<kbd>A</kbd>整理应用':''}<kbd>1–4</kbd>四季 <kbd>H</kbd>隐去控件</div>`+
       hint('点小屋打开设置。单击鱼互动，双击水下空白处投食。鱼群、鱼币和好感保存在本机。')+
       (desktop?button('exit','退出壁纸','','lineBtn exit'):'');
   }
   appsChanged(){if(this.opened&&this.tab==='apps')this.update();}
   input(input){
     const s=this.s,{prefs:p}=s;
     if(input.id==='petInput'){this.fish.setDraft(input.value);return;}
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
   action(code) {
     const [key,value]=code.split('@'),i=Number(value);
     const s=this.s;
     switch(key){
       case 'toggle':this.toggle();break;case 'close':this.close();break;
       case 'tab':
         this.fish.saveName();this.fish.reset();this.tab=value;this.update(false);
         if(value==='settings'&&s.host&&!s.proof)s.send('getStartup');
         break;
       case 'apply':s.save();s.send('apply');this.close();break;
       case 'preview':s.reveal();break;
       case 'exit':s.save();s.send('exit');break;
       case 'season':s.choose(i);break;
       case 'grid':s.arrange(!s.bubbles.sheet);this.close();break;
       case 'mode':s.setMode(value);break;
       case 'duration':s.prefs.duration=i;s.climate.length=i;s.dirty();this.update();break;
       case 'frames':case 'cycle':s.prefs[key]=i;s.dirty();this.update();break;
       default:this.fish.action(key,value);break;
     }
   }
 }
 return Controls;
})();
