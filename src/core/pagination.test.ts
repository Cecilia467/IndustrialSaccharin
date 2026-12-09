import { describe, expect, it } from 'vitest';

import { paginateMessages } from './pagination';

const list = Array.from({ length: 45 }, (_, index) => index + 1);

describe('paginateMessages', () => {
  it('少于首页容量时全部展示', () => {
    const window = paginateMessages(list.slice(0, 10), 30, 30);
    expect(window.data).toHaveLength(10);
    expect(window.hasMore).toBe(false);
    expect(window.start).toBe(0);
  });

  it('默认只展示最近 N 条', () => {
    const window = paginateMessages(list, 30, 30);
    expect(window.data).toHaveLength(30);
    expect(window.data[0]).toBe(16);
    expect(window.hasMore).toBe(true);
    expect(window.start).toBe(15);
  });

  it('加载更早后扩大窗口', () => {
    const window = paginateMessages(list, 60, 30);
    expect(window.data).toHaveLength(45);
    expect(window.hasMore).toBe(false);
  });

  it('可见条数小于页大小时按页大小兜底', () => {
    const window = paginateMessages(list, 5, 30);
    expect(window.data).toHaveLength(30);
  });

  it('空会话不报错', () => {
    const window = paginateMessages([], 30, 30);
    expect(window.data).toEqual([]);
    expect(window.hasMore).toBe(false);
  });
});
