import { normalizeFeatures } from '@/core/features';
import { normalizeCapabilities } from '@/core/capabilities';
import { normalizePromptConfig } from '@/core/prompt-config';
import { trimUsageLog } from '@/core/usage';
import type { Conversation, UsageEntry } from '@/core/types';

export const STATE_VERSION = 12;

interface PersistedStateLike {
  theme?: string;
  providers?: unknown[];
  activeProviderId?: string | null;
  agents?: Array<Record<string, unknown>>;
  conversations?: Conversation[];
  contextLimit?: number;
  requestTimeoutMs?: number;
  priceOverrides?: Record<string, { input: number; output: number }>;
  retryCount?: number;
  sendKey?: 'enter' | 'mod-enter';
  reduceMotion?: 'system' | 'always';
  chatFontScale?: 'small' | 'medium' | 'large';
  defaultAgentMode?: 'auto' | 'assisted' | 'manual';
  defaultReplyLength?: 'short' | 'medium' | 'long';
  language?: 'zh' | 'en';
  features?: Record<string, boolean>;
  promptConfig?: unknown;
  capabilities?: unknown;
  usageLog?: UsageEntry[];
  [key: string]: unknown;
}

/**
 * 从旧消息里回填用量流水（v1 没有账本）。
 * 只有真正由模型产出、且服务端返回过 token 的消息才计入。
 */
export function backfillUsageLog(conversations: Conversation[] | undefined): UsageEntry[] {
  if (!Array.isArray(conversations)) return [];
  const entries: UsageEntry[] = [];

  for (const conversation of conversations) {
    const messages = Array.isArray(conversation?.messages) ? conversation.messages : [];
    for (const message of messages) {
      if (message.role !== 'assistant') continue;
      if (message.meta?.authoredByUser || message.meta?.stopped) continue;
      const tokens = message.meta?.tokens ?? 0;
      if (tokens <= 0) continue;
      entries.push({
        id: `legacy:${message.id}`,
        at: message.createdAt,
        model: message.meta?.model ?? '未知模型',
        providerId: message.meta?.providerId,
        conversationId: conversation.id,
        tokens,
      });
    }
  }

  return trimUsageLog(entries);
}

/**
 * 持久化状态迁移。
 * v1 → v2：补上 contextLimit 与 usageLog（从历史消息回填），并清掉已废弃的
 * 头像 emoji / 主题配色字段，避免旧数据在类型之外悄悄堆积。
 * v2 → v3：补上 requestTimeoutMs。
 * v3 → v4：给旧会话补 lastReadAt（默认按已读处理）。
 * v4 → v5：补 priceOverrides（自定义单价）。
 * v5 → v6：补 retryCount / sendKey / reduceMotion。
 * v6 → v7：补 chatFontScale / defaultAgentMode / defaultReplyLength。
 * v7 → v8：补 language（默认中文）。
 * v8 → v9：补 features（可选功能开关，缺项按默认全开）。
 * v9 → v10：补 promptConfig（提示词配置，缺项按默认）。
 * v10 → v11：补 capabilities（流式 / 思考 / 多模态，默认只开流式）。
 * v11 → v12：应用改为仅深色主题并移除动效开关，删除 theme / reduceMotion。
 */
export function migratePersisted(persisted: unknown, fromVersion: number): PersistedStateLike {
  const state = (persisted ?? {}) as PersistedStateLike;

  if (fromVersion > STATE_VERSION) {
    // 用户曾用过更新的版本：只保留当前版本认识的字段，避免未知结构直接注入状态树
    return {
      providers: Array.isArray(state.providers) ? state.providers : [],
      activeProviderId: typeof state.activeProviderId === 'string' ? state.activeProviderId : null,
      agents: Array.isArray(state.agents) ? state.agents : [],
      conversations: Array.isArray(state.conversations) ? state.conversations : [],
      contextLimit: typeof state.contextLimit === 'number' ? state.contextLimit : 40,
      requestTimeoutMs: typeof state.requestTimeoutMs === 'number' ? state.requestTimeoutMs : 120_000,
      usageLog: Array.isArray(state.usageLog) ? state.usageLog : [],
      priceOverrides: state.priceOverrides ?? {},
      retryCount: typeof state.retryCount === 'number' ? state.retryCount : 2,
      sendKey: state.sendKey ?? 'enter',
      chatFontScale: state.chatFontScale ?? 'medium',
      defaultAgentMode: state.defaultAgentMode ?? 'auto',
      defaultReplyLength: state.defaultReplyLength ?? 'medium',
      language: state.language ?? 'zh',
      features: normalizeFeatures(state.features),
      promptConfig: normalizePromptConfig(state.promptConfig),
      capabilities: normalizeCapabilities(state.capabilities),
    };
  }

  if (fromVersion >= STATE_VERSION) {
    return state;
  }

  const agents = Array.isArray(state.agents)
    ? state.agents.map((agent) => {
        const { accent: _accent, avatarEmoji: _emoji, builtIn: _builtIn, ...rest } = agent;
        return rest;
      })
    : state.agents;

  const conversations = Array.isArray(state.conversations)
    ? state.conversations.map((conversation) => ({
        ...conversation,
        lastReadAt: conversation.lastReadAt ?? conversation.updatedAt ?? Date.now(),
      }))
    : state.conversations;

  // v12：应用仅深色主题并移除动效开关，旧偏好字段不再进入状态树
  const { theme: _theme, reduceMotion: _reduceMotion, ...legacyRest } = state;

  return {
    ...legacyRest,
    agents,
    conversations,
    contextLimit: typeof state.contextLimit === 'number' ? state.contextLimit : 40,
    requestTimeoutMs: typeof state.requestTimeoutMs === 'number' ? state.requestTimeoutMs : 120_000,
    usageLog: Array.isArray(state.usageLog)
      ? trimUsageLog(state.usageLog)
      : backfillUsageLog(state.conversations),
    priceOverrides: state.priceOverrides ?? {},
    retryCount: typeof state.retryCount === 'number' ? state.retryCount : 2,
    sendKey: state.sendKey ?? 'enter',
    chatFontScale: state.chatFontScale ?? 'medium',
    defaultAgentMode: state.defaultAgentMode ?? 'auto',
    defaultReplyLength: state.defaultReplyLength ?? 'medium',
    language: state.language ?? 'zh',
    features: normalizeFeatures(state.features),
    promptConfig: normalizePromptConfig(state.promptConfig),
    capabilities: normalizeCapabilities(state.capabilities),
  };
}
