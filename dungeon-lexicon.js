/* Word Relic — the words that become spells.
 *
 * Level 1 words are three or four letters, level 2 five or six, level 3 seven to nine, level 4 ten and up.
 * Collected cards join the pool of their own length, so a card you own turns up on the battlefield.
 * `deal()` hands out words so that no two targets in sight start with the same letter: one key press is
 * always enough to choose who to aim at.
 */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DungeonLexicon = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const RAW = [
    // 1 — three or four letters
    `aim 瞄準,air 空氣,arm 手臂,ash 灰燼,axe 斧頭,back 背後,band 帶子,bark 樹皮,beam 光束,bell 鐘,bend 彎曲,bite 咬,blow 吹,boat 小船,bold 大膽的,bone 骨頭,book 書,born 誕生的,bow 弓,burn 燃燒,
     cage 籠子,calm 平靜,camp 營地,cape 披風,cast 施放,cave 洞穴,clap 拍手,claw 爪,clay 黏土,clue 線索,coal 煤炭,coat 外套,code 密碼,cold 寒冷,core 核心,cost 代價,crow 烏鴉,cure 治癒,cut 切開,
     dark 黑暗,dash 衝刺,dawn 黎明,deep 深的,dew 露水,dig 挖掘,dive 俯衝,door 門,dove 鴿子,draw 拉,drop 落下,drum 鼓,dusk 黃昏,dust 塵埃,
     earn 賺得,east 東方,echo 回聲,edge 邊緣,exit 出口,eye 眼睛,face 臉,fade 褪色,fall 落下,fang 尖牙,fast 快速,fate 命運,fear 恐懼,fern 蕨類,fire 火,fish 魚,flag 旗幟,flow 流動,fog 霧,fold 摺疊,fox 狐狸,free 自由,frog 青蛙,
     gale 強風,gate 大門,gaze 凝視,gem 寶石,gift 禮物,glow 發光,goal 目標,gold 黃金,grab 抓住,grim 陰森的,grow 生長,gulf 海灣,hail 冰雹,hand 手,hate 憎恨,haze 薄霧,heal 治癒,heat 熱,herb 藥草,hero 英雄,hide 躲藏,hill 山丘,hook 鉤子,hope 希望,horn 角,howl 嚎叫,hunt 狩獵,
     ice 冰,idea 想法,idle 閒置的,inch 英寸,ink 墨水,iron 鐵,item 物品,ivy 常春藤,jade 翡翠,jar 罐子,jaw 下巴,join 加入,joke 笑話,joy 喜悅,jump 跳躍,keen 敏銳的,keep 保留,key 鑰匙,kick 踢,kind 仁慈的,king 國王,kiss 吻,kite 風箏,knot 結,
     lake 湖,lamp 燈,land 陸地,lane 小路,lava 熔岩,lead 帶領,leaf 葉子,leap 跳躍,lens 鏡片,life 生命,lift 舉起,lily 百合,link 連結,lion 獅子,lock 鎖,loom 逼近,lost 迷失的,loud 大聲的,luck 運氣,lure 引誘,lynx 山貓,
     mark 記號,mask 面具,maze 迷宮,melt 融化,mend 修補,mind 心智,mint 薄荷,mist 霧,moon 月亮,moss 苔蘚,moth 飛蛾,myth 神話,nail 釘子,name 名字,near 接近,neck 脖子,nest 巢,next 下一個,nine 九,noon 正午,note 筆記,numb 麻木的,
     oak 橡樹,oath 誓言,obey 服從,odd 古怪的,once 一次,only 唯一的,open 打開,orb 寶珠,oval 橢圓,oven 烤爐,owl 貓頭鷹,own 擁有,pack 背包,page 書頁,pain 疼痛,palm 手掌,past 過去,path 小徑,peak 山峰,pine 松樹,plan 計畫,play 遊玩,poem 詩,pond 池塘,pour 傾倒,pray 祈禱,pull 拉,pure 純粹的,push 推,
     quit 放棄,quiz 測驗,rage 憤怒,rain 雨,rare 稀有的,read 閱讀,reed 蘆葦,rest 休息,ride 騎乘,ring 戒指,rise 升起,risk 風險,road 道路,roar 咆哮,robe 長袍,rock 岩石,root 根,rope 繩子,rose 玫瑰,ruby 紅寶石,ruin 廢墟,rule 規則,rush 衝,rust 鏽,
     sage 賢者,sail 航行,salt 鹽,sand 沙,scar 傷疤,seal 封印,seed 種子,seek 尋找,self 自我,ship 船,silk 絲綢,sing 唱歌,sink 下沉,skin 皮膚,sky 天空,slow 緩慢,snow 雪,soft 柔軟的,soil 土壤,song 歌,soul 靈魂,spin 旋轉,star 星星,stem 莖,step 步伐,stop 停止,swan 天鵝,sway 搖擺,swim 游泳,
     tail 尾巴,tale 故事,tame 馴服,tear 眼淚,tide 潮汐,tile 磁磚,time 時間,toad 蟾蜍,toll 鐘聲,tomb 墳墓,torn 撕裂的,town 城鎮,trap 陷阱,tree 樹,trim 修剪,true 真實的,turn 轉動,twin 雙胞胎,ugly 醜陋的,undo 復原,unit 單位,upon 在…之上,urge 催促,urn 甕,
     vary 變化,vase 花瓶,vast 巨大的,veil 面紗,vein 血管,verb 動詞,vest 背心,view 視野,vine 藤蔓,void 虛空,vote 投票,vow 誓約,wake 醒來,walk 走路,wall 牆,wand 魔杖,ward 守護,warm 溫暖,wave 波浪,wax 蠟,weak 虛弱的,web 網,well 井,wick 燈芯,wide 寬廣的,wild 野生的,wind 風,wing 翅膀,wish 願望,wolf 狼,wood 木頭,word 字,worm 蟲,
     yard 院子,yarn 紗線,yawn 打哈欠,yell 大喊,yoga 瑜伽,yolk 蛋黃,young 年輕的,zero 零,zone 區域,zoom 拉近`,
    // 2 — five or six letters
    `abyss 深淵,action 行動,agree 同意,alive 活著的,amber 琥珀,anchor 船錨,angel 天使,anger 憤怒,answer 回答,arrow 箭,attack 攻擊,autumn 秋天,awake 清醒的,badge 徽章,beacon 燈塔,beast 野獸,begin 開始,blade 刀刃,blaze 烈焰,bless 祝福,blind 盲目的,bloom 綻放,border 邊界,branch 樹枝,brave 勇敢的,breeze 微風,bridge 橋,bright 明亮的,broken 破碎的,bronze 青銅,bubble 泡泡,
     candle 蠟燭,castle 城堡,chain 鎖鏈,change 改變,chase 追逐,choice 選擇,cloud 雲,coral 珊瑚,courage 勇氣,cradle 搖籃,create 創造,crisis 危機,crown 王冠,crystal 水晶,curse 詛咒,dagger 匕首,danger 危險,debate 辯論,decide 決定,defend 防禦,desert 沙漠,desire 渴望,divide 分割,dragon 龍,dream 夢,drift 漂流,
     eagle 老鷹,early 早的,earth 大地,effort 努力,eight 八,elder 長者,empire 帝國,empty 空的,energy 能量,enter 進入,escape 逃脫,evolve 進化,fabric 布料,fable 寓言,faith 信念,famous 有名的,feast 盛宴,feather 羽毛,fierce 兇猛的,finish 完成,flame 火焰,float 漂浮,flood 洪水,floral 花卉的,flower 花,focus 專注,forest 森林,forget 忘記,fossil 化石,fragile 易碎的,frost 冰霜,frozen 結冰的,future 未來,
     galaxy 銀河,garden 花園,gather 聚集,gentle 溫柔的,ghost 幽靈,giant 巨人,glide 滑翔,globe 地球儀,glory 榮耀,golden 金色的,grace 優雅,grand 宏偉的,grave 墳墓,gravel 碎石,guard 守衛,guest 客人,guide 引導,habit 習慣,hammer 鎚子,happy 快樂的,harbor 港口,harvest 收成,haunt 縈繞,heart 心,heaven 天堂,hidden 隱藏的,hollow 空洞的,honest 誠實的,honor 榮譽,hunger 飢餓,hunter 獵人,
     ideal 理想的,ignite 點燃,image 影像,impact 衝擊,indigo 靛藍,inject 注入,injure 傷害,insect 昆蟲,insert 插入,inside 裡面,invite 邀請,island 島嶼,ivory 象牙,jacket 夾克,jewel 珠寶,joint 關節,journal 日誌,journey 旅程,judge 法官,jungle 叢林,junior 資淺的,kettle 水壺,kidney 腎臟,kitten 小貓,kneel 跪下,knife 刀子,knight 騎士,knock 敲,
     ladder 梯子,lantern 燈籠,large 大的,laugh 笑,launch 發射,legend 傳說,lemon 檸檬,letter 信,light 光,liquid 液體,listen 聆聽,lively 活潑的,lonely 孤單的,lotus 蓮花,loyal 忠誠的,lucid 清晰的,lunar 月亮的,magic 魔法,magnet 磁鐵,marble 大理石,march 行進,master 大師,meadow 草地,medal 獎牌,melody 旋律,memory 記憶,merge 合併,metal 金屬,meteor 流星,middle 中間,mighty 強大的,minute 分鐘,mirror 鏡子,moment 片刻,mortal 凡人,mosaic 馬賽克,motion 動作,mystic 神祕的,
     narrow 狹窄的,nation 國家,nature 自然,nebula 星雲,needle 針,never 從不,night 夜晚,noble 高貴的,normal 正常的,notice 注意,novel 小說,number 數字,oasis 綠洲,object 物體,oblige 迫使,observe 觀察,occupy 占據,ocean 海洋,offer 提供,office 辦公室,onward 向前,option 選項,orange 橘子,orbit 軌道,orchid 蘭花,order 命令,origin 起源,
     paint 繪畫,palace 宮殿,paper 紙,parade 遊行,patrol 巡邏,pattern 圖案,peace 和平,pebble 小石子,petal 花瓣,phase 階段,piece 碎片,pierce 刺穿,pillar 柱子,planet 行星,plaza 廣場,poison 毒,portal 傳送門,potion 藥水,powder 粉末,power 力量,prayer 祈禱,prison 監獄,promise 約定,protect 保護,pulse 脈搏,puzzle 謎題,quake 震動,queen 女王,quest 任務,quick 快的,quiet 安靜的,quill 羽毛筆,quiver 顫抖,quote 引用,
     rabbit 兔子,radar 雷達,rapid 迅速的,raven 渡鴉,realm 領域,record 紀錄,refuse 拒絕,reign 統治,relic 遺物,remain 留下,rescue 救援,return 返回,reveal 揭露,rhythm 節奏,riddle 謎語,ripple 漣漪,ritual 儀式,river 河流,royal 皇家的,rumor 謠言,
     sacred 神聖的,saddle 馬鞍,safety 安全,scarf 圍巾,scroll 卷軸,season 季節,secret 祕密,shadow 影子,shield 盾牌,silent 沉默的,silver 銀,sketch 素描,smoke 煙,solar 太陽的,source 來源,spark 火花,spear 長矛,spell 咒語,spiral 螺旋,spirit 精神,spring 春天,statue 雕像,stone 石頭,storm 風暴,stream 溪流,string 弦,sudden 突然的,summon 召喚,sunset 日落,sword 劍,symbol 符號,
     talent 天賦,target 目標,temple 神殿,thirst 口渴,thorn 荊棘,threat 威脅,throne 王座,thunder 雷聲,ticket 票,timber 木材,tiger 老虎,torch 火把,tower 塔,trace 蹤跡,travel 旅行,trial 試煉,tribe 部落,trust 信任,tulip 鬱金香,tunnel 隧道,unfold 展開,union 聯盟,unique 獨特的,unlock 解鎖,urban 都市的,urgent 緊急的,useful 有用的,
     valley 山谷,vanish 消失,vapor 蒸氣,velvet 天鵝絨,venom 毒液,vessel 容器,victim 受害者,victory 勝利,violet 紫羅蘭,virtue 美德,vision 視力,visit 拜訪,vital 重要的,vivid 鮮明的,voice 聲音,volume 音量,voyage 航行,walnut 胡桃,wander 漫遊,warden 看守人,warrior 戰士,wealth 財富,weapon 武器,weave 編織,whale 鯨魚,wheel 輪子,whirl 旋轉,window 窗戶,winter 冬天,wisdom 智慧,wither 枯萎,wizard 巫師,wonder 驚奇,wound 傷口,wreath 花圈,
     yacht 遊艇,yellow 黃色,yield 屈服,youth 青春,zebra 斑馬,zenith 頂點,zipper 拉鍊`,
    // 3 — seven to nine letters
    `abandon 拋棄,absence 缺席,absolute 絕對的,ancestor 祖先,ancient 古老的,balance 平衡,barrier 屏障,beneath 在…之下,betrayal 背叛,blossom 花朵,boundary 界線,breathe 呼吸,brilliant 燦爛的,butterfly 蝴蝶,capture 捕捉,caravan 商隊,cathedral 大教堂,ceremony 典禮,champion 冠軍,chaotic 混亂的,charcoal 木炭,chronicle 編年史,conquer 征服,constant 不變的,cosmic 宇宙的,creature 生物,crescent 新月,
     darkness 黑暗,daybreak 破曉,delicate 精緻的,descend 下降,destiny 命運,discover 發現,distant 遙遠的,dominion 統治權,eclipse 蝕,elegant 優雅的,element 元素,embrace 擁抱,emotion 情緒,endless 無盡的,enhance 增強,eternal 永恆的,evening 傍晚,explode 爆炸,explore 探索,extinct 滅絕的,fantasy 幻想,festival 節慶,firefly 螢火蟲,flourish 繁盛,fortress 堡壘,fortune 財富,fragment 碎片,freedom 自由,frontier 邊境,furnace 熔爐,
     genuine 真正的,glacier 冰河,glimpse 一瞥,glorious 榮耀的,gradual 逐漸的,grateful 感激的,guardian 守護者,harmony 和諧,heritage 遺產,hesitate 猶豫,highland 高地,horizon 地平線,hurricane 颶風,illusion 幻象,imagine 想像,immense 巨大的,impulse 衝動,infinite 無限的,innocent 無辜的,inspire 啟發,instinct 本能,intense 強烈的,journalist 記者,jubilant 歡騰的,judgment 判斷,justify 證明正當,keyboard 鍵盤,kindness 善良,kingdom 王國,knowledge 知識,
     landscape 風景,language 語言,lavender 薰衣草,leopard 豹,liberty 自由,lightning 閃電,limitless 無限的,luminous 發光的,magnetic 有磁性的,majestic 雄偉的,meadowlark 草地鷚,meditate 冥想,midnight 午夜,miracle 奇蹟,mission 使命,momentum 動能,monument 紀念碑,moonlight 月光,mountain 山,mystery 謎,narrative 敘事,navigate 導航,neutral 中立的,nightfall 日暮,nocturnal 夜行的,notebook 筆記本,nourish 滋養,obscure 模糊的,obsidian 黑曜石,obstacle 障礙,offering 供品,organize 組織,orchestra 管弦樂團,overcome 克服,
     paradise 樂園,parallel 平行的,passage 通道,patience 耐心,penalty 懲罰,pendant 墜飾,perfect 完美的,phantom 幻影,pilgrim 朝聖者,platinum 白金,populate 居住於,porcelain 瓷器,powerful 強大的,precious 珍貴的,predator 掠食者,prophecy 預言,purpose 目的,quantity 數量,quarrel 爭吵,question 問題,rainbow 彩虹,rebuild 重建,recover 恢復,redeem 贖回,reflect 反射,release 釋放,remedy 補救,remember 記得,requiem 安魂曲,resolve 決心,resonance 共鳴,restore 修復,reunion 重聚,revenge 復仇,royalty 皇室,
     sanctuary 避難所,sapphire 藍寶石,scatter 散開,serenade 小夜曲,shelter 庇護,silence 寂靜,skeleton 骷髏,solitude 孤獨,sorcerer 術士,spectrum 光譜,splendid 壯麗的,starlight 星光,stranger 陌生人,strength 力量,struggle 掙扎,sunlight 陽光,surrender 投降,survive 存活,telescope 望遠鏡,temporary 暫時的,territory 領土,thunderous 雷鳴般的,together 一起,tornado 龍捲風,tranquil 寧靜的,treasure 寶藏,triumph 勝利,twilight 暮光,umbrella 雨傘,unbroken 未中斷的,universe 宇宙,unknown 未知的,upheaval 劇變,utopia 烏托邦,
     vagrant 流浪的,valiant 英勇的,vampire 吸血鬼,velocity 速度,venture 冒險,vibrant 充滿活力的,villain 反派,vineyard 葡萄園,volcano 火山,voyager 航行者,waterfall 瀑布,whisper 低語,wildfire 野火,windmill 風車,withdraw 撤退,witness 目擊者,yearning 渴望,yesterday 昨天,youthful 年輕的,zealous 熱忱的,zeppelin 飛船`,
    // 4 — ten letters and up
    `acceptance 接受,annihilate 殲滅,atmosphere 大氣,background 背景,boundless 無邊的,catastrophe 大災難,civilization 文明,commitment 承諾,compassion 憐憫,conscience 良心,consequence 後果,constellation 星座,darkening 變暗的,declaration 宣言,destination 目的地,determination 決心,disappearance 消失,earthquake 地震,enchantment 魔法,encyclopedia 百科全書,everlasting 永恆的,exploration 探索,extraordinary 非凡的,forgiveness 原諒,foundation 基礎,friendship 友誼,generation 世代,gratitude 感激,gravitational 重力的,hallucinate 產生幻覺,honorable 可敬的,illuminate 照亮,imagination 想像力,immortality 不朽,incarnation 化身,independence 獨立,inheritance 繼承,inscription 銘文,intelligence 智慧,irresistible 無法抗拒的,judgement 審判,kaleidoscope 萬花筒,labyrinthine 迷宮般的,laboratory 實驗室,lighthouse 燈塔,magnificent 壯麗的,manuscript 手稿,masterpiece 傑作,metamorphosis 蛻變,mysterious 神祕的,navigation 航行,nightmares 惡夢,nevertheless 然而,obligation 義務,observatory 天文台,overwhelming 壓倒性的,perseverance 毅力,philosopher 哲學家,possibility 可能性,protection 保護,questionable 可疑的,quintessence 精髓,reconcile 和解,reflection 倒影,renaissance 文藝復興,resurrection 復活,revelation 啟示,revolution 革命,sovereignty 主權,supernatural 超自然的,temperature 溫度,thunderstorm 雷雨,transcendent 超凡的,transformation 轉變,turbulence 亂流,underground 地下的,understanding 理解,unforgettable 難忘的,vocabulary 字彙,vulnerable 脆弱的,wilderness 荒野,wonderland 仙境,yesteryears 往昔,zoological 動物學的`
  ];
  const levelOf = word => (word.length <= 4 ? 0 : word.length <= 6 ? 1 : word.length <= 9 ? 2 : 3);
  const LEVELS = [[], [], [], []];
  for (const item of RAW.join(',').split(',')) {
    const s = item.trim(), i = s.indexOf(' '), word = s.slice(0, i); if (i < 1 || !/^[a-z]+$/.test(word)) continue;
    LEVELS[levelOf(word)].push({ word, zh: s.slice(i + 1).trim() });
  }

  /** Pools for one expedition: the built-in words plus every single-word card. */
  function pools(cards) {
    const out = LEVELS.map(list => list.slice()), seen = new Set(LEVELS.flat().map(w => w.word));
    for (const c of cards || (root && root.ENROOT_CARDS) || []) {
      const word = c && String(c.word || '').toLowerCase(); if (!/^[a-z]{3,14}$/.test(word)) continue;
      const entry = { word, zh: c.zh || '', card: true, root: c.root || '' };
      if (seen.has(word)) { const list = out[levelOf(word)], i = list.findIndex(w => w.word === word); if (i >= 0) list[i] = entry; } else { seen.add(word); out[levelOf(word)].push(entry); }
    }
    return out;
  }

  /**
   * Picks a word for a new target.
   * options: level (0-3), taken (Set of first letters in use), avoid (Set of letters bound to movement keys),
   *          recent (array of words used lately, newest last), random (() => 0..1)
   */
  function deal(pool, options) {
    const o = options || {}, random = o.random || Math.random, taken = o.taken || new Set(), avoid = o.avoid || new Set(), recent = new Set(o.recent || []);
    let level = Math.max(0, Math.min(3, Math.round(o.level || 0)));
    for (let pass = 0; pass < 5; pass++) {
      const list = pool[level], start = Math.floor(random() * list.length);
      for (let i = 0; i < list.length; i++) {
        // A co-prime stride visits the whole list once in a scattered order.
        const w = list[(start + i * 37) % list.length], k = w.word[0];
        if (pass < 4 && (taken.has(k) || recent.has(w.word))) continue;
        if (pass < 3 && avoid.has(k)) continue;
        return w;
      }
      if (pass === 0) level = Math.min(3, level + 1); else if (pass === 1) level = Math.max(0, level - 2);
    }
    return pool[0][0];
  }

  /** True when every key that fits next still leaves a way to finish: "ey|e" would strand a player who starts "eye" with "e". */
  function solvable(word, parts) {
    const list = [...new Set(parts)], seen = new Set(), queue = [word];
    while (queue.length) { const rest = queue.pop(); if (!rest || seen.has(rest)) continue; seen.add(rest); const next = list.filter(p => rest.startsWith(p)); if (!next.length) return false; for (const p of next) queue.push(rest.slice(p.length)); }
    return true;
  }
  const splits = new Map();
  /** Splits a word into at most four touch keys, as even as it can while never leading to a dead end. */
  function chunks(word) {
    const s = String(word || '').toLowerCase(), n = s.length; if (!n) return []; if (splits.has(s)) return splits.get(s).slice();
    const parts = n <= 3 ? Math.min(n, 2) : n <= 6 ? 3 : 4, cut = sizes => { let at = 0; return sizes.map(z => s.slice(at, at += z)); }, even = []; let left = n;
    for (let i = 0; i < parts; i++) { const size = Math.ceil(left / (parts - i)); even.push(size); left -= size; }
    let out = cut(even);
    if (!solvable(s, out)) {
      const top = even[0] + 1, all = []; (function grow(list, rest) { if (list.length === parts - 1) { if (rest >= 1 && rest <= top) all.push([...list, rest]); return; } for (let z = 1; z <= Math.min(top, rest - 1); z++) grow([...list, z], rest - z); })([], n);
      const cost = z => z.reduce((t, v, i) => t + (v - n / parts) ** 2 * 4 + Math.abs(v - even[i]), 0); all.sort((x, y) => cost(x) - cost(y)); const good = all.find(z => solvable(s, cut(z))); if (good) out = cut(good);
    }
    splits.set(s, out); return out.slice();
  }
  /** Same keys in a scrambled but stable order; repeated pieces share one key. */
  function keys(word) {
    const list = [...new Set(chunks(word))]; if (list.length < 2) return list;
    let h = 7; for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const turn = 1 + h % (list.length - 1), mixed = list.slice(turn).concat(list.slice(0, turn));
    if (h & 8 && mixed.length > 2) mixed.reverse();
    return mixed[0] === list[0] ? mixed.slice(1).concat(mixed[0]) : mixed;
  }
  return { LEVELS, levelOf, pools, deal, chunks, keys, solvable };
});
