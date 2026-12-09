import { describe, expect, it } from 'vitest';

import {
  DIRECTION_MARKER,
  initiativeHint,
  replyLengthHint,
  buildChatRequest,
  buildSystemPrompt,
  clampTemperature,
  normalizeForAnthropic,
  normalizeForOpenAI,
  trimHistory,
} from './prompt';
import type { Agent } from './types';

const agent: Agent = {
  id: 'agent_1',
  name: '糖精',
  gender: 'female',
  tagline: '甜得发苦的深夜网友',
  persona: '你在便利店上夜班。你说话懒散，用短句。',
  greeting: '哟，又是你。',
  temperature: 0.9,
  defaultMode: 'auto',
  createdAt: 0,
  updatedAt: 0,
};

describe('buildSystemPrompt + 提示词配置', () => {
  const config = (patch: Partial<import('./prompt-config').PromptConfig> = {}) => ({
    globalPrefix: '',
    globalSuffix: '',
    voiceRules: '',
    sections: {
      identity: true,
      persona: true,
      voiceRules: true,
      safety: true,
      details: true,
      voiceExample: true,
      boundaries: true,
      examples: true,
      memories: true,
      length: true,
      initiative: true,
      greeting: true,
      direction: true,
      format: true,
    },
    ...patch,
  });

  it('全局前缀拼在最前，后缀拼在最后', () => {
    const prompt = buildSystemPrompt(agent, {
      config: config({
        globalPrefix: '【世界观】这是一座海边小城。',
        globalSuffix: '【约定】不要提这些设定。',
      }),
    });
    expect(prompt.startsWith('【世界观】')).toBe(true);
    expect(prompt.endsWith('【约定】不要提这些设定。')).toBe(true);
  });

  it('关掉的段落不再出现', () => {
    const base = { ...config() };
    base.sections.safety = false;
    base.sections.initiative = false;
    const prompt = buildSystemPrompt(agent, { config: base });
    expect(prompt).not.toContain('# 边界');
    expect(prompt).not.toContain('# 主动性');
    expect(prompt).toContain('# 人设');
  });

  it('自定义说话方式覆盖内置四条', () => {
    const prompt = buildSystemPrompt(agent, {
      config: config({ voiceRules: '每次只回一句\n不用括号写动作' }),
    });
    expect(prompt).toContain('# 说话方式');
    expect(prompt).toContain('- 每次只回一句');
    expect(prompt).toContain('- 不用括号写动作');
    expect(prompt).not.toContain('不要使用 Markdown 标题');
  });

  it('说话方式留空时回退到内置', () => {
    const prompt = buildSystemPrompt(agent, { config: config() });
    expect(prompt).toContain('不要使用 Markdown 标题');
  });

  it('关掉导演指令后，辅助模式也不再注入导演备注', () => {
    const base = { ...config() };
    base.sections.direction = false;
    const prompt = buildSystemPrompt(agent, {
      mode: 'assisted',
      config: base,
    });
    expect(prompt).not.toContain('# 导演备注');
    expect(prompt).not.toContain(DIRECTION_MARKER);
  });

  it('不传配置时与旧行为完全一致', () => {
    const legacy = buildSystemPrompt(agent, { mode: 'auto' });
    const withDefaults = buildSystemPrompt(agent, { mode: 'auto', config: config() });
    expect(withDefaults).toBe(legacy);
  });
});

describe('buildSystemPrompt', () => {
  it('包含名字、性别与人设', () => {
    const prompt = buildSystemPrompt(agent);
    expect(prompt).toContain('糖精');
    expect(prompt).toContain('女性');
    expect(prompt).toContain('便利店上夜班');
  });

  it('自动模式不注入导演备注', () => {
    const prompt = buildSystemPrompt(agent, { mode: 'auto' });
    expect(prompt).not.toContain('# 导演备注');
    expect(prompt).not.toContain(DIRECTION_MARKER);
  });

  it('辅助模式只写静态导演备注，方向不进入 system prompt', () => {
    const prompt = buildSystemPrompt(agent, { mode: 'assisted' });
    expect(prompt).toContain('# 导演备注');
    expect(prompt).toContain(DIRECTION_MARKER);
    expect(prompt).not.toContain('先装作没听懂，再松口');
  });

  it('方向为空时不追加方向标记', () => {
    const request = buildChatRequest({
      agent,
      mode: 'assisted',
      direction: '  ',
      history: [{ role: 'user', content: '嗯', status: 'done' }],
      providerKind: 'openai',
      maxTokens: 512,
      stream: true,
    });
    expect(request.system).toContain('# 导演备注');
    expect(request.messages[0]?.content).toBe('嗯');
  });

  it('人设为空时不崩，并给出兜底人设', () => {
    const prompt = buildSystemPrompt({ ...agent, persona: '' });
    expect(prompt).toContain('人设未填写');
  });

  it('Anthropic 需要额外约束纯文本输出', () => {
    expect(buildSystemPrompt(agent, { providerKind: 'anthropic' })).toContain('# 格式');
    expect(buildSystemPrompt(agent, { providerKind: 'openai' })).not.toContain('# 格式');
  });
});

describe('结构化角色细节', () => {
  const detailed: Agent = {
    ...agent,
    addressing: '老板',
    relationship: '认识五年的前同事',
    scene: '凌晨两点的便利店门口',
    verbalTics: '句尾常带「呗」',
    voiceExample: '行呗，你先回去，我再看会儿店。',
    boundaries: '不聊前任',
    replyLength: 'short',
    initiative: 'high',
  };

  it('把称呼 / 关系 / 场景 / 口癖写进提示词', () => {
    const prompt = buildSystemPrompt(detailed);
    expect(prompt).toContain('你称呼用户为「老板」');
    expect(prompt).toContain('认识五年的前同事');
    expect(prompt).toContain('凌晨两点的便利店门口');
    expect(prompt).toContain('句尾常带「呗」');
  });

  it('语气示例单独成段，并提醒不要照抄', () => {
    const prompt = buildSystemPrompt(detailed);
    expect(prompt).toContain('# 语气示例');
    expect(prompt).toContain('行呗，你先回去');
    expect(prompt).toContain('不要照抄内容');
  });

  it('禁忌单独成段', () => {
    expect(buildSystemPrompt(detailed)).toContain('不聊前任');
  });

  it('篇幅与主动性会翻译成行为约束', () => {
    const prompt = buildSystemPrompt(detailed);
    expect(prompt).toContain('1-2 句');
    expect(prompt).toContain('主动推进话题');
  });

  it('示例对话按「用户 / 你」成对注入，并跳过空行', () => {
    const withExamples: Agent = {
      ...agent,
      examples: [
        { user: '在吗', assistant: '在呗' },
        { user: '  ', assistant: '空示例会被跳过' },
      ],
    };
    const prompt = buildSystemPrompt(withExamples);
    expect(prompt).toContain('# 示例对话');
    expect(prompt).toContain('用户：在吗');
    expect(prompt).toContain('你：在呗');
    expect(prompt).not.toContain('空示例会被跳过');
  });

  it('记忆卡逐条列出', () => {
    const withMemories: Agent = { ...agent, memories: ['对方怕黑', '上周刚换工作'] };
    const prompt = buildSystemPrompt(withMemories);
    expect(prompt).toContain('# 你记得的事');
    expect(prompt).toContain('- 对方怕黑');
    expect(prompt).toContain('- 上周刚换工作');
  });

  it('未填写时不产生空的角色细节段落', () => {
    const prompt = buildSystemPrompt(agent);
    expect(prompt).not.toContain('# 角色细节');
    expect(prompt).not.toContain('# 语气示例');
    expect(prompt).not.toContain('# 禁忌');
    // 篇幅与主动性有默认值
    expect(prompt).toContain('2-4 句');
    expect(prompt).toContain('偶尔追问一句');
  });
});

describe('replyLengthHint / initiativeHint', () => {
  it('三种篇幅映射到不同句数', () => {
    expect(replyLengthHint('short')).toContain('1-2 句');
    expect(replyLengthHint('long')).toContain('4-8 句');
    expect(replyLengthHint(undefined)).toContain('2-4 句');
  });

  it('三种主动性映射到不同行为', () => {
    expect(initiativeHint('low')).toContain('不主动提问');
    expect(initiativeHint('high')).toContain('主动推进话题');
    expect(initiativeHint(undefined)).toContain('偶尔追问');
  });
});

describe('clampTemperature', () => {
  it('Anthropic 上限 1', () => {
    expect(clampTemperature('anthropic', 1.8)).toBe(1);
    expect(clampTemperature('anthropic', 0.42)).toBe(0.42);
  });

  it('OpenAI 上限 2，下限 0', () => {
    expect(clampTemperature('openai', 3)).toBe(2);
    expect(clampTemperature('openai', -1)).toBe(0);
  });

  it('非法值回落', () => {
    expect(clampTemperature('openai', Number.NaN)).toBe(0.8);
  });
});

describe('normalizeForAnthropic', () => {
  it('丢弃开头的 assistant 开场白', () => {
    const result = normalizeForAnthropic([
      { role: 'assistant', content: '哟' },
      { role: 'user', content: '在吗' },
    ]);
    expect(result).toEqual([{ role: 'user', content: '在吗' }]);
  });

  it('合并相邻同角色消息', () => {
    const result = normalizeForAnthropic([
      { role: 'user', content: '第一句' },
      { role: 'user', content: '第二句' },
      { role: 'assistant', content: '嗯' },
      { role: 'assistant', content: '嗯嗯' },
    ]);
    expect(result).toEqual([
      { role: 'user', content: '第一句\n\n第二句' },
      { role: 'assistant', content: '嗯\n\n嗯嗯' },
    ]);
  });

  it('过滤空内容与 system', () => {
    const result = normalizeForAnthropic([
      { role: 'system', content: '你不该出现' },
      { role: 'user', content: '  ' },
      { role: 'user', content: '真的' },
    ]);
    expect(result).toEqual([{ role: 'user', content: '真的' }]);
  });
});

describe('normalizeForOpenAI', () => {
  it('保留开头的 assistant 消息', () => {
    const result = normalizeForOpenAI([
      { role: 'assistant', content: '开场' },
      { role: 'user', content: '嗨' },
    ]);
    expect(result).toEqual([
      { role: 'assistant', content: '开场' },
      { role: 'user', content: '嗨' },
    ]);
  });
});

describe('buildChatRequest', () => {
  it('过滤错误态与空消息，并抬高温度上限', () => {
    const request = buildChatRequest({
      agent,
      mode: 'auto',
      history: [
        { role: 'assistant', content: '哟', status: 'done' },
        { role: 'user', content: '今天好累', status: 'done' },
        { role: 'assistant', content: '', status: 'streaming' },
        { role: 'assistant', content: '报错内容', status: 'error' },
      ],
      providerKind: 'openai',
      maxTokens: 1024,
      stream: true,
    });

    expect(request.messages).toHaveLength(2);
    expect(request.temperature).toBe(0.9);
    expect(request.stream).toBe(true);
    expect(request.system).toContain('糖精');
  });

  it('未指定温度时使用智能体温度，并受协议上限约束', () => {
    const request = buildChatRequest({
      agent: { ...agent, temperature: 1.7 },
      mode: 'assisted',
      direction: '直接说破',
      history: [{ role: 'user', content: '嗯', status: 'done' }],
      providerKind: 'anthropic',
      maxTokens: 512,
      stream: true,
    });
    expect(request.temperature).toBe(1);
  });

  it('maxTokens 有下限保护', () => {
    const request = buildChatRequest({
      agent,
      mode: 'auto',
      history: [],
      providerKind: 'openai',
      maxTokens: 1,
      stream: false,
    });
    expect(request.maxTokens).toBe(64);
  });

  it('contextLimit 只保留最近 N 条', () => {
    const history = Array.from({ length: 10 }, (_, index) => ({
      role: (index % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `第 ${index} 条`,
      status: 'done',
    }));

    const request = buildChatRequest({
      agent,
      mode: 'auto',
      history,
      providerKind: 'openai',
      maxTokens: 512,
      stream: true,
      contextLimit: 4,
    });

    expect(request.messages).toHaveLength(4);
    expect(request.messages[3]?.content).toBe('第 9 条');
  });

  it('contextLimit 为 0 时不做裁剪', () => {
    const history = Array.from({ length: 6 }, (_, index) => ({
      role: 'user' as const,
      content: `第 ${index} 条`,
      status: 'done',
    }));
    const request = buildChatRequest({
      agent,
      mode: 'auto',
      history,
      providerKind: 'openai',
      maxTokens: 512,
      stream: true,
      contextLimit: 0,
    });
    expect(request.messages).toHaveLength(6);
  });

  it('方向变化不影响 system prompt，只改最后一条 user 消息（提高前缀缓存命中）', () => {
    const base = {
      agent,
      mode: 'assisted' as const,
      history: [
        { role: 'user' as const, content: '今天好累', status: 'done' },
        { role: 'assistant' as const, content: '那就早点睡', status: 'done' },
        { role: 'user' as const, content: '睡不着', status: 'done' },
      ],
      providerKind: 'openai' as const,
      maxTokens: 512,
      stream: true,
    };

    const cozy = buildChatRequest({ ...base, direction: '更暧昧' });
    const cold = buildChatRequest({ ...base, direction: '冷淡收尾' });

    // system 逐轮完全一致 → 服务商可以复用稳定前缀
    expect(cozy.system).toBe(cold.system);
    // 历史消息不变，方向只追加在最后一条 user 消息上
    expect(cozy.messages.slice(0, -1)).toEqual(cold.messages.slice(0, -1));
    expect(cozy.messages.at(-1)?.content).toContain(`${DIRECTION_MARKER}更暧昧`);
    expect(cold.messages.at(-1)?.content).toContain(`${DIRECTION_MARKER}冷淡收尾`);
    expect(cozy.system).not.toContain('更暧昧');
  });
});

describe('trimHistory', () => {
  it('未超过上限时原样返回', () => {
    const list = [1, 2, 3];
    expect(trimHistory(list, 5)).toBe(list);
  });

  it('超过上限时取尾部', () => {
    expect(trimHistory([1, 2, 3, 4, 5], 2)).toEqual([4, 5]);
  });

  it('limit 为空或 0 表示不限', () => {
    expect(trimHistory([1, 2, 3], undefined)).toEqual([1, 2, 3]);
    expect(trimHistory([1, 2, 3], 0)).toEqual([1, 2, 3]);
  });
});
