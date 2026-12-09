/**
 * 模型能力开关：决定「发给模型的请求长什么样」。
 *
 * 和 `core/features.ts` 的区别：features 管的是应用自己的 UI 能力（要不要分页、要不要角标），
 * capabilities 管的是请求本身（流式、思考、多模态）。三者在设置里是独立的一页。
 */

export const CAPABILITY_KEYS = ['streaming', 'thinking', 'multimodal'] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];

export type ThinkingEffort = 'low' | 'medium' | 'high';

export interface Capabilities {
  /** 流式输出：逐字显示；关掉则等完整回复一次性落地 */
  streaming: boolean;
  /** 思考 / reasoning：开启后按协议把推理参数带给模型，并把思考过程折叠显示 */
  thinking: boolean;
  /** 多模态：允许在聊天里附图（一次一张） */
  multimodal: boolean;
  /** 思考强度：OpenAI 走 reasoning_effort，Anthropic 换算成 thinking budget */
  thinkingEffort: ThinkingEffort;
}

export const DEFAULT_CAPABILITIES: Capabilities = {
  streaming: true,
  thinking: false,
  multimodal: false,
  thinkingEffort: 'medium',
};

export const THINKING_EFFORTS: ThinkingEffort[] = ['low', 'medium', 'high'];

/** 思考强度 → Anthropic 的 budget_tokens（必须 < max_tokens） */
const THINKING_BUDGET: Record<ThinkingEffort, number> = {
  low: 1024,
  medium: 2048,
  high: 4096,
};

export function thinkingBudgetFor(effort: ThinkingEffort): number {
  return THINKING_BUDGET[effort] ?? THINKING_BUDGET.medium;
}

export function normalizeCapabilities(input: unknown): Capabilities {
  const source = (input ?? {}) as Record<string, unknown>;
  const next = { ...DEFAULT_CAPABILITIES };

  for (const key of CAPABILITY_KEYS) {
    if (typeof source[key] === 'boolean') next[key] = source[key] as boolean;
  }
  const effort = source.thinkingEffort;
  if (effort === 'low' || effort === 'medium' || effort === 'high') next.thinkingEffort = effort;

  return next;
}

export function countEnabledCapabilities(capabilities: Capabilities): number {
  return CAPABILITY_KEYS.reduce((sum, key) => sum + (capabilities[key] ? 1 : 0), 0);
}
