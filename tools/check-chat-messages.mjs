import assert from 'node:assert/strict';
import {nativeMessageID,reconcileMessages,decorateIdentities} from '../chat-adapter/identity.js';
import {editMessage,deleteMessage,regenerationPlan,applyRegenerated,invalidateMessageMemory,restrictMemoryReferences,createDraft,keepDraft,endDraft} from '../chat-adapter/message-ops.js';
import {attachDynamicTail,searchUnifiedMemory,upsertUnifiedMemoryItems,stripAssistantTags,dispatchAssistantActions,pullProactiveMessages,wrapDepth0Brackets,cycleDepth0Slot,applyDepth0Tail,isLocalMemoryRouteUnsupported,resetLocalMemoryCircuitBreaker} from '../chat-adapter/kv-cache.js';

const card='char_test',nativeID=await nativeMessageID(card,'msg_one');
const user={id:'msg_one',role:'user',speakerName:'分析员',text:'你好',createdAt:1,meta:{qibanSpokenChinese:'旧台词'},attachments:[{id:'pic',type:'image',dataRef:'idb-media:test'},{source:'tts-reply',type:'audio'}]};
const counterpart={...user,id:nativeID,speakerName:'秦天',attachments:[],meta:{}};
const original={characters:[{id:card}],conversations:[{id:'private:test',type:'private',memberIds:[card]}],messages:{'private:test':[user,{id:'a1',role:'assistant',text:'你好呀',createdAt:2,speakerId:card,meta:{}},{id:'u2',role:'user',text:'接着聊',createdAt:3,meta:{}}]}};
let checks=0;
function check(action){action();checks++;}
const repair=await reconcileMessages([user,counterpart],card);
check(()=>assert.equal(repair.messages.length,1));
check(()=>assert.equal(repair.messages[0].id,user.id));
check(()=>assert.equal(repair.messages[0].attachments.length,2));
check(()=>assert.equal(repair.messages[0].meta.qibanNativeId,nativeID));
const repeat=await reconcileMessages([user,{...user,id:'msg_two'}],card);
check(()=>assert.equal(repeat.messages.length,2,'legitimate repeated text is not a duplicate identity'));
check(()=>assert.equal(repair.nativeIDs.msg_one,nativeID));
const decorated=decorateIdentities(original,{[card]:{qibanId:'native-card',nativeIDs:{msg_one:nativeID}}},'秦天');
check(()=>assert.equal(decorated.messages['private:test'][0].speakerName,'秦天'));
check(()=>assert.equal(decorated.messages['private:test'][0].meta.qibanNativeId,nativeID));
check(()=>assert.equal(decorated.characters[0].qibanId,'native-card'));
check(()=>assert.equal(original.messages['private:test'][0].speakerName,'分析员','decoration does not mutate the live producer snapshot'));
const edited=editMessage(original,'private:test','msg_one','我喜欢你');
check(()=>assert.equal(edited.messages['private:test'][0].text,'我喜欢你'));
check(()=>assert.equal(edited.messages['private:test'][0].id,user.id));
check(()=>assert.equal(edited.messages['private:test'][0].meta.qibanSpokenChinese,undefined));
check(()=>assert.equal(edited.messages['private:test'][0].attachments.length,1));
check(()=>assert.equal(edited.messages['private:test'][1].text,'你好呀'));
const plan=regenerationPlan(edited,'private:test','msg_one');
check(()=>assert.equal(plan.user.text,'我喜欢你','regeneration uses the saved edit'));
check(()=>assert.deepEqual(plan.history.map(item=>item.id),['msg_one']));
check(()=>assert.equal(plan.target.id,'a1'));
const aiPlan=regenerationPlan(edited,'private:test','a1');
check(()=>assert.deepEqual(aiPlan.history.map(item=>item.id),['msg_one'],'old AI reply and later conversation are not model input'));
const applied=applyRegenerated(edited,'private:test',aiPlan,{...aiPlan.target,text:'新的回答'});
check(()=>assert.equal(applied.messages['private:test'].length,3));
check(()=>assert.equal(applied.messages['private:test'][1].text,'新的回答'));
check(()=>assert.equal(applied.messages['private:test'][2].text,'接着聊','later history is retained'));
const aiEdited=editMessage(original,'private:test','a1','我自己修改的回答');
check(()=>assert.equal(regenerationPlan(aiEdited,'private:test','u2').history[1].text,'我自己修改的回答','subsequent context uses edited AI text'));
check(()=>assert.equal(deleteMessage(original,'private:test','msg_one').messages['private:test'].length,2));
check(()=>assert.equal(original.messages['private:test'].length,3));
const memory={memories:[{id:'derived',source:'daily',sourceMessageIds:['msg_one','a1']},{id:'other',source:'daily',sourceMessageIds:['u2']},{id:'manual',source:'manual',sourceMessageIds:['msg_one']}],edges:[{id:'edge',sourceMemoryIds:['derived']}],deletedIds:[]};
const cleaned=invalidateMessageMemory(memory,['msg_one']);
check(()=>assert.deepEqual(cleaned.memories.map(item=>item.id),['other','manual']));
check(()=>assert.equal(cleaned.edges.length,0));
check(()=>assert.ok(cleaned.deletedIds.includes('derived')));
const projected=restrictMemoryReferences(memory,memory,['msg_one','a1']);
check(()=>assert.deepEqual(projected.memories.map(item=>item.id),['derived','manual'],'future-derived memories cannot enter an earlier regeneration'));
check(()=>assert.equal(projected.edges.length,1));
check(()=>assert.equal(restrictMemoryReferences(memory,memory,null),memory,'normal conversations keep their full memory routing'));
const draft=createDraft(original,'private:test',plan.history),normalized={};
check(()=>assert.equal(keepDraft(draft,normalized),true));
check(()=>assert.equal(keepDraft({__qibanDraft:'unregistered'},{}),false));
check(()=>assert.equal(draft.messages['private:test'].length,1));
endDraft(draft);check(()=>assert.equal(keepDraft(draft,{}),false));
// KV-Cache dynamic tail + unified memory loopback bridge (including Android 404/timeout graceful degradation)
check(()=>assert.equal(attachDynamicTail('你好',[]),'你好'));
const tailed=attachDynamicTail('今天喝什么？',['【本机统一记忆召回】\n- 喜欢草莓拿铁']);
check(()=>assert.ok(tailed.includes('草莓拿铁')&&tailed.endsWith('今天喝什么？')));
const noLocSearch=await searchUnifiedMemory({query:'草莓拿铁',personaId:'qiban_enya'});
check(()=>assert.equal(noLocSearch,'','no-location env silently skips'));
const noLocUpsert=await upsertUnifiedMemoryItems([{id:'m1',content:'喜欢拿铁',scope:'global'}]);
check(()=>assert.equal(noLocUpsert,false,'no-location upsert silently skips'));
const prevLoc=globalThis.location,prevFetch=globalThis.fetch;
try{
  globalThis.location={protocol:'http:'};
  resetLocalMemoryCircuitBreaker();
  let calls404=0;
  globalThis.fetch=async()=>{calls404++;return {ok:false,status:404,json:async()=>({})};};
  const s404=await searchUnifiedMemory({query:'草莓拿铁',personaId:'qiban_enya'});
  check(()=>assert.equal(s404,'','Android 404 silently skips'));
  check(()=>assert.equal(isLocalMemoryRouteUnsupported('api/memory/search'),true,'first 404 trips circuit breaker'));
  const s404Again=await searchUnifiedMemory({query:'再次查询',personaId:'qiban_enya'});
  check(()=>assert.equal(s404Again,'')&&assert.equal(calls404,1,'subsequent search skipped without extra 404 fetch'));
  const u404=await upsertUnifiedMemoryItems([{id:'m1',content:'喜欢拿铁',scope:'global'}]);
  check(()=>assert.equal(u404,false,'Android 404 upsert silently skips'));
  resetLocalMemoryCircuitBreaker();
  globalThis.fetch=async(_u,opt)=>new Promise((_res,rej)=>{opt?.signal?.addEventListener('abort',()=>rej(new Error('aborted')));});
  const sTimeout=await searchUnifiedMemory({query:'草莓拿铁',personaId:'qiban_enya'});
  check(()=>assert.equal(sTimeout,'','300ms timeout silently skips'));
  check(()=>assert.equal(isLocalMemoryRouteUnsupported('api/memory/search'),false,'transient timeout does not trip 404 breaker'));
  const seen=[];
  globalThis.fetch=async(url,opt)=>{
    seen.push({url,body:JSON.parse(opt.body)});
    if(url==='api/memory/search')return {ok:true,json:async()=>({items:[{content:'最爱草莓拿铁'}],life_logs:[{category:'睡眠',detail:'1点睡'}]})};
    return {ok:true,json:async()=>({ok:true,upserted:2})};
  };
  const block=await searchUnifiedMemory({query:'咖啡',personaId:'qiban_card1',scope:'group:g1'});
  check(()=>assert.ok(block.includes('最爱草莓拿铁')&&block.includes('1点睡')));
  check(()=>assert.equal(seen[0].body.persona_id,'card1'));
  check(()=>assert.equal(seen[0].body.scope,'group:g1'));
  const okUpsert=await upsertUnifiedMemoryItems([
    {id:'1',title:'口味',content:'喜欢无糖美式',scope:'qiban_card1',weight:80,enabled:true},
    {id:'2',content:'全局称呼分析员',scope:'global',weight:90,enabled:true},
    {id:'3',content:'已停用',scope:'global',enabled:false}
  ]);
  check(()=>assert.equal(okUpsert,true));
  check(()=>assert.equal(seen[1].body.items.length,2));
  check(()=>assert.equal(seen[1].body.items[0].persona_id,'card1'));
  check(()=>assert.equal(seen[1].body.items[0].scope,'private'));
  check(()=>assert.equal(seen[1].body.items[1].scope,'global'));
  // Step 3 assistant tags stripping + Android 404 silent degradation for dispatch/proactive
  check(()=>assert.equal(stripAssistantTags('好的！[act:remind|买牛奶|2026-12-12 09:00] [act:log|睡眠|1点睡]'),'好的！'));
  globalThis.fetch=async()=>({ok:false,status:404,json:async()=>({})});
  const d404=await dispatchAssistantActions({text:'[act:log|运动|跑步]',personaId:'qiban_card1'});
  check(()=>assert.equal(d404,false,'Android 404 dispatch silently skips'));
  const p404=await pullProactiveMessages('qiban_card1');
  check(()=>assert.deepEqual(p404,[],'Android 404 proactive silently skips'));
  // Depth 0 3-slot cycling, deep-clone tail injection, multimodal safety, and voice-call/tool exclusion
  const longPreset='自然细腻口语。'.repeat(180); // > 1200 chars
  const d0Cfg={activeSlot:0,frequencyPenalty:0.35,slots:[{id:1,name:'日常去八股',content:longPreset},{id:2,name:'暧昧慢热',content:''},{id:3,name:'深度特写',content:'（低语特写）'}]};
  check(()=>assert.equal(wrapDepth0Brackets('不要八股'),'（不要八股）'));
  check(()=>assert.equal(wrapDepth0Brackets('（低语特写）'),'（低语特写）'));
  const c1=cycleDepth0Slot(d0Cfg);check(()=>assert.equal(c1.activeSlot,1));
  const c2=cycleDepth0Slot({...d0Cfg,activeSlot:1});check(()=>assert.equal(c2.activeSlot,3,'skips empty slot 2'));
  const c3=cycleDepth0Slot({...d0Cfg,activeSlot:3});check(()=>assert.equal(c3.activeSlot,0));
  const origMsgs=[{role:'system',content:'STATIC_SYS'},{role:'user',content:'第一句'},{role:'assistant',content:'回复'},{role:'user',content:'最后一句'}];
  const outMsgs=applyDepth0Tail(origMsgs,{enabled:true,config:{...d0Cfg,activeSlot:1}});
  check(()=>assert.equal(origMsgs[3].content,'最后一句','original messages never mutated'));
  check(()=>assert.equal(outMsgs[0].content,'STATIC_SYS','system prefix untouched for KV-Cache'));
  check(()=>assert.ok(outMsgs[3].content.startsWith('最后一句\n（')&&outMsgs[3].content.includes(longPreset)));
  const mmOrig=[{role:'system',content:'SYS'},{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA'}},{type:'text',text:'看图'}]}];
  const mmOut=applyDepth0Tail(mmOrig,{enabled:true,config:{...d0Cfg,activeSlot:3}});
  check(()=>assert.equal(mmOrig[1].content[1].text,'看图','multimodal original untouched'));
  check(()=>assert.equal(mmOut[1].content[1].text,'看图\n（低语特写）'));
  const imgOnly=[{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA'}}]}];
  const imgOut=applyDepth0Tail(imgOnly,{enabled:true,config:{...d0Cfg,activeSlot:3}});
  check(()=>assert.equal(imgOut[0].content.length,2));
  check(()=>assert.equal(imgOut[0].content[1].text,'（低语特写）'));
  const skipped=applyDepth0Tail(origMsgs,{enabled:false,config:{...d0Cfg,activeSlot:1}});
  check(()=>assert.equal(skipped[3].content,'最后一句','group call and background/tool calls skip Depth 0'));
}finally{
  if(prevLoc===undefined)delete globalThis.location;else globalThis.location=prevLoc;
  globalThis.fetch=prevFetch;
}
console.log(JSON.stringify({focusedChatMessageChecks:checks,passed:true,noNetwork:true}));
