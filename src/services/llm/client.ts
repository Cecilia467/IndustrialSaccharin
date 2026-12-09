import { fetch as expoFetch } from 'expo/fetch';

import { ApiError, describeHttpError, parseRetryAfter } from '@/core/errors';
import { createSseParser, type SseEvent } from '@/core/sse';

/**
 * 统一网络层。
 * 走 expo/fetch：原生端支持 ReadableStream 流式读取（RN 自带 fetch 不支持），
 * Web 端直接复用浏览器实现。
 */
export type LlmFetch = (input: string, init?: RequestInit) => Promise<Response>;

const defaultFetch: LlmFetch = (input, init) =>
  expoFetch(input, init as never) as unknown as Promise<Response>;

let injectedFetch: LlmFetch | null = null;

/** 测试或自定义网络层用：传 null 恢复默认（expo/fetch） */
export function setLlmFetch(next: LlmFetch | null): void {
  injectedFetch = next;
}

export const llmFetch: LlmFetch = (input, init) => (injectedFetch ?? defaultFetch)(input, init);

export const DEFAULT_TIMEOUT_MS = 120_000;

export interface LinkedAbort {
  signal: AbortSignal;
  timedOut: () => boolean;
  cleanup: () => void;
}

/** 把「用户手动停止」和「超时」合并成一个 signal */
export function linkAbort(external: AbortSignal | undefined, timeoutMs = DEFAULT_TIMEOUT_MS): LinkedAbort {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onAbort);
  }

  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onAbort);
    },
  };
}

export async function assertOk(response: Response): Promise<void> {
  if (response.ok) return;
  let body = '';
  try {
    body = await response.text();
  } catch {
    body = '';
  }
  const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
  throw describeHttpError(response.status, body, retryAfterMs);
}

/** 逐块读取 SSE，处理跨 chunk 的半行 */
export async function readSse(
  response: Response,
  onEvent: (event: SseEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const body = response.body;
  if (!body) throw new ApiError('network', '响应里没有可读取的流，可能是代理把流式响应缓存了。');

  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser();

  try {
    while (true) {
      if (signal?.aborted) throw new ApiError('aborted', '已取消。');
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        for (const event of parser.push(decoder.decode(value, { stream: true }))) onEvent(event);
      }
    }

    const tail = decoder.decode();
    if (tail) for (const event of parser.push(tail)) onEvent(event);
    for (const event of parser.flush()) onEvent(event);
  } catch (error) {
    if (signal?.aborted && !(error instanceof ApiError)) {
      throw new ApiError('aborted', '已取消。');
    }
    throw error;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // 已释放
    }
  }
}

export function apiHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
    ...extra,
  };
}
