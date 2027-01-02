import {RULES_VERSION,SUITS,card,face,label,createGame,startRound,act,botAction,legalMoves,makePlay,beats,viewFor,restoreGame,titles} from './engine.mjs';
import {setOriginalTheme,originalTheme,titleHTML,tableHTML,updateOriginalTable,updateOriginalSelection,missingThemeHTML,mountOriginalTable,fitOriginalStage,bindOriginalFan,OriginalAudio,OriginalPresentation,playName} from './original-table.mjs';
const $=s=>document.querySelector(s),root=$('#app'),modal=$('#modal');
const native=window.webkit?.messageHandlers?.qibanGame;
const bridge=(command,data={})=>native.postMessage({command,...data});
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
const isPlainObject=v=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const defaultData=()=>({preferences:{name:'你',capacity:4,difficulty:'normal',server:native?'':location.origin,key:'',password:'',sound:true,effects:.85,voices:.72,music:.18},selections:['builtin-0','builtin-1','builtin-2','builtin-3'],custom:[],offline:null,session:null});
let data=defaultData(),art=[],personas=[],mode='lobby',game=null,room=null,selected=new Set(),busy=false,botTimer=null,pollTimer=null,pollEpoch=0,saveTimer=null,pending=null,lastHint=0,toastTimer=null,tickTimer=null,isSuspended=false,seenRevision=-1,menuTab='solo',turnRevision=-1,turnDue=0,roomReceived=0,phoneHosting=!!native,phoneInfo={hosting:false},nearbyRooms=[];
const audio=new OriginalAudio(()=>data.preferences),presentation=new OriginalPresentation(audio,()=>{if(mode!=='lobby')render();});
let persistQueue=Promise.resolve();
const builtins=['赤狐','夜鸮','白鲸','黑猫'].map((name,i)=>({id:'builtin-'+i,name,group:'栖伴',glyph:['狐','鸮','鲸','猫'][i]}));
const allCharacters=()=>[...builtins,...art,...data.custom];
const character=id=>allCharacters().find(c=>c.id===id)||builtins[0];
const portrait=(c,state='Neutral')=>c.states?.[state]||c.portrait||c.avatar||'';
const imageLayers=(c,state='Neutral')=>c.stateLayers?.[state]||c.layers||[portrait(c,state)].filter(Boolean);
const artImage=(c,cls='portrait-thumb',state='Neutral')=>cls.includes('portrait-thumb')&&c.avatar?`<img class="${cls}" src="${escape(c.avatar)}" alt="${escape(c.name)}" loading="lazy">`:imageLayers(c,state).length>1?`<span class="${cls} layered" role="img" aria-label="${escape(c.name)}">${imageLayers(c,state).map(url=>`<img src="${escape(url)}" alt="" loading="lazy">`).join('')}</span>`:portrait(c,state)?`<img class="${cls}" src="${escape(portrait(c,state))}" alt="${escape(c.name)}" loading="lazy">`:`<span class="${cls} initial">${escape(c.glyph||c.name?.[0]||'伴')}</span>`;
const button=(id,text,cls='secondary',disabled=false)=>`<button data-do="${id}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`;
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),4500);}
async function browserDB(action,value){return new Promise((resolve,reject)=>{const request=indexedDB.open('qiban-cards',1);request.onupgradeneeded=()=>request.result.createObjectStore('state');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('state',action==='get'?'readonly':'readwrite'),store=tx.objectStore('state'),q=action==='get'?store.get('game'):store.put(value,'game');q.onsuccess=()=>{if(action==='get')resolve(q.result);};tx.oncomplete=()=>{db.close();if(action!=='get')resolve();};tx.onerror=()=>{db.close();reject(tx.error);};};});}
function persist(){if(game&&mode==='offline')data.offline=game;const snapshot=JSON.stringify(data);const write=()=>native?bridge('persist',{value:snapshot}):browserDB('put',snapshot);persistQueue=persistQueue.catch(()=>{}).then(write);return persistQueue;}
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>persist().catch(e=>toast('存档未写入：'+e.message)),300);}
function preferencesFromForm(){for(const el of root.querySelectorAll('[data-pref]')){const name=el.dataset.pref;data.preferences[name]=el.type==='checkbox'?el.checked:el.type==='number'||el.dataset.number!==undefined?Number(el.value):el.value.trim();}save();}
function connectionHTML(){const p=data.preferences;return `<div class="connection">${phoneHosting?`<p class="hint">使用上方的昵称与选角。手机直接主持牌局，朋友可通过 UU 云联机或同一 Wi-Fi／热点加入。</p><label>游戏房间密码（可选）<input data-pref="password" type="password" maxlength="64" value="${escape(p.password)}" autocomplete="off"></label><div class="row">${button('hostPhone','手机创建房间','primary grow')}${button('joinUU','通过 UU 加入','secondary grow')}</div>${button('findNearby','搜索附近房间（同 Wi-Fi／热点）','secondary wide')}${phoneInfo.hosting?`<div class="note">此手机正在托管房间 ${escape(phoneInfo.code)}。${button('phoneShare','查看 UU／局域网邀请','rule-link')}${button('endPhoneRoom','关闭房间','rule-link')}</div>`:''}${data.session?button('reconnect','重连上次牌局','secondary wide'):''}<div class="note">UU 云联机：先在手机 UU 创建／加入同一个“通用联机房”，再切回本 App 开房或加入。好友使用房主手机的 UU 虚拟 IP 和本游戏显示的端口；两种房间号分别使用。房主请保持栖伴 App 前台。</div><details><summary>手动地址／自建服务（可选）</summary>`:''}<label>房主手机地址／服务地址<input class="endpoint" data-pref="server" type="url" placeholder="http://房主IP:游戏端口" value="${escape(p.server)}" autocapitalize="none" spellcheck="false"></label><label>服务访问密钥（手机房间留空）<input data-pref="key" type="password" autocomplete="off" value="${escape(p.key)}"></label><div class="fields">${phoneHosting?'':`<label>房间密码（可选）<input data-pref="password" type="password" maxlength="64" value="${escape(p.password)}"></label>`}<label>游戏房间号<input id="room-input" maxlength="6" placeholder="6 位字母数字" autocapitalize="characters"></label></div><div class="row">${phoneHosting?'':button('create','创建房间','primary grow')}${button('join','加入房间','secondary grow')}</div>${phoneHosting?'</details>':data.session?button('reconnect','重连上次房间','secondary wide'):''}${button('networkHelp','查看联机步骤','rule-link')}</div>`;}
async function enterPhoneRoom(){preferencesFromForm();const result=await bridge('hostRoom',{input:{requestId:uid(),capacity:data.preferences.capacity,difficulty:data.preferences.difficulty,name:data.preferences.name,password:data.preferences.password,appearance:await sharedAppearance()}});phoneInfo=result.hostInfo;data.session={kind:'phoneHost',server:phoneInfo.localAddress,key:'',code:result.state.code,token:result.token};room=result.state;roomReceived=Date.now();mode='online';selected.clear();seenRevision=room.revision;await persist();render();schedulePoll();toast('手机房间已创建；保持 App 前台即可联机。');}
async function findNearby(){preferencesFromForm();nearbyRooms=[];openModal('附近的手机房间',`<div id="nearby-list" class="stack"><p class="hint spinning">正在搜索…</p></div><p class="hint">同一 Wi-Fi／手机热点下搜索，并允许“本地网络”权限。UU 异地房间请使用“通过 UU 加入”。</p>`);await bridge('discoverRooms');}
function renderNearby(message){const el=$('#nearby-list');if(!el)return;const rooms=nearbyRooms.filter(r=>r.id!==phoneInfo.id);el.innerHTML=message?`<p class="hint">${escape(message)}</p>`:rooms.length?rooms.map(r=>`<button class="seat-choice" data-nearby="${escape(r.id)}"><span class="portrait-thumb initial">♠</span><span class="grow"><strong>${escape(r.name)}</strong><br><span class="hint">游戏房间 ${escape(r.code)}</span></span><span>加入 ›</span></button>`).join(''):'<p class="hint spinning">正在搜索房主手机…若一直搜不到，可使用手动地址连接。</p>';el.querySelectorAll('[data-nearby]').forEach(b=>b.onclick=async()=>{if(busy)return;busy=true;try{const found=rooms.find(r=>r.id===b.dataset.nearby);const old=data.pendingNearby;const requestId=old?.id===found.id?old.requestId:uid();data.pendingNearby={id:found.id,requestId};await persist();const result=await bridge('nearbyRequest',{id:found.id,body:{op:'join',code:found.code,requestId,name:data.preferences.name,password:data.preferences.password,appearance:await sharedAppearance()}});if(result.error)throw Error(result.error);data.session={kind:'nearby',nearbyId:found.id,server:'',key:'',code:result.state.code,token:result.token};delete data.pendingNearby;room=result.state;roomReceived=Date.now();mode='online';seenRevision=room.revision;selected.clear();await persist();modal.close();render();schedulePoll();}catch(e){toast(e.message);}finally{busy=false;}});}
async function sharePhoneRoom(){phoneInfo=await bridge('phoneInfo');if(!phoneInfo.hosting){toast('手机房间已关闭。');return;}const addresses=phoneInfo.addresses||[];openModal('UU／局域网邀请',`<div class="room-code">${escape(phoneInfo.code)}</div><p class="hint">游戏端口 <b>${phoneInfo.port}</b> · 房主手机保持 App 前台</p><label>此手机在 UU 显示的虚拟 IP<input id="uu-host-ip" class="endpoint" value="${escape(data.preferences.uuIP||'')}" placeholder="粘贴 UU 的房主 IP，例如 172.x.x.x" autocapitalize="none" spellcheck="false"></label><p class="hint">先在 UU 进入同一个“通用联机房”，再使用这里的虚拟 IP、游戏端口和游戏房间号。无需电脑，也无需填写服务访问密钥。</p>${addresses.length?`<details><summary>本机可见的局域网／VPN 地址</summary>${addresses.map(a=>`<p class="hint">${escape(a.label)}：<span class="endpoint">${escape(a.url)}</span></p>`).join('')}</details>`:'<p class="hint">系统暂未显示可分享地址；可手动粘贴 UU 提供的虚拟 IP。</p>'}${button('copyPhoneInvite','复制游戏邀请','primary wide')}`);modal.querySelector('[data-do="copyPhoneInvite"]').onclick=()=>copyPhoneInvite().catch(e=>toast(e.message));}
async function copyPhoneInvite(){const value=$('#uu-host-ip')?.value.trim();if(value)data.preferences.uuIP=value;save();let address=phoneInfo.addresses?.[0]?.url;if(value){const url=new URL(normalizeServer(value));url.port=String(phoneInfo.port);address=url.origin;}if(!address)throw Error('请粘贴此手机在 UU 显示的虚拟 IP，或连接 Wi-Fi／热点。');await bridge('copyText',{text:`栖伴手机牌桌\n房主地址：${address}\n游戏房间号：${phoneInfo.code}\n游戏端口：${phoneInfo.port}\n先在 UU 加入房主的通用联机房，再在栖伴“通过 UU 加入”。若有游戏密码，请向房主另询。`});toast('邀请已复制，可发给朋友。');}
async function joinUURoom(){preferencesFromForm();openModal('通过 UU 云联机加入',`<p class="hint">先在手机 UU 加入同一个“通用联机房”，再填写运行牌局的房主手机信息。</p><label>房主的 UU 虚拟 IP<input id="join-uu-ip" class="endpoint" value="${escape(data.preferences.joinUUIP||'')}" placeholder="粘贴房主在 UU 显示的虚拟 IP" autocapitalize="none" spellcheck="false"></label><div class="fields"><label>游戏端口<input id="join-uu-port" inputmode="numeric" value="${escape(data.preferences.joinUUPort||'')}" placeholder="房主游戏内显示的端口"></label><label>游戏房间号<input id="join-uu-code" maxlength="6" autocapitalize="characters" placeholder="6 位字母数字"></label></div><label>游戏房间密码（可选）<input id="join-uu-password" type="password" value="${escape(data.preferences.password)}"></label>${button('confirmJoinUU','加入手机牌局','primary wide')}<p class="hint">这里填写的是栖伴游戏房间号，UU 的房间号只用于在 UU 里加入通用联机房。</p>`);modal.querySelector('[data-do="confirmJoinUU"]').onclick=async()=>{if(busy)return;busy=true;try{const ip=$('#join-uu-ip').value.trim(),port=Number($('#join-uu-port').value),code=$('#join-uu-code').value.trim().toUpperCase();if(!ip||!Number.isInteger(port)||port<1||port>65535||!/^[A-F0-9]{6}$/.test(code))throw Error('请检查虚拟 IP、游戏端口与 6 位游戏房间号。');const base=normalizeServer(ip.includes('://')?ip:'http://'+ip);const address=new URL(base);address.port=String(port);data.preferences.joinUUIP=ip;data.preferences.joinUUPort=String(port);data.preferences.password=$('#join-uu-password').value;const requestId=data.pendingUU?.code===code&&data.pendingUU?.server===address.origin?data.pendingUU.id:uid();data.pendingUU={code,server:address.origin,id:requestId};await persist();const result=await request({op:'join',code,requestId,name:data.preferences.name,password:data.preferences.password,appearance:await sharedAppearance()},{server:address.origin,key:''});data.session={kind:'phoneIP',server:address.origin,key:'',code,token:result.token};delete data.pendingUU;room=result.state;roomReceived=Date.now();mode='online';seenRevision=room.revision;selected.clear();await persist();modal.close();render();schedulePoll();}catch(e){toast(e.message);}finally{busy=false;}};}
function endPhoneRoom(){openModal('关闭手机房间',`<p class="hint">关闭后，这个房间的所有玩家都会断开。仅返回陪伴可以继续在前台托管。</p>${button('confirmEndPhone','关闭整个房间','danger wide')}`);modal.querySelector('[data-do="confirmEndPhone"]').onclick=async()=>{await bridge('stopPhoneHost');phoneInfo={hosting:false};if(data.session?.kind==='phoneHost'){data.session=null;room=null;mode='lobby';pending=null;clearTimeout(pollTimer);}await persist();modal.close();render();toast('手机房间已关闭。');};}

function render(){
  const v=mode==='lobby'?null:currentView();
  if(mode==='offline'&&game&&turnRevision!==game.revision){turnRevision=game.revision;turnDue=Date.now()+15000;}
  if(v)presentation.observe(v,seatArt);
  const html=!originalTheme()?missingThemeHTML(!!native):mode==='lobby'?lobby():mode==='online'&&!room?.game?titlePage(waiting(),'等待室'):board();
  if(!updateOriginalTable(root,html))root.innerHTML=html;
  bind();mountOriginalTable().catch(()=>{});audio.sync();
}
function titlePage(content,subtitle='即刻入席'){return titleHTML(content+`<div class="row">${button('rules','规则速查','rule-link')}${button('options','声音设置','rule-link')}</div>`,{joker:art.find(c=>c.id.endsWith('/p5-joker'))||character(data.selections[0]),riko:art.find(c=>c.id.endsWith('/p5-riko'))||character(data.selections[3]),subtitle,stats:data.stats?`累计 ${data.stats.played||0} 局 · 获胜 ${data.stats.won||0} 局`:''});}
const option=(value,title,selected)=>`<option value="${escape(value)}" ${selected?'selected':''}>${escape(title)}</option>`;
function setupSeat(i){const c=character(data.selections[i]);return `<button class="seat-choice" data-character-seat="${i}">${artImage(c)}<span class="grow"><strong>${i===0?escape(data.preferences.name||'你'):`电脑 ${i}`} · ${escape(c.name)}</strong><br><span class="hint">${i===0?'你的角色形象':'电脑角色'} · 点击更换</span></span><span>›</span></button>`;}
function lobby(){const p=data.preferences;const tabs=`<div class="menu-tabs">${[['solo','单机入席'],['online','手机联机'],['characters','角色库']].map(([id,name])=>`<button data-tab="${id}" class="${menuTab===id?'active':''}">${name}</button>`).join('')}</div>`;
  const solo=`<div class="fields"><label>你的昵称<input data-pref="name" maxlength="24" value="${escape(p.name)}"></label><label>牌桌人数<select data-pref="capacity" data-number>${[4,3].map(n=>option(n,n+' 人',p.capacity===n)).join('')}</select></label><label>电脑策略<select data-pref="difficulty">${[['easy','休闲'],['normal','标准'],['hard','挑战']].map(([k,v])=>option(k,v,p.difficulty===k)).join('')}</select></label><label>用户人设<select id="persona-name"><option value="">手动填写</option>${personas.map(p=>option(p.name,p.name,false)).join('')}</select></label></div><div class="seat-setup">${Array.from({length:p.capacity},(_,i)=>setupSeat(i)).join('')}</div><div class="row">${button('solo','开始单机','primary grow')}${data.offline?button('resume','继续牌局','secondary'):''}</div>`;
  const online=`<label>你的昵称<input data-pref="name" maxlength="24" value="${escape(p.name)}"></label>${setupSeat(0)}<label>牌桌人数<select data-pref="capacity" data-number>${[4,3].map(n=>option(n,n+' 人',p.capacity===n)).join('')}</select></label>${connectionHTML()}`;
  const library=`<p class="hint">P5／P5X、尘白和自定义角色共用原版牌桌，可为每个座位分别选角。</p>${button('library','选择／管理角色','primary wide')}${button('importArt','导入立绘或完整视听包','secondary wide')}${Array.from({length:p.capacity},(_,i)=>setupSeat(i)).join('')}`;
  return titlePage(tabs+`<div class="menu-content">${menuTab==='solo'?solo:menuTab==='online'?online:library}</div>`);
}
function remoteAppearance(seat){const p=room?.seats[seat],c=character(p?.appearance?.id);return p?.appearance?.portrait||p?.appearance?.avatar?{...c,...p.appearance}:c;}
function waiting(){return `<main class="waiting"><section class="panel"><div class="row between"><h2>等待伙伴入座</h2><span class="badge">${room.capacity} 人桌</span></div><div class="room-code">${escape(room.code)}</div><p class="hint">${phoneHosting?'手机房主保持 App 前台。UU 联机先在 UU 进入同一通用房，再分享手机虚拟 IP 与游戏端口。':'分享服务地址、访问密钥与游戏房间号给朋友。'}请保留原设备用于断线重连。</p>${button('copyRoom','复制房间号','secondary small')}${data.session?.kind==='phoneHost'?button('phoneShare','UU／局域网邀请','primary wide'):''}</section><section class="panel stack">${room.seats.map((p,i)=>p?`<div class="seat-choice">${artImage(remoteAppearance(i))}<span class="grow"><strong>${escape(p.name)} ${i===room.host?'· 房主':''} ${i===room.seat?'· 你':''}</strong><br><span class="hint">${escape(p.appearance?.name||'自定义角色')}</span></span><span class="status"><i class="ready-dot ${p.online?'':'offline-dot'}"></i> ${p.ready?'已准备':'未准备'}</span></div>`:`<div class="seat-choice"><span class="portrait-thumb initial">＋</span><span class="hint">座位 ${i+1} · 等待加入</span></div>`).join('')}${room.seat===room.host?`<label class="switch"><input id="fill-bots" type="checkbox" checked>空位用电脑补齐</label>${button('startRoom','开始牌局','primary wide')}`:button('readyRoom',room.seats[room.seat]?.ready?'取消准备':'准备好了','primary wide')}${button('leaveRoom','离开房间','danger wide')}${pending?button('retry','重试刚才的操作','secondary wide'):''}</section></main>`;}
const currentView=()=>mode==='offline'?{...viewFor(game,0),autoPlay:game.players.map((p,i)=>i===0&&!!data.offlineAuto),turnRemaining:Math.max(0,Math.ceil((turnDue-Date.now())/1000))}:room?.game?{...room.game,host:room.host,autoPlay:room.autoPlay||[],turnRemaining:Math.max(0,(room.turnRemaining??15)-(Date.now()-roomReceived)/1000)}:null;
function seatArt(i){return mode==='online'?remoteAppearance(i):character(game.players[i].character);}
function board(){const v=currentView();if(!v)return '<main class="loading">正在同步牌桌…</main>';if(mode==='offline'&&turnRevision!==game.revision){turnRevision=game.revision;turnDue=Date.now()+15000;}
  return tableHTML(v,tableOptions(v));
}
function tableOptions(v){return {getCharacter:seatArt,selected,busy,online:mode==='online',roomCode:room?.code||'',connected:mode==='online'?room.seats.filter(s=>s&&!s.bot&&s.online).length:1,auto:mode==='offline'?!!data.offlineAuto:!!room?.autoPlay?.[v.seat],seconds:Math.ceil(v.turnRemaining??15),pending:!!pending,presenting:presentation.busy,ready:room?.seats[v.seat]?.ready,canNext:!room||room.seats.every((p,i)=>!p||p.bot||i===room.host||p.ready)};}
function refreshSelection(){const v=currentView();if(!v||!updateOriginalSelection(v,tableOptions(v)))render();}
function openModal(title,content){modal.innerHTML=`<header class="modal-head"><h2>${escape(title)}</h2><button class="icon" id="modal-close" aria-label="关闭">×</button></header><div class="modal-body">${content}</div>`;if(!modal.open)modal.showModal();$('#modal-close').onclick=()=>modal.close();}
function showRules(){openModal('大富翁 · 牌规',`<div class="rules"><p><b>54 张牌，3 或 4 人。</b>3 人各 18 张；4 人为 14／14／13／13，额外手牌每局轮换。先出完获胜，累计按名次获得 30／20／10／0 分（3 人为 20／10／0）。</p><p><b>同点数组合：</b>单张、对子、三张、四张。接牌必须张数相同、点数更强。正常 3＜4＜…＜K＜A＜2，没有顺子或三带二。首局持方块 3 者先手，首手可自由选牌。</p><p><b>Joker：</b>单张始终最大；黑桃 3 可以接单张 Joker 并立即清场。Joker 可以补同点数牌组；双 Joker 是最大的对子，革命时仍然最大。</p><p><b>8 切：</b>牌组中含真实的 8 时立即清场，原出牌者重新领出；若已出完则顺时针下一位领出。把 Joker 当作 8 不触发 8 切。</p><p><b>革命：</b>四张同点数（可含 Joker）在合法压过当前牌后反转牌力，再出四张则恢复。四张不能压过单张／对子／三张。新一局恢复正常牌力。</p><p><b>PASS：</b>其他在场玩家连续全部 PASS 后清场，最后出牌者重新领出；该玩家已出完则由下一位领出。有人出新牌后，之前 PASS 的玩家可以重新接牌。空场不能 PASS。</p><p><b>换牌：</b>4 人第一与第四交换 2 张，第二与第三交换 1 张；3 人仅首尾交换 1 张。低名次自动交最强牌（Joker＞2＞A…），高名次从原手牌选择回赠，所有交换同时执行。上局最后一名先手。</p><p><b>一落千丈：</b>上一局第一名若未卫冕，在本局其他玩家率先出完时立即退出并判最后一名。首局不适用。</p></div>`);}
function help(){openModal('手机与 UU 联机',`<div class="rules"><p><b>UU 异地联机：</b>所有朋友先在手机 UU 的“云联机→通用联机房”进入同一房间，再回到栖伴。房主点“手机创建房间”，在邀请页粘贴 UU 显示的房主虚拟 IP，分享游戏端口与 6 位游戏房间号。朋友点“通过 UU 加入”，填入这些信息。</p><p>牌局由房主手机直接处理，不需要电脑或另租服务器。UU 房间号用在 UU，栖伴房间号用在游戏里；手机房间的服务访问密钥留空。</p><p><b>同一 Wi-Fi／热点：</b>可用“搜索附近房间”，或填写房主分享的局域网地址和游戏房间号。请允许系统的“本地网络”权限。</p><p><b>保持在线：</b>房主保持栖伴 App 前台；返回陪伴仍可托管，关闭手机房间或退出 App 会结束联机。断线后在原设备点“重连上次牌局”。</p><p>UU 当前 iOS 版本是否转发本 App 的虚拟 IP 连接仍需真机确认；若搜不到异地房间，请直接填 UU 虚拟 IP，附近发现不作为 UU 联机的前提。</p><p><b>可选自建服务：</b>“手动地址／自建服务”仍可连接自己的 HTTP／HTTPS 房间服务与 MCP，手机联机不依赖它。</p></div>`);}
function options(){openModal('声音与牌桌设置',`<label class="switch"><input id="sound-toggle" type="checkbox" ${data.preferences.sound?'checked':''}>开启游戏声音</label><div class="sound-levels">${[['music','背景音乐',.18],['effects','音效',.85],['voices','角色语音',.72]].map(([id,name,d])=>`<label>${name}<input type="range" data-volume="${id}" min="0" max="1" step=".01" value="${data.preferences[id]??d}"><output>${Math.round((data.preferences[id]??d)*100)}%</output></label>`).join('')}</div><p class="hint">使用原版背景音乐、日语角色语音和出牌音效，与聊天朗读开关分别保存。</p>${button('library','管理角色','secondary wide')}${native?button('importArt','导入原版视听包／立绘包','secondary wide'):''}${data.session?.kind==='phoneHost'?button('phoneShare','UU／局域网邀请','secondary wide'):''}${phoneInfo.hosting?button('endPhoneRoom','关闭手机房间','danger wide'):''}${mode==='online'&&data.session?.kind!=='phoneHost'?button('leaveRoom','离开房间','danger wide'):''}${button('exitGame','返回陪伴','secondary wide')}<p class="hint">规则 ${RULES_VERSION}</p>`);$('#sound-toggle').onchange=e=>{data.preferences.sound=e.target.checked;audio.unlock();audio.sync();save();};modal.querySelectorAll('[data-volume]').forEach(el=>el.oninput=()=>{data.preferences[el.dataset.volume]=Number(el.value);el.nextElementSibling.value=Math.round(el.value*100)+'%';audio.sync();save();});modal.querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>{modal.close();handle(b.dataset.do);});}
function gallery(seat=null,filter='全部'){
  const chars=allCharacters(),groups=['全部',...new Set(chars.map(c=>c.group))],shown=chars.filter(c=>filter==='全部'||c.group===filter);
  openModal(seat===null?'角色库':`选择${seat===0?'你的':'电脑 '+seat+' 的'}角色`,`<div class="row wrap">${button('newCharacter','＋ 自定义角色','primary small')}<span class="hint grow">${chars.length} 个角色</span></div><div class="filters">${groups.map(g=>`<button data-filter="${escape(g)}" class="filter ${g===filter?'active':''}">${escape(g)}</button>`).join('')}</div><div class="gallery">${shown.map(c=>`<button class="character ${seat!==null&&data.selections[seat]===c.id?'chosen':''}" data-char="${escape(c.id)}">${portrait(c)?artImage(c,'gallery-art'):`<span class="placeholder">${escape(c.glyph||c.name[0])}</span>`}<strong>${escape(c.name)}</strong><small>${escape(c.group)}</small></button>`).join('')}</div><p class="hint">点击选择角色。自定义角色可修改名字和图片，也可删除；立绘包角色可作为模板另存。联机只分享当前选中角色的压缩图片和显示名。</p>`);
  modal.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>gallery(seat,b.dataset.filter));
  modal.querySelectorAll('[data-char]').forEach(b=>b.onclick=async()=>{const c=character(b.dataset.char);if(seat!==null){data.selections[seat]=c.id;if(seat===0&&mode==='offline')game.players[0].character=c.id;save();modal.close();if(seat===0&&mode==='online')try{await mutation('appearance',{name:data.preferences.name,appearance:await sharedAppearance()});}catch(e){toast(e.message);}render();}else editCharacter(c,seat);});
  modal.querySelector('[data-do="newCharacter"]').onclick=()=>editCharacter(null,seat);
}
async function editCharacter(old=null,seat=null){
  let value=old?{...old}:{id:'custom-'+uid(),name:'',group:'自定义',portrait:'',avatar:''};
  const editable=old?.group==='自定义';if(old&&!editable)value={id:'custom-'+uid(),name:old.name+' · 自定义',group:'自定义',portrait:await characterData(old,900),avatar:old.avatar||''};
  openModal(editable?'编辑自定义角色':'添加自定义角色',`<label>角色名<input id="custom-name" maxlength="24" value="${escape(value.name)}" placeholder="给角色起个名字"></label><div class="row">${portrait(value)?`<img class="custom-preview" id="custom-preview" src="${escape(portrait(value))}" alt="立绘预览">`:'<div class="custom-preview initial" id="custom-preview">立绘</div>'}<div class="stack grow"><label>角色立绘<input id="custom-portrait" type="file" accept="image/png,image/jpeg,image/webp"></label><label>独立头像（可选）<input id="custom-avatar" type="file" accept="image/png,image/jpeg,image/webp"></label><p class="hint">透明 PNG 可保留透明背景。导入时在本机缩小到适合牌桌的尺寸。</p></div></div>${button('saveCharacter','保存角色','primary wide')}${editable?button('deleteCharacter','删除此自定义角色','danger wide'):''}`);
  for(const type of ['portrait','avatar'])$('#custom-'+type).onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>20_000_000)throw Error('请选择 20MB 以内的图片。');const url=URL.createObjectURL(f);try{value[type]=await compactImage(url,type==='avatar'?180:900);}finally{URL.revokeObjectURL(url);}if(type==='portrait'){const preview=$('#custom-preview');preview.outerHTML=`<img class="custom-preview" id="custom-preview" src="${escape(value.portrait)}" alt="立绘预览">`;}}catch(e){toast(e.message);}};
  modal.querySelector('[data-do="saveCharacter"]').onclick=async()=>{try{value.name=$('#custom-name').value.trim();if(!value.name)throw Error('请填写角色名。');if(value.portrait&&!value.portrait.startsWith('data:'))value.portrait=await compactImage(value.portrait,900);if(value.avatar&&!value.avatar.startsWith('data:'))value.avatar=await compactImage(value.avatar,180);const index=data.custom.findIndex(c=>c.id===value.id);if(index>=0)data.custom[index]=value;else data.custom.push(value);if(seat!==null)data.selections[seat]=value.id;await persist();modal.close();render();toast('角色已保存。');}catch(e){toast(e.message);}};
  const del=modal.querySelector('[data-do="deleteCharacter"]');if(del)del.onclick=async()=>{data.custom=data.custom.filter(c=>c.id!==value.id);data.selections=data.selections.map((id,i)=>id===value.id?'builtin-'+i:id);await persist();modal.close();render();toast('自定义角色已删除。');};
}
async function compactImage(url,max=640){const image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>32_000_000)throw Error('图片像素过大。');const ratio=Math.min(1,max/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);let result=canvas.toDataURL('image/webp',.84);if(result.length>760_000){result=canvas.toDataURL('image/webp',.55);}if(result.length>800_000)throw Error('图片仍然太大，请选择较小立绘。');return result;}
async function characterData(c,max=640){const layers=imageLayers(c);if(!layers.length)return '';if(layers.length===1)return compactImage(layers[0],max);const images=await Promise.all(layers.map(async url=>{const i=new Image();i.src=url;await i.decode();return i;}));const first=images[0],ratio=Math.min(1,max/Math.max(first.naturalWidth,first.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(first.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(first.naturalHeight*ratio));const ctx=canvas.getContext('2d');for(const image of images)ctx.drawImage(image,0,0,Math.round(image.naturalWidth*ratio),Math.round(image.naturalHeight*ratio));const result=canvas.toDataURL('image/webp',.8);if(result.length>800_000)throw Error('角色图层过大。');return result;}
async function sharedAppearance(seat=0,max=640){const c=character(data.selections[seat]);return {id:c.id,name:c.name,portrait:await characterData(c,max),avatar:c.avatar?await compactImage(c.avatar,160):''};}
function normalizeServer(value){let v=String(value).trim();if(!v)throw Error('请填写运行牌桌服务的地址。');if(!v.includes('://'))v='http://'+v;const u=new URL(v);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error('请使用 http 或 https 服务地址。');return u.href.replace(/\/+$/,'');}
async function request(body,session=data.session){
  if(native&&session?.kind==='phoneHost'){const result=await bridge('hostRequest',{body});if(result.error){const e=Error(result.error);e.definitive=true;throw e;}return result;}
  if(native&&session?.kind==='nearby'){const result=await bridge('nearbyRequest',{id:session.nearbyId,body});if(result.error){const e=Error(result.error);e.definitive=true;throw e;}return result;}
  const base=normalizeServer(session?.server||data.preferences.server),key=session?.key??data.preferences.key;
  let result;if(native){result=await bridge('request',{url:base+'/api',key,body});}else {const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{const response=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json','X-Qiban-Server-Key':key},body:JSON.stringify(body),credentials:'omit',signal:controller.signal});result=await response.json();if(!response.ok){const e=Error(result.error||'服务暂不可用。');e.definitive=true;throw e;}}finally{clearTimeout(timer);}}
  if(result.error){const e=Error(result.error);e.definitive=true;throw e;}return result;
}
async function enterRoom(op){preferencesFromForm();const code=$('#room-input')?.value.trim().toUpperCase();if(op==='join'&&!/^[A-F0-9]{6}$/.test(code||''))throw Error('请填写 6 位游戏房间号。');const appearance=await sharedAppearance(),requestId=data.pendingJoin?.op===op&&data.pendingJoin?.code===code?data.pendingJoin.id:uid();data.pendingJoin={op,code,id:requestId};await persist();
  const result=await request({op,code,requestId,capacity:data.preferences.capacity,difficulty:data.preferences.difficulty,name:data.preferences.name,password:data.preferences.password,appearance},null);
  data.session={server:normalizeServer(data.preferences.server),key:data.preferences.key,code:result.state.code,token:result.token};delete data.pendingJoin;
  room=result.state;roomReceived=Date.now();mode='online';selected.clear();seenRevision=room.revision;await persist();render();schedulePoll();
}
async function mutation(op,extra={}){
  if(!data.session)throw Error('请先加入房间。');if(pending)throw Error('上一项操作尚未确认，请先重试。');
  pending={op,code:data.session.code,token:data.session.token,revision:room.revision,actionId:uid(),...extra};return retryMutation();
}
async function retryMutation(){if(!pending)return;try{const result=await request(pending);pending=null;if(result.left){data.session=null;room=null;mode='lobby';clearTimeout(pollTimer);}else {room=result.state;roomReceived=Date.now();seenRevision=room.revision;selected.clear();}save();render();}catch(e){if(e.definitive)pending=null;render();throw e;}}
function schedulePoll(){clearTimeout(pollTimer);if(mode!=='online'||!data.session||document.hidden)return;pollTimer=setTimeout(poll,1100);}
async function poll(){if(busy){schedulePoll();return;}const epoch=pollEpoch;try{const result=await request({op:'state',code:data.session.code,token:data.session.token});if(epoch!==pollEpoch||mode!=='online')return;room=result.state;roomReceived=Date.now();if(seenRevision!==room.revision){seenRevision=room.revision;const hand=room.game?.players[room.seat]?.hand||[];selected=new Set([...selected].filter(id=>hand.includes(id)));render();}else if(!room.game){const check=$('#fill-bots')?.checked;render();if($('#fill-bots')&&check!==undefined)$('#fill-bots').checked=check;}}catch(e){if(epoch!==pollEpoch||mode!=='online')return;if(e.definitive){toast(e.message);mode='lobby';room=null;render();return;}toast('暂时无法连接，正在保留座位并重试…');}finally{if(epoch===pollEpoch)schedulePoll();}}
function scheduleBots(){clearTimeout(botTimer);if(mode==='offline'&&game?.phase==='exchange'&&data.offlineAuto){const v=currentView();if(v.exchangeCount&&!v.exchangeSubmitted)botTimer=setTimeout(()=>{act(game,0,botAction(game,0,data.preferences.difficulty));save();render();scheduleBots();},1600);return;}if(mode!=='offline'||!game||game.phase!=='playing'||(game.current===0&&!data.offlineAuto)||document.hidden||modal.open)return;botTimer=setTimeout(()=>{try{if(modal.open)return;act(game,game.current,botAction(game,game.current,data.preferences.difficulty));save();render();scheduleBots();}catch(e){toast(e.message);}},presentation.busy?Math.max(1550,presentation.until-performance.now()+200):1200);}
async function ownAct(type){if(mode==='offline'){act(game,0,{type,ids:[...selected]});selected.clear();save();render();scheduleBots();}else await mutation('act',{action:{type,ids:[...selected]}});}
async function handle(id){if(busy)return;audio.unlock();try{
  if(id==='exitGame'){await persist();presentation.reset();audio.suspend();if(native)await bridge('returnToCompanion');else handle('home');return;}
  if(id==='selfCharacter'){gallery(0);return;}
  if(id==='scores'){const v=currentView();openModal('房间积分',`<div class="stack">${v.players.map(p=>`<div class="row between"><span>${escape(p.name)}</span><b>${p.score*10} 分</b></div>`).join('')}</div>`);return;}
  if(id==='auto'){if(mode==='offline'){data.offlineAuto=!data.offlineAuto;save();render();scheduleBots();}else await mutation('auto',{enabled:!room.autoPlay?.[room.seat]});return;}

  if(id==='rules'){showRules();return;}if(id==='findNearby'){await findNearby();return;}if(id==='phoneShare'){await sharePhoneRoom();return;}if(id==='joinUU'){await joinUURoom();return;}if(id==='copyPhoneInvite'){await copyPhoneInvite();return;}if(id==='endPhoneRoom'){endPhoneRoom();return;}if(id==='networkHelp'){help();return;}if(id==='options'){options();return;}if(id==='library'){gallery();return;}
  if(id==='importArt'){if(native)await bridge('importArt');else toast('在 iOS App 中导入 .qcards 立绘包。');return;}
  if(id==='logs'){openModal('牌局记录',`<div class="logs">${escape(currentView()?.log.join('\n')||'尚无记录。')}</div>`);return;}
  if(id==='clear'){selected.clear();return;}
  if(id==='hint'){const v=currentView(),fake={...v,players:v.players.map((p,i)=>({...p,hand:i===v.seat?p.hand:[]}))},moves=legalMoves(fake,v.seat);if(!moves.length){toast('没有可接的牌，可以 PASS。');return;}moves.sort((a,b)=>b.count-a.count||a.rank-b.rank);selected=new Set(moves[lastHint++%moves.length].ids);return;}
  if(id==='home'){pollEpoch++;presentation.reset();clearTimeout(botTimer);clearTimeout(pollTimer);if(mode==='offline')data.offline=game;mode='lobby';selected.clear();save();render();return;}
  if(id==='solo'){preferencesFromForm();if(data.offline){openModal('开始新牌局',`<p class="hint">新的单机牌局会替换当前自动存档。</p>${button('confirmSolo','开始新局','primary wide')}${button('resume','继续原存档','secondary wide')}`);modal.querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>{modal.close();handle(b.dataset.do);});return;}id='confirmSolo';}
  if(id==='confirmSolo'){presentation.reset();data.offlineAuto=false;turnRevision=-1;game=createGame(Array.from({length:data.preferences.capacity},(_,i)=>({name:i===0?(data.preferences.name||'你'):character(data.selections[i]).name,character:data.selections[i],bot:i!==0})));mode='offline';selected.clear();save();render();scheduleBots();return;}
  if(id==='resume'){presentation.reset();turnRevision=-1;game=restoreGame(data.offline);mode='offline';selected.clear();render();scheduleBots();return;}
  busy=true;
  if(id==='hostPhone')await enterPhoneRoom();
  else if(id==='create'||id==='join')await enterRoom(id);
  else if(id==='reconnect'){if(!data.session)throw Error('没有可重连房间。');const result=await request({op:'state',...data.session});room=result.state;roomReceived=Date.now();mode='online';seenRevision=room.revision;selected.clear();render();schedulePoll();}
  else if(['play','pass','exchange'].includes(id))await ownAct(id);
  else if(id==='next'){if(mode==='offline'){presentation.reset();startRound(game);selected.clear();save();render();scheduleBots();}else await mutation('next');}
  else if(id==='readyRoom')await mutation('ready',{ready:!room.seats[room.seat].ready});
  else if(id==='startRoom'){const fillBots=$('#fill-bots')?.checked??true,botProfiles=fillBots?await Promise.all(room.seats.map(async(s,i)=>s?null:{name:character(data.selections[i]).name,appearance:await sharedAppearance(i,480)})):[];await mutation('start',{fillBots,botProfiles});}
  else if(id==='leaveRoom'){if(data.session?.kind==='phoneHost')endPhoneRoom();else await mutation('leave');}
  else if(id==='retry')await retryMutation();
  else if(id==='copyRoom'){if(native)await bridge('copyText',{text:room.code});else await navigator.clipboard.writeText(room.code);toast('游戏房间号已复制。');}
}catch(e){toast(e.message||'操作未完成。');}finally{busy=false;if(mode!=='lobby'){if(['hint','clear'].includes(id))refreshSelection();else render();}}}
function bind(){root.querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>handle(b.dataset.do));root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{preferencesFromForm();menuTab=b.dataset.tab;render();});root.querySelectorAll('[data-pref]').forEach(el=>el.onchange=()=>{preferencesFromForm();if(el.dataset.pref==='capacity')render();});const persona=$('#persona-name');if(persona)persona.onchange=()=>{if(persona.value){data.preferences.name=persona.value;save();render();}};
  root.querySelectorAll('[data-character-seat]').forEach(b=>b.onclick=()=>{preferencesFromForm();gallery(Number(b.dataset.characterSeat));});
  bindOriginalFan({getSelected:()=>selected,getView:currentView,canInteract:()=>{const v=currentView();return !busy&&!presentation.busy&&!modal.open&&v&&!(mode==='offline'?data.offlineAuto:room.autoPlay?.[v.seat])&&(v.phase==='playing'&&v.current===v.seat||v.phase==='exchange'&&v.exchangeCount&&!v.exchangeSubmitted);},commit:value=>{selected=value;refreshSelection();},sound:()=>{audio.unlock();audio.cue('select',.55);}});
}
function applyCatalog(result){art=result.characters||[];setOriginalTheme(result.themes||[]);const defaults=['p5-joker','p5-wonder','p5-joker','p5-riko'];data.selections=data.selections.map((id,i)=>id.startsWith('builtin-')?(art.find(c=>c.id.endsWith('/'+defaults[i]))?.id||id):id);}
async function reloadArt(){if(native){const result=await bridge('catalog');applyCatalog(result);render();}}
function onTurnTick(){
  if(isSuspended||document.hidden||mode==='lobby')return;
  const v=currentView();
  if(!v)return;
  const remaining=Math.max(0,Math.ceil(v.turnRemaining??15));
  root.querySelectorAll('.countdown').forEach(el=>el.textContent=remaining);
  if(mode==='offline'&&!modal.open&&!presentation.busy&&v.phase==='playing'&&v.current===0&&!data.offlineAuto&&remaining===0){
    data.offlineAuto=true;
    toast('行动超时，已开启自动托管；点击右上可接管。');
    save();
    render();
    scheduleBots();
  }
}
function startTickLoop(){
  if(tickTimer!==null||isSuspended)return;
  tickTimer=setInterval(onTurnTick,250);
}
function stopTickLoop(){
  if(tickTimer!==null){
    clearInterval(tickTimer);
    tickTimer=null;
  }
}
function parseAndValidateState(state){
  const value=typeof state==='string'?JSON.parse(state):state;
  if(!isPlainObject(value))throw Error('存档根节点无效');
  if(value.preferences!==undefined&&!isPlainObject(value.preferences))throw Error('偏好设置存档无效');
  if(value.custom!==undefined&&(!Array.isArray(value.custom)||value.custom.length>150||value.custom.some(c=>!isPlainObject(c))))throw Error('自定义角色存档无效');
  if(value.selections!==undefined&&(!Array.isArray(value.selections)||value.selections.length<3||value.selections.length>4||value.selections.some(id=>typeof id!=='string')))throw Error('座位选角存档无效');
  const base=defaultData();
  return {
    ...base,
    ...value,
    preferences:{...base.preferences,...(value.preferences||{})},
    custom:Array.isArray(value.custom)?value.custom:[],
    selections:Array.isArray(value.selections)?[...value.selections]:base.selections,
    session:isPlainObject(value.session)?value.session:null,
    stats:isPlainObject(value.stats)?value.stats:undefined
  };
}
window.QibanCards={
  reloadArt,
  nearbyChanged:(rooms,message)=>{nearbyRooms=rooms;if($('#nearby-list'))renderNearby(message);},
  flush:async()=>{clearTimeout(saveTimer);await persist();},
  suspend:()=>{
    isSuspended=true;
    pollEpoch++;
    audio.suspend();
    stopTickLoop();
    clearTimeout(botTimer);
    clearTimeout(pollTimer);
    clearTimeout(saveTimer);
    clearTimeout(toastTimer);
    toastTimer=null;
    persist().catch(()=>{});
  },
  resume:()=>{
    isSuspended=false;
    audio.resume();
    startTickLoop();
    if(mode==='offline'){turnRevision=-1;render();}
    scheduleBots();
    schedulePoll();
  }
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.QibanCards.suspend();else window.QibanCards.resume();});
modal.addEventListener('close',()=>{scheduleBots();if(native)bridge('stopDiscovery').catch(()=>{});});
async function boot(){
  try{
    let state;
    if(native){
      const result=await bridge('bootstrap');
      state=result?.state;
      art=result?.characters||[];
      setOriginalTheme(result?.themes||[]);
      personas=result?.personas||[];
      phoneHosting=result?.phoneHosting??!!native;
      phoneInfo=result?.hostInfo||{hosting:false};
    }else{
      state=await browserDB('get');
    }
    let corruptReason='';
    if(state!==undefined&&state!==null&&state!==''){
      try{
        data=parseAndValidateState(state);
      }catch(err){
        corruptReason=err?.message||'存档格式错误';
        data=defaultData();
        console.warn('[qiban-cards] corrupt save recovered:',corruptReason);
      }
    }
    applyCatalog({characters:art,themes:originalTheme()?[originalTheme()]:[]});
    if(data.offline){
      try{
        restoreGame(data.offline);
      }catch{
        data.offline=null;
        corruptReason=corruptReason||'对局存档损坏';
      }
    }
    if(corruptReason){
      void persist().catch(()=>{});
    }
    render();
    if(corruptReason){
      toast('检测到牌桌存档异常，已恢复默认存档');
    }
    startTickLoop();
    if(native)await bridge('ready');
  }catch(e){
    fitOriginalStage();
    root.innerHTML=`<main class="boot-error" role="alert"><div class="boot-error-card"><h1>牌桌载入失败</h1><p>${escape(e?.message||'发生未知错误')}</p><button type="button" class="primary" data-do="resetAndRetry">重置存档并重试</button></div></main>`;
    const btn=root.querySelector('[data-do="resetAndRetry"]');
    if(btn){
      btn.onclick=async()=>{
        data=defaultData();
        mode='lobby';
        game=null;
        room=null;
        await persist().catch(()=>{});
        void boot();
      };
    }
    if(native)await bridge('ready').catch(()=>{});
  }
}
window.addEventListener('resize',fitOriginalStage);window.visualViewport?.addEventListener('resize',fitOriginalStage);
document.addEventListener('keydown',e=>{if(modal.open||mode==='lobby'||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;const id=e.key.toLowerCase()==='h'?'hint':e.key.toLowerCase()==='p'?'pass':e.key==='Enter'?'play':e.key==='Escape'?'clear':'';if(id){e.preventDefault();const b=root.querySelector(`[data-do="${id}"]`);if(b&&!b.disabled)handle(id);}});
startTickLoop();
boot();
