import { describe, expect, it } from 'vitest';

import type { Agent, Conversation, Message } from './types';
import { messageRoleLabel, searchMessages, splitSnippet } from './search';

const agent: Agent = {
  id: 'a1',
  name: '糖精',
  gender: 'female',
  tagline: '',
  persona: '',
  greeting: '',
  temperature: 0.8,
  defaultMode: 'auto',
  createdAt: 0,
  updatedAt: 0,
};

function message(id: string, content: string, at: number, role: Message['role'] = 'user'): Message {
  return { id, conversationId: 'c1', role, content, createdAt: at, status: 'done' };
}

function conversation(id: string, messages: Message[], title = '对话'): Conversation {
  return {
    id,
    agentId: 'a1',
    title,
    mode: 'auto',
    messages,
    createdAt: 0,
    updatedAt: 0,
    pinned: false,
  };
}

describe('searchMessages', () => {
  const messages = [
    message('m1', '今天加班到十一点，地铁上全是人。', 100),
    message('m2', '那你早点睡。', 200, 'assistant'),
    message('m3', '地铁里信号很差。', 300),
  ];

  it('命中全部消息，而不只是最后一条', () => {
    const results = searchMessages([conversation('c1', messages)], [agent], '地铁');
    expect(results).toHaveLength(1);
    expect(results[0]?.totalMatches).toBe(2);
    expect(results[0]?.hits).toHaveLength(2);
    expect(results[0]?.title).toBe('对话');
    expect(results[0]?.agentName).toBe('糖精');
  });

  it('大小写不敏感', () => {
    const english = conversation('c2', [message('m4', 'Check the Build Log', 1)]);
    expect(searchMessages([english], [agent], 'build')).toHaveLength(1);
    expect(searchMessages([english], [agent], 'BUILD')).toHaveLength(1);
  });

  it('片段带省略号并给出命中位置', () => {
    const long = `${'前'.repeat(40)}地铁${'后'.repeat(40)}`;
    const results = searchMessages([conversation('c3', [message('m5', long, 1)])], [agent], '地铁');
    const hit = results[0]?.hits[0];
    expect(hit).toBeTruthy();
    const parts = splitSnippet(hit!);
    expect(parts.match).toBe('地铁');
    expect(parts.before.startsWith('…')).toBe(true);
    expect(parts.after.endsWith('…')).toBe(true);
  });

  it('每个会话最多保留 3 条命中，但总命中数照实统计', () => {
    const many = Array.from({ length: 6 }, (_, index) => message(`m${index}`, `地铁 ${index}`, index));
    const results = searchMessages([conversation('c4', many)], [agent], '地铁');
    expect(results[0]?.totalMatches).toBe(6);
    expect(results[0]?.hits).toHaveLength(3);
  });

  it('按最近命中时间排序并支持 limit', () => {
    const older = conversation('c5', [message('m6', '地铁', 10)], '旧对话');
    const newer = conversation('c6', [message('m7', '地铁', 99)], '新对话');
    const results = searchMessages([older, newer], [agent], '地铁');
    expect(results[0]?.conversationId).toBe('c6');

    expect(searchMessages([older, newer], [agent], '地铁', 1)).toHaveLength(1);
  });

  it('空查询返回空数组', () => {
    expect(searchMessages([conversation('c1', messages)], [agent], '   ')).toEqual([]);
  });
});

describe('messageRoleLabel', () => {
  it('区分自己与角色', () => {
    expect(messageRoleLabel('user', '糖精')).toBe('我');
    expect(messageRoleLabel('assistant', '糖精')).toBe('糖精');
    expect(messageRoleLabel('system', '糖精')).toBe('系统');
  });
});
