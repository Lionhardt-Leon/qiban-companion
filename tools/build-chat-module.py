"""Build the GPL Fritia web program as a private, user-imported iOS module.

The public runtime snapshot contains this recipe and our interoperability code,
not upstream character artwork, voice samples or knowledge data. The output
contains the upstream license, attribution, full source and modified sources.
"""
import hashlib,json,re,urllib.request,zipfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
REVISION='7dfa8044dfef79c6c2876f69607c079218e723fb'
UPSTREAM='https://github.com/QingchenWait/Fritia_Online_CHAT'
archive=ROOT/'research'/('Fritia-source-'+REVISION[:8]+'.zip')
archive.parent.mkdir(parents=True,exist_ok=True)
if not archive.exists():
    urllib.request.urlretrieve('https://codeload.github.com/QingchenWait/Fritia_Online_CHAT/zip/'+REVISION,archive)
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='185c658001ede06cc20ab8f34173eebd08bc1c71f4267b72454daa98764f9f71','Upstream source archive checksum mismatch'
with zipfile.ZipFile(archive) as source:
    prefix=source.namelist()[0].split('/')[0]+'/'
    files={n[len(prefix):]:source.read(n) for n in source.namelist() if not n.endswith('/')}

def patch(path,old,new,count=1):
    text=files[path].decode('utf-8')
    assert text.count(old)>=count,(path,old[:100])
    files[path]=text.replace(old,new,count).encode('utf-8')

patch('index.html','<script type="module" src="src/js/main.js"></script>',
'''<script src="qiban_bridge.js"></script>
  <script type="module" src="qiban_boot.js"></script>''')
patch('index.html','</head>','<link rel="stylesheet" href="qiban_ios.css">\n</head>')
patch('index.html','<strong>分析员</strong>','<strong id="qiban-user-name">分析员</strong>')
for old,new in [('maxlength="60000"','maxlength="4000000"'),('maxlength="30000"','maxlength="2000000"')]:
    files['index.html']=files['index.html'].replace(old.encode(),new.encode())
files['index.html']=files['index.html'].replace(b'maxlength="30"',b'maxlength="120"').replace(b'maxlength="50"',b'maxlength="260"')
patch('index.html',
'''                  <textarea id="char-prompt" required maxlength="4000000" placeholder="请详细描述该角色的性格、说话风格、知识背景、价值观、行为习惯等内容..."></textarea>
                  <small class="character-count" data-count-for="char-prompt">0/60000</small>
                </label>
              </section>''',
'''                  <textarea id="char-prompt" required maxlength="4000000" placeholder="请详细描述该角色的性格、说话风格、知识背景、价值观、行为习惯等内容..."></textarea>
                  <small class="character-count" data-count-for="char-prompt">0/60000</small>
                </label>
              </section>

              <section class="character-import-card character-text-card character-scenario-card">
                <div class="character-import-card-head">
                  <span class="character-import-card-icon">
                    <img src="src/_logo/icons/role-card.svg" alt="">
                  </span>
                  <div>
                    <h3>背景设定（对话开端引子）</h3>
                    <p>填写当前情景、关系背景或开场氛围词，作为对话开端引子自然切入剧情</p>
                  </div>
                </div>
                <label class="character-textarea-field">
                  <textarea id="char-scenario" maxlength="1000000" placeholder="选填：例如“傍晚下着小雨，你推开基地休息室的门，她正靠在窗边泡着红茶，抬头看见你……”"></textarea>
                  <small class="character-count" data-count-for="char-scenario">0/1000000</small>
                </label>
              </section>''')
patch('index.html',
'''                  <textarea id="edit-char-prompt" required maxlength="4000000" placeholder="请详细描述该角色的性格、说话风格、知识背景、价值观、行为习惯等内容..."></textarea>
                  <small class="character-count" data-count-for="edit-char-prompt">0/60000</small>
                </label>
              </section>''',
'''                  <textarea id="edit-char-prompt" required maxlength="4000000" placeholder="请详细描述该角色的性格、说话风格、知识背景、价值观、行为习惯等内容..."></textarea>
                  <small class="character-count" data-count-for="edit-char-prompt">0/60000</small>
                </label>
              </section>

              <section class="character-import-card character-text-card character-scenario-card">
                <div class="character-import-card-head">
                  <span class="character-import-card-icon">
                    <img src="src/_logo/icons/role-card.svg" alt="">
                  </span>
                  <div>
                    <h3>背景设定（对话开端引子）</h3>
                    <p>填写当前情景、关系背景或开场氛围词，作为对话开端引子自然切入剧情</p>
                  </div>
                </div>
                <label class="character-textarea-field">
                  <textarea id="edit-char-scenario" maxlength="1000000" placeholder="选填：例如“傍晚下着小雨，你推开基地休息室的门，她正靠在窗边泡着红茶，抬头看见你……”"></textarea>
                  <small class="character-count" data-count-for="edit-char-scenario">0/1000000</small>
                </label>
              </section>''')
patch('index.html',
'''                <label class="advanced-setting-row" for="adv-history-limit">
                  <span class="advanced-setting-copy"><strong>上下文消息上限 <em>(HISTORY_LIMIT)</em></strong><small>发送给模型的最近聊天消息数量。</small></span>
                  <output id="adv-history-limit-value" class="advanced-value-pill">24</output>
                  <input id="adv-history-limit" type="number" min="4" max="80">
                </label>''',
'''                <label class="advanced-setting-row" for="adv-history-limit">
                  <span class="advanced-setting-copy"><strong>上下文消息上限 <em>(HISTORY_LIMIT)</em></strong><small>发送给模型的最近聊天消息基准条数（已启用分块前缀缓存对齐，更长上下文且更省钱）。</small></span>
                  <output id="adv-history-limit-value" class="advanced-value-pill">80</output>
                  <input id="adv-history-limit" type="number" min="4" max="240">
                </label>''')
patch('src/js/settings.js','  roundtableCallLimit: 15,','  roundtableCallLimit: 240,')
patch('src/js/settings.js','  roundtableTokenHardLimit: 300000,','  roundtableTokenHardLimit: 12000000,')
patch('src/js/settings.js','    roundtableCallLimit: Math.round(clampNumber(raw.roundtableCallLimit, 1, 60, DEFAULT_ADVANCED_SETTINGS.roundtableCallLimit)),','    roundtableCallLimit: Math.round(clampNumber(raw.roundtableCallLimit, 1, 500, DEFAULT_ADVANCED_SETTINGS.roundtableCallLimit)),')
patch('src/js/settings.js','    roundtableTokenHardLimit: Math.round(clampNumber(raw.roundtableTokenHardLimit, 1000, 1000000, DEFAULT_ADVANCED_SETTINGS.roundtableTokenHardLimit)),','    roundtableTokenHardLimit: Math.round(clampNumber(raw.roundtableTokenHardLimit, 1000, 20000000, DEFAULT_ADVANCED_SETTINGS.roundtableTokenHardLimit)),')
patch('src/js/settings.js','  historyLimit: 24,','  historyLimit: 80,')
patch('src/js/settings.js','    historyLimit: clampNumber(raw.historyLimit, 4, 80, DEFAULT_ADVANCED_SETTINGS.historyLimit),','    historyLimit: clampNumber(raw.historyLimit, 4, 240, DEFAULT_ADVANCED_SETTINGS.historyLimit),')
patch('src/js/main.js',"import { ensurePresetCharacters }", "import { initQibanChat } from './qiban_native.js';\nimport { initDepth0UI } from './qiban_kv_cache.js';\nimport { ensurePresetCharacters }")
patch('src/js/main.js','  initUi();','  await initQibanChat();\n  initUi();\n  initDepth0UI();')
patch('src/js/main.js','  initOnboarding({',"  if(window.QibanNative?.available) await window.QibanNative.call('ready');\n  initOnboarding({")
patch('src/js/main.js','autoShow: true','autoShow: !window.QibanNative?.available')
patch('src/js/main.js',"if ('serviceWorker' in navigator", "if (!window.QibanNative?.available && 'serviceWorker' in navigator")
patch('src/js/runtime_env.js',"  const userAgent =", "  if (window.QibanNative?.available) return createRuntimeEnvironment(RUNTIME_ENV_TYPES.WEBVIEW, 'packaged', readLocationInfo());\n  const userAgent =")
patch('src/js/storage.js',"    source: clampText(raw.source || 'custom', 40),", "    source: clampText(raw.source || 'custom', 40),\n    qibanId: clampText(raw.qibanId, 80),")
patch('src/js/storage.js','    unread: Math.max(0, Math.floor(Number(raw.unread) || 0))', '''    unread: Math.max(0, Math.floor(Number(raw.unread) || 0)),
    qibanSessionId: clampText(raw.qibanSessionId,80),
    qibanThreadTitle: clampText(raw.qibanThreadTitle,120),
    qibanThreadRoot: clampText(raw.qibanThreadRoot,100)''')
patch('src/js/storage.js','export function ensurePrivateConversation(store, character) {', '''export function ensurePrivateConversation(store, character) {
  const preferred=window.QibanNative?.preferredConversation?.(store,character.id);if(preferred)return preferred;''')
patch('src/js/storage.js','prompt: clampText(raw.prompt, 60000)','prompt: clampText(raw.prompt, 4000000)')
patch('src/js/storage.js','examples: clampText(raw.examples, 30000)','examples: clampText(raw.examples, 2000000),\n    scenario: clampText(raw.scenario || raw.background || \'\', 1000000)')
patch('src/js/storage.js','text: clampText(raw.text, 12000)','text: clampText(raw.text, 100000)')
patch('src/js/storage.js','const name = clampText(raw.name, 80);','const name = clampText(raw.name, 120);')

patch('src/js/storage.js','  const normalized = normalizeAppStore({ ...store, updatedAt: now() });', """  store=window.QibanNative?.reconcileStore?.(store) || store;
  const normalized = normalizeAppStore({ ...store, updatedAt: now() });
  if(window.QibanNative?.saveDraftStore?.(store,normalized))return normalized;""")
for path in ['src/js/chat_engine.js','src/js/tool_chat_engine.js']:
    patch(path,'recordLongTermMemoryTurn({','if(!window.QibanNative?.isDraftStore?.(nextStore)) recordLongTermMemoryTurn({')
    patch(path,'markFailedTurn(conversation.id,','if(!window.QibanNative?.isDraftStore?.(nextStore)) markFailedTurn(conversation.id,')
    patch(path,'const memoryMessage = await buildLongTermMemoryMessage({','const memoryMessage = await buildLongTermMemoryMessage({\n    qibanMessageIds:window.QibanNative?.memoryIDs?.(store),')
patch('src/js/long_term_memory.js','    if (result.memories.length === 0 && result.edges.length === 0) return null;', '    const limited=window.QibanNative?.limitMemory?.(result,loadRawStore(),options.qibanMessageIds);\n    if(limited)Object.assign(result,limited);\n    if (result.memories.length === 0 && result.edges.length === 0) return null;')
patch('src/js/tts_engine.js','response = await fetch(request.url, request.init);',"response = await fetch(request.url,{...request.init,...(window.QibanNative?.available ? {signal:window.QibanNative.ttsSignal()}:{})});")
files['src/js/ui.js']=b"import {initQibanGal} from './qiban_gal.js';\nimport {initQibanSessions} from './qiban_sessions.js';\nimport {initQibanMessageActions,decorateQibanMessage} from './qiban_messages.js';\nimport {initQibanCharacterStickers,commitStagedStickersToCharacter,resetStagedStickers,refreshCharacterStickerEditPanel,updateDetailStickerButton} from './qiban_stickers.js';\nimport {initQibanKbMemory} from './qiban_kb_memory.js';\nimport {initQibanGroupAccel} from './qiban_roundtable_ui.js';\nimport {initQibanGroupCall} from './qiban_group_call.js';\n"+files['src/js/ui.js']
patch('src/js/ui.js','  state.store = loadAppStore();',"""  state.store = loadAppStore();
  initQibanGal({getStore:()=>state.store,isBusy:()=>pendingConversationReplies>0 || Boolean(state.activeToolRun),send:text=>{const committed=commitOutgoingMessage(text);if(!committed)return false;updateStore(committed.store);continueConversationAfterOutgoing(committed);return true;},selectCharacter:id=>{const card=getCharacterById(state.store.characters,id);if(!card)throw Error('角色不存在');const conversation=ensurePrivateConversation(state.store,card);updateStore(loadAppStore());selectConversation(conversation.id,true);return conversation;}});
  initQibanSessions({getStore:()=>state.store,isBusy:()=>pendingConversationReplies>0 || Boolean(state.activeToolRun),replace:updateStore,select:id=>selectConversation(id,true)});
  initQibanMessageActions({getStore:()=>state.store,isBusy:()=>pendingConversationReplies>0 || Boolean(state.activeToolRun),changeBusy:delta=>{pendingConversationReplies=Math.max(0,pendingConversationReplies+delta);},refresh:()=>renderAll(),stopPlayback:()=>stopVoicePlayback(),chatSettings:key=>buildCharacterChatSettings(key)});
  initQibanCharacterStickers({getStore:()=>state.store,getActivePrivateCharacter:()=>getActivePrivateCharacter(),notice:text=>window.QibanNative?.notice?.(text)});
  initQibanKbMemory({getStore:()=>state.store,getActivePrivateCharacter:()=>getActivePrivateCharacter()});
  initQibanGroupAccel({getStore:()=>state.store,notice:text=>window.QibanNative?.notice?.(text)});
  initQibanGroupCall({getStore:()=>state.store,replaceStore:updateStore,buildGroupRuntime:id=>buildCharacterChatSettings('group:'+id),notice:text=>window.QibanNative?.notice?.(text)});""")
patch('src/js/ui.js','      examples: document.getElementById(\'char-examples\').value.trim(),','      examples: document.getElementById(\'char-examples\').value.trim(),\n      scenario: document.getElementById(\'char-scenario\')?.value.trim() || \'\',')
patch('src/js/ui.js','  setValue(\'edit-char-examples\', character.examples);','  setValue(\'edit-char-examples\', character.examples);\n  setValue(\'edit-char-scenario\', character.scenario || \'\');')
patch('src/js/ui.js','    examples: document.getElementById(\'edit-char-examples\')?.value.trim(),','    examples: document.getElementById(\'edit-char-examples\')?.value.trim(),\n    scenario: document.getElementById(\'edit-char-scenario\')?.value.trim() || \'\',')
patch('src/js/ui.js',
'''  const messages = getConversationMessages(state.store, conversation.id);
  if (!messages.length) {
    container.innerHTML = `<div class="empty-state"><img src="src/_logo/emoji/speech_balloon_3d.png" alt=""><h2>${escapeHtml(conversation.title || conversationTitle(conversation))}</h2><p>发送第一条消息。</p></div>`;
    if (state.voiceNotice?.conversationId === conversation.id) {
      container.appendChild(createVoiceNoticeNode(state.voiceNotice));
    }
    messageNodeCache.clear();
    chatScrollController.afterRender();
    return;
  }
  const nodes = [];''',
'''  const activeScenarioChar = conversation.type === 'private' ? getCharacterById(state.store.characters, conversation.memberIds?.[0]) : null;
  const activeScenarioText = activeScenarioChar?.scenario?.trim()
    ? activeScenarioChar.scenario.trim().replace(/\\{\\{\\s*(char|user)\\s*\\}\\}/gi, (_, k) => k.toLowerCase() === 'char' ? (activeScenarioChar.name || '角色') : (window.QibanProfile?.userName || '分析员'))
    : '';
  const buildScenarioBanner = () => {
    const b = document.createElement('div');
    b.className = 'qiban-scenario-banner';
    const t = document.createElement('strong');
    t.textContent = '背景引子';
    b.append(t, document.createTextNode(activeScenarioText));
    return b;
  };
  const messages = getConversationMessages(state.store, conversation.id);
  if (!messages.length) {
    container.innerHTML = `<div class="empty-state"><img src="src/_logo/emoji/speech_balloon_3d.png" alt=""><h2>${escapeHtml(conversation.title || conversationTitle(conversation))}</h2><p>发送第一条消息。</p></div>`;
    if (activeScenarioText) container.prepend(buildScenarioBanner());
    if (state.voiceNotice?.conversationId === conversation.id) {
      container.appendChild(createVoiceNoticeNode(state.voiceNotice));
    }
    messageNodeCache.clear();
    chatScrollController.afterRender();
    return;
  }
  const nodes = [];
  if (activeScenarioText) {
    const existingBanner = container.querySelector(':scope > .qiban-scenario-banner');
    if (existingBanner && existingBanner.dataset.scenarioText === activeScenarioText) {
      nodes.push(existingBanner);
    } else {
      const bannerNode = buildScenarioBanner();
      bannerNode.dataset.scenarioText = activeScenarioText;
      nodes.push(bannerNode);
    }
  }''')
patch('src/js/ui.js','  if (message.status === \'typing\' && !hasGeneratedToolContent) {','  if (message.status === \'typing\' && !hasGeneratedToolContent && !text.trim()) {')
patch('src/js/ui.js','    requestAnimationFrame(resetCharacterImportPreview);','    requestAnimationFrame(resetCharacterImportPreview);\n    resetStagedStickers();')
patch('src/js/ui.js','    const next = upsertCharacter(state.store, character);','    const next = upsertCharacter(state.store, character);\n    commitStagedStickersToCharacter(character);')
patch('src/js/ui.js',"  document.getElementById('character-edit-panel')?.classList.remove('hidden');","  refreshCharacterStickerEditPanel(character);\n  document.getElementById('character-edit-panel')?.classList.remove('hidden');")
patch('src/js/ui.js','  if (migrationCandidate) {\n    migrationButton.title = `迁移到内置角色「${migrationCandidate.targetCharacter.name}」`;\n    migrationButton.setAttribute(\'aria-label\', `迁移到内置角色「${migrationCandidate.targetCharacter.name}」`);\n  }\n}','  if (migrationCandidate) {\n    migrationButton.title = `迁移到内置角色「${migrationCandidate.targetCharacter.name}」`;\n    migrationButton.setAttribute(\'aria-label\', `迁移到内置角色「${migrationCandidate.targetCharacter.name}」`);\n  }\n  updateDetailStickerButton(character);\n}')
patch('src/js/ui.js','    content.classList.add(\'message-content--voice\');\n    content.appendChild(createVoiceBubble(message));','    content.classList.add(\'message-content--voice\');\n    content.appendChild(createVoiceBubble(message));\n    for (const [index, attachment] of attachments.entries()) {\n      if (attachment?.type === \'image\' && attachment?.source === \'sticker\') {\n        const node = createMessageAttachmentNode(message, attachment, index);\n        if (node) content.appendChild(node);\n      }\n    }')
patch('src/js/ui.js','function selectConversation(id) {', '''function selectConversation(id,qibanExact=false) {
  if(!qibanExact)id=window.QibanNative?.resolveConversation?.(state.store,id)||id;''')
patch('src/js/ui.js','const conversations = [...state.store.conversations].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));','const conversations = [...(window.QibanNative?.visibleConversations?.(state.store) || state.store.conversations)].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));')
patch('src/js/ui.js','  state.store = store || loadAppStore();\n  renderAll();','  state.store = store || loadAppStore();\n  window.QibanNative?.rememberConversation?.();\n  renderAll();')
patch('src/js/ui.js','function commitOutgoingMessage(text, attachments = []) {',"""function commitOutgoingMessage(text, attachments = []) {
  if(window.QibanNative?.available && pendingConversationReplies>0){window.QibanNative.notice('请等待当前回复完成，输入内容已保留。');return null;}""")
patch('src/js/ui.js',"    speakerName: '分析员',","    speakerName: window.QibanProfile?.userName || '你',")
patch('src/js/ui.js',"  name.textContent = message.speakerName || (message.role === 'user' ? '分析员' : '角色');","  name.textContent = message.role==='user' ? (window.QibanProfile?.userName || message.speakerName || '你') : (message.speakerName || '角色');")
patch('src/js/ui.js',"  return row;\n}\n\nfunction isActiveToolMessage", "  decorateQibanMessage(row,message,getActiveConversation());\n  return row;\n}\n\nfunction isActiveToolMessage")
patch('src/js/ui.js','const signature = JSON.stringify([message, activeToolMessage,','const signature = JSON.stringify([message, window.QibanNative?.ttsEnabled?.(), pendingConversationReplies>0, activeToolMessage,')
patch('src/js/ui.js','voiceReplyEnabled: conversation.voiceReplyEnabled === true,','voiceReplyEnabled: conversation.voiceReplyEnabled === true && (!window.QibanNative?.available || window.QibanNative.ttsEnabled()),')
patch('src/js/ui.js','function isVoiceReplyMessage(message) {',"function isVoiceReplyMessage(message) {\n  if(window.QibanNative?.available && !window.QibanNative.ttsEnabled())return false;")
patch('src/js/ui.js','  const attachments = message.attachments || [];',"  const attachments = (message.attachments || []).filter(item=>!window.QibanNative?.available || window.QibanNative.ttsEnabled() || item.source!=='tts-reply');")
patch('src/js/ui.js','function togglePrivateVoiceReply() {',"function togglePrivateVoiceReply() {\n  if(window.QibanNative?.available && !window.QibanNative.ttsEnabled()){window.QibanNative.notice('TTS 已关闭，可点击顶部 TTS 开关重新开启。');return;}")
patch('src/js/ui.js',"const enabled = Boolean(isPrivate && conversation?.voiceReplyEnabled === true);","const enabled = Boolean(isPrivate && conversation?.voiceReplyEnabled === true && (!window.QibanNative?.available || window.QibanNative.ttsEnabled()));")

patch('src/js/chat_engine.js','async function buildVoiceReplyAttachment(text, character) {', """export async function buildVoiceReplyAttachment(text, character) {
  if(!window.QibanNative?.available)return qibanOriginalVoiceAttachment(text,character);
  if(!window.QibanNative.ttsEnabled())return null;
  const ticket=window.QibanNative.speechTicket();
  try {
    const spoken=await window.QibanNative.spokenText(text);
    if(!spoken || !window.QibanNative.ttsEnabled() || ticket!==window.QibanNative.speechTicket())return null;
    if(window.QibanNative.appSpeechEnabled())return window.QibanNative.voiceAttachment(text,character);
    const attachment=await qibanOriginalVoiceAttachment(spoken,character);
    return window.QibanNative.ttsEnabled() && ticket===window.QibanNative.speechTicket() ? attachment:null;
  }catch(error){if(!window.QibanNative.ttsEnabled() || ticket!==window.QibanNative.speechTicket())return null;throw error;}
}
async function qibanOriginalVoiceAttachment(text, character) {""")
files['src/js/chat_engine.js']=b"import {buildCharacterStickerPrompt,applyCharacterStickerReply,sanitizeHistoryForStickers,dispatchFollowUpSticker} from './qiban_stickers.js';\nimport {buildQibanKbMemoryStaticPrompt,buildQibanKbMemoryDynamicPrompt} from './qiban_kb_memory.js';\nimport {sliceCacheFriendlyHistory,attachDynamicTail,searchUnifiedMemory,stripAssistantTags,dispatchAssistantActions} from './qiban_kv_cache.js';\n"+files['src/js/chat_engine.js']
files['src/js/tool_chat_engine.js']=b"import {buildCharacterStickerPrompt,applyCharacterStickerReply,sanitizeHistoryForStickers,dispatchFollowUpSticker} from './qiban_stickers.js';\nimport {buildQibanKbMemoryStaticPrompt,buildQibanKbMemoryDynamicPrompt} from './qiban_kb_memory.js';\nimport {sliceCacheFriendlyHistory,attachDynamicTail,searchUnifiedMemory,stripAssistantTags,dispatchAssistantActions} from './qiban_kv_cache.js';\n"+files['src/js/tool_chat_engine.js']
files['src/js/roundtable.js']=b"import {loadAppStore as qibanLoadAppStore} from './storage.js';\nimport {buildCharacterStickerPrompt,applyCharacterStickerReply,dispatchFollowUpSticker} from './qiban_stickers.js';\nimport {buildQibanKbMemoryStaticPrompt,buildQibanKbMemoryDynamicPrompt} from './qiban_kb_memory.js';\nimport {sliceCacheFriendlyHistory,attachDynamicTail,searchUnifiedMemory} from './qiban_kv_cache.js';\nimport {loadGroupPoolConfig,buildGroupChannelPool,selectChannelForSpeaker,buildSettingsForChannel,markChannelRateLimited,markChannelSuccess,trackChannelStart,trackChannelEnd,isFailoverError,extractStreamingJsonText,buildCoordinationDirective,selectParallelWaveSpeakers} from './qiban_roundtable_pool.js';\n"+files['src/js/roundtable.js']
patch('src/js/chat_engine.js',"    const reply = typeof result === 'string' ? result : result.text;",'''    const rawReply = typeof result === 'string' ? result : result.text;
    if (conversation?.type !== 'group') void dispatchAssistantActions({ text: rawReply, personaId: character?.qibanId || character?.id || '', characterName: character?.name || '' });
    const actCleaned = stripAssistantTags(rawReply);
    const galExpr = window.QibanNative?.extractGalExpression ? window.QibanNative.extractGalExpression(actCleaned, character) : { text: actCleaned, expressionId: null };
    const stickerParsed = applyCharacterStickerReply(galExpr.text, character);
    const reply = stickerParsed.matchedSticker ? stickerParsed.text : (stickerParsed.text || galExpr.text);
    const galExprMeta = galExpr.expressionId ? { qibanGalExpression: galExpr.expressionId } : {};''')
patch('src/js/chat_engine.js',"    const baseMeta = {\n      modelReplySucceeded: true,","    const baseMeta = {\n      modelReplySucceeded: true,\n      ...galExprMeta,")
patch('src/js/chat_engine.js','        const voiceAttachment = await buildVoiceReplyAttachment(reply, character);','        const voiceAttachment = reply.trim() ? await buildVoiceReplyAttachment(reply, character) : null;')
patch('src/js/chat_engine.js','attachments: [voiceAttachment]','attachments: [voiceAttachment].filter(Boolean)')
patch('src/js/chat_engine.js','voiceReply: true','voiceReply: Boolean(voiceAttachment)')
files['src/js/llm_request.js']=b"import { applyDepth0Tail, loadDepth0Config } from './qiban_kv_cache.js';\n"+files['src/js/llm_request.js']
patch('src/js/llm_request.js',
'''  return applyModelReasoningBody(provider, reasoningEffort, {
    ...body,
    model: provider.model,
    messages,
    temperature: body.temperature ?? settings.temperature,
    stream: body.stream ?? false
  });''',
'''  const { __qibanDepth0, ...cleanBody } = body || {};
  const fp = Number(loadDepth0Config().frequencyPenalty) || 0;
  return applyModelReasoningBody(provider, reasoningEffort, {
    ...cleanBody,
    model: provider.model,
    messages: applyDepth0Tail(messages, { enabled: __qibanDepth0 === true }),
    temperature: cleanBody.temperature ?? settings.temperature,
    ...(fp > 0.001 && cleanBody.frequency_penalty == null ? { frequency_penalty: fp } : {}),
    stream: cleanBody.stream ?? false
  });''')
patch('src/js/llm_request.js',
'export async function requestLlmCompletion({ settings = getSettings(), messages = [], body = {}, reasoningEffort = \'\', onCompletion, attachmentIssues = [] } = {}) {',
'export async function requestLlmCompletion({ settings = getSettings(), messages = [], body = {}, reasoningEffort = \'\', onCompletion, onDelta, attachmentIssues = [] } = {}) {')
patch('src/js/llm_request.js',
'''          stream: body.stream ?? false
        }
      }));''',
'''          stream: body.stream ?? false
        },
        onDelta: onDelta ? (() => { let acc = ''; return chunk => { acc += chunk; onDelta({ text: acc, reasoningLen: 0 }); }; })() : undefined
      }));''')
patch('src/js/llm_request.js',
'    return await fetchCompletion(primaryProvider, primaryBody, onCompletion, attachmentIssues, needsImages && primaryProvider?.id !== imageProvider?.id);',
'    return await fetchCompletion(primaryProvider, primaryBody, onCompletion, attachmentIssues, needsImages && primaryProvider?.id !== imageProvider?.id, onDelta);')
patch('src/js/llm_request.js',
'      return await fetchCompletion(imageProvider, buildProviderBody(imageProvider, settings, body, requestMessages), onCompletion, attachmentIssues);',
'      return await fetchCompletion(imageProvider, buildProviderBody(imageProvider, settings, body, requestMessages), onCompletion, attachmentIssues, false, onDelta);')
patch('src/js/llm_request.js',
'async function fetchCompletion(provider, body, onCompletion, attachmentIssues, deferImages = false) {',
'async function fetchCompletion(provider, body, onCompletion, attachmentIssues, deferImages = false, onDelta = null) {')
patch('src/js/llm_request.js',
'  if (isXiaomiMimoProvider(provider)) headers[\'api-key\'] = provider.apiKey;',
'  if (isXiaomiMimoProvider(provider)) headers[\'api-key\'] = provider.apiKey;\n  if (provider?.id === \'qiban-app\' && provider?.apiKey && provider.apiKey !== \'qiban-app-managed\') headers[\'X-Qiban-Api-Key\'] = provider.apiKey;')
patch('src/js/llm_request.js',
'  return readCompletionStream(response, message => onCompletion?.(message, provider), isDeepSeekMaxReply(provider, body));',
'  return readCompletionStream(response, message => onCompletion?.(message, provider), isDeepSeekMaxReply(provider, body), onDelta);')
patch('src/js/llm_request.js',
'async function readCompletionStream(response, onCompletion, preserveEmptyFallback = false) {',
'async function readCompletionStream(response, onCompletion, preserveEmptyFallback = false, onDelta = null) {')
patch('src/js/llm_request.js',
'        output += extractCompletionText(json);\n        mergeReasoningDelta(reasoning, json?.choices?.[0]?.delta || {});',
'        const deltaText = extractCompletionText(json);\n        output += deltaText;\n        mergeReasoningDelta(reasoning, json?.choices?.[0]?.delta || {});\n        if (onDelta && (deltaText || reasoning.reasoning_content || reasoning.reasoning)) onDelta({ text: output, reasoningLen: String(reasoning.reasoning_content || reasoning.reasoning || \'\').length });')
patch('src/js/chat_engine.js',
'''    const result = await requestCharacterReply({
      store: nextStore,
      conversation,
      character,
      userText: text,
      userMessage,
      chatSettings,
      reasoningEffort
    });''',
'''    let lastStreamEmit = 0;
    const result = await requestCharacterReply({
      store: nextStore,
      conversation,
      character,
      userText: text,
      userMessage,
      chatSettings,
      reasoningEffort,
      onDelta: delta => {
        const t = performance.now();
        if (t - lastStreamEmit < 50) return;
        lastStreamEmit = t;
        window.QibanNative?.onStreamDelta?.(conversation.id, typingId, delta.text, delta.reasoningLen);
      }
    });''')
patch('src/js/chat_engine.js',
'export async function requestCharacterReply({ store, conversation, character, userText, mode = \'private\', event = null, userMessage = null, chatSettings = null, reasoningEffort = \'\' }) {',
'export async function requestCharacterReply({ store, conversation, character, userText, mode = \'private\', event = null, userMessage = null, chatSettings = null, reasoningEffort = \'\', onDelta = null }) {')
patch('src/js/chat_engine.js',
'''  const intimateMessage = await buildDeepSeekIntimateUserMessage(settings);
  const ragMessage = await buildRagReferenceMessage({
    mode,
    query: userText,
    userText,
    history
  });
  const memoryMessage = await buildLongTermMemoryMessage({
    qibanMessageIds:window.QibanNative?.memoryIDs?.(store),
    mode,
    characterId: character.id,
    characterName: character.name,
    query: userText,
    userText,
    history
  });
  const messages = await buildMessages({
    character,
    history,
    userText,
    userMessage,
    ragMessage,
    memoryMessage,
    intimateMessage,
    historyLimit: advanced.historyLimit,
    mode,
    event,
    attachmentIssues,
    currentUserContent,
    provider
  });
  const webReference = settings.deepseekWebSearch || settings.deepseekReadUrl
    ? await buildDeepSeekWebReference({ settings, provider, userText, history }) : null;
  if (webReference) messages.splice(1, 0, webReference);''',
'''  const [intimateMessage, ragMessage, memoryMessage, webReference] = await Promise.all([
    buildDeepSeekIntimateUserMessage(settings),
    buildRagReferenceMessage({ mode, query: userText, userText, history }),
    buildLongTermMemoryMessage({
      qibanMessageIds:window.QibanNative?.memoryIDs?.(store),
      mode,
      characterId: character.id,
      characterName: character.name,
      query: userText,
      userText,
      history
    }),
    settings.deepseekWebSearch || settings.deepseekReadUrl
      ? buildDeepSeekWebReference({ settings, provider, userText, history }) : Promise.resolve(null)
  ]);
  const messages = await buildMessages({
    character,
    history,
    userText,
    userMessage,
    ragMessage,
    memoryMessage,
    webReference,
    intimateMessage,
    historyLimit: advanced.historyLimit,
    mode,
    event,
    attachmentIssues,
    currentUserContent,
    provider
  });''')
patch('src/js/chat_engine.js',
'async function buildMessages({ character, history, userText, userMessage, ragMessage, memoryMessage, intimateMessage, historyLimit, mode, event, attachmentIssues, currentUserContent, provider }) {',
'async function buildMessages({ character, history, userText, userMessage, ragMessage, memoryMessage, webReference = null, intimateMessage, historyLimit, mode, event, attachmentIssues, currentUserContent, provider }) {')
patch('src/js/chat_engine.js',
'''  const recent = await Promise.all(history
    .filter(item => !currentMessageId || item.id !== currentMessageId)
    .slice(-historyLimit)''',
'''  const recent = await Promise.all(sliceCacheFriendlyHistory(
    history.filter(item => !currentMessageId || item.id !== currentMessageId),
    historyLimit
  )''')
patch('src/js/chat_engine.js',
'''  return [
    { role: 'system', content: system },
    ...(ragMessage ? [ragMessage] : []),
    ...(memoryMessage ? [memoryMessage] : []),
    ...(intimateMessage ? [intimateMessage] : []),
    ...recent.filter(message => message.content?.length),
    { role: 'user', content: currentUserContent }
  ];''',
'''  const unifiedMemBlock = await searchUnifiedMemory({
    query: userText,
    personaId: character?.qibanId || character?.id || '',
    scope: mode === 'roundtable' ? `group:${event?.conversationId || 'unknown'}` : 'private'
  });
  const tailUserContent = attachDynamicTail(currentUserContent, [
    ragMessage,
    memoryMessage,
    unifiedMemBlock,
    webReference,
    buildQibanKbMemoryDynamicPrompt(character, userText, history),
    event?.targetName ? `本轮主要回应对象：${event.targetName}` : '',
    event?.botChainLimit ? `互聊进度：${event.interBotDebt || 0}/${event.botChainLimit}` : ''
  ]);
  return [
    { role: 'system', content: system },
    ...(intimateMessage ? [intimateMessage] : []),
    ...recent.filter(message => message.content?.length),
    { role: 'user', content: tailUserContent }
  ];''')
patch('src/js/chat_engine.js',
'  const response = await requestOpenAICompatible(settings, messages, reasoningEffort, attachmentIssues);',
'  const response = await requestOpenAICompatible(settings, messages, reasoningEffort, attachmentIssues, onDelta, mode === \'private\' && Boolean(onDelta));')
patch('src/js/chat_engine.js',
'''async function requestOpenAICompatible(settings, messages, reasoningEffort = '', attachmentIssues = []) {
  let reasoning = {};
  let reasoningProvider = '';
  const text = await requestLlmCompletion({
    settings,
    messages,
    reasoningEffort,
    attachmentIssues,
    onCompletion: (message, provider) => {
      reasoning = getReasoningFields(message);
      reasoningProvider = reasoningProviderKey(provider);
    },
    body: {
      temperature: settings.temperature,
      stream: false
    }
  });''',
'''async function requestOpenAICompatible(settings, messages, reasoningEffort = '', attachmentIssues = [], onDelta = null, enableStream = false) {
  let reasoning = {};
  let reasoningProvider = '';
  const text = await requestLlmCompletion({
    settings,
    messages,
    reasoningEffort,
    attachmentIssues,
    onDelta,
    onCompletion: (message, provider) => {
      reasoning = getReasoningFields(message);
      reasoningProvider = reasoningProviderKey(provider);
    },
    body: {
      temperature: settings.temperature,
      stream: enableStream,
      __qibanDepth0: true
    }
  });''')
patch('src/js/chat_engine.js','    onStore?.(nextStore);\n    return reply;','    onStore?.(nextStore);\n    if(window.QibanNative?.available) window.QibanNative.call("recordInteraction",{cardID:character?.qibanId||"",characterName:character?.name||"",userText:text||""}).catch(()=>{});\n    void dispatchFollowUpSticker({ store: nextStore, conversation, character, userText: text, assistantText: reply, presetSticker: stickerParsed.matchedSticker, chatSettings, onStore }).catch(()=>{});\n    return reply;')
patch('src/js/chat_engine.js','      content: await buildModelMessageContent({\n        speakerName: item.speakerName || (item.role === \'user\' ? PLAYER_NAME : character.name),\n        text: item.text || \'\',\n        historical: true, attachmentIssues,\n        provider,\n        attachments: item.meta?.voiceReply === true ? [] : (item.attachments || [])\n      })','      content: await buildModelMessageContent((() => {\n        const safeItem = sanitizeHistoryForStickers(item);\n        return {\n          speakerName: item.speakerName || (item.role === \'user\' ? PLAYER_NAME : character.name),\n          text: safeItem.text,\n          historical: true, attachmentIssues,\n          provider,\n          attachments: item.meta?.voiceReply === true ? [] : safeItem.attachments\n        };\n      })())')
patch('src/js/tool_chat_engine.js','    const reply = sanitizeReply(finalText, character.name, { allowEmpty: finalAttachments.length > 0 });','    const rawToolReply = sanitizeReply(finalText, character.name, { allowEmpty: finalAttachments.length > 0 });\n    if (conversation?.type !== \'group\') void dispatchAssistantActions({ text: rawToolReply, personaId: character?.qibanId || character?.id || \'\', characterName: character?.name || \'\' });\n    const toolActCleaned = stripAssistantTags(rawToolReply);\n    const toolGalExpr = window.QibanNative?.extractGalExpression ? window.QibanNative.extractGalExpression(toolActCleaned, character) : { text: toolActCleaned, expressionId: null };\n    const toolStickerParsed = applyCharacterStickerReply(toolGalExpr.text, character);\n    const reply = toolStickerParsed.matchedSticker ? toolStickerParsed.text : (toolStickerParsed.text || toolGalExpr.text);\n    if (toolGalExpr.expressionId) window.QibanNative?.playGalExpression?.(toolGalExpr.expressionId);')
patch('src/js/tool_chat_engine.js',"    if (!trace.interrupted) {\n      if(!window.QibanNative?.isDraftStore?.(nextStore)) recordLongTermMemoryTurn({","    if (!trace.interrupted) {\n      void dispatchFollowUpSticker({ store: nextStore, conversation, character, userText: text, assistantText: reply, presetSticker: toolStickerParsed.matchedSticker, chatSettings, onStore }).catch(()=>{});\n      if(!window.QibanNative?.isDraftStore?.(nextStore)) recordLongTermMemoryTurn({")
patch('src/js/tool_chat_engine.js','      content: await buildModelMessageContent({\n        speakerName: item.speakerName || (item.role === \'user\' ? PLAYER_NAME : character.name),\n        text: item.text || \'\',\n        historical: true, attachmentIssues,\n        provider,\n        attachments: item.meta?.voiceReply === true || item.meta?.toolMode === true ? [] : (item.attachments || [])\n      })','      content: await buildModelMessageContent((() => {\n        const safeItem = sanitizeHistoryForStickers(item);\n        return {\n          speakerName: item.speakerName || (item.role === \'user\' ? PLAYER_NAME : character.name),\n          text: safeItem.text,\n          historical: true, attachmentIssues,\n          provider,\n          attachments: item.meta?.voiceReply === true || item.meta?.toolMode === true ? [] : safeItem.attachments\n        };\n      })())')
patch('src/js/roundtable.js',
'export async function runRoundtableTurn({ store, conversation, characters, triggerText = \'\', triggerAttachments = [], triggerMessageId = \'\', chatSettings = null, reasoningEffort = \'\', onStore }) {',
'export async function runRoundtableTurn({ store, conversation, characters, triggerText = \'\', triggerAttachments = [], triggerMessageId = \'\', chatSettings = null, reasoningEffort = \'\', callContext = null, onStore }) {')
patch('src/js/roundtable.js','const SOFT_CALL_LIMIT_10M = 15;','const SOFT_CALL_LIMIT_10M = 240;')
patch('src/js/roundtable.js','const TOKEN_SOFT_LIMIT_10M = 300000;','const TOKEN_SOFT_LIMIT_10M = 12000000;')
patch('src/js/roundtable.js',
'''  if (roundtableState.interBotDebt >= settings.botChainLimit - 1) {
    roundtableState.playerFloorLock = true;
    return;
  }
  if (getBudgetState().softLimited) return;''',
'''  if (roundtableState.interBotDebt >= settings.botChainLimit) {
    roundtableState.playerFloorLock = true;
    return;
  }''')
patch('src/js/roundtable.js',
'''  if (hasMentionTrigger) {
    mentioned.forEach((speaker, index) => enqueueRoundtableEvent({
      conversationId: conversation.id,
      speakerId: speaker.id,
      targetId: PLAYER_ID,
      targetName: PLAYER_NAME,
      triggerText: effectiveTriggerText,
      eventType: 'mention',
      triggerMessageId,
      priority: 120 - index,
      suppressFollowUp: index < mentioned.length - 1
    }));
  } else {
    const history = getConversationMessages(store, conversation.id);
    const speaker = chooseSpeaker(participants, effectiveTriggerText, history);
    enqueueRoundtableEvent({
      conversationId: conversation.id,
      speakerId: speaker.id,
      targetId: PLAYER_ID,
      targetName: PLAYER_NAME,
      triggerText: effectiveTriggerText,
      eventType: effectiveTriggerText ? 'player' : 'idle',
      triggerMessageId,
      priority: effectiveTriggerText ? 80 : 40
    });
  }''',
'''  if (effectiveTriggerText) { roundtableState.playerFloorLock = false; roundtableState.interBotDebt = 0; }
  const poolCfg = loadGroupPoolConfig();
  const waveId = createId('wave');
  if (hasMentionTrigger) {
    mentioned.forEach((speaker, index) => enqueueRoundtableEvent({
      conversationId: conversation.id,
      speakerId: speaker.id,
      targetId: PLAYER_ID,
      targetName: PLAYER_NAME,
      triggerText: effectiveTriggerText,
      eventType: 'mention',
      triggerMessageId,
      waveId: mentioned.length > 1 ? waveId : '',
      waveSpeakers: mentioned.map(s => ({ id: s.id, name: s.name })),
      waveIndex: index,
      callContext,
      priority: 120 - index,
      suppressFollowUp: index < mentioned.length - 1
    }));
  } else {
    const history = getConversationMessages(store, conversation.id);
    const speaker = chooseSpeaker(participants, effectiveTriggerText, history);
    if (effectiveTriggerText && poolCfg.coordinationMode !== 'serial' && participants.length > 1) {
      const waveCount = poolCfg.coordinationMode === 'parallel' ? poolCfg.autoParallelCount : Math.min(2, participants.length);
      const waveSpeakers = selectParallelWaveSpeakers(participants, speaker, waveCount, roundtableState.lastSpeakerId);
      waveSpeakers.forEach((member, index) => enqueueRoundtableEvent({
        conversationId: conversation.id,
        speakerId: member.id,
        targetId: PLAYER_ID,
        targetName: PLAYER_NAME,
        triggerText: effectiveTriggerText,
        eventType: 'player',
        triggerMessageId,
        waveId,
        waveSpeakers: waveSpeakers.map(s => ({ id: s.id, name: s.name })),
        waveIndex: index,
        callContext,
        priority: 85 - index,
        suppressFollowUp: index < waveSpeakers.length - 1
      }));
    } else {
      enqueueRoundtableEvent({
        conversationId: conversation.id,
        speakerId: speaker.id,
        targetId: PLAYER_ID,
        targetName: PLAYER_NAME,
        triggerText: effectiveTriggerText,
        eventType: effectiveTriggerText ? 'player' : 'idle',
        triggerMessageId,
        callContext,
        priority: effectiveTriggerText ? 80 : 40
      });
    }
  }''')
patch('src/js/roundtable.js',
'''  if (!nextSpeaker && payload.wantsFollowUp && !event.suppressFollowUp) {
    const rate = getRoundtableFollowUpRate();
    if (Math.random() <= rate) {
      nextSpeaker = chooseFollowUpSpeaker(participants, speaker, event);
      reason = 'followup';
    }
  }
  if (!nextSpeaker) return;

  enqueueRoundtableEvent({
    conversationId: conversation.id,
    speakerId: nextSpeaker.id,
    targetId: speaker.id,
    targetName: speaker.name,
    triggerText: text,
    sourceText: text,
    previousSpeakerId: speaker.id,
    replyTargetId: speaker.id,
    eventType: reason || 'followup',
    mentionFollowUp: reason === 'mentionFollowUp',
    interBotChain: true,
    priority: reason === 'mentionFollowUp' ? 90 : 55
  });''',
'''  const liveAiListen = Boolean(event?.callContext?.inCall && event?.callContext?.aiListenEachOther);
  if (!nextSpeaker && !event.suppressFollowUp && (payload.wantsFollowUp || liveAiListen)) {
    const rate = liveAiListen ? 1 : getRoundtableFollowUpRate();
    if (Math.random() <= rate) {
      nextSpeaker = chooseFollowUpSpeaker(participants, speaker, event);
      reason = 'followup';
    }
  }
  if (!nextSpeaker) return;

  enqueueRoundtableEvent({
    conversationId: conversation.id,
    speakerId: nextSpeaker.id,
    targetId: speaker.id,
    targetName: speaker.name,
    triggerText: text,
    sourceText: text,
    previousSpeakerId: speaker.id,
    replyTargetId: speaker.id,
    eventType: reason || 'followup',
    mentionFollowUp: reason === 'mentionFollowUp',
    interBotChain: true,
    callContext: event?.callContext || null,
    priority: reason === 'mentionFollowUp' ? 90 : 55
  });''')
patch('src/js/roundtable.js',
'''async function processRoundtableQueue({ store, conversationId, characters, onStore }) {
  if (roundtableState.processing) return store;
  roundtableState.processing = true;
  let nextStore = store;
  let processed = 0;
  const successfulTriggers = new Set();
  try {
    while (processed < MAX_EVENTS_PER_DRAIN) {
      const event = dequeueRoundtableEvent(conversationId);
      if (!event) break;
      if (event.triggerMessageId && isFailedTurnMessage({ id: event.triggerMessageId }, conversationId)) continue;
      const conversation = getGroupConversation(nextStore, event.conversationId);
      if (!conversation) continue;
      const settings = resolveRoundtableSettings(conversation);
      const participants = resolveParticipants(conversation, characters, settings);
      const speaker = participants.find(item => item.id === event.speakerId);
      if (!speaker) {
        setRoundtableBug('no-speaker', '圆桌密语无法选择发言成员', {
          conversationId: conversation.id,
          event: describeEvent(event),
          activeParticipantIds: conversation.memberIds || []
        });
        continue;
      }
      if (isInterBotEvent(event) && roundtableState.interBotDebt >= settings.botChainLimit) {
        roundtableState.playerFloorLock = true;
        break;
      }
      if (!canRunEvent(event, conversation.id)) {
        processed += 1;
        continue;
      }

      const target = resolveEventTarget(event, participants, speaker);
      roundtableState.activeSpeakerId = speaker.id;
      const result = await runSpeakerReply({
        store: nextStore,
        conversation,
        speaker,
        participants,
        target,
        triggerText: event.triggerText,
        eventType: event.eventType,
        event,
        interBotDebt: roundtableState.interBotDebt,
        botChainLimit: settings.botChainLimit,
        successfulTriggers,
        onStore
      });
      nextStore = result.store;
      roundtableState.lastSpeakerId = speaker.id;
      if (isInterBotEvent(event)) {
        roundtableState.interBotDebt = Math.min(settings.botChainLimit, roundtableState.interBotDebt + 1);
      } else {
        roundtableState.interBotDebt = 0;
      }
      onStore?.(nextStore);
      handlePostBotEvent({
        conversation,
        participants,
        speaker,
        settings,
        event,
        payload: result.payload,
        text: result.text
      });
      processed += 1;
    }
    return nextStore;
  } finally {
    roundtableState.processing = false;
    roundtableState.activeSpeakerId = '';
  }
}''',
'''const sharedTurnContextCache = new Map();

function getSharedTurnContext({ conversation, event, eventType, triggerText, history, settings }) {
  const key = event?.triggerMessageId ? `${conversation.id}:${event.triggerMessageId}` : '';
  if (key && sharedTurnContextCache.has(key)) return sharedTurnContextCache.get(key);
  const promise = (async () => {
    const provider = getDefaultChatProvider(settings);
    const currentUserId = ['player', 'mention'].includes(eventType) ? event?.triggerMessageId || '' : '';
    const tempEvent = { type: mapEventType(eventType), text: triggerText || '', sourceText: event?.sourceText || '' };
    const attachmentIssues = [];
    const [mediaContentParts, ragMessage, intimateMessage, webReference] = await Promise.all([
      buildRoundtableMediaContentParts(history, attachmentIssues, currentUserId, provider),
      buildRoundtableRagMessage(tempEvent, history),
      buildDeepSeekIntimateUserMessage(settings),
      (settings.deepseekWebSearch || settings.deepseekReadUrl) && ['player', 'mention'].includes(eventType)
        ? buildDeepSeekWebReference({ settings, userText: triggerText, history })
        : Promise.resolve(null)
    ]);
    return { mediaContentParts, attachmentIssues, ragMessage, intimateMessage, webReference };
  })();
  if (key) {
    sharedTurnContextCache.set(key, promise);
    promise.catch(() => { if (sharedTurnContextCache.get(key) === promise) sharedTurnContextCache.delete(key); });
    if (sharedTurnContextCache.size > 16) {
      const oldest = sharedTurnContextCache.keys().next().value;
      sharedTurnContextCache.delete(oldest);
    }
  }
  return promise;
}

async function processRoundtableQueue({ store, conversationId, characters, onStore }) {
  // Always update active onStore callback so barge-in turns in group calls still deliver captions & TTS!
  if (onStore) roundtableState.activeOnStore = onStore;
  if (roundtableState.processing) return store;
  roundtableState.processing = true;
  let nextStore = store;
  let processed = 0;
  const successfulTriggers = new Set();
  const commitStore = updater => {
    const fresh = (typeof qibanLoadAppStore === 'function' ? qibanLoadAppStore() : null) || nextStore;
    nextStore = updater(fresh);
    (roundtableState.activeOnStore || onStore)?.(nextStore);
    return nextStore;
  };
  try {
    while (processed < MAX_EVENTS_PER_DRAIN) {
      const firstEvent = dequeueRoundtableEvent(conversationId);
      if (!firstEvent) break;
      const poolCfg = loadGroupPoolConfig();
      const baseSettings = groupModelRuntime.get(conversationId)?.chatSettings || getSettings();
      const channelPool = buildGroupChannelPool(baseSettings, poolCfg);
      const maxConc = poolCfg.coordinationMode === 'serial'
        ? 1
        : Math.max(1, Math.min(poolCfg.maxConcurrency, channelPool.length > 1 ? channelPool.length : 2));

      const batch = [firstEvent];
      if (maxConc > 1 && firstEvent.waveId) {
        while (batch.length < maxConc) {
          const idx = roundtableState.queue.findIndex(e => e.conversationId === conversationId && e.waveId === firstEvent.waveId);
          if (idx < 0) break;
          batch.push(roundtableState.queue.splice(idx, 1)[0]);
        }
      }

      const runnable = [];
      for (const event of batch) {
        if (event.triggerMessageId && isFailedTurnMessage({ id: event.triggerMessageId }, conversationId)) continue;
        const conversation = getGroupConversation(nextStore, event.conversationId);
        if (!conversation) continue;
        const settings = resolveRoundtableSettings(conversation);
        const participants = resolveParticipants(conversation, characters, settings);
        const speaker = participants.find(item => item.id === event.speakerId);
        if (!speaker) {
          setRoundtableBug('no-speaker', '圆桌密语无法选择发言成员', {
            conversationId: conversation.id,
            event: describeEvent(event),
            activeParticipantIds: conversation.memberIds || []
          });
          continue;
        }
        if (isInterBotEvent(event) && roundtableState.interBotDebt >= settings.botChainLimit) {
          roundtableState.playerFloorLock = true;
          continue;
        }
        if (!canRunEvent(event, conversation.id)) {
          processed += 1;
          continue;
        }
        const target = resolveEventTarget(event, participants, speaker);
        const typingId = createId('typing');
        commitStore(curr => appendMessage(curr, conversation.id, {
          id: typingId,
          role: 'assistant',
          speakerId: speaker.id,
          speakerName: speaker.name,
          text: '',
          createdAt: now(),
          status: 'typing'
        }));
        runnable.push({
          event,
          conversation,
          settings,
          participants,
          speaker,
          speakerIndex: participants.findIndex(p => p.id === speaker.id),
          target,
          typingId
        });
      }

      if (!runnable.length) continue;

      const waveCompleted = [];
      const results = await Promise.all(runnable.map(async task => {
        roundtableState.activeSpeakerId = task.speaker.id;
        const res = await runSpeakerReply({
          store: nextStore,
          commitStore,
          typingId: task.typingId,
          conversation: task.conversation,
          speaker: task.speaker,
          speakerIndex: task.speakerIndex,
          participants: task.participants,
          target: task.target,
          triggerText: task.event.triggerText,
          eventType: task.event.eventType,
          event: task.event,
          interBotDebt: roundtableState.interBotDebt,
          botChainLimit: task.settings.botChainLimit,
          successfulTriggers,
          waveCompleted,
          onStore
        });
        waveCompleted.push({ speakerName: task.speaker.name, text: res.text });
        return { task, res };
      }));

      for (const { task, res } of results) {
        roundtableState.lastSpeakerId = task.speaker.id;
        if (isInterBotEvent(task.event)) {
          roundtableState.interBotDebt = Math.min(task.settings.botChainLimit, roundtableState.interBotDebt + 1);
        } else {
          roundtableState.interBotDebt = 0;
        }
        processed += 1;
        handlePostBotEvent({
          conversation: task.conversation,
          participants: task.participants,
          speaker: task.speaker,
          settings: task.settings,
          event: task.event,
          payload: res.payload,
          text: res.text
        });
      }
    }
    return nextStore;
  } finally {
    roundtableState.processing = false;
    roundtableState.activeSpeakerId = '';
    roundtableState.activeOnStore = null;
    sharedTurnContextCache.clear();
  }
}''')
patch('src/js/roundtable.js',
'''async function runSpeakerReply({
  store,
  conversation,
  speaker,
  participants,
  target,
  triggerText,
  eventType,
  event,
  interBotDebt,
  botChainLimit,
  successfulTriggers = new Set(),
  onStore
}) {
  const typingId = createId('typing');
  let nextStore = appendMessage(store, conversation.id, {
    id: typingId,
    role: 'assistant',
    speakerId: speaker.id,
    speakerName: speaker.name,
    text: '',
    createdAt: now(),
    status: 'typing'
  });
  onStore?.(nextStore);''',
'''async function runSpeakerReply({
  store,
  commitStore = null,
  typingId: presetTypingId = '',
  conversation,
  speaker,
  speakerIndex = -1,
  participants,
  target,
  triggerText,
  eventType,
  event,
  interBotDebt,
  botChainLimit,
  successfulTriggers = new Set(),
  waveCompleted = [],
  onStore
}) {
  const typingId = presetTypingId || createId('typing');
  let nextStore = store;
  if (!presetTypingId) {
    nextStore = appendMessage(store, conversation.id, {
      id: typingId,
      role: 'assistant',
      speakerId: speaker.id,
      speakerName: speaker.name,
      text: '',
      createdAt: now(),
      status: 'typing'
    });
    onStore?.(nextStore);
  }''')
patch('src/js/roundtable.js',
'''    const currentUserId = ['player','mention'].includes(eventType) ? event.triggerMessageId || '' : '';
    const mediaContentParts = await buildRoundtableMediaContentParts(history, attachmentIssues, currentUserId, getDefaultChatProvider(settings));
    const ragMessage = await buildRoundtableRagMessage(requestEvent, history);
    const memoryMessage = await buildRoundtableMemoryMessage(requestEvent, speakerForRequest, history);
    intimateMessage = await buildDeepSeekIntimateUserMessage(settings);
    // Only player-triggered turns retrieve; bot follow-ups and idle messages
    // keep their existing scheduling and never initiate background web calls.
    let webReference = (settings.deepseekWebSearch || settings.deepseekReadUrl) && ['player', 'mention'].includes(eventType)
      ? await buildDeepSeekWebReference({ settings, userText: triggerText, history }) : null;''',
'''    const [sharedCtx, rawMemoryMessage, unifiedMemBlock] = await Promise.all([
      getSharedTurnContext({ conversation, event, eventType, triggerText, history, settings }),
      buildRoundtableMemoryMessage(requestEvent, speakerForRequest, history),
      searchUnifiedMemory({
        query: requestEvent?.text || requestEvent?.sourceText || triggerText || '',
        personaId: speakerForRequest?.qibanId || speakerForRequest?.id || '',
        scope: `group:${conversation.id}`
      })
    ]);
    const memoryMessage = unifiedMemBlock
      ? { role: 'system', content: rawMemoryMessage ? `${rawMemoryMessage.content || rawMemoryMessage}\\n\\n${unifiedMemBlock}` : unifiedMemBlock }
      : rawMemoryMessage;
    const mediaContentParts = sharedCtx.mediaContentParts || [];
    const ragMessage = sharedCtx.ragMessage || null;
    intimateMessage = sharedCtx.intimateMessage || null;
    let webReference = sharedCtx.webReference || null;''')
patch('src/js/roundtable.js',
'''    const body = buildRequestBody(settings, speakerForRequest, requestEvent, ragMessage, memoryMessage, intimateMessage, mediaContentParts);
    if (webReference) body.messages.splice(1, 0, webReference);
    toolResult = await requestRoundtableCompletion({ settings, body, attachmentIssues, conversationId: conversation.id, reasoningEffort: modelRuntime?.reasoningEffort || '' });''',
'''    const callVoiceNote = event?.callContext?.inCall
      ? `【实时群组${event.callContext.mode === 'video' ? '视频' : '语音'}通话现场】你正与${PLAYER_NAME}及其他成员在同一实时语音房里连麦！你能直接听见其他成员刚刚说的话，请用自然口语短句回应（像真人通话一样，不要写长段旁白），可以直接接其他成员的话、打趣或补充，再自然互动回${PLAYER_NAME}。`
      : '';
    const coordDirective = [callVoiceNote, buildCoordinationDirective({
      speaker: speakerForRequest,
      waveSpeakers: event?.waveSpeakers || [],
      waveIndex: Number(event?.waveIndex) || 0,
      alreadyRepliedInWave: waveCompleted
    })].filter(Boolean).join('\\n');
    const body = buildRequestBody(settings, speakerForRequest, requestEvent, ragMessage, memoryMessage, intimateMessage, mediaContentParts, webReference, coordDirective);
    if (!event?.callContext?.inCall) body.__qibanDepth0 = true;
    let lastStreamEmit = 0;
    toolResult = await requestRoundtableCompletion({
      settings,
      body,
      attachmentIssues,
      conversationId: conversation.id,
      reasoningEffort: modelRuntime?.reasoningEffort || '',
      speakerId: speaker.id,
      speakerIndex,
      onDelta: delta => {
        const t = performance.now();
        if (t - lastStreamEmit < 55) return;
        lastStreamEmit = t;
        const partial = extractStreamingJsonText(delta?.text || '');
        window.QibanNative?.onStreamDelta?.(conversation.id, typingId, partial, delta?.reasoningLen || 0);
      }
    });''')
patch('src/js/roundtable.js',
'''  nextStore = replaceMessage(nextStore, conversation.id, typingId, {
    role: 'assistant',
    speakerId: speaker.id,
    speakerName: speaker.name,
    text: finalText,
    createdAt: now(),
    status,
    ...(status === 'sent' && toolResult?.attachments?.length ? { attachments: toolResult.attachments } : {}),''',
'''  const rtSticker = status === 'sent' ? applyCharacterStickerReply(finalText, speaker) : { text: finalText, matchedSticker: null };
  finalText = rtSticker.matchedSticker ? rtSticker.text : (rtSticker.text || finalText);
  const applyFinal = targetStore => replaceMessage(targetStore, conversation.id, typingId, {
    role: 'assistant',
    speakerId: speaker.id,
    speakerName: speaker.name,
    text: finalText,
    createdAt: now(),
    status,
    ...(status === 'sent' && toolResult?.attachments?.length ? { attachments: toolResult.attachments } : {}),''')
patch('src/js/roundtable.js',
'''      ...(status === 'sent' && toolResult?.trace ? { toolMode: true, toolTrace: toolResult.trace } : {})
    }
  });
  if (status === 'sent') {
    if (event.triggerMessageId) successfulTriggers.add(event.triggerMessageId);''',
'''      ...(status === 'sent' && toolResult?.trace ? { toolMode: true, toolTrace: toolResult.trace } : {})
    }
  });
  nextStore = commitStore ? commitStore(applyFinal) : applyFinal(nextStore);
  if (status === 'sent') {
    if (event.triggerMessageId) successfulTriggers.add(event.triggerMessageId);
    if (!commitStore) (roundtableState.activeOnStore || onStore)?.(nextStore);
    if (!event?.callContext?.inCall) {
      void dispatchFollowUpSticker({ store: nextStore, conversation, character: speaker, userText: event?.triggerText || event?.userText || '', assistantText: finalText, presetSticker: rtSticker.matchedSticker, chatSettings: currentSettings, onStore: roundtableState.activeOnStore || onStore }).catch(()=>{});
    }''')
patch('src/js/roundtable.js',
'''async function requestRoundtableCompletion({ settings, body, attachmentIssues, conversationId, reasoningEffort }) {
  const selected = /(?:^|\\/)grok-/i.test(settings.model) ? getSelectedMcpClientIds(conversationId) : [];
  if (selected.length) return requestGrokGroupTools({ settings, messages: body.messages, selected, attachmentIssues, reasoningEffort });
  return requestLlmCompletion({
    settings,
    messages: body.messages,
    body,
    reasoningEffort,
    attachmentIssues
  });
}''',
'''async function requestRoundtableCompletion({ settings, body, attachmentIssues, conversationId, reasoningEffort, speakerId = '', speakerIndex = -1, onDelta = null }) {
  const selected = /(?:^|\\/)grok-/i.test(settings.model) ? getSelectedMcpClientIds(conversationId) : [];
  if (selected.length) return requestGrokGroupTools({ settings, messages: body.messages, selected, attachmentIssues, reasoningEffort });
  const poolCfg = loadGroupPoolConfig();
  const pool = buildGroupChannelPool(settings, poolCfg);
  if (pool.length <= 1) {
    return requestLlmCompletion({
      settings,
      messages: body.messages,
      body,
      reasoningEffort,
      onDelta,
      attachmentIssues
    });
  }
  const excludedIds = new Set();
  const maxAttempts = Math.min(pool.length, 4);
  let lastError = null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const channel = selectChannelForSpeaker({ pool, speakerId, speakerIndex, config: poolCfg, excludedIds });
    if (!channel) break;
    excludedIds.add(channel.id);
    const channelSettings = buildSettingsForChannel(settings, channel);
    const channelBody = { ...body, model: channel.model || body.model };
    trackChannelStart(channel.id);
    try {
      const result = await requestLlmCompletion({
        settings: channelSettings,
        messages: channelBody.messages,
        body: channelBody,
        reasoningEffort,
        onDelta,
        attachmentIssues
      });
      markChannelSuccess(channel.id);
      return result;
    } catch (err) {
      lastError = err;
      if (isFailoverError(err) && attempt + 1 < maxAttempts) {
        markChannelRateLimited(channel.id, err?.status === 429 ? 30000 : 15000);
        continue;
      }
      throw err;
    } finally {
      trackChannelEnd(channel.id);
    }
  }
  throw lastError || new Error('群聊多通道请求失败');
}''')
patch('src/js/roundtable.js',
'''export function buildRequestBody(settings, speaker, event, ragMessage = null, memoryMessage = null, intimateMessage = null, mediaContentParts = []) {
  const context = event.context || {};
  const participants = context.participants || [];
  const others = participants
    .filter(item => item.id !== speaker.id)
    .map(item => `${item.name}（同为分析员亲密、彼此认可的恋人）`)
    .join('、') || '暂无';
  const budget = getBudgetState();
  const recentCount = budget.softLimited ? 6 : 10;
  const requestMessages = getRoundtableRequestMessages(context.history || []);
  const requestTopicSummary = getRoundtableRequestTopicSummary(requestMessages);
  const recentMessages = requestMessages
    .slice(-recentCount)''',
'''export function buildRequestBody(settings, speaker, event, ragMessage = null, memoryMessage = null, intimateMessage = null, mediaContentParts = [], webReference = null, coordinationDirective = '') {
  const context = event.context || {};
  const participants = context.participants || [];
  const others = participants
    .filter(item => item.id !== speaker.id)
    .map(item => `${item.name}（同为分析员亲密、彼此认可的恋人）`)
    .join('、') || '暂无';
  const budget = getBudgetState();
  const recentCount = Math.min(getAdvancedSettings().historyLimit, budget.softLimited ? 16 : 36);
  const requestMessages = getRoundtableRequestMessages(context.history || []);
  const requestTopicSummary = getRoundtableRequestTopicSummary(requestMessages);
  const recentMessages = sliceCacheFriendlyHistory(requestMessages, recentCount)''')
patch('src/js/roundtable.js',
'''          '重要：人格设定只影响 JSON 的 text 字段语气与事实取材，不能覆盖本轮“只输出 JSON”的格式要求。即使人格设定要求自然对话，也必须保留外层 JSON。',
          '',
          `其他在场成员：${others}。`,
          getGameTimeContext(),''',
'''          '重要：人格设定只影响 JSON 的 text 字段语气与事实取材，不能覆盖本轮“只输出 JSON”的格式要求。即使人格设定要求自然对话，也必须保留外层 JSON。',
          buildQibanKbMemoryStaticPrompt(speaker),
          buildCharacterStickerPrompt(speaker, { roundtable: true }),
          '',
          `其他在场成员：${others}。`,''')
patch('src/js/roundtable.js',
'''      ...(ragMessage ? [ragMessage] : []),
      ...(memoryMessage ? [memoryMessage] : []),
      ...(intimateMessage ? [intimateMessage] : []),
      {
        role: 'user',
        content: userContent
      }''',
'''      ...(intimateMessage ? [intimateMessage] : []),
      {
        role: 'user',
        content: attachDynamicTail(userContent, [
          getGameTimeContext(),
          coordinationDirective,
          ragMessage,
          memoryMessage,
          webReference,
          buildQibanKbMemoryDynamicPrompt(speaker, event?.text || event?.sourceText || '', context.history || [])
        ])
      }''')
patch('src/js/roundtable.js','text: clampText(item.text || attachmentText(item.attachments), 600),','text: clampText(item.text || attachmentText(item.attachments), 1200),')
patch('src/js/roundtable.js','return clampText(lines.join(\' / \'), 360) || \'暂无稳定主题\';','return clampText(lines.join(\' / \'), 900) || \'暂无稳定主题\';')
patch('src/js/roundtable.js',
'''    totalCallLimit: clampNumber(advanced.roundtableCallLimit, 1, 60, 15),
    tokenHardLimit: clampNumber(advanced.roundtableTokenHardLimit, 1000, 1000000, 300000),''',
'''    totalCallLimit: Math.max(120, clampNumber(advanced.roundtableCallLimit, 1, 500, 240)),
    tokenHardLimit: Math.max(6000000, clampNumber(advanced.roundtableTokenHardLimit, 1000, 20000000, 12000000)),''')
patch('src/js/roundtable.js','return `当前现实时间：${date.toLocaleString(\'zh-CN\', { hour12: false })}`;','return `当前现实时间：${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,\'0\')}-${String(date.getDate()).padStart(2,\'0\')} ${String(date.getHours()).padStart(2,\'0\')}:${String(date.getMinutes()).padStart(2,\'0\')}`;')
for path in ['src/js/chat_engine.js','src/js/tool_chat_engine.js']:
    text=files[path].decode('utf-8')
    text=text.replace('character.prompt', '(window.QibanNative?.available ? window.QibanNative.characterPrompt(character) : character.prompt)')
    files[path]=text.encode('utf-8')
for path in ['src/js/chat_engine.js','src/js/tool_chat_engine.js','src/js/roundtable.js']:
    patch(path,"const PLAYER_NAME = '分析员';","const PLAYER_NAME = window.QibanProfile?.userName || '分析员';")
patch('src/js/roundtable.js', '${speaker.prompt || `你正在扮演 ${speaker.name}。`}', '${window.QibanNative?.available ? window.QibanNative.characterPrompt(speaker) : (speaker.prompt || `你正在扮演 ${speaker.name}。`)}${speaker.scenario ? `\\n\\n【对话背景与开场引子】\\n${speaker.scenario.replace(/\\{\\{\\s*(char|user)\\s*\\}\\}/gi, (_, name) => name.toLowerCase() === "char" ? speaker.name : PLAYER_NAME)}` : ""}')
for path in ['src/js/chat_engine.js','src/js/tool_chat_engine.js']:
    patch(path, '${character.examples}', r'${window.QibanNative?.available ? character.examples.replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, name) => name.toLowerCase() === "char" ? character.name : PLAYER_NAME) : character.examples}')
patch('src/js/chat_engine.js','  const system = [','  const system = [\n    window.QibanNative?.available ? window.QibanNative.nativeMemory(character,mode) : \'\',')
patch('src/js/chat_engine.js',
'''    event?.targetName ? `本轮主要回应对象：${event.targetName}` : '',
    event?.botChainLimit ? `互聊进度：${event.interBotDebt || 0}/${event.botChainLimit}` : \'\'''',
'''    character.scenario ? `【对话背景与开场引子】\\n${character.scenario.replace(/\\{\\{\\s*(char|user)\\s*\\}\\}/gi, (_, name) => name.toLowerCase() === 'char' ? character.name : PLAYER_NAME)}\\n（请沿着上述情景背景与氛围自然展开对话，保持场景连贯，不要生硬复述设定。）` : '',
    buildQibanKbMemoryStaticPrompt(character),
    buildCharacterStickerPrompt(character, { roundtable: mode === 'roundtable' && event?.expectsJson }),
    mode === 'private' ? '【轻量助手标签】仅当用户明确说“提醒我/记到日历”时，在回复末尾附 [act:remind|标题|YYYY-MM-DD HH:mm] 或 [act:event|标题|YYYY-MM-DD HH:mm|时长分钟]；\\n仅当用户主动提及作息/运动/状态打卡时附 [act:log|类别|简述]，日常聊天严禁乱发标签。' : '' ''')
patch('src/js/tool_chat_engine.js',
'''    const baseMessages = resumeState?.messages?.length ? [] : await buildToolMessages({
      store: nextStore,
      conversation,
      character,
      userText: text,
      userMessage,
      toolSummary,
      settings,
      attachmentIssues
    });
    const agentMessages = resumeState?.messages?.length
      ? cloneResumeMessages(resumeState.messages)
      : [...baseMessages];
    if (!resumeState && (settings.deepseekWebSearch || settings.deepseekReadUrl)) {
      const history = filterFailedTurnHistory(getConversationMessages(nextStore, conversation.id), conversation.id)
        .filter(item => shouldKeepMessageForCurrentDeepSeekMode(item, settings));
      const webReference = await buildDeepSeekWebReference({ settings, userText: text, history, signal });
      if (webReference) agentMessages.splice(1, 0, webReference);
    }''',
'''    const baseMessages = resumeState?.messages?.length ? [] : await buildToolMessages({
      store: nextStore,
      conversation,
      character,
      userText: text,
      userMessage,
      toolSummary,
      settings,
      attachmentIssues,
      signal
    });
    const agentMessages = resumeState?.messages?.length
      ? cloneResumeMessages(resumeState.messages)
      : [...baseMessages];''')
patch('src/js/tool_chat_engine.js',
'async function buildToolMessages({ store, conversation, character, userText, userMessage, toolSummary, settings = getSettings(), attachmentIssues = [] }) {',
'async function buildToolMessages({ store, conversation, character, userText, userMessage, toolSummary, settings = getSettings(), attachmentIssues = [], signal = null }) {')
patch('src/js/tool_chat_engine.js',
'''  const intimateMessage = await buildDeepSeekIntimateUserMessage(settings);
  const ragMessage = await buildRagReferenceMessage({
    mode: 'private',
    query: userText,
    userText,
    history
  });
  const memoryMessage = await buildLongTermMemoryMessage({
    qibanMessageIds:window.QibanNative?.memoryIDs?.(store),
    mode: 'private',
    characterId: character.id,
    characterName: character.name,
    query: userText,
    userText,
    history
  });''',
'''  const [intimateMessage, ragMessage, memoryMessage, webReference] = await Promise.all([
    buildDeepSeekIntimateUserMessage(settings),
    buildRagReferenceMessage({ mode: 'private', query: userText, userText, history }),
    buildLongTermMemoryMessage({
      qibanMessageIds:window.QibanNative?.memoryIDs?.(store),
      mode: 'private',
      characterId: character.id,
      characterName: character.name,
      query: userText,
      userText,
      history
    }),
    settings.deepseekWebSearch || settings.deepseekReadUrl
      ? buildDeepSeekWebReference({ settings, userText, history, signal }) : Promise.resolve(null)
  ]);''')
patch('src/js/tool_chat_engine.js',"    character.examples ? `示例对话：\\n${window.QibanNative?.available ? character.examples.replace(/\\{\\{\\s*(char|user)\\s*\\}\\}/gi, (_, name) => name.toLowerCase() === \"char\" ? character.name : PLAYER_NAME) : character.examples}` : ''\n  ].filter(Boolean).join('\\n\\n');","    character.scenario ? `【对话背景与开场引子】\\n${character.scenario.replace(/\\{\\{\\s*(char|user)\\s*\\}\\}/gi, (_, name) => name.toLowerCase() === 'char' ? character.name : PLAYER_NAME)}\\n（请沿着上述情景背景与氛围自然展开对话，保持场景连贯，不要生硬复述设定。）` : '',\n    character.examples ? `示例对话：\\n${window.QibanNative?.available ? character.examples.replace(/\\{\\{\\s*(char|user)\\s*\\}\\}/gi, (_, name) => name.toLowerCase() === \"char\" ? character.name : PLAYER_NAME) : character.examples}` : '',\n    buildQibanKbMemoryStaticPrompt(character),\n    buildCharacterStickerPrompt(character)\n  ].filter(Boolean).join('\\n\\n');")
patch('src/js/tool_chat_engine.js',
'''  const recent = await Promise.all(history
    .filter(item => !currentMessageId || item.id !== currentMessageId)
    .slice(-advanced.historyLimit)''',
'''  const recent = await Promise.all(sliceCacheFriendlyHistory(
    history.filter(item => !currentMessageId || item.id !== currentMessageId),
    advanced.historyLimit
  )''')
patch('src/js/tool_chat_engine.js',
'''  return [
    { role: 'system', content: system },
    ...(ragMessage ? [ragMessage] : []),
    ...(memoryMessage ? [memoryMessage] : []),
    ...(intimateMessage ? [intimateMessage] : []),
    ...recent.filter(message => message.content?.length),
    { role: 'user', content: currentUserContent }
  ];''',
'''  const unifiedMemBlock = await searchUnifiedMemory({
    query: userText,
    personaId: character?.qibanId || character?.id || '',
    scope: conversation?.type === 'group' ? `group:${conversation.id}` : 'private'
  });
  const tailUserContent = attachDynamicTail(currentUserContent, [
    ragMessage,
    memoryMessage,
    unifiedMemBlock,
    webReference,
    buildQibanKbMemoryDynamicPrompt(character, userText, history)
  ]);
  return [
    { role: 'system', content: system },
    ...(intimateMessage ? [intimateMessage] : []),
    ...recent.filter(message => message.content?.length),
    { role: 'user', content: tailUserContent }
  ];''')
patch('src/js/ui.js','async function toggleVoicePlayback(messageId, attachment) {', '''async function toggleVoicePlayback(messageId, attachment) {
  if(window.QibanNative?.available && !window.QibanNative.ttsEnabled() && attachment?.source==='tts-reply'){window.QibanNative.notice('TTS 已关闭。');return;}
  if (attachment?.path?.startsWith('qiban-speech:') && window.QibanNative?.available) {
    try { await window.QibanNative.playVoice(messageId, attachment); }
    catch(error) {window.QibanNative.notice('App 配音：'+error.message);} return;
  }''')
patch('src/js/ui.js','    onDeleted: (id, result) => {','    onDeleted: (id, result) => {\n      window.QibanNative?.markDeletedContact?.(id);')
patch('src/js/ui.js','async function saveAttachmentToUserDevice(attachment = {}) {', '''async function saveAttachmentToUserDevice(attachment = {}) {
  if (window.QibanNative?.available) {
    const value=await resolveAttachmentDataUrl(attachment,{fetchRemote:true});
    if(!value)throw new Error('此附件没有可导出的音频／文件；App 本机配音在播放时重新合成。');
    const blob=await (await fetch(value)).blob();return window.QibanNative.saveBlob(attachment.name || 'attachment.bin',blob.type,blob);
  }''')
patch('src/js/ui.js','  button.append(icon, bars, duration);', '''  button.append(icon, bars, duration);
  if (attachment?.path?.startsWith('qiban-speech:') && message.text) {
    const caption=document.createElement('span');caption.className='qiban-voice-caption';caption.textContent=message.text;button.append(caption);
  }''')
patch('src/js/archive_io.js',"  const type = mime === 'application/zip'", "  if (window.QibanNative?.available) return blob => window.QibanNative.saveBlob(filename,mime,blob);\n  const type = mime === 'application/zip'")
patch('src/js/archive_io.js','export async function readClipboardText() {',"export async function readClipboardText() {\n  if(window.QibanNative?.available) return (await window.QibanNative.call('clipboard')).text;")
patch('src/js/archive_sync.js','export async function exportArchiveZip(options = {}) {','export async function exportArchiveZip(options = {}) {\n  await window.QibanNative?.flush?.();')
patch('src/js/archive_sync.js',"  setSyncStatus('idle', '存档导入完成', 1, options);","  await window.QibanNative?.restoreSnapshot?.();\n  setSyncStatus('idle', '存档导入完成', 1, options);")
patch('src/js/deepseek_web.js','export function isDeepSeekWebAvailable(provider) {',"export function isDeepSeekWebAvailable(provider) {\n  if(provider?.id==='qiban-app') return window.QibanProfile?.searchEnabled===true;")
patch('src/js/announcements.js',"export const ANNOUNCEMENT_URL = 'https://chat.fritia.online/api/downloads/fritia-online-source/public/announcement.json?token=cyandust_workshop';","export const ANNOUNCEMENT_URL = new URL('src/public/announcement.json',location.href).href;")
# The native container does not fetch upstream announcements or self-update.
files['src/public/announcement.json']=b'{}'
files['qiban_gal.css']=(ROOT/'chat-adapter/gal.css').read_bytes()
files['qiban_kb_memory.css']=(ROOT/'chat-adapter/kb-memory.css').read_bytes()
patch('index.html','</head>','<link rel="stylesheet" href="qiban_gal.css">\n<link rel="stylesheet" href="qiban_kb_memory.css">\n</head>')
files['qiban_bridge.js']=(ROOT/'chat-adapter/bridge.js').read_bytes()
files['qiban_boot.js']="""try {await window.QibanNative.initialize(); await import('./src/js/main.js');}
catch(error) {document.body.textContent='通讯模块启动失败：'+error.message;if(window.QibanNative?.available)await window.QibanNative.call('pageError',{message:error.message});}
""".encode('utf-8')
files['src/js/qiban_native.js']=(ROOT/'chat-adapter/native.js').read_bytes()
for name,target in [('identity.js','qiban_identity.js'),('contact-repair.js','qiban_contact_repair.js'),('message-ops.js','qiban_message_ops.js'),('message-actions.js','qiban_messages.js'),('session-ops.js','qiban_session_ops.js'),('sessions.js','qiban_sessions.js'),('gal.js','qiban_gal.js'),('gal-state.js','qiban_gal_state.js'),('stickers-core.js','qiban_stickers_core.js'),('stickers.js','qiban_stickers.js'),('kb-memory-core.js','qiban_kb_memory_core.js'),('kb-memory.js','qiban_kb_memory.js'),('kv-cache.js','qiban_kv_cache.js'),('roundtable-pool.js','qiban_roundtable_pool.js'),('roundtable-ui.js','qiban_roundtable_ui.js'),('group-tts.js','qiban_group_tts.js'),('group-call.js','qiban_group_call.js')]:
    files['src/js/'+target]=(ROOT/'chat-adapter'/name).read_bytes()
files['qiban_ios.css']=(ROOT/'chat-adapter/ios.css').read_bytes()
files['LICENSE.txt']=files['LICENSE']
notice=f'''Fritia Online Chat / QingchenWait
Upstream: {UPSTREAM}
Pinned source tree: {REVISION}
License: GNU GPL version 3 (see LICENSE.txt)

Modified for private Qiban iOS interoperability: loopback static serving,
native persona/history exchange, device-only credentials, speech playback,
native file export, persistent storage and mobile shell adjustments.
Original runtime source is in source/upstream.zip. Modified browser source is
the site directory itself. Adapter sources and build recipe are in source/.
Character artwork and reference recordings retain their original rights.
This module is independent of the native renderer and does not relicense
third-party models or authorize redistribution of game resources.
'''
site={('site/'+name):data for name,data in files.items() if name in ['index.html','favicon.ico','manifest.webmanifest','LICENSE.txt'] or name.startswith('src/') or name.startswith('qiban_')}
for path in (ROOT/'web/stage2d').glob('*.mjs'):
    site['site/stage2d/'+path.name]=path.read_bytes()
    site['source/stage2d/'+path.name]=path.read_bytes()
site['site/UPSTREAM.txt']=notice.encode('utf-8')
site['source/upstream.zip']=archive.read_bytes()
site['source/build-chat-module.py']=Path(__file__).read_bytes()
for path in (ROOT/'chat-adapter').glob('*'):
    if path.is_file():site['source/adapters/'+path.name]=path.read_bytes()
site['source/README.txt']=notice.encode('utf-8')
manifest={'schema':'qiban-chat-module/1','revision':REVISION,'upstream':UPSTREAM,'license':'GPL-3.0','files':{name:hashlib.sha256(data).hexdigest() for name,data in site.items()}}
out=ROOT/'dist/Fritia-Chat-Mobile-v18.qchat'
out.parent.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_STORED) as z:
    def write(name,data):
        info=zipfile.ZipInfo(name,date_time=(2026,12,5,0,0,0));info.external_attr=0o100644<<16
        z.writestr(info,data)
    write('module.json',json.dumps(manifest,ensure_ascii=False,sort_keys=True).encode('utf-8'))
    for name,data in sorted(site.items()):write(name,data)
digest=hashlib.sha256(out.read_bytes()).hexdigest()
native=ROOT/'ios/Sources/ChatModuleLibrary.swift'
native.write_text(re.sub(r'static let packageSHA256 = "[^"]+"','static let packageSHA256 = "'+digest+'"',native.read_text(encoding='utf-8')),encoding='utf-8')
report={'file':str(out),'bytes':out.stat().st_size,'sha256':digest,'files':len(site)+1,'upstreamRevision':REVISION,'upstreamZipSHA256':hashlib.sha256(archive.read_bytes()).hexdigest(),'originalAssetsPubliclyUploaded':False,'licenseAndSourceIncluded':True}
(ROOT/'dist/Chat-Module-v18-manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=True))
