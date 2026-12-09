import type { Agent, Conversation, Message, Role } from './types';

export interface SearchHit {
  messageId: string;
  role: Role;
  /** 截取后的片段（含前后文） */
  snippet: string;
  /** 命中在 snippet 内的起始位置 */
  matchStart: number;
  matchLength: number;
  at: number;
}

export interface ConversationSearchResult {
  conversationId: string;
  title: string;
  agentName: string;
  totalMatches: number;
  lastAt: number;
  hits: SearchHit[];
}

const SNIPPET_PADDING = 24;
const MAX_HITS_PER_CONVERSATION = 3;

function buildSnippet(content: string, index: number, length: number) {
  const start = Math.max(0, index - SNIPPET_PADDING);
  const end = Math.min(content.length, index + length + SNIPPET_PADDING);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < content.length ? '…' : '';
  const snippet = `${prefix}${content.slice(start, end)}${suffix}`;
  return { snippet, matchStart: prefix.length + (index - start) };
}

/**
 * 跨会话搜索全部消息内容。
 * 大小写不敏感（拉丁字母），中文按字面匹配；每个会话最多保留 3 条命中用于预览。
 */
export function searchMessages(
  conversations: Conversation[],
  agents: Agent[],
  rawQuery: string,
  limit = 30,
): ConversationSearchResult[] {
  const query = rawQuery.trim();
  if (!query) return [];
  const needle = query.toLowerCase();

  const results: ConversationSearchResult[] = [];

  for (const conversation of conversations) {
    const hits: SearchHit[] = [];
    let totalMatches = 0;
    let lastAt = 0;

    for (let index = conversation.messages.length - 1; index >= 0; index -= 1) {
      const message = conversation.messages[index];
      if (!message || !message.content) continue;
      const position = message.content.toLowerCase().indexOf(needle);
      if (position === -1) continue;

      totalMatches += 1;
      lastAt = Math.max(lastAt, message.createdAt);

      if (hits.length < MAX_HITS_PER_CONVERSATION) {
        const { snippet, matchStart } = buildSnippet(message.content, position, needle.length);
        hits.push({
          messageId: message.id,
          role: message.role,
          snippet,
          matchStart,
          matchLength: needle.length,
          at: message.createdAt,
        });
      }
    }

    if (totalMatches > 0) {
      const agent = agents.find((item) => item.id === conversation.agentId);
      results.push({
        conversationId: conversation.id,
        title: conversation.title || agent?.name || '未命名对话',
        agentName: agent?.name ?? '已删除的智能体',
        totalMatches,
        lastAt,
        hits,
      });
    }
  }

  return results.sort((a, b) => b.lastAt - a.lastAt).slice(0, limit);
}

/** 把片段切成「命中前 / 命中 / 命中后」三段，供 UI 高亮 */
export function splitSnippet(hit: SearchHit): { before: string; match: string; after: string } {
  return {
    before: hit.snippet.slice(0, hit.matchStart),
    match: hit.snippet.slice(hit.matchStart, hit.matchStart + hit.matchLength),
    after: hit.snippet.slice(hit.matchStart + hit.matchLength),
  };
}

export function messageRoleLabel(role: Message['role'], agentName: string): string {
  if (role === 'user') return '我';
  if (role === 'assistant') return agentName;
  return '系统';
}
