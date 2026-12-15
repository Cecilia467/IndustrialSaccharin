import type { UsageEntry } from './types';

/** 单价单位：美元 / 百万 token */
export interface ModelPrice {
  input: number;
  output: number;
}

export interface CostEstimate {
  usd: number;
  /** 有价格、计入估算的 token 数 */
  pricedTokens: number;
  /** 没有价格、被跳过的 token 数 */
  unpricedTokens: number;
}

function splitTokens(entry: UsageEntry): { input: number; output: number } {
  if (entry.inputTokens != null || entry.outputTokens != null) {
    return { input: entry.inputTokens ?? 0, output: entry.outputTokens ?? 0 };
  }
  // 旧流水没有拆分：按 6:4 估算，并在文档里注明是近似
  const input = Math.round(entry.tokens * 0.6);
  return { input, output: entry.tokens - input };
}

/**
 * 按账本估算花费。
 * 应用不再内置任何价目表：只有用户显式填写的单价才参与计算，
 * 没填的模型一律计入 unpricedTokens。
 */
export function estimateCost(
  entries: UsageEntry[],
  overrides: Record<string, ModelPrice> = {},
): CostEstimate {
  let usd = 0;
  let pricedTokens = 0;
  let unpricedTokens = 0;

  for (const entry of entries) {
    if (entry.tokens <= 0) continue;
    const price = overrides[entry.model];
    if (!price) {
      unpricedTokens += entry.tokens;
      continue;
    }
    const { input, output } = splitTokens(entry);
    usd += (input / 1_000_000) * price.input + (output / 1_000_000) * price.output;
    pricedTokens += entry.tokens;
  }

  return { usd, pricedTokens, unpricedTokens };
}

export interface CostBuckets {
  today: CostEstimate;
  last7: CostEstimate;
  total: CostEstimate;
}

/**
 * 一次性算三档花费。
 * 时间在纯函数里取，避免组件在渲染期调用 Date.now（React 纯度规则）。
 */
export function estimateCostBuckets(
  entries: UsageEntry[],
  overrides: Record<string, ModelPrice> = {},
  now = Date.now(),
): CostBuckets {
  const todayStart = new Date(now).setHours(0, 0, 0, 0);
  const weekStart = todayStart - 6 * 24 * 60 * 60 * 1000;
  return {
    today: estimateCost(
      entries.filter((entry) => entry.at >= todayStart),
      overrides,
    ),
    last7: estimateCost(
      entries.filter((entry) => entry.at >= weekStart),
      overrides,
    ),
    total: estimateCost(entries, overrides),
  };
}

/** 金额展示：很小的值不显示成 $0.00，避免误解为免费 */
export function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  if (value < 0.01) return '<$0.01';
  if (value < 1) return `$${value.toFixed(3)}`;
  return `$${value.toFixed(2)}`;
}
