import { describe, expect, it } from 'vitest';

import type { UsageEntry } from './types';
import { escapeCsvCell, usageToCsv } from './csv';

const entry: UsageEntry = {
  id: 'u1',
  at: new Date('2026-12-07T10:30:00').getTime(),
  model: 'mock-chat',
  providerId: 'p1',
  conversationId: 'c1',
  inputTokens: 42,
  outputTokens: 18,
  cachedTokens: 20,
  tokens: 60,
  latencyMs: 1000,
};

describe('escapeCsvCell', () => {
  it('普通值原样返回', () => {
    expect(escapeCsvCell('mock-chat')).toBe('mock-chat');
  });

  it('含逗号 / 引号 / 换行时加引号并转义', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
  });
});

describe('usageToCsv', () => {
  it('带 BOM 与表头', () => {
    const csv = usageToCsv([]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(
      '时间,日期,模型,接口,会话,输入 tokens,缓存命中 tokens,输出 tokens,总 tokens,耗时 ms',
    );
  });

  it('每条流水一行，字段顺序正确', () => {
    const csv = usageToCsv([entry]);
    const lines = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]?.split(',')).toEqual([
      '2026-12-07 10:30:00',
      '2026-12-07',
      'mock-chat',
      'p1',
      'c1',
      '42',
      '20',
      '18',
      '60',
      '1000',
    ]);
  });

  it('模型名里的逗号不会打乱列', () => {
    const csv = usageToCsv([{ ...entry, model: 'a,b' }]);
    expect(csv).toContain('"a,b"');
  });
});
