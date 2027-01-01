(() => {
  'use strict';

  const $ = s => document.querySelector(s),
    call = (command, fields = {}) => window.QibanAndroid.call({
      command,
      ...fields
    });
  document.addEventListener('submit', e => e.preventDefault(), true);
  const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
  let state = null,
    archive = null,
    ready = false,
    busy = false,
    search = false,
    camera = false,
    listening = false,
    nonce = '',
    selected = '',
    readyData = null,
    bodyState = {},
    currentPane = '',
    editingMessage = null,
    universalActions = [],
    arState = { active: false, placed: false, scalePreset: 'tabletop' },
    arAdjustOpen = false,
    cleanDesk = false,
    hudHidden = false,
    captionExpanded = false,
    lastNormalModel = '',
    pendingChibiVariant = '',
    timer;
  const ACCENT_PRESETS = [
    { id: 'champagne', name: '香槟金', color: '#DFC191', mode: 'obsidian' },
    { id: 'amethyst', name: '柔紫晶', color: '#9B87F5', mode: 'obsidian' },
    { id: 'daiblue', name: '黛蓝', color: '#3B5B8C', mode: 'paper' },
    { id: 'plum', name: '绛紫', color: '#7C4D6B', mode: 'paper' },
    { id: 'sage', name: '苔雾绿', color: '#4D8B72', mode: 'both' },
    { id: 'slate', name: '雾蓝灰', color: '#5B6B8C', mode: 'both' }
  ];
  function applyHomeTheme(modeRaw, accentId, accentColor) {
    const mode = (modeRaw === 'paper' || modeRaw === 'light') ? 'paper' : 'obsidian';
    const root = document.documentElement;
    if (root?.dataset) root.dataset.theme = mode;
    const preset = ACCENT_PRESETS.find(p => p.id === accentId);
    const color = (accentColor && /^#[0-9a-f]{6}$/i.test(accentColor))
      ? accentColor
      : (preset?.color || (mode === 'paper' ? '#3B5B8C' : '#DFC191'));
    const num = parseInt(color.slice(1), 16);
    const luma = (0.299 * ((num >> 16) & 255) + 0.587 * ((num >> 8) & 255) + 0.114 * (num & 255)) / 255;
    root?.style?.setProperty?.('--accent', color);
    root?.style?.setProperty?.('--indigo', color);
    root?.style?.setProperty?.('--accent-ink', luma >= 0.68 ? '#111218' : '#FFFDF9');
  }
  function toggleHud(force) {
    if (cleanDesk || (arState.active && (!arState.placed || arAdjustOpen))) return;
    hudHidden = typeof force === 'boolean' ? force : !hudHidden;
    document.body?.classList?.toggle('hud-hidden', hudHidden);
    const btn = $('#hud-restore');
    if (btn) btn.hidden = !hudHidden;
  }
  const SNOWBREAK_IDS = ['Enya', 'Fenny', 'Katya', 'Cherno', 'Longyan', 'Nerida', 'Mia', 'Clarina', 'HeimdallQ'];
  const CHARACTER_NAMES = {
    Enya: '恩雅护士',
    Fenny: '芬妮婚皮',
    Katya: '凯茜娅婚皮',
    Cherno: '琴诺',
    Longyan: '胧嫣',
    Nerida: '奈莉德',
    Mia: '米娅',
    Clarina: '克拉丽娜',
    HeimdallQ: '海姆达尔 · Q版小人',
    generic: '本地伙伴'
  };
  const CHIBI_VARIANT_BY_CHAR = {
    Fenny: 'standing_fenny_starshine',
    Katya: 'standing_katya',
    Longyan: 'standing_longyan'
  };
  const isSnowbreak = id => SNOWBREAK_IDS.includes(id);
  const labels = {
    turn_left: '向左转',
    turn_right: '向右转',
    turn_back: '转过身',
    face_front: '转回正面',
    raise_left_hand: '抬左手',
    raise_right_hand: '抬右手',
    raise_both_hands: '抬双手',
    lower_hands: '放下双手',
    close_eyes: '闭眼',
    open_eyes: '睁眼',
    raise_left_leg: '抬左腿',
    raise_right_leg: '抬右腿',
    spread_legs: '分开双腿',
    lower_legs: '恢复腿部',
    gesture_shy: '害羞',
    gesture_nod: '点头',
    gesture_shake: '摇头',
    gesture_tilt_left: '向左歪头',
    gesture_tilt_right: '向右歪头',
    gesture_look_left: '向左看',
    gesture_look_right: '向右看',
    gesture_bow: '鞠躬',
    gesture_open_arms: '张开双臂',
    gesture_wave_left: '左手挥手',
    gesture_wave_right: '右手挥手',
    head: '头部互动',
    left: '左手互动',
    right: '右手互动',
    home_login: '登录招呼',
    home_invite: '邀请互动',
    home_shy: '害羞',
    home_check: '检查动作',
    home_kiss: '亲吻',
    home_jealous: '吃醋',
    home_marry: '婚礼互动',
    home_sigh: '叹气',
    home_stage: '主页展示',
    home_stand: '站立待机',
    show_02: '展示02',
    show_03: '展示03',
    show_04: '展示04',
    show_05: '展示05',
    sequence: '完整展示',
    idle_01: '待机变化01',
    idle_02: '待机变化02'
  };
  const date = value => new Date((value + 978307200) * 1000).toLocaleString();
  const lib = () => archive.settings.personas,
    role = () => lib().cards.find(c => c.id === archive.personaSessionKey) || lib().cards[0];
  function notice(text) {
    clearTimeout(timer);
    $('#notice').textContent = text;
    $('#notice').style.display = 'block';
    timer = setTimeout(() => $('#notice').style.display = 'none', 6500);
  }
  function stageFrame() {
    return window.QibanStageLifecycle ? window.QibanStageLifecycle.getFrame() : $('#model');
  }
  function isStagePaused() {
    if (window.QibanStageLifecycle) {
      return window.QibanStageLifecycle.isStagePaused({
        stageSuspended,
        panelOpen: Boolean($('#panel')?.open),
        currentPane
      });
    }
    return Boolean(stageSuspended || document.hidden);
  }
  function stage(value) {
    if(selected.startsWith('portrait:')){if(value.type==='resume')value={type:'pause',value:false};else if(value.type==='pause')value={type:'pause',value:true};else if(value.type==='action'||value.type==='play'||value.type==='sample')value={type:'expression',name:value.id,once:true};else if(value.type==='stop')value={type:'mood',value:'neutral'};}
    const win = stageFrame()?.contentWindow;
    if (win) win.postMessage({
      qibanStageCommand: value
    }, location.origin);
  }
  function head(vectors) {
    return {
      duration: 3,
      poses: vectors.map((head, i) => ({
        time: i * 3 / (vectors.length - 1),
        head
      }))
    };
  }
  function gesture(id) {
    const vectors = {
      gesture_nod: [[0, 0, 0], [0, 12, 0], [0, -4, 0], [0, 8, 0], [0, 0, 0]],
      gesture_shake: [[0, 0, 0], [-18, 0, 0], [18, 0, 0], [-10, 0, 0], [0, 0, 0]],
      gesture_tilt_left: [[0, 0, 0], [0, 0, -12], [0, 0, -12], [0, 0, 0]],
      gesture_tilt_right: [[0, 0, 0], [0, 0, 12], [0, 0, 12], [0, 0, 0]],
      gesture_look_left: [[0, 0, 0], [-25, 0, 0], [-25, 0, 0], [0, 0, 0]],
      gesture_look_right: [[0, 0, 0], [25, 0, 0], [25, 0, 0], [0, 0, 0]]
    };
    if (vectors[id]) return head(vectors[id]);
    if (id === 'gesture_shy') return {
      duration: 4,
      poses: [{
        time: 0,
        head: [0, 0, 0],
        smile: 0
      }, {
        time: 1.2,
        head: [15, 8, -6],
        smile: .3
      }, {
        time: 2.8,
        head: [15, 8, -6],
        smile: .3
      }, {
        time: 4,
        head: [0, 0, 0],
        smile: 0
      }]
    };
    if (id === 'gesture_bow') return {
      duration: 3,
      poses: [{
        time: 0,
        head: [0, 0, 0],
        torso: [0, 0, 0]
      }, {
        time: 1.2,
        head: [0, 8, 0],
        torso: [0, 10, 0]
      }, {
        time: 3,
        head: [0, 0, 0],
        torso: [0, 0, 0]
      }]
    };
    if (id === 'gesture_open_arms') return {
      duration: 4,
      poses: [{
        time: 0,
        leftHand: [0, 0, 0],
        rightHand: [0, 0, 0]
      }, {
        time: 1.5,
        leftHand: [-.55, .4, .12],
        rightHand: [.55, .4, .12]
      }, {
        time: 2.5,
        leftHand: [-.55, .4, .12],
        rightHand: [.55, .4, .12]
      }, {
        time: 4,
        leftHand: [0, 0, 0],
        rightHand: [0, 0, 0]
      }]
    };
    if (id === 'gesture_wave_left' || id === 'gesture_wave_right') {
      const left = id.endsWith('left'),
        sign = left ? -1 : 1;
      return {
        duration: 4,
        poses: [[0, 0, 0], [sign * .3, .9, .15], [sign * .5, .85, .15], [sign * .2, .9, .15], [sign * .5, .85, .15], [0, 0, 0]].map((v, i) => ({
          time: i * .8,
          [left ? 'leftHand' : 'rightHand']: v
        }))
      };
    }
    return null;
  }
  function action(id, motion, automatic = false) {
    if(id==='stop')return stage({type:'stop'});
    if(id==='procedural')return stage({type:'gesture',id,plan:motion,automatic});
    if(id.startsWith('universal_'))return stage({type:'learned',id:id.slice(10),automatic});
    if(id.startsWith('universal:'))return stage({type:'learned',id:id.slice(10),automatic});
    if(id.startsWith('snowbreak_'))return stage({type:'sample',id:id.slice(10),withVoice:automatic?false:state.preferences?.snowbreakVoice!==false,automatic});
    if(id.startsWith('enya_yuki_'))return stage({type:'learned',id:id.slice(5),automatic});
    const variant=/^(?:enya|fenny|snowbreak)_(mode|outfit)_(.+)$/.exec(id);
    if(variant){const selection=readyData?.selection||{mode:'standing',outfit:'normal'},mode=variant[1]==='mode'?variant[2]:selection.mode,outfit=variant[1]==='outfit'?variant[2]:selection.outfit;const item=(readyData?.variants||[]).find(v=>v.mode===mode&&v.outfit===outfit);if(item)stage({type:'variant',id:item.id});return;}
    if((readyData?.samples||[]).includes(id))return stage({type:'sample',id,automatic});

    if (id.startsWith('variant:')) return stage({
      type: 'variant',
      id: id.slice(8)
    });
    if (id.startsWith('sample:')) return stage({
      type: 'sample',
      id: id.slice(7),
      withVoice:state.preferences?.snowbreakVoice!==false,
      automatic
    });
    if (id.startsWith('learned:')) return stage({
      type: 'learned',
      id: id.slice(8),
      automatic
    });
    const plan = gesture(id);
    stage(plan ? {
      type: 'gesture',
      id,
      plan,
      automatic
    } : {
      type: 'body',
      id,
      automatic
    });
  }
  async function refresh() {
    state = await call('bootstrap');
    archive = state.archive;
    if (state.arState && typeof state.arState.active === 'boolean') arState = state.arState;
    applyHomeTheme(state.preferences?.uiThemeMode, state.preferences?.uiAccentId, state.preferences?.accentColor);
    applyTouchPolicy();
    render();
    syncARUI();
    return state;
  }
  const icon=window.QibanUI.icon;
  let personaDraft=null,personaID='',personaTab='AI 人设',attachedImage=null,voiceCall=false,visionTicket=0,visionBusy=false,lastCoreDiagReport=null,lastCoreStageSnap=null,sleepCheckTicket=0,stageSuspended=false;
  const paneParents={api:'settings',services:'api',service:'services',persona:'settings',speech:'settings',history:'settings',messages:'settings',memories:'settings',diary:'settings',appearance:'settings',snowbreak:'settings',embodiment:'settings',assets:'settings',network:'settings','core-diag':'settings',images:'',actions:'','display-menu':'',mood:'actions','body-state':'actions',sources:'',greetings:'','edit-message':'messages','persona-transfer':'persona-return','prompt-preview':'persona-return','local-vision':'images'};
  function syncARUI() {
    const active = Boolean(arState?.active);
    const placing = active && (!arState.placed || arAdjustOpen);
    const snow = isSnowbreak(state?.selectedModel);
    const arBtn = $('#ar-btn');
    if (arBtn) arBtn.hidden = !snow;
    document.documentElement?.classList?.toggle('ar-active', active);
    document.body?.classList?.toggle('ar-active', active);
    document.body?.classList?.toggle('ar-placing', placing);
    document.body?.classList?.toggle('clean-desk', Boolean(cleanDesk));
    const hud = $('#ar-hud');
    if (hud) hud.hidden = !active;
    const adj = $('#ar-adjust-bar');
    if (adj) adj.hidden = !placing;
    const cleanBtn = $('#clean-exit');
    if (cleanBtn) cleanBtn.hidden = !cleanDesk;
    const chibiBtn = $('#ar-chibi-btn');
    if (chibiBtn) chibiBtn.textContent = (state?.selectedModel === 'HeimdallQ' || state?.preferences?.proportionMode === 'chibi') ? 'Q版小人' : '1:1原比';
    const presetBtn = $('#ar-preset-btn');
    if (presetBtn) presetBtn.textContent = arState?.scalePreset === 'realScale' ? '1:1等身' : '桌面手办';
    const adjBtn = $('#ar-adjust-btn');
    if (adjBtn) adjBtn.textContent = placing ? '完成调整' : '放置/调高';
    const confirmBtn = $('#ar-confirm-btn');
    if (confirmBtn) confirmBtn.textContent = arState?.placed ? '完成调整' : '确认放置';
    const hint = $('#ar-hint');
    if (hint) hint.textContent = arState?.placed ? '模型已锁定位置 · 可微调高度 / 大小 / 朝向，或点击完成' : '对准桌面或地面后点击「确认放置」，支持升降贴地与缩放';
  }
  function render() {
    if(!archive)return;
    const last=archive.messages.at(-1),reply=last?.role==='assistant'?last:null;
    const wrap=$('#caption-wrap');
    if(wrap)wrap.hidden=!reply;
    $('#caption').hidden=!reply;$('#caption').textContent=display(reply);
    $('#thinking').hidden=!busy;$('#connect-api').hidden=busy||Boolean(archive.settings.endpoint);
    $('#search').hidden=!archive.settings.services?.search?.enabled;
    $('#greeting').hidden=archive.messages.length>0||!role().firstMessages?.length;
    $('#send').disabled=busy||(!$('#input').value.trim()&&!attachedImage);
    $('#sources').hidden=!reply?.sources?.length;$('#sources').textContent=`本轮检索来源（${reply?.sources?.length||0}）`;
    if(currentPane==='messages'&&document.activeElement?.id!=='history-input')messages();
  }
  function display(message){if(!message)return '';if(message.role==='assistant'){try{const raw=message.content.trim().replace(/^```(?:json)?\s*|\s*```$/g,'');const obj=JSON.parse(raw);if(typeof obj.reply==='string')return obj.reply;}catch{}}return message.content||'';}
  let modelChange = Promise.resolve();
  function queueModelChange(work) {
    const queued = modelChange.then(work);
    modelChange = queued.catch(() => {});
    return queued;
  }

  async function loadModel(file) {
    if (!file) return;
    sleepCheckTicket++;
    selected = file;
    nonce = crypto.randomUUID();
    ready = false;
    readyData = null;
    await call('modelNonce', {
      nonce
    });
    $('#empty').hidden = true;
    if (window.QibanStageLifecycle) {
      window.QibanStageLifecycle.mount(file);
    } else if ($('#model')) {
      const frame = $('#model');
      const previous = frame.contentWindow;
      try {
        if (previous?.QibanPortrait) {
          previous.QibanPortrait.player?.dispose?.();
        } else if (previous?.SnowbreakHost) {
          previous.SnowbreakHost.receive({ type: 'pause' });
          previous.SnowbreakHost.receive({ type: 'dispose' });
        }
      } catch (error) {
        if (error?.name !== 'SecurityError') throw error;
      }
      frame.src = file.startsWith('portrait:')
        ? '/presentation/index.html'
        : '/stage/' + (file.endsWith('.json') ? 'generic.html' : 'index.html');
    }
  }
  function loadStage() {
    const paused = isStagePaused();
    if (selected.startsWith('portrait:')) {
      window.QibanStageLifecycle?.applyStoredPortraitBudget?.();
      const model = state.portraits?.models?.find(m => 'portrait:' + m.id === selected);
      if (model) stage({ type: 'load', model, base: new URL(model.base, location.href).href, paused });
      else notice('请重新导入官方2D素材包。');
      return;
    }
    stage({ type: 'load', url: '/package/' + selected, nonce, paused });
    stage({type:'voice',enabled:state.preferences?.snowbreakVoice!==false});
    stage({
      type: 'voiceLanguage',
      language: archive.settings.speech.language
    });
    if (state?.universalMotions && selected.endsWith('.snowbreak')) {
      stage({ type: 'universalMotions', catalog: state.universalMotions });
    }
  }
  function button(id, text, cls = '') {
    return `<button type="button" data-do="${id}" class="${cls}">${escape(text)}</button>`;
  }
  function field(id, label, value, large = false, type = 'text') {
    return `<label>${escape(label)}${large ? `<textarea id="${id}" rows="5">${escape(value)}</textarea>` : `<input id="${id}" type="${type}" value="${escape(value)}">`}</label>`;
  }
  function check(id, label, value) {
    return `<label class="check"><span>${escape(label)}</span><input id="${id}" type="checkbox" ${value ? 'checked' : ''}></label>`;
  }
  function options(id, label, values, value) {
    return `<label>${escape(label)}<select id="${id}">${values.map(([v, t]) => `<option value="${escape(v)}" ${String(value) === String(v) ? 'selected' : ''}>${escape(t)}</option>`).join('')}</select></label>`;
  }
  function panel(title,html,pane){
    const menu=['actions','images','greetings','persona-transfer','display-menu'].includes(pane);if(!menu)stage({type:'pause'});call('editing',{value:!menu}).catch(()=>{});call('homePage',{open:!menu}).catch(()=>{});restoreModel();currentPane=pane;
    $('#panel').dataset.pane=pane;$('#panel-title').textContent=title;$('#panel-content').innerHTML=html;
    $('#panel-back').hidden=!paneParents[pane];window.QibanUI.hydrate($('#panel-content'));
    if(!$('#panel').open)$('#panel').showModal();$('#panel').scrollTop=0;
  }
  function close(resumeStage=true){visionTicket++;sleepCheckTicket++;restoreModel();call('homePage',{open:false}).catch(()=>{});if($('#confirmation').open)$('#confirmation').close();$('#panel').close();currentPane='';personaDraft=null;if(resumeStage) stage({type:'resume'});call('editing',{value:false}).catch(()=>{});}
  function restoreModel() {
    if (window.QibanStageLifecycle) {
      window.QibanStageLifecycle.restoreToBody();
    } else if ($('#model') && $('#model').parentElement !== document.body) {
      if (typeof document.body.moveBefore === 'function') document.body.moveBefore($('#model'), document.body.firstChild);
      else document.body.prepend($('#model'));
      $('#model').removeAttribute('style');
    }
  }
  function nav(id,title,symbol,summary='',disabled=false){return `<button type="button" ${disabled?'disabled':`data-do="${id}"`} class="nav-row${disabled?' disabled':''}">${icon(symbol)}<span class="row-copy">${escape(title)}${summary?`<small>${escape(summary)}</small>`:''}</span>${disabled?'':icon('chevron.right','chevron')}</button>`;}
  function heading(title){return `<h3 class="section-title">${escape(title)}</h3>`;}
  function slider(id,label,value,min,max,step=.01){return `<label>${escape(label)}<span class="slider-value" data-value="${id}">${Number(value).toFixed(step===.1?1:2)}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${Number(value)}"></label>`;}
  function confirm(title,description,label,work,danger=false){$('#confirmation-content').innerHTML=`<h3>${escape(title)}</h3><p>${escape(description)}</p><button id="confirm-go" class="${danger?'danger':''}">${escape(label)}</button><button id="confirm-cancel">取消</button>`;$('#confirmation').showModal();$('#confirm-cancel').onclick=()=>$('#confirmation').close();$('#confirm-go').onclick=()=>{$('#confirmation').close();run(work);};}
  async function preference(key,value){await call('preference',{key,value});state.preferences={...state.preferences,[key]:value};}
  function modelName(){return readyData?.displayName||(CHARACTER_NAMES[state?.selectedModel]||'本地伙伴');}
  function settings(){
    const selected=state.selectedModel,prefs=state.preferences||{},snow=isSnowbreak(selected),perf=['performance','balanced','powersave'].includes(state.renderer)?state.renderer:'balanced';
    const ori=prefs.appOrientationMode||'auto',prop=prefs.proportionMode||'normal',uiTheme=prefs.uiThemeMode||'obsidian';
    const uiAccent=prefs.uiAccentId||(uiTheme==='paper'?'daiblue':'champagne');
    const t=prefs.taptic||{hapticEnabled:true,hapticStrength:0.75,soundEnabled:true,soundVolume:0.35,soundTimbre:'crystal',triggerEdge:'right'};
    const hStr=Number(t.hapticStrength??0.75),sVol=Number(t.soundVolume??0.35);
    const swatchHtml=`<div class="tuning-block"><span style="font-size:15px">主题强调色</span><div class="swatch-grid">${ACCENT_PRESETS.map(p=>`<button type="button" class="swatch-btn${uiAccent===p.id?' active':''}" data-accent="${p.id}" aria-label="${p.name}"><span class="swatch-dot" style="background:${p.color}"></span><small>${p.name}</small></button>`).join('')}</div></div>`;
    const tapticHtml=`${options('trigger-edge','边缘快切触发侧',[['right','右边缘'],['left','左边缘'],['both','双侧边缘']],t.triggerEdge||'right')}`
      +`${nav('customize-rail','自定义侧滑快切栏','slider.horizontal.3','自由排序或显示 / 隐藏（含「办公」直达）')}`
      +`${check('taptic-haptic-on','交互震动反馈（六段式）',t.hapticEnabled!==false)}`
      +`<div class="tuning-block">${slider('taptic-haptic-str','震动强度',hStr,0,1,.05)}<div class="preset-row">${[['轻盈 0.45',0.45],['均衡 0.75',0.75],['机械 1.00',1.0]].map(([lbl,val])=>`<button type="button" class="preset-pill${Math.abs(hStr-val)<0.04?' active':''}" data-haptic-preset="${val}">${lbl}</button>`).join('')}</div></div>`
      +`${check('taptic-sound-on','交互微音效（与音乐共存 · 播音自动静默）',t.soundEnabled!==false)}`
      +`<div class="tuning-block">${slider('taptic-sound-vol','微音效音量',sVol,0,1,.05)}${options('taptic-sound-timbre','微音效音色',[['crystal','晶石（清脆）'],['wood','木质（温润）']],t.soundTimbre||'crystal')}</div>`
      +`<div class="tuning-block"><span style="font-size:13px;color:var(--muted)">六段节奏试听面板</span><div class="audition-grid">${[['reveal','1.拉出'],['tick','2.刻度'],['homeAnchor','3.归位'],['confirm','4.确认'],['cancel','5.取消'],['boundary','6.越界']].map(([cue,lbl])=>`<button type="button" class="audition-btn" data-taptic-cue="${cue}">${lbl}</button>`).join('')}</div></div>`;
    panel('设置',`<button data-do="close" class="circle" aria-label="返回陪伴">${icon('chevron.left')}</button><h1 class="large-title">设置</h1><div class="grid settings-shortcuts settings-gap">${[['chat','通讯','bubble.left.and.bubble.right'],['game','游戏','suit.spade.fill']].map(([id,t,i])=>`<button data-do="${id}">${icon(i)}${t}</button>`).join('')}</div><button data-do="new-conversation" class="settings-link">${icon('plus.bubble')}开启新对话</button><button data-do="history" class="settings-link settings-gap">${icon('bubble.left.and.bubble.right')}历史对话／切换对话</button><div class="muted" style="margin:0 0 10px">我的伙伴</div><div class="section hero">${icon('person.crop.circle')}<h3>${escape(role().name||modelName())}</h3>${options('current-model','当前伙伴',state.models.map(m=>[m.id,m.name||(CHARACTER_NAMES[m.id]||m.id)]),state.selectedModel)}${snow?check('source-voice',modelName()+'原声',prefs.snowbreakVoice!==false):''}<button data-do="appearance" class="switch-model full">${icon('arrow.triangle.2.circlepath')}切换 / 导入伙伴</button></div>`
      +`${heading('外观与交互')}<div class="section group">${options('ui-theme-mode','外观主题（双态联动）',[['obsidian','暗夜丝绒（Obsidian）'],['paper','暖调宣纸（Paper）'],['system','跟随系统']],uiTheme)}${swatchHtml}${tapticHtml}${check('show-background','显示背景',prefs.showSceneBackground!==false)}${(readyData?.backgrounds||[]).length?options('background-name','场景',readyData.backgrounds.map(n=>[n,({Morning_BG:'清晨',SunnyDay_BG:'晴天',Night_BG:'夜晚'}[n]||n)]),prefs.sceneBackgroundName||'Morning_BG'):''}${options('orient-mode','屏幕方向（桌宠显示器）',[['auto','自动跟随旋转'],['portrait','锁定竖屏'],['landscape','锁定横屏']],ori)}${check('desk-keep-awake','常亮不息屏（桌宠显示器）',Boolean(prefs.deskPetKeepAwake))}${options('prop-mode','3D 角色比例',[['normal','1:1 原比例'],['chibi','Q版大头身']],prop)}${check('deferred-interaction','按住拖动结束后再回应',prefs.deferredInteraction!==false)}</div>`
      +`${heading('引擎与模型')}<div class="section group">${nav('api','模型与自定义 API（含密钥保险箱）','slider.horizontal.3')}${nav('persona','人设与陪伴','person.text.rectangle')}${nav('appearance','2D 立绘／3D 展示切换','person.crop.rectangle.stack')}${nav('snowbreak','导入尘白角色与 AR 动作包','person.crop.rectangle.stack')}${!snow?nav('embodiment','身体、触碰与光照','sun.max'):`<p class="muted">采用 4K PBR / MatCap 光照与实时地面投影，兼容全部尘白角色与官方海姆达尔 Q 版小人。</p>`}${options('perf-mode','性能与画质调度',[['performance','性能模式 · 4K原画（满血打光）'],['balanced','普通模式 · 2K均衡（日常推荐）'],['powersave','省电模式 · 1K低功耗']],perf)}${nav('speech','离线语音与中／日配音','speaker.wave.2')}</div>`
      +`${heading('数据与同步')}<div class="section group">${nav('backup','导出 .qbackup 完整备份','square.and.arrow.up.on.square')}${nav('restore','从 .qbackup / JSON 恢复备份','arrow.triangle.2.circlepath')}${nav('assets','本地素材库管理','person.crop.rectangle.stack')}${nav('chat','WebDAV 云同步','globe','前往通讯 → 设置 → WebDAV 同步')}<details class="group-item"><summary>旧版数据与兼容（原生记忆 / 日记）</summary><div class="stack"><p class="muted" style="padding:0">通讯页已启用 5.5 伴侣灵魂（状态卡、情绪印象档案、总目录与羁绊手信）。下方旧版主页记录仅作兼容保留，不再与新档案冲突。</p>${nav('chat','前往通讯查看 5.5 情绪印象档案','sparkles')}${nav('messages','主页聊天记录','bubble.left.and.bubble.right')}${nav('memories','旧版原生记忆（仅主页兼容）','heart.text.square')}${nav('diary','旧版原生日记（仅主页兼容）','book')}</div></details></div>`
      +`${heading('自检与诊断')}<div class="section group"><p class="muted" style="padding:14px 16px 4px">设备：${escape(state.device||'Android')} · 版本 ${escape(state.version||'')}</p><p id="core-diag-mem" class="muted" style="padding:0 16px 8px">正在读取实时内存与热态…</p><button data-do="core-diag" class="nav-row">${icon('waveform')}<span class="row-copy">一键核心本体自检（qiban-core-diag/1）<small>独立于通讯壳：采集内存、3D/2D 帧率、rAF 休眠、主线程、存储与 Vault 审计并导出 .md</small></span>${icon('chevron.right','chevron')}</button><button data-do="release-memory" class="nav-row">${icon('arrow.triangle.2.circlepath')}<span class="row-copy">释放显存与贴图缓存<small>切换高精模型后可手动回收 GPU 与解码缓存，并实时刷新内存读数</small></span></button>${nav('network','手机本地与 UU 联机诊断','network')}${nav('chat','通讯自检日志与性能实验室','sparkles','前往通讯 → 设置 → 自检日志与测试台')}</div>`
      +`<p class="muted">本地保存 · 自定义服务 · Android 1 GB 模型流式引擎<br>人设、聊天与记忆随角色卡保存。语音、AR 现实投射和后置识图按需开启。</p>`,'settings');
    $('#current-model').onchange=e=>{const id=e.target.value;return run(()=>selectModel(id));};
    if($('#source-voice'))$('#source-voice').onchange=e=>run(async()=>{await preference('snowbreakVoice',e.target.checked);stage({type:'voice',enabled:e.target.checked});});
    $('#show-background').onchange=e=>run(async()=>{await preference('showSceneBackground',e.target.checked);stage({type:snow?'scene':'background',visible:e.target.checked,name:prefs.sceneBackgroundName||'Morning_BG'});});
    if($('#background-name'))$('#background-name').onchange=e=>run(async()=>{await preference('sceneBackgroundName',e.target.value);stage({type:'background',visible:$('#show-background').checked,name:e.target.value});});
    if($('#orient-mode'))$('#orient-mode').onchange=e=>run(async()=>{await preference('appOrientationMode',e.target.value);notice('屏幕方向设置已保存。');});
    if($('#prop-mode'))$('#prop-mode').onchange=e=>run(async()=>{await preference('proportionMode',e.target.value);if(isSnowbreak(state?.selectedModel)&&state.selectedModel!=='HeimdallQ')stage({type:'proportionMode',mode:e.target.value});notice('3D 角色比例已更新。');});
    if($('#deferred-interaction'))$('#deferred-interaction').onchange=e=>run(async()=>{await preference('deferredInteraction',e.target.checked);stage({type:'deferredFeedback',enabled:e.target.checked});notice(e.target.checked?'已开启：拖动互动松手后再自然回应。':'已关闭延迟回应。');});
    if($('#desk-keep-awake'))$('#desk-keep-awake').onchange=e=>run(async()=>{await preference('deskPetKeepAwake',e.target.checked);notice(e.target.checked?'已开启常亮不息屏（桌宠模式）。':'已恢复系统自动息屏。');});
    if($('#ui-theme-mode'))$('#ui-theme-mode').onchange=e=>run(async()=>{await preference('uiThemeMode',e.target.value);await refresh();settings();notice('已切换外观主题并同步全应用。');});
    if($('#trigger-edge'))$('#trigger-edge').onchange=e=>run(async()=>{await preference('triggerEdge',e.target.value);state.preferences.taptic={...(state.preferences.taptic||{}),triggerEdge:e.target.value};call('tapticTest',{cue:'tick'}).catch(()=>{});});
    if($('#taptic-haptic-on'))$('#taptic-haptic-on').onchange=e=>run(async()=>{await preference('hapticEnabled',e.target.checked);state.preferences.taptic={...(state.preferences.taptic||{}),hapticEnabled:e.target.checked};});
    if($('#taptic-haptic-str'))$('#taptic-haptic-str').onchange=e=>run(async()=>{const v=Number(e.target.value);await preference('hapticStrength',v);state.preferences.taptic={...(state.preferences.taptic||{}),hapticStrength:v};call('tapticTest',{cue:'homeAnchor'}).catch(()=>{});});
    if($('#taptic-sound-on'))$('#taptic-sound-on').onchange=e=>run(async()=>{await preference('soundEnabled',e.target.checked);state.preferences.taptic={...(state.preferences.taptic||{}),soundEnabled:e.target.checked};});
    if($('#taptic-sound-vol'))$('#taptic-sound-vol').onchange=e=>run(async()=>{const v=Number(e.target.value);await preference('soundVolume',v);state.preferences.taptic={...(state.preferences.taptic||{}),soundVolume:v};call('tapticTest',{cue:'confirm'}).catch(()=>{});});
    if($('#taptic-sound-timbre'))$('#taptic-sound-timbre').onchange=e=>run(async()=>{await preference('soundTimbre',e.target.value);state.preferences.taptic={...(state.preferences.taptic||{}),soundTimbre:e.target.value};call('tapticTest',{cue:'confirm'}).catch(()=>{});});
    if($('#perf-mode'))$('#perf-mode').onchange=e=>run(async()=>{const r=await call('renderQuality',{value:e.target.value});state.renderer=r.value||e.target.value;notice('已切换至：'+({performance:'性能模式（4K）',balanced:'普通模式（2K）',powersave:'省电模式（1K）'}[state.renderer]||state.renderer));});
    refreshCoreMemLine();
  }
  function formatCoreMemLine(mem,thermal){
    if(!mem)return '';
    const bits=[`Native ${mem.nativeHeapAllocatedMB??'—'} MB`,`JVM ${mem.jvmUsedMB??'—'}/${mem.jvmMaxMB??'—'} MB`,`系统可用 ${mem.availMemMB??'—'} MB`];
    if(thermal?.thermalState)bits.push(`热态 ${thermal.thermalState}`);
    if(mem.lastReleaseBeforeMB!=null&&mem.lastReleaseAfterMB!=null)bits.push(`上次释放 ${mem.lastReleaseBeforeMB}→${mem.lastReleaseAfterMB} MB`);
    return bits.join(' · ');
  }
  async function refreshCoreMemLine(){
    try{
      const r=await call('getCoreDiagnostics',{includeMarkdown:false});
      const el=$('#core-diag-mem');
      if(el&&r?.memory)el.textContent=formatCoreMemLine(r.memory,r.thermalBudget);
    }catch{}
  }
  async function probeStageSnapshot({verifySleep=false,expectedTicket=null,requirePaused=false}={}){
    const snap={};
    try{
      const win = stageFrame()?.contentWindow;
      if(!win)return snap;
      const is2d=selected.startsWith('portrait:');
      const readPerf=()=>is2d
        ?(win.QibanPortrait&&typeof win.QibanPortrait.performance==='function'?win.QibanPortrait.performance():null)
        :(win.SnowbreakHost&&typeof win.SnowbreakHost.performance==='function'?win.SnowbreakHost.performance():null);
      const initialPerf=readPerf();
      if(win.SnowbreakHost&&!is2d){
        const tex=typeof win.SnowbreakHost.textureBudgetState==='function'?win.SnowbreakHost.textureBudgetState():null;
        if(initialPerf||tex)snap.snowbreak={performance:initialPerf||{},textureBudget:tex||{}};
      }
      if(win.QibanPortrait&&is2d&&initialPerf){
        snap.portrait2d=initialPerf;
      }
      if(verifySleep){
        const surface=is2d?'portrait':'snowbreak';
        const before=Number(initialPerf?.frames);
        if(Number.isFinite(before)){
          await new Promise(resolve=>setTimeout(resolve,500));
          if(expectedTicket!==null&&(expectedTicket!==sleepCheckTicket||(requirePaused&&!stageSuspended))){
            return null;
          }
          const afterPerf=readPerf();
          if(afterPerf){
            if(is2d){
              snap.portrait2d=afterPerf;
            }else if(snap.snowbreak){
              snap.snowbreak.performance=afterPerf;
            }else{
              snap.snowbreak={performance:afterPerf,textureBudget:{}};
            }
          }
          const after=Number(afterPerf?.frames);
          const delta=Number.isFinite(after)?Math.max(0,after-before):null;
          snap.rafSleepCheck={surface,verified:delta!==null,paused:true,windowMs:500,framesBefore:before,framesAfter:Number.isFinite(after)?after:null,frameDelta:delta,asleep:delta===0};
        }
      }
    }catch{}
    return snap;
  }
  async function coreDiag(){
    panel('核心本体原生自检',`<div class="section"><p class="muted">正在采集 8 项核心探针（含 500ms 暂停态 rAF 休眠验证）…</p></div>`,'core-diag');
    const ticket=++sleepCheckTicket;
    const stageSnap=await probeStageSnapshot({verifySleep:true,expectedTicket:ticket,requirePaused:false});
    if(!stageSnap||ticket!==sleepCheckTicket||currentPane!=='core-diag')return;
    lastCoreStageSnap=stageSnap;
    const report=await call('getCoreDiagnostics',{includeMarkdown:true,stage:stageSnap});
    lastCoreDiagReport=report;
    const mem=report?.memory||{},mt=report?.mainThread||{},hyg=report?.hygiene||{},th=report?.thermalBudget||{};
    const summary=`Native ${mem.nativeHeapAllocatedMB??'—'} MB · JVM ${mem.jvmUsedMB??'—'} MB · 系统可用 ${mem.availMemMB??'—'} MB · 卡顿(>50ms/>200ms) ${mt.hitchOver50Ms??0}/${mt.hitchOver200Ms??0} · 热态 ${th.thermalState||'nominal'} · Vault ${String(hyg.status||'unknown').toUpperCase()}`;
    panel('核心本体原生自检',`<div class="section"><p class="muted">${escape(summary)}</p><div class="inline">${button('export-core-diag','导出脱敏 .md 报告','primary')}${button('copy-core-diag','复制报告')}${button('core-diag','重新采集')}</div></div><div class="section"><pre class="preview-code">${escape(report?.markdown||JSON.stringify(report||{},null,2))}</pre></div>`,'core-diag');
  }
  function api(){const s=archive.settings;panel('设置',`<form id="api-form"><div class="section group">${nav('services','独立功能接口','network')}<p class="muted">分别配置识图、联网搜索、TTS 和语音识别。未启用的功能沿用原设置。</p></div>${heading('主对话 API')}<div class="section">${field('endpoint','HTTPS 接口地址',s.endpoint)}${field('main-key','API Key（留空保留本设备密钥）','',false,'password')}${field('model-name','模型名称',s.model)}${slider('temperature','温度',s.temperature,0,2,.1)}</div><p class="hint">支持 OpenAI 兼容的 Chat Completions。填写完整接口路径或以 /v1 结尾的地址；当前仅支持 HTTPS。密钥保存在本机安全存储，不包含在备份中。</p><div class="section"><p class="muted">系统提示词、用户身份、AI 角色卡与身体能力，请在主页设置 → 人设与陪伴中管理。</p></div><div class="section group"><button class="full" id="save-api">保存设置</button></div>${heading('数据')}<div class="section group">${button('native-backup','导出本地备份')}${button('restore','从备份恢复')}</div><p class="hint">备份包含聊天、记忆、日记、人设和接口地址，不含密钥。恢复前自动保留当前资料快照。备份文件为明文，请妥善保管。</p><p class="hint">仅在发起对话时连接你配置的服务。最近最多 30 条消息及人设、记忆用于上下文；日记不会自动发送。没有官方登录或自动更新。</p></form>`,'api');$('#api-form').onsubmit=e=>run(async()=>{e.preventDefault();const settings=structuredClone(archive.settings);Object.assign(settings,{endpoint:$('#endpoint').value.trim(),model:$('#model-name').value.trim(),temperature:Number($('#temperature').value)});await call('saveSettings',{settings,mainKey:$('#main-key').value});await refresh();$('#save-api').textContent='已保存';notice('设置已保存。');});}
  const serviceKinds={vision:['图片与镜头识别','photo','跟随主对话接口'],search:['联网搜索','globe','关闭'],tts:['语音合成 TTS','speaker.wave.2','使用本机音色'],asr:['语音识别 ASR','waveform','使用本机识别']};
  const serviceProtocols={vision:[['chatVision','Chat Completions 识图']],search:[['deepSeekSearch','DeepSeek 兼容搜索']],tts:[['deepSeekTTS','DeepSeek TTS'],['openAISpeech','OpenAI 兼容 TTS']],asr:[['deepSeekASR','DeepSeek ASR'],['openAITranscription','OpenAI 兼容 ASR']]};
  function services(){panel('独立功能接口',`<p class="hint">主对话继续负责角色、人设和动作决定。下面各项可分别使用不同服务和密钥。</p>${heading('按功能配置')}<div class="section group">${Object.entries(serviceKinds).map(([key,[name,symbol,fallback]])=>{const p=archive.settings.services?.[key];return nav('service-'+key,name,symbol,p?.enabled?(serviceProtocols[key].find(v=>v[0]===p.apiProtocol)?.[1]||p.apiProtocol):fallback);}).join('')}</div><p class="hint">未启用独立接口时，识图沿用主对话接口；搜索关闭；语音合成与识别使用原来的本机方案。云端接口需要符合所选协议，具体模型和音色由服务商提供。</p>`,'services');}
  function serviceEditor(kind){const p=archive.settings.services?.[kind]||{enabled:false,endpoint:'',model:'',voice:'stella',apiProtocol:serviceProtocols[kind][0][0]},explanation={vision:'启用后，照片、后摄画面和模型截图只发给此识图接口；观察结果交给主对话模型。图片不写入聊天备份。',search:'打开联网搜索开关的对话才检索；仅发送当前问题的前128字，不发送完整聊天、人设或记忆。回复下方可查看来源。',tts:'自动朗读、手动朗读和语音通话使用此接口。仅发送清理旁白后的台词；本机音色保留，关闭独立 TTS 后继续使用。',asr:'每段麦克风录音发送到此接口识别，每段最多30秒，停顿后上传。环境声音分类仍在本机运行。'}[kind];panel(serviceKinds[kind][0],`<form id="service-form"><div class="section">${check('service-on','使用独立接口',p.enabled)}<p class="muted">${explanation}</p></div>${heading('接口配置')}<div class="section">${button('deepseek-preset','填入 DeepSeek 配置')}${options('service-protocol','协议',serviceProtocols[kind],p.apiProtocol)}${field('service-endpoint','完整 HTTPS 接口地址',p.endpoint)}${field('service-key','此功能的 API Key（留空保留）','',false,'password')}<div id="service-model-field">${field('service-model','模型名称',p.model)}</div>${kind==='tts'?field('service-voice','云端音色 ID',p.voice):''}<p id="service-path" class="muted"></p></div><div class="section group"><button class="full" id="save-service">保存此功能</button>${kind!=='asr'?button('test-service','测试当前接口'):''}<div id="service-notice" class="muted"></div></div><p class="hint">每项密钥独立保存在本机，按协议和地址绑定，不会借用主对话密钥，也不进入备份。修改地址或协议后请重新填写此功能的密钥。</p></form>`,'service');const read=()=>({enabled:$('#service-on').checked,apiProtocol:$('#service-protocol').value,endpoint:$('#service-endpoint').value.trim(),model:$('#service-model').value.trim(),voice:$('#service-voice')?.value.trim()||'stella'});const paths={chatVision:'chat/completions',deepSeekSearch:'tools/search',deepSeekTTS:'tools/tts',openAISpeech:'audio/speech',deepSeekASR:'tools/asr',openAITranscription:'audio/transcriptions'};function protocol(){const value=$('#service-protocol').value;$('#service-model-field').hidden=!['chatVision','openAISpeech','openAITranscription'].includes(value);$('#service-path').textContent='当前协议默认路径：/v1/'+paths[value];}protocol();$('#service-protocol').onchange=()=>{protocol();$('#service-key').value='';};$('#service-endpoint').oninput=()=>{$('#service-key').value='';};$('[data-do=deepseek-preset]').onclick=()=>{const proto=serviceProtocols[kind][0][0];$('#service-protocol').value=proto;$('#service-endpoint').value='https://api.deepseek.com/v1/'+paths[proto];$('#service-model').value=kind==='vision'?'deepseek-flash':'';$('#service-key').value='';protocol();};$('#service-form').onsubmit=e=>run(async()=>{e.preventDefault();const settings=structuredClone(archive.settings);settings.services={...settings.services,[kind]:read()};await call('saveSettings',{settings,serviceKeys:{[kind]:$('#service-key').value}});await refresh();$('#service-notice').textContent='已保存：'+(read().enabled?serviceKinds[kind][0]+'使用独立接口':serviceKinds[kind][2]);});if($('[data-do=test-service]'))$('[data-do=test-service]').onclick=()=>run(async()=>{const b=$('[data-do=test-service]');b.disabled=true;$('#service-notice').textContent='正在测试…';try{const r=await call('testService',{kind,profile:read(),key:$('#service-key').value});$('#service-notice').textContent=r.message;}finally{b.disabled=false;}});}
  function emptyCard(){return {id:crypto.randomUUID().toUpperCase(),title:'新角色',name:'伙伴',description:'',personality:'',scenario:'',firstMessages:[],examples:'',systemRules:'',replyRules:'',userName:'',userDescription:'',notes:'',tags:[]};}
  function personas(){personaDraft=structuredClone(lib());personaID=archive.personaSessionKey;personaTab='AI 人设';personaEditor();}
  function globalPersona(){if(!personaDraft)personaDraft=structuredClone(lib());personaTab='用户人设';personaEditor();}
  function editPersona(id){if(!personaDraft)personaDraft=structuredClone(lib());if(id)personaID=id;else{if(personaDraft.cards.length>=50)throw Error('最多保存50张角色卡。');const c=emptyCard();c.title='新角色 '+(personaDraft.cards.length+1);personaDraft.cards.push(c);personaID=c.id;}personaTab='AI 人设';personaEditor();}
  function editor(id,title,value,hint=''){return `<div class="section editor-panel"><h3>${escape(title)}</h3><p class="hint">${escape(hint)}</p><textarea id="${id}" rows="5">${escape(value||'')}</textarea><span class="count" data-count="${id}">${String(value||'').length} 字</span></div>`;}
  function collectPersona(){if(!personaDraft||!$('#persona-form'))return;const card=personaDraft.cards.find(c=>c.id===personaID);for(const e of document.querySelectorAll('[data-card-field]'))card[e.dataset.cardField]=e.value;for(const e of document.querySelectorAll('[data-library-field]'))personaDraft[e.dataset.libraryField]=e.value;if($('#p-first'))card.firstMessages=$('#p-first').value.split(/\n---\n/).filter(v=>v.trim());}
  function personaEditor(){const c=personaDraft.cards.find(c=>c.id===personaID)||personaDraft.cards[0];personaID=c.id;const edit=(key,title,hint,global=false)=>editor((global?'l-':'p-')+key,title,global?personaDraft[key]:c[key],hint).replace('<textarea ',`<textarea data-${global?'library':'card'}-field="${key}" `);let fields='';if(personaTab==='AI 人设')fields=`<div class="section"><h3>角色身份</h3><p class="muted">名字用于 {{char}}，卡片标题方便管理。</p>${field('p-title','卡片标题',c.title)}${field('p-name','AI 的名字 / 自称',c.name)}</div>${edit('description','人物描述','身份、背景、与你的关系')}${edit('personality','性格与说话方式','她怎样倾听、说话与表达情绪')}${edit('scenario','场景','你们目前所处的情境与关系阶段')}${edit('examples','示例对话','支持 {{char}} 与 {{user}}；示例不会当作真实聊天经历。')}<details><summary>开场白与备注</summary>${editor('p-first','开场白',c.firstMessages.join('\n---\n'),'多条之间单独一行写 ---；每条最多8000字、最多20条，只在空对话中手动使用。')}${edit('notes','创作者备注','仅本地管理，不发给 AI。')}</details>`;else if(personaTab==='用户人设')fields=`<div class="section"><h3>全局用户身份</h3><p class="muted">没有专属覆盖时，对所有角色生效。</p>${field('l-userName','希望 AI 怎样称呼你',personaDraft.userName)}</div>${edit('userDescription','关于我','你的身份、偏好、边界与相处方式',true)}<details><summary>当前角色专属的「我」</summary>${field('p-userName','专属称呼，留空继承全局',c.userName)}${edit('userDescription','专属用户人设','留空继承全局；填写后替代全局用户描述。')}</details>`;else if(personaTab==='系统规则')fields=`${edit('systemPrompt','全局系统提示词','所有角色共用的语言、回复长度及相处规则。正文单字段最多100万字，当前人设拼接最多200万字。',true)}${edit('systemRules','当前角色补充规则','仅针对当前角色的特殊要求')}${edit('replyRules','回复补充规则','角色卡的 post_history_instructions 在此作为系统补充规则使用。')}${button('preview-prompt','预览实际发送的提示词','bordered')}`;else fields=`${edit('bodyStyle','陪伴动作风格','描述动作频率、表达方式和边界。App 会保留必要的身体控制协议。',true)}<div class="section"><h3>当前可用的身体映射</h3><p class="muted">由已加载模型决定，不能通过填写人设凭空增加骨骼能力。</p>${(readyData?.bodyActions||[]).map(id=>`<div>${escape(labels[id]||id)}<div class="muted">${escape(id)}</div></div>`).join('')||'<p class="muted">尚未加载可用动作，请返回主页加载伙伴。</p>'}</div>`;panel('人设与陪伴',`<form id="persona-form"><div class="section"><div class="row">${icon('person.text.rectangle')}<div><h3>${escape(c.title)}</h3><span class="muted">当前载体 · ${escape(modelName())}</span></div><button type="button" data-do="persona-transfer" aria-label="人设导入导出">${icon('square.and.arrow.up.on.square')}</button></div>${options('persona-card','角色卡',personaDraft.cards.map(c=>[c.id,c.title]),personaID)}<div class="row">${button('persona-new','＋ 新建')}${button('persona-copy','复制')}</div><p class="muted">为不同伙伴保存不同角色卡。切换人设时分别保留聊天、记忆和日记；编辑草稿不会立即改变正在使用的人设。</p></div><div class="segmented">${['AI 人设','用户人设','系统规则','身体能力'].map(t=>`<button type="button" data-persona-tab="${t}" class="${t===personaTab?'selected':''}">${t}</button>`).join('')}</div>${fields}<div id="persona-notice" class="package-notice"></div><div class="sticky-save"><button class="primary">${icon('checkmark.circle.fill')} 保存并应用到当前伙伴</button></div></form>`,'persona');for(const key of ['title','name','userName'])if($('#p-'+key))$('#p-'+key).dataset.cardField=key;if($('#l-userName'))$('#l-userName').dataset.libraryField='userName';$('#persona-card').onchange=e=>{collectPersona();personaID=e.target.value;personaEditor();};$('#persona-form').onsubmit=e=>run(async()=>{e.preventDefault();collectPersona();const settings=structuredClone(archive.settings);settings.personas=structuredClone(personaDraft);await call('saveSettings',{settings});state=await call('selectPersona',{id:personaID});archive=state.archive;render();$('#persona-notice').textContent='已保存并应用到'+modelName();});}
  let emoRefVoiceID='',emoRefSlots=[];
  function renderEmotionSlots(){
    const host=$('#emo-ref-list');if(!host)return;
    if(!emoRefVoiceID){host.innerHTML='<p class="muted">请先导入高保真 .qvoice 离线语音包后再配置情绪参考槽位。</p>';return;}
    if(!emoRefSlots.length){host.innerHTML='<p class="muted">正在读取槽位状态…</p>';return;}
    host.innerHTML=emoRefSlots.map(s=>{
      const hasUser=Boolean(s.hasUserOverride||s.hasPromptSemantic||s.referenceText);
      const meta=s.durationSeconds!=null
        ?`参考时长 ${Number(s.durationSeconds).toFixed(1)}s · 32kHz 单声道 PCM · ${s.hasPromptSemantic?'已含语义特征':'零错位声学参考'}`
        :(s.fallbackTitle?`当前未单独配置，合成时自动近亲降级至「${escape(s.fallbackTitle)}」`:'尚未配置自定义参考，将沿用默认音色 + 7A-1 韵律调制');
      return `<div class="emo-slot-card"><div class="row"><div><b>${escape(s.title)}</b> <span class="emo-code">${escape(s.emotion)}</span></div><span class="emo-badge emo-${escape(s.badge)}">${escape(s.badgeLabel)}</span></div><p class="muted" style="margin:6px 0">${meta}</p>${s.referenceText?`<p class="muted" style="margin:0 0 6px">参考文本：${escape(s.referenceText)}</p>`:''}<div class="emo-actions"><button type="button" class="bordered" data-emo-import-wav="${escape(s.emotion)}">导入 WAV</button><button type="button" class="bordered" data-emo-preview="${escape(s.emotion)}">用该情绪试听</button><button type="button" class="bordered" data-emo-import-bin="${escape(s.emotion)}">语义 .bin</button><button type="button" class="bordered" data-emo-edit-text="${escape(s.emotion)}">参考文本</button>${hasUser?`<button type="button" class="bordered danger" data-emo-delete="${escape(s.emotion)}">清除恢复默认</button>`:''}</div></div>`;
    }).join('');
  }
  async function loadEmotionSlots(voiceID){
    emoRefVoiceID=voiceID||'';
    if(!emoRefVoiceID){emoRefSlots=[];renderEmotionSlots();return;}
    const res=await call('listEmotionRefs',{voiceID:emoRefVoiceID});
    emoRefSlots=Array.isArray(res.slots)?res.slots:[];
    renderEmotionSlots();
  }
  function speechDraftPrefs(){
    const voices=state.voices||[],voiceID=$('#speech-voice')?.value||archive.settings.speech.voiceID;
    return {...archive.settings.speech,enabled:$('#speech-on')?$('#speech-on').checked:(archive.settings.speech.enabled!==false),autoPlay:$('#auto-play')?$('#auto-play').checked:Boolean(archive.settings.speech.autoPlay),voiceID,language:voices.find(v=>v.id===voiceID)?.language||(voiceID.endsWith('.ja')?'ja':'zh'),speed:Number($('#speech-speed')?.value??archive.settings.speech.speed??1),volume:Number($('#speech-volume')?.value??archive.settings.speech.volume??1),actingIntensity:$('#speech-acting')?.value||archive.settings.speech.actingIntensity||'delicate',computeMode:$('#compute')?.value||archive.settings.speech.computeMode||'automatic'};
  }
  function speech(){
    const p=archive.settings.speech,remote=archive.settings.services?.tts,voices=state.voices||[],hqVoices=voices.filter(v=>!String(v.id||'').startsWith('system.'));
    const acting=['subtle','delicate','expressive'].includes(p.actingIntensity)?p.actingIntensity:'delicate';
    const defEmoVoice=hqVoices.find(v=>v.id===p.voiceID)?.id||hqVoices[0]?.id||'';
    const actingHtml=`<div class="tuning-block" style="padding:0;border:0"><span style="font-size:15px">演技强度</span><input type="hidden" id="speech-acting" value="${acting}"><div class="segmented" style="margin:8px 0 4px">${[['subtle','克制'],['delicate','细腻'],['expressive','戏剧']].map(([k,lbl])=>`<button type="button" data-acting-intensity="${k}" class="${k===acting?'selected':''}">${lbl}</button>`).join('')}</div><p class="muted" style="margin:0">控制情绪驱动的语速、停顿与语义采样张力：克制偏稳重，细腻适合日常陪伴，戏剧更有起伏。</p></div>`;
    const emoPanelHtml=hqVoices.length
      ?`<details class="section emo-slots-panel" id="emo-slots-panel"><summary>角色情绪参考槽位（7 槽 · 更新语音包不覆盖）</summary><div class="stack">${options('emo-ref-voice','目标高保真音色',hqVoices.map(v=>[v.id,v.title+'（'+(v.language==='ja'?'日语':'中文')+'）']),defEmoVoice)}<p class="muted" style="margin:0">独立保存于外部目录。仅导入 WAV 自动启用零错位「声学参考」（分支 B）；额外配齐 prompt_semantic.bin 与参考文本升级「完整情绪参考」（分支 A）。</p><div id="emo-ref-notice" class="package-notice"></div><div id="emo-ref-list" class="stack"></div></div></details>`
      :`<details class="section emo-slots-panel" id="emo-slots-panel"><summary>角色情绪参考槽位（7 槽）</summary><p class="muted" style="margin:8px 0 0">尚未导入高保真 .qvoice 离线语音包。请先导入语音包后再配置角色情绪参考槽位。</p></details>`;
    panel('离线语音',`<form id="speech-form">${remote?.enabled?heading('当前发声来源')+`<div class="section">独立 TTS：${escape(remote.apiProtocol)} · ${escape(remote.voice)}</div>`:''}${heading('离线语音包')}<div class="section">${escape(state.voicePackageName||'尚未导入训练语音包')}${button('import','导入中／日离线语音包')}<p class="muted">选择本机 .qvoice 文件。导入后中、日配音都在手机本机合成，无需连接电脑。系统音色与训练音色分开标明。</p></div>${emoPanelHtml}${heading('全局配音')}<div class="section">${check('speech-on','启用 TTS 语音',p.enabled!==false)}<p id="tts-explanation" class="muted">${p.enabled!==false?'控制陪伴与通讯模式的所有 TTS 配音。':'TTS 已关闭，保留文字对话；可随时重新开启。'}</p>${options('speech-voice',remote?.enabled?'本机备用音色／语言':'音色',voices.map(v=>[v.id,v.title]),p.voiceID)}${check('auto-play','自动朗读 AI 回复',p.autoPlay)}<p class="muted">${p.language==='ja'?'角色说日语，聊天显示中文译文；日文原话可在聊天记录中查看。':'角色说中文。文字对话和语音通话使用同一套配音。'}</p>${slider('speech-speed','语速',p.speed,.7,1.3)}${actingHtml}${slider('speech-volume','音量',p.volume,0,1)}<button class="full" id="save-speech">保存语音设置</button><div id="speech-settings-notice" class="package-notice"></div></div>${heading('安卓硬件加速')}<div class="section">${options('compute','本机合成后端',[['automatic','自动 · NNAPI 可用时加速'],['cpu','CPU · 兼容模式']],['automatic','cpu'].includes(p.computeMode)?p.computeMode:'automatic')}<p class="muted">分阶段加载模型，优先降低内存峰值；支持时使用 NNAPI，遇到不兼容运算回退 CPU。先优化骁龙，兼容天玑。首次出声可能较慢。</p><p class="muted">${escape(state.device)}</p></div>${heading('试听')}<div class="section group">${button('test-speech','试听当前音色')}${button('stop-speech','停止朗读')}</div>${heading('独立配音接口')}<div class="section group">${nav('services','配置独立 TTS 与其他接口','network')}</div><p class="hint">音色设置为全局设置。更换模型或人设不会自动改用另一种声音。原作互动原声片段由角色的“原声”开关单独控制；双语角色包原声跟随所选语言。</p></form>`,'speech');
    if(defEmoVoice)run(()=>loadEmotionSlots(defEmoVoice));
    if($('#emo-ref-voice'))$('#emo-ref-voice').onchange=e=>run(()=>loadEmotionSlots(e.target.value));
    $('#speech-on').onchange=e=>run(async()=>{await call('setTTSEnabled',{enabled:e.target.checked});archive.settings.speech.enabled=e.target.checked;$('#tts-explanation').textContent=e.target.checked?'控制陪伴与通讯模式的所有 TTS 配音。':'TTS 已关闭，保留文字对话；可随时重新开启。';$('#auto-play').disabled=!e.target.checked;});
    $('#speech-form').onsubmit=e=>run(async()=>{e.preventDefault();const settings=structuredClone(archive.settings);settings.speech=speechDraftPrefs();await call('saveSettings',{settings});await refresh();stage({type:'voiceLanguage',language:settings.speech.language});$('#speech-settings-notice').textContent='已保存，全局使用所选配音。';});
  }
  function history(){const active=archive.activeSessionIDs[archive.personaSessionKey],sessions=archive.conversationSessions.filter(s=>s.personaKey===archive.personaSessionKey).sort((a,b)=>b.updatedAt-a.updatedAt);panel('历史对话',`<div class="section group"><button data-do="new-conversation" class="nav-row">${icon('plus.bubble')}<span>开启新对话</span></button>${sessions.map(s=>{const contents=s.id===active?archive:archive.sessionHistories[s.id]||{},list=contents.messages||[];return `<div class="session-entry"><button data-session="${escape(s.id)}" class="card-choice"><span class="card-text"><b>${escape(s.title)}</b><span class="preview">${escape(display(list.at(-1))||'还没有消息')}</span><span>${escape(new Date((s.updatedAt+978307200)*1000).toLocaleDateString())}</span></span>${s.id===active?icon('checkmark.circle.fill','current-check'):''}</button><button class="rename" data-rename="${escape(s.id)}" aria-label="重命名对话">•••</button></div>`;}).join('')}</div>`,'history');}
  function messages(){const scroll=$('#panel').scrollTop,input=$('#history-input')?.value||'';panel('陪伴',`<div class="conversation-banner">${icon('sparkles')}<div><b>陪伴 · 开发预览</b>角色与动画迁移中，当前支持文字对话。</div></div><div class="inline">${button('new-conversation','开启新对话')}${button('history','历史对话')}</div>${!archive.messages.length?'<p class="muted" style="padding:32px 0">在设置中连接你的 API，再聊聊今天的事。</p>':''}${archive.messages.map(m=>`<article class="message ${m.role}" data-message="${escape(m.id)}"><div class="message-meta">${m.role==='user'?'你':'伴侣'}</div><div class="bubble" tabindex="0">${escape(display(m))}${m.spokenJapanese?`<p class="muted">${escape(m.spokenJapanese)}</p>`:''}</div>${(m.sources||[]).map(source=>`<a href="${escape(source.url)}" target="_blank">${escape(source.title)}</a>`).join('')}<div class="message-actions"><button data-regenerate="${escape(m.id)}" aria-label="重新生成">↻</button><button data-edit-message="${escape(m.id)}" aria-label="编辑或删除">•••</button>${m.role==='assistant'?`<button data-speak="${escape(m.id)}">${icon('speaker.wave.2')} 朗读</button>`:''}</div></article>`).join('')}${busy?button('cancel','停止回复'):archive.messages.at(-1)?.role==='user'?button('retry','重新请求回复'):''}<form id="history-composer" class="messages-composer"><textarea id="history-input" placeholder="想说点什么…" rows="1">${escape(input)}</textarea><button aria-label="发送" ${busy?'disabled':''}>${icon('arrow.up.circle.fill')}</button></form>`,'messages');$('#panel').scrollTop=scroll;let hold;for(const bubble of document.querySelectorAll('.bubble')){bubble.onpointerdown=()=>hold=setTimeout(()=>editMessage(bubble.closest('[data-message]').dataset.message),550);for(const key of ['onpointerup','onpointercancel','onpointermove'])bubble[key]=()=>clearTimeout(hold);bubble.oncontextmenu=e=>{e.preventDefault();editMessage(bubble.closest('[data-message]').dataset.message);};}$('#history-composer').onsubmit=e=>run(async()=>{e.preventDefault();await sendHome($('#history-input').value,false);});}
  function editMessage(id){const m=archive.messages.find(m=>m.id===id);if(!m)return;editingMessage=id;panel('编辑消息',`<div class="section">${field('message-text','消息正文',display(m),true)}${button('save-message','保存修改','primary')}${button('delete-message','删除该消息','danger')}${button('messages','取消')}</div><p class="muted">保存后可继续对话，或点击消息下的 ↻ 使用修改后的内容重新生成。</p>`,'edit-message');}
  function memories(){panel('记忆',`${heading('希望她记住的事')}<div class="section"><textarea id="memory-text" rows="12">${escape(archive.memories)}</textarea>${button('save-memory','保存记忆')}</div><p class="hint">保存的记忆会随对话发送给你配置的 API。当前由你手动编辑，不会自动提取。人设按人设页限制完整发送，保存的记忆最多注入12000字；实际总上下文容量取决于所选模型和接口。</p>`,'memories');}
  function diary(){panel('日记',`${heading('写下今天')}<div class="section"><textarea id="diary-text" rows="5"></textarea>${button('save-diary','保存日记')}</div>${heading('本地日记')}<div class="section">${archive.diary.map(d=>`<div><p class="muted">${escape(new Date((d.createdAt+978307200)*1000).toLocaleDateString())}</p><div style="white-space:pre-wrap">${escape(d.text)}</div></div>`).join('')||'<p class="muted">还没有日记</p>'}</div>`,'diary');}
  function modelFile(id) {
    return state.models.find(model => model.id === id)?.file;
  }
  function selectModel(id) {
    return queueModelChange(async () => {
      state = await call('selectModel', {id});
      archive = state.archive;
      const file = modelFile(id);
      if (!file) throw Error('找不到所选伙伴的资源。');
      close(false);
      await loadModel(file);
    });
  }
  function appearance(){panel('角色预览',`<div class="character-preview">${icon('person.crop.rectangle.stack')}</div><p class="muted" style="text-align:center">${ready?escape(modelName()):'角色资源迁移预览'}</p><p style="text-align:center">导入角色 .snowbreak、官方 Q 版小人、.qmotion 通用动作包或网格 JSON。支持拖动旋转、双指缩放。</p>${state.models.length?`<div class="section group">${state.models.map(m=>`<button data-model="${escape(m.id)}" class="nav-row"><span class="row-copy">${escape(m.name||(CHARACTER_NAMES[m.id]||m.id))}</span>${m.id===state.selectedModel?icon('checkmark.circle.fill'):icon('chevron.right')}</button>`).join('')}</div>`:''}${readyData?.frameCount?`<div class="inline">${button('idle-toggle','暂停待机')}${button('idle-rewind','回到开头')}<span class="muted" id="preview-frame">1/${readyData.frameCount}</span></div>`:''}${readyData?.morphs?`<div class="section">${check('expression-blink','自动眨眼',true)}${slider('expression-eyes','闭眼',0,0,1)}${slider('expression-mouth','张嘴',0,0,1)}${slider('expression-smile','微笑',0,0,1)}${button('expression-reset','重置表情')}</div>`:''}<div class="grid">${button('import','选择角色 / 动作包','primary')}${button('assets','App 文件夹','bordered')}</div><p class="muted" style="text-align:center">版本 ${escape(state.version)} · 已导入的素材保存在本机</p>`,'appearance');const modelEl=stageFrame();if(ready&&modelEl){const slot=$('.character-preview');if(typeof slot.moveBefore==='function'){slot.replaceChildren();slot.moveBefore(modelEl,null);}else{slot.replaceChildren(modelEl);}modelEl.style.cssText='position:relative;inset:0;width:100%;height:100%;';stage({type:'resume'});if($('#expression-blink'))$('#expression-blink').onchange=e=>stage({type:'expression',value:{autoBlink:e.target.checked}});}}
  function snowbreakImport(){panel('导入尘白角色与 AR 动作包',`${heading('尘白角色与 Q 版小人 · 本地流式加载')}<div class="section"><p>支持导入恩雅、芬妮、凯茜娅、琴诺、胧嫣、奈莉德、米娅、克拉丽娜 4K 整合包，以及官方《海姆达尔向前冲》Q 版小人整合包（HeimdallRush-Chibi-4K-v1.snowbreak，单包最高 1 GB 零爆内存流式加载）。</p><p>同时支持导入 .qmotion 通用 3D / AR 动作包（如 Nerida-AR-Universal-Motions-v1.qmotion），导入后所有 3D 角色均可复用。</p>${button('import','选择 .snowbreak / .qmotion 素材包','primary')}${button('assets','App 文件夹')}${state.models.some(m=>m.id!=='generic')?'<p class="package-notice">已保存角色素材，下次启动直接从本机加载。</p>':''}${state.hasUniversalMotions?'<p class="package-notice">已安装通用 3D / AR 动作包，可在动作菜单中随时播放。</p>':''}</div>${heading('触碰与 AR 互动')}<div class="section"><p>导入后可在动作菜单切换角色、陪伴模式、服饰与通用 AR 动作。开启 AR 模式可将角色实时投射到桌面或地面，支持 1:1 等身、桌面手办、Q 版小人一键切换及语音/文字通话。</p></div>`,'snowbreak');}
  function displayMenu(){
    const ori=state.preferences?.appOrientationMode||'auto',awake=Boolean(state.preferences?.deskPetKeepAwake),chibi=state.selectedModel==='HeimdallQ'||state.preferences?.proportionMode==='chibi';
    panel('旋转与桌宠模式',`<div class="section"><button data-do="orient-auto">${ori==='auto'?'✓ ':''}自动跟随屏幕旋转</button><button data-do="orient-portrait">${ori==='portrait'?'✓ ':''}锁定竖屏</button><button data-do="orient-landscape">${ori==='landscape'?'✓ ':''}锁定横屏（旧机桌宠显示器）</button></div><div class="section"><button data-do="toggle-chibi">${chibi?'切换回 1:1 原比例角色':'切换到海姆达尔 Q 版小人'}</button><button data-do="toggle-awake">${awake?'✓ ':''}常亮不息屏（桌宠模式）</button><button data-do="clean-desk">${cleanDesk?'退出纯净展示':'纯净桌宠展示（隐藏全部界面）'}</button></div>`,'display-menu');
  }
  async function toggleChibi() {
    const hasHeimdall = (state.models || []).some(m => m.id === 'HeimdallQ');
    if (state.selectedModel === 'HeimdallQ') {
      const target = (lastNormalModel && lastNormalModel !== 'HeimdallQ' && state.models.some(m => m.id === lastNormalModel))
        ? lastNormalModel
        : (state.models.find(m => m.id !== 'HeimdallQ' && isSnowbreak(m.id))?.id || '');
      await preference('proportionMode', 'normal');
      if (target) {
        await selectModel(target);
        notice('已切回 1:1 原比例：' + (CHARACTER_NAMES[target] || target));
      } else {
        stage({ type: 'proportionMode', mode: 'normal' });
        notice('已切回 1:1 原比例。');
      }
      syncARUI();
      return;
    }
    if (hasHeimdall) {
      if (isSnowbreak(state.selectedModel)) lastNormalModel = state.selectedModel;
      pendingChibiVariant = CHIBI_VARIANT_BY_CHAR[state.selectedModel] || '';
      await preference('proportionMode', 'normal');
      await selectModel('HeimdallQ');
      notice('已切换至海姆达尔向前冲官方 Q 版小人！');
      syncARUI();
      return;
    }
    const next = state.preferences?.proportionMode === 'chibi' ? 'normal' : 'chibi';
    await preference('proportionMode', next);
    stage({ type: 'proportionMode', mode: next });
    syncARUI();
    notice(next === 'chibi' ? '已切换为程序化 Q 版比例（导入 HeimdallRush-Chibi-4K-v1.snowbreak 可解锁官方 Q 版小人）。' : '已恢复 1:1 原比例。');
  }
  function embodiment(){const p=state.preferences||{};panel('身体与光照',`${heading('身体反馈')}<div class="section">${check('body-breathing','自然呼吸',p.bodyBreathing!==false)}${check('body-physics','胸部与臀部惯性',p.bodyPhysics!==false)}${slider('body-strength','物理强度',p.bodyStrength??.65,0,1.5)}${check('touch-ai','触碰时让 AI 回应',state.touchAI!==false)}${check('touch-haptics','手机轻振反馈',p.touchHaptics!==false)}<p class="muted">触碰额头、脸颊、手臂等位置可触发反馈。AI 回应使用你配置的 API。</p></div>${heading('打光与着色')}<div class="section"><div class="inline">${button('light-soft','柔和')}${button('light-sunset','夕阳')}${button('light-cool','清冷')}</div>${[['lightAzimuth','主光左右',34,-90,90],['lightElevation','主光高度',38,5,85],['lightKey','主光强度',1,0,1.8],['lightFill','环境补光',.7,.1,1.2],['lightWarmth','冷暖',.12,-1,1],['lightSoftness','阴影柔和度',.18,.02,.5],['lightRim','边缘光',.12,0,.5]].map(([k,t,d,min,max])=>slider(k,t,p[k]??d,min,max)).join('')}<p class="muted">返回主屏后应用。使用角色原贴图、MatCap 和脸部阴影，叠加可调卡通打光。</p>${button('save-embodiment','保存身体与光照','primary')}</div>`,'embodiment');}
  function images(){panel('相机与识图',`<div class="section group">${button('camera',camera?'关闭后置主摄视频':'开启后置主摄视频')}${button('choose-photo','从相册发送图片')}${button('choose-photo','从文件发送图片')}${button('local-vision','本机识图（已选照片／后摄）')}${button('self-portrait','附上自身模型画面')}</div><div class="section">${options('self-image-policy','自身形象输入',[['off','仅身体状态文字'],['questions','问及外观时附模型画面'],['always','每轮附模型画面（需识图 API）']],state.preferences?.selfAppearanceImagePolicy||'questions')}</div>`,'images');$('#self-image-policy').onchange=e=>run(()=>preference('selfAppearanceImagePolicy',e.target.value));}
  function showAttachment(){const p=$('#image-preview');p.hidden=!attachedImage;p.innerHTML=attachedImage?`<img alt="待发送的图片" src="${attachedImage.dataURL}"><span>${attachedImage.source==='selfPortrait'?'自身模型截图':'用户附图'}\n发送时交给当前识图 API，不写入备份</span>${button('remove-image','移除')}`:'';render();}
  async function portrait(){if(!ready)throw Error('请先加载角色。');const dataURL=await new Promise((resolve,reject)=>{const ticket=crypto.randomUUID();const timeout=setTimeout(()=>{window.removeEventListener('message',receive);reject(Error('模型截图超时，请重试。'));},8000);function receive(e){if(e.origin!==location.origin||e.source!==stageFrame()?.contentWindow||e.data?.qibanPortrait?.ticket!==ticket)return;clearTimeout(timeout);window.removeEventListener('message',receive);const r=e.data.qibanPortrait;if(r.error)reject(Error(r.error));else resolve(r.dataURL);}window.addEventListener('message',receive);stage({type:'androidPortrait',ticket});});if(!/^data:image\/jpeg;base64,/.test(dataURL)||dataURL.length>5e6)throw Error('模型截图无效。');return {dataURL,source:'selfPortrait'};}
  async function photo(file){if(!file)return;if(file.size>20e6)throw Error('图片超过20MB。');const bitmap=await createImageBitmap(file);try{const ratio=Math.min(1,1024/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);attachedImage={dataURL:canvas.toDataURL('image/jpeg',.78),source:'user'};close();showAttachment();}finally{bitmap.close();}}
  function mood(){const m=archive.moods?.[archive.personaSessionKey]||{emotion:'calm',intensity:.25,closeness:.25,reason:'初次见面，平静陪伴。'},name={calm:'平静',happy:'开心',shy:'害羞',affectionate:'亲近',curious:'好奇',sad:'低落',uncomfortable:'不自在'}[m.emotion]||'平静';panel('心情与行为状态',`<div class="section"><h3>${name}</h3><p>${escape(m.reason)}</p><label>心情强度 ${Math.round(m.intensity*100)}%<div class="mood-meter"><i style="width:${m.intensity*100}%"></i></div></label><label>亲近度 ${Math.round(m.closeness*100)}%<div class="mood-meter"><i style="width:${m.closeness*100}%"></i></div></label></div><p class="hint">心情由本轮对话决定，动作以播放器身体实况为准。每段对话分别保存状态。</p>`,'mood');}
  function bodyInspector(){stage({type:'bodyState'});panel('当前身体状态',`<pre id="body-inspector" class="preview-code">${escape(JSON.stringify(bodyState,null,2))}</pre>`,'body-state');}
  function actions(){if(selected.startsWith('portrait:')){panel('舞台与2D表情',`<div class="section"><p>播放素材自带的骨骼动画。</p>${(readyData?.animations||[]).map(id=>`<button data-action="${escape(id)}" class="full">${escape(id.replace(/^sp_girl\d+_/,''))}</button>`).join('')}${button('stop','恢复待机')}${button('display-menu','旋转与桌宠模式')}${button('diary','陪伴日记')}</div>`,'actions');return;}const r=readyData||{},items=(ids)=>ids.map(id=>`<button data-action="${escape(id)}" class="full">${escape(labels[id]||id)}</button>`).join(''),body=r.bodyActions||[],gestures=body.filter(id=>id.startsWith('gesture_'));const variantLabel=v=>v.label||((v.mode==='standing'?'看板娘（站立）':state.selectedModel==='Fenny'?'皮肤互动':'皮肤互动（坐姿）')+' · '+({normal:state.selectedModel==='Fenny'?'原婚纱':'正常服饰',nude:'果体版',underwear:'婚纱内衣版'}[v.outfit]||v.outfit));panel('舞台与动作',`<div class="section"><details><summary>身体控制</summary>${items(body.filter(id=>!id.startsWith('gesture_')))}</details><details><summary>更多肢体动作</summary>${items(gestures)}</details>${button('toggle-chibi',state.selectedModel==='HeimdallQ'?'切回 1:1 原比例':'切换海姆达尔 Q 版小人')}${button('body-state','查看当前身体状态')}${button('mood','心情与行为状态')}${button('hearing',voiceCall?'停止环境聆听':'环境声音反馈（本机）')}${button('display-menu','旋转与桌宠展示')}${button('diary','陪伴日记')}</div>${state.models.filter(m=>m.id!==state.selectedModel).map(m=>`<div class="section group"><button data-model="${escape(m.id)}">切换到${escape(m.name||(CHARACTER_NAMES[m.id]||m.id))}</button></div>`).join('')}${(r.variants||[]).length?heading(state.selectedModel==='HeimdallQ'?'海姆达尔小人切换':'陪伴模式与服饰')+`<div class="section group">${r.variants.map(v=>`<button data-action="variant:${escape(v.id)}">${escape((r.selection?.mode===v.mode&&r.selection?.outfit===v.outfit?'✓ ':'')+variantLabel(v))}</button>`).join('')}</div>`:''}${universalActions.length?heading('通用 3D / AR 动作（全角色可用）')+`<div class="section group">${universalActions.map(a=>`<button data-action="universal:${escape(a.id)}">${escape(a.label||a.id)}</button>`).join('')}</div>`:''}<div class="section group">${(r.samples||[]).map(id=>`<button data-action="sample:${escape(id)}">${escape(r.sampleLabels?.[id]||labels[id]||id)}</button>`).join('')}${(r.learned||[]).filter(id=>!id.startsWith('mmd_')&&!id.startsWith('ar_')).map(id=>`<button data-action="learned:${escape(id)}">${escape(r.learnedLabels?.[id]||id.replace('yuki_',''))}</button>`).join('')}</div><div class="section group">${[['edit','精细触碰表面标注'],['officialTouchPoints','显示／隐藏原作触点'],['modelEdit','仅移动角色（场景不动）'],['frameEdit','整体场景与镜头编辑'],['lightingEdit','采光与材质'],['danceEdit','舞蹈幅度与节奏']].map(([id,t])=>button('stage-'+id,t)).join('')}${button('stage-stop','停止动作')}</div>`,'actions');}
  function assets() {
    panel('本地素材库', `<div class="section">${button('import', '导入素材包', 'primary')}<p class="muted">.snowbreak：4K 尘白角色、海姆达尔 Q 版小人、原作动作与录音（最高 1 GB）<br>.qmotion：通用 3D / AR 动作包（${state.hasUniversalMotions ? '已导入' : '待导入'}）<br>.qcards：原版牌桌视听包、尘白与自定义立绘<br>完整通讯：已随 App 内置（零导包，点击下方即可打开）<br>.qvoice：中文／日文离线克隆配音<br>.qbackup / JSON：恢复历史、人设与设置</p>${button('backup', '导出完整文字备份')}</div><div class="section">${button('chat', '打开完整通讯')}${button('game', '打开原版牌桌')}</div>`, 'assets');
  }
  function network() {
    panel('手机本地与 UU 联机', `<div class="section"><h3>iOS 与安卓共同牌桌</h3><p>1. 在各自手机的 UU 云联机进入同一个“通用联机房”。<br><br>2. 任一手机打开栖伴 → 游戏 → 手机开房。<br><br>3. 房主在游戏邀请里填入 UU 显示的虚拟 IP，复制游戏端口与游戏房间号。<br><br>4. 朋友在栖伴“通过 UU 加入”中填写房主 IP、游戏端口、游戏房间号。</p><p class="muted">UU 的通用房间号与栖伴游戏房间号各自使用。手机负责牌局，UU 负责网络通路。相同 Wi-Fi／热点也可以搜索附近房间。实际通路取决于 UU 是否转发本 App 的流量，两部真机需确认；不需要 PC。房主在后台设置 UU 时安卓会显示房间运行通知，打牌时保持 App 前台。</p>${button('game', '进入游戏', 'primary')}</div>`, 'network');
  }
  async function handle(id) {
    if(id.startsWith('service-'))return serviceEditor(id.slice(8));
    if (id.startsWith('stage-')) {
      close();
      stage({
        type: id.slice(6)
      });
      return;
    }
    switch (id) {
      case 'panel-back':return handle(paneParents[currentPane]||'settings');
      case 'persona-return':return personaEditor();
      case 'services':return services();
      case 'diary':return diary();
      case 'snowbreak':return snowbreakImport();
      case 'embodiment':return embodiment();
      case 'images':return images();
      case 'mood':return mood();
      case 'body-state':return bodyInspector();
      case 'choose-photo':$('#photo-file').value='';$('#photo-file').click();return;
      case 'self-portrait':attachedImage=await portrait();close();return showAttachment();
      case 'remove-image':attachedImage=null;return showAttachment();
      case 'local-vision':{if(visionBusy)return;visionBusy=true;const ticket=++visionTicket;notice('正在本机识图…');const control=$('[data-do=local-vision]');if(control)control.disabled=true;try{const result=await call('localVision',{image:attachedImage});if(ticket!==visionTicket||currentPane!=='images')return;panel('本机识图',`<p id="vision-result" style="white-space:pre-wrap">${escape(result.text)}</p>${button('attach-vision','附到聊天输入')}`,'local-vision');}finally{visionBusy=false;if(control?.isConnected)control.disabled=false;}return;}
      case 'attach-vision':$('#input').value+=($('#input').value?'\n':'')+$('#vision-result').textContent;close();return render();
      case 'sources':{const sources=archive.messages.at(-1)?.sources||[];return panel('本轮检索来源',sources.map(s=>`<div class="section"><a href="${escape(s.url)}" target="_blank">${escape(s.title)}</a><p>${escape(s.snippet)}</p></div>`).join(''),'sources');}
      case 'greetings':return panel('使用角色开场白',`<div class="section group">${role().firstMessages.map((text,i)=>`<button data-greeting="${i}">${escape(text.slice(0,60))}</button>`).join('')}</div>`,'greetings');
      case 'persona-new':collectPersona();return editPersona();
      case 'persona-copy':{collectPersona();if(personaDraft.cards.length>=50)throw Error('最多保存50张角色卡。');const c=structuredClone(personaDraft.cards.find(c=>c.id===personaID));c.id=crypto.randomUUID().toUpperCase();c.title+=' 副本';personaDraft.cards.push(c);personaID=c.id;return personaEditor();}
      case 'persona-transfer':collectPersona();return panel('人设导入导出',`<div class="section group">${button('import-personas','导入角色卡 / 人设库 JSON')}${button('export-personas','导出人设库 JSON')}</div>`,'persona-transfer');
      case 'import-personas':$('#persona-file').value='';$('#persona-file').click();return;
      case 'export-personas':return call('exportPersonas',{library:personaDraft||lib()});
      case 'preview-prompt':{collectPersona();const result=await call('promptPreview',{library:personaDraft,cardID:personaID});return panel('本轮提示词预览',`<pre class="preview-code">${escape(result.text)}</pre>`,'prompt-preview');}
      case 'save-diary':{const r=await call('addDiary',{text:$('#diary-text').value});archive=r.archive;return diary();}
      case 'native-backup':return call('nativeBackup');
      case 'restore':return confirm('从备份恢复','恢复将替换当前聊天、记忆、日记和设置。接口地址改变时需重新填写旧密钥，恢复前保留快照。','选择备份',()=>call('import'),true);
      case 'cancel':await call('cancel');busy=false;return render();
      case 'retry':{const r=await call('retry');archive=r.archive;busy=true;return render();}
      case 'save-embodiment':{const values={bodyBreathing:$('#body-breathing').checked,bodyPhysics:$('#body-physics').checked,bodyStrength:Number($('#body-strength').value),touchHaptics:$('#touch-haptics').checked};for(const key of ['lightAzimuth','lightElevation','lightKey','lightFill','lightWarmth','lightSoftness','lightRim'])values[key]=Number($('#'+key).value);await call('preferences',{values});state.preferences={...state.preferences,...values};await call('touchPolicy',{enabled:$('#touch-ai').checked});state.touchAI=$('#touch-ai').checked;applyStagePreferences();return notice('身体与光照设置已保存。');}
      case 'idle-toggle':{const b=$('[data-do=idle-toggle]'),paused=b.textContent==='暂停待机';b.textContent=paused?'播放待机':'暂停待机';return stage({type:'idlePause',paused});}
      case 'idle-rewind':return stage({type:'idleRewind'});
      case 'expression-reset':for(const id of ['expression-eyes','expression-mouth','expression-smile'])$('#'+id).value=0;$('#expression-blink').checked=false;return stage({type:'expression',value:{autoBlink:false,blink:0,mouth:0,smile:0}});
      case 'light-soft':case 'light-sunset':case 'light-cool':{const values=id==='light-soft'?[34,38,1,.7,.12,.18,.12]:id==='light-sunset'?[-55,18,1.15,.55,.8,.12,.3]:[55,50,.9,.65,-.7,.22,.2];['lightAzimuth','lightElevation','lightKey','lightFill','lightWarmth','lightSoftness','lightRim'].forEach((k,i)=>{$('#'+k).value=values[i];document.querySelector(`[data-value="${k}"]`).textContent=values[i].toFixed(2);});return;}
      case 'deepseek-preset':case 'test-service':return;
      case 'settings':
        return settings();
      case 'api':
        return api();
      case 'persona':
        return personas();
      case 'global-persona':
        return globalPersona();
      case 'new-persona':
        return editPersona();
      case 'speech':
        return speech();
      case 'history':
        return history();
      case 'messages':
        return messages();
      case 'memories':
        return memories();
      case 'appearance':
        return appearance();
      case 'actions':
        return actions();
      case 'assets':
        return assets();
      case 'network':
        return network();
      case 'core-diag':
        return coreDiag();
      case 'export-core-diag': {
        const res = await call('exportCoreDiagnostics', { stage: lastCoreStageSnap || await probeStageSnapshot({ verifySleep: false }) });
        return notice(res?.saved ? '已导出脱敏核心本体自检报告（.md）。' : '已取消导出。');
      }
      case 'copy-core-diag': {
        const md = lastCoreDiagReport?.markdown || '';
        if (!md) return notice('请先运行一次核心本体自检。');
        try { await call('copyText', { text: md }); } catch { if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(md); else throw Error('剪贴板不可用。'); }
        return notice('已复制脱敏核心本体自检报告。');
      }
      case 'close':
        return close();
      case 'customize-rail':
        return call('openQuickRailEditor');
      case 'chat':
      case 'game':
        close();
        return call('navigate', {
          page: id
        });
      case 'import':
        return call('import');
      case 'backup':
        return call('backup');
      case 'new-conversation':return confirm('开启一段新对话？','当前对话会保存在历史列表，随时可切换回来。新对话使用独立的消息、记忆与日记。','新建并保留当前对话',async()=>{state=await call('newConversation');archive=state.archive;$('#input').value='';attachedImage=null;render();close();notice('已开启新对话，之前的记录已保留。');});
      case 'save-message':
        {
          const r = await call('editMessage', {
            id: editingMessage,
            text: $('#message-text').value
          });
          archive = r.archive;
          render();
          return messages();
        }
      case 'delete-message':
        {
          const r = await call('deleteMessage', {
            id: editingMessage
          });
          archive = r.archive;
          render();
          return messages();
        }
      case 'save-memory':
        {
          const r = await call('saveMemory', {
            text: $('#memory-text').value
          });
          state = r;
          archive = r.archive;
          return notice('本段记忆已保存。');
        }
      case 'summarize':
        {
          notice('正在整理当前对话……');
          const r = await call('summarize');
          archive = r.archive;
          return memories();
        }
      case 'search':
        search = !search;
        $('#search').classList.toggle('on', search);$('#search span').textContent=search?'联网搜索已开启':'联网搜索';
        return notice(search ? '本轮开启联网搜索。' : '已关闭本轮联网搜索。');
      case 'camera':
        {
          close();
          const r = await call('camera');
          camera = r.enabled;
          $('#camera').classList?.toggle('on',camera);$('#camera').innerHTML=icon(camera?'video.fill':'photo.badge.plus');$('#camera').ariaLabel=camera?'关闭后置视频':'相机与识图';
          return;
        }
      case 'toggle-hud':
        return toggleHud();
      case 'listen':if(!archive.settings.endpoint)return api();voiceCall=!voiceCall;return call('voiceCall',{enabled:voiceCall});
      case 'hearing':
        return call('hearing');
      case 'save-touch':
        await call('touchPolicy', {
          enabled: $('#touch-ai').checked
        });
        state.touchAI = $('#touch-ai').checked;
        applyTouchPolicy();
        return notice('触摸互动设置已保存。');
      case 'stop-speech':
        return call('stopSpeech');
      case 'test-speech':{const preferences=speechDraftPrefs();return call('previewVoice',{id:'preview',text:'下午好，我在这里陪着你。',spokenChinese:'下午好，我在这里陪着你。',spokenJapanese:'こんにちは。今日は何を話しましょうか。',preferences});}
      case 'toggle-scene':
        window.__qibanScene = !window.__qibanScene;
        stage({
          type: 'scene',
          visible: window.__qibanScene
        });
        return close();
      case 'toggle-room':
        window.__qibanRoom = !window.__qibanRoom;
        stage({
          type: 'room',
          visible: window.__qibanRoom
        });
        return close();
      case 'save-quality':
        await call('renderQuality', {
          value: $('#quality').value
        });
        return notice('功耗设置已应用。');
      case 'release-memory': {
        const res = await call('releaseMemory');
        const mem = res?.memory;
        if (mem) {
          const el = $('#core-diag-mem');
          if (el) el.textContent = formatCoreMemLine(mem, null);
          const delta = (mem.lastReleaseBeforeMB != null && mem.lastReleaseAfterMB != null)
            ? `（Native ${mem.lastReleaseBeforeMB} → ${mem.lastReleaseAfterMB} MB）`
            : '';
          notice('已释放显存与贴图缓存' + delta);
        } else {
          notice('正在释放显存与贴图缓存…');
        }
        setTimeout(() => { refreshCoreMemLine(); }, 350);
        return;
      }
      case 'display-menu':
        return displayMenu();
      case 'orient-auto':
      case 'orient-portrait':
      case 'orient-landscape': {
        const mode = id.slice(7);
        await preference('appOrientationMode', mode);
        close();
        return notice('屏幕方向已切换：' + ({ auto: '自动旋转', portrait: '锁定竖屏', landscape: '锁定横屏' }[mode] || mode));
      }
      case 'toggle-awake': {
        const next = !state.preferences?.deskPetKeepAwake;
        await preference('deskPetKeepAwake', next);
        close();
        return notice(next ? '已开启常亮不息屏（旧机桌宠模式）。' : '已恢复系统自动息屏。');
      }
      case 'clean-desk':
        cleanDesk = !cleanDesk;
        close();
        syncARUI();
        return;
      case 'toggle-chibi':
        close(false);
        return toggleChibi();
      case 'ar-toggle': {
        if (arState.active) {
          const r = await call('arStop');
          arState = r.state || { active: false, placed: false, scalePreset: 'tabletop' };
          arAdjustOpen = false;
          stage({ type: 'arMode', enabled: false });
          syncARUI();
          return notice('已退出 AR 模式。');
        }
        if (!isSnowbreak(state?.selectedModel)) return notice('请先加载任意尘白 3D 角色或 Q 版小人再开启 AR。');
        const r = await call('arStart');
        if (!r.active) return;
        arState = r.state || { active: true, placed: false, scalePreset: 'tabletop' };
        arAdjustOpen = false;
        stage({ type: 'arMode', enabled: true, scalePreset: arState.scalePreset || 'tabletop' });
        syncARUI();
        return notice('已开启 AR 现实投射，对准桌面或地面后点击「确认放置」。');
      }
      case 'ar-preset': {
        const next = arState.scalePreset === 'realScale' ? 'tabletop' : 'realScale';
        const r = await call('arCommand', { action: 'preset', preset: next });
        arState = r.state || { ...arState, scalePreset: next };
        stage({ type: 'arMode', enabled: true, scalePreset: arState.scalePreset });
        syncARUI();
        return notice(arState.scalePreset === 'realScale' ? '已切换：1:1 等身现实投射' : '已切换：桌面手办尺寸');
      }
      case 'ar-adjust': {
        if (!arState.placed) {
          const r = await call('arCommand', { action: 'place' });
          arState = r.state || { ...arState, placed: true };
          arAdjustOpen = false;
          syncARUI();
          return notice('已锁定当前位置。');
        }
        arAdjustOpen = !arAdjustOpen;
        syncARUI();
        return;
      }
      case 'ar-confirm': {
        if (!arState.placed) {
          const r = await call('arCommand', { action: 'place' });
          arState = r.state || { ...arState, placed: true };
        }
        arAdjustOpen = false;
        syncARUI();
        return notice('模型位置已固定，可继续语音通话或互动。');
      }
      case 'ar-snap': {
        const r = await call('arCommand', { action: 'snapFloor' });
        arState = r.state || arState;
        syncARUI();
        return notice('已重置吸地对齐。');
      }
      case 'ar-down': {
        const r = await call('arCommand', { action: 'height', delta: -0.05 });
        arState = r.state || arState;
        return;
      }
      case 'ar-up': {
        const r = await call('arCommand', { action: 'height', delta: 0.05 });
        arState = r.state || arState;
        return;
      }
      case 'ar-smaller': {
        const r = await call('arCommand', { action: 'scale', factor: 0.88 });
        arState = r.state || arState;
        return;
      }
      case 'ar-larger': {
        const r = await call('arCommand', { action: 'scale', factor: 1.14 });
        arState = r.state || arState;
        return;
      }
      case 'ar-rot-l': {
        const r = await call('arCommand', { action: 'yaw', radians: -0.26 });
        arState = r.state || arState;
        return;
      }
      case 'ar-rot-r': {
        const r = await call('arCommand', { action: 'yaw', radians: 0.26 });
        arState = r.state || arState;
        return;
      }
      case 'ar-look':
        if (!archive.settings.endpoint) return api();
        return sendHome('看看 AR 镜头里的现实画面，告诉我你看到了什么。', true, true);
    }
  }
  function run(work) {
    return Promise.resolve().then(work).catch(e => notice(e.message));
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if(b.dataset.actingIntensity){
      const val=b.dataset.actingIntensity;
      if($('#speech-acting'))$('#speech-acting').value=val;
      document.querySelectorAll('[data-acting-intensity]').forEach(el=>el.classList.toggle('selected',el.dataset.actingIntensity===val));
      return;
    }
    if(b.dataset.emoImportWav){
      const emotion=b.dataset.emoImportWav,voiceID=$('#emo-ref-voice')?.value||emoRefVoiceID;
      run(async()=>{
        const r=await call('importEmotionRef',{voiceID,emotion,kind:'wav'});
        if(r.cancelled)return;
        if(Array.isArray(r.slots)){emoRefSlots=r.slots;renderEmotionSlots();}
        const msg=r.warning||`已导入「${r.slot?.title||emotion}」参考音频（${Number(r.durationSeconds||0).toFixed(1)}s，32kHz 单声道 WAV）。`;
        if($('#emo-ref-notice'))$('#emo-ref-notice').textContent=msg;else notice(msg);
      });
      return;
    }
    if(b.dataset.emoImportBin){
      const emotion=b.dataset.emoImportBin,voiceID=$('#emo-ref-voice')?.value||emoRefVoiceID;
      run(async()=>{
        const r=await call('importEmotionRef',{voiceID,emotion,kind:'semantic'});
        if(r.cancelled)return;
        if(Array.isArray(r.slots)){emoRefSlots=r.slots;renderEmotionSlots();}
        const msg=`已导入「${r.slot?.title||emotion}」语义特征 .bin。`;
        if($('#emo-ref-notice'))$('#emo-ref-notice').textContent=msg;else notice(msg);
      });
      return;
    }
    if(b.dataset.emoEditText){
      const emotion=b.dataset.emoEditText,voiceID=$('#emo-ref-voice')?.value||emoRefVoiceID;
      const slot=emoRefSlots.find(s=>s.emotion===emotion);
      $('#confirmation-content').innerHTML=`<h3>编辑参考文本 · ${escape(slot?.title||emotion)}</h3><p>仅在同时导入 prompt_semantic.bin 时启用完整情绪参考（分支 A）；留空保持零错位单 WAV 声学参考（分支 B）。</p><div style="padding:0 16px 14px"><textarea id="emo-text-input" rows="3" placeholder="输入与参考音频一致的原话">${escape(slot?.referenceText||'')}</textarea></div><button id="confirm-go">保存参考文本</button><button id="confirm-cancel">取消</button>`;
      $('#confirmation').showModal();
      $('#confirm-cancel').onclick=()=>$('#confirmation').close();
      $('#confirm-go').onclick=()=>{const text=$('#emo-text-input').value;$('#confirmation').close();run(async()=>{const r=await call('importEmotionRef',{voiceID,emotion,kind:'text',text});if(Array.isArray(r.slots)){emoRefSlots=r.slots;renderEmotionSlots();}const msg=`已更新「${r.slot?.title||emotion}」参考文本。`;if($('#emo-ref-notice'))$('#emo-ref-notice').textContent=msg;else notice(msg);});};
      return;
    }
    if(b.dataset.emoDelete){
      const emotion=b.dataset.emoDelete,voiceID=$('#emo-ref-voice')?.value||emoRefVoiceID;
      const slot=emoRefSlots.find(s=>s.emotion===emotion);
      confirm('清除情绪参考槽位',`确认清除「${slot?.title||emotion}」的自定义参考并恢复默认吗？`,'清除恢复默认',async()=>{
        const r=await call('deleteEmotionRef',{voiceID,emotion});
        if(Array.isArray(r.slots)){emoRefSlots=r.slots;renderEmotionSlots();}
        const msg=`已清除「${slot?.title||emotion}」槽位并恢复默认。`;
        if($('#emo-ref-notice'))$('#emo-ref-notice').textContent=msg;else notice(msg);
      },true);
      return;
    }
    if(b.dataset.emoPreview){
      const emotion=b.dataset.emoPreview,voiceID=$('#emo-ref-voice')?.value||emoRefVoiceID;
      run(async()=>{await call('previewEmotionRef',{voiceID,emotion,preferences:speechDraftPrefs()});});
      return;
    }
    if(b.dataset.personaTab){collectPersona();personaTab=b.dataset.personaTab;return personaEditor();}
    if(b.dataset.accent){
      run(async()=>{
        await preference('uiAccentId',b.dataset.accent);
        const p=ACCENT_PRESETS.find(x=>x.id===b.dataset.accent);
        applyHomeTheme(state.preferences?.uiThemeMode,b.dataset.accent,p?.color);
        call('tapticTest',{cue:'tick'}).catch(()=>{});
        settings();
      });
      return;
    }
    if(b.dataset.hapticPreset!=null){
      run(async()=>{
        const v=Number(b.dataset.hapticPreset);
        await preference('hapticStrength',v);
        state.preferences.taptic={...(state.preferences.taptic||{}),hapticStrength:v};
        call('tapticTest',{cue:'homeAnchor'}).catch(()=>{});
        settings();
      });
      return;
    }
    if(b.dataset.tapticCue){
      call('tapticTest',{cue:b.dataset.tapticCue}).catch(()=>{});
      return;
    }
    if(b.dataset.greeting!=null){run(async()=>{const r=await call('insertGreeting',{index:Number(b.dataset.greeting)});archive=r.archive;render();close();});return;}
    if (b.dataset.do) {
      e.preventDefault();
      run(() => handle(b.dataset.do));
    } else if(b.dataset.action){run(async()=>{await call('manualAction');close();action(b.dataset.action);});} else if (b.dataset.model) {
      run(() => selectModel(b.dataset.model));
    } else if (b.dataset.selectPersona) run(async () => {
      state = await call('selectPersona', {
        id: b.dataset.selectPersona
      });
      archive = state.archive;
      render();
      close();
    });else if (b.dataset.editPersona) editPersona(b.dataset.editPersona);else if (b.dataset.session) run(async () => {
      state = await call('selectConversation', {
        id: b.dataset.session
      });
      archive = state.archive;
      render();
      close();
    });else if (b.dataset.rename) {
      const id = b.dataset.rename,
        m = archive.conversationSessions.find(v => v.id === id);
      panel('重命名对话', `<div class="section">${field('rename-title', '对话名称', m.title)}<button id="rename-save" class="primary">保存</button></div>`, 'rename');
      $('#rename-save').onclick = () => run(async () => {
        state = await call('renameConversation', {
          id,
          title: $('#rename-title').value
        });
        archive = state.archive;
        history();
      });
    } else if (b.dataset.editMessage) editMessage(b.dataset.editMessage);else if (b.dataset.regenerate) run(async () => {
      const r = await call('refreshMessage', {
        id: b.dataset.regenerate
      });
      archive = r.archive;
      busy = true;
      render();
      messages();
    });else if (b.dataset.speak) run(async () => {
      const m = archive.messages.find(m => m.id === b.dataset.speak);
      await call('speak', {
        id: m.id,
        text: m.content,
        spokenChinese: m.spokenChinese,
        spokenJapanese: m.spokenJapanese
      });
    });
  });
  async function sendHome(value,fromHome=true,arVision=false){let text=value.trim();if(busy)return;const images=[];if(attachedImage)images.push(attachedImage);const policy=state.preferences?.selfAppearanceImagePolicy||'questions';if(ready&&(policy==='always'||policy==='questions'&&/(穿|衣服|外貌|样子|形象|头发|头髮|打扮|看.{0,4}你|你的.{0,5}(眼睛|身材|姿势))/.test(text))&&!images.some(i=>i.source==='selfPortrait'))images.push(await portrait());if(!text&&images.length)text=images[0].source==='selfPortrait'?'这是你自己的模型画面，看看你现在的样子。':'请看看这张图片，告诉我你看到了什么。';if(!text)return;const useARVision=arVision||(arState.active&&/(镜头|看到|看看|现实|前面|眼前|周围|房间|桌上|手里)/.test(text));const r=await call('send',{text,search,images,arVision:useARVision});archive=r.archive;busy=true;attachedImage=null;$('#input').value='';if($('#history-input'))$('#history-input').value='';showAttachment();render();}
  $('#panel').addEventListener('click',e=>{if(e.target===$('#panel')&&['actions','images','greetings','persona-transfer','display-menu'].includes(currentPane)){const r=$('#panel').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
  const capWrap=$('#caption-wrap');
  if(capWrap?.addEventListener){
    let capStartY=null,capMoved=false;
    capWrap.addEventListener('touchstart',e=>{capStartY=e.touches?.[0]?.clientY??null;capMoved=false;},{passive:true});
    capWrap.addEventListener('touchmove',e=>{if(capStartY!=null&&Math.abs((e.touches?.[0]?.clientY??capStartY)-capStartY)>14)capMoved=true;},{passive:true});
    capWrap.addEventListener('touchend',e=>{
      if(capStartY==null)return;
      const dy=(e.changedTouches?.[0]?.clientY??capStartY)-capStartY;
      capStartY=null;
      if(dy<-20&&!captionExpanded){captionExpanded=true;capWrap.classList?.add('expanded');}
      else if(dy>20&&captionExpanded){captionExpanded=false;capWrap.classList?.remove('expanded');}
    },{passive:true});
    capWrap.addEventListener('click',()=>{if(!capMoved)run(()=>messages());});
  }
  $('#composer').onsubmit=e=>run(async()=>{e.preventDefault();await sendHome($('#input').value);});
  $('#input').oninput=()=>{const e=$('#input');e.style.height='50px';e.style.height=Math.min(126,Math.max(50,e.scrollHeight))+'px';render();};
  $('#photo-file').onchange=e=>run(()=>photo(e.target.files[0]));
  $('#persona-file').onchange=e=>run(async()=>{const file=e.target.files[0];if(!file)return;if(file.size>50e6)throw Error('角色卡 JSON 超过50MB。');const raw=JSON.parse(await file.text());if(raw.format==='qiban-personas/1'){personaDraft=raw.library;personaID=personaDraft.defaultCardID;}else{const objects=Array.isArray(raw)?raw:raw.cards||[raw];if((personaDraft?.cards.length||lib().cards.length)+objects.length>50)throw Error('角色卡数量超过50张。');if(!personaDraft)personaDraft=structuredClone(lib());for(const item of objects){const o=item.data||item;if(!o.name&&!o.title)throw Error('角色卡缺少 name 或 title。');const c=emptyCard();Object.assign(c,{name:o.name||o.title,title:o.title||o.name,description:o.description||'',personality:o.personality||'',scenario:o.scenario||'',examples:o.mes_example||o.examples||'',systemRules:o.system_prompt||o.systemRules||'',replyRules:o.post_history_instructions||o.replyRules||'',userName:o.userName||'',userDescription:o.userDesc||o.userDescription||'',notes:o.creator_notes||o.notes||'',tags:o.tags||[],firstMessages:o.first_messages||o.firstMessages||[o.first_mes,...(o.alternate_greetings||[])].filter(Boolean)});personaDraft.cards.push(c);personaID=c.id;}}personaTab='AI 人设';personaEditor();$('#persona-notice').textContent='已读入草稿，点击保存后生效。导入不会连接外部资源。';});
  document.addEventListener('input',e=>{if(['expression-eyes','expression-mouth','expression-smile'].includes(e.target.id))stage({type:'expression',value:{[{ 'expression-eyes':'blink','expression-mouth':'mouth','expression-smile':'smile'}[e.target.id]]:Number(e.target.value)}});if(e.target.type==='range'){const out=document.querySelector(`[data-value="${e.target.id}"]`);if(out)out.textContent=Number(e.target.value).toFixed(e.target.step==='.1'?1:2);}const count=document.querySelector(`[data-count="${e.target.id}"]`);if(count)count.textContent=e.target.value.length+' 字';});
  function applyTouchPolicy() {
    if (!ready || selected.startsWith('portrait:')) return;
    stage({type: 'touchPolicy', aiControlled: state.touchAI !== false && Boolean(archive.settings.endpoint)});
  }
  function applyStagePreferences(){
    stage({type:'androidPreferences',preferences:state.preferences||{}});
    stage({type:'voice',enabled:state.preferences?.snowbreakVoice!==false});
    stage({type:'deferredFeedback',enabled:state.preferences?.deferredInteraction!==false});
    if(isSnowbreak(state?.selectedModel)){
      stage({type:'proportionMode',mode:state.selectedModel==='HeimdallQ'?'normal':(state.preferences?.proportionMode||'normal')});
    }
  }
  $('#input').onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $('#composer').requestSubmit();
    }
  };
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== stageFrame()?.contentWindow) return;
    const portrait = selected.startsWith('portrait:');
    if (e.data?.source === 'qiban-stage2d') {
      if (!portrait) return;
      const m = e.data;
      if (m.type === 'hostReady') loadStage();
      if (m.type === 'ready' && selected === 'portrait:' + m.id) {
        const model = state.portraits?.models?.find(item => item.id === m.id);
        ready = true;
        readyData = {...m, displayName: model?.name || '官方2D'};
        $('#model-label').textContent = readyData.displayName + ' · 官方2D动态立绘';
        call('portraitReady', {nonce, animations: m.animations}).catch(e => notice(e.message));
      }
      if (m.type === 'blankTap') { if (!$('#panel')?.open) toggleHud(); return; }
      if (m.type === 'error') notice(m.message);
      return;
    }
    if (portrait) return;
    const value = e.data?.qibanStageEvent;
    if (!value) return;
    if (value.type === 'pageReady') {
      loadStage();
      return;
    }
    if (value.nonce !== nonce) return;
    if (value.type === 'blankTap') {
      if (!$('#panel')?.open) toggleHud();
      return;
    }
    if (value.type === 'ready') {
      ready = true;
      readyData = value;
      universalActions = (Array.isArray(value.learned) ? value.learned : [])
        .filter(id => id.startsWith('mmd_') || id.startsWith('ar_'))
        .map(id => ({ id, label: value.learnedLabels?.[id] || id }));
      applyTouchPolicy();
      applyStagePreferences();
      if (state?.universalMotions && selected.endsWith('.snowbreak')) {
        stage({ type: 'universalMotions', catalog: state.universalMotions });
      }
      if (arState.active) {
        stage({ type: 'arMode', enabled: true, scalePreset: arState.scalePreset || 'tabletop' });
      }
      if (value.characterId === 'HeimdallQ' && pendingChibiVariant) {
        const wanted = pendingChibiVariant;
        pendingChibiVariant = '';
        if ((value.variants || []).some(v => v.id === wanted)) {
          stage({ type: 'variant', id: wanted });
        }
      }
      const selVariant = (value.variants || []).find(v => v.mode === value.selection?.mode && v.outfit === value.selection?.outfit);
      const charTitle = CHARACTER_NAMES[value.characterId] || value.displayName || value.characterId;
      $('#model-label').textContent = charTitle + (selVariant?.label ? ' · ' + selVariant.label : (value.selection ? ' · ' + (value.selection.mode === 'standing' ? '看板娘' : '皮肤互动') + ' · ' + ({ normal: value.characterId === 'Fenny' ? '原婚纱' : '正常服饰', nude: '果体版', underwear: '婚纱内衣版' }[value.selection.outfit] || value.selection.outfit) : ''));
      syncARUI();
    }
    if (value.type === 'universalReady') {
      const list = Array.isArray(value.learned) ? value.learned : [];
      universalActions = list
        .filter(id => id.startsWith('mmd_') || id.startsWith('ar_'))
        .map(id => ({ id, label: value.learnedLabels?.[id] || id }));
    }
    if(value.type==='previewFrame'&&$('#preview-frame'))$('#preview-frame').textContent=value.frame+'/'+value.total;
    if (value.type === 'selfState'){bodyState=value.state;if($('#body-inspector'))$('#body-inspector').textContent=JSON.stringify(bodyState,null,2);}
    if (value.type === 'notice' || value.type === 'error') notice(value.message);
    if(value.type==='playback'){$('#action-status').hidden=!value.active;$('#action-status').textContent='正在播放：'+(value.label||value.status||'动作')+' · 点击停止';}
    run(() => call('modelEvent', {
      event: value
    }));
  });
  window.QibanHome = {
    stage,
    arFrame(proj, mv, exposure, warmth) {
      const win = stageFrame()?.contentWindow;
      if (win) win.postMessage({ qibanStageCommand: { type: 'arFrame', proj, mv, exposure, warmth } }, location.origin);
    },
    receive: async event => {
      if (event.type === 'notice') notice(event.message);
      if (event.type === 'busy') {
        busy = event.value;
        render();
      }
      if (event.type === 'archive') {
        archive = event.archive;
        applyTouchPolicy();
        render();
      }
      if (event.type === 'refresh') await refresh();
      if (event.type === 'themeSync') {
        if (state?.preferences) {
          state.preferences.uiThemeMode = event.mode || state.preferences.uiThemeMode;
          state.preferences.uiAccentId = event.accentId || state.preferences.uiAccentId;
          state.preferences.accentColor = event.accentColor || state.preferences.accentColor;
        }
        applyHomeTheme(event.mode, event.accentId, event.accentColor);
      }
      if (event.type === 'openPane') {
        if (hudHidden) toggleHud(false);
        await refresh();
        close(false);
        ({ appearance, actions, settings }[event.pane] || settings)();
      }
      if (event.type === 'toggleAR') {
        run(() => handle('ar-toggle'));
      }
      if (event.type === 'arState' && event.state) {
        arState = event.state;
        if (!arState.active) {
          arAdjustOpen = false;
          stage({ type: 'arMode', enabled: false });
        }
        syncARUI();
      }
      if (event.type === 'universalMotions' && event.catalog) {
        if (state) {
          state.universalMotions = event.catalog;
          state.hasUniversalMotions = true;
        }
        if (selected.endsWith('.snowbreak')) stage({ type: 'universalMotions', catalog: event.catalog });
      }
      if (event.type === 'releaseMemory') {
        stage({ type: 'releaseMemory', reload: false });
        if (!event.silent) notice('已释放显存与贴图缓存。');
        setTimeout(() => { refreshCoreMemLine(); }, 350);
      }
      if (event.type === 'teardownStage') {
        ready = false;
        window.QibanStageLifecycle?.teardown({ markUnloaded: true });
      }
      if (event.type === 'settings') {
        await refresh();
        close();
        ({
          persona: personas,
          speech,
          api
        }[event.pane] || settings)();
      }
      if (event.type === 'loadModel') await queueModelChange(() => loadModel(event.file));
      if (event.type === 'reload') await queueModelChange(async () => {
        await refresh();
        await loadModel(modelFile(state.selectedModel));
      });
      if (event.type === 'action') action(event.action, event.motion, true);
      if (event.type === 'hearing') {
        document.querySelector('[data-do=hearing]')?.classList?.toggle('selected',event.enabled);
        notice(event.enabled ? '已开启本机环境听觉，不保存录音。' : '环境听觉已关闭。');
      }
      if (event.type === 'sound') {
        notice('听到：' + event.label);
      }
      if(event.type==='cameraDescribe')run(()=>sendHome('看看镜头里的内容，告诉我你看到了什么。'));
      if (event.type === 'camera') {
        camera = event.enabled;
        $('#camera').classList?.toggle('on',camera);$('#camera').innerHTML=icon(camera?'video.fill':'photo.badge.plus');$('#camera').ariaLabel=camera?'关闭后置视频':'相机与识图';
      }
      if (event.type === 'transcript') {
        $('#input').value = event.text;
        if(voiceCall)run(()=>sendHome(event.text));else notice('已填入识别结果，可编辑后发送。');
      }
      if (event.type === 'listening') {
        listening = event.value;
        $('#mic').classList?.toggle('on',listening);$('#mic').innerHTML=icon(listening?'phone.down.fill':'mic');$('#sense-status').textContent=listening?(event.mode||'正在聆听，说完后会自动发送'):'';
        notice(listening ? event.mode : '语音输入已结束。');
      }
      if(event.type==='speech'){$('#speech-status').textContent=event.status||'';$('#stop-reading').hidden=!event.busy;}
      if (event.type === 'budget') {
        window.QibanStageLifecycle?.updateBudget(event);
        stage({
          type: 'hardwareBudget',
          mode: event.mode,
          thermal: event.thermal,
          lowPower: event.lowPower,
          maxTextureSize: event.maxTextureSize,
          reloadOnTierChange: Boolean(event.reload)
        });
      }
      if (event.type === 'ttsState') {
        archive.settings.speech.enabled = event.enabled;
        stage({
          type: 'voice',
          enabled: event.enabled
        });
      }
      if(event.type==='voiceCall'){voiceCall=event.enabled;$('#mic').innerHTML=icon(voiceCall?'phone.down.fill':'mic');$('#mic').ariaLabel=voiceCall?'结束语音通话':'开始语音通话';}
      if(event.type==='voice')stage(event);
      if (event.type === 'touch') {
        const t = event.event;
        bodyState.lastTouch = t.label + ' · ' + t.gesture;
      }
    },
    suspend() {
      stageSuspended = true;
      const ticket = ++sleepCheckTicket;
      stage({
        type: 'pause'
      });
      probeStageSnapshot({ verifySleep: true, expectedTicket: ticket, requirePaused: true }).then(snap => {
        if (ticket !== sleepCheckTicket || !stageSuspended) return;
        if (snap && Object.keys(snap).length) call('reportStagePerf', { stage: snap }).catch(() => {});
      }).catch(() => {});
    },
    async resume() {
      stageSuspended = false;
      sleepCheckTicket++;
      if (state) {
        if (window.QibanStageLifecycle?.state().unloadedForMemory && selected) {
          await queueModelChange(() => loadModel(selected));
        } else if (!$('#panel').open) {
          stage({ type: 'resume' });
        }
        await refresh();
      }
    },
    back() {
      if(cleanDesk){cleanDesk=false;syncARUI();return;}
      if($('#confirmation').open)$('#confirmation').close();else if($('#panel').open){if(currentPane==='settings')close();else run(()=>handle(paneParents[currentPane]||'settings'));}else if(arAdjustOpen){arAdjustOpen=false;syncARUI();}else settings();
    }
  };
  run(() => queueModelChange(async () => {
    await refresh();
    if (state.paused) stageSuspended = true;
    if (state.requireModelChoice) {
      $('#empty').hidden = false;
      $('#empty p').textContent = '角色显示重复中断，请重新选择伙伴。';
      $('#empty button').textContent = '选择伙伴';
      return;
    }
    const file = state.pendingModel || modelFile(state.selectedModel) || state.models[0]?.file;
    if (file) await loadModel(file);else $('#empty').hidden = false;
  }));
})();
