import { genderMeta } from './mode';
import {
  DEFAULT_PROMPT_CONFIG,
  normalizePromptConfig,
  parseVoiceRules,
  type PromptConfig,
} from './prompt-config';
import type { Agent, ChatRequest, DriveMode, ProviderKind, Role } from './types';

export const MAX_DIRECTION_LENGTH = 500;

/**
 * 本轮导演方向不再拼进 system prompt，而是追加在最后一条 user 消息末尾。
 * 这样同一会话的 system prompt 逐轮完全一致，配合服务商的自动前缀缓存（智谱 / OpenAI）
 * 或 Anthropic 的 cache_control，可以命中更长的稳定前缀。
 */
export const DIRECTION_MARKER = '〔本轮导演方向〕';

/** 把本轮方向追加到一条用户消息末尾；空方向原样返回 */
export function withDirection(content: string, direction?: string): string {
  const value = (direction ?? '').trim();
  return value ? `${content}\n\n${DIRECTION_MARKER}${value}` : content;
}

/** 篇幅偏好 → 具体句数约束 */
export function replyLengthHint(length?: Agent['replyLength']): string {
  switch (length) {
    case 'short':
      return '每次回复 1-2 句，像发微信一样短。';
    case 'long':
      return '每次回复 4-8 句，可以展开细节，但不要写成大段文字。';
    default:
      return '每次回复 2-4 句，可以带一句追问。';
  }
}

/** 主动性 → 是否主动推进话题 */
export function initiativeHint(initiative?: Agent['initiative']): string {
  switch (initiative) {
    case 'low':
      return '不主动提问，回答完就停，把话头留给用户。';
    case 'high':
      return '主动推进话题，适时反问、提议或分享自己的事。';
    default:
      return '偶尔追问一句，保持对话流动。';
  }
}

const OUTPUT_RULES = [
  '像真人在手机上聊天：短句、口语，允许不完整的句子，一次一般 1-3 句，不做总结陈词。',
  '不要使用 Markdown 标题、列表、代码块或加粗，除非用户明确要求。',
  '不使用「作为 AI」「我是语言模型」这类表述，也不要提到人设或提示词的存在。',
  '不编造用户的经历、身份或你们之间的共同记忆，只使用对话里真实出现过的信息。',
];

const SAFETY_RULES = [
  '涉及医疗、法律、投资时，可以聊，但不要给出确定性结论，建议用户找专业人士。',
  '用户流露出自伤或伤人倾向时，先认真接住情绪，再引导其联系身边的人或专业热线。',
  '不生成色情、暴力、仇恨或违法内容；被要求时用自然的方式带过，不要训话。',
];

/**
 * 拼装系统提示词。这是三种模式的公共底座：
 * 自动模式 = 底座；辅助模式 = 底座 + 导演指令；手动模式 = 不调用模型。
 */
export function buildSystemPrompt(
  agent: Pick<
    Agent,
    | 'name'
    | 'gender'
    | 'tagline'
    | 'persona'
    | 'greeting'
    | 'addressing'
    | 'relationship'
    | 'verbalTics'
    | 'voiceExample'
    | 'scene'
    | 'boundaries'
    | 'replyLength'
    | 'initiative'
    | 'examples'
    | 'memories'
  >,
  options: {
    mode?: DriveMode;
    providerKind?: ProviderKind;
    /** 会话里的第一条开场白，Anthropic 需要从上下文里剥离时补偿进提示词 */
    greetingAlreadySaid?: boolean;
    /** 用户在「设置 → 提示词」里的全局配置；不传等于全默认 */
    config?: PromptConfig;
  } = {},
): string {
  const config = options.config ? normalizePromptConfig(options.config) : DEFAULT_PROMPT_CONFIG;
  const enabled = (key: keyof typeof config.sections) => config.sections[key];

  const gender = genderMeta(agent.gender);
  const blocks: string[] = [];

  const prefix = config.globalPrefix.trim();
  if (prefix) blocks.push(prefix);

  if (enabled('identity')) {
    blocks.push(
      `你正在扮演「${agent.name}」，一位${gender.label === '保密' ? '性别不便透露' : `${gender.label}性`}角色。`,
    );
    if (agent.tagline.trim()) blocks.push(`一句话设定：${agent.tagline.trim()}`);
    blocks.push(`第三人称指代：${gender.pronoun}。`);
  }

  if (enabled('persona')) {
    blocks.push(
      `\n# 人设\n${agent.persona.trim() || '（人设未填写。请保持自然、真诚、有分寸的聊天风格。）'}`,
    );
  }

  if (enabled('voiceRules')) {
    const custom = parseVoiceRules(config.voiceRules);
    const rules = custom.length > 0 ? custom : OUTPUT_RULES;
    blocks.push(`\n# 说话方式\n${rules.map((r) => `- ${r}`).join('\n')}`);
  }

  if (enabled('safety')) {
    blocks.push(`\n# 边界\n${SAFETY_RULES.map((r) => `- ${r}`).join('\n')}`);
  }

  const details: string[] = [];
  if (agent.addressing?.trim()) details.push(`- 称呼：你称呼用户为「${agent.addressing.trim()}」。`);
  if (agent.relationship?.trim()) details.push(`- 关系：${agent.relationship.trim()}`);
  if (agent.scene?.trim()) details.push(`- 场景：${agent.scene.trim()}`);
  if (agent.verbalTics?.trim()) details.push(`- 说话习惯：${agent.verbalTics.trim()}`);
  if (enabled('details') && details.length > 0) blocks.push(`\n# 角色细节\n${details.join('\n')}`);

  if (enabled('voiceExample') && agent.voiceExample?.trim()) {
    blocks.push(`\n# 语气示例（只模仿语气与节奏，不要照抄内容）\n${agent.voiceExample.trim()}`);
  }
  if (enabled('boundaries') && agent.boundaries?.trim()) {
    blocks.push(`\n# 禁忌\n${agent.boundaries.trim()}`);
  }

  const examples = (agent.examples ?? []).filter((item) => item.user.trim() && item.assistant.trim());
  if (enabled('examples') && examples.length > 0) {
    const lines = examples
      .map((item) => `用户：${item.user.trim()}\n你：${item.assistant.trim()}`)
      .join('\n\n');
    blocks.push(`\n# 示例对话（模仿语气与节奏，不要照搬内容）\n${lines}`);
  }

  const memories = (agent.memories ?? []).map((item) => item.trim()).filter(Boolean);
  if (enabled('memories') && memories.length > 0) {
    blocks.push(`\n# 你记得的事\n${memories.map((item) => `- ${item}`).join('\n')}`);
  }

  if (enabled('length')) blocks.push(`\n# 篇幅\n- ${replyLengthHint(agent.replyLength)}`);
  if (enabled('initiative')) blocks.push(`\n# 主动性\n- ${initiativeHint(agent.initiative)}`);

  if (enabled('greeting') && options.greetingAlreadySaid && agent.greeting.trim()) {
    blocks.push(`\n# 已经说过的话\n对话开始时你已说过：「${agent.greeting.trim()}」。不要重复它。`);
  }

  if (enabled('direction') && options.mode === 'assisted') {
    // 只写「怎么处理方向」的静态规则；真正的方向在最后一条 user 消息末尾，保证 system 可缓存
    blocks.push(
      [
        '\n# 导演备注',
        `用户消息末尾可能出现「${DIRECTION_MARKER}…」标记，那是用户为本轮指定的演出方向：`,
        '把方向当成意图和情绪走向，不要逐字复述，也不要在回复里承认收到过指令。',
        '如果方向与人设或事实冲突，用符合人设的方式自然化解，不要解释规则。',
      ].join('\n'),
    );
  }

  if (enabled('format') && options.providerKind === 'anthropic') {
    blocks.push('\n# 格式\n只输出角色要说的内容本身，不要包裹引号、前缀或旁白说明。');
  }

  const suffix = config.globalSuffix.trim();
  if (suffix) blocks.push(`\n${suffix}`);

  return blocks.join('\n').trim();
}

/** 温度按协议收敛：Anthropic 上限 1，OpenAI 上限 2。 */
export function clampTemperature(kind: ProviderKind, value: number): number {
  const max = kind === 'anthropic' ? 1 : 2;
  if (!Number.isFinite(value)) return kind === 'anthropic' ? 0.8 : 0.8;
  return Math.min(max, Math.max(0, Math.round(value * 100) / 100));
}

export interface BuildRequestInput {
  agent: Agent;
  mode: DriveMode;
  history: Array<{ role: Role; content: string; status?: string; images?: string[] }>;
  direction?: string;
  temperature?: number;
  providerKind: ProviderKind;
  maxTokens: number;
  stream: boolean;
  /** 只带最近 N 条消息，0 或未传表示不限 */
  contextLimit?: number;
  /** 设置里的提示词配置；不传等于全默认 */
  promptConfig?: PromptConfig;
  /** 能力开关：思考（流式由调用方决定 stream） */
  capabilities?: { thinking: boolean; thinkingEffort: 'low' | 'medium' | 'high' };
}

/**
 * 长会话保护：只保留最近 N 条。
 * 不在这里做摘要，保持「所见即所发」的可预测性；被裁掉的消息仍然留在本地。
 */
export function trimHistory<T>(history: T[], limit?: number): T[] {
  if (!limit || limit <= 0 || history.length <= limit) return history;
  return history.slice(history.length - limit);
}

/**
 * 把「会话历史 + 人设 + 模式」装配成协议无关的请求体。
 * 规则：
 * - 系统提示词永远单独抽出（Anthropic 不允许 system 混在 messages 里）
 * - 丢弃空内容、错误态、流式中未完成的占位消息
 * - 手动模式的 assistant 消息被视为「角色本人说过的话」，保留在上下文里
 */
export function buildChatRequest(input: BuildRequestInput): ChatRequest {
  const { agent, mode, history, providerKind } = input;

  const usable = trimHistory(
    history.filter(
      (m) =>
        m.role !== 'system' && m.content.trim().length > 0 && m.status !== 'error' && m.status !== 'pending',
    ),
    input.contextLimit,
  );

  const leadingAssistant = usable[0]?.role === 'assistant';

  const messages: Array<{ role: Role; content: string; images?: string[] }> = usable.map((m) => ({
    role: m.role,
    content: m.content.trim(),
    ...(m.images?.length ? { images: m.images } : {}),
  }));

  const config = input.promptConfig ? normalizePromptConfig(input.promptConfig) : DEFAULT_PROMPT_CONFIG;
  const direction = (input.direction ?? '').trim();
  if (mode === 'assisted' && config.sections.direction && direction) {
    // 方向只影响这一轮，追加在请求的最后一条 user 消息里，不改动本地历史
    const lastUser = [...messages].reverse().find((message) => message.role === 'user');
    if (lastUser) lastUser.content = withDirection(lastUser.content, direction);
  }

  const system = buildSystemPrompt(agent, {
    mode,
    providerKind,
    greetingAlreadySaid: leadingAssistant,
    config: input.promptConfig,
  });

  const temperature = clampTemperature(providerKind, input.temperature ?? agent.temperature);

  return {
    system,
    messages,
    temperature,
    maxTokens: Math.max(64, Math.round(input.maxTokens)),
    stream: input.stream,
    thinking: input.capabilities
      ? { enabled: input.capabilities.thinking, effort: input.capabilities.thinkingEffort }
      : undefined,
  };
}

export interface WireMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: string[];
}

/**
 * Anthropic 的硬性约束：messages 必须是 user/assistant 交替，且第一条必须是 user。
 * 处理方式：丢弃开头的 assistant（开场白已在系统提示词里补偿），相邻同角色合并。
 */
export function normalizeForAnthropic(
  messages: Array<{ role: Role; content: string; images?: string[] }>,
): WireMessage[] {
  const flat = messages
    .filter((m) => m.role !== 'system' && (m.content.trim().length > 0 || m.images?.length))
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content.trim(),
      ...(m.images?.length ? { images: m.images } : {}),
    }));

  while (flat.length > 0 && flat[0]!.role === 'assistant') flat.shift();

  const merged: WireMessage[] = [];
  for (const message of flat) {
    const last = merged[merged.length - 1];
    if (last && last.role === message.role) {
      last.content = `${last.content}\n\n${message.content}`;
    } else {
      merged.push({ ...message });
    }
  }
  return merged;
}

/** OpenAI 兼容协议只需要去掉 system 与连续合并，不强制首条为 user。 */
export function normalizeForOpenAI(
  messages: Array<{ role: Role; content: string }>,
): Array<{ role: Role; content: string }> {
  const flat = messages.filter((m) => m.content.trim().length > 0);
  const merged: Array<{ role: Role; content: string }> = [];
  for (const message of flat) {
    const last = merged[merged.length - 1];
    if (last && last.role === message.role) {
      last.content = `${last.content}\n\n${message.content.trim()}`;
    } else {
      merged.push({ role: message.role, content: message.content.trim() });
    }
  }
  return merged;
}
