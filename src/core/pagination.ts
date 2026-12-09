/**
 * 会话分页：只渲染最近 N 条，向上翻再加载。
 * 纯函数，便于测试「剩余条数 / 是否还有更早」这类边界。
 */
export interface MessageWindow<T> {
  data: T[];
  /** 被裁掉的更早消息数量 */
  start: number;
  hasMore: boolean;
}

export function paginateMessages<T>(messages: T[], visibleCount: number, pageSize: number): MessageWindow<T> {
  const total = messages.length;
  const count = Math.max(pageSize, Math.floor(visibleCount));
  const start = Math.max(0, total - count);
  return {
    data: messages.slice(start),
    start,
    hasMore: start > 0,
  };
}
