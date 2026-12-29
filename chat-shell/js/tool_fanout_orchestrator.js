/* Dual-lane native rich-media tool fan-out orchestrator & frozen KV-Cache static protocol (zero DOM). */

import {
  isNativeToolProxyAvailable,
  isRichToolsEnabledForMode,
  loadToolConfig,
  toolFetch,
  toolSearch,
  toolWeather
} from './tool_proxy_client.js';
import {
  ASSISTANT_CORE_STATIC_PROTOCOL,
  buildAssistantCoreTools,
  isAssistantCoreToolsCapable,
  shouldEnableAssistantCoreTools
} from './assistant_tool_registry.js';

export {
  ASSISTANT_CORE_STATIC_PROTOCOL,
  buildAssistantCoreTools,
  isAssistantCoreToolsCapable,
  shouldEnableAssistantCoreTools
};

export const NATIVE_WEB_SEARCH_TOOL = 'qiban_web_search';
export const NATIVE_WEB_FETCH_TOOL = 'qiban_web_fetch';
export const NATIVE_WEATHER_TOOL = 'qiban_weather';

export const RICH_TOOLS_STATIC_PROTOCOL = Object.freeze(
  '【联网搜图与富媒体卡片规范】\n'
  + '1. 引用搜图结果严禁手写外部图片链接，只能用工具返回的短 ID 语法 [[IMG:img_1|可选图注]]；多角色或双图对比可连续写两个 [[IMG:...]] 自动横排。\n'
  + '2. 呈现多维对比、数值评分、趋势或可调参数测算时，优先输出 ```qiban-chart JSON（schema:"qiban-chart/1"，支持 radar/bar/line/pie/table、controls 滑块/分段/开关与纯数学 exprs，entities[].img 可直接填 img_1）。\n'
  + '3. 调用 qiban_weather 获取天气后，将返回的 qiban-widget/1 JSON 原样放入 ```qiban-widget 代码块输出，再附简短口语点评。'
);

const WEB_SEARCH_DEF = Object.freeze({
  type: 'function',
  function: Object.freeze({
    name: NATIVE_WEB_SEARCH_TOOL,
    description: '联网检索实时网页资讯与配图（并发双泳道），返回带编号来源摘要 [1][2] 与候选图片短 ID（img_1…）。需要查资料、角色图、最新数据或对比信息时调用。',
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze({
        query: Object.freeze({ type: 'string', description: '单条检索词（与 queries 二选一）' }),
        queries: Object.freeze({
          type: 'array',
          items: Object.freeze({ type: 'string' }),
          description: '最多 4 条并发扇出检索词'
        }),
        needImages: Object.freeze({ type: 'boolean', description: '是否同时并发搜图（默认 true）' }),
        imageQuery: Object.freeze({ type: 'string', description: '可选独立搜图关键词' }),
        count: Object.freeze({ type: 'integer', description: '每条查询返回条数（默认 6，最多 12）' })
      }),
      additionalProperties: false
    })
  })
});

const WEB_FETCH_DEF = Object.freeze({
  type: 'function',
  function: Object.freeze({
    name: NATIVE_WEB_FETCH_TOOL,
    description: '最多 5 路并发抓取高权威网页正文为精简 Markdown，用于深读搜索结果中的具体网页。',
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze({
        urls: Object.freeze({
          type: 'array',
          items: Object.freeze({ type: 'string' }),
          description: '1 至 5 个公网 http(s) 网页链接'
        }),
        maxChars: Object.freeze({ type: 'integer', description: '单页最大字符数（默认 6000，上限 16000）' })
      }),
      required: Object.freeze(['urls']),
      additionalProperties: false
    })
  })
});

const WEATHER_DEF = Object.freeze({
  type: 'function',
  function: Object.freeze({
    name: NATIVE_WEATHER_TOOL,
    description: '查询指定城市或当前位置的实时天气、24小时逐时与未来多日预报，直接返回归一化 qiban-widget/1 JSON。',
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze({
        city: Object.freeze({ type: 'string', description: '城市名称，如「上海」「东京」' }),
        days: Object.freeze({ type: 'integer', description: '预报天数（1-14，默认 7）' }),
        useDeviceLocation: Object.freeze({ type: 'boolean', description: '未指定城市时尝试读取已授权设备位置' })
      }),
      additionalProperties: false
    })
  })
});

export function shouldEnableRichTools({
  conversation = null,
  storage = globalThis.localStorage,
  nativeAvailable = null
} = {}) {
  if (!conversation || conversation.type === 'group') return false;
  const mode = conversation.mode === 'assistant' ? 'assistant' : (conversation.mode === 'rpg' ? 'rpg' : 'companion');
  if (mode === 'rpg') return false;
  const hasNative = nativeAvailable === null ? isNativeToolProxyAvailable() : Boolean(nativeAvailable);
  if (!hasNative) return false;
  return isRichToolsEnabledForMode(mode, storage);
}

const IMG_FILLER_RE = /(?:请帮我|帮我|帮忙|请问|查一下|搜一下|找一下|给我看看|看看|介绍一下|详细说说|强度|测评|评测|配队|攻略|养成|培养|技能|机制|解析|分析|怎么样|值得抽吗|值不值得|最新|推荐|对比|区别|怎么打|如何|是什么|有哪些|顺便|附带|顺手|的)/g;
const IMG_HAS_MEDIA_CUE_RE = /(?:立绘|图鉴|原画|壁纸|封面|照片|图片|实拍|截图|海报|头像|设定图|皮肤|地图|天气)/;
const IMG_CHAR_CUE_RE = /(?:角色|人物|立绘|干员|队员|英雄|皮肤|时装|攻略|配队|强度|技能|图鉴|wiki|百科|尘白|原神|星铁|鸣潮|明日方舟|崩坏|绝区零|碧蓝|少女前线|重返未来|恋与|战双|无限暖暖|黑神话)/i;

export function distillImageQuery(rawQuery = '') {
  const raw = String(rawQuery || '').trim();
  if (!raw) return '';
  if (IMG_HAS_MEDIA_CUE_RE.test(raw) && raw.length <= 36) return raw;
  const cleaned = raw
    .replace(IMG_FILLER_RE, ' ')
    .replace(/[，。？！、；：""''（）()【】[\]《》<>·—…]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const core = (cleaned || raw).slice(0, 24).trim();
  if (!core) return raw.slice(0, 28);
  if (IMG_HAS_MEDIA_CUE_RE.test(core)) return core;
  if (IMG_CHAR_CUE_RE.test(raw)) return `${core} 立绘 图鉴`.slice(0, 36).trim();
  return core.length <= 18 ? `${core} 立绘` : core;
}

function collectUniqueImages(lists = [], maxCount = 8) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const img of Array.isArray(list) ? list : []) {
      const id = String(img?.id || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(img);
      if (out.length >= maxCount) return out;
    }
  }
  return out;
}

function formatSearchOutput(textRes, imgRes) {
  const results = Array.isArray(textRes?.results) ? textRes.results : [];
  const uniqueImages = collectUniqueImages([imgRes?.images, textRes?.images], 10);
  const providers = Array.isArray(imgRes?.meta?.imageProviders) ? imgRes.meta.imageProviders : [];

  const sources = [];
  const lines = [];
  if (results.length) {
    lines.push('【网页检索来源】');
    results.slice(0, 10).forEach((item, idx) => {
      const title = String(item.title || item.url || '').slice(0, 120);
      const site = String(item.siteName || '').slice(0, 40);
      const url = String(item.url || '').trim();
      const summary = String(item.summary || '').slice(0, 260);
      sources.push({ title, url, siteName: site });
      lines.push(`[${idx + 1}] ${title}${site ? ` (${site})` : ''} - ${url}`);
      if (summary) lines.push(`    ${summary}`);
    });
  } else {
    lines.push('【网页检索来源】暂无命中网页结果。');
  }

  if (uniqueImages.length) {
    lines.push('');
    const provTag = providers.length ? ` · 命中图源：${providers.join(' / ')}` : '';
    lines.push(`【候选图片短 ID（共 ${uniqueImages.length} 张${provTag}；请用 [[IMG:id|图注]]、media-list 或图表 heroImg/entities[].img 直接展示）】`);
    for (const img of uniqueImages) {
      const dims = img.width > 0 && img.height > 0 ? ` (${img.width}x${img.height})` : '';
      const label = String(img.title || '相关图片').slice(0, 80);
      lines.push(`[${img.id}] ${label}${dims}`);
    }
  }
  return { text: lines.join('\n'), sources };
}

export async function runNativeWebSearch(
  args = {},
  { sessionId = '', fetchImpl = globalThis.fetch, signal = null, storage = globalThis.localStorage } = {}
) {
  const rawQueries = Array.isArray(args.queries)
    ? args.queries.map(q => String(q || '').trim()).filter(Boolean).slice(0, 4)
    : [];
  const single = String(args.query || '').trim();
  const queries = rawQueries.length ? rawQueries : (single ? [single] : []);
  if (!queries.length) {
    return { text: '缺少检索关键词 query / queries。', isError: true, sources: [] };
  }
  const count = Math.max(1, Math.min(12, Number(args.count) || 6));
  const wantImages = args.needImages !== false;
  const imgQuery = String(args.imageQuery || '').trim() || distillImageQuery(queries[0] || '');
  const overseas = loadToolConfig(storage).overseasSearch === true;

  const textTask = toolSearch(
    { mode: 'text', queries, count, lane: 'lane_b', sessionId, overseas, maxConcurrency: Math.min(4, queries.length) },
    { fetchImpl, signal, storage }
  ).catch(err => ({ ok: false, results: [], images: [], error: err?.message || '文本搜索失败' }));

  const imgTask = wantImages && imgQuery
    ? toolSearch(
        { mode: 'text_to_image', queries: [imgQuery], count: Math.min(8, count), lane: 'lane_b', sessionId, overseas, maxConcurrency: 2 },
        { fetchImpl, signal, storage }
      ).catch(() => ({ ok: false, results: [], images: [] }))
    : Promise.resolve({ ok: true, results: [], images: [] });

  const [textRes, imgRes] = await Promise.all([textTask, imgTask]);
  if (textRes?.ok === false && (!imgRes?.images || !imgRes.images.length)) {
    return { text: `联网搜索失败：${textRes.error || '上游无响应'}`, isError: true, sources: [] };
  }
  const formatted = formatSearchOutput(textRes, imgRes);
  return { text: formatted.text, isError: false, sources: formatted.sources };
}

export async function runNativeWebFetch(args = {}, { sessionId = '', fetchImpl = globalThis.fetch, signal = null } = {}) {
  const urls = Array.isArray(args.urls)
    ? args.urls.map(u => String(u || '').trim()).filter(Boolean).slice(0, 5)
    : (args.url ? [String(args.url).trim()] : []);
  if (!urls.length) {
    return { text: '缺少待抓取的 urls 列表。', isError: true, sources: [] };
  }
  const maxChars = Math.max(500, Math.min(16_000, Number(args.maxChars) || 6000));
  const res = await toolFetch({ urls, maxChars, lane: 'lane_b', sessionId, maxConcurrency: 5 }, { fetchImpl, signal });
  const items = Array.isArray(res.items) ? res.items : [];
  const sources = [];
  const blocks = [];
  const imgLists = [res.images];
  items.forEach((it, idx) => {
    if (it.ok) {
      sources.push({ title: it.title || it.url, url: it.url, siteName: it.siteName || '' });
      if (Array.isArray(it.images) && it.images.length) imgLists.push(it.images);
      blocks.push(`### [${idx + 1}] ${it.title || it.url}${it.siteName ? ` (${it.siteName})` : ''}\nURL: ${it.url}\n${it.markdown || ''}`);
    } else {
      blocks.push(`### [${idx + 1}] 抓取跳过：${it.url}（${it.blocked ? '安全拦截' : (it.error || '失败')}）`);
    }
  });
  const uniqueImages = collectUniqueImages(imgLists, 8);
  if (uniqueImages.length) {
    const imgLines = ['【网页提取的候选图片短 ID（严禁手写外部图链，用 [[IMG:id|图注]] 贴图）】'];
    for (const img of uniqueImages) {
      const label = String(img.title || '网页配图').slice(0, 80);
      imgLines.push(`[${img.id}] ${label}`);
    }
    blocks.push(imgLines.join('\n'));
  }
  return { text: blocks.join('\n\n') || '未获取到网页正文。', isError: !sources.length, sources, images: uniqueImages };
}

export async function runNativeWeather(args = {}, { fetchImpl = globalThis.fetch, signal = null } = {}) {
  const city = String(args.city || '').trim();
  const days = Math.max(1, Math.min(14, Number(args.days) || 7));
  const useDeviceLocation = args.useDeviceLocation === true || !city;
  const widget = await toolWeather({ city, days, useDeviceLocation }, { fetchImpl, signal });
  const widgetJson = JSON.stringify(widget);
  const text = `以下为标准天气卡片数据，请务必在最终回复中原样放入 \`\`\`qiban-widget 代码块输出，再附 1–2 句贴心建议：\n\`\`\`qiban-widget\n${widgetJson}\n\`\`\``;
  return { text, isError: false, sources: [] };
}

export function buildNativeRichTools({
  conversation = null,
  storage = globalThis.localStorage,
  fetchImpl = globalThis.fetch,
  nativeAvailable = null
} = {}) {
  if (!shouldEnableRichTools({ conversation, storage, nativeAvailable })) return [];
  const sessionId = String(conversation?.qibanSessionId || conversation?.id || '');
  return [
    Object.freeze({
      name: NATIVE_WEB_SEARCH_TOOL,
      serverName: '原生搜图',
      toolName: NATIVE_WEB_SEARCH_TOOL,
      allowAssistant: true,
      maxSteps: 4,
      definition: WEB_SEARCH_DEF,
      handler: (args, ctx) => runNativeWebSearch(args, { sessionId, fetchImpl, signal: ctx?.signal, storage })
    }),
    Object.freeze({
      name: NATIVE_WEB_FETCH_TOOL,
      serverName: '原生抓取',
      toolName: NATIVE_WEB_FETCH_TOOL,
      allowAssistant: true,
      maxSteps: 4,
      definition: WEB_FETCH_DEF,
      handler: (args, ctx) => runNativeWebFetch(args, { sessionId, fetchImpl, signal: ctx?.signal })
    }),
    Object.freeze({
      name: NATIVE_WEATHER_TOOL,
      serverName: '原生天气',
      toolName: NATIVE_WEATHER_TOOL,
      allowAssistant: true,
      maxSteps: 4,
      definition: WEATHER_DEF,
      handler: (args, ctx) => runNativeWeather(args, { fetchImpl, signal: ctx?.signal })
    })
  ];
}
