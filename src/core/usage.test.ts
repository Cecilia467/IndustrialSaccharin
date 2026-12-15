import { describe, expect, it } from 'vitest';

import type { Message, UsageEntry } from './types';
import { formatTokens, sumConversationTokens, summarizeUsage, trimUsageLog } from './usage';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-07T12:00:00+08:00').getTime();

function entry(partial: Partial<UsageEntry> & { at: number }): UsageEntry {
  return {
    id: `u_${Math.random().toString(36).slice(2, 8)}`,
    model: 'mock',
    tokens: 0,
    ...partial,
  };
}

function reply(tokens?: number): Message {
  return {
    id: `m_${Math.random().toString(36).slice(2, 8)}`,
    conversationId: 'c1',
    role: 'assistant',
    content: '',
    createdAt: 0,
    status: 'done',
    meta: tokens == null ? undefined : { mode: 'auto', tokens },
  };
}

describe('summarizeUsage', () => {
  it('按今天 / 近 7 天 / 总计分桶', () => {
    const summary = summarizeUsage(
      [
        entry({ at: NOW - 60 * 60 * 1000, tokens: 10, model: 'a' }),
        entry({ at: NOW - 3 * DAY, tokens: 20, model: 'a' }),
        entry({ at: NOW - 30 * DAY, tokens: 40, model: 'b' }),
      ],
      NOW,
    );

    expect(summary.today.messages).toBe(1);
    expect(summary.today.tokens).toBe(10);
    expect(summary.last7.messages).toBe(2);
    expect(summary.last7.tokens).toBe(30);
    expect(summary.total.messages).toBe(3);
    expect(summary.total.tokens).toBe(70);
    // 没有输入明细时缓存率不可知
    expect(summary.total.cacheRate).toBeNull();
  });

  it('按模型聚合且按 token 降序', () => {
    const summary = summarizeUsage(
      [
        entry({ at: NOW, tokens: 5, model: 'small' }),
        entry({ at: NOW, tokens: 50, model: 'big' }),
        entry({ at: NOW, tokens: 30, model: 'big' }),
      ],
      NOW,
    );

    expect(summary.byModel[0]?.model).toBe('big');
    expect(summary.byModel[0]?.messages).toBe(2);
    expect(summary.byModel[0]?.tokens).toBe(80);
    expect(summary.byModel[1]?.model).toBe('small');
  });

  it('最近 7 天序列固定 7 天，缺数据的补 0', () => {
    const summary = summarizeUsage([entry({ at: NOW, tokens: 42 })], NOW);
    expect(summary.days).toHaveLength(7);
    expect(summary.days[6]?.tokens).toBe(42);
    expect(summary.days[0]?.tokens).toBe(0);
  });

  it('缺少 model 时归到「未知模型」', () => {
    const summary = summarizeUsage([entry({ at: NOW, model: '', tokens: 0 })], NOW);
    expect(summary.byModel[0]?.model).toBe('未知模型');
  });

  it('空账本不报错', () => {
    const summary = summarizeUsage([], NOW);
    expect(summary.total.messages).toBe(0);
    expect(summary.total.tokens).toBe(0);
    expect(summary.days).toHaveLength(7);
  });

  it('缓存率 = cached / input，按桶加权平均', () => {
    const summary = summarizeUsage(
      [
        // 今天：60 输入、30 命中缓存 → 50%
        entry({ at: NOW - 60 * 60 * 1000, tokens: 80, inputTokens: 60, cachedTokens: 30, model: 'a' }),
        // 昨天：40 输入、10 命中 → 25%
        entry({ at: NOW - DAY, tokens: 60, inputTokens: 40, cachedTokens: 10, model: 'a' }),
      ],
      NOW,
    );
    // 今天桶：50%
    expect(summary.today.cacheRate).toBeCloseTo(0.5);
    // 近 7 天加权：(30+10)/(60+40) = 40%
    expect(summary.last7.cacheRate).toBeCloseTo(0.4);
    expect(summary.cacheRate).toBeCloseTo(0.4);
    // 按模型聚合同样加权
    expect(summary.byModel[0]?.cacheRate).toBeCloseTo(0.4);
    // 按天序列各自独立
    expect(summary.days[5]?.cacheRate).toBeCloseTo(0.25);
    expect(summary.days[6]?.cacheRate).toBeCloseTo(0.5);
  });

  it('只有 cached 没有 input 明细时不给缓存率', () => {
    const summary = summarizeUsage([entry({ at: NOW, tokens: 30, cachedTokens: 10 })], NOW);
    expect(summary.total.cacheRate).toBeNull();
  });
});

describe('trimUsageLog', () => {
  it('超过上限只留最近 N 条', () => {
    const list = Array.from({ length: 10 }, (_, index) => entry({ at: NOW + index }));
    const trimmed = trimUsageLog(list, 3);
    expect(trimmed).toHaveLength(3);
    expect(trimmed[2]?.at).toBe(NOW + 9);
  });

  it('未超限时原样返回', () => {
    const list = [entry({ at: NOW })];
    expect(trimUsageLog(list, 3)).toBe(list);
  });
});

describe('formatTokens', () => {
  it('按量级压缩', () => {
    expect(formatTokens(0)).toBe('0');
    expect(formatTokens(999)).toBe('999');
    expect(formatTokens(1234)).toBe('1.2k');
    expect(formatTokens(2_500_000)).toBe('2.50M');
  });
});

describe('sumConversationTokens', () => {
  it('汇总每条回复的 token，跳过没有 meta 的消息', () => {
    expect(sumConversationTokens([reply(30), reply(), reply(20)])).toBe(50);
  });

  it('空对话为 0', () => {
    expect(sumConversationTokens([])).toBe(0);
  });
});
