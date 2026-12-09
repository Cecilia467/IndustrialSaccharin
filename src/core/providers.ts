import type { ProviderConfig } from './types';

/** OpenAI 兼容端点的默认路径；用户填到 /v1 或根域都能用 */
export function openAiEndpoint(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  return `${base}/chat/completions`;
}

export function anthropicEndpoint(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  if (/\/v1\/messages$/.test(base)) return base;
  if (/\/v1$/.test(base)) return `${base}/messages`;
  return `${base}/v1/messages`;
}

export interface ProviderPickInput {
  providers: ProviderConfig[];
  activeProviderId?: string | null;
  /** 本次操作显式指定（如「换参数重跑」） */
  explicitId?: string;
  /** 会话级绑定 */
  conversationProviderId?: string;
  /** 智能体绑定 */
  agentProviderId?: string;
}

/**
 * 接口选择优先级：显式 > 会话 > 智能体 > 默认 > 第一个。
 * 任何一级指向了已删除的接口都会自动降级，不会把整轮对话卡死。
 */
export function pickProvider(input: ProviderPickInput): ProviderConfig | null {
  const find = (id?: string | null) => (id ? (input.providers.find((p) => p.id === id) ?? null) : null);
  return (
    find(input.explicitId) ??
    find(input.conversationProviderId) ??
    find(input.agentProviderId) ??
    find(input.activeProviderId) ??
    input.providers[0] ??
    null
  );
}
