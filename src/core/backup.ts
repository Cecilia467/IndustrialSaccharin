import type { Capabilities } from './capabilities';
import { normalizeCapabilities } from './capabilities';
import type { FeatureFlags } from './features';
import { normalizeFeatures } from './features';
import type { PromptConfig } from './prompt-config';
import { normalizePromptConfig } from './prompt-config';
import type { Locale } from '@/i18n/strings';
import type {
  Agent,
  Conversation,
  DriveMode,
  Message,
  ProviderConfig,
  ReplyLength,
  UsageEntry,
} from './types';

export const BACKUP_KIND = 'industrial-saccharin/backup';
/** v3 起附带全局设置（v2 只有智能体 / 对话 / 接口 / 用量） */
export const BACKUP_VERSION = 3;

/**
 * 全局设置快照：换机时不必再逐项重配。
 * 全部可选，旧备份没有这些字段时保持本地值。
 */
export interface BackupSettings {
  activeProviderId?: string | null;
  contextLimit?: number;
  requestTimeoutMs?: number;
  retryCount?: number;
  sendKey?: 'enter' | 'mod-enter';
  chatFontScale?: 'small' | 'medium' | 'large';
  defaultAgentMode?: DriveMode;
  defaultReplyLength?: ReplyLength;
  language?: Locale;
  features?: FeatureFlags;
  promptConfig?: PromptConfig;
  capabilities?: Capabilities;
  priceOverrides?: Record<string, { input: number; output: number }>;
}

export interface BackupPayload {
  kind: typeof BACKUP_KIND;
  version: number;
  exportedAt: number;
  agents: Agent[];
  conversations: Conversation[];
  /** 只包含接口配置，不含任何 API Key */
  providers: ProviderConfig[];
  /** 用量流水（可选，旧备份没有这个字段） */
  usageLog?: UsageEntry[];
  /** 全局设置（v3 起；旧备份没有这个字段） */
  settings?: BackupSettings;
}

export interface BackupStateLike {
  agents: Agent[];
  conversations: Conversation[];
  providers: ProviderConfig[];
  usageLog?: UsageEntry[];
  /** 这些是全局设置，序列化时会一并写进备份 */
  activeProviderId?: string | null;
  contextLimit?: number;
  requestTimeoutMs?: number;
  retryCount?: number;
  sendKey?: 'enter' | 'mod-enter';
  chatFontScale?: 'small' | 'medium' | 'large';
  defaultAgentMode?: DriveMode;
  defaultReplyLength?: ReplyLength;
  language?: Locale;
  features?: FeatureFlags;
  promptConfig?: PromptConfig;
  capabilities?: Capabilities;
  priceOverrides?: Record<string, { input: number; output: number }>;
}

function pickSettings(state: BackupStateLike): BackupSettings {
  const settings: BackupSettings = {};
  if (state.activeProviderId !== undefined) settings.activeProviderId = state.activeProviderId;
  if (state.contextLimit !== undefined) settings.contextLimit = state.contextLimit;
  if (state.requestTimeoutMs !== undefined) settings.requestTimeoutMs = state.requestTimeoutMs;
  if (state.retryCount !== undefined) settings.retryCount = state.retryCount;
  if (state.sendKey !== undefined) settings.sendKey = state.sendKey;
  if (state.chatFontScale !== undefined) settings.chatFontScale = state.chatFontScale;
  if (state.defaultAgentMode !== undefined) settings.defaultAgentMode = state.defaultAgentMode;
  if (state.defaultReplyLength !== undefined) settings.defaultReplyLength = state.defaultReplyLength;
  if (state.language !== undefined) settings.language = state.language;
  if (state.features !== undefined) settings.features = { ...state.features };
  if (state.promptConfig !== undefined) {
    settings.promptConfig = {
      ...state.promptConfig,
      sections: { ...state.promptConfig.sections },
    };
  }
  if (state.capabilities !== undefined) settings.capabilities = { ...state.capabilities };
  if (state.priceOverrides !== undefined) settings.priceOverrides = { ...state.priceOverrides };
  return settings;
}

export function createBackup(state: BackupStateLike, now = Date.now()): BackupPayload {
  return {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: now,
    // 密钥不在状态树里，这里天然导出不到
    providers: state.providers.map((provider) => ({ ...provider, hasKey: false })),
    agents: state.agents,
    conversations: state.conversations,
    usageLog: state.usageLog ?? [],
    settings: pickSettings(state),
  };
}

export function serializeBackup(state: BackupStateLike, now = Date.now()): string {
  return JSON.stringify(createBackup(state, now), null, 2);
}

export type ParseResult = { ok: true; payload: BackupPayload } | { ok: false; error: string };

function isArrayOf<T>(value: unknown, predicate: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(predicate);
}

function isMessage(value: unknown): value is Message {
  const m = value as Message;
  return (
    typeof m?.id === 'string' &&
    typeof m?.content === 'string' &&
    typeof m?.createdAt === 'number' &&
    (m.role === 'user' || m.role === 'assistant' || m.role === 'system')
  );
}

function isConversation(value: unknown): value is Conversation {
  const c = value as Conversation;
  return (
    typeof c?.id === 'string' &&
    typeof c?.agentId === 'string' &&
    typeof c?.title === 'string' &&
    isArrayOf(c?.messages, isMessage)
  );
}

function isAgent(value: unknown): value is Agent {
  const a = value as Agent;
  return (
    typeof a?.id === 'string' &&
    typeof a?.name === 'string' &&
    typeof a?.persona === 'string' &&
    (a.gender === 'female' || a.gender === 'male' || a.gender === 'nonbinary' || a.gender === 'unspecified')
  );
}

function isProvider(value: unknown): value is ProviderConfig {
  const p = value as ProviderConfig;
  return (
    typeof p?.id === 'string' &&
    typeof p?.baseUrl === 'string' &&
    typeof p?.model === 'string' &&
    (p.kind === 'openai' || p.kind === 'anthropic')
  );
}

/** 解析并校验备份文件；宁可拒绝也不要导入半个坏数据 */
export function parseBackup(raw: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: '不是合法的 JSON 文件。' };
  }

  const payload = json as Partial<BackupPayload>;
  if (payload?.kind !== BACKUP_KIND) {
    return { ok: false, error: '这不是 Saccharin 的备份文件。' };
  }
  if (typeof payload.version !== 'number' || payload.version > BACKUP_VERSION) {
    return { ok: false, error: '备份版本比当前应用新，请先升级应用。' };
  }
  if (!isArrayOf(payload.agents, isAgent)) {
    return { ok: false, error: '备份里的智能体数据不完整。' };
  }
  if (!isArrayOf(payload.conversations, isConversation)) {
    return { ok: false, error: '备份里的对话数据不完整。' };
  }
  if (payload.providers !== undefined && !isArrayOf(payload.providers, isProvider)) {
    return { ok: false, error: '备份里的接口数据不完整。' };
  }

  return {
    ok: true,
    payload: {
      kind: BACKUP_KIND,
      version: payload.version,
      exportedAt: payload.exportedAt ?? Date.now(),
      agents: payload.agents,
      conversations: payload.conversations,
      providers: payload.providers ?? [],
      usageLog: Array.isArray(payload.usageLog) ? payload.usageLog : [],
      // 设置只做宽松校验，具体字段在应用时逐个归一化（缺项保持本地值）
      settings:
        payload.settings && typeof payload.settings === 'object'
          ? (payload.settings as BackupSettings)
          : undefined,
    },
  };
}

export interface MergeResult {
  agents: Agent[];
  conversations: Conversation[];
  providers: ProviderConfig[];
  usageLog: UsageEntry[];
  addedAgents: number;
  addedConversations: number;
  addedProviders: number;
  addedUsage: number;
  /** 备份里带了全局设置时原样透出，由调用方归一化后应用 */
  settings?: BackupSettings;
}

/**
 * 合并而不是覆盖：同 id 保留本地，避免导入把当前正在编辑的内容冲掉。
 */
export function mergeBackup(current: BackupStateLike, incoming: BackupPayload): MergeResult {
  const agentIds = new Set(current.agents.map((a) => a.id));
  const conversationIds = new Set(current.conversations.map((c) => c.id));
  const providerIds = new Set(current.providers.map((p) => p.id));
  const usageIds = new Set((current.usageLog ?? []).map((entry) => entry.id));

  const newAgents = incoming.agents.filter((a) => !agentIds.has(a.id));
  const newConversations = incoming.conversations.filter((c) => !conversationIds.has(c.id));
  const newProviders = incoming.providers.filter((p) => !providerIds.has(p.id));
  const newUsage = (incoming.usageLog ?? []).filter((entry) => !usageIds.has(entry.id));

  return {
    agents: [...current.agents, ...newAgents],
    conversations: [...current.conversations, ...newConversations],
    providers: [...current.providers, ...newProviders],
    usageLog: [...(current.usageLog ?? []), ...newUsage],
    addedAgents: newAgents.length,
    addedConversations: newConversations.length,
    addedProviders: newProviders.length,
    addedUsage: newUsage.length,
    settings: incoming.settings,
  };
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function clampInt(value: unknown, min: number, max: number): number | undefined {
  if (!isFiniteNumber(value)) return undefined;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * 导入时对设置做归一化：非法值直接丢弃（保持本地现值），
 * 避免手改过的备份把应用写成不可用状态。
 */
export function normalizeBackupSettings(input: BackupSettings | undefined): BackupSettings {
  if (!input || typeof input !== 'object') return {};
  const out: BackupSettings = {};

  const contextLimit = clampInt(input.contextLimit, 0, 400);
  if (contextLimit !== undefined) out.contextLimit = contextLimit;
  const timeout = clampInt(input.requestTimeoutMs, 5_000, 600_000);
  if (timeout !== undefined) out.requestTimeoutMs = timeout;
  const retry = clampInt(input.retryCount, 0, 3);
  if (retry !== undefined) out.retryCount = retry;

  if (input.sendKey === 'enter' || input.sendKey === 'mod-enter') out.sendKey = input.sendKey;
  if (
    input.chatFontScale === 'small' ||
    input.chatFontScale === 'medium' ||
    input.chatFontScale === 'large'
  ) {
    out.chatFontScale = input.chatFontScale;
  }
  if (
    input.defaultAgentMode === 'manual' ||
    input.defaultAgentMode === 'assisted' ||
    input.defaultAgentMode === 'auto'
  ) {
    out.defaultAgentMode = input.defaultAgentMode;
  }
  if (
    input.defaultReplyLength === 'short' ||
    input.defaultReplyLength === 'medium' ||
    input.defaultReplyLength === 'long'
  ) {
    out.defaultReplyLength = input.defaultReplyLength;
  }
  if (input.language === 'zh' || input.language === 'en') out.language = input.language;

  if (input.features) out.features = normalizeFeatures(input.features);
  if (input.promptConfig) out.promptConfig = normalizePromptConfig(input.promptConfig);
  if (input.capabilities) out.capabilities = normalizeCapabilities(input.capabilities);

  if (input.priceOverrides && typeof input.priceOverrides === 'object') {
    const overrides: Record<string, { input: number; output: number }> = {};
    for (const [model, price] of Object.entries(input.priceOverrides)) {
      if (
        model &&
        price &&
        isFiniteNumber(price.input) &&
        price.input >= 0 &&
        isFiniteNumber(price.output) &&
        price.output >= 0
      ) {
        overrides[model] = { input: price.input, output: price.output };
      }
    }
    out.priceOverrides = overrides;
  }

  if (input.activeProviderId === null || typeof input.activeProviderId === 'string') {
    out.activeProviderId = input.activeProviderId;
  }
  return out;
}

/** 单段对话导出为 Markdown，方便贴到别处存档 */
export function conversationToMarkdown(conversation: Conversation, agent: Agent | undefined): string {
  const lines: string[] = [];
  const title = conversation.title || '未命名对话';
  lines.push(`# ${title}`);
  lines.push('');
  if (agent) lines.push(`> 智能体：${agent.name}${agent.tagline ? ` · ${agent.tagline}` : ''}`);
  lines.push(`> 导出时间：${new Date().toLocaleString()}`);
  lines.push('');

  for (const message of conversation.messages) {
    if (!message.content.trim()) continue;
    const who =
      message.role === 'user'
        ? '我'
        : message.meta?.authoredByUser
          ? `${agent?.name ?? '角色'}（代笔）`
          : (agent?.name ?? 'AI');
    lines.push(`**${who}**：${message.content.trim()}`);
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}
