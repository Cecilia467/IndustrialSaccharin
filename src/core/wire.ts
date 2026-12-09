import type { SseEvent } from './sse';

export interface ParsedDelta {
  text?: string;
  reasoning?: string;
  done?: boolean;
  usage?: { input?: number; output?: number; cached?: number };
  error?: string;
}

interface OpenAIChunk {
  choices?: Array<{
    delta?: { content?: string | null; reasoning_content?: string | null };
    message?: { content?: string | null };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  };
  error?: { message?: string };
}

/** OpenAI 兼容流（OpenAI / DeepSeek / Moonshot / vLLM / Ollama …） */
export function parseOpenAiEvent(event: SseEvent): ParsedDelta | null {
  const data = event.data.trim();
  if (!data) return null;
  if (data === '[DONE]') return { done: true };

  let json: OpenAIChunk;
  try {
    json = JSON.parse(data) as OpenAIChunk;
  } catch {
    return null;
  }

  if (json.error?.message) return { error: json.error.message };

  const choice = json.choices?.[0];
  const text = choice?.delta?.content ?? choice?.message?.content ?? undefined;
  const reasoning = choice?.delta?.reasoning_content ?? undefined;

  const usage = json.usage
    ? {
        input: json.usage.prompt_tokens,
        output: json.usage.completion_tokens,
        cached: json.usage.prompt_tokens_details?.cached_tokens,
      }
    : undefined;

  const done = choice?.finish_reason != null ? true : undefined;

  if (!text && !reasoning && !usage && !done) return null;
  return { text: text ?? undefined, reasoning: reasoning ?? undefined, usage, done };
}

interface AnthropicChunk {
  type?: string;
  delta?: { type?: string; text?: string; thinking?: string; stop_reason?: string };
  message?: {
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      cache_read_input_tokens?: number;
      cache_creation_input_tokens?: number;
    };
  };
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_read_input_tokens?: number;
    cache_creation_input_tokens?: number;
  };
  error?: { type?: string; message?: string };
}

/** Anthropic 的缓存读取 token 按「已缓存的输入」计；创建时也算一次输入 */
function anthropicUsage(
  usage:
    | {
        input_tokens?: number;
        output_tokens?: number;
        cache_read_input_tokens?: number;
        cache_creation_input_tokens?: number;
      }
    | undefined,
): { input?: number; output?: number; cached?: number } | undefined {
  if (!usage) return undefined;
  return {
    input: usage.input_tokens,
    output: usage.output_tokens,
    cached: usage.cache_read_input_tokens,
  };
}

/** Anthropic Messages 流 */
export function parseAnthropicEvent(event: SseEvent): ParsedDelta | null {
  const data = event.data.trim();
  if (!data || data === '[DONE]') return data === '[DONE]' ? { done: true } : null;

  let json: AnthropicChunk;
  try {
    json = JSON.parse(data) as AnthropicChunk;
  } catch {
    return null;
  }

  const type = json.type ?? event.event;

  switch (type) {
    case 'error':
      return { error: json.error?.message ?? 'Anthropic 返回了错误事件。' };
    case 'content_block_delta': {
      if (json.delta?.type === 'thinking_delta') return { reasoning: json.delta.thinking };
      if (json.delta?.text) return { text: json.delta.text };
      return null;
    }
    case 'message_start':
      return json.message?.usage ? { usage: anthropicUsage(json.message.usage) } : null;
    case 'content_block_start':
    case 'content_block_stop':
    case 'ping':
      return null;
    case 'message_delta':
      return {
        usage: json.usage ? anthropicUsage(json.usage) : undefined,
        done: json.delta?.stop_reason != null ? true : undefined,
      };
    case 'message_stop':
      return { done: true };
    default:
      return null;
  }
}

/** 非流式响应提取全文（两种协议分别处理） */
export function extractOpenAiFullText(payload: unknown): string {
  const json = payload as OpenAIChunk;
  return json.choices?.[0]?.message?.content ?? json.choices?.[0]?.delta?.content ?? '';
}

export function extractAnthropicFullText(payload: unknown): string {
  const json = payload as { content?: Array<{ type?: string; text?: string }> };
  return (json.content ?? [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('');
}
