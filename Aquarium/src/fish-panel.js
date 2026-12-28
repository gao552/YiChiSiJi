'use strict';
// Market, naming and the individual fish journal share the live aquarium model.
Pond.FishPanel=(()=>{
  const $=s=>document.querySelector(s);
  const {cm,traits,life,bond,friendly,hunger,waitForMeal,mealCountdown}=Pond;
  const money=n=>n.toLocaleString('zh-CN');
  const fishName=f=>f.record.name||f.type.name;
  const idleWords=['它正探头看你','它摆了摆尾巴','它在这里等你'];
  return class FishPanel{
    constructor(menu,{esc,ico,button}){
      this.menu=menu;this.s=menu.s;this.w=menu.s.world;
      this.esc=esc;this.icon=ico;this.button=button;
      this.mode='shop';this.page='list';this.category=0;this.filter=0;
      this.focus=null;this.scroll=0;this.preview=false;this.greet=null;
      const el=$('#greet');
      el.addEventListener('pointerenter',()=>clearTimeout(this.greetTimer));
      el.addEventListener('pointerleave',()=>this.delayHide(2600));
    }
    hideGreeting(){
      clearTimeout(this.greetTimer);this.greet=null;$('#greet').hidden=true;
    }
    delayHide(ms=7400){clearTimeout(this.greetTimer);this.greetTimer=setTimeout(()=>this.hideGreeting(),ms);}
    greetFish(f){
      this.greet=f;
      const w=this.w,el=$('#greet'),{button,esc,icon}=this;
      w.favorite=f;f.heart=w.elapsed+1.4;f.visit=w.elapsed+4;
      w.burst(f.x,f.y,4);this.s.highlight(f);
      const message=friendly(f.record)?'认得你了，正游过来':idleWords[f.record.seed%idleWords.length];
      el.innerHTML=`<div class="greetHead"><b>${esc(fishName(f))}</b><span>${icon('heart')} ${bond(f.record)}</span>${button('dismiss','','close','quiet','收起')}</div>
        <small>${life(f.record,w.now).stage} · ${message}</small>
        <div class="greetTools">${button('visit','看看它','','lineBtn')}${button('snack','喂它一口','feed','primary')}</div>`;
      el.hidden=false;
      const margin=f.len*.56+23,width=el.offsetWidth,height=el.offsetHeight;
      const spaceRight=f.x+margin+width+8<=innerWidth,spaceLeft=f.x-margin-width>=8;
      // Leave the fish, heart and name unobscured. Prefer the side behind it.
      const right=spaceRight&&(!spaceLeft||Math.cos(f.yaw)<0);
      const left=right?f.x+margin:spaceLeft?f.x-margin-width:f.x-width*.5;
      const top=spaceLeft||spaceRight?f.y-height*.62:f.y-f.len*f.type.extent-height-56;
      el.style.left=Pond.clamp(left,8,innerWidth-width-8)+'px';
      el.style.top=Pond.clamp(top,8,innerHeight-height-56)+'px';
      this.cooldown(el.querySelector('[data-act="snack"]'),f);
      this.delayHide();
    }
    reset(){
      this.hideGreeting();this.page='list';this.focus=null;this.candidate=null;this.preview=false;
    }
    back(){
      this.reset();this.menu.update(false);this.menu.body.scrollTop=this.scroll;
    }
    detail(item,owned){
      this.scroll=this.menu.body.scrollTop;
      this.hideGreeting();this.preview=!owned;
      if(owned){
        this.mode='mine';this.page='profile';this.focus=item;this.draft=item.record.name;
      }else{
        this.page='adopt';this.candidate=item;this.roll=0;this.draft=Pond.nameFor(item.seed);
      }
      if(!this.menu.opened)this.menu.open('fish');
      else this.menu.update(false);
    }
    wallet(){
      return `<span class="coin" aria-hidden="true"></span><b>${money(this.w.prefs.market.coins)}</b> 鱼币`;
    }
    get mine(){return this.mode==='mine';}
    get record(){return this.page==='adopt'?this.candidate:this.focus.record;}
    get ready(){
      return this.w.fish.filter(f=>!f.record.locked&&f.growth>=1).length;
    }
    list(){
      const {w,button}=this;
      const labels=this.mine?['全部','成长中','可出售 '+this.ready,'已珍藏']:Pond.categories;
      const filter=this.mine?this.filter:this.category;
      return `<div class="fishTop">
        <div class="fishTabs">${button('modeFish@shop','鱼市','shop',this.mine?'':'here')}${button('modeFish@mine','我的鱼 · '+w.fish.length,'fish',this.mine?'here':'')}</div>
        <div class="fishFilter">${labels.map((n,i)=>button('filterFish@'+i,n,'',i===filter?'active':'')).join('')}</div>
        </div>`+(this.mine?this.collection():this.offers());
    }
    offers(){
      const {w,icon}=this;
      const offers=Pond.types.filter(t=>t.group===this.category).map(t=>Pond.offer(w.prefs,t.kind));
      const pictures=this.s.renderer.portraits(offers.map(record=>({record})));
      return `<div class="listLead"><span>成体预览 · 从小养起</span><span>${offers.length} 种</span></div>
        <div class="offers">${offers.map((r,i)=>{
          const t=Pond.types[r.kind],g=traits(r),cost=w.adoptionCost(t);
          return `<button class="offer" data-act="pick@${r.kind}" aria-label="挑选${t.name} · ${cost} 鱼币" title="${t.caption}">
            <span class="poolArt water${(t.kind+2)%4}"><img alt="" src="${pictures[i]}">
              ${g.grade>=2?`<i class="rare quality${g.grade}">${g.finish}</i>`:''}
            </span>
            <span class="offerTitle"><b>${t.name}</b><strong class="price ${w.prefs.market.coins<cost?'short':''}"><i class="coin"></i>${money(cost)}</strong></span>
            <span class="offerNote">${g.temperament.label} · 可长至 ${cm(g.max10)} cm ${icon('next')}</span>
          </button>`;
        }).join('')}</div>`;
    }
    visible(){
      return this.w.fish.map((f,i)=>({f,i})).sort((a,b)=>b.f.record.born-a.f.record.born||a.i-b.i).filter(({f})=>
        [true,f.growth<1,f.growth>=1&&!f.record.locked,f.record.locked][this.filter]);
    }
    collection(){
      const {w,esc,icon}=this,items=this.visible();
      const pictures=this.s.renderer.portraits(items.map(({f})=>({record:f.record,growth:f.growth})));
      if(!items.length){
        if(w.adoptionCost(Pond.types[0])===0)return `<div class="fishEmpty">${icon('fish')}<p>池里空了，鱼币也不够。可以免费领养一尾红白锦鲤鱼苗。</p>${this.button('pick@0','看看鱼苗','','lineBtn')}</div>`;
        const words=['水里还空着，去挑一尾喜欢的吧。','池中的伙伴都已经长大。','还没有可以出售的伙伴。','在档案里点「珍藏」，就能在这里找到它。'];
        return `<div class="fishEmpty">${icon('fish')}<p>${words[this.filter]}</p>${this.button('modeFish@shop','去鱼市看看','','lineBtn')}</div>`;
      }
      return `<div class="listLead"><span>点开档案，可取名、喂食或放生</span><span>池中 ${w.fish.length} / ${Pond.limit}</span></div>
        <div class="roster">${items.map(({f,i},n)=>{
          const r=f.record,g=f.genes,v=life(r,w.now);
          const last=r.locked?icon('lock')+' 珍藏':v.adult?'可售 '+money(g.value):v.stage+' '+v.percent+'%';
          return `<button class="petRow" data-act="inspect@${i}">
            <span class="poolArt water${(r.kind+2)%4}"><img alt="" src="${pictures[n]}"></span>
            <span class="petInfo"><b>${esc(fishName(f))}</b><small>${r.name?f.type.name:g.temperament.label} · ${cm(v.len10)} cm</small>
            <i class="smallBar"><i style="width:${v.percent}%"></i></i></span>
            <span class="petValues"><em>${icon('heart')} ${v.affection}</em><span data-appetite="${i}">${this.appetite(v.hunger)}</span><span>${last}</span></span>${icon('next')}
          </button>`;
        }).join('')}</div>`;
    }
    profile(){
      const {button,esc,icon,w}=this,adopt=this.page==='adopt';
      const r=this.record,g=traits(r),type=Pond.types[r.kind],baby=type.kind===10?'幼龟':'鱼苗';
      const v=life(adopt?Pond.fry(r,w.now):r,w.now);
      const state=this.preview?(v.adult?0:1):v.p;
      const pic=this.s.renderer.portraits([{record:r,growth:state}],true)[0];
      const saved=!adopt&&r.locked;
      const nameField=`<div class="petName"><label><span>${adopt?'给它取名':'名字'}</span>
        <input id="petInput" maxlength="18" autocomplete="off" spellcheck="false" placeholder="${adopt?'起个喜欢的名字':type.name}" value="${esc(this.draft)}" aria-label="给${type.name}取名"></label>
        ${adopt?button('shuffleName','换一个','cycle','roll'):button('writeName','保存','check','roll')}</div>`;
      const facts=`<div class="fishFacts">
          <div><small>个体上限</small><b>${cm(g.max10)} cm</b></div><div><small>品种上限</small><b>${type.cap} cm</b></div>
          <div><small>长大可售</small><b class="value"><i class="coin"></i>${money(g.value)}</b></div>
        </div>`;
      const texture=`<div class="traits"><span>${g.temperament.label}</span><span>${g.color}</span><span class="quality${g.grade}">${g.finish}</span></div>`;
      const top=`<div class="fishBack">${button('fishBack',adopt?'返回鱼市':'我的鱼','back','plain')}<small title="个体种子">种子 · ${Pond.code(r.seed)}</small></div>
        <div class="poolArt hero water${(r.kind+2)%4}">
          <img id="portrait" alt="${type.name}" src="${pic}">
          <div class="previewChoice">${button('pose@0',adopt?baby:'现在','',!this.preview?'active':'')}${button('pose@1',v.adult?'小时候':'长大后','',this.preview?'active':'')}</div>
        </div>
        <div class="petHeadline"><h3>${type.name}</h3>${texture}</div>
        <p class="note caption">${type.caption}</p>`;
      if(adopt)return top+nameField+facts+
        `<p class="note advice">从 ${cm(v.len10)} cm 的${baby}养起，吃够 ${g.meals} 餐就能长大。每餐相隔 ${Pond.mealInterval/60000} 分钟，只有吃到鱼食才会成长、增加好感。</p>`;
      return top+nameField+`<div id="vitals">${this.vitals(v)}</div>`+facts+
        `<div id="petActions">${button('locate','在池里找它','search','plain')}${button('keep',saved?'已珍藏':'珍藏',saved?'lock':'star',saved?'saved plain':'plain')}
          ${saved?'':button('askRelease','放生','','depart plain')}
          ${v.adult&&!saved?button('askSale','出售','','depart plain'):''}</div>`;
    }
    appetite(percent){
      return percent===100?'可喂食':'饥饿度 '+percent+'%';
    }
    vitals(v){
      const r=this.record,g=traits(r),t=g.temperament;
      const progress=(glyph,title,label,rate,color)=>`<div class="stat ${color}"><span>${this.icon(glyph)}${title}</span><em>${label}</em>
        <div><i style="width:${rate}%"></i></div></div>`;
      const remain=Math.max(0,Math.ceil((Pond.followThreshold-v.affection)/t.gain));
      const tip=remain?'再喂 '+remain+' 餐，好感达到 '+Pond.followThreshold+'% 后就会跟随鼠标。':'把鼠标移到它附近，它会跟过来。';
      return progress('growth',v.stage+' · '+cm(v.len10)+' cm','成长 '+v.percent+'%',v.percent,'growth')+
        progress('feed','饥饿度',v.hunger+' / 100',v.hunger,'appetite')+
        progress('heart',v.feeling,'好感 '+v.affection+' / 100',v.affection,'love')+
        `<p class="note advice">已吃 ${r.bites} 餐${!v.adult?' · 距长大还需 '+v.bitesLeft+' 餐':''}。${tip}</p>`;
    }
    sendOff(){
      const f=this.focus,r=f.record,g=f.genes,v=life(r,this.w.now),selling=this.page==='sale';
      const portrait=this.s.renderer.portraits([{record:r,growth:v.p}],true)[0];
      const details=selling?`
        <p>出售后无法找回这位伙伴。</p>
        <div><span>本次收入</span><strong>+ ${money(g.value)} 鱼币</strong></div>
        <div><span>出售后余额</span><strong>${money(this.w.prefs.market.coins+g.value)} 鱼币</strong></div>`:
        '<p class="releaseNote">放生后无法找回，也不会获得鱼币。</p>';
      return `<div class="sendOff"><span class="poolArt hero water${(r.kind+2)%4}"><img alt="" src="${portrait}"></span>
        <h3>要${selling?'卖掉':'放生'}「${this.esc(fishName(f))}」吗？</h3>
        <p>${f.type.name} · ${cm(v.len10)} cm · 好感 ${v.affection}</p>
        ${details}
      </div>`;
    }
    content(){
      $('#balance').innerHTML=this.wallet();
      if(this.focus&&!this.w.fish.includes(this.focus))this.reset();
      this.lastStamp=this.stamp();
      if(this.page==='list')return this.list();
      return this.page==='sale'||this.page==='release'?this.sendOff():this.profile();
    }
    footer(){
      const {button,w}=this;
      if(this.page==='adopt'){
        const t=Pond.types[this.candidate.kind];
        const cost=w.adoptionCost(t),full=w.fish.length>=Pond.limit,short=w.prefs.market.coins<cost;
        return button('fishBack','再看看','','lineBtn')+(full||short?
          button('manage',full?'池已满 · 去管理':'鱼币不足 · 我的鱼','','primary'):
          button('buy',cost?'领养 · '+money(cost)+' 鱼币':'免费领养','','primary'));
      }
      // Keep confirmation away from the right-hand action that opened this page.
      if(this.page==='sale'||this.page==='release')return (this.page==='sale'?
        button('sell','确认出售','','confirmDeparture'):button('release','确认放生','','confirmDeparture'))+
        button('cancelDeparture','留下它','','lineBtn');
      if(this.page==='profile')return button('fishBack','我的鱼','back','lineBtn')+button('hand','喂它一口','feed','primary');
      return `<span class="feedHelp">${this.icon('wave')}双击水下投食 · 单击鱼互动</span>`;
    }
    stamp(){
      const stamp=f=>f.record.bites;
      if(this.page==='profile')return stamp(this.focus);
      if(this.page==='list'&&this.mine)return this.w.fish.map(stamp).join('/');
      return '';
    }
    cooldown(b,f){
      if(!b||!f)return;
      const wait=waitForMeal(f.record,this.w.now);
      const label=wait?'已饱 · '+mealCountdown(wait):'喂它一口';
      if(b.textContent!==label){
        b.innerHTML=this.icon('feed')+label;b.setAttribute('aria-label',label);b.title=label;
      }
      b.disabled=wait>0;
    }
    tick(){
      if(this.greet)this.cooldown($('#greet [data-act="snack"]'),this.greet);
      if(!this.menu.opened||this.menu.tab!=='fish')return;
      if(this.page==='profile'){
        this.cooldown($('#foot [data-act="hand"]'),this.focus);
        const percent=hunger(this.focus.record,this.w.now),bar=$('#vitals .appetite');
        if(bar&&bar.dataset.percent!==String(percent)){
          bar.dataset.percent=percent;
          bar.querySelector('em').textContent=percent+' / 100';
          bar.querySelector('i').style.width=percent+'%';
        }
      }
      if(this.page==='list'&&this.mine){
        for(const el of this.menu.body.querySelectorAll('[data-appetite]')){
          const f=this.w.fish[el.dataset.appetite];
          if(!f)continue;
          const label=this.appetite(hunger(f.record,this.w.now));
          if(el.textContent!==label)el.textContent=label;
        }
      }
      const stamp=this.stamp();
      if(stamp===this.lastStamp)return;
      if(this.page==='profile'&&$('#vitals')){
        const r=this.focus.record,v=life(r,this.w.now);
        if(v.adult){this.preview=false;this.menu.update();return;}
        $('#vitals').innerHTML=this.vitals(v);
        if(!this.preview)$('#portrait').src=this.s.renderer.portraits([{record:r,growth:v.p}],true)[0];
      }else if(this.page==='list'&&this.mine)this.menu.update();
      this.lastStamp=stamp;
    }
    setDraft(value){this.draft=value;}
    saveName(announce=false){
      if(this.page!=='profile')return true;
      const name=Pond.cleanName(this.draft);
      if(name!==this.focus.record.name&&!this.w.edit(this.focus,{name})){
        this.s.toast('未能保存名字，请再试一次。');return false;
      }
      if(announce)this.s.toast('记住了，它叫「'+fishName(this.focus)+'」。',1600);
      return true;
    }
    action(key,value){
      const i=Number(value),{w,menu,s}=this;
      switch(key){
        case 'dismiss':this.hideGreeting();break;
        case 'visit':if(this.greet)this.detail(this.greet,true);break;
        case 'snack':case 'hand':{
          const f=key==='snack'?this.greet:this.focus;
          if(!f||!this.saveName())break;
          if(w.handFeed(f)){
            this.hideGreeting();s.highlight(f);if(menu.opened)menu.close();
          }else s.toast('让它慢慢吃，稍等一会儿。',1200);
          break;
        }
        case 'modeFish':case 'manage':
          this.reset();this.mode=key==='manage'?'mine':value;this.filter=0;menu.update(false);break;
        case 'filterFish':if(this.mine)this.filter=i;else this.category=i;menu.update(false);break;
        case 'pick':this.detail(Pond.offer(w.prefs,i),false);break;
        case 'inspect':if(w.fish[i])this.detail(w.fish[i],true);break;
        case 'fishBack':if(this.saveName())this.back();break;
        case 'pose':this.preview=!!i;menu.update();break;
        case 'shuffleName':this.draft=Pond.nameFor(this.candidate.seed,++this.roll);$('#petInput').value=this.draft;break;
        case 'writeName':this.saveName(true);break;
        case 'buy':{
          if(this.page!=='adopt')break;
          const result=w.buy(this.candidate,Pond.cleanName(this.draft),s.bubbles.items);
          if(result.error){s.toast(result.error);break;}
          const f=result.fish;this.mode='mine';this.filter=0;
          if(s.bubbles.sheet)s.arrange(false);
          this.reset();menu.close();s.highlight(f);w.favorite=f;
          s.toast('「'+fishName(f)+'」入池了，单击它打个招呼。',2750);break;
        }
        case 'locate':if(this.saveName()){s.highlight(this.focus);menu.close();}break;
        case 'keep':{
          const f=this.focus;
          if(!this.saveName())break;
          if(!w.edit(f,{locked:!f.record.locked})){s.toast('未能保存珍藏状态。');break;}
          s.toast(f.record.locked?'已珍藏，它会留在池里。':'已取消珍藏。',1400);
          menu.update();break;
        }
        case 'askSale':case 'askRelease':
          if(this.page!=='profile'||!this.focus||this.focus.record.locked)break;
          if(key==='askSale'&&this.focus.growth<1)break;
          if(this.saveName()){this.page=key==='askSale'?'sale':'release';menu.update(false);}
          break;
        case 'cancelDeparture':this.page='profile';menu.update(false);break;
        case 'sell':case 'release':{
          const selling=key==='sell';
          if(this.page!==(selling?'sale':'release')||!this.focus)break;
          const name=fishName(this.focus),result=selling?w.sell(this.focus):w.release(this.focus);
          if(result.error){s.toast(result.error);break;}
          s.toast(selling?'送别了「'+name+'」 · 收到 '+money(result.value)+' 鱼币':'已放生「'+name+'」。');
          this.back();break;
        }
      }
    }
  };
})();
