import {motionTime,retimeDance,createDanceControls} from './dance-controls.js';
import {normalizeRenderMode} from './render-budget.js';
import {createLightingEditor} from './lighting-editor.js';
import {openSkinArchive,openStreamingSkinArchive} from './source/snowbreak/archive.js';
import {createSnowbreakRenderer} from './source/snowbreak/renderer.js';
import {createSnowbreakSampleAdapter} from './source/snowbreak/action-adapter.js';
import {createOriginalVoiceCatalog} from './source/snowbreak/voice.js';
import {mountSurfaceEditor} from './source/snowbreak/surface-editor.js';
import {createTouchTracker} from './source/body/touch.js';
import {FULL_FRAME,createPresentationEditor} from './presentation-editor.js';

let aiControlledTouch=true,arModeEnabled=false,arHideRoom=true,proportionMode='normal',deferredFeedback=true,interactionDepth=0;
function safeStorageGet(key){try{return localStorage.getItem(key);}catch{return null;}}
function safeStorageSet(key,value){try{localStorage.setItem(key,value);}catch{}}
const canvas=document.querySelector('#stage'), status=document.querySelector('#status'), editorHost=document.querySelector('#editor');
let collection=null,lastPackageUrl=null,pausedScene=null,loading=Promise.resolve(),hardwareBudget={},originalLanguage='Chinese',universalMotions=null;
let generation=0,nonce='',runtime,display,adapter,voices,editor,presentation,modelEditor,lighting,learned,last=0,paused=false,voiceEnabled=true;
function setInteracting(active){
  const prev=interactionDepth>0;
  interactionDepth=Math.max(0,interactionDepth+(active?1:-1));
  const next=interactionDepth>0;
  if(prev!==next)emit({type:'interacting',active:next});
}
function syncBackground(){
  const bg=(arModeEnabled||!display?.sceneState?.().available)?'transparent':'#201d29';
  document.body.style.background=bg;document.documentElement.style.background=bg;
}
const danceControls=createDanceControls(value=>retimeDance(learned,value.tempo,performance.now()));
const finishPaint=document.createElement('button');finishPaint.id='finishPaint';finishPaint.hidden=true;
finishPaint.style.cssText='position:fixed;bottom:23%;left:8%;right:8%;z-index:5';document.body.appendChild(finishPaint);
function closeEditor(){
  const edit=document.querySelector('#snowSurfaceEdit'),show=document.querySelector('#snowSurfaceShow');
  if(edit){edit.checked=false;edit.dispatchEvent(new Event('change'));}
  if(show){show.checked=false;show.dispatchEvent(new Event('change'));}
  finishPaint.hidden=true;editorHost.classList.remove('open');
}
finishPaint.onclick=closeEditor;
const emit=message=>{
  const value={...message,nonce};
  window.webkit?.messageHandlers?.snowbreak?.postMessage(value);
  window.dispatchEvent(new CustomEvent('snowbreak-event',{detail:value}));
};
const text=value=>{status.textContent=value;status.hidden=!value;};
function cleanup(){interactionDepth=0;window.__snowbreakMigration=null;pausedScene=null;modelEditor?.dispose();modelEditor=null;danceControls.close();learned=null;finishPaint.hidden=true;presentation?.dispose();lighting?.dispose();editor?.dispose();adapter?.stop('renderer-close');voices?.dispose();display?.dispose();void runtime?.dispose();lighting=presentation=editor=adapter=voices=display=runtime=null;editorHost.replaceChildren();}

function load(url,id,variant,preferredVariant,initialPaused){
  if(typeof initialPaused==='boolean'){
    paused=initialPaused;
    canvas.dataset.snowbreakPaused=paused?'true':'false';
  }
  const ticket=++generation;
  const task=loading.catch(()=>{}).then(()=>ticket===generation?performLoad(url,id,variant,ticket,preferredVariant):undefined);
  loading=task;
  return task;
}
async function performLoad(url,id,variant,ticket,preferredVariant){
  nonce=id;
  canvas.dataset.snowbreakPaused=paused?'true':'false';
  if(variant&&collection?.manifest?.characterId){try{localStorage.setItem(collection.manifest.characterId.toLowerCase()+'-collection-selection',variant);}catch{}}
  cleanup();text('正在加载本地角色…');
  if(variant)await new Promise(r=>setTimeout(r,120));
  if(ticket!==generation)return;
  let opened,nextDisplay,nextVoices;
  try{
    if(variant){if(!collection)throw new Error('请先导入角色整合包');opened=await collection.selectVariant(variant);}else{
      collection=null;lastPackageUrl=url;
      const streamMatch=typeof url==='string'?url.match(/^companion-snowbreak:\/\/local\/package\/([A-Za-z0-9._-]+)$/):null;
      const androidStreamMatch=!streamMatch&&typeof url==='string'?url.match(/^\/package\/([A-Za-z0-9._-]+\.snowbreak)$/):null;
      if(streamMatch){opened=await openStreamingSkinArchive(streamMatch[1],'companion-snowbreak://local');}
      else if(androidStreamMatch){
        try{opened=await openStreamingSkinArchive(androidStreamMatch[1],'');}
        catch(e){if(e?.status!==404)throw e;const response=await fetch(url);if(!response.ok)throw new Error('本地角色包读取失败');opened=await openSkinArchive(new Uint8Array(await response.arrayBuffer()));}
      }
      else{const response=await fetch(url);if(!response.ok)throw new Error('本地角色包读取失败');opened=await openSkinArchive(new Uint8Array(await response.arrayBuffer()));}
      if(preferredVariant&&opened.variants?.some(v=>v.id===preferredVariant)&&opened.selection?.id!==preferredVariant){
        void opened.runtime.dispose();
        opened=await opened.selectVariant(preferredVariant);
      }
    }
    if(!/^[A-Za-z0-9_-]{1,64}$/.test(opened.manifest.characterId))throw new Error('不支持的本地角色包');
    nextDisplay=await createSnowbreakRenderer(canvas,opened.runtime,{isCurrent:()=>ticket===generation,universalMotions,performanceMode:hardwareBudget.mode||null});
    nextVoices=opened.runtime.getAsset('voiceCatalog')?await createOriginalVoiceCatalog(opened.runtime):{
      getAudio:()=>null,snapshot:()=>({available:[]}),dispose(){}
    };
    if(ticket!==generation){nextDisplay.dispose();nextVoices.dispose();void opened.runtime.dispose();return;}
    collection=opened.variants.length?opened:null;if(opened.selection)safeStorageSet(opened.manifest.characterId.toLowerCase()+'-collection-selection',opened.selection.id);
    runtime=opened.runtime;display=nextDisplay;voices=nextVoices;
    display.setPaused?.(paused);
    display.setRenderBudget(hardwareBudget);
    voices.setLanguage?.(originalLanguage);
    syncBackground();
    adapter=createSnowbreakSampleAdapter(display,{audioForSample:sample=>voices.getAudio(sample)});
    display.sceneInteractions.setDeferredFeedback?.(deferredFeedback);
    display.sceneInteractions.configure({beforeDrag:()=>{learned=null;display.embodiment.releaseHands();display.resetSenses();},interacting:setInteracting,scene:()=>adapter.snapshot().sceneId||display.editingScene,reaction:id=>{void adapter.playSceneReaction(id,{withVoice:voiceEnabled});},voice:id=>{if(voiceEnabled){const audio=voices.getAudio(id);if(audio){audio.currentTime=0;void audio.play().catch(()=>{});}}},event:emit});
    // The original body/face tracks, morph curves and scene transforms stay in the old renderer.
    display.showFaceCandidate(true);const initial=display.sampleOptions().find(s=>s.id===display.sampleState().sampleId);const sceneKey='resting-scene:'+opened.manifest.characterId+':'+opened.selection?.mode;const remembered=safeStorageGet(sceneKey);if(initial?.persistentState)adapter.enterScene(display.sampleOptions().some(s=>s.id===remembered&&s.persistentState)?remembered:initial.id);else adapter.enterStandby();display.sceneSelectionKey=sceneKey;display.faceViewer();if(proportionMode!=='normal')display.setProportionMode?.(proportionMode);if(arModeEnabled){display.setARMode?.(true,{hideRoom:arHideRoom});syncBackground();}last=performance.now();
    let editingScene=null;
    const placementEditing=editing=>{emit({type:'editing',active:editing});if(editing){const state=adapter.snapshot();editingScene=state.sceneId?{id:state.sceneId,time:state.sceneTime}:null;display.editingScene=editingScene?.id||null;display.sceneInteractions.cancel();adapter.stop('placement-edit');if(editingScene){display.selectSample(editingScene.id);display.seek(editingScene.time%display.duration);}closeEditor();}else if(!paused){if(editingScene)adapter.enterScene(editingScene.id,editingScene.time);else adapter.enterStandby();editingScene=null;display.editingScene=null;}};
    const setupModelEditor=()=>{modelEditor?.dispose();const prefix=opened.manifest.characterId==='Enya'?'':opened.manifest.characterId.toLowerCase()+':';modelEditor=createPresentationEditor({setFrame:display.setModelFrame,frameState:display.modelFrameState},canvas,'model-placement:'+prefix+opened.selection?.mode+':'+(adapter.snapshot().sceneId||'main'),{initialFrame:{...FULL_FRAME,depth:0},title:'仅移动角色',idPrefix:'model',allowDepth:true,allowStretch:false,verticalSign:-1,dragScale:display.modelDragScale,onEditing:placementEditing});};
    display.setupModelEditor=setupModelEditor;setupModelEditor();
    presentation=createPresentationEditor(display,canvas,'presentation:'+(opened.selection?opened.manifest.characterId.toLowerCase()+'-'+opened.selection.mode:opened.manifest.skinId),{
      initialFrame:display.presentationDefault,onEditing:placementEditing
    });
    lighting=createLightingEditor(display,'lighting:'+(opened.selection?opened.manifest.characterId.toLowerCase()+'-'+opened.selection.mode:opened.manifest.skinId));
    let previousStatus='';
    display.setFrameHandler(()=>{
      const now=performance.now();if(!paused)adapter.tick(Math.min(100,Math.max(0,now-last)));last=now;
      if(!paused&&learned){
        const time=motionTime(learned,now),end=learned.duration,stopFade=learned.stop===undefined?1:Math.max(0,1-(now-learned.stop)/300);
        if(time>=end||stopFade===0){learned=null;}else{
          const ramp=Math.max(0,Math.min(1,time/.3,(end-time)/(.3*learned.rate),stopFade)),weight=ramp*ramp*(3-2*ramp);
          display.applyLearnedMotion(learned.id,time,weight,{amplitude:danceControls.get().amplitude});
        }
      }
      const state=adapter.snapshot(),playStatus=learned?'learned:'+learned.id:state.status;
      const playKey=playStatus+':'+(state.sceneId||'')+':'+display.sampleState().sampleId;
      if(playKey!==previousStatus){previousStatus=playKey;emit({type:'selfState',state:inspect()});emit({type:'playback',active:!!learned||['playing','scene-preview','local-arm-preview'].includes(state.status),status:playStatus,label:learned?display.learnedOptions().find(c=>c.id===learned.id)?.label:display.sampleOptions().find(s=>s.id===display.sampleState().sampleId)?.label});}
    });
    const geometry=opened.manifest.resources.filter(r=>r.kind==='geometry').map(r=>r.assetId).join('-');
    const labelKey='surface:'+opened.manifest.skinId+':'+geometry;
    editor=mountSurfaceEditor(display,canvas,editorHost,{
      load:()=>{try{return JSON.parse(safeStorageGet(labelKey)||'{}');}catch{return {};}},save:value=>safeStorageSet(labelKey,JSON.stringify(value)),
      tracker:createTouchTracker({modelId:opened.manifest.skinId,source:'skinned-surface'}),enabled:()=>!paused,
      onInteracting:setInteracting,
      onBlankTap:()=>{if(ticket===generation&&!paused)emit({type:'blankTap'});},
      onEvent:async event=>{
        if(ticket!==generation||paused)return;emit({type:'touch',region:event.region,label:event.regionLabel,gesture:event.gesture,confidence:event.confidence,source:event.regionSource,durationMs:event.durationMs,frequency:event.frequency,completed:true});
        if(!aiControlledTouch)await adapter.dispatchSurfaceTouch(event,{withVoice:voiceEnabled});
      }
    });
    const close=document.createElement('button');close.textContent='关闭工具';close.onclick=closeEditor;editorHost.prepend(close);
    const select=editorHost.querySelector('#snowSurfaceRegion'),edit=editorHost.querySelector('#snowSurfaceEdit');
    edit.addEventListener('change',()=>{if(edit.checked){editorHost.classList.remove('open');finishPaint.textContent='完成'+select.selectedOptions[0].textContent+'标注';finishPaint.hidden=false;}});
    text('');emit({type:'ready',bodyActions:[...display.embodiment.snapshot().available,...display.sceneInteractions.available()],selection:opened.selection,variants:opened.variants,characterId:opened.manifest.characterId,skinId:opened.manifest.skinId,
      stance:opened.runtime.getAsset('stateTransition')?.data.stance||'seated',samples:display.sampleOptions().map(x=>x.id),sampleLabels:Object.fromEntries(display.sampleOptions().map(x=>[x.id,x.label])),voices:voices.snapshot().available,learned:display.learnedOptions().map(x=>x.id),learnedLabels:Object.fromEntries(display.learnedOptions().map(x=>[x.id,x.label]))});
    window.__snowbreakMigration={display,adapter,voices,editor,presentation,manifest:opened.manifest};
  }catch(error){
    if(ticket!==generation){nextDisplay?.dispose();nextVoices?.dispose();void opened?.runtime.dispose();return;}
    cleanup();nextDisplay?.dispose();nextVoices?.dispose();void opened?.runtime.dispose();
    text('角色加载失败：'+String(error.message||error));emit({type:'error',message:String(error.message||error)});
  }
}

async function command(value){
  if(value.type==='hardwareBudget'){
    const prevMode=normalizeRenderMode(hardwareBudget.mode||display?.performanceState?.()?.mode||'adaptive');
    const nextMode=value.mode?normalizeRenderMode(value.mode):prevMode;
    hardwareBudget={thermal:value.thermal,lowPower:value.lowPower,...(value.mode?{mode:value.mode}:{})};
    if(value.mode)safeStorageSet('snowRenderMode',value.mode);
    display?.setRenderBudget(hardwareBudget);
    // If texture tier changed between powersave / balanced / 4K mode while loaded, reload cleanly so new texture budget takes effect.
    if(display&&value.reloadOnTierChange&&value.mode&&prevMode!==nextMode){
      if(collection?.selection?.id)return load(null,nonce,collection.selection.id);
      if(lastPackageUrl)return load(lastPackageUrl,nonce);
    }
    return;
  }
  if(value.type==='releaseMemory'){
    voices?.stop?.();
    display?.releaseCache?.();
    if(value.reload){
      if(collection?.selection?.id)return load(null,nonce,collection.selection.id);
      if(lastPackageUrl)return load(lastPackageUrl,nonce);
    }
    return;
  }
  if(value.type==='universalMotions'){
    universalMotions=value.catalog||null;
    if(display){
      const updated=display.setUniversalMotions(universalMotions);
      emit({type:'universalReady',learned:updated.map(x=>x.id),learnedLabels:Object.fromEntries(updated.map(x=>[x.id,x.label]))});
    }
    return;
  }
  if(value.type==='arMode'){
    arModeEnabled=!!value.enabled;
    if(value.hideRoom!==undefined)arHideRoom=!!value.hideRoom;
    if(display){
      const st=display.setARMode(arModeEnabled,{hideRoom:arHideRoom});
      syncBackground();
      emit({type:'arState',...st});
    }
    return;
  }
  if(value.type==='proportionMode'){
    proportionMode=value.mode==='chibi'?'chibi':'normal';
    if(display){
      const st=display.setProportionMode(proportionMode);
      emit({type:'proportionState',...st});
    }
    return;
  }
  if(value.type==='deferredFeedback'){
    deferredFeedback=!!value.enabled;
    display?.sceneInteractions.setDeferredFeedback?.(deferredFeedback);
    return;
  }
  if(value.type==='pause'){
    const wasPaused=paused;
    paused=true;
    canvas.dataset.snowbreakPaused='true';
    display?.pauseLoop?.();
    voices?.stop?.();
    modelEditor?.close();
    danceControls.close();
    lighting?.close();
    presentation?.close();
    closeEditor();
    if(!wasPaused&&adapter){
      const suspended=adapter.snapshot();
      pausedScene=suspended.sceneId?{id:suspended.sceneId,time:suspended.sceneTime}:null;
      display?.sceneInteractions.suspend();
      display?.embodiment.reset();
      display?.resetSenses();
      learned=null;
      adapter.stop('background');
    }
    return;
  }
  if(value.type==='resume'){
    const wasPaused=paused;
    paused=false;
    canvas.dataset.snowbreakPaused='false';
    last=performance.now();
    if(adapter&&(wasPaused||adapter.snapshot().status==='stopped')){
      if(pausedScene){
        adapter.enterScene(pausedScene.id,pausedScene.time);
        pausedScene=null;
      }else{
        adapter.enterStandby();
      }
    }
    display?.kickLoop?.();
    return;
  }
  if(value.type==='dispose'){generation++;cleanup();return;}
  if(value.type==='load')return load(value.url,value.nonce,null,value.preferredVariant||null,value.paused);
  if(value.type==='variant'){if(!collection?.variants.some(v=>v.id===value.id))return;return load(null,nonce,value.id);}
  if(value.type==='voiceLanguage'){
    if(!['zh','ja'].includes(value.language))throw new Error('不支持的原声语言');originalLanguage=value.language==='ja'?'Japanese':'Chinese';
    if(adapter){const previous=adapter.snapshot();adapter.stop('voice-language-change');voices?.setLanguage?.(originalLanguage);if(previous.sceneId)adapter.enterScene(previous.sceneId,previous.sceneTime);else adapter.enterStandby();}
    return;
  }
  if(!adapter)return;
  if(['body','gesture','sample','learned','stop'].includes(value.type)){
    voices?.stop?.();
    const drag=display.sceneInteractions.snapshot();if(value.automatic&&(modelEditor?.active||presentation?.active||drag.active||drag.recovering)){emit({type:'notice',message:'编辑期间已暂停自动动作，请完成调整后再互动。'});return;}
    modelEditor?.close();presentation?.close();
  }
  if(value.type==='body'){
    if(paused)throw new Error('模型暂停中');if(display.sceneInteractions.available().includes(value.id)){display.sceneInteractions.command(value.id);emit({type:'selfState',state:inspect(),requestId:value.requestId});return;}const requestGeneration=generation;learned=null;if(!adapter.snapshot().sceneId){adapter.stop('body-command');adapter.enterStandby();}display.embodiment.command(value.id);
    await new Promise(resolve=>setTimeout(resolve,750));if(requestGeneration!==generation)return;emit({type:'selfState',state:inspect(),requestId:value.requestId});return;
  }
  if(value.type==='gesture'){
    if(paused)throw new Error('模型暂停中');learned=null;if(!adapter.snapshot().sceneId){adapter.stop('ai-gesture');adapter.enterStandby();}display.embodiment.playGesture(value.id,value.plan);
    emit({type:'selfState',state:inspect()});return;
  }
  if(value.type==='touchPolicy'){aiControlledTouch=!!value.aiControlled;return;}
  if(value.type==='danceSettings'){danceControls.set(value);return;}
  if(value.type==='danceEdit'){danceControls.toggle();return;}
  if(value.type==='speechLevel'){display.embodiment.setSpeechLevel(value.value);return;}
  if(value.type==='gaze'){display.setGaze(value.x,value.y);return;}
  if(value.type==='stop'){display.embodiment.reset();if(learned){learned.stop=performance.now();return;}adapter.stop();adapter.enterStandby();return;}
  if(value.type==='officialTouchPoints'){const count=display.sceneInteractions.togglePoints();if(!count)emit({type:'notice',message:'当前包／场景没有已移植的原作触点；互动4、5需使用新版互动包。'});return;}
  if(value.type==='edit'){learned=null;presentation.close();if(editorHost.classList.contains('open')||!finishPaint.hidden)closeEditor();else editorHost.classList.add('open');return;}
  if(value.type==='lightingEdit'){presentation.close();closeEditor();lighting.toggle();return;}
  if(value.type==='modelEdit'){learned=null;presentation.close();modelEditor.toggle();return;}
  if(value.type==='modelFrame'){display.setModelFrame(value.frame);return;}
  if(value.type==='frameEdit'){learned=null;modelEditor.close();presentation.toggle();return;}
  if(value.type==='scene')return display.setSceneVisible(!!value.visible);
  if(value.type==='room')return display.setRoomVisible(!!value.visible);
  if(value.type==='voice'){voiceEnabled=!!value.enabled;if(!voiceEnabled){voices?.stop?.();const sceneId=adapter.snapshot().sceneId;adapter.stop('voice-disabled');if(sceneId)adapter.enterScene(sceneId);else adapter.enterStandby();}return;}
  if(value.type==='sample'&&display.sampleOptions().some(s=>s.id===value.id)){
    display.sceneInteractions.cancel();
    if(/^show_0[2345]$/.test(value.id)||display.sampleOptions().find(s=>s.id===value.id)?.persistentState){learned=null;modelEditor.close();display.embodiment.reset();adapter.enterScene(value.id);if(display.sampleOptions().find(s=>s.id===value.id)?.persistentState)safeStorageSet(display.sceneSelectionKey,value.id);display.setupModelEditor();emit({type:'selfState',state:inspect()});return;}
    if(adapter.snapshot().sceneId){const mapped=value.id==='head'?display.sceneInteractions.headReaction():null;await adapter.playSceneReaction(mapped||value.id,{withVoice:!!value.withVoice});return;}
    if(paused)return;
    display.embodiment.releaseHands();
    learned=null;presentation.close();
    adapter.stop();adapter.selectSample(value.id);adapter.setStandbyAfterSample(true);
    const result=value.withVoice&&voices.getAudio(value.id)?await adapter.playWithVoice():adapter.playSample();
    if(!result.accepted)emit({type:'notice',message:'动作或原声暂时无法播放，可关闭原声后重试。'});
  }
  if(value.type==='learned'){
    display.embodiment.releaseHands();
    const clip=display.learnedOptions().find(c=>c.id===value.id);if(!clip)return;
    presentation.close();adapter.stop('learned-motion');adapter.enterStandby();
    learned={id:clip.id,kind:clip.kind,duration:clip.duration,start:performance.now(),offset:0,rate:clip.kind==='standing-dance'?danceControls.get().tempo:1};
  }
}
function inspect(){if(!display)return null;const body=display.embodiment.snapshot(),state=adapter?.snapshot(),sample=display.sampleOptions().find(s=>s.id===display.sampleState().sampleId);const leg=display.sceneInteractions.legState();return {...body,legs:leg.legs,available:[...body.available,...leg.available],lastResult:state?.status==='playing'&&sample?'正在播放原作动作：'+sample.label:body.lastResult,legResult:leg.lastResult,sourceAction:state?.status==='playing'?sample?.id:null,learnedMotion:learned?{id:learned.id,time:motionTime(learned,performance.now()),rate:learned.rate,amplitude:danceControls.get().amplitude}:null,interactionScene:state?.sceneId||null,outfit:collection?.selection?.outfit||'unknown',mode:collection?.selection?.mode||'unknown'};}
function portrait(){if(!display||paused)throw new Error('模型尚未就绪');const c=document.createElement('canvas'),ratio=1024/Math.max(canvas.width,canvas.height);c.width=Math.round(canvas.width*ratio);c.height=Math.round(canvas.height*ratio);const ctx=c.getContext('2d');ctx.fillStyle='#22202a';ctx.fillRect(0,0,c.width,c.height);display.drawSnapshot(ctx,c.width,c.height);return c.toDataURL('image/jpeg',.65);}
window.SnowbreakHost={inspect,portrait,performance:()=>display?.performanceState(),textureBudgetState:()=>display?.textureBudgetState?.()||null,arFrame:(proj,mv,exp,warmth)=>display?.setARFrame?.(proj,mv,exp,warmth),receive:value=>{void command(value).catch(error=>emit({type:'notice',message:String(error.message||error)}));}};
addEventListener('pagehide',()=>{generation++;cleanup();});
emit({type:'pageReady'});
