import type { Message, UsageEntry } from './types';

const DAY = 24 * 60 * 60 * 1000;

export interface UsageBucket {
  messages: number;
  tokens: number;
  /** 命中前缀缓存的输入 token 合计 */
  cachedTokens: number;
  /** 缓存率 = cachedTokens / inputTokens；没有输入数据时为 null */
  cacheRate: number | null;
}

export interface ModelUsage extends UsageBucket {
  model: string;
}

export interface DayUsage extends UsageBucket {
  /** YYYY-MM-DD（本地时区） */
  date: string;
  /** 图表上的短标签，如 12-07 */
  label: string;
}

export interface UsageSummary {
  today: UsageBucket;
  last7: UsageBucket;
  total: UsageBucket;
  byModel: ModelUsage[];
  /** 最近 7 天，从早到晚 */
  days: DayUsage[];
  /** 累计命中服务商前缀缓存的输入 token（按折扣价计费） */
  cachedTokens: number;
  /** 整个账本的缓存率 = cachedTokens / inputTokens */
  cacheRate: number | null;
}

function startOfDay(ts: number): number {
  const date = new Date(ts);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function dayKey(ts: number): string {
  const date = new Date(ts);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function dayLabel(ts: number): string {
  const date = new Date(ts);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${month}-${day}`;
}

/**
 * 从用量流水汇总。
 * 流水是独立账本：清空对话不会影响历史用量，重复导入会按 id 去重。
 */
export function summarizeUsage(entries: UsageEntry[], now = Date.now()): UsageSummary {
  const todayStart = startOfDay(now);
  const weekStart = todayStart - 6 * DAY;

  const summary: UsageSummary = {
    today: { messages: 0, tokens: 0, cachedTokens: 0, cacheRate: null },
    last7: { messages: 0, tokens: 0, cachedTokens: 0, cacheRate: null },
    total: { messages: 0, tokens: 0, cachedTokens: 0, cacheRate: null },
    byModel: [],
    days: [],
    cachedTokens: 0,
    cacheRate: null,
  };

  const models = new Map<string, ModelUsage>();
  const days = new Map<string, DayUsage>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const ts = todayStart - offset * DAY;
    days.set(dayKey(ts), {
      date: dayKey(ts),
      label: dayLabel(ts),
      messages: 0,
      tokens: 0,
      cachedTokens: 0,
      cacheRate: null,
    });
  }

  /** 累计输入 token（缓存率的分母）；服务端没回 usage.input 时按 input=output 估 0 */
  const bucketInput = new Map<UsageBucket, { input: number; cached: number }>();
  const track = (bucket: UsageBucket) => {
    const current = bucketInput.get(bucket) ?? { input: 0, cached: 0 };
    bucketInput.set(bucket, current);
    return current;
  };
  const totalAcc = track(summary.total);
  const weekAcc = track(summary.last7);
  const todayAcc = track(summary.today);

  for (const entry of entries) {
    summary.total.messages += 1;
    summary.total.tokens += entry.tokens;
    summary.cachedTokens += entry.cachedTokens ?? 0;
    totalAcc.input += entry.inputTokens ?? 0;
    totalAcc.cached += entry.cachedTokens ?? 0;

    if (entry.at >= weekStart) {
      summary.last7.messages += 1;
      summary.last7.tokens += entry.tokens;
      weekAcc.input += entry.inputTokens ?? 0;
      weekAcc.cached += entry.cachedTokens ?? 0;
    }
    if (entry.at >= todayStart) {
      summary.today.messages += 1;
      summary.today.tokens += entry.tokens;
      todayAcc.input += entry.inputTokens ?? 0;
      todayAcc.cached += entry.cachedTokens ?? 0;
    }

    const model = entry.model || '未知模型';
    const modelEntry = models.get(model) ?? {
      model,
      messages: 0,
      tokens: 0,
      cachedTokens: 0,
      cacheRate: null,
    };
    const modelAcc = track(modelEntry);
    modelEntry.messages += 1;
    modelEntry.tokens += entry.tokens;
    modelEntry.cachedTokens += entry.cachedTokens ?? 0;
    modelAcc.input += entry.inputTokens ?? 0;
    modelAcc.cached += entry.cachedTokens ?? 0;
    models.set(model, modelEntry);

    const bucket = days.get(dayKey(entry.at));
    if (bucket) {
      const dayAcc = track(bucket);
      bucket.messages += 1;
      bucket.tokens += entry.tokens;
      bucket.cachedTokens += entry.cachedTokens ?? 0;
      dayAcc.input += entry.inputTokens ?? 0;
      dayAcc.cached += entry.cachedTokens ?? 0;
    }
  }

  /** 缓存率 = 缓存 token / 输入 token；分母为 0（无 usage 明细）时为 null */
  const rateOf = (acc: { input: number; cached: number }) => (acc.input > 0 ? acc.cached / acc.input : null);
  summary.cacheRate = rateOf(totalAcc);
  summary.total.cacheRate = rateOf(totalAcc);
  summary.last7.cacheRate = rateOf(weekAcc);
  summary.today.cacheRate = rateOf(todayAcc);
  for (const modelEntry of models.values()) {
    const acc = bucketInput.get(modelEntry);
    modelEntry.cacheRate = acc ? rateOf(acc) : null;
  }
  for (const day of days.values()) {
    const acc = bucketInput.get(day);
    day.cacheRate = acc ? rateOf(acc) : null;
  }

  summary.byModel = [...models.values()].sort((a, b) => b.tokens - a.tokens || b.messages - a.messages);
  summary.days = [...days.values()];
  return summary;
}

/** 只保留最近 N 条，避免账本无限增长 */
export function trimUsageLog(entries: UsageEntry[], limit = 2000): UsageEntry[] {
  return entries.length <= limit ? entries : entries.slice(entries.length - limit);
}

/**
 * 一段对话累计已用 token：汇总每条回复的 meta.tokens（输入 + 输出）。
 * 与气泡上的单条统计同源；用量账本被清空也不影响这里。
 */
export function sumConversationTokens(messages: Message[]): number {
  return messages.reduce((sum, message) => sum + (message.meta?.tokens ?? 0), 0);
}

/** 紧凑展示：1234 → 1.2k */
export function formatTokens(value: number): string {
  if (value <= 0) return '0';
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(1)}k`;
  return `${(value / 1_000_000).toFixed(2)}M`;
}

/** 缓存率展示：0.4321 → 43%；无数据为 null */
export function formatCacheRate(rate: number | null): string | null {
  if (rate == null || !Number.isFinite(rate)) return null;
  return `${Math.round(rate * 100)}%`;
}
