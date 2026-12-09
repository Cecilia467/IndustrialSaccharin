import { ApiError, describeThrown } from '@/core/errors';
import { anthropicEndpoint } from '@/core/providers';
import { thinkingBudgetFor } from '@/core/capabilities';
import { parseImageDataUri } from '@/core/media';
import { normalizeForAnthropic } from '@/core/prompt';
import type { ChatRequest, ProviderConfig } from '@/core/types';
import { extractAnthropicFullText, parseAnthropicEvent } from '@/core/wire';

import { DEFAULT_TIMEOUT_MS, apiHeaders, assertOk, linkAbort, llmFetch, readSse } from './client';
import type { ChatResult, ChatStreamCallbacks } from './openai';

const ANTHROPIC_VERSION = '2023-06-01';

type CacheControl = { type: 'ephemeral' };
type AnthropicContentBlock = { type: string; text?: string; source?: unknown; cache_control?: CacheControl };
type AnthropicWireMessage = { role: 'user' | 'assistant'; content: string | AnthropicContentBlock[] };

/**
 * Anthropic Messages 协议。
 * 浏览器直连需要 anthropic-dangerous-direct-browser-access 头，否则会被 CORS 拦掉。
 */
export async function chatAnthropic(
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

  const messages: AnthropicWireMessage[] = normalizeForAnthropic(request.messages).map((message) => {
    const images = (message.images ?? [])
      .map((uri) => parseImageDataUri(uri))
      .filter((item): item is { mediaType: string; data: string } => Boolean(item));

    if (images.length === 0) return { role: message.role, content: message.content };

    // Anthropic 的图片是 content blocks；文字放最后，语气更自然
    return {
      role: message.role,
      content: [
        ...images.map((image) => ({
          type: 'image' as const,
          source: { type: 'base64' as const, media_type: image.mediaType, data: image.data },
        })),
        ...(message.content ? [{ type: 'text' as const, text: message.content }] : []),
      ],
    };
  });
  if (messages.length === 0) {
    throw new ApiError('bad-request', '没有可发送的消息，请先输入一条消息。');
  }

  // Prompt caching：system 是稳定的角色设定，最后一条消息是当前对话前缀。
  // 两处都打断点，下一轮即可命中「角色设定 + 历史对话」的缓存前缀。
  const system = request.system
    ? [{ type: 'text' as const, text: request.system, cache_control: { type: 'ephemeral' as const } }]
    : undefined;

  const last = messages[messages.length - 1]!;
  if (typeof last.content === 'string') {
    last.content = [
      { type: 'text' as const, text: last.content, cache_control: { type: 'ephemeral' as const } },
    ];
  } else if (last.content.length > 0) {
    const blocks = last.content.map((block, index) =>
      index === last.content.length - 1 ? { ...block, cache_control: { type: 'ephemeral' as const } } : block,
    );
    last.content = blocks;
  }

  const thinking = request.thinking?.enabled ?? false;
  const budget = thinking ? thinkingBudgetFor(request.thinking?.effort ?? 'medium') : 0;

  const body = {
    model: provider.model,
    // 思考要求 max_tokens > budget_tokens
    max_tokens: thinking ? Math.max(request.maxTokens, budget + 1024) : request.maxTokens,
    // 开思考时 Anthropic 要求 temperature 为 1
    temperature: thinking ? 1 : request.temperature,
    system,
    messages,
    stream: request.stream,
    ...(thinking ? { thinking: { type: 'enabled' as const, budget_tokens: budget } } : {}),
  };

  const link = linkAbort(signal, params.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await llmFetch(anthropicEndpoint(provider.baseUrl), {
      method: 'POST',
      headers: apiHeaders({
        'x-api-key': apiKey.trim(),
        'anthropic-version': ANTHROPIC_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true',
      }),
      body: JSON.stringify(body),
      signal: link.signal,
    });

    await assertOk(response);

    if (!request.stream) {
      const json = (await response.json()) as {
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = extractAnthropicFullText(json);
      const usage = json.usage
        ? { input: json.usage.input_tokens, output: json.usage.output_tokens }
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
        const delta = parseAnthropicEvent(event);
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
        if (delta.usage) {
          usage = {
            input: delta.usage.input ?? usage?.input,
            output: delta.usage.output ?? usage?.output,
          };
        }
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
}
