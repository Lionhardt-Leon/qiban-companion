/* Native Kelivo-themed Group Multi-Voice TTS modal (drives adapter/group-tts.js via group_call_service.js). */

import { escapeHtml } from './markdown.js';
import {
  getGroupCallState, getGroupTtsEngine, loadGroupTtsConfig, matchLocalVoiceForCharacter,
  resumeAudioGesture, saveGroupTtsConfig, syncAudioRoute
} from './group_call_service.js';

export async function openGroupTtsModal(modal, { getStore, getActiveConv, showToast } = {}) {
  if (!modal) return;
  const engine = getGroupTtsEngine();
  await engine.refreshNativeVoices();
  const cfg = loadGroupTtsConfig();
  const store = getStore?.(), conv = getActiveConv?.();
  const members = conv?.type === 'group' ? (conv.memberIds || []).map(id => (store?.characters || []).find(c => c.id === id)).filter(Boolean) : [];
  const info = engine.nativeVoices || { voices: [], fastVoices: [] };
  const localVoices = [...(info.voices || []), ...(info.fastVoices || [])];

  modal.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="群聊多音色 TTS 设置">
    <div class="sheet-head"><h2>🔊 群聊多音色并发 TTS</h2><button type="button" class="btn" data-close>关闭</button></div>
    <div class="sheet-body">
      <section class="card-section">
        <h3>播放与空间混音（fritia_qiban_group_tts_v1）</h3>
        <div class="group-num-row">
          <label class="field-label">播放模式<select id="gt-mode">
            <option value="pipeline" ${cfg.playbackMode === 'pipeline' ? 'selected' : ''}>并发预合成·无缝轮播</option>
            <option value="simultaneous" ${cfg.playbackMode === 'simultaneous' ? 'selected' : ''}>多轨同时发声</option>
          </select></label>
          <label class="field-label">并发合成数（1–4）<input id="gt-conc" type="number" min="1" max="4" value="${cfg.maxConcurrentSynth}"></label>
          <label class="field-label">接话轻叠 ms<input id="gt-ov" type="number" min="0" max="500" step="20" value="${cfg.overlapMs}"></label>
        </div>
        <label class="row-inline" style="font-size:13px"><input id="gt-bt" type="checkbox" ${cfg.audioOutputMode !== 'speaker' ? 'checked' : ''}> 🎧 仅耳机/蓝牙播放（防外放）</label>
        <label class="row-inline" style="font-size:13px"><input id="gt-stereo" type="checkbox" ${cfg.spatialStereo ? 'checked' : ''}> 开启空间立体声定位</label>
      </section>
      ${members.length ? `<section class="card-section"><h3>角色音色绑定（本机离线 ${localVoices.length} 个）</h3>
        ${members.map((m, i) => {
          const cur = cfg.characterVoices?.[m.id] || { source: 'auto', voiceId: '' };
          const auto = matchLocalVoiceForCharacter(m, localVoices, i);
          return `<div class="provider-item"><strong style="font-size:13px">${escapeHtml(m.name)}</strong><div class="row-inline">
            <select data-gt-src="${escapeHtml(m.id)}">
              <option value="auto" ${cur.source === 'auto' ? 'selected' : ''}>自动优先本地</option>
              <option value="native" ${cur.source === 'native' ? 'selected' : ''}>本地/App 语音</option>
              <option value="cloud" ${cur.source === 'cloud' ? 'selected' : ''}>云端 TTS 池</option>
              <option value="webspeech" ${cur.source === 'webspeech' ? 'selected' : ''}>系统分音高</option>
            </select>
            ${localVoices.length
              ? `<select data-gt-vid="${escapeHtml(m.id)}"><option value="">自动${auto ? `（${escapeHtml(auto.title)}）` : ''}</option>${localVoices.map(v => `<option value="${escapeHtml(v.id)}" ${cur.voiceId === v.id ? 'selected' : ''}>${escapeHtml(v.title)}</option>`).join('')}</select>`
              : `<input type="text" data-gt-vid="${escapeHtml(m.id)}" value="${escapeHtml(cur.voiceId || '')}" placeholder="音色ID" style="width:110px">`}
          </div></div>`;
        }).join('')}</section>` : ''}
      <section class="card-section">
        <h3>扩展云端并发 TTS 池（选填）</h3>
        <textarea id="gt-eps" rows="2" class="pool-textarea" placeholder="https://.../audio/speech | sk-key | tts-1 | nova | openai"></textarea>
      </section>
      <div class="row-inline">
        ${members.length ? '<button type="button" class="btn" id="gt-test">🎵 并发试听</button>' : ''}
        <button type="button" class="btn btn-primary" id="gt-save">保存音色设置</button>
      </div>
    </div>
  </div>`;

  const q = sel => modal.querySelector(sel);
  q('#gt-eps').value = cfg.extraTtsEndpointsText || '';
  const collectSave = () => {
    const nextVoices = { ...(cfg.characterVoices || {}) };
    modal.querySelectorAll('[data-gt-src]').forEach(sel => {
      const cid = sel.dataset.gtSrc;
      const esc = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(cid) : cid;
      const vid = modal.querySelector(`[data-gt-vid="${esc}"]`)?.value?.trim() || '';
      const mem = members.find(m => m.id === cid);
      nextVoices[cid] = { ...(nextVoices[cid] || {}), source: sel.value, voiceId: vid, name: mem?.name || '' };
    });
    return saveGroupTtsConfig({
      playbackMode: q('#gt-mode').value,
      audioOutputMode: q('#gt-bt').checked ? 'bluetooth-only' : 'speaker',
      maxConcurrentSynth: Number(q('#gt-conc').value) || 3,
      overlapMs: Number(q('#gt-ov').value) || 0,
      spatialStereo: q('#gt-stereo').checked,
      extraTtsEndpointsText: q('#gt-eps').value || '',
      characterVoices: nextVoices
    });
  };
  q('[data-close]').onclick = () => { modal.hidden = true; };
  modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
  if (q('#gt-test')) q('#gt-test').onclick = async () => {
    resumeAudioGesture();
    collectSave();
    await syncAudioRoute(true);
    engine.stopAll();
    members.slice(0, 3).forEach((m, i) => engine.enqueueSpeech({ id: `test_${m.id}_${Date.now()}`, character: m, speakerIndex: i, totalSpeakers: Math.min(3, members.length), text: `你好，我是${m.name}，正在测试群聊多音色。` }));
    showToast?.(`已触发 ${Math.min(3, members.length)} 位角色并发试听`);
  };
  q('#gt-save').onclick = () => { collectSave(); void syncAudioRoute(getGroupCallState().active); modal.hidden = true; showToast?.('群多音色设置已保存'); };
  modal.hidden = false;
}
