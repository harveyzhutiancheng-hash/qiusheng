'use strict';
(() => {
  const hour=7.5, day=hour*24;
  // Item lifetimes in active seconds. Food is held in dated batches so new
  // berries never reset the freshness of yesterday's harvest.
  const items={};
  function item(id,name,weight,info,life=0,effects=null){
    items[id]={id,name,weight,info,life:Math.round(life*day),effects};
  }
  item('wood','干木柴',1,'在篝火旁添柴。也用来搭建营地。');
  item('fiber','干草',.38,'搓绳、制作工具。在熄灭的火堆旁可以引火。');
  item('stone','燧石',.85,'捡碎石或开采岩块获得，用来制作工具和营火。');
  item('resin','松脂',.4,'锯松树可得。补充提灯燃料 24 点，或和夜光菇调成灯油。');
  item('rope','草绳',.5,'结网、搭建晾晒架、缝制行囊都用得上。');
  item('crystal','雾晶',1,'霜石岭独有。晶簇需要地质锤开采。');
  item('berry','野山莓',.38,'酸甜果子。白鹿喜欢它的味道。',1.25,{food:9,spirit:1});
  item('mushroom','松林菇',.48,'生吃会让人不安。适合和胡萝卜炖汤。',1.6,{food:10,spirit:-5});
  item('carrot','胡萝卜',.62,'可生吃、喂鹿或炖汤，拔起时能收获种子。',2.25,{food:15});
  item('fish','银鳟',.95,'别生吃。在火边烤熟，或挂上晾晒架做成鱼干。',.8);
  item('flower','月白花',.22,'闻花香恢复心神。也能泡茶、包扎或献给白鹿。',2,{spirit:9});
  item('glimmer','夜光菇',.38,'黑杉林与雾苇泽的微光。可应急恢复 12 点灯火。',2.5);
  item('soup','松林浓汤',1,'热腾腾的一整顿，能治愈寒冷与疲惫。',1.75,{food:64,heat:41,spirit:12,hp:7});
  item('roast','烤银鳟',.82,'火边现烤，填肚子也暖身子。',1.5,{food:39,heat:18,spirit:4});
  item('dried','风干鱼',.45,'能存放许多天。潮骨湾的船上有位特殊的食客。',6,{food:30,spirit:7});
  item('dressing','草药绷带',.33,'包扎伤口。精神紧张时也能镇定下来。',0,{hp:35,spirit:4});
  item('tea','月白花茶',.43,'喝一杯，可以听清自己的心跳。',1.5,{heat:23,spirit:38,hp:5});
  item('oil','灯蛾油',.52,'为提灯添加 72 点燃料。也能点燃一座守夜灯。');
  item('rot','腐殖土',.25,'变质的食物。送进菜畦，苗会长得快些。');
  item('seed','菜种',.14,'放入菜畦种植，在雨中长得更快。');
  item('salt','海盐',.28,'退潮时在潮骨湾的浅滩采集。用来制作盐焗鱼。');
  item('honey','野蜂蜜',.35,'铜叶谷和黑杉林的蜂巢。夜里或者雨中取蜜更安全。',4,{food:11,hp:4,spirit:3});
  item('saltfish','盐焗银鳟',.65,'封在盐壳里烤熟，耐存又暖身。',5,{food:48,hp:8,heat:26});
  item('jam','蜜渍山莓',.55,'装进罐子里的秋天。能长久储存，安抚心神。',6,{food:41,hp:12,spirit:25});
  item('chime','鹿角铃',0,'铜叶谷的白鹿把它留给了你。雾钟的第一声。');
  item('cog','潮汐轮',0,'渡鸦守在潮骨湾的船上。雾钟的第二声。');
  item('lens','极光镜',0,'在霜石岭的夜色里研成。雾钟的第三声。');
  item('wheat','金穗麦',.36,'风铃原成片生长，可以烤面包，也是兔舍的饲料。');
  item('peach','云桃',.46,'桃云谷的果实，可以直接吃，也能烤成派。',1.25,{food:14,spirit:6});
  item('frostflower','霜花',.24,'星落台的冰蓝花朵，用来调配回春露。',3);
  item('basalt','烬石',.88,'烬石滩出产的温热矿石，为熔炉蓄热。');
  item('cotton','绒棉',.27,'在风铃原采摘，织成棉布。');
  item('ore','黑铁矿',1,'在星落台用地质锤敲下，在熔炉里烧成铁锭。');
  item('amber','树珀',.31,'桃树下凝结的金色树脂，可做护目镜与哨塔。');
  item('water','清泉水',.49,'在水井里打水，能浇灌附近菜畦，也能用于调药。',0,{food:4,spirit:5});
  item('coal','焦炭',.46,'锯倒烬石滩的焦木获得，给熔炉供热。');
  item('plank','木板',.74,'在工作台加工，用来搭建林间小屋。');
  item('ingot','铁锭',.99,'从黑铁矿冶炼而来，做哨塔少不了它。');
  item('cloth','棉布',.39,'在织机旁纺出。用于配制急救包和搭建小屋。');
  item('loaf','麦香面包',.65,'一炉可烤两只，适合长途跋涉。',5,{food:36,heat:8,spirit:5});
  item('tonic','回春露',.37,'霜花和泉水慢熬而成。',3,{hp:46,heat:31,spirit:26});
  item('pie','云桃派',.63,'可以和伙伴分享的一炉甜点。',4,{food:58,hp:13,spirit:23});
  item('stew','守夜炖菜',.89,'足够撑过一场守营战。',2,{food:74,hp:20,heat:55,spirit:21});
  item('kit','急救包',.45,'自己用能恢复 75 生命。救助队友时会优先使用，额外恢复生命与饱食。',0,{hp:75,spirit:16});
  item('honor','守夜勋章',0,'守住三波影兽得到的营地荣誉。每枚让全队提灯的持续消耗降低 5%，最多三枚。');
  item('shard','星晶',.23,'夜里在地图上找坠星。星晶可栽种，也能制作星灯树、冰柜和归航坠。');
  item('starfruit','灯星果',.46,'将星晶种进菜畦后结出的果子，能烤制星果派，也能引来星萤。',3,{food:16,spirit:17,heat:9});
  item('recall','归航坠',.17,'使用后回到最初的营地或自己的小屋。守营和白灾期间无法使用。');
  item('starpie','星果派',.6,'星果和野山莓烤出的酥皮派。',5,{hp:35,heat:47,food:61,spirit:55});
  item('pearl','潮珠',.24,'沿着珊瑚滩寻珠，沉船中也藏着不少。可用于打造导航灯塔和料理。');
  item('sap','古树髓',.24,'来自苔冠岛，用来造暖棚、配复苏膏。');
  item('iceheart','冰川之心',.48,'白峰巨人的赠礼。制作星露或海港牌楼。');
  item('abyss','渊海螺',.35,'海沟深处的信物，用来建造村口的日轮牌楼。');
  item('lanternbrew','长明灯油',.32,'守灯人专属调制，恢复满灯火。');
  item('salve','复苏膏',.24,'采药人专属的浓缩草药。',0,{hp:85,spirit:40});
  item('starvial','凝星露',.28,'观星师珍藏的极光。',0,{spirit:95,heat:60,hp:30});
  item('windcake','风羽饼',.28,'飞行员改良过的旅行口粮。',8,{food:75,heat:20,spirit:20});
  item('chowder','滨海杂烩',.6,'海边村落的招牌浓汤。',4,{food:83,heat:58,hp:25,spirit:12});
  const charms={
    emberwing:{name:'枫火胸针',place:'黑杉林',info:'体温流失减少 32%。每次吃下食物，额外恢复 8 点体温。',cost:{honey:2,resin:2}},
    damselfly:{name:'月蜓坠饰',place:'雾苇泽',info:'提灯的持续耗油减少 45%，每次闪光只需 8 点灯火。',cost:{glimmer:2,crystal:1}},
    shell:{name:'潮音螺哨',place:'潮骨湾',info:'收网时捕获双倍银鳟，踩进潮水和泥潭也不会湿身。',cost:{salt:2,rope:1}}
  };
  const labels={hp:'生命',food:'饱食',heat:'体温',spirit:'心神',wet:'潮湿',fuel:'灯火'};
  const gear={
    starling:['星萤伙伴',0,'一只发光的小伙伴，会一直跟着你。夜里照亮近处，也能保护身边队友的心神。'],
    goggles:['琥珀风镜',0,'抵御星落台的冻雾和烬石滩的热灰。'],
    saw:['折叠手锯',14,'锯树取材，松树还会流出松脂。'],
    pick:['地质锤',12,'敲取燧石和山岭中的雾晶。'],
    net:['捞鱼网',12,'在鱼群旁抄网。鱼漂沉入金圈时再次互动。'],
    lamp:['守灯人提灯',100,'夜里照亮身边。每秒消耗约 0.7 点灯火，闪光另耗 12 点。'],
    coat:['绒衬披风',0,'寒冷造成的体温损失减少 52%。'],
    pack:['远行背包',0,'负重上限从 30 提高到 52。'],
    slicker:['油布斗篷',0,'淋雨时减轻 82% 的潮湿。'],
    boots:['山行靴',0,'在荒野中行走速度提高 18%。']
  };
  const cast=[
    {key:'',name:'守灯人',skill:'闪光范围扩大 20%',color:'#a33426'},
    {key:'sprig_',name:'采药人',skill:'采集花草、蔬果与麦棉时多得一份',color:'#27634d'},
    {key:'lune_',name:'观星师',skill:'夜间心神损耗减半',color:'#4d408b'},
    {key:'finch_',name:'飞行员',skill:'移动速度提高 10%',color:'#975310'}
  ];
  const costume=(look,sprite)=>cast[look]?.key+sprite;
  Object.assign(Fog,{cast,costume});
  const stations={kitchen:'海港厨房',smelter:'熔炉',loom:'织机',bench:'工作台',fire:'燃烧的篝火',pot:'炖锅'};
  const recipes=[];
  function add(id,title,group,cost,need='',desc='',count=1){
    recipes.push({id,title,group,cost,need,desc:desc||gear[id]?.[2]||items[id]?.info,count});
  }
  add('rope','草绳','随身',{fiber:2});
  add('saw','折叠手锯','随身',{wood:1,stone:2,fiber:1});
  add('pick','地质锤','随身',{wood:2,stone:2,fiber:1});
  add('net','捞鱼网','随身',{rope:2,wood:1});
  add('oil','灯蛾油','随身',{glimmer:1,resin:1});
  add('dressing','草药绷带','随身',{fiber:1,flower:2});
  add('hot','暖手石','随身',{stone:1,wood:1},'fire','随身保温 100 秒，抵消 65% 的体温流失。');
  add('fire','石圈篝火','营地',{wood:2,stone:2,fiber:1},'','在野外点起另一簇火，供取暖、做饭和驱赶影兽。');
  add('bench','工作台','营地',{wood:4,stone:3,rope:1},'','解锁防寒装备、守夜灯、炖锅等进阶制作。');
  add('rack','晾晒架','营地',{wood:3,rope:2},'','每次可挂两条鱼。晴天 72 秒风干，下雨暂停。');
  add('chest','储物箱','营地',{wood:3,stone:1},'','木箱容量 45。存放的食物保鲜时间翻倍。');
  add('pot','炖锅','营地',{wood:3,stone:4,rope:1},'bench','自带炉芯，随时可做松林浓汤和花茶。');
  add('bed','菜畦','营地',{wood:2,seed:1,rot:1},'bench','首批长胡萝卜，收获后可改种其他作物。建水井自动浇灌，还能用水和腐殖土加速。');
  add('beacon','守夜灯','营地',{wood:3,crystal:2,oil:1},'bench','一圈温暖的强光。隔开影兽，用灯油续燃。');
  add('coat','绒衬披风','穿戴',{fiber:5,rope:2,flower:2},'bench');
  add('pack','远行背包','穿戴',{rope:3,fiber:4,resin:1},'bench');
  add('slicker','油布斗篷','穿戴',{fiber:4,rope:1,resin:2},'bench');
  add('boots','山行靴','穿戴',{rope:2,resin:2,stone:2},'bench');
  add('roast','烤银鳟','烹饪',{fish:1},'fire','饱食 +39，体温 +18，心神 +4。');
  add('tea','月白花茶','烹饪',{flower:2},'pot','心神 +38，体温 +23，生命 +5。');
  add('soup','松林浓汤','烹饪',{carrot:1,mushroom:1},'pot','饱食 +64，体温 +41，心神 +12，生命 +7。');
  add('saltfish','盐焗银鳟','烹饪',{fish:1,salt:1},'fire','饱食 +48，体温 +26，生命 +8。保存 5 天。');
  add('jam','蜜渍山莓','烹饪',{berry:2,honey:1},'pot','饱食 +41，生命 +12，心神 +25。保存 6 天。');
  add('plank','木板','随身',{wood:2},'bench','锯开的木板可以搭盖小屋与各类工坊。',3);
  add('ingot','铁锭','随身',{ore:2,coal:1},'smelter');
  add('cloth','棉布','随身',{cotton:2},'loom','把棉絮织成耐用的布匹。',2);
  add('kit','急救包','随身',{cloth:1,frostflower:1,flower:1});
  add('goggles','琥珀风镜','穿戴',{amber:2,cloth:1,rope:1},'bench');
  add('loaf','麦香面包','烹饪',{wheat:2},'fire','火上烘烤，一次产出两个面包。',2);
  add('tonic','回春露','烹饪',{frostflower:1,water:1},'pot');
  add('pie','云桃派','烹饪',{peach:2,wheat:2,honey:1},'pot','云桃、蜂蜜与小麦，烤出两份香甜点心。',2);
  add('stew','守夜炖菜','烹饪',{water:1,mushroom:2,carrot:1,fish:1},'pot');
  add('floor','木地板','家园',{wood:1},'','拼接成路面，走在上面加速 35%。能铺在建筑下面。');
  add('fence','木围栏','家园',{wood:1},'','连续搭建并旋转，挡住野猪。影兽靠近时会啃咬围栏。');
  add('gate','院门','家园',{wood:2,fiber:1},'','和围栏拼在一起。互动开关，关上能阻拦入侵。');
  add('flag','守夜营旗','家园',{wood:2,fiber:2},'','在附近点起篝火，召集队友守住三波影兽。平时能在地图上辨认营地。');
  add('well','水井','家园',{stone:4,wood:2,rope:1},'','每 30 秒蓄 1 瓶水，最多 4 瓶。自动浇灌 36 米内的菜畦，使它们生长加快。');
  add('hutch','兔舍','家园',{wood:3,fiber:2,carrot:1},'','喂小麦或胡萝卜后，75 秒产出绒棉和腐殖土。');
  add('apiary','蜂箱','家园',{wood:3,flower:2,fiber:1},'','每 100 秒酿出一份蜂蜜。下雨时暂停，小屋旁速度翻倍。');
  add('loom','织机','家园',{plank:2,rope:1},'bench','把风铃原的绒棉织成棉布。');
  add('cabin','林间小屋','家园',{plank:4,cloth:2,stone:3},'bench','挡风遮雨、持续取暖。进屋休息能恢复体力，也能设为联机归宿。');
  add('smelter','熔炉','家园',{basalt:2,stone:3,wood:1},'bench','烧制铁锭，在附近能持续取暖。');
  add('tower','守夜哨塔','家园',{plank:3,ingot:1,amber:1},'bench','影兽靠近时自动发出驱雾波。可响六次，用松脂补充。');
  add('recall','归航坠','随身',{shard:1,rope:1});
  add('starpie','星果派','烹饪',{starfruit:1,berry:2,wheat:1},'pot','烘烤出两份星果派。恢复生命、饱食、体温和心神。',2);
  add('starling','星萤伙伴','穿戴',{starfruit:2,shard:1,glimmer:2},'bench');
  add('icebox','星霜冰柜','家园',{shard:2,ingot:1,plank:2},'bench','储存 75 负重的食物和材料，食物在这里能保存十倍时间。');
  add('startree','星灯树','家园',{shard:3,amber:1,plank:2},'bench','照亮 26 米内的营地，树下持续恢复生命与心神。星灯能在夜里驱散普通影兽。');
  add('kitchen','海港厨房','家园',{wood:4,stone:3,rope:1},'','烹制两碗滨海杂烩，也能代替炖锅使用。');
  add('depot','大仓库','家园',{plank:3,stone:3,rope:1},'bench','可储存 180 负重的食物与建材。');
  add('conservatory','四季暖棚','家园',{wood:4,sap:1,crystal:1},'','用水和菜种培育三种作物。附近菜畦免受虫灾。');
  add('paddock','牧场','家园',{wood:3,fiber:2},'','照料红狐、猎犬、牦牛。两只同类可以繁育。');
  add('lighthouse','导航灯塔','家园',{stone:5,wood:3,pearl:1},'','随地登船的港口，点亮信号灯能修复船身、减轻触腕伤害并防雷。');
  add('archway','日轮牌楼','家园',{abyss:1,iceheart:1,plank:3},'','渊海征服者的纪念建筑。附近伙伴持续恢复生命与心神。');
  add('chowder','滨海杂烩','烹饪',{fish:1,salt:1,water:1},'kitchen','港口的大锅能一次炖好两碗。',2);
  add('lanternbrew','长明灯油','随身',{resin:1,flower:1});
  add('salve','复苏膏','随身',{flower:1,sap:1});
  add('starvial','凝星露','随身',{iceheart:1,water:1});
  add('windcake','风羽饼','随身',{wheat:1,berry:1});
  const harvest={
    wheat:['割麦穗',{wheat:3,fiber:1},.75,1.2],
    frostflower:['采霜花',{frostflower:2},1.16,1.5],
    peachtree:['摘云桃',{peach:4,flower:1},1.15,1.8],
    basalt:['采烬石',{basalt:3,stone:2},1.88,2,'pick'],
    cinder:['锯焦木',{wood:4,coal:3},1.92,2,'saw'],
    cotton:['摘绒棉',{cotton:3},.72,1.6],
    ore:['采黑铁矿',{ore:4},1.72,2,'pick'],
    amber:['拾树珀',{amber:2,resin:1},1.22,2],
    saltpan:['拾海盐',{salt:2},.85,1.2],
    hive:['取蜂蜜',{honey:2},1.45,2.2],
    hollow:['寻林下菌',{mushroom:1,glimmer:1},1.28,2],
    wreck:['搜寻残骸',{rope:2,wood:2,resin:1},1.65,3],
    grass:['割干草',{fiber:3},.64,1.4],
    reeds:['采芦苇',{fiber:4},.85,1.55],
    drift:['拾取枯枝',{wood:3},.65,2],
    loose:['捡燧石',{stone:2},.59,2.45],
    bramble:['摘山莓',{berry:3},.8,2.5],
    cap:['采松林菇',{mushroom:2},.7,2.4],
    herb:['摘月白花',{flower:2},.6,1.6],
    root:['拔胡萝卜',{carrot:2,seed:1},.74,2.8],
    glowcap:['采夜光菇',{glimmer:2},1.1,2.5],
    pine:['锯松木',{wood:5,resin:2},2.4,4,'saw'],
    fir:['锯冷杉',{wood:4,resin:2},2.2,4,'saw'],
    spruce:['锯云杉',{wood:3,resin:1},1.8,3,'saw'],
    snag:['锯枯树',{wood:5},1.4,4.8,'saw'],
    birch:['锯白桦',{wood:4,fiber:2},2.15,4,'saw'],
    maple:['锯枫木',{wood:6,resin:1},2.45,5,'saw'],
    boulder:['采石',{stone:5},1.85,3.5,'pick'],
    outcrop:['开采雾晶',{crystal:3,stone:1},2.35,4,'pick'],
    shoal:['捞银鳟',{fish:2},.85,1,'net']
  };
  const siteNames={meteor:'坠星',starcrop:'灯星藤',mill:'风车磨坊',observatory:'观星台',glasshouse:'花房',kiln:'地火窑',boar:'獠牙野猪',cinder:'焦木',peachtree:'云桃树',crate:'遗珍箱',wreck:'沉船残骸',hive:'树桩蜂巢',saltpan:'海盐',hollow:'菌木',buoy:'潮位桩',tent:'守灯人帐篷',fire:'篝火',bench:'工作台',bell:'雾钟',pot:'炖锅',rack:'晾晒架',chest:'储物箱',
    bed:'菜畦',beacon:'守夜灯',arch:'霜石门',boat:'渡鸦的船',sign:'路牌',fox:'红狐',stag:'白鹿',hare:'野兔',shade:'蚀灯兽',parcel:'遗落物'};
  for(const recipe of recipes)if(recipe.group==='家园')siteNames[recipe.id]=recipe.title;
  const quest=[
    {id:'chime',name:'鹿角铃',zone:'orchard',when:'白昼',info:'往西北的铜叶谷，在天亮后找到白鹿。备好 2 枚山莓、2 根胡萝卜和 1 朵月白花。'},
    {id:'cog',name:'潮汐轮',zone:'cove',when:'退潮',info:'在晾晒架上晾干 2 条银鳟。退潮时去东南的潮骨湾，用鱼干和船上的渡鸦换取潮汐轮。每天 05–11 时与 17–23 时退潮。'},
    {id:'lens',name:'极光镜',zone:'ridge',when:'夜间',info:'采 2 朵夜光菇，带地质锤去北方霜石岭开采 3 块雾晶。19 时至次日 5 时，点亮提灯，在霜石门前研磨镜片。另需 15 点灯火。'}
  ];
  const itemName=k=>items[k]?.name||charms[k]?.name||gear[k]?.[0]||siteNames[k]||k;
  const effectText=k=>Object.entries(items[k]?.effects||{}).map(([v,n])=>labels[v]+(n>0?' +':' ')+n).join('  ');
  const costText=cost=>Object.entries(cost).map(([id,q])=>itemName(id)+' ×'+q).join('、');
  Object.assign(Fog,{hour,day,items,labels,gear,charms,recipes,harvest,stations,siteNames,quest,itemName,effectText,costText});
})();
