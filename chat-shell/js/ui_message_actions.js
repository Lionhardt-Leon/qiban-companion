/* Message action controller for copy, edit, speak, fork, continue & swipe regenerate (zero fetch/localStorage). */

import { dispatchAssistantActions, stripAssistantTags } from '../adapter/kv-cache.js';
import { getConversationMessages, loadAppStore, saveAppStore } from './storage.js';
import { setProOnceArmed } from './settings.js';
import { requestCharacterReply } from './chat_engine.js';
import { guardProSwitchOrRun } from './ui_pro_guard.js';
import { applySpeechRegex } from './regex_engine.js';
import { applyCharacterStickerReply } from './sticker_service.js';
import { extractActiveGalExpression } from './gal_service.js';
import { isSoulConversation, loadSoulPrefs } from './soul_store.js';
import { isStateCardEnabled, splitStateBlock } from './state_card.js';
import { splitRpgBlocks } from './rpg_state.js';
import { resolveRpgContext } from './rpg_store.js';
import { computeDiceFallbackPatch } from './rpg_dice.js';
import {
  commitRegenerateSwipe, deleteMessage, editMessageWithSwipe, forkConversationAt,
  prepareRegenerateSwipe, rollbackRegenerateSwipe
} from './message_actions.js';
import {
  beginReplyStreamingTts, cancelStreamingTts, feedStreamingTtsAccumulated,
  finishStreamingTts, interruptStreamingTts, speakMessageStreamingOrFallback
} from './tts_stream_service.js';

export function createMessageActionHandler({
  state, activeConv, convChar, onLiveDelta, onContinue, onOpenSettings, renderAll, showToast
}) {
  return async function handleMessageAction(action, mid) {
    const conv = activeConv(); if (!conv) return;
    const msg = getConversationMessages(state.store, conv.id).find(m => m.id === mid); if (!msg) return;
    if (action === 'copy') {
      try { await navigator.clipboard.writeText(msg.text || ''); showToast('已复制消息'); } catch { showToast('复制失败'); }
      return;
    }
    if (action === 'del') {
      if (!confirm('确定删除这条消息？')) return;
      state.store = saveAppStore(deleteMessage(state.store, conv.id, mid)); renderAll();
      return;
    }
    if (action === 'edit') {
      const edited = prompt('编辑消息内容', msg.text || ''); if (edited == null) return;
      try { state.store = saveAppStore(editMessageWithSwipe(state.store, conv.id, mid, edited)); renderAll(); } catch (e) { showToast(e.message); }
      return;
    }
    if (action === 'speak' || action.startsWith('speak:')) {
      const cleaned = applySpeechRegex(msg.text || '', { isAssistant: conv.mode === 'assistant' });
      if (!cleaned) return showToast('清洗后无可朗读正文');
      const toneRaw = action.startsWith('speak:') ? action.slice(6) : '';
      const emotionOverride = toneRaw && toneRaw !== 'auto' ? toneRaw : '';
      try {
        const res = await speakMessageStreamingOrFallback({
          msg, conv, character: convChar(conv), cleanedText: cleaned, emotionOverride
        });
        if (res?.empty) showToast('清洗后无可朗读台词');
        else if (res?.unavailable) showToast('朗读需在栖伴移动端容器中使用');
        else if (res?.skipped) showToast('语音朗读未开启，请在 App 设置中启用');
      } catch (e) { showToast(e?.message || '朗读失败'); }
      return;
    }
    if (conv.type !== 'private') return;
    if (action === 'fork') {
      try { state.store = saveAppStore(forkConversationAt(state.store, conv.id, mid)); showToast('已从此处开启新对话分支'); renderAll(); }
      catch (e) { showToast(e.message); }
      return;
    }
    if (action === 'continue') { await onContinue(mid); return; }
    if (action === 'regen' || action === 'pro-override') {
      if (state.busy) return showToast('请等待当前回复完成');
      const runRegen = async (proOnce = null) => {
        if (state.busy) return showToast('请等待当前回复完成');
        interruptStreamingTts('explicit_stop');
        let prep = null;
        let regenStreamId = '';
        try {
          const ch = convChar(conv), isAssist = conv.mode === 'assistant', isRpg = conv.mode === 'rpg', isComp = !isAssist && !isRpg;
          prep = prepareRegenerateSwipe(state.store, conv.id, mid, ch);
          const trimmed = { ...state.store, messages: { ...state.store.messages, [conv.id]: prep.plan.history } };
          state.store = saveAppStore(prep.nextStore); state.busy = true; state.abortCtrl = new AbortController(); renderAll();
          regenStreamId = beginReplyStreamingTts({ turnId: prep.typingId, conversation: conv, character: ch });
          const res = await requestCharacterReply({
            store: trimmed, conversation: conv, character: ch, userMessage: prep.plan.user, userText: prep.plan.user?.text || '',
            proOnce, signal: state.abortCtrl.signal,
            onDelta: d => {
              if (regenStreamId && d?.text) feedStreamingTtsAccumulated(regenStreamId, d.text);
              onLiveDelta(prep.typingId, d);
            }
          });
          const raw = String(res.text || '').trim();
          const afterAct = isComp ? stripAssistantTags(raw) : raw;
          const prefs = isSoulConversation(conv) ? loadSoulPrefs() : null;
          const cardOn = Boolean(prefs && isStateCardEnabled(conv, prefs));
          const stateRes = cardOn ? splitStateBlock(afterAct, prefs) : { text: afterAct, patch: null };
          const rpgCtx = isRpg ? resolveRpgContext(conv) : { campaign: null };
          const rpgRes = isRpg ? splitRpgBlocks(stateRes.text, rpgCtx.campaign?.fields || []) : { text: stateRes.text, patch: null };
          if (isRpg && prep.plan.user?.meta?.qibanRpgDice?.fallbackEnabled && prep.plan.user.meta.qibanRpgDice.fieldKey) {
            const df = (rpgCtx.campaign?.fields || []).find(f => f.key === prep.plan.user.meta.qibanRpgDice.fieldKey);
            if (df && !rpgRes.patch?.[df.key]) {
              const fb = computeDiceFallbackPatch({ field: df, tierId: prep.plan.user.meta.qibanRpgDice.tierId });
              if (fb) rpgRes.patch = { ...(rpgRes.patch || {}), ...fb };
            }
          }
          const galRes = extractActiveGalExpression(rpgRes.text, ch, { isAssistant: !isComp });
          const stkRes = applyCharacterStickerReply(galRes.text, ch, { isAssistant: !isComp });
          if (isComp) void dispatchAssistantActions({ text: raw, personaId: ch?.qibanId || ch?.id || '', characterName: ch?.name || '' });
          if (regenStreamId) {
            await finishStreamingTts(regenStreamId, {
              rawReply: raw, finalText: stkRes.text, message: { id: prep.typingId, text: stkRes.text }, conversation: conv, character: ch
            }).catch(() => {});
          }
          state.store = saveAppStore(commitRegenerateSwipe(loadAppStore(), conv.id, prep.typingId, {
            text: stkRes.text, reasoning: res.reasoning, model: res.model, proOverride: Boolean(res.proApplied),
            ...(cardOn ? { statePatch: stateRes.patch } : {}),
            ...(isRpg ? { rpgPatch: rpgRes.patch, rpgChoices: rpgRes.choices } : {}),
            ...(conv.qibanMemEpoch ? { memEpoch: conv.qibanMemEpoch } : {})
          }));
        } catch (e) {
          if (regenStreamId) void cancelStreamingTts(regenStreamId, e?.name === 'AbortError' ? 'stream_abort' : 'stream_error');
          if (prep) state.store = saveAppStore(rollbackRegenerateSwipe(loadAppStore(), conv.id, prep.typingId, prep.backupSwipes, prep.backupIndex, e?.name === 'AbortError' ? '已停止生成。' : `重生成失败：${e?.message || e}`));
          if (e?.name !== 'AbortError') showToast(e?.message || '重生成失败');
        } finally { setProOnceArmed(false); state.busy = false; state.abortCtrl = null; renderAll(); }
      };
      if (action === 'regen') { await runRegen(null); return; }
      guardProSwitchOrRun({
        conv, store: state.store, confirmLabel: '确定切 Pro 重生', showToast,
        onMissingConfig: () => onOpenSettings?.(),
        onProceed: () => runRegen(true)
      });
    }
  };
}
