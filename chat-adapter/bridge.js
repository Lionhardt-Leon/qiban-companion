/* Qiban Companion mobile bridge & native interoperability adapter.
 * Copyright (c) Qiban Companion. All rights reserved. */
(() => {
  'use strict';
  const handler = window.webkit?.messageHandlers?.qibanChat;
  const available = Boolean(handler);
  const streams = new Map(), pending = new Map(), failures = new Map();
  const streamingTtsListeners = new Set();
  let profile = null, speechState = { busy: false, id: '' };
  let speechTicket=0,speechAbort=new AbortController();
  function stopWebSpeech(){speechTicket++;speechAbort.abort();speechAbort=new AbortController();document.dispatchEvent(new CustomEvent('qiban-stop-web-speech'));}
  const rawFetch = window.fetch.bind(window);
  const base64 = bytes => {
    let result = '';
    for (let n = 0; n < bytes.length; n += 32768) result += String.fromCharCode(...bytes.subarray(n, n + 32768));
    return btoa(result);
  };
  const bytes = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  async function call(command, fields = {}) {
    if (!available) throw new Error('此功能需要栖伴移动端本地容器。');
    return handler.postMessage({ command, ...fields });
  }
  function notice(text) {
    document.dispatchEvent(new CustomEvent('qiban-native-notice', { detail: String(text) }));
    let node = document.getElementById('qiban-native-notice');
    if (!node) { node = document.createElement('div'); node.id = 'qiban-native-notice'; document.body?.append(node); }
    node.textContent = String(text);node.hidden = false;clearTimeout(node._timer);node._timer = setTimeout(() => { node.hidden = true; }, 8000);
  }
  function installStorage(initial) {
    const storage = window.localStorage, proto = Storage.prototype;
    const get = proto.getItem, set = proto.setItem, remove = proto.removeItem, keyAt = proto.key, clear = proto.clear;
    const length = Object.getOwnPropertyDescriptor(proto, 'length').get;
    const cache = new Map(Object.entries(initial || {})), deleted = new Set(), revisions = new Map(), timers = new Map(), queued = new Map();
    const managed = key => key.startsWith('fritia_') || key.startsWith('fritia-');
    function keys() {
      const result = new Set(cache.keys());
      for (let n = 0; n < length.call(storage); n++) {const key = keyAt.call(storage, n);if (!deleted.has(key)) result.add(key);}
      return [...result];
    }
    function commitPersist(key, value, revision) {
      const task = (pending.get(key) || Promise.resolve()).catch(() => {}).then(() => call('persist', { key, value }))
        .then(result => {if (revision === revisions.get(key) && typeof result.value === 'string') cache.set(key, result.value);failures.delete(key);})
        .catch(error => {failures.set(key, { key, value, error });notice('通讯资料保存失败：' + error.message);throw error;});
      pending.set(key, task);task.catch(() => {});
      return task;
    }
    function persist(key, value) {
      const revision = (revisions.get(key) || 0) + 1;revisions.set(key, revision);
      queued.set(key, { value, revision });
      clearTimeout(timers.get(key));
      timers.set(key, setTimeout(() => {
        timers.delete(key);
        const item = queued.get(key);
        if (!item || item.revision !== revision) return;
        queued.delete(key);
        commitPersist(key, item.value, item.revision);
      }, 220));
    }
    proto.getItem = function(key) {key=String(key);if (this!==storage) return get.call(this,key);return deleted.has(key) ? null : cache.has(key) ? cache.get(key) : get.call(this,key);};
    proto.setItem = function(key,value) {
      key=String(key);value=String(value);if (this!==storage || !managed(key)) return set.call(this,key,value);
      cache.set(key,value);deleted.delete(key);remove.call(storage,key);persist(key,value);
    };
    proto.removeItem = function(key) {key=String(key);if(this!==storage || !managed(key)) return remove.call(this,key);cache.delete(key);deleted.add(key);remove.call(storage,key);persist(key,null);};
    proto.key = function(index) {return this===storage ? keys()[index] ?? null : keyAt.call(this,index);};
    Object.defineProperty(proto,'length',{configurable:true,get(){return this===storage ? keys().length : length.call(this);}});
    proto.clear = function(){if(this!==storage)return clear.call(this);for(const key of keys()) this.removeItem(key);};
    window.QibanNative.flushStorage = async () => {
      for (const [key, timerId] of [...timers.entries()]) {
        clearTimeout(timerId);timers.delete(key);
        const item = queued.get(key);queued.delete(key);
        if (item) commitPersist(key, item.value, item.revision);
      }
      await Promise.allSettled([...pending.values()]);
      if (failures.size) {const retry=[...failures.values()];for(const item of retry) {const latestVal=deleted.has(item.key)?null:(cache.has(item.key)?cache.get(item.key):item.value);const rev=(revisions.get(item.key)||0)+1;revisions.set(item.key,rev);commitPersist(item.key,latestVal,rev);}await Promise.allSettled([...pending.values()]);}
      if (failures.size) throw [...failures.values()][0].error;
    };
  }
  function cleanupStream(id) {
    const state = streams.get(id);
    if (!state) return null;
    streams.delete(id);
    if (state.signal && state.onAbort) {
      try { state.signal.removeEventListener('abort', state.onAbort); } catch {}
    }
    const resume = state.resume;
    state.resume = null;
    resume?.();
    return state;
  }
  async function nativeFetch(input, init = {}) {
    const req = input instanceof Request ? new Request(input, init) : new Request(new URL(String(input), location.href), init);
    const url = new URL(req.url);
    if (!['http:','https:'].includes(url.protocol) || url.origin === location.origin) return rawFetch(req);
    if (['127.0.0.1','localhost'].includes(url.hostname) && url.port === '17373') throw new Error('移动端不运行 stdio／npx，请改填电脑或服务器上的远程 HTTP MCP 地址。');
    if (req.signal.aborted) throw new DOMException('Aborted','AbortError');
    const body = ['GET','HEAD'].includes(req.method) ? null : new Uint8Array(await req.arrayBuffer());
    if (body?.length > 32*1024*1024) throw new Error('单次上传超过32MB，请缩小附件或分批同步。');
    const id = crypto.randomUUID();
    return new Promise((resolve,reject) => {
      const state = {resolve,reject,controller:null,ended:false,signal:req.signal,onAbort:null};
      const onAbort = () => {
        const s = cleanupStream(id);
        if (!s) return;
        call('abort',{id}).catch(()=>{});
        try{s.controller?.error(new DOMException('Aborted','AbortError'));}catch{}
        if(!s.controller) reject(new DOMException('Aborted','AbortError'));
      };
      state.onAbort = onAbort;
      streams.set(id,state);
      req.signal.addEventListener('abort',onAbort,{once:true});
      call('fetch',{id,url:req.url,method:req.method,headers:Object.fromEntries(req.headers),body:body ? base64(body) : ''})
        .catch(error=>{cleanupStream(id);reject(error);});
    });
  }
  async function receive(event) {
    if(event.type==='stopWebSpeech'){stopWebSpeech();return;}
    if(event.type==='ttsState'){if(profile)profile.speechEnabled=event.enabled;if(!event.enabled)stopWebSpeech();document.dispatchEvent(new CustomEvent('qiban-tts-state',{detail:event}));return;}
    if(event.type==='level'){document.dispatchEvent(new CustomEvent('qiban-speech-level',{detail:event}));return;}
    if(event.type==='audioRoute'){document.dispatchEvent(new CustomEvent('qiban-audio-route',{detail:event}));return;}
    if(event.type==='callTurn'){document.dispatchEvent(new CustomEvent('qiban-call-turn',{detail:event}));return;}
    if(event.type==='themeSync'){document.dispatchEvent(new CustomEvent('qiban-theme-sync',{detail:event}));return;}
    if(event.type==='globalPromptSync'){
      if(profile){
        if(typeof event.systemPrompt==='string')profile.systemPrompt=event.systemPrompt;
        if(typeof event.globalPrompt==='string')profile.globalPrompt=event.globalPrompt;
      }
      document.dispatchEvent(new CustomEvent('qiban-global-prompt-sync',{detail:event}));
      return;
    }
    if(event.type==='reconcileLayout'){window.QibanNative?.reconcileLayout?.();return;}
    if (event.type === 'chatVisibility') {
      window.QibanNative?.setChatVisible?.(Boolean(event.visible));
      return;
    }
    if (event.type === 'suspend') {
      window.QibanNative?.suspendSurface?.();
      return;
    }
    if (event.type === 'resume') {
      window.QibanNative?.resumeSurface?.();
      return;
    }
    if(event.type==='speech') {
      document.dispatchEvent(new CustomEvent('qiban-speech-state',{detail:event}));
      speechState=event;
      if(event.status?.startsWith('语音失败'))notice(event.status);
      document.querySelectorAll('.voice-bubble').forEach(node=>node.classList.toggle('is-playing',event.busy && node.dataset.voiceMessageId===event.id));
      return;
    }
    if (event.type === 'streamingTts') {
      if (typeof document !== 'undefined' && typeof CustomEvent === 'function') {
        document.dispatchEvent(new CustomEvent('qiban-streaming-tts', { detail: event }));
      }
      for (const listener of [...streamingTtsListeners]) {
        try {
          listener(event);
        } catch {}
      }
      return;
    }
    if(event.type==='refresh') return;
    if(event.type==='ttsMode'){localStorage.setItem('fritia_qiban_use_app_tts',event.enabled ? 'true':'false');notice(event.enabled ? '通讯使用 App 全局配音。':'通讯已切换为自定义网页端语音模式。');return;}
    const state=streams.get(event.id);if(!state) return;
    if(event.type==='fetchHeaders') {
      const stream=new ReadableStream({start(controller){state.controller=controller;},pull(){const r=state.resume;state.resume=null;r?.();},cancel(){cleanupStream(event.id);call('abort',{id:event.id}).catch(()=>{});}},{highWaterMark:512*1024,size:chunk=>chunk.byteLength});
      const empty=[204,205,304].includes(event.status);
      state.resolve(new Response(empty ? null:stream,{status:event.status,headers:event.headers}));
    } else if(event.type==='fetchChunk') {
      const drained=new Promise(resolve=>{state.resume=resolve;});state.controller?.enqueue(bytes(event.data));
      if(state.controller?.desiredSize<=0) await drained;else state.resume=null;
    }
    else if(event.type==='fetchEnd') {cleanupStream(event.id);try{state.controller?.close();}catch{}}
    else if(event.type==='fetchError') {cleanupStream(event.id);const error=new Error(event.error);if(state.controller)try{state.controller.error(error);}catch{}else state.reject(error);}
  }
  async function saveBlob(name,mime,blob) {
    const opened=await call('beginFile',{name,mime,size:blob.size});
    try {
      for(let offset=0;offset<blob.size;offset+=65536) {
        const data=new Uint8Array(await blob.slice(offset,offset+65536).arrayBuffer());
        const result=await call('fileChunk',{id:opened.id,offset,data:base64(data)});
        if(result.written!==offset+data.length) throw new Error('导出写入进度不一致。');
      }
      return await call('finishFile',{id:opened.id,mime});
    }catch(error){await call('cancelFile',{id:opened.id}).catch(()=>{});throw error;}
  }
  async function speak(fields) {
    if(!window.QibanNative.ttsEnabled())return {skipped:true};
    const result=await call('speak',fields);
    if(result.spokenJapanese || typeof result.spokenChinese==='string') document.dispatchEvent(new CustomEvent('qiban-speech-translated',{detail:{...fields,spokenJapanese:result.spokenJapanese,spokenChinese:result.spokenChinese}}));
    return result;
  }
  function supportsStreamingTts() {
    const caps = window.QibanProfile?.capabilities || profile?.capabilities;
    return Boolean(available && caps?.streamingTts === true);
  }
  async function callStreamingTts(command, fields = {}) {
    if (!supportsStreamingTts()) return { ok: false, unsupported: true };
    try {
      const res = await call(command, fields);
      return res && typeof res === 'object' ? res : { ok: false };
    } catch (error) {
      return { ok: false, error: error?.message || String(error) };
    }
  }
  const objFields = v => (v && typeof v === 'object' ? { ...v } : {});
  window.QibanNative={available,call,receive,saveBlob,speak,notice,
    supportsStreamingTts,
    streamStart: (opts = {}) => callStreamingTts('streamStart', objFields(opts)),
    streamAppend: (turnId, textDelta = '') => callStreamingTts(
      'streamAppend',
      turnId && typeof turnId === 'object'
        ? { turnId: String(turnId.turnId || ''), textDelta: String(turnId.textDelta ?? turnId.text ?? '') }
        : { turnId: String(turnId || ''), textDelta: String(textDelta ?? '') }
    ),
    streamFinish: turnId => callStreamingTts('streamFinish', {
      turnId: turnId && typeof turnId === 'object' ? String(turnId.turnId || '') : String(turnId || '')
    }),
    streamCancel: (turnId, reason = 'cancel_turn') => callStreamingTts(
      'streamCancel',
      turnId && typeof turnId === 'object'
        ? { turnId: String(turnId.turnId || ''), reason: String(turnId.reason || 'cancel_turn') }
        : { turnId: String(turnId || ''), reason: String(reason || 'cancel_turn') }
    ),
    bargeIn: (reason = 'user_barge_in') => callStreamingTts('bargeIn', {
      reason: reason && typeof reason === 'object' ? String(reason.reason || 'user_barge_in') : String(reason || 'user_barge_in')
    }),
    enqueueSpeakerTurn: (opts = {}) => callStreamingTts('enqueueSpeakerTurn', objFields(opts)),
    onStreamingTtsEvent(listener) {
      if (typeof listener !== 'function') return () => {};
      streamingTtsListeners.add(listener);
      return () => streamingTtsListeners.delete(listener);
    },
    ttsEnabled(){return available && profile?.speechEnabled!==false;},
    speechTicket(){return speechTicket;},
    ttsSignal(){return speechAbort.signal;},
    async setTTSEnabled(enabled){const result=await call('setTTSEnabled',{enabled});await receive({type:'ttsState',enabled:result.enabled});return result;},
    async toggleGlobalTtsMute(muted){
      if(!available)return {enabled:false,muted:true};
      const payload=typeof muted==='boolean'?{muted}:{};
      let result;
      try{result=await call('toggleGlobalTtsMute',payload);}
      catch{const next=typeof muted==='boolean'?!muted:!this.ttsEnabled();result=await call('setTTSEnabled',{enabled:next});}
      const enabled=result?.enabled!==undefined?Boolean(result.enabled):!result?.muted;
      await receive({type:'ttsState',enabled});
      return {enabled,muted:!enabled};
    },
    async returnToHome(){
      if(!available)return {ok:false};
      if(!window.QibanAudiobookActive)await window.QibanNative.stopAllSpeech?.({passiveBackground:true}).catch?.(()=>{});
      await window.QibanNative.flush?.().catch?.(()=>{});
      try{return await call('returnToHome');}
      catch{return call('returnToCompanion');}
    },
    async openCallTheme(){return call('openCallTheme');},
    async getGlobalPrompt(){
      if(!available)return {systemPrompt:profile?.systemPrompt || '',globalPrompt:profile?.globalPrompt || ''};
      const res=await call('getGlobalPrompt');
      if(profile && res){
        if(typeof res.systemPrompt==='string')profile.systemPrompt=res.systemPrompt;
        if(typeof res.globalPrompt==='string')profile.globalPrompt=res.globalPrompt;
      }
      return res;
    },
    async setGlobalPrompt(text){
      const clean=String(text ?? '');
      if(!available)return {ok:false,systemPrompt:clean,globalPrompt:clean};
      const res=await call('setGlobalPrompt',{text:clean,systemPrompt:clean});
      if(profile && res){
        if(typeof res.systemPrompt==='string')profile.systemPrompt=res.systemPrompt;
        if(typeof res.globalPrompt==='string')profile.globalPrompt=res.globalPrompt;
      }
      document.dispatchEvent(new CustomEvent('qiban-global-prompt-sync',{detail:res || {systemPrompt:clean}}));
      return res;
    },
    async setThemeMode(mode, extra = {}){if(!available)return {mode,...extra};try{return await call('setThemeMode',{mode,...extra});}catch{return {mode,...extra};}},
    async playTaptic(cue = 'tick', extra = {}){if(!available)return {ok:false};return call('playTaptic',{cue,...extra}).catch(()=>({ok:false}));},
    reconcileLayout(){
      try{
        const vvh=Math.round(window.visualViewport?.height||window.innerHeight);
        if(vvh>0)document.documentElement.style.setProperty('--vvh',`${vvh}px`);
        document.dispatchEvent(new CustomEvent('qiban-reconcile-layout',{detail:{height:vvh}}));
        window.dispatchEvent(new Event('resize'));
      }catch{}
    },
    setChatVisible(visible){
      const next=Boolean(visible);
      if(!next)stopWebSpeech();
      document.dispatchEvent(new CustomEvent('qiban-chat-visibility',{detail:{visible:next}}));
      return {visible:next};
    },
    suspendSurface(){
      stopWebSpeech();
      document.dispatchEvent(new CustomEvent('qiban-chat-visibility',{detail:{visible:false}}));
      document.dispatchEvent(new CustomEvent('qiban-suspend',{detail:{source:'native'}}));
      return {suspended:true,visible:false};
    },
    resumeSurface(){
      document.dispatchEvent(new CustomEvent('qiban-chat-visibility',{detail:{visible:true}}));
      document.dispatchEvent(new CustomEvent('qiban-resume',{detail:{source:'native'}}));
      return {suspended:false,visible:true};
    },
    async stopAllSpeech(opts) {
      stopWebSpeech();
      const payload = opts?.passiveBackground === true ? { passiveBackground: true } : undefined;
      await call('stopSpeech', payload);
    },
    async spokenText(text){return (await call('speechText',{text})).text;},
    appSpeechEnabled(){return this.ttsEnabled() && localStorage.getItem('fritia_qiban_use_app_tts')!=='false';},
    async initialize(){
      if(!available)return null;
      profile=await call('bootstrap');window.QibanProfile=profile;installStorage(profile.storage);
      window.fetch=nativeFetch;
      document.addEventListener('click',event=>{
        const link=event.target.closest?.('a[href]');if(!link || link.hasAttribute('download')) return;
        let url;try{url=new URL(link.href,location.href);}catch{return;}
        if(['http:','https:'].includes(url.protocol) && url.origin!==location.origin){event.preventDefault();call('openURL',{url:url.href}).catch(error=>notice(error.message));}
      },true);
      return profile;
    },
    async playVoice(id,attachment){
      if(speechState.busy && speechState.id===id){await call('stopSpeech');return;}
      const payload=JSON.parse(decodeURIComponent(attachment.path.slice('qiban-speech:'.length)));
      const voiceID=payload.voiceID || window.QibanNative.resolveVoiceForMessage?.({id,speakerId:payload.speakerId,speakerName:payload.speakerName}) || '';
      await speak({...payload,id,voiceID,automatic:false});
    },
    voiceAttachment(text,character=null){return {id:'qiban-voice-'+crypto.randomUUID(),type:'audio',name:'App 全局配音',mime:'audio/x-qiban',path:'qiban-speech:'+encodeURIComponent(JSON.stringify({text,speakerId:character?.id||'',speakerName:character?.name||''})),source:'tts-reply',duration:Math.max(1,Math.ceil(text.length/5))};},
    characterPrompt(character){
      const gal = window.QibanNative.galContext?.(character) || '';
      const galTail = gal ? '\n' + gal : '';
      const sub = txt => String(txt || '').replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, k) => (k.toLowerCase() === 'char' ? (character?.name || '伙伴') : (profile?.userName || '你')));
      if(character?.qibanId && profile?.contacts?.some(item=>item.qibanId===character.qibanId)){
        let base = String(character.prompt || '');
        if(typeof profile?.systemPrompt === 'string'){
          const sp = sub(profile.systemPrompt).trim();
          const secRe = /^【全局系统规则】\r?\n[\s\S]*?(?=\r?\n\r?\n【|$)/;
          if(secRe.test(base)) base = sp ? base.replace(secRe, '【全局系统规则】\n' + sp) : base.replace(/^【全局系统规则】\r?\n[\s\S]*?(?:\r?\n\r?\n(?=【)|$)/, '');
          else if(sp) base = '【全局系统规则】\n' + sp + (base ? '\n\n' + base : '');
        }
        return base+(profile?.bodyNotice || '')+'\n'+(profile?.speechFormat || '')+galTail;
      }
      return sub(profile?.globalPrompt || '')+'\n【当前角色】\n'+(character?.prompt || '')+'\n'+(profile?.speechFormat || '')+galTail;
    },
    nativeMemory(character,mode){if(mode!=='private')return '';const item=profile?.contacts?.find(item=>item.id===character?.id);const current=this.currentConversation?.(),memories=item?.sessions?.find(s=>s.id===current?.qibanSessionId)?.memories || '';return (memories ? '【本体已有的本段对话记忆】\n'+memories : '')+(character?.id===profile?.activeId && profile?.appearance ? '\n【进入通讯时的载体状态，当前模型已暂停】\n'+profile.appearance : '');},
    // Streaming DOM updates are handled exclusively by chat-shell's single-path rAF renderer.
    onStreamDelta(){},
    async flush(){await window.QibanNative.flushStorage?.();},
  };
})();
