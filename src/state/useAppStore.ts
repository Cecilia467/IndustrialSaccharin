import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { createId } from '@/core/ids';
import type { BackupPayload } from '@/core/backup';
import { mergeBackup, normalizeBackupSettings } from '@/core/backup';
import { trimUsageLog } from '@/core/usage';
import { DEFAULT_FEATURES, normalizeFeatures, type FeatureKey, type FeatureFlags } from '@/core/features';
import {
  DEFAULT_CAPABILITIES,
  normalizeCapabilities,
  type CapabilityKey,
  type Capabilities,
  type ThinkingEffort,
} from '@/core/capabilities';
import {
  DEFAULT_PROMPT_CONFIG,
  normalizePromptConfig,
  type PromptConfig,
  type PromptConfigPatch,
} from '@/core/prompt-config';
import type { ModelPrice } from '@/core/pricing';
import type { Locale } from '@/i18n/strings';
import type {
  Agent,
  Conversation,
  DriveMode,
  Message,
  ProviderConfig,
  ReplyLength,
  UsageEntry,
} from '@/core/types';
import type { AgentDraft } from '@/features/agents/draft';
import { STORAGE_KEY } from '@/services/storage';
import { mark } from '@/services/perf';
import { STATE_VERSION, migratePersisted } from './migrations';
import { deleteApiKey, saveApiKey } from '@/services/vault';

interface AppState {
  hydrated: boolean;
  providers: ProviderConfig[];
  activeProviderId: string | null;
  agents: Agent[];
  conversations: Conversation[];
  /** 每次请求最多携带多少条历史（0 = 不限） */
  contextLimit: number;
  /** 单次请求超时（毫秒） */
  requestTimeoutMs: number;
  /** 自动重试次数（仅限未输出内容时） */
  retryCount: number;
  /** 回车发送还是 ⌘/Ctrl+回车发送 */
  sendKey: 'enter' | 'mod-enter';
  /** 聊天正文字号 */
  chatFontScale: 'small' | 'medium' | 'large';
  /** 新建角色时的默认模式 */
  defaultAgentMode: DriveMode;
  /** 新建角色时的默认回复篇幅 */
  defaultReplyLength: ReplyLength;
  /** 界面语言 */
  language: Locale;
  /** 可选功能开关（设置 → 功能） */
  features: FeatureFlags;
  /** 提示词配置（设置 → 提示词）：全局前后缀、自定义说话方式、段落开关 */
  promptConfig: PromptConfig;
  /** 模型能力开关（设置 → 能力）：流式、思考、多模态 */
  capabilities: Capabilities;
  /** 独立用量流水，清空对话不受影响 */
  usageLog: UsageEntry[];
  /** 用户填写的模型单价（美元 / 百万 token）；没有内置表，未填写的模型不计价 */
  priceOverrides: Record<string, ModelPrice>;

  setHydrated: (value: boolean) => void;
  setContextLimit: (limit: number) => void;
  setRequestTimeout: (ms: number) => void;
  setRetryCount: (count: number) => void;
  setSendKey: (value: 'enter' | 'mod-enter') => void;
  setChatFontScale: (value: 'small' | 'medium' | 'large') => void;
  setDefaultAgentMode: (value: DriveMode) => void;
  setDefaultReplyLength: (value: ReplyLength) => void;
  setLanguage: (value: Locale) => void;
  setFeature: (key: FeatureKey, enabled: boolean) => void;
  resetFeatures: () => void;
  setPromptConfig: (patch: PromptConfigPatch) => void;
  resetPromptConfig: () => void;
  setCapability: (key: CapabilityKey, enabled: boolean) => void;
  setThinkingEffort: (effort: ThinkingEffort) => void;
  resetCapabilities: () => void;
  recordUsage: (entry: UsageEntry) => void;
  clearUsageLog: () => void;
  setPriceOverride: (model: string, price: ModelPrice | null) => void;

  addProvider: (provider: ProviderConfig, apiKey: string) => Promise<void>;
  updateProvider: (id: string, patch: Partial<ProviderConfig>, apiKey?: string) => Promise<void>;
  removeProvider: (id: string) => Promise<void>;
  setActiveProvider: (id: string | null) => void;

  createAgent: (draft: AgentDraft) => string;
  updateAgent: (id: string, patch: Partial<Agent>) => void;
  duplicateAgent: (id: string) => string | null;
  removeAgent: (id: string) => void;

  createConversation: (agentId: string, mode?: DriveMode) => string;
  deleteConversation: (id: string) => void;
  deleteConversations: (ids: string[]) => void;
  togglePin: (id: string) => void;
  setConversationMode: (id: string, mode: DriveMode) => void;
  /** 会话级接口覆盖；传 null 表示跟随智能体 / 默认 */
  setConversationProvider: (id: string, providerId: string | null) => void;
  renameConversation: (id: string, title: string) => void;

  appendMessage: (conversationId: string, message: Message) => void;
  updateMessage: (conversationId: string, messageId: string, patch: Partial<Message>) => void;
  removeMessage: (conversationId: string, messageId: string) => void;
  /** 删除某条消息及其之后的所有消息（编辑重发 / 重新生成用） */
  deleteMessagesFrom: (conversationId: string, messageId: string) => void;
  clearMessages: (conversationId: string) => void;
  /** 打开会话 / 收到新消息时标记已读 */
  markRead: (conversationId: string) => void;

  applyImport: (payload: BackupPayload) => {
    agents: number;
    conversations: number;
    providers: number;
    /** 备份里带了全局设置并已应用 */
    settings: boolean;
  };
  resetAll: () => Promise<void>;
}

const now = () => Date.now();

function touch(conversation: Conversation, patch: Partial<Conversation> = {}): Conversation {
  return { ...conversation, ...patch, updatedAt: now() };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      providers: [],
      activeProviderId: null,
      agents: [],
      conversations: [],
      contextLimit: 40,
      requestTimeoutMs: 120_000,
      retryCount: 2,
      sendKey: 'enter',
      chatFontScale: 'medium',
      defaultAgentMode: 'auto',
      defaultReplyLength: 'medium',
      language: 'zh',
      features: { ...DEFAULT_FEATURES },
      promptConfig: { ...DEFAULT_PROMPT_CONFIG, sections: { ...DEFAULT_PROMPT_CONFIG.sections } },
      capabilities: { ...DEFAULT_CAPABILITIES },
      usageLog: [],
      priceOverrides: {},

      setHydrated: (value) => set({ hydrated: value }),
      setContextLimit: (limit) => set({ contextLimit: Math.max(0, Math.round(limit)) }),
      setRequestTimeout: (ms) => set({ requestTimeoutMs: Math.max(5_000, Math.round(ms)) }),
      setRetryCount: (count) => set({ retryCount: Math.min(3, Math.max(0, Math.round(count))) }),
      setSendKey: (value) => set({ sendKey: value }),
      setChatFontScale: (value) => set({ chatFontScale: value }),
      setDefaultAgentMode: (value) => set({ defaultAgentMode: value }),
      setDefaultReplyLength: (value) => set({ defaultReplyLength: value }),
      setLanguage: (value) => set({ language: value }),
      setFeature: (key, enabled) => set((state) => ({ features: { ...state.features, [key]: enabled } })),
      resetFeatures: () => set({ features: normalizeFeatures(undefined) }),
      setPromptConfig: (patch) =>
        set((state) => ({
          promptConfig: normalizePromptConfig({
            ...state.promptConfig,
            ...patch,
            sections: { ...state.promptConfig.sections, ...(patch.sections ?? {}) },
          }),
        })),
      resetPromptConfig: () => set({ promptConfig: normalizePromptConfig(undefined) }),
      setCapability: (key, enabled) =>
        set((state) => ({ capabilities: { ...state.capabilities, [key]: enabled } })),
      setThinkingEffort: (effort) =>
        set((state) => ({ capabilities: { ...state.capabilities, thinkingEffort: effort } })),
      resetCapabilities: () => set({ capabilities: normalizeCapabilities(undefined) }),
      recordUsage: (entry) => set((state) => ({ usageLog: trimUsageLog([...state.usageLog, entry]) })),
      clearUsageLog: () => set({ usageLog: [] }),
      setPriceOverride: (model, price) =>
        set((state) => {
          const next = { ...state.priceOverrides };
          if (price) next[model] = price;
          else delete next[model];
          return { priceOverrides: next };
        }),

      addProvider: async (provider, apiKey) => {
        await saveApiKey(provider.id, apiKey);
        set((state) => ({
          providers: [...state.providers, { ...provider, hasKey: Boolean(apiKey.trim()) }],
          activeProviderId: state.activeProviderId ?? provider.id,
        }));
      },

      updateProvider: async (id, patch, apiKey) => {
        if (apiKey !== undefined) {
          await saveApiKey(id, apiKey);
          patch = { ...patch, hasKey: Boolean(apiKey.trim()) };
        }
        set((state) => ({
          providers: state.providers.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now() } : p)),
        }));
      },

      removeProvider: async (id) => {
        await deleteApiKey(id);
        set((state) => {
          const providers = state.providers.filter((p) => p.id !== id);
          const activeProviderId =
            state.activeProviderId === id ? (providers[0]?.id ?? null) : state.activeProviderId;
          return { providers, activeProviderId };
        });
      },

      setActiveProvider: (id) => set({ activeProviderId: id }),

      createAgent: (draft) => {
        const id = createId('agent');
        const current = now();
        const agent: Agent = {
          ...draft,
          id,
          createdAt: current,
          updatedAt: current,
        };
        set((state) => ({ agents: [agent, ...state.agents] }));
        return id;
      },

      updateAgent: (id, patch) =>
        set((state) => ({
          agents: state.agents.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: now() } : a)),
        })),

      duplicateAgent: (id) => {
        const source = get().agents.find((a) => a.id === id);
        if (!source) return null;
        const current = now();
        const copy: Agent = {
          ...source,
          id: createId('agent'),
          name: `${source.name} 副本`,
          createdAt: current,
          updatedAt: current,
        };
        set((state) => ({ agents: [copy, ...state.agents] }));
        return copy.id;
      },

      removeAgent: (id) => {
        set((state) => ({
          agents: state.agents.filter((a) => a.id !== id),
          conversations: state.conversations.filter((c) => c.agentId !== id),
        }));
      },

      createConversation: (agentId, mode) => {
        const agent = get().agents.find((a) => a.id === agentId);
        const conversationId = createId('conv');
        const current = now();
        const conversation: Conversation = {
          id: conversationId,
          agentId,
          title: agent ? `与${agent.name}的对话` : '新的对话',
          mode: mode ?? agent?.defaultMode ?? 'auto',
          messages:
            agent && agent.greeting.trim()
              ? [
                  {
                    id: createId('msg'),
                    conversationId,
                    role: 'assistant',
                    content: agent.greeting.trim(),
                    createdAt: current,
                    status: 'done',
                    meta: { mode: mode ?? agent.defaultMode },
                  },
                ]
              : [],
          createdAt: current,
          updatedAt: current,
          pinned: false,
          lastReadAt: current,
        };
        set((state) => ({ conversations: [conversation, ...state.conversations] }));
        return conversationId;
      },

      deleteConversation: (id) =>
        set((state) => ({ conversations: state.conversations.filter((c) => c.id !== id) })),

      deleteConversations: (ids) => {
        const removing = new Set(ids);
        set((state) => ({
          conversations: state.conversations.filter((c) => !removing.has(c.id)),
        }));
      },

      togglePin: (id) =>
        set((state) => ({
          conversations: state.conversations.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)),
        })),

      setConversationProvider: (id, providerId) =>
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === id ? { ...c, providerId: providerId ?? undefined } : c,
          ),
        })),

      setConversationMode: (id, mode) =>
        set((state) => ({
          conversations: state.conversations.map((c) => (c.id === id ? { ...c, mode } : c)),
        })),

      renameConversation: (id, title) =>
        set((state) => ({
          conversations: state.conversations.map((c) => (c.id === id ? { ...c, title } : c)),
        })),

      appendMessage: (conversationId, message) =>
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId ? touch(c, { messages: [...c.messages, message] }) : c,
          ),
        })),

      updateMessage: (conversationId, messageId, patch) =>
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId
              ? touch(c, {
                  messages: c.messages.map((m) => (m.id === messageId ? { ...m, ...patch } : m)),
                })
              : c,
          ),
        })),

      removeMessage: (conversationId, messageId) =>
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId
              ? touch(c, { messages: c.messages.filter((m) => m.id !== messageId) })
              : c,
          ),
        })),

      deleteMessagesFrom: (conversationId, messageId) =>
        set((state) => ({
          conversations: state.conversations.map((c) => {
            if (c.id !== conversationId) return c;
            const index = c.messages.findIndex((m) => m.id === messageId);
            if (index < 0) return c;
            return touch(c, { messages: c.messages.slice(0, index) });
          }),
        })),

      markRead: (conversationId) =>
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId ? { ...c, lastReadAt: Date.now() } : c,
          ),
        })),

      clearMessages: (conversationId) =>
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId ? touch(c, { messages: [] }) : c,
          ),
        })),

      applyImport: (payload) => {
        const current = get();
        const merged = mergeBackup(
          {
            agents: current.agents,
            conversations: current.conversations,
            providers: current.providers,
            usageLog: current.usageLog,
          },
          payload,
        );
        // 备份里带了全局设置就一并恢复；旧备份没有这一段，保持本地现值
        const settings = normalizeBackupSettings(merged.settings);
        const hasSettings = Object.keys(settings).length > 0;
        const incomingProviderId =
          typeof settings.activeProviderId === 'string' &&
          merged.providers.some((provider) => provider.id === settings.activeProviderId)
            ? settings.activeProviderId
            : undefined;

        set({
          agents: merged.agents,
          conversations: merged.conversations,
          providers: merged.providers,
          usageLog: merged.usageLog,
          activeProviderId: incomingProviderId ?? current.activeProviderId ?? merged.providers[0]?.id ?? null,
          ...(settings.contextLimit !== undefined ? { contextLimit: settings.contextLimit } : {}),
          ...(settings.requestTimeoutMs !== undefined ? { requestTimeoutMs: settings.requestTimeoutMs } : {}),
          ...(settings.retryCount !== undefined ? { retryCount: settings.retryCount } : {}),
          ...(settings.sendKey !== undefined ? { sendKey: settings.sendKey } : {}),
          ...(settings.chatFontScale !== undefined ? { chatFontScale: settings.chatFontScale } : {}),
          ...(settings.defaultAgentMode !== undefined ? { defaultAgentMode: settings.defaultAgentMode } : {}),
          ...(settings.defaultReplyLength !== undefined
            ? { defaultReplyLength: settings.defaultReplyLength }
            : {}),
          ...(settings.language !== undefined ? { language: settings.language } : {}),
          ...(settings.features !== undefined ? { features: settings.features } : {}),
          ...(settings.promptConfig !== undefined ? { promptConfig: settings.promptConfig } : {}),
          ...(settings.capabilities !== undefined ? { capabilities: settings.capabilities } : {}),
          ...(settings.priceOverrides !== undefined ? { priceOverrides: settings.priceOverrides } : {}),
        });
        return {
          agents: merged.addedAgents,
          conversations: merged.addedConversations,
          providers: merged.addedProviders,
          settings: hasSettings,
        };
      },

      resetAll: async () => {
        await AsyncStorage.removeItem(STORAGE_KEY);
        set({
          providers: [],
          activeProviderId: null,
          agents: [],
          conversations: [],
          contextLimit: 40,
          requestTimeoutMs: 120_000,
          retryCount: 2,
          sendKey: 'enter',
          chatFontScale: 'medium',
          defaultAgentMode: 'auto',
          defaultReplyLength: 'medium',
          language: 'zh',
          features: { ...DEFAULT_FEATURES },
          promptConfig: normalizePromptConfig(undefined),
          capabilities: { ...DEFAULT_CAPABILITIES },
          usageLog: [],
          priceOverrides: {},
        });
      },
    }),
    {
      name: STORAGE_KEY,
      version: STATE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        providers: state.providers,
        activeProviderId: state.activeProviderId,
        agents: state.agents,
        conversations: state.conversations,
        contextLimit: state.contextLimit,
        requestTimeoutMs: state.requestTimeoutMs,
        retryCount: state.retryCount,
        sendKey: state.sendKey,
        chatFontScale: state.chatFontScale,
        defaultAgentMode: state.defaultAgentMode,
        defaultReplyLength: state.defaultReplyLength,
        language: state.language,
        features: state.features,
        promptConfig: state.promptConfig,
        capabilities: state.capabilities,
        usageLog: state.usageLog,
        priceOverrides: state.priceOverrides,
      }),
      onRehydrateStorage: () => (state) => {
        mark('store');
        state?.setHydrated(true);
      },
      migrate: (persisted, version) => migratePersisted(persisted, version) as unknown as AppState,
    },
  ),
);

/* ------------------------------ 选择器 ------------------------------ */

export const selectAgent = (agentId: string) => (state: AppState) =>
  state.agents.find((a) => a.id === agentId);

export const selectConversation = (conversationId: string) => (state: AppState) =>
  state.conversations.find((c) => c.id === conversationId);

export const selectActiveProvider = (state: AppState): ProviderConfig | null => {
  if (state.activeProviderId) {
    const found = state.providers.find((p) => p.id === state.activeProviderId);
    if (found) return found;
  }
  return state.providers[0] ?? null;
};

/** 会话列表排序：置顶优先，其余按最近更新 */
export function sortConversations(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function lastMessageOf(conversation: Conversation): Message | undefined {
  return conversation.messages[conversation.messages.length - 1];
}
