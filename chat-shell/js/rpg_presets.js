/* 4 built-in customizable RPG campaign presets & difficulty/summary tables (zero DOM). */

export const RPG_FIELD_TYPES = Object.freeze(['bar', 'counter', 'tags', 'text', 'list']);
export const RPG_PERSPECTIVES = Object.freeze(['duo', 'world']);
export const RPG_THRESHOLD_OPS = Object.freeze(['>=', '<=', '>', '<', '==', 'has']);
export const RPG_SKINS = Object.freeze({
  ink: { id: 'ink', label: '水墨描金', desc: '仙侠 / 古风卷轴' },
  tactical: { id: 'tactical', label: '冷光战术', desc: 'JRPG / 奇幻面板' },
  velvet: { id: 'velvet', label: '暗夜丝绒', desc: '亲密 / 慢热养成' },
  wasteland: { id: 'wasteland', label: '废土荧光', desc: '末日 / 赛博终端' }
});

export const RPG_DIFFICULTY_WORLD = Object.freeze({
  relaxed: { id: 'relaxed', label: '悠闲', rule: '世界环境宽容，资源易得，危机有充分缓冲，优先保障沉浸体验与剧情推进。' },
  standard: { id: 'standard', label: '标准', rule: '世界遵循合理因果，收益与风险平衡，莽撞行动会付出相应代价，筹划得当可破局。' },
  hardcore: { id: 'hardcore', label: '硬核', rule: '资源紧缺、强敌压迫、环境严酷；失误会引发真实伤痛与连带后果，禁止天降机械降神。' },
  nightmare: { id: 'nightmare', label: '修罗', rule: '极高生存压迫与冷酷因果；每一步抉择皆牵动生死存亡，胜利必须凭智慧、代价与筹谋换取。' }
});

export const RPG_DIFFICULTY_PACING = Object.freeze({
  smooth: { id: 'smooth', label: '顺畅', rule: '关系与剧情反馈积极，关键线索与好感推进明快，不刻意拖延。' },
  slowburn: { id: 'slowburn', label: '拉扯慢热', rule: '情感与信任需循序渐进，保留试探、克制与细腻拉扯，不廉价倒贴或草率定情。' },
  high_resistance: { id: 'high_resistance', label: '高阻力', rule: '人物立场分明、防备心强或局势错综复杂，必须以真实行动与博弈逐步打破壁垒。' }
});

export const DEFAULT_RPG_SUMMARY_TEMPLATE = `你是客观精准的 RPG 跑团与剧本纪实归档员。请将给定剧情记录压缩为结构化中文归档摘要（1000 字以内），严格按以下 4 块输出，忠实保留一切事实、物品、数值变动、关键台词与细腻互动，严禁淡化省略或编造：
[硬事实与位置] 时间/天数、当前地点、在场人物、已触发事件与客观状态。
[数值与物品变动] 各项数值/境界/状态词条变化、获得或消耗的道具、金钱与任务进度。
[关键对话、关系动态与场景细节] 角色原话要点、情感与权力拉扯、亲密或高张力场景的关键细节与约定。
[未结悬念] 尚未解决的危机、伏笔、NPC 动向与下一步目标。
只输出上述结构化归档正文，不要寒暄或解释。`;

const mkBar = (key, label, value, max, color, lowThreshold, lowRule, highThreshold, highRule, aliases = []) => ({
  id: `fld_${key}`, key, label, aliases, type: 'bar', value, min: 0, max, color,
  ...(lowThreshold != null ? { lowThreshold, lowRule: lowRule || '' } : {}),
  ...(highThreshold != null ? { highThreshold, highRule: highRule || '' } : {})
});
const mkCounter = (key, label, value, unit = '', aliases = []) => ({ id: `fld_${key}`, key, label, aliases, type: 'counter', value, min: -999999, max: 999999, unit });
const mkTags = (key, label, value = [], aliases = []) => ({ id: `fld_${key}`, key, label, aliases, type: 'tags', value });
const mkText = (key, label, value = '', aliases = []) => ({ id: `fld_${key}`, key, label, aliases, type: 'text', value });
const mkList = (key, label, value = [], aliases = []) => ({ id: `fld_${key}`, key, label, aliases, type: 'list', value });

export const RPG_PRESETS = Object.freeze([
  {
    id: 'xianxia', name: '仙侠修真', subtitle: '宗门问道 · 灵脉争锋 · 心魔渡劫', perspective: 'world', skin: 'ink', choicesEnabled: true,
    worldSetting: '沧澜九州，灵气潮汐将至。大宗门盘踞洞天福地，散修与魔道暗流涌动。修行讲究灵根、功法、丹药与心境，境界跌宕皆有天道因果。',
    opening: '青云山外雾岚初散，你握着半枚残缺玉简站在山门石阶前。晨钟三响，远峰剑气破云，新的一甲子收徒大典即将开启。',
    difficulty: { world: 'standard', pacing: 'slowburn' },
    fields: [
      mkBar('hp', '气血', 100, 100, 'rose', 25, '气血亏虚，动作迟滞且伤势外显', null, '', ['生命']),
      mkBar('qi', '灵力', 80, 100, 'sky', 20, '灵力枯竭，难以催动高阶法诀', null, '', ['真元']),
      mkBar('demon', '心魔', 10, 100, 'violet', null, '', 70, '心神躁动，幻听渐起，易生执念与失控', ['魔念']),
      mkCounter('stones', '灵石', 30, '枚', ['下品灵石']),
      mkTags('status', '状态词条', ['初入仙途'], ['词条', '状态']),
      mkText('clock', '时辰', '初日 · 卯时', ['时间', '天数']),
      mkText('location', '位置', '青云山门石阶', ['地点', '场景']),
      mkList('inventory', '行囊', ['残缺玉简', '粗制回气丹×2'], ['背包', '物品']),
      mkList('quests', '活跃任务', ['通过山门问心阶'], ['任务'])
    ],
    kbEntries: [
      { id: 'kb_xx_realm', title: '九州境界体系', activation: 'static', weight: 90, keywords: ['境界', '炼气', '筑基', '金丹'], content: '修行分炼气、筑基、金丹、元婴、化神五境，每境分初、中、后、圆满四层；跨大境需过心魔问心劫。', enabled: true },
      { id: 'kb_xx_demon', title: '心魔侵蚀异象', activation: 'threshold', weight: 95, keywords: ['心魔'], threshold: { fieldKey: 'demon', op: '>=', value: 70 }, content: '当心魔达到 70 以上，周身寒意翻涌，识海低语不断，道心稍有松动便会被执念反噬。', enabled: true }
    ]
  },
  {
    id: 'fantasy', name: '奇幻冒险', subtitle: '剑与魔法 · 公会委托 · 遗迹探索', perspective: 'world', skin: 'tactical', choicesEnabled: true,
    worldSetting: '艾尔登海湾北岸的自由港「霜帆城」毗邻失落星塔遗迹。冒险者公会、炼金学派与贵族议会相互掣肘，古魔导器与秘境怪物潜伏城外。',
    opening: '雨点敲打着霜帆城冒险者酒馆的彩绘玻璃。壁炉火光摇曳，委托板上刚钉上一份火漆未干的羊皮卷——「星塔东翼异响，急寻小队探查」。',
    difficulty: { world: 'standard', pacing: 'smooth' },
    fields: [
      mkBar('hp', '生命', 100, 100, 'emerald', 30, '负伤流血，需及时包扎或治疗', null, '', ['HP']),
      mkBar('mp', '魔力', 60, 100, 'indigo', 15, '魔力见底，施法易反噬', null, '', ['MP']),
      mkBar('sanity', '理智', 90, 100, 'amber', 30, '感官扭曲，容易受古神低语干扰', null, '', ['SAN']),
      mkCounter('gold', '金币', 50, 'G', ['钱币']),
      mkTags('status', '状态词条', ['旅途初启'], ['词条', '状态']),
      mkText('clock', '时辰', '第1日 · 暮雨', ['时间']),
      mkText('location', '位置', '霜帆城酒馆', ['地点', '场景']),
      mkList('inventory', '行囊', ['短剑', '火把×2', '公会徽章'], ['背包', '物品']),
      mkList('quests', '活跃任务', ['查看星塔东翼委托'], ['任务'])
    ],
    kbEntries: [
      { id: 'kb_fa_tower', title: '失落星塔传闻', activation: 'keyword', weight: 80, keywords: ['星塔', '遗迹', '魔导'], content: '星塔是百年前坠落的浮空观星台，内藏古代魔导核心，但每逢雨夜便会传出金属共鸣声。', enabled: true }
    ]
  },
  {
    id: 'intimate_sim', name: '亲密养成', subtitle: '双人羁绊 · 情绪拉扯 · 慢热沉浸', perspective: 'duo', skin: 'velvet', choicesEnabled: true,
    worldSetting: '私密而具象的现代都市或架空同居舞台。日常起居、暗流涌动的试探与高张力的近距离相处交织，每次选择都在细微处改变彼此距离。',
    opening: '夜色漫过落地窗，室内只留一盏暖黄落地灯。雨声隔绝了外界喧嚣，空气里飘着淡淡茶香与未说出口的默契。',
    difficulty: { world: 'relaxed', pacing: 'slowburn' },
    fields: [
      mkBar('affection', '好感', 45, 100, 'pink', null, '', 80, '眼底藏不住纵容与偏爱，主动缩短距离', ['好感度']),
      mkBar('pulse', '悸动', 20, 100, 'rose', null, '', 75, '呼吸与体温明显升高，语调放软微颤，进入细腻近景慢镜头', ['心动', '张力']),
      mkBar('stamina', '体力', 100, 100, 'teal', 25, '倦意上涌，动作慵懒无力', null, '', ['精力']),
      mkCounter('days', '共处天数', 1, '天', ['天数']),
      mkTags('status', '状态词条', ['微雨夜'], ['词条', '情绪']),
      mkText('clock', '时辰', '第1日 · 21:30', ['时间']),
      mkText('location', '场景', '客厅落地窗旁', ['地点', '位置']),
      mkText('outfit', '穿着', '宽松居家针织衫', ['衣着', '服饰']),
      mkList('promises', '约定与记事', ['今晚一起看完雨夜电影'], ['任务', '记事'])
    ],
    lensSlot: {
      enabled: false,
      content: '近景慢镜头模式：放慢时间流速，聚焦呼吸起伏、指尖触感、眼神躲闪、衣料摩擦与微妙心理拉扯，禁止跳过过程或急于收束。',
      autoTriggerField: 'pulse', autoTriggerOp: '>=', autoTriggerValue: 75
    },
    kbEntries: [
      { id: 'kb_in_tension', title: '高张力微表情与呼吸描写', activation: 'threshold', weight: 90, keywords: ['悸动'], threshold: { fieldKey: 'pulse', op: '>=', value: 75 }, content: '悸动高涨时，着重刻画呼吸节奏、耳尖泛红、声线压低、肢体微妙停顿与克制后的失守。', enabled: true }
    ]
  },
  {
    id: 'apocalypse', name: '末日求生', subtitle: '废土拾荒 · 稀缺博弈 · 避难所存亡', perspective: 'world', skin: 'wasteland', choicesEnabled: true,
    worldSetting: '灰雾孢子席卷全球后的第七年。旧城市化作断壁残垣，幸存者依托地下庇护所与补给站苟活，物资、信任与感染风险时刻考验人性。',
    opening: '应急灯滋滋闪烁，防毒面具滤芯只剩最后三小时寿命。无线电里断断续续传来北站医院的求救信标，而你的背包里只剩半壶净水。',
    difficulty: { world: 'hardcore', pacing: 'high_resistance' },
    fields: [
      mkBar('hp', '生命', 90, 100, 'emerald', 30, '重伤虚弱，每一步都伴随剧痛与失血', null, '', ['伤势']),
      mkBar('hunger', '饱食', 65, 100, 'amber', 25, '饥渴难耐，注意力涣散', null, '', ['体力', '水分']),
      mkBar('infection', '感染风险', 15, 100, 'rose', null, '', 70, '喉间发痒、视野泛灰，必须立即寻找抑菌剂', ['感染']),
      mkCounter('supplies', '物资点', 12, '点', ['弹药']),
      mkTags('status', '状态词条', ['滤芯告急'], ['词条', '状态']),
      mkText('clock', '时辰', '第1日 · 灰雾黄昏', ['时间', '天数']),
      mkText('location', '避难所', '地铁三号线检修室', ['地点', '位置']),
      mkList('inventory', '行囊', ['半壶净水', '撬棍', '旧无线电'], ['背包', '物品']),
      mkList('quests', '生存目标', ['获取新滤芯或探查北站医院'], ['任务'])
    ],
    kbEntries: [
      { id: 'kb_ap_spore', title: '灰雾孢子警报', activation: 'threshold', weight: 95, keywords: ['感染', '孢子'], threshold: { fieldKey: 'infection', op: '>=', value: 70 }, content: '感染风险超过 70 时，肺部灼痛与寒颤交替发作，若不尽快注射抑菌剂或撤离孢子区，将陷入昏迷。', enabled: true }
    ]
  }
]);
