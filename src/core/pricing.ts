import type { UsageEntry } from './types';

/** 单价单位：美元 / 百万 token */
export interface ModelPrice {
  input: number;
  output: number;
}

/**
 * 内置参考价（公开标价，仅用于估算，可能随服务商调整而变化）。
 * 匹配规则：先精确匹配，再按模型族做包含匹配。
 */
export const DEFAULT_PRICING: Record<string, ModelPrice> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4.1': { input: 2, output: 8 },
  'deepseek-chat': { input: 0.27, output: 1.1 },
  'deepseek-reasoner': { input: 0.55, output: 2.19 },
  'claude-sonnet-4-5': { input: 3, output: 15 },
  'claude-haiku-4-5': { input: 1, output: 5 },
  'claude-opus-4-1': { input: 15, output: 75 },
  'kimi-k2-0905-preview': { input: 0.6, output: 2.5 },
  'qwen/qwen3-32b': { input: 0.3, output: 1.2 },
};

const FAMILY_HINTS: Array<{ match: string; price: ModelPrice }> = [
  { match: 'claude-opus', price: { input: 15, output: 75 } },
  { match: 'claude-sonnet', price: { input: 3, output: 15 } },
  { match: 'claude-haiku', price: { input: 1, output: 5 } },
  { match: 'gpt-4o-mini', price: { input: 0.15, output: 0.6 } },
  { match: 'gpt-4o', price: { input: 2.5, output: 10 } },
  { match: 'gpt-4.1-mini', price: { input: 0.4, output: 1.6 } },
  { match: 'deepseek-reasoner', price: { input: 0.55, output: 2.19 } },
  { match: 'deepseek', price: { input: 0.27, output: 1.1 } },
  { match: 'kimi', price: { input: 0.6, output: 2.5 } },
  { match: 'qwen', price: { input: 0.3, output: 1.2 } },
];

export function resolvePrice(model: string): ModelPrice | null {
  const key = model.trim().toLowerCase();
  if (!key) return null;
  const exact = DEFAULT_PRICING[key];
  if (exact) return exact;
  const family = FAMILY_HINTS.find((item) => key.includes(item.match));
  return family?.price ?? null;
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

/** 按账本估算花费；overrides 优先于内置价目表 */
export function estimateCost(
  entries: UsageEntry[],
  overrides: Record<string, ModelPrice> = {},
): CostEstimate {
  let usd = 0;
  let pricedTokens = 0;
  let unpricedTokens = 0;

  for (const entry of entries) {
    if (entry.tokens <= 0) continue;
    const price = overrides[entry.model] ?? resolvePrice(entry.model);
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
