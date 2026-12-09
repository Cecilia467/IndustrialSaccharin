import { ApiError, describeThrown } from '@/core/errors';
import { openAiEndpoint } from '@/core/providers';
import { normalizeForOpenAI } from '@/core/prompt';
import type { ChatRequest, ProviderConfig } from '@/core/types';
import { extractOpenAiFullText, parseOpenAiEvent } from '@/core/wire';

import { DEFAULT_TIMEOUT_MS, apiHeaders, assertOk, linkAbort, llmFetch, readSse } from './client';

export interface ChatStreamCallbacks {
  onDelta?: (text: string) => void;
  onReasoning?: (text: string) => void;
  onUsage?: (usage: { input?: number; output?: number; cached?: number }) => void;
}

export interface ChatResult {
  text: string;
  usage?: { input?: number; output?: number; cached?: number };
}

type WireMessage = { role: 'user' | 'assistant' | 'system'; content: string; images?: string[] };

/** 带图的消息要拆成 content parts；纯文本保持字符串（兼容性最好） */
function toOpenAiContent(message: WireMessage) {
  const images = message.images ?? [];
  if (images.length === 0) return message.content;
  return [
    ...(message.content ? [{ type: 'text' as const, text: message.content }] : []),
    ...images.map((uri) => ({ type: 'image_url' as const, image_url: { url: uri } })),
  ];
}

/** 智谱系（GLM）用 thinking.type 开关；不给就按模型默认（GLM-4.7 默认思考） */
function isZhipuLike(provider: ProviderConfig): boolean {
  return /bigmodel\.(cn|io)|z\.ai|zhipu/i.test(provider.baseUrl) || /^glm/i.test(provider.model.trim());
}

function buildBody(
  provider: ProviderConfig,
  request: ChatRequest,
  tokenParam: 'max_tokens' | 'max_completion_tokens',
  withReasoning: boolean,
) {
  const messages: WireMessage[] = [
    ...(request.system ? [{ role: 'system' as const, content: request.system }] : []),
    ...normalizeForOpenAI(request.messages),
  ];

  const wantsThinking = Boolean(request.thinking?.enabled);
  const zhipu = isZhipuLike(provider);
  // 关掉思考时必须显式告诉支持开关的服务商，否则它们仍按默认值思考；
  // withReasoning=false 是「网关不认思考参数」的降级重试，此时一个都不发
  const thinkingParam = !withReasoning
    ? {}
    : zhipu
      ? { thinking: { type: wantsThinking ? ('enabled' as const) : ('disabled' as const) } }
      : wantsThinking
        ? { reasoning_effort: request.thinking?.effort ?? 'medium' }
        : {};

  return {
    model: provider.model,
    messages: messages.map((message) => ({ role: message.role, content: toOpenAiContent(message) })),
    temperature: request.temperature,
    [tokenParam]: request.maxTokens,
    stream: request.stream,
    ...thinkingParam,
  };
}

/**
 * OpenAI Chat Completions 兼容实现。
 * 兼容 DeepSeek / Moonshot / 硅基流动 / vLLM / Ollama 等；
 * 针对新版 OpenAI 推理模型要求 max_completion_tokens 的情况做了一次自动降级重试。
 */
export async function chatOpenAI(
  params: {
    provider: ProviderConfig;
    apiKey: string;
    request: ChatRequest;
    signal?: AbortSignal;
    timeoutMs?: number;
  } & ChatStreamCallbacks,
): Promise<ChatResult> {
  const { provider, apiKey, request, signal } = params;

  if (!provider.baseUrl.trim()) throw new ApiError('bad-request', '接口地址为空。');
  if (!provider.model.trim()) throw new ApiError('bad-request', '模型名为空。');
  if (!apiKey.trim()) throw new ApiError('auth', '未填写 API Key。');

  const run = async (
    tokenParam: 'max_tokens' | 'max_completion_tokens',
    withReasoning: boolean,
  ): Promise<ChatResult> => {
    const link = linkAbort(signal, params.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    try {
      const response = await llmFetch(openAiEndpoint(provider.baseUrl), {
        method: 'POST',
        headers: apiHeaders({ Authorization: `Bearer ${apiKey.trim()}` }),
        body: JSON.stringify(buildBody(provider, request, tokenParam, withReasoning)),
        signal: link.signal,
      });

      await assertOk(response);

      if (!request.stream) {
        const json = (await response.json()) as {
          usage?: {
            prompt_tokens?: number;
            completion_tokens?: number;
            prompt_tokens_details?: { cached_tokens?: number };
          };
        };
        const text = extractOpenAiFullText(json);
        const usage = json.usage
          ? {
              input: json.usage.prompt_tokens,
              output: json.usage.completion_tokens,
              cached: json.usage.prompt_tokens_details?.cached_tokens,
            }
          : undefined;
        if (usage) params.onUsage?.(usage);
        params.onDelta?.(text);
        return { text, usage };
      }

      let text = '';
      let usage: ChatResult['usage'];
      let streamError: string | undefined;

      await readSse(
        response,
        (event) => {
          const delta = parseOpenAiEvent(event);
          if (!delta) return;
          if (delta.error) {
            streamError = delta.error;
            return;
          }
          if (delta.reasoning) params.onReasoning?.(delta.reasoning);
          if (delta.text) {
            text += delta.text;
            params.onDelta?.(delta.text);
          }
          if (delta.usage) usage = delta.usage;
        },
        signal,
      );

      if (streamError) throw new ApiError('server', streamError);
      if (usage) params.onUsage?.(usage);
      return { text, usage };
    } catch (error) {
      if (link.timedOut()) {
        const seconds = Math.round((params.timeoutMs ?? DEFAULT_TIMEOUT_MS) / 1000);
        throw new ApiError('timeout', `请求超时（超过 ${seconds} 秒）。`);
      }
      throw describeThrown(error);
    } finally {
      link.cleanup();
    }
  };

  const isBadRequest = (error: unknown) => error instanceof ApiError && error.kind === 'bad-request';

  try {
    return await run('max_tokens', true);
  } catch (error) {
    const detail = error instanceof ApiError ? (error.detail ?? '') : '';

    // 网关不认识思考参数：去掉思考参数重试一次
    if (isBadRequest(error) && /reasoning_effort|reasoning|thinking/i.test(detail)) {
      return run('max_tokens', false);
    }

    // 新版 OpenAI 推理模型只认 max_completion_tokens
    if (isBadRequest(error) && /max_tokens|max_completion_tokens|unsupported parameter/i.test(detail)) {
      return run('max_completion_tokens', true);
    }

    throw error;
  }
}
