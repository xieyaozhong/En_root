(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const Story = window.DungeonStory;
  const Engine = window.DungeonEngine, Storage = window.DungeonStorage, Arena = window.DungeonArena, Explore = window.DungeonExplore, Chant = window.DungeonChant;
  const cards = window.ENROOT_CARDS || [];
  const renderer = new window.DungeonArenaRenderer($('arena'));
  const soundtrack = new window.DungeonAudio();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touchMedia = matchMedia('(max-width: 780px), (pointer: coarse)');
  let touchLayout = touchMedia.matches, touchSpell = null, touchMissUntil = 0, touchLettersKey = '', touchButtonsKey = '';
  document.body.classList.toggle('touch-layout',touchLayout);
  const names = Engine.REGIONS.map(region=>region.name);
  const bosses = ['棘冠典獄長', '鏡月女巫', '失名之王', '忘誓星龍'];
  const formations = {balanced:'混合編隊',pack:'獵群包抄',crossfire:'交叉火力',rush:'突擊編隊'};
  function guardianName(region) {
    if(run)return Engine.BOSSES?.[Engine.getBossId?.(run,region)]?.name || bosses[region];
    return (Engine.BOSS_POOLS?.[region] || []).map(id=>Engine.BOSSES[id].name).join('／') || bosses[region];
  }
  const sceneLines={route:'命運的岔路，在你眼前展開。',reward:'那些微光，是留給旅人的禮物。',camp:'在火焰熄滅以前，歇息片刻。',shop:'走近商人交談，或前往出口繼續。',npc:'善意與挑戰，都從一句話開始。',event:'每一道星痕，都藏著一份抉擇。',won:'文字的力量，讓世界再次甦醒。',lost:'下一次，你會帶著更多知識回來。'};
  // Phones have no room for the card beside the stage, so the stage itself says what the hero is standing next to.
  function sceneCaption(target) {
    if(!touchLayout || !target)return sceneLines[run.status] || '';
    return [target.description,['battle','elite'].includes(target.routeType)?floorBrief()?.short:''].filter(Boolean).join('　');
  }
  function sceneGuide() {
    if(run.status==='event'){const scene=Engine.getEncounterEvent(run);return [scene?.name || '星痕奇遇',scene?.description || '走近一個標記作出選擇，也可以從出口離開。'];}
    return {route:['選一扇門，走向下一段旅程',touchLayout?'走近傳送門，點「互動」進入。':'走近傳送門，按 E 或 Enter 進入。'],shop:['商人正在攤位等你','走近商人交談、購物或輸入挑戰文字；走到出口繼續。'],npc:['路上遇見了一位旅人',(touchLayout?'走近對方，點「互動」交談。':'走近對方按 E 交談。')+'接受幫助，或用指定文字發起挑戰。'],reward:['戰利品就在眼前',(touchLayout?'走近一座祭壇，點「互動」領取；':'走近一座祭壇，按 E 領取；')+'每次只能選一項。'],camp:['星燈照亮了營地','走近營火休息、木偶磨練，或花費 35 金幣淨化一件詛咒；只能選一項。']}[run.status] || ['',''];
  }
  let dockGuideKey='';
  // The dock's free corner between fights: what the hero is standing next to, or what to do here.
  function paintDockGuide(target) {
    const plan=target && ['battle','elite'].includes(target.routeType)?floorBrief():null,[title,detail]=sceneGuide();
    const parts=target?[target.name,target.description,plan?.short]:[title,detail,''],key=parts.join('|'),hint=$('touchChantHint');
    if(dockGuideKey===key && hint.querySelector('b'))return;
    dockGuideKey=key;hint.innerHTML=`<b>${esc(parts[0])}</b><span>${esc(parts[1])}</span>${parts[2]?`<small>${esc(parts[2])}</small>`:''}`;
  }
  function floorBrief() {
    if(!run || run.bondQuest?.active)return null;
    if(run.status==='combat' && run.enemy?.kind==='boss')return null;
    if(run.status==='route' && !(run.routes || []).some(route=>['battle','elite'].includes(route.type)))return null;
    const plan=Engine.getFloorPlan?.(run),room=Arena.ROOMS.find(room=>room.id===plan?.roomId);
    if(!plan || !room)return null;
    const omen=Engine.OMENS?.[plan.omen],formation=formations[plan.formation] || formations.balanced;
    return {room,omen,formation,short:[room.name,formation,omen?.name].filter(Boolean).join(' · '),
      detail:room.description+' '+formation+'。'+(omen?.description || '')};
  }
  function expeditionNotes() {
    if(!run)return '';
    const plan=floorBrief(),combat=run.status==='combat',boss=combat && run.enemy?.kind==='boss';
    const detail=boss?run.enemy.description:combat?run.arena?.room?.description:run.status==='event'?Engine.getEncounterEvent(run)?.description:run.status==='route'?plan?.detail:'';
    const guardian=Engine.getBossId?.(run,run.region);
    return `<div class="expedition-notes">${guardian?face(guardian,'float'):''}<b>本區封印 · ${esc(guardianName(run.region))}</b>${detail?`<p>${esc(detail)}</p>`:''}${plan && (run.status==='route' || (combat && !boss))?`<small>${esc(plan.short)}</small>`:''}<p class="bond-save-note">${run.randomWorldVersion===1?'本次地形與首領已記入旅圖，接續冒險會沿用相同配置。':'這份冒險沿用出發時的配置；新遠征會隨機產生地形與首領。'}</p></div>`;
  }
  const spellTypes = {attack:'攻擊咒', heal:'治癒咒', shield:'護盾咒', signature:'卡片奧義'};
  const icon = name => window.DungeonIcons?.icon(name) || '';
  const itemIcons = {potion:'potion',bomb:'bomb',hourglass:'hourglass',barrier:'shield',focus:'ink',spellbreaker:'hex'};
  const npcIcons = {merchant:'shop',healer:'heal',smith:'attack',cartographer:'route',ferryman:'camp',lantern:'companion',echo:'spell',sentinel:'shield',lumina:'signature'};
  function spellIcon(spell) {
    if(spell.type==='interrupt')return 'shield';
    if(['heal','shield','signature'].includes(spell.type))return spell.type;
    const word=String(spell.word || '').toLowerCase();
    return /^(fire|spark|flame|blaze)$/.test(word)?'fire':/^(frost|ice|freeze|snow)$/.test(word)?'ice':
      /^(storm|thunder|lightning|bolt)$/.test(word)?'lightning':/^(wind|gust|gale|air)$/.test(word)?'wind':'attack';
  }
  function iconLabel(id, name, label) {
    const element=$(id), key=name+':'+label;
    if(!element || element.dataset.iconLabel===key)return;
    element.dataset.iconLabel=key;
    element.innerHTML=icon(name)+'<span>'+esc(label)+'</span>';
  }
  function textIfChanged(id, value) {
    const element=$(id), text=String(value);
    if(element.textContent!==text)element.textContent=text;
  }
  document.querySelectorAll('[data-ui-icon]').forEach(element=>{element.innerHTML=icon(element.dataset.uiIcon);});
  function loadAudioPreferences() {
    try {
      const value=JSON.parse(localStorage.getItem('enroot_dungeon_audio_v2') || '{}');
      return {enabled:value?.enabled!==false,music:value?.music!==false,haptics:value?.haptics!==false,volume:Number.isFinite(value?.volume)?Math.max(0,Math.min(1,value.volume)):.45};
    }catch(_){return {enabled:true,music:true,haptics:true,volume:.45};}
  }
  const audioPreferences=loadAudioPreferences();
  iconLabel('chantButton','spell','Enter · 詠唱');
  let run = null, receipt = null, saved = null, selectedWord = '', paused = false, busy = false, finished = false;
  let lastTime = 0, lastPaint = 0, saveClock = 0, audioEnabled = audioPreferences.enabled, musicEnabled=audioPreferences.music, sessionHeld = false, persistenceBroken = false;
  let logSignature = '', sidebarSignature = '', actionSignature = '', settlementPromise = null, releaseSession = null;
  let chanting = false, dashQueued = false, chosenDifficulty = 'standard', lastHeartbeatAt = 0;
  let hapticsEnabled=audioPreferences.haptics,feedbackArena=null,feedbackHit=0,feedbackCast=0,lastVibration=0;
  let immersive=false, immersiveTouch=false, screenBusy=false, nativeScreen=false, orientationLocked=false, screenEpoch=0, autoScreenOptOut=false;
  const heldKeys = new Set(), keyTimes = new Map(), tapPulses = new Map();
  let joystick=null, previousTyped='', qtePulseUntil=0, castFeedbackUntil=0;
  let partySignature='', presentationRun=null, presentedCombat='', presentedPhase=0, presentedStatus='', lastEchoEffect='';
  let chantTargetKey='', chantTargetRun=null, duelTrackKey='', cueArena=null, cueId='';
  let chantTargetArena=null, chantTargetEncounter=null, chantTargetSpell=null, suspendedChantDraft=null, duelCounter=null;
  let disruptArea=null, disruptSeen=0, disruptVisual='', inventoryResume=false;
  const directionKeys = {KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
  const difficultyNames = {story:'故事',standard:'標準',veteran:'試煉'};
  const explorationStatuses = ['route','shop','npc','camp','reward','event'];
  const eventNotice=document.createElement('div');eventNotice.id='eventNotice';eventNotice.className='event-notice';eventNotice.hidden=true;
  eventNotice.innerHTML='<b></b><span></span>';$('arena').parentElement.appendChild(eventNotice);
  function navigable(){return run && (run.status==='combat' || explorationStatuses.includes(run.status));}
  function world(){return run?.status==='combat'?run.arena:run?.exploration;}
  function inConversation(){return explorationStatuses.includes(run?.status) && !!run?.exploration?.dialogId;}

  function hideGuardianHud(){for(const id of ['bossBanner','bossIdentityHint'])if($(id))$(id).hidden=true;}
  let noticeUntil=0;
  function notify(message, error) {
    $('feedback').textContent = message || ''; $('feedback').classList.toggle('error', !!error);
    noticeUntil=error?Infinity:performance.now()+4500;$('feedback').classList.remove('is-stale');
  }
  function tone(kind, options) {
    if(audioEnabled)soundtrack.sfx(kind==='attack'?'cast':kind==='signature'?'signature-cast':kind==='damage'?'hit':kind,options);
  }
  // Spatial cue for an arena actor: pan by screen position, soften by range.
  function actorCue(actor) {
    const player=run?.arena?.player;
    if(!actor || !player)return undefined;
    return {pan:Math.max(-.85,Math.min(.85,(actor.x-player.x)/420)),distance:Math.hypot(actor.x-player.x,actor.y-player.y)};
  }
  function saveAudioPreferences() {
    try {localStorage.setItem('enroot_dungeon_audio_v2',JSON.stringify({enabled:audioEnabled,music:musicEnabled,haptics:hapticsEnabled,volume:soundtrack.volume}));}catch(_){}
  }
  function impactFeedback() {
    const arena=run?.arena;
    if(arena!==feedbackArena){feedbackArena=arena;feedbackHit=arena?.hitSerial || 0;feedbackCast=arena?.castHitSerial || 0;return;}
    if(!arena)return;
    const hurt=(arena.hitSerial || 0)>feedbackHit,hit=(arena.castHitSerial || 0)>feedbackCast;
    feedbackHit=arena.hitSerial || 0;feedbackCast=arena.castHitSerial || 0;
    if(!hurt && !hit)return;
    renderer.burst(hurt?'damage':'impact');
    if(hurt){tone('hit');renderVitals();$('castFeedback').textContent=chanting?'受擊硬直 · 已輸入字母保留':'受擊硬直 · 正在恢復';castFeedbackUntil=performance.now()+520;}
    if(hapticsEnabled && !reducedMotion && navigator.vibrate && performance.now()-lastVibration>80){
      lastVibration=performance.now();try{navigator.vibrate(hurt?[25,25,35]:15);}catch(_){}
    }
  }
  function paintAudioStatus() {
    const status=soundtrack.getStatus(),pending=audioEnabled && !status.running,zero=soundtrack.volume===0;
    iconLabel('soundButton','music',!audioEnabled?'聲音：靜音':zero?'聲音：音量 0':pending?'點我啟用聲音':'聲音：開');
    iconLabel('immersiveSound','music',!audioEnabled?'靜音':zero?'音量 0':pending?'啟用聲音':'聲音');
    $('soundButton').setAttribute('aria-pressed',String(audioEnabled));
    $('immersiveSound').setAttribute('aria-pressed',String(audioEnabled));
    $('immersiveSound').setAttribute('aria-label',pending?'啟用聲音與音訊設定':'音效、配樂與音量設定');
    if($('audioState'))$('audioState').textContent=!status.supported?'此瀏覽器沒有音訊支援，請使用 Safari 或 Chrome 開啟。':!audioEnabled?'全部聲音已靜音。':zero?'遊戲音量為 0，請調高音量或點「恢復聲音」。':pending?'點「恢復聲音」啟動手機音訊。':status.paused?'聲音已準備好，返回遊戲後播放。':musicEnabled?'戰鬥音效與配樂已開啟。':'戰鬥音效已開啟，配樂關閉。';
    if($('audioMaster'))$('audioMaster').checked=audioEnabled;
    if($('audioMusic'))$('audioMusic').checked=musicEnabled;
    const track=soundtrack.getTrackInfo();
    $('trackCaption').textContent=!audioEnabled?'聲音已靜音 · 可在聲音設定重新開啟':zero?'音量為 0 · 可在聲音設定調整':pending?'聲音會在開始或接續冒險時啟用':musicEnabled?'♫ '+track.name:'戰鬥音效開啟 · 配樂關閉';
  }
  function unlockAudio() {
    if(!audioEnabled)return Promise.resolve(false);
    const status=soundtrack.getStatus();
    if(status.running && status.enabled)return Promise.resolve(true);
    return (status.enabled?soundtrack.resumeFromGesture():soundtrack.setEnabled(true)).then(ok=>{paintAudioStatus();return ok;});
  }
  function syncAudio() {
    const isBoss=run?.enemy?.kind==='boss' && run?.status==='combat';
    const alive=run?.arena?.enemies?.filter(enemy=>enemy.alive).length || 0;
    const intensity=run?.status!=='combat'?0:isBoss?(run.enemy.phase===2?1:.8):Math.min(.75,.3+alive*.12);
    soundtrack.setScene({region:run?.region || 0,combat:run?.status==='combat',boss:isBoss,bossId:isBoss?(run.enemy.npcId || run.enemy.id):null,phase:run?.enemy?.phase || 1,paused:paused || document.hidden,focus:chanting,intensity,npcId:inConversation()?run?.npc?.id:'',story:!!run?.bondQuest?.active,romance:!!run?.relationship?.dating});
    paintAudioStatus();
  }
  function presentation() {
    if(presentationRun!==run){presentationRun=run;presentedCombat='';presentedPhase=0;presentedStatus='';lastEchoEffect='';}
    if(!run)return;
    // Low-HP heartbeat, paired with the feel layer's vignette pulse.
    if(run.status==='combat' && !paused && run.player.hp>0){
      const ratio=run.player.hp/Math.max(1,run.player.maxHp),nowMs=performance.now();
      if(ratio<=0.3 && nowMs-lastHeartbeatAt>1050-ratio*450){lastHeartbeatAt=nowMs;tone('heartbeat',{progress:1-ratio/0.3});}
    }
    impactFeedback();
    const key=run.arena?.key || `${run.encounter}:${run.enemy?.id}`,isBoss=run.enemy?.kind==='boss';
    if(run.status==='combat'){
      const cue=run.arena?.cue;
      if(cueArena!==run.arena){cueArena=run.arena;cueId='';}
      if(cue && cueId!==cue.id){
        cueId=cue.id;tone(cue.kind,actorCue(run.enemy));
        if(cue.kind==='ritual-start')notify('首領正在編織強咒！按詠唱，連續完成三組封咒。');
        if(cue.kind==='ritual-fail'){notify('封咒逾時，強咒爆發！',true);$('castFeedback').textContent='封咒失敗 · 強咒爆發';castFeedbackUntil=performance.now()+1100;}
        if(cue.kind==='perfect-dodge'){$('castFeedback').textContent=run.enemy.counterReady?'✦ 精準閃避 · 連段未完':'✦ 精準閃避 · 抓住反擊時機';castFeedbackUntil=performance.now()+900;}
      }
      if(presentedCombat!==key){presentedCombat=key;presentedPhase=run.enemy.phase || 1;if(isBoss)tone('bossIntro');syncAudio();}
      else if(presentedPhase!==run.enemy.phase){presentedPhase=run.enemy.phase;if(isBoss)tone('bossPhase');syncAudio();}
      const echo=(run.arena?.effects || []).filter(f=>f.kind==='companion-cast' && (f.npcId==='echo' || f.role==='mimic')).at(-1);
      if(echo && lastEchoEffect!==key+echo.id){lastEchoEffect=key+echo.id;tone('echo');}
    }
    if(presentedStatus!==run.status){
      if(run.status==='lost')tone('playerDeath');
      else if(presentedStatus==='combat' && ['reward','won'].includes(run.status) && isBoss)tone('bossDeath');
      presentedStatus=run.status;
    }
  }
  let schoolSignature='';
  function renderSchools() {
    const bar=$('schoolBar'),arts=window.DungeonCombatArts;
    if(!bar || !arts)return;
    const visible=!!run && !['lost','won'].includes(run.status);
    bar.hidden=!visible;
    if(!visible){schoolSignature='';return;}
    const current=arts.get(run),signature=current.id;
    if(signature===schoolSignature)return;
    schoolSignature=signature;
    bar.innerHTML='<span class="school-title">戰鬥流派</span>'+
      arts.STYLES.map((style,i)=>'<button type="button" class="school-choice" data-school="'+esc(style.id)+'" aria-pressed="'+(current.id===style.id)+'" title="'+esc(style.detail)+'" style="--school-color:'+style.color+'"><span class="school-symbol">'+esc(style.icon)+'</span>'+esc(style.name)+'<small class="school-key">'+(i+1)+'</small></button>').join('')+
      '<span class="school-summary">'+esc(current.label)+' · '+esc(current.detail)+'</span>';
  }
  function selectSchool(id) {
    if(!run || paused || persistenceBroken || inConversation() || chanting)return;
    if(!window.DungeonCombatArts?.select(run,id))return;
    schoolSignature='';renderSchools();tone('cast');persist();
  }
  function paintPortraits(root) {
    (root || document).querySelectorAll('canvas[data-portrait]').forEach(canvas => {
      if(canvas.dataset.painted)return;canvas.dataset.painted='1';
      const ctx=canvas.getContext('2d'),id=canvas.dataset.portrait;if(!ctx)return;
      ctx.imageSmoothingEnabled=false;ctx.save();ctx.translate(canvas.width/2,canvas.height-3);ctx.scale(.4,.4);
      const pose={time:0,phase:0,moving:0,facingX:1,facingY:.25,mode:'idle',still:true};
      if(id==='lumina'||id==='player')window.DungeonCharacter?.draw(ctx,pose,id);
      else window.DungeonEnemyCharacter?.draw(ctx,pose,{id,npcId:id,sprite:id,kind:'npc'});
      ctx.restore();
    });
  }
  // Portraits come from the same models as the actors on the field; the painted canvas is only a fallback.
  function face(id,extra) {
    const style=window.DungeonModels?.portraitStyle?.(id);
    return style?'<span class="hd-face '+(extra||'')+'" style="'+esc(style)+'" aria-hidden="true"></span>':'';
  }
  function bust(id,name) {
    return window.DungeonModels?.hasPortrait?.(id)?'<img class="npc-bust hd-bust" src="assets/dungeon/models/bust-'+esc(id)+'.webp?v='+window.DungeonModels.data.v+'" alt="'+esc(name||'')+'" width="128" height="160" decoding="async" onerror="this.remove()">':'';
  }
  function portraitCanvas(id) { return face(id,'companion-portrait') || '<canvas class="companion-portrait" data-portrait="'+esc(id)+'" width="46" height="46" aria-hidden="true"></canvas>'; }
  function renderParty() {
    const companions=run?Engine.normalizeCompanions(run):[],fallen=run?.fallenCompanions || [];
    const key=JSON.stringify({party:companions.map(c=>[c.id,c.hp,c.maxHp,c.behavior,c.morale]),dead:fallen.length});
    $('partyStrip').hidden=!companions.length && !fallen.length;
    if(key!==partySignature){
      partySignature=key;
      const roles={support:'守護',mimic:'回聲術',guard:'前鋒',starmage:'星術'};
      const labels=window.DungeonCompanionAI?.LABELS || {};
      const members=companions.map(c=>{
        const percent=Math.max(0,Math.min(100,Math.round(100*(c.hp ?? c.maxHp ?? 1)/Math.max(1,c.maxHp || 1))));
        const behavior=labels[c.behavior] || '護衛';
        return '<span class="party-member" data-role="'+esc(c.role)+'" data-behavior="'+esc(c.behavior||'protect')+'" title="'+esc((c.trait||'')+' · '+behavior+' · 士氣 '+Math.round(c.morale ?? 75))+'">'+
          '<span class="companion-glyph">'+portraitCanvas(c.id)+'</span>'+
          '<span class="party-name">'+esc(c.name.split('・').pop())+'</span>'+
          '<small>'+esc(roles[c.role]||'同行')+' · '+esc(behavior)+' '+Math.round(c.hp ?? c.maxHp ?? 0)+'/'+(c.maxHp||'?')+'</small>'+
          '<span class="companion-hp"><i style="--hp:'+percent+'%"></i></span></span>';
      }).join('');
      $('partyStrip').innerHTML='<span class="party-label">同行 '+companions.length+'/4</span>'+members+(fallen.length?'<span class="party-fallen">✝ 本趟陣亡 '+fallen.length+'</span>':'');
      paintPortraits($('partyStrip'));
    }
    renderSchools();
  }
  function clearMovement() {
    heldKeys.clear();keyTimes.clear();tapPulses.clear();dashQueued=false;joystick?.reset();
    Arena.clearInput?.(run);Explore.clearInput?.(run);
  }
  function movementInput() {
    const directions=new Set(),now=performance.now(),stick=joystick?.getVector() || {x:0,y:0};
    heldKeys.forEach(code=>{if(directionKeys[code])directions.add(directionKeys[code]);});
    tapPulses.forEach((until,direction)=>{if(now<until)directions.add(direction);else tapPulses.delete(direction);});
    const keyX=Number(directions.has('right'))-Number(directions.has('left')),keyY=Number(directions.has('down'))-Number(directions.has('up'));
    return {x:keyX || keyY?keyX:stick.x,y:keyX || keyY?keyY:stick.y,dash:dashQueued,focus:chanting,mobile:touchLayout};
  }
  function activeInterrupt() {
    return run?.status==='combat'?Arena.getInterrupt?.(run) || null:null;
  }
  function chantTarget() {
    if(run?.status!=='combat')return null;
    const ritual=activeInterrupt();
    if(ritual)return {key:'ritual:'+ritual.id+':'+ritual.index,word:ritual.groups[ritual.index],type:'interrupt',zh:'封咒 '+(ritual.index+1)+' / 3',description:'連續完成三組，打斷強咒並取得反擊時機',ritual};
    return {...run.spell,key:'spell:'+run.spell.word+':'+(run.stats?.casts || 0)};
  }
  function syncChantTarget() {
    const target=chantTarget(),key=target?.key || '',input=$('spellInput');
    const spellKey=run?.spell?'spell:'+run.spell.word+':'+(run.stats?.casts || 0):'';
    const scopeChanged=chantTargetRun!==run || chantTargetArena!==run?.arena || chantTargetEncounter!==run?.encounter;
    // Drafts belong to this live spell only; they are never persisted into a saved run.
    if(suspendedChantDraft && (run?.status!=='combat' || suspendedChantDraft.run!==run || suspendedChantDraft.arena!==run.arena ||
      suspendedChantDraft.encounter!==run.encounter || suspendedChantDraft.spell!==run.spell || suspendedChantDraft.key!==spellKey))suspendedChantDraft=null;
    if(scopeChanged || chantTargetKey!==key || chantTargetSpell!==run?.spell){
      let typed='';
      if(!scopeChanged && target?.ritual && chantTargetKey===spellKey && chantTargetSpell===run.spell && input?.value){
        suspendedChantDraft={run,arena:run.arena,encounter:run.encounter,spell:run.spell,key:spellKey,text:input.value};
      }else if(!target?.ritual && chantTargetKey.startsWith('ritual:') && suspendedChantDraft && key===suspendedChantDraft.key){
        typed=suspendedChantDraft.text;suspendedChantDraft=null;
      }
      chantTargetRun=run;chantTargetArena=run?.arena;chantTargetEncounter=run?.encounter;chantTargetSpell=run?.spell;chantTargetKey=key;
      previousTyped=typed;touchSpell=null;touchLettersKey='';touchButtonsKey='';touchMissUntil=0;
      if(input){input.value=typed;input.removeAttribute('aria-invalid');input.setAttribute('aria-label',target?.ritual?'輸入第 '+(target.ritual.index+1)+' 組封咒':'輸入咒語');}
      const row=$('actionPanel').querySelector('.spell-row');
      if(row && target){row.dataset.element=spellIcon(target);row.querySelector('.spell-emblem').innerHTML=icon(spellIcon(target));row.querySelector('.spell-meaning').textContent=target.zh || '';row.querySelector('.spell-type').textContent=target.ritual?'三重封咒':spellTypes[target.type] || '魔法咒語';}
      $('actionPanel').classList.toggle('is-interrupting',!!target?.ritual);
      $('touchControls').classList.toggle('is-interrupting',!!target?.ritual);
    }
    return target;
  }
  function duelPresentation() {
    const enemy=run?.enemy,action=enemy?.action,counter=Math.max(0,enemy?.counterWindow || 0);
    const total=Math.max(1,action?.comboTotal || action?.attacks?.length || 1),index=Math.min(total,Math.max(1,action?.combo || 1));
    const pending=!!enemy?.counterReady && counter<=0,between=action?.stage==='recovery' && index<total;
    const stage=counter>0?'counter':pending?'pending':between?'chain':action?.stage || 'idle';
    const labels={windup:'蓄勢 · 看清出手',active:total>1?'連段 · 保留閃避':'出手 · 閃避',chain:'接招中 · 連段未完',
      pending:'精準閃避 · 連段未完',recovery:'收招 · 觀察破綻',stagger:'失衡 · 立即反擊',
      counter:enemy?.perfectWindow>0?'精準反擊窗口 ×2':'反擊窗口',idle:'觀察下一招'};
    if(counter<=0)duelCounter=null;
    else if(!duelCounter || duelCounter.run!==run || duelCounter.arena!==run.arena || counter>duelCounter.remaining+.05){
      duelCounter={run,arena:run.arena,duration:Math.max(counter,['recovery','stagger'].includes(action?.stage)?action.duration:0),remaining:counter};
    }else duelCounter.remaining=counter;
    return {action,counter,total,index,stage,label:labels[stage] || action?.name || '觀察首領動作',
      remaining:counter || Math.max(0,(action?.duration || 0)-(action?.elapsed || 0)),
      progress:counter>0?Math.min(1,counter/duelCounter.duration):1-Math.min(1,action?.progress || 0)};
  }
  function ensureDuelHUD() {
    if(!$('bossRhythm')){
      const rhythm=document.createElement('div');rhythm.id='bossRhythm';rhythm.className='boss-rhythm';rhythm.hidden=true;
      rhythm.innerHTML='<small id="bossActionCombo" hidden></small><span id="bossActionName"></span><b id="bossActionTime"></b><i id="bossActionProgress"></i>';$('bossBanner').append(rhythm);
      bindTouchPress($('bossBanner'),()=>{if(activeInterrupt() && !paused)setChant(true);});
      $('bossBanner').onkeydown=event=>{if(activeInterrupt() && !paused && ['Enter',' '].includes(event.key)){event.preventDefault();event.stopPropagation();setChant(true);}};
    }
    if(!$('touchRitualTrack')){
      const track=document.createElement('div');track.id='touchRitualTrack';track.className='ritual-track';track.hidden=true;
      $('touchSpellPreview').before(track);
    }
  }
  function renderDuelHUD() {
    ensureDuelHUD();
    const ritual=activeInterrupt(),active=run?.status==='combat' && !paused && !$('infoDialog').open;
    const duel=duelPresentation(),action=duel.action,counter=duel.counter;
    $('bossBanner').classList.toggle('ritual-ready',active && !!ritual);
    $('bossBanner').tabIndex=active && ritual?0:-1;
    if(active && ritual){$('bossBanner').setAttribute('role','button');$('bossBanner').setAttribute('aria-label','首領強咒蓄力，按下開始第 '+(ritual.index+1)+' 組封咒');}
    else {$('bossBanner').removeAttribute('role');$('bossBanner').removeAttribute('aria-label');}
    const rhythm=$('bossRhythm');rhythm.hidden=!active || run.enemy.kind!=='boss' || (!action && !ritual && counter<=0 && !run.enemy.counterReady);
    if(!rhythm.hidden){
      rhythm.dataset.stage=ritual?'ritual':duel.stage;
      $('bossActionCombo').hidden=!!ritual || duel.total<=1;
      textIfChanged('bossActionCombo',duel.index+' / '+duel.total);
      $('bossActionCombo').setAttribute('aria-label','連段第 '+duel.index+' 招，共 '+duel.total+' 招');
      textIfChanged('bossActionName',ritual?'強咒蓄力 · 點此封咒':duel.label);
      textIfChanged('bossActionTime',ritual?ritual.remaining.toFixed(1)+' 秒':counter>0?counter.toFixed(1)+' 秒':action?.name || '');
      $('bossActionProgress').style.width=(ritual?Math.max(0,ritual.remaining/ritual.duration):duel.progress)*100+'%';
    }
    const trackKey=ritual?ritual.id+':'+ritual.index:'';
    if(trackKey!==duelTrackKey || (ritual && !$('ritualTrack')?.childElementCount)){
      duelTrackKey=trackKey;
      const markup=ritual?'<span class="ritual-label">三重封咒</span><div class="ritual-steps">'+ritual.groups.map((word,index)=>`<span class="ritual-step ${index<ritual.index?'done':index===ritual.index?'current':''}"><small>${index<ritual.index?'✓':index+1}</small><b>${esc(word)}</b></span>`).join('')+'</div><b class="ritual-countdown"></b>':'';
      for(const id of ['ritualTrack','touchRitualTrack'])if($(id))$(id).innerHTML=markup;
    }
    for(const id of ['ritualTrack','touchRitualTrack']){
      const track=$(id);if(!track)continue;track.hidden=!active || !ritual;
      track.classList.toggle('urgent',!!ritual && ritual.remaining<4);
      const time=track.querySelector('.ritual-countdown');if(time && ritual)time.textContent=ritual.remaining.toFixed(1)+'s';
    }
    if(ritual){iconLabel('chantButton',chanting?'dash':'shield',chanting?'Esc · 返回走位':'Enter · 封咒 '+(ritual.index+1)+'/3');}
    else iconLabel('chantButton',chanting?'dash':'spell',chanting?'Esc · 返回走位':'Enter · 詠唱');
  }
  let clashSeen=0, clashArena=null;
  function renderBossSpell() {
    const evolution=window.DungeonBossEvolution,spell=evolution?.active(run),duel=run?.status==='combat'?run.arena?.spellClash:null;
    const area=$('bossSpellBar'),button=$('clashButton');
    if(!area||!button)return;
    area.hidden=!spell&&!duel;
    button.hidden=!duel||paused;
    $('gameSurface').dataset.clash=duel?'true':'false';
    if(duel){
      const text=duel.taps+' / '+duel.needed+' · '+duel.remaining.toFixed(1)+' 秒';
      textIfChanged('clashProgress',text);
      area.dataset.type=duel.type;
      const key='對決:'+duel.word+':'+duel.taps;
      if(area.dataset.key!==key){
        area.dataset.key=key;
        const glyphs=Array.from(duel.word||'');
        area.innerHTML='<span class="boss-cast-name">同系對決 · '+esc(duel.name)+'</span><span class="boss-cast-letters">'+glyphs.map(c=>'<b class="complete">'+esc(c)+'</b>').join('')+'</span><span class="boss-cast-type">'+(duel.touch?'連點按鈕！':'連按 Space / F！')+'</span>';
      }
    }else if(spell){
      const letters=Array.from(spell.word||''),progress=Math.min(letters.length,Math.floor(letters.length*spell.elapsed/Math.max(.01,spell.duration)));
      const key='吟唱:'+spell.serial+':'+progress;
      area.dataset.type=spell.type;
      if(area.dataset.key!==key){
        area.dataset.key=key;
        area.innerHTML='<span class="boss-cast-name">'+esc(spell.name)+'</span><span class="boss-cast-letters">'+letters.map((c,i)=>'<b'+(i<progress?' class="complete"':'')+'>'+esc(c)+'</b>').join('')+'</span><span class="boss-cast-type">'+esc(spellTypes[spell.type]||spell.type)+'</span>';
      }
    }else {area.dataset.key='';area.innerHTML='';}
    if(run?.arena!==clashArena){clashArena=run?.arena;clashSeen=0;}
    const result=run?.arena?.lastClash;
    if(result&&result.serial!==clashSeen){
      clashSeen=result.serial;
      $('castFeedback').textContent=result.won?'✦ 法術對決勝利 · 首領破防':'法術對決失敗 · 受到反噬';
      castFeedbackUntil=performance.now()+1100;
      notify(result.won?'法術對決勝利！抓住首領失衡的機會反擊。':'法術對決失敗！下次連打更快可以反制。',!result.won);
      tone(result.won?'clash-win':'clash-lose');
    }
  }
  function mashClash(){
    if(!run||paused||persistenceBroken||!run.arena?.spellClash)return;
    const result=Arena.mashClash?.(run);
    if(result?.ok){tone('clash-tap',{progress:result.needed?result.taps/result.needed:0});renderBossSpell();if(result.taps>=result.needed)persist();}
  }
  function setChant(value) {
    if(!run || run.status!=='combat' || paused || persistenceBroken || run.arena?.player.staggerTime>0 || run.arena?.introRemaining>0)value=false;
    chanting=!!value;
    if(touchLayout && !paused && !persistenceBroken && run?.status==='combat'){heldKeys.clear();keyTimes.clear();tapPulses.clear();}
    else clearMovement();
    const input=$('spellInput');
    if(input){input.readOnly=touchLayout || !chanting;input.placeholder=chanting?(activeInterrupt()?'連續輸入三組封咒，完成自動確認…':'輸入英文，Enter 施法…'):'按 Enter 開始詠唱…';if(chanting && !touchLayout && document.activeElement!==input)input.focus({preventScroll:true});if((!chanting || touchLayout) && document.activeElement===input)input.blur();}
    $('actionPanel').classList.toggle('is-chanting',chanting);
    iconLabel('chantButton',chanting?'dash':'spell',chanting?'Esc · 返回走位':'Enter · 詠唱');
    previousTyped=input?.value || '';paintLetters();
    syncAudio();updateArenaHUD();
  }
  function bindTouchPress(button, action) {
    // Secondary touch pointers do not reliably produce compatibility clicks.
    if(!button)return;
    button.onpointerdown=event=>{if(button.disabled || (event.button!=null && event.button!==0))return;event.preventDefault();action();};
    button.onclick=event=>{if(!button.disabled && event.detail===0)action();};
  }
  function syncBossDisruption() {
    const area=run?.status==='combat'?run.arena:null;
    // null, not '': a guardian who falls mid-veil must not leave the next room's words blurred.
    if(disruptArea!==area){disruptArea=area;disruptSeen=0;disruptVisual=null;}
    const attack=window.DungeonBossDisruption, event=area?.lastDisruption, input=$('spellInput');
    if(event && event.serial && event.serial!==disruptSeen){
      disruptSeen=event.serial;
      if(input && !activeInterrupt()){
        if(event.kind==='sever'){
          const cut=text=>Array.from(text||'').slice(0,Math.ceil(Array.from(text||'').length/2)).join('');
          input.value=cut(input.value);
          if(suspendedChantDraft)suspendedChantDraft.text=cut(suspendedChantDraft.text);
        }else if(event.kind==='steal'){
          input.value='';
          if(suspendedChantDraft)suspendedChantDraft.text='';
          if(chanting)setChant(false);
        }
        previousTyped=input.value;
      }
      $('castFeedback').textContent='✦ '+event.name+'！';castFeedbackUntil=performance.now()+1100;
      tone(event.kind==='veil'?'veil':event.kind==='steal'?'summon':'hit',actorCue(run.enemy));
      if(input)paintLetters();
    }
    const effect=attack?.active(run),warning=area?.disruptionWarning;
    const kind=effect?.kind || '';
    if(kind!==disruptVisual){
      disruptVisual=kind;
      $('gameSurface').dataset.spellDisruption=kind;
      touchLettersKey='';touchButtonsKey='';
      if(input)paintLetters();
    }
    const status=$('spellInterference');
    status.hidden=!effect&&!warning;
    if(effect){
      const spec=attack.ATTACKS[effect.kind];
      status.dataset.kind=effect.kind;
      const caption=spec.name+' · '+(effect.kind==='sever'?'已輸入字符減半':
        effect.kind==='veil'?'字符遮蔽中':effect.kind==='scatter'?'字符被吹散':
        '咒語被竊取，請先閃避');
      if(status.textContent!==caption)status.textContent=caption;
    }else if(warning){
      status.dataset.kind=warning.kind;
      const caption='⚠ '+warning.name+' 即將發動 · 走出預警範圍';
      if(status.textContent!==caption)status.textContent=caption;
    }else {status.dataset.kind='';status.textContent='';}
  }
  function paintTouchSpell() {
    const combat=run?.status==='combat',spell=syncChantTarget();
    $('touchSpellPreview').hidden=!combat;$('touchRuneKeys').hidden=!combat;$('touchCast').hidden=!combat;
    $('touchInteract').hidden=combat || !navigable();
    if(!combat){
      touchSpell=null;
      const target=run && explorationStatuses.includes(run.status)?Explore.nearest(run):null;
      if(run && !inConversation())paintDockGuide(target);else textIfChanged('touchChantHint','靠近角色或傳送門，再按互動');return;
    }
    const input=$('spellInput'),typed=input?.value || '',state=Chant.analyze(spell.word,typed);
    if(touchSpell!==spell.key){
      touchSpell=spell.key;touchMissUntil=0;touchLettersKey='';touchButtonsKey='';
      $('touchSpellIcon').innerHTML=icon(spellIcon(spell));
      $('touchSpellPreview').dataset.element=spellIcon(spell);
      $('touchRuneKeys').innerHTML=Chant.touchKeys(spell.word).map(key=>`<button type="button" class="rune-key" data-rune="${esc(key)}" aria-label="符文 ${esc(key)}">${esc(key.replace(/ /g,'␣'))}</button>`).join('');
      $('touchRuneKeys').querySelectorAll('button').forEach(button=>{bindTouchPress(button,()=>tapRune(button.dataset.rune,spell));});
      textIfChanged('touchSpellMeaning',spell.ritual?'封咒 '+(spell.ritual.index+1)+' / 3 · 完成自動接續':(spellTypes[spell.type] || '魔法')+' · '+(spell.zh || ''));
    }
    const next=Chant.touchSequence(spell.word).find((_,i,sequence)=>sequence.slice(0,i).join('').length===typed.length);
    const curse=window.DungeonBossDisruption?.active(run),lettersKey=JSON.stringify([spell.word,typed,curse?.kind]),buttonsKey=JSON.stringify([typed,chanting,paused,curse?.kind]);
    if(lettersKey!==touchLettersKey){
      touchLettersKey=lettersKey;
      $('touchSpellName').innerHTML=state.letters.map(letter=>`<span class="${letter.state}">${esc(curse?.kind==='veil'&&letter.state!=='correct'?'•':curse?.kind==='steal'?'✖':letter.char)}</span>`).join('');
    }
    if(buttonsKey!==touchButtonsKey){
      touchButtonsKey=buttonsKey;
      $('touchRuneKeys').querySelectorAll('button').forEach(button=>{
        const isNext=chanting && button.dataset.rune===next;
        button.disabled=!chanting || paused;
        button.classList.toggle('next',isNext);
        button.classList.toggle('entered',!isNext && !!typed && typed.includes(button.dataset.rune));
        button.setAttribute('aria-label','符文 '+button.dataset.rune+(isNext?' · 下一組':''));
      });
    }
    iconLabel('touchCast',spell.ritual?'shield':'spell',curse?.kind==='steal'?'咒語被奪走':state.complete?(spell.ritual?'封咒確認':'施放'):chanting?'詠唱中':spell.ritual?'封咒 '+(spell.ritual.index+1)+'/3':'詠唱');
    $('touchCast').disabled=paused || curse?.kind==='steal' || run.arena?.player.staggerTime>0 || run.arena?.introRemaining>0;
    $('touchCast').dataset.ready=String(state.complete);
    $('touchCast').dataset.state=state.complete?'ready':chanting?'chanting':'idle';
    $('touchCast').style.setProperty('--cast-progress',String(state.letters.length?state.matched/state.letters.length:0));
    $('touchCast').setAttribute('aria-pressed',String(chanting));
    if(performance.now()>=touchMissUntil){
      $('touchRuneKeys').classList.remove('rune-miss');
      textIfChanged('touchChantHint',spell.ritual?(chanting?'點「'+(next || '')+'」 · 第 '+(spell.ritual.index+1)+' / 3 組 · 可同時走位':'點封咒 → 連續完成三組，阻止重創'):state.complete?'咒語已備妥，靠近敵人後點施放':chanting?(Engine.hasChantSlow(run) && run.arena?.player.focusEnergy<=0?'專注耗盡！保持走位，點「'+(next || '')+'」':'邊走邊點「'+(next || '')+'」 · '+state.matched+'/'+state.letters.length+' 字母'):'點詠唱 → '+Chant.touchSequence(spell.word).length+' 組符文，自動施放');
    }
    $('touchRuneKeys').dataset.progress=String(state.matched);
  }
  function tapRune(key, spell) {
    if(!touchLayout || !chanting || paused || busy || persistenceBroken || run?.status!=='combat' || chantTarget()?.key!==spell.key)return;
    const input=$('spellInput'),candidate=input.value+key;
    if(!Chant.analyze(spell.word,candidate).wrong){input.value=candidate;touchMissUntil=0;paintLetters(true);if(!spell.ritual && Chant.analyze(spell.word,candidate).complete)cast();}
    else {touchMissUntil=performance.now()+650;$('touchRuneKeys').classList.add('rune-miss');$('touchChantHint').textContent='順序差一點，點亮起的符文即可';tone('chant-wrong');}
  }
  function requestDash() {
    if(!navigable() || paused || persistenceBroken || inConversation() || !Engine.canDash(run) || world()?.player.staggerTime>0)return;
    if(chanting)setChant(false);dashQueued=true;$('arena').focus({preventScroll:true});
  }
  function canQuickHeal() {
    return navigable() && !paused && !busy && !persistenceBroken && !inConversation() &&
      run.player.hp<run.player.maxHp && run.inventory.some(item=>item.id==='potion' && item.count>0);
  }
  function updateQuickPotion() {
    const count=run?.inventory.find(item=>item.id==='potion')?.count || 0;
    const label='使用苔露藥水，剩餘 '+count+' 瓶'+(run && run.player.hp>=run.player.maxHp?'，生命已滿':'');
    for(const id of ['quickPotion','touchPotion']){
      const button=$(id);if(!button)continue;
      button.hidden=!navigable();button.disabled=!canQuickHeal();
      button.classList.toggle('needed',!!run && run.player.hp<=run.player.maxHp*.35 && count>0);
      if($(id+'Count'))textIfChanged(id+'Count','×'+count);
      if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
    }
  }
  function quickHeal() {
    if(!canQuickHeal())return;
    const result=Arena.useItem(run,'potion');
    if(!result.ok){notify(result.message,true);return;}
    // Healing must preserve the held joystick and the partially entered spell.
    notify(result.message);tone('heal');renderVitals();updateQuickPotion();renderSidebar();persist();
  }
  function quickBreak(){
    if(!run||paused||persistenceBroken||busy||run.status!=='combat')return;
    doAction('useItem','spellbreaker');
  }
  function updateBreaker() {
    const count=run?.inventory?.find(item=>item.id==='spellbreaker')?.count||0;
    const boss=run?.arena?.enemies?.find(e=>e.kind==='boss'&&e.alive);
    const ready=!!boss&&(boss.action?.kind==='spell'||run.arena?.ritual?.status==='charging');
    for(const id of ['breakSpellButton','touchBreaker']){
      const button=$(id);if(!button)continue;
      button.hidden=run?.status!=='combat'||count<=0;
      button.disabled=paused||!ready||!count;
      button.title=ready?'立即打斷 Boss 吟唱並取得反擊窗口':'等待首領開始吟唱';
      if(id==='breakSpellButton')textIfChanged(id,'✥ 破咒針 ×'+count);
    }
  }
  $('breakSpellButton').onclick=quickBreak;
  bindTouchPress($('touchBreaker'),quickBreak);
  function updateArenaHUD() {
    const active=!!navigable(),combat=run?.status==='combat';
    $('expandButton').disabled=!run;
    $('gameSurface').classList.toggle('immersive-conversation',inConversation());
    $('gameSurface').classList.toggle('immersive-terminal',!!run && !active);
    const currentEvent=Engine.getEncounterEvent(run),eventTarget=currentEvent?Explore.nearest(run):null;
    eventNotice.hidden=!currentEvent || paused;
    if(currentEvent){eventNotice.querySelector('b').textContent=eventTarget?eventTarget.name:currentEvent.name;eventNotice.querySelector('span').textContent=eventTarget?eventTarget.description:'走近標記查看代價與獎勵；按互動選擇一項，也能從出口離開。';}
    $('arenaHUD').hidden=!active;$('movementBar').hidden=!active;$('touchControls').hidden=!active;
    $('chantQte').hidden=touchLayout || !combat || !chanting || paused;
    if($('inlineQte'))$('inlineQte').hidden=!combat || !chanting || paused;
    document.body.classList.toggle('chanting-mode',combat && chanting);
    document.body.classList.toggle('exploring',explorationStatuses.includes(run?.status));
    $('castFeedback').hidden=!combat || paused || performance.now()>=castFeedbackUntil;
    if(performance.now()>=noticeUntil && !paused){noticeUntil=Infinity;$('feedback').classList.add('is-stale');}
    $('focusFlag').hidden=true;$('focusAbility').hidden=!combat || !Engine.hasChantSlow(run);$('chantButton').hidden=!combat;$('interactButton').hidden=!active || combat;
    $('chantButton').disabled=paused || window.DungeonBossDisruption?.blocksCast(run) || run?.arena?.player.staggerTime>0 || run?.arena?.introRemaining>0;
    paintTouchSpell();updateQuickPotion();updateBreaker();renderDuelHUD();
    if(!active || !world())return;
    const arena=world(),player=arena.player;
    if(combat){
      const remaining=arena.enemies.filter(enemy=>enemy.hp>0 && enemy.active).length;
      const omen=Engine.OMENS?.[run.enemy?.omen];
      $('roomBadge').textContent=arena.room.name+(omen && omen.id!=='none'?' · '+omen.name:'');$('roomBadge').title=arena.room.description;
      $('enemyCount').textContent=remaining+' 位敵人'+(arena.room.id==='waves'?' · 第 '+(arena.wavesReleased || 1)+'/3 波':'');
    }else{
      const target=Explore.nearest(run);
      $('roomBadge').textContent=run.status==='event'?Engine.getEncounterEvent(run)?.name || '星痕奇遇':{route:'命運路口',shop:'遊商驛站',npc:'旅途相逢',camp:'星燈營地',reward:'戰利品祭壇'}[run.status];
      $('roomBadge').title='走近場景中的角色或物件，按 E 互動';
      $('enemyCount').textContent=inConversation()?(touchLayout?'交談中':'交談中 · Esc 返回'):target?(touchLayout?'':'E · ')+target.name:'靠近發光物件';
      if(touchLayout)textIfChanged('arenaCaption',inConversation()?'':sceneCaption(target));
      $('interactButton').disabled=!target || inConversation();iconLabel('interactButton','companion',target?'E · 互動':'E · 請先靠近');
      $('touchInteract').disabled=!target || inConversation();iconLabel('touchInteract','companion',target?'互動':'先靠近');
      $('arena').dataset.nearby=target?.id || '';
    }
    const dashUnlocked=Engine.canDash(run);
    $('dashLabel').textContent=!dashUnlocked?'需遺物':player.dashCooldown>0?player.dashCooldown.toFixed(1)+'s':'就緒';
    iconLabel('touchDash','dash',!dashUnlocked?'未解鎖':player.dashCooldown>0?player.dashCooldown.toFixed(1)+'s':'衝刺');
    $('touchDash').disabled=!dashUnlocked || paused || player.staggerTime>0;
    $('touchDash').dataset.locked=String(!dashUnlocked);
    $('touchDash').setAttribute('aria-label',!dashUnlocked?'取得迅風羽或雷步印後解鎖衝刺':player.dashCooldown>0?'衝刺冷卻中':'衝刺');
    $('touchDash').title=dashUnlocked?'Space · 衝刺':'需要迅風羽或雷步印';
    const dashDuration=(run.relics || []).some(relic=>relic.id==='gale')?1.15:1.4;
    const dashReady=dashUnlocked?Math.max(0,Math.min(1,1-player.dashCooldown/dashDuration)):0;
    $('touchDash').style.setProperty('--cooldown-progress',String(dashReady));
    $('touchDash').dataset.ready=String(dashUnlocked && player.dashCooldown<=0);
    $('dashBar').style.width=(dashReady*100)+'%';
    $('focusBar').style.width=(player.focusEnergy || 0)+'%';$('focusLabel').textContent=Math.round(player.focusEnergy || 0)+'%';
    $('focusFlag').textContent=arena.focusActive?'詠唱中 · 時間放慢':'專注耗盡 · 返回走位可恢復';
    $('focusFlag').classList.toggle('exhausted',!arena.focusActive);
    if(combat && chanting){
      const energy=player.focusEnergy || 0,ritual=activeInterrupt();
      $('qteTime').textContent=ritual?'封咒 '+(ritual.index+1)+'/3 · '+ritual.remaining.toFixed(1)+' 秒':!Engine.hasChantSlow(run)?'即時詠唱 · 留意敵人攻勢':energy>0?'凝時 '+(energy/12).toFixed(1)+' 秒':'專注耗盡 · 敵人恢復速度';
      if($('inlineQteTime'))$('inlineQteTime').textContent=$('qteTime').textContent;
      $('qteTimeBar').style.width=(ritual?Math.max(0,ritual.remaining/ritual.duration)*100:energy)+'%';$('chantQte').classList.toggle('exhausted',ritual?ritual.remaining<4:energy<=0);
      if(performance.now()>=qtePulseUntil)$('chantQte').classList.remove('qte-hit','qte-miss');
    }
    $('arena').dataset.playerX=player.x.toFixed(1);$('arena').dataset.playerY=player.y.toFixed(1);
    $('arena').dataset.dashCount=String(arena.dashes || 0);$('arena').dataset.focus=String(chanting);$('arena').dataset.mode=run.status;
    $('touchControls').inert=paused || inConversation();
  }
  async function claimSession() {
    if (sessionHeld) return true;
    if (!navigator.locks) { sessionHeld = true; return true; }
    return new Promise(resolve => {
      navigator.locks.request('enroot-dungeon-play-session', {ifAvailable:true}, async lock => {
        if (!lock) { resolve(false); return; }
        sessionHeld = true; resolve(true);
        await new Promise(release => {releaseSession=release;window.addEventListener('pagehide', release, {once:true});});
        sessionHeld = false;
      }).catch(() => resolve(false));
    });
  }
  function storageFailure(result) {
    persistenceBroken = true; paused = true; syncPause();
    notify(result.error || '無法儲存進度，冒險已暫停。請重新整理後接續。', true);
  }
  async function persist() {
    if (!run || run.practice || !receipt || persistenceBroken) return;
    const result = await Storage.saveRun(run, receipt.id);
    if (!result.ok) storageFailure(result);
  }
  function panel(title, content, extra='') { return `<section class="side-panel ${extra}"><div class="panel-title"><h2>${icon(title==='冒險行囊'?'bag':'spell')}${title}</h2></div>${content}</section>`; }
  function catalogValues(value) { return Array.isArray(value) ? value : Object.values(value || {}); }
  function bondProfile() { return Story.createProfile(run?.relationship || saved?.relationship); }
  function portrait() { return '<img class="bond-portrait hd-bust" src="assets/dungeon/models/bust-lumina.webp?v='+(window.DungeonModels?.data.v || '1')+'" onerror="this.onerror=null;this.src=\'assets/dungeon/lumina-portrait.svg\'" alt="星露法師露米娜，24 歲的星象研究員" width="160" height="180">'; }
  function bondMeter(profile) {
    const bond=Story.getBond(profile);
    return `<div class="bond-status"><b>${esc(bond.name)}</b><span>好感 ${profile.affection} / 100</span></div><div class="bond-meter" role="progressbar" aria-label="露米娜好感度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${profile.affection}"><i style="width:${profile.affection}%"></i></div><p class="bond-next">${esc(bond.next)}</p>`;
  }
  function bondSummary() {
    const profile=bondProfile();
    return `<section class="side-panel story-journal"><div class="panel-title"><h2>${icon('signature')}星露手札</h2><span>${run?.practice?'體驗中':'跨局保存'}</span></div><div class="bond-summary">${portrait()}<div class="bond-copy"><span class="eyebrow">STARGAZER · 24</span><h3>星露法師・露米娜</h3>${bondMeter(profile)}</div></div><div class="gift-pouch">${Object.values(Story.GIFTS).map(g=>`<span title="${esc(g.description)}">${esc(g.name)} <b>×${profile.gifts[g.id]}</b></span>`).join('')}</div><p class="bond-save-note">${run?.practice?'練習中的禮物與好感僅供體驗，離開後不累計。':'正式遠征的禮物與心意會留到下一趟旅程。走近露米娜交談、贈禮。'}</p><button type="button" class="secondary wide" data-open-journal="">閱讀故事與回憶</button></section>`;
  }
  function bondConversation() {
    const profile=bondProfile(),dialogue=Story.dialogue(run),giftsGiven=run.npc?.giftsGiven || 0;
    return `<section class="bond-panel"><div class="bond-intro">${portrait()}<div class="bond-copy"><span class="eyebrow">LUMINA · 24 歲</span><h3>${esc(dialogue.title)}</h3><p>${esc(dialogue.text)}</p>${bondMeter(profile)}</div></div><div class="bond-gifts" aria-label="贈送旅途禮物">${Object.values(Story.GIFTS).map(g=>`<button type="button" class="gift-button" data-action="giveGift" data-choice="${g.id}" ${!profile.gifts[g.id] || giftsGiven>=3?'disabled':''}><span>${icon(g.id==='flower'?'heal':g.id==='tea'?'potion':'signature')}</span><b>${esc(g.name)}</b><small>×${profile.gifts[g.id]} · 好感 +${g.affection}</small></button>`).join('')}</div><p class="bond-save-note">本次已送 ${giftsGiven} / 3 件 · ${run.practice?'練習體驗，不累計正式好感。':'禮物與好感自動保存。'}</p><div class="bond-actions"><button type="button" class="secondary" data-action="talkNpc" data-choice="listen" ${run.npc?.talked?'disabled':''}>${run.npc?.talked?'這次的心事已收藏':'聊聊星圖與心事'}</button><button type="button" class="secondary" data-open-journal="">回看我們的故事</button></div>${!profile.questCleared?`<div class="bond-quest"><h4>星光之約 · 三幕專屬冒險</h4><p>穿越流動星軌與月露花庭，直面失約星影，替露米娜找回完整星圖。</p><button type="button" class="primary" data-action="beginBondQuest" ${dialogue.canQuest?'':'disabled'}>${dialogue.canQuest?'陪她尋回星座':'好感 45 解鎖'}</button></div>`:profile.dating?'<p class="bond-promise">已締結星光之約。接下來的每張旅圖，都有彼此的位置。</p>':`<div class="bond-quest"><h4>把心意說出口</h4><p>星圖已完整。戀愛關係由你的選擇開始；也可以繼續以旅伴的身分同行。</p><button type="button" class="primary" data-action="confessBond" ${dialogue.canConfess?'':'disabled'}>${dialogue.canConfess?'告白：想和妳一起迎接晨光':'好感 75 可表達心意'}</button></div>`}</section>`;
  }
  function bindStoryLinks(scope) {
    scope.querySelectorAll('[data-open-journal]').forEach(button=>{button.onclick=()=>openChronicle(button.dataset.openJournal);});
  }
  function renderStory() {
    const story=Story.storyFor(run);
    $('storyStrip').hidden=!run;
    textIfChanged('storyChapter',story.chapter || '失名紀事');textIfChanged('storyTitle',story.title);
    textIfChanged('storyExcerpt',story.text);
    $('storyStrip').dataset.story=story.id;
  }
  function openChronicle(sceneId) {
    if(run){paused=true;syncPause();renderSidebar();}
    const profile=bondProfile(),current=Story.storyFor(run),scenes=(profile.scenes || []).map(id=>Story.SCENES?.[id]).filter(Boolean);
    const selected=scenes.find(scene=>scene.id===sceneId) || current;
    openDialog(`<article class="story-dialog"><span class="eyebrow">${esc(selected.chapter || '星露手札')}</span><h2>${esc(selected.title)}</h2>${expeditionNotes()}<div class="story-prose">${esc(selected.text).split('\n').filter(Boolean).map(line=>'<p>'+line+'</p>').join('')}</div><div class="bond-summary">${portrait()}<div class="bond-copy"><h3>露米娜的星圖</h3>${bondMeter(profile)}<p>初識 → 熟悉（20）→ 信任（45）→ 心意相通（75）</p></div></div><p class="bond-save-note">${run?.practice?'目前為練習體驗，回憶與好感不寫入正式手札。':'禮物可能出現在戰鬥與寶箱。好感 45 可展開三幕星約冒險；完成後、好感 75，可主動選擇告白。'}</p><h3>已收藏的回憶</h3><div class="memory-list">${scenes.length?scenes.map(scene=>`<button class="secondary" type="button" data-open-journal="${esc(scene.id)}">${esc(scene.title)}</button>`).join(''):'<p>走近露米娜，讓第一段回憶從一句話開始。</p>'}</div><button type="button" class="primary wide" id="storyReturn">${run?'回到旅程':'回到地牢入口'}</button></article>`);
    bindStoryLinks($('dialogContent'));
    $('storyReturn').onclick=()=>{$('infoDialog').close();if(run && !persistenceBroken){paused=false;syncPause();renderSidebar();if(inConversation())$('conversationClose')?.focus({preventScroll:true});else $('arena').focus({preventScroll:true});}};
  }
  function journey() {
    $('journeyStops').innerHTML = names.slice(0,run?Engine.getRegionCount(run):names.length).map((name,i) => `<div class="journey-stop ${i === (run?.region || 0) ? 'current' : ''} ${run && (i < run.region || run.status === 'won') ? 'cleared' : ''}"><span class="journey-number">0${i+1}</span><div><strong>${esc(name)}</strong><small>${esc(guardianName(i))}</small></div><span>${run && (i < run.region || run.status==='won') ? '已突破' : '封印 '+(i+1)}</span></div>`).join('');
  }
  function entryCard(card, owned) {
    const art = window.ENROOT_PIXEL_ART ? window.ENROOT_PIXEL_ART(card, 'large') : '';
    const rank = {N:0,R:1,SR:2,SSR:3,UR:4}[card.rarity] || 0;
    return `<div class="entry-card"><span class="rarity-label">${esc(card.rarity)}</span><div class="card-art">${art}</div>${owned ? '' : '<div class="preview-card-note">練習用借閱卡</div>'}<strong>${esc(card.word)}</strong><div class="translation">${esc(card.zh)}</div><div class="entry-effect">奧義咒語 · ${esc(card.word)}<br>生命 +${rank*3} · 奧義基礎威力 +${rank}</div></div>`;
  }
  function renderWelcome() {
    $('actionPanel').innerHTML = `<div class="action-heading"><h3>走位、閃避，讓文字化為力量</h3><span class="pill">動作遠征</span></div><p>四道封印、24 個隨機節點，每區從兩位首領中選出一位守護者。地形、敵群、星象與相逢位置各有變化；與露米娜同行，為每次不同的旅程留下回憶。</p><div class="onboarding"><div><em>01 / MOVE</em><b>${icon('route')}自由移動</b>${touchLayout?'拖曳左側搖桿':'WASD 或方向鍵'}<br>繞過敵人與掩體</div><div><em>02 / RELIC</em><b>${icon('dash')}遺物能力</b>迅風羽／雷步印解鎖衝刺<br>凝時透鏡解鎖詠唱慢時</div><div><em>03 / CHANT</em><b>${icon('spell')}專注詠唱</b>${touchLayout?'左手走位、右手點符文<br>完成即自動施法':'Enter 開始詠唱<br>保持警覺，打字釋放魔法'}</div></div>`;
  }
  function lobby() {
    if(immersive)void exitImmersive();
    autoScreenOptOut=false;
    if(releaseSession){releaseSession();releaseSession=null;sessionHeld=false;}
    closeInventory();inventoryResume=false;
    run = null; receipt = null; paused = false; finished = false; persistenceBroken = false; settlementPromise = null;
    $('inventoryButton').hidden=true;
    suspendedChantDraft=null;chantTargetRun=null;chantTargetArena=null;chantTargetEncounter=null;chantTargetSpell=null;chantTargetKey='';duelCounter=null;
    chanting=false;clearMovement();document.body.classList.remove('in-run');$('actionPanel').classList.remove('combat-panel','is-chanting');$('actionPanel').inert=false;
    actionSignature = sidebarSignature = logSignature = '';
    $('pauseButton').hidden = true; $('pauseOverlay').hidden = true; hideGuardianHud();
    $('modeLabel').textContent = '以單字喚醒魔法'; $('floorLabel').textContent = '尚未出發'; $('chapterLabel').textContent = 'CHAPTER I'; $('regionLabel').textContent = names[0];
    $('arenaCaption').hidden = false; $('arenaCaption').textContent='✧ 古老的文字，正在等待回聲。'; $('hpText').textContent = '120 / 120'; $('hpBar').style.width = '100%';
    $('shieldText').textContent = '0'; $('goldText').textContent = '0'; $('comboText').textContent = '× 0';
    renderWelcome();
    renderDeparture(); journey();renderParty();renderStory();updateArenaHUD();syncAudio();presentation();
  }
  function renderDeparture() {
    const collection = Storage.listOwned(cards), owned = collection.ok ? collection.cards : [];
    if (!owned.some(c => c.word === selectedWord)) selectedWord = owned[0]?.word || '';
    const card = owned.find(c => c.word === selectedWord) || cards.find(c=>c.word === 'predict') || cards[0];
    const active = saved?.active;
    $('sidebar').innerHTML = `<section class="side-panel departure"><div class="panel-title"><h2>${icon('spell')}${active ? '尚未結束的冒險' : '選擇入場卡片'}</h2><span>${owned.reduce((n,c)=>n+c.count,0)} 張收藏</span></div>${owned.length ? `<label for="entrySelect">從已抽到的卡片中選擇</label><select id="entrySelect" ${active ? 'disabled' : ''}>${owned.map(c=>`<option value="${esc(c.word)}" ${c.word===selectedWord?'selected':''}>${esc(c.word)} · ${esc(c.rarity)} · ×${c.count}</option>`).join('')}</select>` : '<div class="empty-inventory">還沒有收藏卡片。<br><a href="index.html">完成 10 題，抽取第一張卡</a>，或先免費練習。</div>'}${entryCard(active ? cards.find(c=>c.word===active.receipt.word)||card : card, owned.length>0)}<p class="entry-note">${active ? '你的進度已保存。接續冒險不會再次消耗卡片。' : '正式入場將消耗所選卡片 1 張。<br>失敗不退還；每次冒險重新生成路線。'}</p>${active ? '<button id="continueRun" class="primary wide">接續冒險</button><button id="abandonSaved" class="secondary wide">結束這次冒險</button>' : `<button id="startRun" class="primary wide" ${!owned.length || !collection.ok ? 'disabled' : ''}>消耗 1 張 · 踏入地牢</button><button id="practiceRun" class="secondary wide">免費練習 · 不消耗卡片</button>`}<div class="save-note">${active ? '進度已保存' : '正式冒險自動保存 · 隨時回來繼續'}</div></section><section class="side-panel tip-panel"><div class="eyebrow">A WORD OF ADVICE</div><p>普通卡也能走到最後。把重複抽到的卡片帶進地牢，讓每一張收藏都有新的旅程。</p></section>`+bondSummary();
    bindStoryLinks($('sidebar'));
    if (!collection.ok) notify(collection.error,true);
    const tip=$('sidebar').querySelector('.tip-panel p');
    if(tip)tip.textContent='紅色標記是即將落下的攻擊。走出範圍或衝刺穿過彈幕，等安全時再'+(touchLayout?'點「詠唱」':'按 Enter 詠唱')+'。點上方「聲音」可開啟區域音樂。';
    if(!active){
      const picker=document.createElement('div');picker.className='difficulty-picker';
      picker.innerHTML=`<label for="difficultySelect">遠征難度</label><select id="difficultySelect"><option value="story">故事 · 空間傷害降低 35%</option><option value="standard">標準 · 完整走位挑戰</option><option value="veteran">試煉 · 更快彈幕與更高傷害</option></select>`;
      $('startRun').before(picker);$('difficultySelect').value=chosenDifficulty;$('difficultySelect').onchange=event=>chosenDifficulty=event.target.value;
    }
    if ($('entrySelect')) $('entrySelect').onchange = event => {selectedWord=event.target.value;renderDeparture();};
    if ($('startRun')) $('startRun').onclick = () => start(false);
    if ($('practiceRun')) $('practiceRun').onclick = () => start(true);
    if ($('continueRun')) $('continueRun').onclick = resumeSaved;
    if ($('abandonSaved')) $('abandonSaved').onclick = () => confirmAbandon(true);
  }
  async function start(practice) {
    if (busy) return; busy = true;
    void unlockAudio();
    // Fullscreen needs the original click gesture, before session/storage awaits.
    // This changes presentation only; entry cards are still consumed after the lock.
    const openedScreen=beginAutoImmersive(true);
    try {
      const card = cards.find(c=>c.word === selectedWord) || cards.find(c=>c.word === 'predict') || cards[0];
      if (!practice && !(await claimSession())) {notify('另一個分頁正在冒險。請先關閉該地牢分頁，再回來開始。',true);return;}
      if(!practice){saved=await Storage.load();if(!saved.ok){notify(saved.error,true);return;}}
      const next = Engine.createRun(card,practice,undefined,saved?.relationship);
      next.difficulty=chosenDifficulty;
      if (!practice) {
        const result = await Storage.consumeEntry(card.word,cards,next);
        if (!result.ok) { notify(result.error,true); saved = await Storage.load(); if(releaseSession){releaseSession();releaseSession=null;sessionHeld=false;} renderDeparture(); return; }
        receipt = result.receipt;
        if(result.run?.relationship)next.relationship=result.run.relationship;
      }
      run = next; paused = false; finished = false; persistenceBroken = false;chanting=false;clearMovement();
      actionSignature = sidebarSignature = ''; notify(practice ? '練習模式：不消耗收藏，也不累計正式戰績。' : `已消耗 1 張 ${card.word}。你的奧義已甦醒。`);
      render(); tone('heal');$('arena').focus({preventScroll:true});
    } finally { busy = false;if(openedScreen && !run)void exitImmersive(); }
  }
  async function resumeSaved() {
    if (busy) return; busy = true;
    void unlockAudio();
    const openedScreen=beginAutoImmersive(true);
    try {
      if (!(await claimSession())) {notify('另一個分頁正在冒險。請先關閉該地牢分頁。',true);return;}
      saved = await Storage.load();
      if (!saved.ok) {notify(saved.error,true);return;}
      if (!saved.active) {lobby();return;}
      const candidate = saved.active.run;
      if (!candidate.player || !['route','combat','reward','camp','shop','npc','event','won','lost'].includes(candidate.status)) {notify('這份冒險進度無法接續，請保留資料並重新整理。',true);return;}
      if(!candidate.relationship)candidate.relationship=Story.createProfile(saved.relationship);
      Engine.normalizeCompanions(candidate);
      candidate.relics=(candidate.relics || []).map(relic=>({...relic,...(Engine.RELICS[relic.id] || {})}));
      run = candidate; receipt = saved.active.receipt; finished = saved.active.finished; paused = run.status === 'combat';
      if(run.status==='combat')Arena.ensure(run);chanting=false;clearMovement();
      actionSignature = sidebarSignature = ''; render(); notify('已接續保存的冒險，沒有再次扣卡。');
      if(!paused && navigable()){if(inConversation())$('conversationClose')?.focus({preventScroll:true});else $('arena').focus({preventScroll:true});}
    } finally {busy=false;if(openedScreen && !run)void exitImmersive();}
  }
  function syncPause() {
    if(run && ['won','lost'].includes(run.status) && !persistenceBroken)paused=false;
    $('pauseOverlay').hidden = !run || !paused;
    iconLabel('pauseButton',paused?'play':'pause',''); $('pauseButton').setAttribute('aria-label',paused?'繼續遊戲':'暫停遊戲');
    iconLabel('immersivePause',paused?'play':'pause',paused?'繼續':'暫停');
    $('immersivePause')?.setAttribute('aria-label',paused?'繼續遊戲':'暫停遊戲');
    if($('immersivePause'))$('immersivePause').disabled=!navigable() || persistenceBroken;
    $('resumeButton').disabled = persistenceBroken;
    if (run) $('pauseButton').hidden = ['won','lost'].includes(run.status);
    const input = $('spellInput'); if (input) input.disabled = paused;
    $('actionPanel').inert=paused;
    $('movementBar').inert=paused;$('touchControls').inert=paused;
    if(paused)setChant(false);
    syncAudio();updateArenaHUD();
  }
  function togglePause() { if(!run || ['won','lost'].includes(run.status) || persistenceBroken)return;if(paused)beginAutoImmersive();setChant(false);clearMovement();paused=!paused;syncPause();renderSidebar();persist();if(!paused)$('arena').focus({preventScroll:true}); }
  function doAction(method, ...args) {
    if (!run || paused || busy || persistenceBroken) return;
    const result = method==='useItem'?Arena.useItem(run,...args):Explore.act(run,method,...args);
    if (result && !result.ok) {notify(result.message || '目前無法使用。',true);return;}
    if(run.status==='combat')Arena.ensure(run);
    chanting=false;clearMovement();notify(result?.message || ''); actionSignature=''; render(); persist();
    if(method==='chooseReward')tone('reward');else if(method==='buy')tone('shop');
    else if(method==='chooseCamp')tone('camp');
    else if(method==='useItem')tone(args[0]==='potion'?'heal':args[0]==='barrier'?'shield-up':'cast');
    if(['giveGift','talkNpc','confessBond'].includes(method))tone('affinity');
    if(method==='helpNpc')tone('affinity');else if(method==='challengeNpc')tone('cast');
    if(method==='challengeNpc'||method==='beginBondQuest')$('gameSurface').scrollIntoView({block:'start'});
    if(navigable() && !inConversation())$('arena').focus({preventScroll:true});
    if(method==='confessBond')openChronicle('lumina-confession');
  }
  function interact() {
    if(!run || paused || busy || persistenceBroken || !explorationStatuses.includes(run.status))return;
    const wasEvent=run.status==='event',wasCamp=run.status==='camp';
    const result=Explore.interact(run);
    if(!result.ok){notify(result.message,true);return;}
    clearMovement();chanting=false;actionSignature='';notify(result.message || '');render();persist();
    if(wasCamp)tone('camp');else if(wasEvent)tone('reward');
    if(inConversation()){$('conversationClose')?.focus({preventScroll:true});$('actionPanel').scrollIntoView({block:'nearest'});}else $('arena').focus({preventScroll:true});
  }
  function closeConversation(){
    if(!inConversation())return;
    Explore.close(run);clearMovement();actionSignature='';render();persist();$('arena').focus({preventScroll:true});$('gameSurface').scrollIntoView({block:'start'});
  }
  function renderExploration(area) {
    const scene=Explore.ensure(run),target=Explore.nearest(run),npc=inConversation()?Engine.getNpc(run):null;
    area.classList.toggle('conversation-panel',!!npc);
    if(npc){
      const helped=!!run.npc?.helped,recruitment=Engine.getRecruitment(run,npc.id),companion=run.companions[0];
      area.innerHTML=(npc.id==='lumina'?'':bust(npc.id,npc.name))+`<div class="action-heading"><div><span class="eyebrow">${esc(npc.title || '旅途相逢')}</span><h3>${esc(npc.name)}</h3></div><button id="conversationClose" class="secondary">${touchLayout?'返回走位':'Esc · 返回走位'}</button></div><p>${esc(npc.description)}</p>`+
        (npc.id==='lumina'?bondConversation():'')+
        (run.status==='shop'?`<div class="shop-caption">${run.player.gold} 金幣 · 走到出口可離開商店</div>${choiceMarkup(run.shop || [],'buy')}`:
        `<div class="npc-help"><b>${npc.companionRole?'冒險隊伍 · 最多四人':'旅人的善意'}</b><p>${esc(npc.helpDescription)}</p>${npc.companionRole?`<p class="recruitment-rule">招募條件：${esc(recruitment.requirement)}${recruitment.ok?'<br>'+esc(recruitment.reason):''}</p>`:''}<button class="primary" data-action="helpNpc" ${helped || !recruitment.ok?'disabled':''}>${helped?'本次幫助已領取':npc.companionRole?'邀請同行':'接受幫助'}</button></div>`)+
        (companion?`<div class="companion-release"><small>同行 ${run.companions.length} / 4 · ${esc(companion.name)}（先讓這位返回營地）</small><button class="secondary" data-action="dismissCompanion">讓旅伴返回營地</button></div>`:'')+
        (helped?'<p class="npc-peace">已選擇和平相助，這次相逢不再發起挑戰。返回場景後，走到出口繼續。</p>':
        `<form id="npcChallengeForm" class="npc-challenge" autocomplete="off"><div><b>挑戰 ${esc(npc.name)}</b><p>${esc(npc.challengeDescription || '將立即進入雙階段 Boss 戰；失敗會結束本次冒險。')}</p><p>勝利專屬戰利品：<strong>${esc(npc.lootName)}</strong></p>${run.companions.some(c=>c.id===npc.id)?`<p class="challenge-warning">${esc(npc.name)}正與你同行；宣戰後會離開隊伍，之後要再次相遇才能重新邀請。</p>`:''}<label for="npcChallengeInput">輸入 <code>${esc(npc.challengeWord)}</code>，向對方宣戰</label></div><div class="challenge-input-row"><input id="npcChallengeInput" name="challenge" aria-label="挑戰文字" placeholder="${esc(npc.challengeWord)}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="40"><button type="submit" class="secondary danger">發起 Boss 挑戰</button></div></form>`);
      $('conversationClose').onclick=closeConversation;bindStoryLinks(area);
      if($('npcChallengeForm'))$('npcChallengeForm').onsubmit=event=>{event.preventDefault();doAction('challengeNpc',$('npcChallengeInput').value);};
    }else{
      const [title,detail]=sceneGuide();
      const preview=target && ['battle','elite'].includes(target.routeType)?floorBrief():null;
      const targetDescription=target?[target.description,preview?.detail].filter(Boolean).join(' '):touchLayout?'拖曳左側搖桿移動，靠近後點「互動」。':'WASD／方向鍵移動；持有迅風羽或雷步印才可按 Space 衝刺。';
      const trophy=run.status==='reward' && run.npc?.defeated ? Engine.RELICS[Engine.NPCS[run.npc.id]?.lootId] : null;
      area.innerHTML=`<div class="action-heading"><h3>${esc(title)}</h3><span class="pill">${touchLayout?'走近 · 點互動':'走近 · E 互動'}</span></div><p>${esc(detail)}</p>${trophy?`<div class="special-loot"><span>✦ NPC 專屬遺物 · 已裝備</span><strong>${esc(trophy.name)}</strong><p>${esc(trophy.description)}</p></div>`:''}<div class="nearby-card ${target?'in-range':''}"><span>${target?'◇ 可互動':'↟ 前往場景中的標記'}</span><strong>${esc(target?.name || '移動角色，探索這個房間')}</strong><p>${esc(targetDescription)}</p></div><div class="scene-directory" aria-label="場景中的互動物件">${(scene?.objects || []).map(object=>`<span>${icon(npcIcons[object.npcId] || object.routeType || (object.kind==='reward'?'treasure':object.kind==='exit'?'route':object.kind))}${esc(object.name)}</span>`).join('')}</div>`;
    }
  }
  function choiceMarkup(list, method) {
    return `<div class="choices">${list.map((item,i)=>`<button class="choice ${item.cursed || Engine.RELICS[item.relicId]?.cursed?'cursed':''}" data-action="${method}" data-choice="${esc(item.id == null ? i : item.id)}" ${item.sold || (method==='buy' && item.price>run.player.gold)?'disabled':''}><span class="choice-icon">${icon(itemIcons[item.id] || item.type || item.kind || 'relic')}</span><strong>${esc(item.name || item.title || item.label || '神祕路線')}</strong><small>${esc(item.description || item.detail || '')}${method==='buy' && item.price != null ? `<br><span class="price">${item.sold?'已售出':item.price+' 金幣'}</span>`:''}</small></button>`).join('')}</div>`;
  }
  function renderAction() {
    if(explorationStatuses.includes(run.status))Explore.ensure(run);
    const signature = [run.status,run.encounter,run.enemy?.id,run.spell?.word,run.rewards?.map(x=>x.id).join(','),run.shop?.map?.(x=>`${x.id}:${x.sold}`).join(','),run.player.gold,run.exploration?.dialogId,explorationStatuses.includes(run.status)?Explore.nearest(run)?.id:'',run.npc?.helped,JSON.stringify(run.relationship),JSON.stringify(run.bondQuest),run.npc?.giftsGiven,run.npc?.talked].join('|');
    if (signature === actionSignature) {liveCombat();return;}
    actionSignature = signature;
    const area = $('actionPanel');
    area.classList.remove('conversation-panel');
    area.classList.toggle('combat-panel',run.status==='combat');area.classList.toggle('is-chanting',chanting && run.status==='combat');
    if (run.status === 'combat') {
      const spell = syncChantTarget(), enemy = run.enemy, typed=$('spellInput')?.value || '';
      area.innerHTML = `<div class="enemy-intent"><span id="enemyIntent"></span><b id="intentTime"></b></div><div class="meter enemy-meter"><i id="intentBar"></i></div><div class="spell-row" data-element="${spellIcon(spell)}"><span class="spell-emblem">${icon(spellIcon(spell))}</span><div class="spell-copy"><div class="spell-word" id="spellWord">${esc(spell.word)}</div><div class="spell-meaning">${esc(spell.zh || '')}</div></div><div class="spell-type">${esc(spellTypes[spell.type]||'魔法咒語')}<br><small>${esc(spell.description||'')}</small></div></div><div id="inlineQte" class="inline-qte" hidden><div class="qte-top"><b>✦ 咒語連鎖</b><span id="inlineQteTime"></span></div><div class="qte-letters" id="inlineQteLetters" aria-hidden="true"></div><p id="inlineQteHint" role="status" aria-live="polite"></p></div><form class="spell-form" id="spellForm" autocomplete="off"><input id="spellInput" name="spell" aria-label="輸入咒語" placeholder="按 Enter 開始詠唱…" ${chanting?'':'readonly'} autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" inputmode="text" enterkeyhint="send" maxlength="80"><button class="primary" type="submit">施法 ↵</button></form>`;
      const ritualTrack=document.createElement('div');ritualTrack.id='ritualTrack';ritualTrack.className='ritual-track';ritualTrack.hidden=true;area.prepend(ritualTrack);
      $('spellForm').onsubmit = event => {event.preventDefault();cast();};
      $('spellInput').oninput = event=>{if(!event.isComposing)paintLetters(true);};
      $('spellInput').oncompositionend=()=>paintLetters(true);
      $('spellInput').readOnly=touchLayout || !chanting;
      $('spellInput').value=typed;
      $('spellInput').setAttribute('aria-label',spell.ritual?'輸入第 '+(spell.ritual.index+1)+' 組封咒':'輸入咒語');
      $('spellInput').onfocus=()=>{if(touchLayout){$('spellInput').blur();return;}if(!chanting)setChant(true);};
      previousTyped=typed;paintLetters();
      liveCombat();
    } else if (explorationStatuses.includes(run.status)) {
      renderExploration(area);
    } else {
      const won = run.status === 'won', stats=run.stats || {};
      area.innerHTML = `<div class="action-heading"><h3 class="end-title">${won ? '封印已解開，星空重新亮起。' : '火光熄滅，文字仍在。'}</h3></div><p>${won ? '你穿越了符文地牢。這段旅程的每個字，都成了你的力量。' : '這次冒險結束了。帶著記住的咒語，下次再走得更遠。'}${run.practice ? '（練習模式）' : ''}</p><div class="end-stats"><div><b>${Math.min(Engine.getCampaignLength(run),run.encounter+1)}</b><span>抵達關卡</span></div><div><b>${stats.casts ?? stats.correct ?? 0}</b><span>成功施法</span></div><div><b>${run.relics.length}</b><span>獲得遺物</span></div></div><button class="primary" id="returnLobby">回到地牢入口</button>`;
      $('returnLobby').onclick = exitRun;
      settleRun();
    }
    area.querySelectorAll('[data-action]').forEach(button=>{button.onclick=()=>doAction(button.dataset.action,button.dataset.choice);});
    syncPause();
  }
  function paintLetters(fromInput=false) {
    if (run?.status!=='combat' || !$('spellInput')) return;
    const target=syncChantTarget(),typed=$('spellInput').value,state=Chant.feedback(previousTyped,typed,target.word);
    const curse=window.DungeonBossDisruption?.active(run);
    const visual=(letter)=>curse?.kind==='veil'&&letter.state!=='correct'?'•':curse?.kind==='steal'?'✖':letter.char;
    const display=char=>char===' '?'␣':char;
    $('spellWord').innerHTML=state.letters.map(letter=>`<span class="${letter.state==='correct'?'matched':letter.state==='wrong'?'wrong':'pending'}">${esc(visual(letter))}</span>`).join('');
    const keys=state.letters.map(letter=>`<span class="qte-letter ${letter.state}">${esc(display(visual(letter)))}</span>`).join('')+(state.extra?`<span class="qte-letter wrong">+${[...state.extra].length}</span>`:'');
    $('qteLetters').innerHTML=keys;if($('inlineQteLetters'))$('inlineQteLetters').innerHTML=keys;
    $('qteNext').textContent=state.complete?'↵':curse?.kind==='veil'?'?':curse?.kind==='steal'?'✖':display(state.next || '⌫');
    $('qteProgress').style.width=(state.progress*100)+'%';$('qteProgressText').textContent=state.matched+' / '+state.letters.length;
    $('qteHint').textContent=curse?.kind==='veil'?'盲頁霧：字符被遮蔽，記住先前的字或等待霧散':curse?.kind==='steal'?'首領正在使用你的咒語，等待它歸還':state.complete?(target.ritual?'封咒完成 · 自動接續下一組':'咒語完成！按 Enter 或「施法」'):state.extra?'刪除多出的字母，再施法':state.wrong?'第 '+(state.index+1)+' 個字母應為 '+display(state.next)+'，請刪除修正':state.kind==='corrected'?'已修正 · 繼續輸入':state.matched?'命中！繼續輸入下一鍵':target.ritual?'第 '+(target.ritual.index+1)+' / 3 組 · 依序輸入，完成自動確認':'依序輸入亮起的字母';
    if($('inlineQteHint'))$('inlineQteHint').textContent=$('qteHint').textContent;
    if($('inlineQte')){$('inlineQte').classList.toggle('qte-invalid',state.wrong);$('inlineQte').classList.toggle('qte-ready',state.complete);}
    $('chantQte').classList.toggle('qte-ready',state.complete);$('chantQte').classList.toggle('qte-invalid',state.wrong);
    $('chantQte').dataset.state=state.complete?'ready':state.wrong?'wrong':'typing';
    $('chantQte').style.setProperty('--chant-progress',String(state.progress || 0));
    $('actionPanel').style.setProperty('--chant-progress',String(state.progress || 0));
    $('spellInput').setAttribute('aria-invalid',state.wrong?'true':'false');
    if(fromInput && chanting && state.kind!=='idle'){
      $('chantQte').classList.remove('qte-hit','qte-miss');
      $('chantQte').classList.add(state.kind==='wrong'?'qte-miss':'qte-hit');qtePulseUntil=performance.now()+180;
      if(state.kind==='wrong')tone('chant-wrong');
      else if(state.kind==='ready')tone('chant-ready',{step:Math.max(0,state.matched-1)});
      else if(state.matched>0)tone('chant-letter',{step:state.matched-1});
    }
    previousTyped=typed;
    paintTouchSpell();
    if(fromInput && chanting && target.ritual && state.complete)cast();
  }
  function cast() {
    if(!run || run.status!=='combat' || paused || busy || persistenceBroken)return;
    if(run.arena?.player.staggerTime>0 || run.arena?.introRemaining>0){notify(run.arena.introRemaining>0?'首領正在登場，準備迎戰。':'受擊硬直中，站穩後再施法。');return;}
    const priorTarget=chantTargetKey,target=syncChantTarget(),input=$('spellInput'), text=input.value;
    // An input submitted as the ritual expires must not cast the restored ordinary spell.
    if(priorTarget.startsWith('ritual:') && !target.ritual){paintLetters();return;}
    if(!text.trim()){setChant(true);return;}
    paintLetters();
    if(target.ritual){
      const result=Arena.submitInterrupt(run,text);
      if(result.ok){
        if(result.completed){
          tone('seal-complete');
          notify(result.message || '三重封咒成功！首領失衡，立即反擊。');
          $('castFeedback').textContent='✦ 三重封咒成功 · 反擊！';castFeedbackUntil=performance.now()+1100;
          setChant(false);renderer.burst('shield');actionSignature='';render();$('arena').focus({preventScroll:true});
        }else{
          tone('seal-step');
          notify('第 '+result.index+' 組封咒完成，繼續下一組！');
          syncChantTarget();paintLetters();renderDuelHUD();updateArenaHUD();
        }
      }else{notify(result.message || '封咒字母還差一點，修正後繼續。',true);tone('error');input.setAttribute('aria-invalid','true');}
      persist();return;
    }
    if(window.DungeonBossDisruption?.blocksCast(run)){notify('咒語正被首領竊取，閃避追擊後會自動歸還。');return;}
    const type=run.spell.type, result=Arena.cast(run,text);
    if(result?.clash){setChant(false);renderBossSpell();}
    notify(result.message || (result.ok?'咒語施放成功。':'拼寫還差一點，請修正後再試。'),!result.ok);
    if(result.ok){
      $('castFeedback').textContent=result.counter?(result.perfect?'✦ 精準反擊 ×2！':'✦ 收勢反擊 ×1.55！'):result.guarded?'首領護勢中 · 等待反擊空檔':result.fast?'✦ 迅捷施法！':'✦ 施法成功！';castFeedbackUntil=performance.now()+850;
      setChant(false);renderer.burst(type);
      tone(result.fast?'fast-cast':type==='signature'?'signature-cast':run.spell?.root||run.spell?.name==='詞源飛彈'?'root-cast':type==='shield'?'shield-up':type);
      if(run.player.combo>=2)tone('combo',{combo:run.player.combo});
      actionSignature='';render();$('arena').focus({preventScroll:true});
    }
    else {tone('error');$('spellInput')?.setAttribute('aria-invalid','true'); if(run.status!=='combat'){setChant(false);render();}else if(result.message?.includes('射程') || result.message?.includes('下一波')){setChant(false);$('arena').focus({preventScroll:true});}else renderVitals();}
    persist();
  }
  function liveCombat() {
    if(run.status!=='combat' || !$('enemyIntent'))return;
    const enemy=run.enemy,intent=enemy.intent;
    const ritual=activeInterrupt(),duel=duelPresentation(),action=duel.action;
    $('enemyIntent').textContent=ritual?`${enemy.name} · ${ritual.name} · 三組封咒阻止重創`:action || duel.counter>0?`${enemy.name} · ${action?.name || '反擊時機'}${duel.total>1?' · '+duel.index+'/'+duel.total+' 招':''} · ${duel.label}`:`${enemy.name} · ${intent.name} · 留意地面預警`;
    $('intentTime').textContent=Math.max(0,ritual?.remaining ?? (action || duel.counter>0?duel.remaining:intent.remaining)).toFixed(1)+' 秒';
    $('intentBar').style.width=Math.max(0,Math.min(100,ritual?ritual.remaining/ritual.duration*100:action || duel.counter>0?duel.progress*100:intent.remaining/intent.duration*100))+'%';
    $('bossBanner').hidden=enemy.kind!=='boss';
    if(enemy.kind==='boss' && $('bossFace').dataset.face!==(enemy.npcId || enemy.id)){$('bossFace').dataset.face=enemy.npcId || enemy.id;$('bossFace').style.cssText=window.DungeonModels?.portraitStyle?.(enemy.npcId || enemy.id) || 'display:none';}
    $('bossName').textContent=enemy.name;$('bossPhase').textContent=enemy.phase===2?'Ⅱ · 狂怒覺醒':'Ⅰ · 封印守衛';
    const bossIdentity=$('bossIdentityHint'),bossProfile=window.DungeonBossIdentity?.profile(run);
    if(bossIdentity){
      bossIdentity.hidden=enemy.kind!=='boss'||!bossProfile;
      if(bossProfile){
        const key=window.DungeonBossIdentity.identity(run)+':'+enemy.phase;
        if(bossIdentity.dataset.key!==key){
          bossIdentity.dataset.key=key;
          bossIdentity.innerHTML='<b>✦ '+esc(bossProfile.title)+'</b><span class="boss-description">'+esc(bossProfile.special)+'</span><span class="counter">　破解：'+esc(bossProfile.counter)+'</span>';
          bossIdentity.title=bossProfile.special+'｜破解：'+bossProfile.counter+(enemy.phase===2?'｜二階：'+bossProfile.phase2:'');
        }
      }
    }
    $('bossHealth').textContent=`${Math.ceil(enemy.hp)} / ${enemy.maxHp}${enemy.shield?' · 護盾 '+enemy.shield:''}`;
    $('bossHealthBar').style.width=Math.max(0,enemy.hp/enemy.maxHp*100)+'%';$('bossBanner').dataset.phase=String(enemy.phase || 1);
    $('arenaCaption').textContent=enemy.tutorial?(run.arena?.casts>0?'✦ 很好！紅色預警出現時走開，靠近敵人再詠唱。':(touchLayout?'✦ 新手引導：左手拖曳走位 → 點「詠唱」→ 依序點亮起的符文':'✦ 新手引導：WASD 移動 → Enter 詠唱輸入單字 → Enter 施法（詠唱中可用方向鍵走位）')):'';
    updateArenaHUD();
  }
  function renderVitals() {
    const player=run.player;
    $('hpText').textContent=`${Math.ceil(player.hp)} / ${player.maxHp}`;
    $('hpBar').style.width=Math.max(0,player.hp/player.maxHp*100)+'%';
    $('shieldText').textContent=Math.ceil(player.shield);$('goldText').textContent=player.gold;$('comboText').textContent='× '+player.combo;
  }
  function renderSidebar() {
    // Cheap signature from primitives instead of stringifying whole objects.
    const key=[run.status,run.encounter,paused?1:0,
      (run.queue||[]).map(s=>s.word).join(','),
      (run.inventory||[]).map(i=>i.id+':'+i.count).join(','),
      (run.relics||[]).map(r=>r.id).join(','),
      run.relationship?Object.values(run.relationship).map(v=>typeof v==='object'?(v?.affinity??''):v).join(','):''].join('|');
    if(key===sidebarSignature)return; sidebarSignature=key;
    const queue=run.queue || [];
    const inventory=run.inventory || [];
    const relics=run.relics || [];
    $('sidebar').innerHTML = panel('接下來的咒語',`<div class="queue-list">${queue.length?queue.map(spell=>`<div class="queue-item"><span class="queue-icon" data-element="${spellIcon(spell)}">${icon(spellIcon(spell))}</span><div><b>${esc(spell.word)}</b><small>${esc(spell.zh)} · ${esc(spellTypes[spell.type]||'魔法')}</small></div></div>`).join(''):'<p>進入戰鬥後，咒語會在這裡浮現。</p>'}</div>`) + panel('冒險行囊',`<div class="bag-items">${inventory.filter(item=>item.count>0).map(item=>`<button class="bag-item" data-item="${esc(item.id)}" ${((item.id!=='potion' && run.status!=='combat') || ['won','lost'].includes(run.status) || paused)?'disabled':''} title="${esc(item.description)}"><span class="item-emblem">${icon(itemIcons[item.id] || 'relic')}</span><span><b>${esc(item.name)}</b><small>${esc(item.description)}</small></span><span class="quantity">×${item.count}</span></button>`).join('') || '<p>行囊空了。到商店或寶箱找找補給。</p>'}</div><p class="card-effect">點擊道具使用；藥水可在探索時補血。</p>${relics.length?`<div class="panel-title" style="margin:20px 0 8px"><h3>${icon('relic')}已裝備遺物</h3><span>自動生效</span></div>${relics.map(item=>`<span class="relic-tag ${Engine.RELICS[item.id]?.cursed?'cursed':''}" title="${esc(Engine.RELICS[item.id]?.description || item.description)}">${esc(item.name||item.id)}</span>`).join('')}`:''}`) + panel('本層情報',expeditionNotes()) + bondSummary() + `<section class="side-panel"><div class="panel-title"><h2>${icon('route')}旅途紀錄</h2><span>${run.practice?'練習':'自動保存'}</span></div><div id="logList"></div><button class="quiet-button danger" id="abandonRun">結束這次冒險</button></section>`;
    $('sidebar').querySelectorAll('[data-item]').forEach(button=>button.onclick=()=>doAction('useItem',button.dataset.item));
    bindStoryLinks($('sidebar'));
    $('abandonRun').onclick=()=>confirmAbandon(false); logSignature='';renderLog();
  }
  function renderLog() {
    const list=$('logList');if(!list)return;
    const logs=run.log || [],count=Math.min(3,logs.length);
    let key='';for(let i=0;i<count;i++){const item=logs[i];key+=(typeof item==='string'?item:item.message||item.text||'')+'\n';}
    if(key===logSignature)return;logSignature=key;
    // Incremental: reuse existing line nodes, only touch changed text.
    while(list.children.length>count)list.lastElementChild.remove();
    for(let i=0;i<count;i++){
      const item=logs[i],text=typeof item==='string'?item:item.message||item.text||'';
      let node=list.children[i];
      if(!node){node=document.createElement('div');node.className='log-line';list.appendChild(node);}
      if(node.textContent!==text)node.textContent=text;
    }
  }
  function render() {
    if(!run)return;
    document.body.classList.add('in-run');
    if(run.status==='combat')Arena.ensure(run);else{chanting=false;clearMovement();Explore.ensure(run);}
    $('modeLabel').textContent=(run.practice?'練習':'正式')+' · '+(difficultyNames[run.difficulty] || '標準');
    $('chapterLabel').textContent='CHAPTER '+['I','II','III','IV'][Math.min(3,run.region)];
    $('regionLabel').textContent=run.regionName || names[run.region];
    $('floorLabel').textContent=String(Math.min(Engine.getCampaignLength(run),run.encounter+1)).padStart(2,'0')+' / '+Engine.getCampaignLength(run);
    $('arenaCaption').hidden=false;
    if(run.status!=='combat') {hideGuardianHud();textIfChanged('arenaCaption',sceneCaption(null));}
    $('inventoryButton').hidden=false;
    renderVitals();renderAction();renderSidebar();renderLog();renderParty();renderStory();journey();syncPause();updateArenaHUD();renderBossSpell();syncAudio();presentation();
  }
  async function settleRun() {
    if(finished)return true;
    if(settlementPromise)return settlementPromise;
    if(run.practice){finished=true;return true;}
    if(persistenceBroken)return false;
    settlementPromise=(async()=>{
      const result=await Storage.finishRun(receipt.id,{won:run.status==='won',shards:0,floor:Math.min(Engine.getCampaignLength(run),run.encounter+1)},run);
      if(!result.ok){storageFailure(result);return false;}
      finished=true;return true;
    })();
    const ok=await settlementPromise;settlementPromise=null;return ok;
  }
  async function exitRun() {
    if(busy)return;busy=true;
    try {
      if(run && !run.practice && receipt){if(!(await settleRun()) || persistenceBroken)return;const result=await Storage.abandonRun(receipt.id);if(!result.ok){storageFailure(result);return;}}
      saved=await Storage.load();lobby();notify('');
    }finally{busy=false;}
  }
  function inventoryMarkup() {
    const items=(run.inventory||[]).filter(item=>item.count>0);
    const relics=run.relics||[],companions=run.companions||[],fallen=run.fallenCompanions||[];
    const school=window.DungeonCombatArts?.get(run),card=run.card||{};
    const relicEntries=relics.map(item=>{
      const detail=Engine.RELICS[item.id]||item,curse=!!detail.cursed;
      return '<article class="bag-entry'+(curse?' cursed':'')+'"><span class="bag-symbol">'+esc(item.icon||detail.icon||'✧')+'</span><div class="bag-info"><b>'+esc(detail.name||item.id)+'</b><small>'+esc(detail.description||'自動生效的遺物')+'</small></div>'+(curse?'<span class="bag-count">詛咒</span>':'')+'</article>';
    }).join('');
    const itemEntries=items.map(item=>'<article class="bag-entry"><span class="bag-symbol">'+icon(itemIcons[item.id]||'bag')+'</span><div class="bag-info"><b>'+esc(item.name||item.id)+'</b><small>'+esc(item.description||'冒險消耗品')+'</small></div><span class="bag-count">×'+Math.max(0,Number(item.count)||0)+'</span></article>').join('');
    const partyEntries=companions.map(c=>'<article class="bag-entry"><span class="bag-symbol">'+portraitCanvas(c.id)+'</span><div class="bag-info"><b>'+esc(c.name||c.id)+'</b><small>'+esc(c.trait||'同行旅伴')+' · '+esc(window.DungeonCompanionAI?.LABELS[c.behavior]||'護衛')+' · HP '+Math.round(c.hp??c.maxHp??0)+'/'+Math.round(c.maxHp||0)+'</small></div></article>').join('');
    const cardTitle=esc(card.word||'未選擇'),zh=esc(card.zh||''),rarity=esc(card.rarity||'N');
    const stats='<div class="bag-overview"><div class="bag-stat"><b>'+relics.length+'</b><small>已裝備遺物</small></div><div class="bag-stat"><b>'+items.reduce((sum,item)=>sum+(Number(item.count)||0),0)+'</b><small>消耗品數量</small></div><div class="bag-stat"><b>'+Math.round(run.player?.gold||0)+'</b><small>持有金幣</small></div></div>';
    return stats+'<h3 class="bag-head">'+icon('spell')+' 本命卡片與戰鬥流派</h3>'+
      '<div class="bag-loadout">'+icon('signature')+'<div><b>'+cardTitle+' · '+rarity+(school?' / '+esc(school.name):'')+'</b><small>'+zh+(school?' · '+esc(school.detail):'')+'</small></div></div>'+
      '<h3 class="bag-head">'+icon('relic')+' 已裝備遺物 <small>自動生效 · '+relics.length+' 件</small></h3>'+
      (relics.length?'<div class="bag-grid">'+relicEntries+'</div>':'<div class="bag-empty">尚未取得遺物。戰勝首領或探索寶箱即可收集。</div>')+
      '<h3 class="bag-head">'+icon('bag')+' 消耗道具 <small>'+items.length+' 類</small></h3>'+
      (items.length?'<div class="bag-grid">'+itemEntries+'</div>':'<div class="bag-empty">目前沒有可用的道具。</div>')+
      '<h3 class="bag-head">'+icon('companion')+' 同行角色 <small>'+companions.length+' / 4 · 陣亡 '+fallen.length+'</small></h3>'+
      (companions.length?'<div class="bag-grid">'+partyEntries+'</div>':'<div class="bag-empty">尚未招募同行夥伴。</div>')+
      '<p class="bag-footnote">遺物與戰鬥流派會自動生效；使用藥水、炸彈等道具請回到戰場側欄或快捷欄。打開背包時冒險時間會暫停。</p>';
  }
  function openInventory(){
    const dialog=$('inventoryDialog');
    if(!run||!dialog||dialog.open||$('infoDialog').open)return;
    inventoryResume=!!navigable()&&!paused;
    if(chanting)setChant(false);
    paused=true;syncPause();if(run)renderSidebar();
    $('inventoryContents').innerHTML=inventoryMarkup();paintPortraits($('inventoryContents'));
    dialog.showModal();
  }
  function closeInventory(){if($('inventoryDialog')?.open)$('inventoryDialog').close();}
  $('inventoryButton').onclick=openInventory;
  $('immersiveInventory').onclick=openInventory;
  $('closeInventory').onclick=closeInventory;
  $('inventoryDialog').addEventListener('close',()=>{
    if(inventoryResume&&navigable()&&!persistenceBroken){
      paused=false;syncPause();renderSidebar();
      $('arena').focus({preventScroll:true});
    }
    inventoryResume=false;
  });
  function openDialog(html) {$('dialogContent').innerHTML=html;$('infoDialog').showModal();}
  function confirmAbandon(fromLobby) {
    if(run && !['won','lost'].includes(run.status)){paused=true;syncPause();}
    openDialog('<h2>結束這次冒險？</h2><p>結束後無法接續；已消耗的入場卡片不會退還。正式遠征已取得的禮物與好感會保留。</p><div class="action-buttons"><button class="primary" id="keepRun">保留進度</button><button class="secondary" id="confirmAbandon">結束冒險</button></div>');
    $('keepRun').onclick=()=>$('infoDialog').close();
    $('confirmAbandon').onclick=async()=>{
      if(busy)return;busy=true;
      try{
        if(!fromLobby && run && !run.practice){await persist();if(persistenceBroken)return;}
        const activeReceipt=fromLobby?saved?.active?.receipt:receipt;
        if(activeReceipt){if(!(await claimSession())){notify('另一個分頁正在冒險，請先關閉該分頁。',true);return;}const result=await Storage.abandonRun(activeReceipt.id);if(!result.ok){notify(result.error,true);return;}}
        $('infoDialog').close();saved=await Storage.load();lobby();notify('這次冒險已結束。');
      }finally{busy=false;}
    };
  }
  function help() {
    if(run){paused=true;syncPause();}
    openDialog('<h2>移動、閃避、詠唱</h2><ol><li><b>WASD／方向鍵移動：</b>繞過石柱、與近戰敵人保持距離。手機在左側移動區按住並拖曳，搖桿會在指尖附近出現；360 度走位，輕推慢走、推遠加速，放開即停止。</li><li><b>Space 衝刺：</b>沿移動方向快速位移，需先取得迅風羽或雷步印才會解鎖；短暫免疫碰撞傷害，冷卻 1.4 秒；不能穿越牆壁。冷卻即將結束前按下衝刺，可短暫緩衝並在就緒時出手。</li><li><b>Enter 詠唱：</b>敵人保持正常速度，依序輸入戰場提示的字母：下一鍵會亮起，打對變綠、打錯標紅；完成後再按 Enter 施法。施法後自動返回走位，也可按 Esc 取消詠唱。</li><li><b>手機符文施法：</b>點「詠唱」，依亮起的順序點 2～4 組符文，完成自動施放；不會開啟系統鍵盤。左手可持續拖曳搖桿，右手輸入符文，移動詠唱時保有 75% 移速。按衝刺可中斷詠唱並沿搖桿方向閃避，已輸入字母保留；完成施法也不會打斷左手走位。射程外會保留完整咒語，靠近後點「施放」。</li><li><b>凝時透鏡：</b>只有持有這件遺物時，詠唱才會消耗專注並放慢敵人。離開詠唱即可恢復專注；專注歸零後恢復即時戰鬥。受擊會短暫硬直並中斷詠唱，隨後有保護時間避免連續受創。命中與受擊都有鏡頭及支援裝置的觸覺回饋，可在聲音設定關閉手機震動。</li><li><b>看清預警：</b>紅色地面標記會在短暫延遲後造成傷害。用走位離開，或衝刺穿過彈幕。</li><li><b>三重封咒：</b>首領蓄力強咒時，點首領提示或按詠唱，連續輸入三組短咒。每組輸入正確便自動確認並接續；手機沿用符文鍵。完成三組會打斷強咒並讓首領失衡，逾時將承受重創。封咒倒數不受詠唱慢時影響；暫停仍會停止倒數。</li><li><b>近戰首領：</b>觀察蓄勢、出手、連段與收招。不要一見抬手就連續衝刺，抓準攻擊命中的時機閃避；首領收招或失衡時再施法反擊。預設詠唱不會減速，只有凝時透鏡可放慢攻勢。沒有衝刺時，請利用移動和地形離開預警範圍。</li><li><b>靠近再施法：</b>咒語自動鎖定射程內最近的敵人；每五次成功施法輪到卡片奧義。</li></ol><h3>18 位 Boss 專屬領域</h3><p>每位 Boss 都有自己的特殊場地與破解方式。荊棘王庭的藤蔓會逐步蔓延，正確施法能清除靠近玩家的藤蔓；千面鏡獸會在四面鏡子間穿梭，出口會先發光約 0.85 秒。記憶系敵人會重放你的舊位置，藥園與月花領域能拾取治癒花。按頁面下方「遺物與魔物圖鑑」可閱讀 18 位角色的詳細打法。</p><h3>高速近戰、廣域法術與法術對決</h3><p>近戰 Boss 會快速貼近玩家，透過清楚的抬手方向與固定的連段套路進行攻擊；必須看準衝刺時機與收招反擊。法術型 Boss 有英文吟唱字符條，會依屬性施展大範圍魔法，包括落星、禁錮、護盾、召喚、回復與推移法術；每次保留可閃避的預警空隙。當你成功施放與 Boss 相同類型（攻擊、護盾、治療、奧義）的法術時，會觸發法術對決；電腦快速按 Space 或 F（3 秒內依難度 8／12／17 次），手機連點中央的「法術對決」按鈕（觸控門檻較低，3.5 秒內 7／10／13 次），倒數前打滿目標次數便能擊破 Boss 並獲得反擊空檔。探索奇遇、戰利品與商店有機會取得封咒破針，Boss 正在施法時可用快捷按鈕立即打斷並創造反擊機會。</p><h3>首領施法干擾與背包</h3><p>部分首領會施展斷字斬、盲頁霧、亂序風或咒語竊取，地面有預警；離開標記範圍或衝刺可躲避。斷字斬會砍掉已輸入的後半段字符；盲頁霧遮蔽未完成的字符；亂序風將文字吹散並推動角色；咒語竊取會短暫封鎖該組咒語，並以回聲攻擊反制，時間結束後原咒語自動歸還。按 B 或點「背包」查看本命卡、裝備遺物和道具，檢視時會暫停戰鬥。</p><h3>走近互動與旅途 NPC</h3><p>探索時用 WASD 或方向鍵走近傳送門、祭壇、營火或 NPC，按 E／Enter 互動；手機點「互動」。商店也要先走近商人才能購物。交談時按 Esc 返回場景，走到出口繼續。</p><p>旅途中可能遇見療癒師、鍛造師、製圖師、擺渡人，以及三位可招募的旅伴：燈旅精靈提供護盾、回聲學徒延遲模仿成功咒語、紙甲衛士主動迎擊。最多可同時招募四位夥伴；每人有不同個性，可能自行探索、走失、撤退、誤傷隊友或陣亡；隊友陣亡後本趟無法再次招募。路米需要交付一瓶藥水；伊可需要本趟成功施法十次；折鋒需要古龍鱗片或擊敗過首領；露米娜需要好感二十。交談時可讓現任旅伴返回營地，再邀請另一位。舊存檔的額外旅伴會留在候補名單，候補不會參戰。交談後可接受一次幫助，或輸入畫面指定文字發起雙階段 Boss 挑戰。商人同樣可被挑戰；NPC 的生命、攻勢和傷害比一般首領更高，擊敗必得專屬遺物。接受幫助後，本次相遇不能再挑戰。</p><h3>詛咒物品</h3><p>咒血棘冠讓傷害增加但治療減半；空鐘契幣提高金幣收益，也提高承受傷害；裂魂星核強化本命咒語，但扣除生命上限。購買及拾取前都會顯示代價。營火可花費 35 金幣解除最先取得的一件詛咒，佔用這次營地選擇。</p><h3>房間與遺物</h3><p>新遠征穿過四個區域、24 個節點，每區第六節點為首領。舊存檔保留原有 12／18 節點進度。新遠征每區從兩位首領中隨機選出一位；一般戰鬥隨機搭配房間、配置與敵群編隊。疾風讓敵人更快但增加金幣，護佑給予開場護盾，豐饒讓敵人更耐打也帶來更多金幣。地形、首領與相逢位置會保存在本次旅圖，讀檔不會重抽。走近戰鬥入口可看本層情報，全螢幕時也可在手札查看。戰利品三選一，移速、連鎖、衝刺與緩速遺物可以搭配。</p><h3>手機橫向全螢幕</h3><p>手機開始或接續冒險時會自動開啟滿版遊玩，請橫放手機。戰場鋪滿畫面，左下是浮動搖桿，右下是施法、閃避與藥水；符文只在詠唱時展開，上方保留暫停、手札、配樂與離開。支援的瀏覽器會進入原生全螢幕並嘗試鎖定橫向，其他瀏覽器使用滿版配置。按「離開」恢復一般版面後，不會自行反覆切回全螢幕；可再點展開圖示進入。</p><h3>配樂、暫停與接續</h3><p>開始或接續冒險時啟動聲音；「聲音設定」可獨立關閉背景配樂並保留戰鬥音效。手機切回遊戲後，點操作鍵或「恢復聲音」即可重新啟動音訊。八位可能遇見的主線 Boss 與九位 NPC 首領各有獨立主題曲，第二階段切換狂怒變奏。登場、攻擊與死亡都有對應特效；系統「減少動畫」設定會抑制震動。按 Esc 暫停；切換分頁也會自動暫停。正式冒險會保存位置與進度，重新整理可接續。</p><h3>星痕奇遇</h3><p>岔路可能出現六種隨機奇遇：餘火誓壇、月露井、無主行囊、逆寫石碑、墜星許願台與未寄星箋。走近物件先看代價和獎勵，再按互動作出選擇；每次只能選一項，也可以從出口直接離開。奇遇與石碑遺物保存在當次進度中，讀檔不重抽。</p><h3>星露法師與羈絆</h3><p>24 歲的露米娜正在尋回失落星圖。戰鬥與寶箱可能獲得禮物，走近她交談、贈禮，每次相逢最多送三件。好感 45 解鎖三幕星約冒險；完成後、好感 75，可主動告白。正式遠征的禮物、好感與回憶會跨局保存，練習模式僅體驗，離開後不累計。星露手札可回看已解鎖的故事。</p><h3>卡片與難度</h3><p>正式入場消耗 1 張收藏卡；練習免費。故事難度降低空間傷害，試煉提高傷害與彈速。失敗不退卡；道具、金幣與遺物只屬於本次冒險。</p>');
  }
  const BEASTS = [
    ['slime','墨滴史萊姆','打翻的墨水學會了彈跳。撲過來之前，會先把自己壓扁。'],
    ['moth','噬字飛蛾','啃食書頁上的字，翅膀上的眼紋是牠吃下的句點。'],
    ['mushroom','孢子書靈','抱著一本永遠讀不完的書，用孢子當書籤。'],
    ['wisp','失語月靈','忘了怎麼說話的月光，只剩下冰冷的吐息。'],
    ['knight','空頁守衛','盔甲裡沒有人，只有一張還沒寫字的誓約。'],
    ['eye','凝視魔眼','禁書區的管理員，盯住誰就記住誰。'],
    ['shade','失名幽影','名字被遺忘後留下的輪廓，仍在尋找自己。'],
    ['golem','黑曜碑衛','刻著舊王咒文的石碑，起身時連地面都會震動。'],
    ['raven','終章渡鴉','叼走故事的最後一頁，所以沒有人知道結局。'],
    ['stardust','碎誓星塵','沒有兌現的願望，碎成了會咬人的星星。'],
    ['starling','月羽星雀','羽毛沾著月光，俯衝時會拖出一道銀線。'],
    ['astrolabe','失序星儀','指針各走各的，每一圈都預言不同的明天。']
  ];
  function codex() {
    if(run){paused=true;syncPause();}
    const relics=catalogValues(Engine.RELICS),items=catalogValues(Engine.ITEMS),regions=catalogValues(Engine.REGIONS);
    const bossGuide=regions.map((region,i)=>`<h3>${esc(region.name)} · 每次遇見一位</h3><div class="codex-grid">${(Engine.BOSS_POOLS?.[i] || [region.boss]).map(id=>Engine.BOSSES?.[id]).filter(Boolean).map(boss=>`<div class="codex-item"><b>${esc(boss.name)}</b><p>${esc(boss.description)}</p></div>`).join('')}</div>`).join('');
    const domainGuide='<h3>18 位 Boss 的專屬場景與破解攻略</h3><p>每位首領都有特殊領域、戰鬥規則、第二階段的變化，以及不同的反制方式。NPC 也能成為雙階段挑戰首領。</p><div class="boss-domain-grid">'+Object.entries(window.DungeonBossIdentity?.PROFILES||{}).map(([id,p])=>'<article class="boss-domain-entry">'+face(id,'float')+'<h4>'+esc(p.name)+' <span class="role">｜'+esc(p.role)+'</span></h4><p><b>'+esc(p.title)+'：</b>'+esc(p.special)+'</p><p><strong>破解：</strong>'+esc(p.counter)+'</p><p><strong>第二階段：</strong>'+esc(p.phase2)+'</p></article>').join('')+'</div>';
    const beastGuide='<h3>沿途的魔物</h3><div class="codex-grid">'+BEASTS.map(([id,name,note])=>'<div class="codex-item">'+face(id,'float')+'<b>'+esc(name)+'</b><p>'+esc(note)+'</p></div>').join('')+'</div>';
    const omenGuide='<h3>本層星象</h3><div class="codex-grid">'+Object.values(Engine.OMENS || {}).map(omen=>`<div class="codex-item"><b>${esc(omen.name)}</b><p>${esc(omen.description)}</p></div>`).join('')+'</div>';
    const eventGuide='<h3>六種星痕奇遇</h3><div class="codex-grid">'+Object.values(Engine.EVENTS).map(room=>`<div class="codex-item"><b>${esc(room.name)}</b><p>${esc(room.description)}</p>${room.choices.map(choice=>`<p><strong>${esc(choice.name)}</strong>：${esc(choice.description)}</p>`).join('')}</div>`).join('')+'</div>';
    const roomGuide='<h3>'+Arena.ROOMS.length+' 種戰鬥房間</h3><div class="room-codex">'+Arena.ROOMS.map(room=>`<div class="codex-item"><b>${esc(room.name)}</b><p>${esc(room.description)}</p></div>`).join('')+'</div>';
    openDialog(`<h2>地牢見聞錄</h2><p>新遠征為每區選出一位封印守護者；每位都有獨立場地、登場與死亡演出、招式、第二階段與配樂。已開始的舊遠征沿用原本的首領。</p><h3>讀招、閃避與破咒</h3><p>首領腳下會標示蓄勢、出手、收招與反擊窗口。近戰首領會使用有節奏的連段，利用走位離開攻擊軌跡；獲得衝刺遺物後可抓準命中時機閃避，在收招空檔施法。強咒蓄力會改為三重封咒：依序完成畫面的三組短咒可讓首領失衡，倒數結束前未完成則會受到重創。三組封咒共用倒數，不會消耗原本排定的咒語。</p>${bossGuide}${domainGuide}${beastGuide}${omenGuide}${roomGuide}${eventGuide}<h3>旅途中的九位角色</h3><div class="codex-grid">${catalogValues(Engine.NPCS).map(npc=>`<div class="codex-item">${face(npc.id,'float')}<b>${esc(npc.name)} · ${esc(npc.title)}</b><p>${esc(npc.helpDescription)}</p><p>挑戰文字：${esc(npc.challengeWord)}<br>特殊戰利品：${esc(npc.lootName)}</p></div>`).join('')}</div><h3>旅途中的遺物</h3><div class="codex-grid">${relics.map(item=>`<div class="codex-item"><b>${esc(item.name)}</b><p>${esc(item.description)}</p></div>`).join('')}</div><h3>消耗道具</h3><div class="codex-grid">${items.map(item=>`<div class="codex-item"><b>${esc(item.name)}</b><p>${esc(item.description)}</p></div>`).join('')}</div>`);
  }
  $('pauseButton').onclick=togglePause;$('resumeButton').onclick=togglePause;$('helpButton').onclick=help;$('codexButton').onclick=codex;
  $('closeDialog').onclick=()=>$('infoDialog').close();
  $('storyButton').onclick=()=>openChronicle();$('storyRead').onclick=()=>openChronicle();
  function returnToArena(){if(navigable() && !paused && !chanting && !inConversation())$('arena').focus({preventScroll:true});}
  function audioSettings() {
    void unlockAudio();
    const resumeAfter=navigable() && !paused;
    if(run){paused=true;syncPause();}
    openDialog('<section class="audio-settings"><span class="eyebrow">SOUND OF THE JOURNEY</span><h2>聲音設定</h2><p id="audioState" role="status" aria-live="polite"></p><label><span><b>戰鬥聲音</b><small>開啟音訊；關閉時全部靜音</small></span><input id="audioMaster" type="checkbox"></label><label><span><b>背景配樂</b><small>關閉配樂仍保留施法、閃避與首領音效</small></span><input id="audioMusic" type="checkbox"></label><label for="audioVolume"><span><b>整體音量</b><small id="audioVolumeValue"></small></span><input id="audioVolume" type="range" min="0" max="100" aria-label="整體音量"></label><label for="qualitySelect"><span><b>畫質</b><small>自動會在幀率低落時減少粒子</small></span><select id="qualitySelect"><option value="auto">自動</option><option value="high">高</option><option value="low">省電</option></select></label><label><span><b>命中震動</b><small>支援裝置的觸覺回饋；系統減少動態時停用</small></span><input id="impactHaptics" type="checkbox"></label><button id="audioRetry" class="secondary wide" type="button">恢復聲音</button><p>手機切回遊戲後，點一下操作鍵即可重新啟動聲音。若仍無聲，請確認手機媒體音量與目前的耳機輸出。</p><button id="audioReturn" class="primary wide" type="button">返回遊戲</button></section>');
    const applyVolume=value=>{soundtrack.setVolume(Number(value)/100);$('musicVolume').value=String(value);$('audioVolumeValue').textContent=value+'%';saveAudioPreferences();paintAudioStatus();};
    $('audioVolume').value=String(Math.round(soundtrack.volume*100));$('audioVolumeValue').textContent=$('audioVolume').value+'%';
    $('audioMaster').onchange=event=>{audioEnabled=event.target.checked;void soundtrack.setEnabled(audioEnabled).then(paintAudioStatus);saveAudioPreferences();paintAudioStatus();};
    $('impactHaptics').checked=hapticsEnabled;
    $('impactHaptics').onchange=event=>{hapticsEnabled=event.target.checked;saveAudioPreferences();};
    $('audioMusic').onchange=event=>{musicEnabled=event.target.checked;soundtrack.setMusicEnabled(musicEnabled);saveAudioPreferences();void unlockAudio();paintAudioStatus();};
    $('audioVolume').oninput=event=>applyVolume(event.target.value);
    $('qualitySelect').value=qualityMode;
    $('qualitySelect').onchange=event=>{qualityMode=event.target.value;try{localStorage.setItem('wr_quality',qualityMode);}catch(e){}strain=0;calmFrames=0;qualityTier=0;demotions=0;applyQuality();};
    $('audioRetry').onclick=()=>{audioEnabled=true;if(soundtrack.volume===0){$('audioVolume').value='45';applyVolume(45);}saveAudioPreferences();void unlockAudio();paintAudioStatus();};
    $('audioReturn').onclick=()=>{void unlockAudio();$('infoDialog').close();if(resumeAfter && navigable() && !persistenceBroken){paused=false;syncPause();renderSidebar();}returnToArena();};
    paintAudioStatus();
  }
  $('soundButton').onclick=()=>{if(audioEnabled && !soundtrack.getStatus().running){void unlockAudio();return;}audioEnabled=!audioEnabled;void soundtrack.setEnabled(audioEnabled).then(paintAudioStatus);saveAudioPreferences();paintAudioStatus();returnToArena();};
  $('audioSettings').onclick=audioSettings;
  soundtrack.onStatusChange=paintAudioStatus;
  window.addEventListener('word-relic:perfect-cast',()=>tone('perfect-cast'));
  soundtrack.setVolume(audioPreferences.volume);soundtrack.setMusicEnabled(musicEnabled);
  $('musicVolume').value=String(Math.round(audioPreferences.volume*100));
  $('musicVolume').oninput=event=>{soundtrack.setVolume(Number(event.target.value)/100);saveAudioPreferences();paintAudioStatus();};
  $('musicVolume').onchange=returnToArena;
  $('chantButton').onclick=()=>{setChant(!chanting);if(!chanting)$('arena').focus({preventScroll:true});};
  $('interactButton').onclick=interact;
  bindTouchPress($('touchInteract'),interact);
  bindTouchPress($('touchCast'),()=>{if(!touchLayout)return;const target=syncChantTarget();if(target && Chant.analyze(target.word,$('spellInput')?.value).complete)cast();else setChant(true);});
  bindTouchPress($('touchDash'),requestDash);
  bindTouchPress($('quickPotion'),quickHeal);
  bindTouchPress($('touchPotion'),quickHeal);
  function refreshTouchLayout() {
    clearMovement();setChant(false);touchLayout=touchMedia.matches || immersiveTouch;
    document.body.classList.toggle('touch-layout',touchLayout);touchSpell=null;actionSignature='';
    if(run)render();else {renderWelcome();updateArenaHUD();}
  }
  touchMedia.addEventListener?.('change',refreshTouchLayout);
  window.addEventListener('resize',()=>{clearMovement();if(touchLayout && chanting)setChant(false);});
  function screenState(value) {
    immersive=value;document.body.classList.toggle('immersive-game',value);$('gameSurface').classList.toggle('is-immersive',value);
    $('immersiveTools').hidden=!value;$('expandButton').setAttribute('aria-pressed',String(value));
    $('expandButton').setAttribute('aria-label',value?'離開全螢幕':'橫向全螢幕遊玩');
    const expandLabel=$('expandButton').querySelector('.expand-label');if(expandLabel)expandLabel.textContent=value?'離開全螢幕':'橫向全螢幕';
    $('expandButton').title=value?'離開全螢幕':'橫放手機，左手走位、右手施法';
    clearMovement();
    if(!value){
      nativeScreen=false;immersiveTouch=false;
      if(orientationLocked){try{window.screen?.orientation?.unlock?.();}catch(_){}orientationLocked=false;}
      refreshTouchLayout();
    }
  }
  function nativeScreenElement(){return document.fullscreenElement || document.webkitFullscreenElement;}
  async function exitNativeScreen() {
    if(nativeScreenElement()!==$('gameSurface'))return;
    const exit=document.exitFullscreen || document.webkitExitFullscreen;
    if(exit){try{await exit.call(document);}catch(_){}}
  }
  async function exitImmersive(byUser=false) {
    // Restore layout even if the browser has already dismissed its fullscreen UI.
    if(byUser)autoScreenOptOut=true;
    screenEpoch++;
    screenState(false);
    await exitNativeScreen();
    returnToArena();
  }
  function beginAutoImmersive(allowPending=false) {
    if(!touchLayout || immersive || screenBusy || autoScreenOptOut || (!run && !allowPending))return false;
    void enterImmersive(allowPending,true);return true;
  }
  async function enterImmersive(allowPending=false,quiet=false) {
    if(screenBusy || immersive || (!run && !allowPending))return;
    const epoch=++screenEpoch;
    screenBusy=true;immersiveTouch=touchLayout;screenState(true);refreshTouchLayout();
    try {
      const surface=$('gameSurface');
      // Do not await anything before invoking the native request. WebKit is a
      // fallback only when the standard API is absent, not a second request.
      if(surface.requestFullscreen){
        try{await surface.requestFullscreen({navigationUI:'hide'});}catch(_){}
      }else if(surface.webkitRequestFullscreen){
        try{await surface.webkitRequestFullscreen();}catch(_){}
      }
      if(epoch!==screenEpoch || !immersive){
        await exitNativeScreen();
        return;
      }
      nativeScreen=nativeScreenElement()===$('gameSurface');
      if(immersive && immersiveTouch && nativeScreen && window.screen?.orientation?.lock){
        try{await window.screen.orientation.lock('landscape');orientationLocked=true;
          if(epoch!==screenEpoch || !immersive){window.screen.orientation.unlock?.();orientationLocked=false;}
        }catch(_){}
      }
      if(immersive && !quiet)notify(nativeScreen?'已開啟全螢幕；左手走位、右手詠唱與閃避。':'已開啟滿版遊玩；橫放手機，左手走位、右手施法。');
    } finally {screenBusy=false;returnToArena();}
  }
  async function toggleImmersive() {
    if(screenBusy || !run)return;
    if(immersive){await exitImmersive(true);return;}
    autoScreenOptOut=false;await enterImmersive();
  }
  function screenChanged(){
    if(nativeScreenElement()===$('gameSurface')){
      if(immersive)nativeScreen=true;
      else void exitImmersive();
    }
    else if(nativeScreen){autoScreenOptOut=true;screenEpoch++;screenState(false);if(navigable()){paused=true;syncPause();renderSidebar();}}
  }
  document.addEventListener('fullscreenchange',screenChanged);
  document.addEventListener('webkitfullscreenchange',screenChanged);
  $('schoolBar').addEventListener('click',event=>{const button=event.target.closest('[data-school]');if(button)selectSchool(button.dataset.school);});
  bindTouchPress($('clashButton'),mashClash);
  $('expandButton').onclick=toggleImmersive;$('immersiveExit').onclick=()=>exitImmersive(true);
  $('immersiveJournal').onclick=()=>openChronicle();
  $('immersiveSound').onclick=audioSettings;
  if($('immersivePause'))$('immersivePause').onclick=togglePause;
  document.addEventListener('keydown',event=>{
    if(event.isComposing || $('infoDialog').open)return;
    if(run?.arena?.spellClash && !paused && ['Space','KeyF'].includes(event.code)){
      event.preventDefault();mashClash();return;
    }
    if($('inventoryDialog').open){if(event.code==='KeyB'){event.preventDefault();closeInventory();}return;}
    if(event.code==='KeyB' && run && !(event.target instanceof HTMLElement && event.target.closest('input,textarea,select'))){event.preventDefault();openInventory();return;}
    if(event.key==='Escape' && immersive && !chanting && !inConversation()){
      event.preventDefault();if(navigable()){paused=true;syncPause();renderSidebar();}void exitImmersive(true);return;
    }
    if(event.key==='Escape'){event.preventDefault();if(chanting){setChant(false);$('arena').focus({preventScroll:true});}else if(inConversation() && !paused)closeConversation();else togglePause();return;}
    if(!navigable() || paused || persistenceBroken || inConversation())return;
    const editing=event.target instanceof HTMLElement && event.target.closest('input,textarea,select,button,a');
    if(chanting && /^Arrow/.test(event.code)){event.preventDefault();heldKeys.add(event.code);return;}
    if(chanting || editing)return;
    if(/^Digit[1-4]$/.test(event.code)){event.preventDefault();selectSchool(window.DungeonCombatArts?.STYLES[Number(event.code.slice(-1))-1]?.id);return;}
    if(directionKeys[event.code]){event.preventDefault();heldKeys.add(event.code);if(!keyTimes.has(event.code))keyTimes.set(event.code,performance.now());}
    else if(event.code==='Space'){event.preventDefault();if(!event.repeat){if(Engine.canDash(run))dashQueued=true;else notify('衝刺尚未解鎖：取得迅風羽或雷步印後，按 Space 衝刺。');}}
    else if(event.key==='Enter' || (event.code==='KeyE' && run.status!=='combat')){event.preventDefault();if(!event.repeat){if(run.status==='combat')setChant(true);else interact();}}
  });
  document.addEventListener('keyup',event=>{
    const started=keyTimes.get(event.code);heldKeys.delete(event.code);keyTimes.delete(event.code);
    if(started!=null && performance.now()-started<70 && directionKeys[event.code] && !chanting && !paused && !inConversation())tapPulses.set(directionKeys[event.code],performance.now()+90);
  });
  joystick=new window.DungeonJoystick($('moveJoystick'),{
    canStart:()=>!!navigable() && !paused && !persistenceBroken && !inConversation() && !$('infoDialog').open,
    onStart:()=>{heldKeys.clear();keyTimes.clear();tapPulses.clear();$('arena').focus({preventScroll:true});},
    onChange:vector=>{$('moveJoystick').dataset.x=vector.x.toFixed(3);$('moveJoystick').dataset.y=vector.y.toFixed(3);}
  });
  ['contextmenu','selectstart','dragstart'].forEach(type=>document.addEventListener(type,event=>{
    const target=event.target;
    if(target instanceof HTMLElement && target.closest('#gameSurface') && !target.closest('input,textarea,select,dialog'))event.preventDefault();
  }));
  // Fallback for iOS WebKit smart-zoom. CSS touch-action:manipulation is the
  // primary safeguard; cancelling dblclick prevents native zoom where the
  // gesture still dispatches a double-click. Keep actual click/pointerdown
  // gameplay handlers, pinch accessibility and editable dialogs untouched.
  document.addEventListener('dblclick',event=>{
    if(!touchLayout || !run || !event.cancelable)return;
    const target=event.target;
    if(!target?.closest?.('#gameSurface') || target.closest('dialog,input,textarea,select,[contenteditable="true"]'))return;
    event.preventDefault();
  },{capture:true,passive:false});
  $('arena').onpointerdown=()=>{if(!touchLayout && chanting)setChant(false);$('arena').focus({preventScroll:true});};
  window.addEventListener('blur',()=>{clearMovement();if(navigable()){paused=true;syncPause();persist();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearMovement();if(navigable()){paused=true;syncPause();persist();}}});
  window.addEventListener('pagehide',()=>{clearMovement();if(navigable()){paused=true;syncPause();}if(run && !run.practice)persist();});
  // Pointer/touch release remains a trusted gesture even when the game's
  // pointerdown handlers suppress compatibility clicks for multi-touch play.
  function audioGesture(event) {
    if(!event.isTrusted || event.repeat || !audioEnabled)return;
    const target=event.target;
    if(target?.closest?.('#soundButton,#audioSettings,#audioMaster,#audioMusic,#audioRetry,#immersiveSound'))return;
    if(run || target?.closest?.('#startRun,#practiceRun,#continueRun'))void unlockAudio();
  }
  document.addEventListener('pointerup',audioGesture,{capture:true,passive:true});
  document.addEventListener('touchend',audioGesture,{capture:true,passive:true});
  document.addEventListener('keydown',audioGesture,{capture:true});
  window.addEventListener('popstate',()=>{clearMovement();if(immersive)void exitImmersive(true);if(navigable()){paused=true;syncPause();persist();}});
  window.addEventListener('pageshow',async event=>{
    if(!event.persisted || !run || run.practice)return;
    paused=true;sessionHeld=false;persistenceBroken=true;syncPause();
    if(!(await claimSession())){notify('另一個分頁正在冒險。請先關閉該分頁，再重新整理。',true);return;}
    const latest=await Storage.load();
    if(!latest.ok || latest.active?.receipt.id!==receipt?.id){notify(latest.error || '冒險進度已有變動，請重新整理後接續。',true);return;}
    run=latest.active.run;finished=latest.active.finished;persistenceBroken=false;actionSignature=sidebarSignature='';render();
  });
  window.addEventListener('storage',async event=>{
    if(event.key==='enroot_cards' && !run){renderDeparture();return;}
    if(event.key==='enroot_dungeon_v1' && run && !run.practice){paused=true;syncPause();notify('冒險進度在另一分頁有所變動，請重新整理後接續。',true);persistenceBroken=true;syncPause();}
  });
  // Auto quality: sustained slow frames drop particle budgets (renderer/feel
  // read body[data-quality]); manual override via settings or wr_quality.
  let qualityMode='auto';try{qualityMode=localStorage.getItem('wr_quality')||'auto';}catch(e){}
  // Automatic quality gives way in two steps: first the decorative light and motes, and only if that is not
  // enough the picture's resolution. A steady 30 fps is a power-saving cap, not a struggling phone, and is left alone.
  let frameEma=16,frameWobble=0,strain=0,calmFrames=0,qualityTier=0,demotions=0;
  function applyQuality(){
    const tier=qualityMode==='low'?2:qualityMode==='auto'?qualityTier:0;
    document.body.dataset.quality=tier?'low':'high';document.body.dataset.resolution=tier>1?'low':'high';
  }
  function watchPace(ms){
    frameEma=frameEma*.92+ms*.08;frameWobble=frameWobble*.92+Math.abs(ms-frameEma)*.08;
    const capped=Math.abs(frameEma-33.4)<2 && frameWobble<3,slow=frameEma>26 && !capped;
    if(slow){strain++;calmFrames=0;}else{calmFrames++;if(calmFrames%3===0)strain=Math.max(0,strain-1);}
    if(strain>100 && qualityTier<2){qualityTier++;demotions++;strain=0;applyQuality();}
    // Each setback makes the next attempt at full quality wait twice as long, so the picture never flickers between the two.
    else if(qualityTier && calmFrames>600*Math.pow(2,Math.min(5,demotions))){qualityTier=0;calmFrames=0;applyQuality();}
  }
  applyQuality();
  function frame(time) {
    const rawMs=lastTime?time-lastTime:16;
    const delta=lastTime?Math.min(rawMs/1000,.25):0;lastTime=time;
    if(rawMs>0&&rawMs<250&&!document.hidden)watchPace(rawMs);
    if(navigable() && !paused && !persistenceBroken){
      const before=run.status,dashesBefore=world()?.dashes || 0;
      if(run.status==='combat')Arena.update(run,delta,movementInput());else Explore.update(run,delta,movementInput());
      const previousTarget=chantTargetKey;syncChantTarget();if(previousTarget!==chantTargetKey)paintLetters();
      dashQueued=false;saveClock+=delta;
      impactFeedback();
      syncBossDisruption();
      if((world()?.dashes || 0)>dashesBefore){renderer.burst('dash');tone('dash');}
      if(before!==run.status){setChant(false);actionSignature='';render();persist();tone(run.status==='won'?'win':run.status==='reward'?'room-clear':'hit');}
      if(saveClock>1.5){saveClock=0;persist();}
    }
    if(time-lastPaint>80){lastPaint=time;syncBossDisruption();renderBossSpell();updateBreaker();if(run){renderVitals();if(explorationStatuses.includes(run.status))renderAction();liveCombat();updateArenaHUD();renderLog();renderParty();}}
    if(!paused)presentation();
    renderer.draw({run,focus:chanting,paused,reducedMotion},time);
    requestAnimationFrame(frame);
  }
  async function init(){saved=await Storage.load();lobby();if(!saved.ok)notify(saved.error,true);requestAnimationFrame(frame);}
  init();
})();
