import { describe, expect, it } from 'vitest';

import type { UsageEntry } from './types';
import { estimateCost, estimateCostBuckets, formatUsd } from './pricing';

function entry(partial: Partial<UsageEntry> & { tokens: number }): UsageEntry {
  return { id: `u_${Math.random()}`, at: 0, model: 'unknown', ...partial };
}

const GPT_4O_MINI = { input: 0.15, output: 0.6 };

describe('estimateCost', () => {
  it('按输入 / 输出分别计价', () => {
    const cost = estimateCost(
      [
        entry({
          model: 'gpt-4o-mini',
          tokens: 2_000_000,
          inputTokens: 1_000_000,
          outputTokens: 1_000_000,
        }),
      ],
      { 'gpt-4o-mini': GPT_4O_MINI },
    );
    expect(cost.usd).toBeCloseTo(0.75, 6);
    expect(cost.unpricedTokens).toBe(0);
  });

  it('没有填写单价的模型不产生花费', () => {
    const cost = estimateCost([entry({ model: 'mystery', tokens: 1000 })]);
    expect(cost.usd).toBe(0);
    expect(cost.unpricedTokens).toBe(1000);
  });

  it('不再套用任何内置价目表', () => {
    // gpt-4o 这类常见模型也必须由用户自己填单价，否则不计价
    const cost = estimateCost([entry({ model: 'gpt-4o', tokens: 1_000_000, inputTokens: 1_000_000 })]);
    expect(cost.usd).toBe(0);
    expect(cost.unpricedTokens).toBe(1_000_000);
  });

  it('用户填写的单价按模型名精确匹配', () => {
    const cost = estimateCost(
      [
        entry({ model: 'gpt-4o-mini', tokens: 1_000_000, inputTokens: 1_000_000 }),
        entry({ model: 'GPT-4O-MINI', tokens: 1_000_000, inputTokens: 1_000_000 }),
      ],
      { 'gpt-4o-mini': { input: 10, output: 10 } },
    );
    // 只有大小写完全一致的模型使用该单价
    expect(cost.usd).toBeCloseTo(10, 6);
    expect(cost.unpricedTokens).toBe(1_000_000);
  });

  it('缺少拆分时按 6:4 估算', () => {
    const cost = estimateCost([entry({ model: 'gpt-4o-mini', tokens: 1_000_000 })], {
      'gpt-4o-mini': GPT_4O_MINI,
    });
    // 600k * 0.15 + 400k * 0.6 = 0.09 + 0.24
    expect(cost.usd).toBeCloseTo(0.33, 6);
  });

  it('0 token 的流水直接跳过', () => {
    const cost = estimateCost([entry({ model: 'gpt-4o-mini', tokens: 0 })], {
      'gpt-4o-mini': GPT_4O_MINI,
    });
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
      { 'gpt-4o-mini': GPT_4O_MINI },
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
