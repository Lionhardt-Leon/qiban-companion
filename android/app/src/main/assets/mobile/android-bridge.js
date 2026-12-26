(() => {
  'use strict';
  if(window.top!==window.self){
    window.webkit={messageHandlers:{snowbreak:{postMessage:value=>parent.postMessage({qibanStageEvent:value},location.origin)}}};
    window.addEventListener('message',async e=>{
      if(e.origin!==location.origin||e.source!==parent||!e.data?.qibanStageCommand)return;
      const value=e.data.qibanStageCommand;
      if(value.type==='stage2dBudget'){
        if(window.QibanPortrait?.player&&Number.isFinite(value.maxFPS)){
          window.QibanPortrait.player.maxFPS=Math.max(15,Math.min(30,value.maxFPS));
        }
        if(window.QibanPortrait&&typeof value.thermal==='string'){
          window.QibanPortrait.thermal=value.thermal;
        }
        return;
      }
      if(value.type==='arFrame'){window.SnowbreakHost?.arFrame?.(value.proj,value.mv,value.exposure,value.warmth);return;}
      if(value.type==='androidPortrait'){
        try{window.SnowbreakHost?.receive({type:'resume'});await new Promise(resolve=>requestAnimationFrame(resolve));const dataURL=window.SnowbreakHost?.portrait();parent.postMessage({qibanPortrait:{ticket:value.ticket,dataURL}},location.origin);}
        catch(error){parent.postMessage({qibanPortrait:{ticket:value.ticket,error:error.message}},location.origin);}
        return;
      }
      window.SnowbreakHost?.receive(value);
    });return;
  }
  const waiting=new Map(),tracks=new Set();let sequence=0;if(navigator.mediaDevices?.getUserMedia){const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async options=>{const stream=await capture(options);for(const track of stream.getTracks()){tracks.add(track);track.addEventListener('ended',()=>tracks.delete(track),{once:true});}return stream;};}
  const call=(channel,body)=>new Promise((resolve,reject)=>{const id=String(++sequence);waiting.set(id,{resolve,reject});qibanAndroid.postMessage(JSON.stringify({id,channel,body}));});
  qibanAndroid.onmessage=event=>{const data=JSON.parse(event.data),pending=waiting.get(data.id);if(!pending)return;waiting.delete(data.id);if(data.error)pending.reject(Error(data.error));else pending.resolve(data.value);};
  window.QibanAndroid={call:body=>call('home',body),suspend:()=>{for(const track of tracks)track.stop();tracks.clear();document.dispatchEvent(new Event('qiban-suspend'));}};
  window.webkit={messageHandlers:Object.fromEntries(['qibanGame','qibanChat','snowbreak'].map(channel=>[channel,{postMessage:body=>call(channel,body)}]))};
  window.__qibanEmit=async(event,ack)=>{try{await window.QibanNative?.receive(event);}finally{qibanAndroid.postMessage(JSON.stringify({channel:'ack',id:ack,body:{}}));}};
  const localMemoryRoutes = new Set([
    'api/memory/search',
    'api/memory/upsert',
    'api/memory/replace_chat',
    'api/memory/delete',
    'api/memory/delete_scope',
    'api/assistant/dispatch',
    'api/assistant/proactive'
  ]);
  const localChatStoreRoutes = new Set([
    'api/chat-store/status',
    'api/chat-store/bootstrap',
    'api/chat-store/messages/page',
    'api/chat-store/messages/upsert',
    'api/chat-store/messages/delete',
    'api/chat-store/meta/patch',
    'api/chat-store/migrate'
  ]);
  const decodeBodyValue = rawBody => {
    if (typeof rawBody === 'string') {
      return rawBody;
    }
    if (ArrayBuffer.isView(rawBody) || Object.prototype.toString.call(rawBody) === '[object ArrayBuffer]') {
      return new TextDecoder().decode(rawBody);
    }
    return String(rawBody);
  };
  const nativeWebViewFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  if (nativeWebViewFetch && location.host === 'chat.qiban.local') {
    window.fetch = async (input, init) => {
      let relPath = '';
      let bridgeCommand = '';
      let isReq = false;
      try {
        isReq = typeof Request === 'function' && input instanceof Request;
        const rawUrl = isReq ? input.url : String(input ?? '');
        const method = String((init && init.method) || (isReq ? input.method : 'GET') || 'GET').toUpperCase();
        const url = new URL(rawUrl, location.href);
        const candidate = url.pathname.replace(/^\/+/, '');
        if (url.origin === location.origin && method === 'POST') {
          if (localChatStoreRoutes.has(candidate)) {
            relPath = candidate;
            bridgeCommand = 'localChatStoreApi';
          } else if (localMemoryRoutes.has(candidate)) {
            relPath = candidate;
            bridgeCommand = 'localMemoryApi';
          }
        }
      } catch {
        relPath = '';
        bridgeCommand = '';
      }
      if (!relPath || !bridgeCommand) {
        return nativeWebViewFetch(input, init);
      }
      const signal = (init && init.signal) || (isReq ? input.signal : null);
      if (signal && signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      let bodyText = '{}';
      if (init && init.body !== undefined && init.body !== null) {
        bodyText = decodeBodyValue(init.body);
      } else if (isReq) {
        const clonedText = await input.clone().text();
        bodyText = clonedText === '' ? '{}' : clonedText;
      }
      try {
        const pending = call('qibanChat', { command: bridgeCommand, path: relPath, body: bodyText });
        const result = signal
          ? await new Promise((resolve, reject) => {
              const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
              if (signal.aborted) {
                onAbort();
                return;
              }
              signal.addEventListener('abort', onAbort, { once: true });
              pending.then(
                value => {
                  signal.removeEventListener('abort', onAbort);
                  resolve(value);
                },
                error => {
                  signal.removeEventListener('abort', onAbort);
                  reject(error);
                }
              );
            })
          : await pending;
        const status = Number.isInteger(result?.status) ? result.status : 200;
        const payload = result && Object.prototype.hasOwnProperty.call(result, 'body') ? result.body : {};
        return new Response(typeof payload === 'string' ? payload : JSON.stringify(payload), {
          status,
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
      } catch (err) {
        if (err && err.name === 'AbortError') {
          throw err;
        }
        const errorBody = bridgeCommand === 'localChatStoreApi'
          ? { ok: false, error: err?.message || 'localChatStoreApi failed' }
          : { error: err?.message || 'localMemoryApi failed' };
        return new Response(JSON.stringify(errorBody), {
          status: 500,
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
      }
    };
  }
})();
