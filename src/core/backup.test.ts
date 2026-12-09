import { describe, expect, it } from 'vitest';

import type { Agent, Conversation, ProviderConfig } from './types';
import {
  BACKUP_KIND,
  conversationToMarkdown,
  createBackup,
  mergeBackup,
  normalizeBackupSettings,
  parseBackup,
} from './backup';

const agent: Agent = {
  id: 'a1',
  name: '糖精',
  gender: 'female',
  tagline: '夜班',
  persona: '便利店',
  greeting: '',
  temperature: 0.8,
  defaultMode: 'auto',
  createdAt: 0,
  updatedAt: 0,
};

const provider: ProviderConfig = {
  id: 'p1',
  kind: 'openai',
  label: '本地',
  baseUrl: 'http://localhost/v1',
  model: 'mock',
  temperature: 0.7,
  maxTokens: 1024,
  hasKey: true,
  createdAt: 0,
  updatedAt: 0,
};

const conversation: Conversation = {
  id: 'c1',
  agentId: 'a1',
  title: '测试对话',
  mode: 'auto',
  messages: [
    { id: 'm1', conversationId: 'c1', role: 'user', content: '在吗', createdAt: 1, status: 'done' },
    {
      id: 'm2',
      conversationId: 'c1',
      role: 'assistant',
      content: '在',
      createdAt: 2,
      status: 'done',
      meta: { mode: 'auto' },
    },
  ],
  createdAt: 0,
  updatedAt: 2,
  pinned: false,
};

describe('createBackup / parseBackup', () => {
  it('导出的备份不包含密钥标记', () => {
    const payload = createBackup({ agents: [agent], conversations: [conversation], providers: [provider] });
    expect(payload.kind).toBe(BACKUP_KIND);
    expect(payload.providers[0]?.hasKey).toBe(false);
    expect(JSON.stringify(payload)).not.toContain('apiKey');
  });

  it('附带用量流水，且旧备份缺字段时按空数组处理', () => {
    const payload = createBackup({
      agents: [],
      conversations: [],
      providers: [],
      usageLog: [{ id: 'u1', at: 1, model: 'm', tokens: 5 }],
    });
    expect(payload.usageLog).toHaveLength(1);

    const legacy = parseBackup(
      JSON.stringify({ kind: BACKUP_KIND, version: 1, agents: [], conversations: [] }),
    );
    expect(legacy.ok && legacy.payload.usageLog).toEqual([]);
  });

  it('能解析自己导出的 JSON', () => {
    const raw = JSON.stringify(
      createBackup({ agents: [agent], conversations: [conversation], providers: [provider] }),
    );
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.agents).toHaveLength(1);
      expect(parsed.payload.conversations[0]?.messages).toHaveLength(2);
    }
  });

  it('拒绝非 JSON / 非本应用 / 坏结构', () => {
    expect(parseBackup('not json').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ kind: 'other' })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ kind: BACKUP_KIND, version: 1, agents: [{ id: 1 }] })).ok).toBe(
      false,
    );
  });

  it('拒绝来自更高版本的备份', () => {
    const raw = JSON.stringify({ kind: BACKUP_KIND, version: 99, agents: [], conversations: [] });
    const result = parseBackup(raw);
    expect(result.ok).toBe(false);
  });

  it('兼容 v1 备份（没有 usageLog 字段）', () => {
    const raw = JSON.stringify({ kind: BACKUP_KIND, version: 1, agents: [], conversations: [] });
    const result = parseBackup(raw);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.payload.usageLog).toEqual([]);
  });
});

describe('mergeBackup', () => {
  it('同 id 保留本地，只追加新的', () => {
    const incoming = {
      kind: BACKUP_KIND as typeof BACKUP_KIND,
      version: 1,
      exportedAt: 0,
      agents: [agent, { ...agent, id: 'a2', name: '老陈' }],
      conversations: [conversation],
      providers: [{ ...provider, id: 'p2' }],
    };

    const merged = mergeBackup(
      { agents: [agent], conversations: [conversation], providers: [provider] },
      incoming,
    );

    expect(merged.agents).toHaveLength(2);
    expect(merged.addedAgents).toBe(1);
    expect(merged.conversations).toHaveLength(1);
    expect(merged.addedConversations).toBe(0);
    expect(merged.providers).toHaveLength(2);
  });

  it('用量流水按 id 去重后合并', () => {
    const usage = { id: 'u1', at: 1, model: 'm', tokens: 10 };
    const merged = mergeBackup(
      { agents: [], conversations: [], providers: [], usageLog: [usage] },
      {
        kind: BACKUP_KIND,
        version: 1,
        exportedAt: 0,
        agents: [],
        conversations: [],
        providers: [],
        usageLog: [usage, { ...usage, id: 'u2', tokens: 20 }],
      },
    );

    expect(merged.usageLog).toHaveLength(2);
    expect(merged.addedUsage).toBe(1);
    expect(merged.usageLog[1]?.tokens).toBe(20);
  });
});

describe('conversationToMarkdown', () => {
  it('包含角色名与双方内容', () => {
    const markdown = conversationToMarkdown(conversation, agent);
    expect(markdown).toContain('# 测试对话');
    expect(markdown).toContain('智能体：糖精');
    expect(markdown).toContain('**我**：在吗');
    expect(markdown).toContain('**糖精**：在');
  });

  it('代笔消息标注来源', () => {
    const manual: Conversation = {
      ...conversation,
      messages: [
        {
          id: 'm3',
          conversationId: 'c1',
          role: 'assistant',
          content: '我替你说了',
          createdAt: 3,
          status: 'done',
          meta: { mode: 'manual', authoredByUser: true },
        },
      ],
    };
    expect(conversationToMarkdown(manual, agent)).toContain('糖精（代笔）');
  });
});

describe('全局设置随备份导出 / 导入', () => {
  const settings = {
    contextLimit: 20,
    requestTimeoutMs: 60000,
    retryCount: 1,
    sendKey: 'mod-enter' as const,
    chatFontScale: 'large' as const,
    defaultAgentMode: 'assisted' as const,
    defaultReplyLength: 'long' as const,
    language: 'en' as const,
    features: { markdown: false },
    capabilities: { streaming: false, thinking: true, thinkingEffort: 'high' as const },
    priceOverrides: { 'mock-chat': { input: 1, output: 2 } },
    activeProviderId: 'p1',
  };

  it('导出时带上所有设置', () => {
    const payload = createBackup({
      agents: [agent],
      conversations: [conversation],
      providers: [provider],
      ...settings,
    } as never);
    expect(payload.version).toBeGreaterThanOrEqual(3);
    expect(payload.settings?.contextLimit).toBe(20);
    expect(payload.settings?.language).toBe('en');
    expect(payload.settings?.capabilities?.thinking).toBe(true);
    expect(payload.settings?.priceOverrides?.['mock-chat']).toEqual({ input: 1, output: 2 });
  });

  it('解析后设置原样保留，旧备份没有设置则为 undefined', () => {
    const raw = JSON.stringify(
      createBackup({ agents: [], conversations: [], providers: [], ...settings } as never),
    );
    const parsed = parseBackup(raw);
    expect(parsed.ok && parsed.payload.settings?.sendKey).toBe('mod-enter');

    const legacy = parseBackup(
      JSON.stringify({ kind: BACKUP_KIND, version: 2, agents: [], conversations: [] }),
    );
    expect(legacy.ok && legacy.payload.settings).toBeUndefined();
  });

  it('导入时丢弃非法设置值，保留合法的', () => {
    const normalized = normalizeBackupSettings({
      contextLimit: -5,
      retryCount: 99,
      language: 'jp' as never,
      sendKey: 'space' as never,
      chatFontScale: 'huge' as never,
      features: { markdown: false } as never,
      priceOverrides: { bad: { input: -1, output: 2 }, good: { input: 3, output: 4 } },
    });
    expect(normalized.contextLimit).toBe(0);
    expect(normalized.retryCount).toBe(3);
    expect(normalized.language).toBeUndefined();
    expect(normalized.sendKey).toBeUndefined();
    expect(normalized.chatFontScale).toBeUndefined();
    expect(normalized.features?.markdown).toBe(false);
    expect(normalized.priceOverrides).toEqual({ good: { input: 3, output: 4 } });
  });

  it('mergeBackup 把设置透出给调用方', () => {
    const merged = mergeBackup(
      { agents: [], conversations: [], providers: [] },
      {
        kind: BACKUP_KIND,
        version: 3,
        exportedAt: 0,
        agents: [],
        conversations: [],
        providers: [],
        settings: { language: 'en' },
      },
    );
    expect(merged.settings?.language).toBe('en');
  });
});
