import { describe, expect, it } from 'vitest';

import { describeHttpError, parseRetryAfter } from './errors';

/** 智谱 / OpenAI 兼容协议的 429 语义不同，不能统一提示「余额不足」 */
describe('describeHttpError · 429 分类', () => {
  it('智谱 1302（速率/并发限制）归为 rate-limit', () => {
    const error = describeHttpError(
      429,
      JSON.stringify({ error: { code: '1302', message: '您的账户已达到速率限制，请您控制请求频率' } }),
    );
    expect(error.kind).toBe('rate-limit');
    expect(error.message).toContain('1302');
    expect(error.message).toContain('并发');
    expect(error.message).not.toContain('余额');
  });

  it('智谱 1305（平台过载）归为可重试的 server', () => {
    const error = describeHttpError(
      429,
      JSON.stringify({ error: { code: '1305', message: '该模型当前访问量过大，请您稍后再试' } }),
    );
    expect(error.kind).toBe('server');
    expect(error.message).toContain('访问量过大');
  });

  it('智谱 1113（余额不足）归为 quota', () => {
    const error = describeHttpError(
      429,
      JSON.stringify({ error: { code: '1113', message: 'Insufficient balance or no resource package.' } }),
    );
    expect(error.kind).toBe('quota');
  });

  it('智谱 1308（使用上限）归为 quota', () => {
    const error = describeHttpError(
      429,
      JSON.stringify({ error: { code: '1308', message: '已达到 1 天的使用上限。您的限额将在明天重置' } }),
    );
    expect(error.kind).toBe('quota');
  });

  it('OpenAI insufficient_quota 归为 quota', () => {
    const error = describeHttpError(
      429,
      JSON.stringify({ error: { type: 'insufficient_quota', message: 'You exceeded your current quota' } }),
    );
    expect(error.kind).toBe('quota');
  });

  it('无结构化信息的 429 默认按限流处理，不误导成欠费', () => {
    const error = describeHttpError(429, 'Too many requests');
    expect(error.kind).toBe('rate-limit');
    expect(error.message).not.toContain('余额');
  });

  it('402 归为消费额度上限，403 带余额文案时归为 quota', () => {
    expect(describeHttpError(402, 'spend cap reached').kind).toBe('quota');
    expect(describeHttpError(403, JSON.stringify({ error: { message: '账户余额不足' } })).kind).toBe('quota');
    expect(describeHttpError(403, JSON.stringify({ error: { message: 'Invalid region' } })).kind).toBe(
      'auth',
    );
  });

  it('保留 Retry-After 计算出的等待时间', () => {
    expect(describeHttpError(429, 'rate limited', 2500).retryAfterMs).toBe(2500);
  });
});

describe('parseRetryAfter', () => {
  it('支持秒数与 HTTP 日期，并限制在 10s 内', () => {
    expect(parseRetryAfter('2')).toBe(2000);
    expect(parseRetryAfter('120')).toBe(10_000);
    expect(parseRetryAfter(new Date(Date.now() + 3000).toUTCString())).toBeGreaterThan(0);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter('not-a-date')).toBeUndefined();
  });
});
