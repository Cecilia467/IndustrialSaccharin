import { describe, expect, it } from 'vitest';

import type { Conversation, Message } from './types';
import { hasUnread, unreadCount } from './conversation';

function message(id: string, at: number, role: Message['role'] = 'assistant'): Message {
  return { id, conversationId: 'c1', role, content: id, createdAt: at, status: 'done' };
}

function conversation(messages: Message[], lastReadAt?: number): Conversation {
  return {
    id: 'c1',
    agentId: 'a1',
    title: '测试',
    mode: 'auto',
    messages,
    createdAt: 0,
    updatedAt: 0,
    pinned: false,
    lastReadAt,
  };
}

describe('unreadCount', () => {
  it('只统计上次打开之后的角色消息', () => {
    const conv = conversation([message('m1', 100), message('m2', 200, 'user'), message('m3', 300)], 150);
    expect(unreadCount(conv)).toBe(1);
  });

  it('没有 lastReadAt 时视为已读', () => {
    expect(unreadCount(conversation([message('m1', 100)]))).toBe(0);
  });

  it('全部读过时为 0', () => {
    const conv = conversation([message('m1', 100)], 500);
    expect(unreadCount(conv)).toBe(0);
    expect(hasUnread(conv)).toBe(false);
  });

  it('自己发的消息不计入未读', () => {
    const conv = conversation([message('m1', 100, 'user')], 50);
    expect(unreadCount(conv)).toBe(0);
  });
});
