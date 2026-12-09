import { ApiError, describeThrown } from '@/core/errors';
import type { ChatRequest, ProviderConfig } from '@/core/types';

import { chatAnthropic } from './anthropic';
import { chatOpenAI, type ChatResult, type ChatStreamCallbacks } from './openai';

export interface RunChatParams extends ChatStreamCallbacks {
  provider: ProviderConfig;
  apiKey: string;
  request: ChatRequest;
  signal?: AbortSignal;
  /** 单次请求超时，默认 120s */
  timeoutMs?: number;
  /** 自动重试次数（仅限尚未输出任何字符时），默认 2 */
  maxRetries?: number;
}

export const DEFAULT_TIMEOUT_MS = 120_000;
export const DEFAULT_RETRIES = 2;

const RETRYABLE_KINDS = new Set<ApiError['kind']>(['rate-limit', 'server', 'network', 'timeout']);

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 指数退避 + 抖动，避免限流时同时重试 */
export function retryDelay(attempt: number, base = 600): number {
  const ceiling = Math.min(4000, base * 2 ** (attempt - 1));
  return ceiling + Math.floor(Math.random() * 250);
}

/** 429 的等待比普通错误更久：免费模型并发位可能要等上一条请求结束 */
const RATE_LIMIT_BASE_DELAY = 1500;

function dispatch(params: RunChatParams): Promise<ChatResult> {
  if (params.provider.kind === 'anthropic') return chatAnthropic(params);
  return chatOpenAI(params);
}

/**
 * 统一入口：协议分发 + 失败重试。
 *
 * 重试只在「一个字都还没吐出来」时发生：
 * 流式已经输出后再重试会重复内容，也会让用户看到前后矛盾的半截回复。
 */
export async function runChat(params: RunChatParams): Promise<ChatResult> {
  const maxRetries = params.maxRetries ?? DEFAULT_RETRIES;
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let attempt = 0;
  let emitted = false;

  for (;;) {
    try {
      return await dispatch({
        ...params,
        timeoutMs,
        onDelta: (text: string) => {
          if (text) emitted = true;
          params.onDelta?.(text);
        },
      });
    } catch (error) {
      const apiError = error instanceof ApiError ? error : describeThrown(error);
      const canRetry =
        RETRYABLE_KINDS.has(apiError.kind) && !emitted && attempt < maxRetries && !params.signal?.aborted;

      if (!canRetry) throw apiError;

      attempt += 1;
      const baseDelay =
        apiError.kind === 'rate-limit' ? retryDelay(attempt, RATE_LIMIT_BASE_DELAY) : retryDelay(attempt);
      const delay = Math.min(10_000, Math.max(apiError.retryAfterMs ?? 0, baseDelay));
      await sleep(delay);
      if (params.signal?.aborted) throw new ApiError('aborted', '已取消。');
    }
  }
}

/**
 * 连通性自检：发一条极短的真实请求，能同时验证 Key、Base URL 与模型名。
 * 比 /models 列表更可靠——很多兼容网关不支持 /models。
 */
export async function testProvider(
  provider: ProviderConfig,
  apiKey: string,
  signal?: AbortSignal,
): Promise<{ ok: true; sample: string }> {
  const request: ChatRequest = {
    system: '你是一个连通性测试助手，只回复「pong」。',
    messages: [{ role: 'user', content: 'ping' }],
    temperature: 0,
    maxTokens: 16,
    stream: false,
  };

  try {
    const result = await runChat({ provider, apiKey, request, signal });
    return { ok: true, sample: result.text.trim().slice(0, 40) || '(空回复，但连接正常)' };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('unknown', '测试失败。');
  }
}
