/**
 * 提示词配置：让用户能在设置里改「最终发给模型的 system prompt」。
 *
 * 设计上分两层：
 * - **段落开关**：内置段落（身份卡、人设、说话方式、边界、角色细节、示例、记忆、篇幅、主动性……）
 *   可以逐段关掉；关掉只是不拼进去，角色的数据不动。
 * - **全局前后缀**：一段追加在最前、一段追加在最后，用来放世界观、通用禁令这类「对所有角色都生效」的话。
 *
 * 这里只放纯数据与归一化，拼装逻辑在 `core/prompt.ts`。
 */

export const PROMPT_SECTION_KEYS = [
  /** 身份卡：名字、性别、代词、一句话设定 */
  'identity',
  /** 人设正文 */
  'persona',
  /** 说话方式（内置的短句 / 不用 Markdown 等规则） */
  'voiceRules',
  /** 边界（内置的安全约定） */
  'safety',
  /** 角色细节：称呼、关系、场景、口癖 */
  'details',
  /** 语气示例 */
  'voiceExample',
  /** 禁忌 */
  'boundaries',
  /** 示例对话 */
  'examples',
  /** 记忆卡 */
  'memories',
  /** 篇幅要求 */
  'length',
  /** 主动性 */
  'initiative',
  /** 开场白补偿（Anthropic 首条 assistant 被剥离时） */
  'greeting',
  /** 导演指令（辅助模式） */
  'direction',
  /** Anthropic 的格式约束 */
  'format',
] as const;

export type PromptSectionKey = (typeof PROMPT_SECTION_KEYS)[number];

export type PromptSections = Record<PromptSectionKey, boolean>;

export interface PromptConfig {
  /** 注入到所有角色提示词之前（世界观、通用身份等） */
  globalPrefix: string;
  /** 追加到最后（通用禁令、输出格式约定等） */
  globalSuffix: string;
  /**
   * 自定义「说话方式」条目，一行一条。
   * 留空表示使用内置默认；关了 voiceRules 段落则整个不注入。
   */
  voiceRules: string;
  sections: PromptSections;
}

/** 局部更新：sections 可以只传要改的那几个键 */
export type PromptConfigPatch = Partial<Omit<PromptConfig, 'sections'>> & {
  sections?: Partial<PromptSections>;
};

export const MAX_PROMPT_BLOCK_LENGTH = 4000;

export const DEFAULT_PROMPT_SECTIONS: PromptSections = {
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
};

export const DEFAULT_PROMPT_CONFIG: PromptConfig = {
  globalPrefix: '',
  globalSuffix: '',
  voiceRules: '',
  sections: { ...DEFAULT_PROMPT_SECTIONS },
};

/** 把持久化 / 备份里的配置归一化：缺项补默认、未知键丢弃、超长截断 */
export function normalizePromptConfig(input: unknown): PromptConfig {
  const source = (input ?? {}) as Partial<PromptConfig> & { sections?: Record<string, unknown> };

  const sections = { ...DEFAULT_PROMPT_SECTIONS };
  const rawSections: Record<string, unknown> = source.sections ?? {};
  for (const key of PROMPT_SECTION_KEYS) {
    if (typeof rawSections[key] === 'boolean') sections[key] = rawSections[key] as boolean;
  }

  const clamp = (value: unknown): string =>
    typeof value === 'string' ? value.slice(0, MAX_PROMPT_BLOCK_LENGTH) : '';

  return {
    globalPrefix: clamp(source.globalPrefix),
    globalSuffix: clamp(source.globalSuffix),
    voiceRules: clamp(source.voiceRules),
    sections,
  };
}

/** 自定义的说话方式拆成条目；空行忽略 */
export function parseVoiceRules(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);
}

/** 是否有任何「改动过默认」的配置，用于设置页显示「已自定义」 */
export function isPromptConfigCustomized(config: PromptConfig): boolean {
  if (config.globalPrefix.trim() || config.globalSuffix.trim() || config.voiceRules.trim()) return true;
  return PROMPT_SECTION_KEYS.some((key) => config.sections[key] !== DEFAULT_PROMPT_SECTIONS[key]);
}
