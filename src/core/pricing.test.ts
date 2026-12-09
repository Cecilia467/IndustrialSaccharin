import { describe, expect, it } from 'vitest';

import type { UsageEntry } from './types';
import { DEFAULT_PRICING, estimateCost, estimateCostBuckets, formatUsd, resolvePrice } from './pricing';

function entry(partial: Partial<UsageEntry> & { tokens: number }): UsageEntry {
  return { id: `u_${Math.random()}`, at: 0, model: 'unknown', ...partial };
}

describe('resolvePrice', () => {
  it('精确匹配与大小写不敏感', () => {
    expect(resolvePrice('gpt-4o-mini')).toEqual({ input: 0.15, output: 0.6 });
    expect(resolvePrice('GPT-4O')).toEqual({ input: 2.5, output: 10 });
  });

  it('按模型族兜底', () => {
    expect(resolvePrice('claude-sonnet-4-5-20250929')).toEqual({ input: 3, output: 15 });
    expect(resolvePrice('deepseek-chat-v3')).toEqual(DEFAULT_PRICING['deepseek-chat']);
  });

  it('未知模型返回 null', () => {
    expect(resolvePrice('some-local-model')).toBeNull();
    expect(resolvePrice('')).toBeNull();
  });
});

describe('estimateCost', () => {
  it('按输入 / 输出分别计价', () => {
    const cost = estimateCost([
      entry({ model: 'gpt-4o-mini', tokens: 2_000_000, inputTokens: 1_000_000, outputTokens: 1_000_000 }),
    ]);
    expect(cost.usd).toBeCloseTo(0.75, 6);
    expect(cost.unpricedTokens).toBe(0);
  });

  it('未知模型只计入未定价 token', () => {
    const cost = estimateCost([entry({ model: 'mystery', tokens: 1000 })]);
    expect(cost.usd).toBe(0);
    expect(cost.unpricedTokens).toBe(1000);
  });

  it('自定义单价优先于内置价目表', () => {
    const cost = estimateCost([entry({ model: 'gpt-4o-mini', tokens: 1_000_000, inputTokens: 1_000_000 })], {
      'gpt-4o-mini': { input: 10, output: 10 },
    });
    expect(cost.usd).toBeCloseTo(10, 6);
  });

  it('缺少拆分时按 6:4 估算', () => {
    const cost = estimateCost([entry({ model: 'gpt-4o-mini', tokens: 1_000_000 })]);
    // 600k * 0.15 + 400k * 0.6 = 0.09 + 0.24
    expect(cost.usd).toBeCloseTo(0.33, 6);
  });

  it('0 token 的流水直接跳过', () => {
    const cost = estimateCost([entry({ model: 'gpt-4o-mini', tokens: 0 })]);
    expect(cost.usd).toBe(0);
    expect(cost.pricedTokens + cost.unpricedTokens).toBe(0);
  });
});

describe('estimateCostBuckets', () => {
  it('按今天 / 近 7 天 / 总计分档', () => {
    const now = new Date('2026-12-07T12:00:00+08:00').getTime();
    const DAY = 24 * 60 * 60 * 1000;
    const buckets = estimateCostBuckets(
      [
        entry({ model: 'gpt-4o-mini', tokens: 1_000_000, inputTokens: 1_000_000, at: now - 1000 }),
        entry({ model: 'gpt-4o-mini', tokens: 1_000_000, inputTokens: 1_000_000, at: now - 3 * DAY }),
        entry({ model: 'gpt-4o-mini', tokens: 1_000_000, inputTokens: 1_000_000, at: now - 30 * DAY }),
      ],
      {},
      now,
    );
    expect(buckets.today.usd).toBeCloseTo(0.15, 6);
    expect(buckets.last7.usd).toBeCloseTo(0.3, 6);
    expect(buckets.total.usd).toBeCloseTo(0.45, 6);
  });
});

describe('formatUsd', () => {
  it('小额不显示为 $0.00', () => {
    expect(formatUsd(0)).toBe('$0');
    expect(formatUsd(0.004)).toBe('<$0.01');
    expect(formatUsd(0.1234)).toBe('$0.123');
    expect(formatUsd(12.345)).toBe('$12.35');
  });
});
