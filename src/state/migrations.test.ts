import { describe, expect, it } from 'vitest';

import { DEFAULT_FEATURES } from '@/core/features';
import type { Conversation, Message } from '@/core/types';
import { STATE_VERSION, backfillUsageLog, migratePersisted } from './migrations';

function message(partial: Partial<Message> & { id: string; createdAt: number }): Message {
  return {
    conversationId: 'c1',
    role: 'assistant',
    content: '内容',
    status: 'done',
    ...partial,
  };
}

function conversation(messages: Message[]): Conversation {
  return {
    id: 'c1',
    agentId: 'a1',
    title: '测试',
    mode: 'auto',
    messages,
    createdAt: 0,
    updatedAt: 0,
    pinned: false,
  };
}

describe('backfillUsageLog', () => {
  it('只回填有 token 的模型回复', () => {
    const entries = backfillUsageLog([
      conversation([
        message({ id: 'm1', createdAt: 1000, meta: { mode: 'auto', tokens: 30, model: 'gpt' } }),
        message({ id: 'm2', createdAt: 2000, meta: { mode: 'manual', authoredByUser: true } }),
        message({ id: 'm3', createdAt: 3000, meta: { mode: 'auto', stopped: true, tokens: 10 } }),
        message({ id: 'm4', createdAt: 4000, role: 'user', meta: { mode: 'auto' } }),
        message({ id: 'm5', createdAt: 5000, meta: { mode: 'auto' } }),
      ]),
    ]);

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ id: 'legacy:m1', tokens: 30, model: 'gpt', at: 1000 });
  });

  it('没有会话时返回空数组', () => {
    expect(backfillUsageLog(undefined)).toEqual([]);
  });
});

describe('migratePersisted', () => {
  it('v1 升级会补齐 contextLimit 与 usageLog', () => {
    const migrated = migratePersisted(
      {
        agents: [],
        conversations: [
          conversation([message({ id: 'm1', createdAt: 1000, meta: { mode: 'auto', tokens: 12 } })]),
        ],
      },
      1,
    );

    expect(migrated.contextLimit).toBe(40);
    expect(migrated.usageLog).toHaveLength(1);
    expect(migrated.requestTimeoutMs).toBe(120_000);
  });

  it('v2 升级只补 requestTimeoutMs，不动已有账本', () => {
    const migrated = migratePersisted(
      {
        agents: [],
        conversations: [],
        contextLimit: 20,
        usageLog: [{ id: 'u1', at: 1, model: 'm', tokens: 9 }],
      },
      2,
    );

    expect(migrated.requestTimeoutMs).toBe(120_000);
    expect(migrated.contextLimit).toBe(20);
    expect(migrated.usageLog).toHaveLength(1);
  });

  it('v1 升级会清掉废弃的头像与配色字段', () => {
    const migrated = migratePersisted(
      {
        agents: [{ id: 'a1', name: '糖精', accent: 'saccharin', avatarEmoji: '🍬', builtIn: true }],
        conversations: [],
      },
      1,
    );

    const agent = migrated.agents?.[0];
    expect(agent).toBeTruthy();
    expect(agent).not.toHaveProperty('accent');
    expect(agent).not.toHaveProperty('avatarEmoji');
    expect(agent).not.toHaveProperty('builtIn');
    expect(agent?.name).toBe('糖精');
  });

  it('已经是当前版本时原样返回，不重复回填', () => {
    const state = { contextLimit: 20, usageLog: [], conversations: [] };
    const migrated = migratePersisted(state, STATE_VERSION);
    expect(migrated.contextLimit).toBe(20);
    expect(migrated.usageLog).toEqual([]);
  });

  it('保留已有的账本与上下文设置', () => {
    const migrated = migratePersisted(
      {
        contextLimit: 80,
        usageLog: [{ id: 'u1', at: 1, model: 'm', tokens: 5 }],
        agents: [],
        conversations: [],
      },
      1,
    );
    expect(migrated.contextLimit).toBe(80);
    expect(migrated.usageLog).toHaveLength(1);
  });

  it('v3 升级给旧会话补 lastReadAt（按已读处理）', () => {
    const migrated = migratePersisted({ conversations: [{ ...conversation([]), updatedAt: 777 }] }, 3);
    expect(migrated.conversations?.[0]?.lastReadAt).toBe(777);
  });

  it('v4 升级补上 priceOverrides', () => {
    const migrated = migratePersisted({ conversations: [], usageLog: [] }, 4);
    expect(migrated.priceOverrides).toEqual({});
  });

  it('v5 升级补上重试与快捷键设置', () => {
    const migrated = migratePersisted({ conversations: [], usageLog: [] }, 5);
    expect(migrated.retryCount).toBe(2);
    expect(migrated.sendKey).toBe('enter');
  });

  it('v6 升级补上字号与新角色默认项', () => {
    const migrated = migratePersisted({ conversations: [], usageLog: [] }, 6);
    expect(migrated.chatFontScale).toBe('medium');
    expect(migrated.defaultAgentMode).toBe('auto');
    expect(migrated.defaultReplyLength).toBe('medium');
  });

  it('v7 升级补上语言（默认中文）', () => {
    const migrated = migratePersisted({ conversations: [], usageLog: [] }, 7);
    expect(migrated.language).toBe('zh');
  });

  it('v8 升级补上功能开关（默认全开）', () => {
    const migrated = migratePersisted({ conversations: [], usageLog: [] }, 8);
    expect(migrated.features).toEqual(DEFAULT_FEATURES);
  });

  it('v8 升级保留用户已经关掉的功能开关', () => {
    const migrated = migratePersisted(
      { conversations: [], usageLog: [], features: { markdown: false, bogus: true } },
      8,
    );
    expect(migrated.features?.markdown).toBe(false);
    expect(migrated.features?.pagination).toBe(true);
    expect(migrated.features).not.toHaveProperty('bogus');
  });

  it('v9 升级补上提示词配置（默认无注入、段落全开）', () => {
    const migrated = migratePersisted({ conversations: [], usageLog: [] }, 9);
    expect(migrated.promptConfig).toMatchObject({ globalPrefix: '', globalSuffix: '' });
  });

  it('v9 升级保留已经改过的提示词段落开关', () => {
    const migrated = migratePersisted(
      { conversations: [], usageLog: [], promptConfig: { sections: { safety: false } } },
      9,
    );
    const config = migrated.promptConfig as { sections: Record<string, boolean> };
    expect(config.sections.safety).toBe(false);
    expect(config.sections.persona).toBe(true);
  });

  it('v10 升级补上能力开关（默认只开流式）', () => {
    const migrated = migratePersisted({ conversations: [], usageLog: [] }, 10);
    expect(migrated.capabilities).toMatchObject({
      streaming: true,
      thinking: false,
      multimodal: false,
      thinkingEffort: 'medium',
    });
  });

  it('v10 升级保留已经打开的能力', () => {
    const migrated = migratePersisted(
      { conversations: [], usageLog: [], capabilities: { thinking: true, thinkingEffort: 'high' } },
      10,
    );
    const capabilities = migrated.capabilities as Record<string, unknown>;
    expect(capabilities.thinking).toBe(true);
    expect(capabilities.thinkingEffort).toBe('high');
    expect(capabilities.streaming).toBe(true);
  });

  it('v11 升级移除浅色主题与动效开关字段', () => {
    const migrated = migratePersisted(
      { theme: 'light', reduceMotion: 'always', conversations: [], usageLog: [] },
      11,
    );
    expect(migrated).not.toHaveProperty('theme');
    expect(migrated).not.toHaveProperty('reduceMotion');
  });

  it('遇到更高版本写入的数据时只保留已知字段', () => {
    const migrated = migratePersisted(
      {
        theme: 'dark',
        agents: [{ id: 'a1', name: '糖精' }],
        conversations: [],
        contextLimit: 80,
        usageLog: [],
        futureField: 'should-be-dropped',
        futureNested: { anything: true },
      },
      99,
    );

    expect(migrated).not.toHaveProperty('theme');
    expect(migrated.contextLimit).toBe(80);
    expect(migrated.requestTimeoutMs).toBe(120_000);
    expect(migrated).not.toHaveProperty('futureField');
    expect(migrated).not.toHaveProperty('futureNested');
  });
});
