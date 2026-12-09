import type { Conversation } from './types';

/**
 * 未读数：上次打开之后新产生的角色消息。
 * 没有 lastReadAt（旧数据）视为已读，避免升级后满屏红点。
 */
export function unreadCount(conversation: Conversation): number {
  const lastReadAt = conversation.lastReadAt;
  if (!lastReadAt) return 0;
  return conversation.messages.filter(
    (message) => message.role === 'assistant' && message.createdAt > lastReadAt,
  ).length;
}

export function hasUnread(conversation: Conversation): boolean {
  return unreadCount(conversation) > 0;
}
