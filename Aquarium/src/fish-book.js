'use strict';
// Stable numeric IDs are shared by save files, the mesh library and GLSL.
// Each species has a display scale and a separate, bounded in-game length.
const FishBook=(()=>{
  const categories=['蝴蝶鱼','海水鱼','热带鱼','锦鲤','金鱼与龟'];
  const rows=[
    // name, mesh, display px, speed, beats/sec, cap cm, cost, group, field note
    ['红白锦鲤',0,158,42,1.03,78,300,3,'白绢上浮起一座座绯红小岛'],
    ['黄金锦鲤',0,144,43,1.14,74,340,3,'转身时，整排鱼鳞泛起金光'],
    ['昭和三色',0,155,39,1.06,82,510,3,'墨斑自腹侧绕过红白两色'],
    ['丹顶锦鲤',0,152,41,1.03,80,580,3,'一抹朱砂落在额间'],
    ['朱砂琉金',1,114,32,1.28,23,190,4,'圆身双尾，朱红渐入白腹'],
    ['月白蝶鲤',2,187,38,.92,69,760,3,'银白长鳍入水，舒展如绢'],
    ['墨龙睛',1,106,29,1.17,19,260,4,'一身乌墨，尾缘透金'],
    ['青鳉',3,49,51,2.04,4,40,2,'银青小鱼，喜结伴巡游'],
    ['红莲灯',3,53,57,2.16,5,65,2,'水中一笔蓝光，一抹朱红'],
    ['锦尾孔雀',4,79,44,1.67,7,120,2,'扇尾上点缀蓝金色斑'],
    ['草龟',5,105,22,.52,24,360,4,'划动四足，偶尔浮上水面'],
    ['橘红和金',0,115,47,1.36,26,150,4,'朱橘小鱼，游姿轻快'],
    // 12–23 • Butterflyfishes
    ['华丽蝶',6,126,38,1.41,20,380,0,'六道杏橙斜纹，像阳光斜照白绸'],
    ['铜带蝶',7,143,35,1.29,20,460,0,'细长管吻，身披铜带，背上藏着假眼'],
    ['人字蝶',8,136,39,1.46,23,330,0,'两列细纹相向交会，背鳍牵出一缕细丝'],
    ['月斑蝶',6,127,40,1.45,20,300,0,'黑白面罩配上一身暖黄，像只小浣熊'],
    ['黄火箭蝶',9,146,37,1.35,22,580,0,'尖尖长吻，一袭金黄，两颊雪白'],
    ['长鳍关刀',10,131,34,1.22,25,720,0,'两道墨带，一面随水摇曳的白旗'],
    ['鞍点蝶',8,137,38,1.37,28,520,0,'青灰腹纹上方嵌一块镶白边的黑鞍'],
    ['八带蝶',6,108,40,1.53,12,230,0,'八道深色窄带横过柠黄色鱼身'],
    ['红尾蝶',6,116,36,1.48,16,420,0,'银灰网纹收在一弯橘红新月里'],
    ['剑蝶',6,118,43,1.55,18,390,0,'细蓝箭纹指向尾端，鳍边落了一层金'],
    ['克氏蝶',6,113,38,1.52,15,260,0,'凤梨黄的细鳞，蓝黑眼带直落腮边'],
    ['斜纹蝶',6,129,42,1.46,23,310,0,'交错的细墨线，尾边另系一道黑缎'],
    // 24–31 • Reef fishes
    ['火焰神仙',11,109,44,1.53,13,440,1,'朱红如火，墨色短斑，鳍尖闪蓝'],
    ['皇后神仙',11,150,36,1.30,40,1180,1,'幼时蓝底白环，长大后换上金色长纹'],
    ['公子小丑',12,95,42,1.82,11,220,1,'橘红底色，颈后白带弯成半月'],
    ['蓝倒吊',13,137,49,1.59,31,530,1,'深蓝墨迹沿背晕开，尾鳍亮黄'],
    ['黄金吊',6,126,45,1.62,20,410,1,'通身明黄，尾柄点一粒白玉'],
    ['珍珠大帆',14,138,38,1.42,36,680,1,'高高的背鳍随水张开，褐带间透出金丝'],
    ['麒麟鱼',12,103,32,1.71,8,870,1,'蓝绿游丝在橘红色的鳞衣上盘旋'],
    ['泗水玫瑰',15,103,32,1.50,9,480,1,'银身黑带，长长的鳍上缀满白星'],
    // 32–41 • Freshwater ornamentals
    ['蓝钻七彩',16,123,30,1.16,20,520,2,'圆如满月，冰蓝鳞面泛着珠光'],
    ['红松石七彩',16,126,31,1.22,21,590,2,'松石蓝的水纹穿过绯红鱼身'],
    ['鸽子血七彩',16,124,29,1.20,20,660,2,'珊瑚红的网纹间透出乳白色斑点'],
    ['斑马神仙',17,125,34,1.19,16,360,2,'黑银相间，两根长须随水轻摆'],
    ['锦鲤神仙',17,128,33,1.23,17,450,2,'雪白裙裾，额前缀着枫红和墨点'],
    ['蓝焰半月斗鱼',18,129,29,1.37,9,510,2,'蓝紫长裙层层展开，边缘亮如琉璃'],
    ['糖果斗鱼',18,125,32,1.42,9,570,2,'柔白、莓红与靛蓝散落在宽大的扇尾上'],
    ['斑马鱼',3,61,62,2.37,6,50,2,'银蓝条纹，爱追着同伴穿过水草'],
    ['三角灯',3,55,52,2.16,5,60,2,'玫瑰金鱼身，黑三角一直延到尾尖'],
    ['蓝草孔雀',4,81,46,1.79,7,165,2,'薄蓝裙摆上洒满细小的墨点'],
    // 42–47 • Pond fish
    ['浅黄锦鲤',0,157,41,1.02,79,550,3,'蓝灰网鳞，鳃边和腹下透出霞色'],
    ['白写锦鲤',0,162,38,.95,84,620,3,'大片水墨环抱白身，转身如翻页'],
    ['孔雀锦鲤',0,153,43,1.06,73,690,3,'银鳞织网，其上洒落铜红斑块'],
    ['菊水蝶鲤',2,186,34,.98,72,850,3,'一线橘红花开银背，双鳍曳出长纱'],
    ['熊猫蝶尾',1,111,31,1.26,18,310,4,'眼周两点乌黑，双尾一开一合'],
    ['樱花琉金',1,118,30,1.21,24,335,4,'浅粉碎斑落入半透明的双尾']
  ];
  const types=rows.map(([name,mesh,length,speed,beat,cap,cost,group,caption],kind)=>{
    // Radius and mouth offsets in the same local coordinates as creatures.js.
    const extent=[.21,.34,.23,.18,.24,.23,.35,.32,.37,.32,.60,.31,.23,.28,.44,.41,.40,.55,.31][mesh];
    const nose=mesh===5?.48:mesh<6?.34:mesh===9?.55:mesh===7?.49:mesh===18?.32:.40;
    return {kind,name,mesh,length,speed,beat,cap,cost,group,caption,extent,nose};
  });
  const limit=64, initialBalance=1800;
  function mix32(x){
    x=Math.imul(x^(x>>>16),0x7feb352d);
    x=Math.imul(x^(x>>>15),0x846ca68b);
    return (x^(x>>>16))>>>0;
  }
  function newSeed(){
    const v=new Uint32Array(1);
    if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(v);
    else v[0]=Math.random()*4294967296;
    return v[0]||1;
  }
  function market(raw={},seed=newSeed()){
    const valid=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;
    return {
      coins:Number.isSafeInteger(raw?.coins)&&raw.coins>=0?raw.coins:initialBalance,
      salt:valid(raw?.salt)&&raw.salt?raw.salt:seed,
      turns:types.map((_,k)=>valid(raw?.turns?.[k])?raw.turns[k]:0)
    };
  }
  function offer(prefs,kind){
    const {salt,turns}=prefs.market;
    // A purchase replaces just this offer. Reopening the panel never rerolls a fish.
    let seq=turns[kind],seed;
    do seed=mix32(salt+Math.imul(kind+1,0x9e3779b9)+Math.imul(seq++,0x85ebca6b));
    while(!seed||prefs.stock.some(r=>r.seed===seed));
    return {kind,seed};
  }
  const mealInterval=10*60*1000;
  const temperaments=[
    {label:'亲人',gain:5,threshold:30,range:.62,pace:1.24},
    {label:'好奇',gain:4,threshold:36,range:.55,pace:1.35},
    {label:'温和',gain:3,threshold:42,range:.46,pace:1.04},
    {label:'慢热',gain:3,threshold:50,range:.40,pace:.94}
  ];
  const roll=({kind,seed},i)=>mix32(seed+Math.imul(kind+23,0x51ed270b)+Math.imul(i,0x9e3779b9))/4294967296;
  const memo=new WeakMap();
  function traits(record){
    const {kind,seed}=record,known=memo.get(record);
    if(known&&known.seed===seed&&known.kind===kind)return known;
    const type=types[kind];
    const r=i=>roll(record,i);
    const size=r(1),tone=r(2)*2-1,pattern=r(3),luster=r(4);
    const cap10=10*type.cap,max10=Math.round(cap10*(.70+.30*size));
    const grade=luster>.965?3:luster>.79?2:luster>.47?1:0;
    const value=Math.round(type.cost*(1.22+.49*size+.13*pattern+[0,.14,.38,.85][grade]));
    const meals=20+Math.floor(r(6)*6)+Math.floor(type.cost/240);
    const temperament=temperaments[Math.floor(r(7)*temperaments.length)];
    const result={kind,seed,max10,tone,pattern,ink:r(8)*128,grade,luster,value,meals,temperament,
      finish:['素鳞','珠光','流彩','鎏金'][grade],
      color:(tone<-.33?'冷调':tone>.33?'暖调':'本色')+' · '+(pattern<.33?'细纹':pattern>.67?'浓纹':'柔纹')};
    memo.set(record,result);
    return result;
  }
  function nameFor(seed,i=0){
    const names=['小满','青团','元宝','初雪','松子','团子','阿柚','云朵','芋圆','豆花','月牙','小雨','星河','沫沫','小荷','栗子',
      '一粟','晚风','桃酥','南风','水玉','琥珀','知夏','圆圆','小舟','青梅','点点','墨宝','小葵','阿福','花卷','橘子'];
    return names[(mix32(seed)+i)%names.length];
  }
  const cleanName=value=>typeof value==='string'?Array.from(value.trim()).slice(0,18).join(''):'';
  const code=seed=>(seed>>>0).toString(16).padStart(8,'0').toUpperCase();
  const cm=n=>(n/10).toFixed(1).replace(/\.0$/,'');
  function fry({kind,seed},now,name=''){
    return {kind,seed,name:cleanName(name),born:now,bites:0,last:0,locked:false,growth:0,affection:0};
  }
  // Freeze the old progress once, before switching to meal-only growth.
  function migrateCare(rec,raised,now){
    const cost=types[rec.kind].cost;
    const seconds=Math.round((225+cost*.71)*(.89+.22*roll(rec,5)));
    const meals=8+Math.floor(roll(rec,6)*4)+Math.floor(cost/460);
    const passive=Math.min(.65,Math.max(0,now-rec.born)/(seconds*1000));
    rec.growth=raised?1:Math.min(1,passive+rec.bites/meals);
    const oldGain=[20,15,13,10][Math.floor(roll(rec,7)*4)];
    rec.affection=Math.min(100,rec.bites*oldGain);
  }
  const bond=rec=>rec.affection;
  const friendly=rec=>bond(rec)>=traits(rec).temperament.threshold;
  // Only appetite recovers with wall time, including time away from the desktop.
  const waitForMeal=(rec,now=Date.now())=>rec.bites?Math.max(0,mealInterval-Math.max(0,now-rec.last)):0;
  const hunger=(rec,now=Date.now())=>Math.floor(100*(mealInterval-waitForMeal(rec,now))/mealInterval);
  function mealCountdown(wait){
    const seconds=Math.ceil(wait/1000);
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }
  function eat(rec,now){
    if(waitForMeal(rec,now)>0)return false;
    const g=traits(rec);
    rec.bites++;rec.last=now;
    const next=rec.growth+1/g.meals;
    rec.growth=next>=1-1e-9?1:next;
    rec.affection=Math.min(100,rec.affection+g.temperament.gain);
    return true;
  }
  function life(rec,now=Date.now()){
    const g=traits(rec),p=rec.growth,adult=p>=1,affection=bond(rec);
    const stage=rec.kind===10?(adult?'成龟':'幼龟'):adult?'成鱼':p<.26?'鱼苗':'幼鱼';
    const fry10=rec.kind===10?28:Math.max(4,Math.min(16,Math.round(g.max10*.055)));
    const len10=adult?g.max10:Math.min(g.max10-1,Math.round(fry10+(g.max10-fry10)*p));
    const bitesLeft=Math.max(0,Math.ceil((1-p)*g.meals-1e-9));
    return {stage,adult,p,len10,bitesLeft,percent:Math.floor(100*p+1e-9),affection,hunger:hunger(rec,now),
      feeling:affection===100?'形影不离':friendly(rec)?'认得你了':affection?'渐渐熟悉':'初次见面'};
  }
  return {categories,types,limit,initialBalance,newSeed,market,offer,traits,nameFor,cleanName,code,cm,
    fry,migrateCare,mealInterval,waitForMeal,mealCountdown,hunger,eat,bond,friendly,life};
})();
if(typeof module!=='undefined')module.exports=FishBook;
