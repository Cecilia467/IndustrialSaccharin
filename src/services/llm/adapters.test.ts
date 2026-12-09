import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/core/errors';
import type { ChatRequest, ProviderConfig } from '@/core/types';

import { chatAnthropic } from './anthropic';
import { setLlmFetch } from './client';
import { retryDelay, runChat } from './index';
import { chatOpenAI } from './openai';

// expo/fetch 在 Node 里不可用；适配层通过 setLlmFetch 注入假网络层
vi.mock('expo/fetch', () => ({ fetch: vi.fn() }));

const provider: ProviderConfig = {
  id: 'p1',
  kind: 'openai',
  label: '测试',
  baseUrl: 'https://example.com/v1',
  model: 'test-model',
  temperature: 0.7,
  maxTokens: 512,
  hasKey: true,
  createdAt: 0,
  updatedAt: 0,
};

const request: ChatRequest = {
  system: '你是测试角色',
  messages: [
    { role: 'assistant', content: '开场白' },
    { role: 'user', content: '你好' },
  ],
  temperature: 0.8,
  maxTokens: 256,
  stream: true,
};

function sseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

interface Call {
  url: string;
  init: RequestInit;
}

function fakeFetch(handler: (call: Call, index: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  setLlmFetch(async (url, init) => {
    const call = { url, init: init ?? {} };
    calls.push(call);
    return handler(call, calls.length - 1);
  });
  return calls;
}

beforeEach(() => {
  setLlmFetch(null);
});

afterEach(() => {
  setLlmFetch(null);
});

describe('chatOpenAI', () => {
  it('流式增量拼接并回调 usage', async () => {
    fakeFetch(() =>
      sseResponse([
        'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"好"}}]}\n\n',
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":2}}\n\n',
        'data: [DONE]\n\n',
      ]),
    );

    const deltas: string[] = [];
    let usage: { input?: number; output?: number } | undefined;
    const result = await chatOpenAI({
      provider,
      apiKey: 'sk-test',
      request,
      onDelta: (text) => deltas.push(text),
      onUsage: (value) => {
        usage = value;
      },
    });

    expect(deltas).toEqual(['你', '好']);
    expect(result.text).toBe('你好');
    expect(usage).toEqual({ input: 10, output: 2 });
  });

  it('system 消息放最前面，并带上 Bearer 头', async () => {
    const calls = fakeFetch(() => sseResponse(['data: [DONE]\n\n']));

    await chatOpenAI({ provider, apiKey: 'sk-test', request });

    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body.messages[0]).toEqual({ role: 'system', content: '你是测试角色' });
    expect(body.model).toBe('test-model');
    expect(body.stream).toBe(true);
    expect((calls[0]?.init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
  });

  it('max_tokens 不被支持时自动改用 max_completion_tokens 重试', async () => {
    const calls = fakeFetch((_call, index) => {
      if (index === 0) {
        return new Response(JSON.stringify({ error: { message: "Unsupported parameter: 'max_tokens'" } }), {
          status: 400,
        });
      }
      return sseResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', 'data: [DONE]\n\n']);
    });

    const result = await chatOpenAI({ provider, apiKey: 'sk-test', request });

    expect(result.text).toBe('ok');
    expect(calls).toHaveLength(2);
    const first = JSON.parse(String(calls[0]?.init.body));
    const second = JSON.parse(String(calls[1]?.init.body));
    expect(first.max_tokens).toBe(256);
    expect(second.max_completion_tokens).toBe(256);
    expect(second.max_tokens).toBeUndefined();
  });

  it('401 映射成 auth 错误', async () => {
    fakeFetch(() => new Response(JSON.stringify({ error: { message: 'Invalid key' } }), { status: 401 }));

    await expect(chatOpenAI({ provider, apiKey: 'bad', request })).rejects.toMatchObject({
      name: 'ApiError',
      kind: 'auth',
      status: 401,
    });
  });

  it('缺少 Key 时直接拒绝，不发请求', async () => {
    const calls = fakeFetch(() => sseResponse(['data: [DONE]\n\n']));
    await expect(chatOpenAI({ provider, apiKey: '  ', request })).rejects.toBeInstanceOf(ApiError);
    expect(calls).toHaveLength(0);
  });
});

describe('chatAnthropic', () => {
  const anthropicProvider: ProviderConfig = {
    ...provider,
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
  };

  it('解析 content_block_delta 并拼接', async () => {
    fakeFetch(() =>
      sseResponse([
        'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12}}}\n\n',
        'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"在"}}\n\n',
        'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"的"}}\n\n',
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":7}}\n\n',
        'event: message_stop\ndata: {"type":"message_stop"}\n\n',
      ]),
    );

    let usage: { input?: number; output?: number } | undefined;
    const result = await chatAnthropic({
      provider: anthropicProvider,
      apiKey: 'sk-ant',
      request,
      onUsage: (value) => {
        usage = value;
      },
    });

    expect(result.text).toBe('在的');
    expect(usage).toEqual({ input: 12, output: 7 });
  });

  it('system 独立字段，首条 assistant 开场白被剥离，并带 x-api-key', async () => {
    const calls = fakeFetch(() => sseResponse(['event: message_stop\ndata: {"type":"message_stop"}\n\n']));

    await chatAnthropic({ provider: anthropicProvider, apiKey: 'sk-ant', request });

    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body.system).toEqual([
      { type: 'text', text: '你是测试角色', cache_control: { type: 'ephemeral' } },
    ]);
    expect(body.messages).toEqual([
      {
        role: 'user',
        content: [{ type: 'text', text: '你好', cache_control: { type: 'ephemeral' } }],
      },
    ]);
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-ant');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
  });

  it('system 与最后一条消息都带 cache_control，便于下一轮命中前缀缓存', async () => {
    const calls = fakeFetch(() => sseResponse(['event: message_stop\ndata: {"type":"message_stop"}\n\n']));

    await chatAnthropic({ provider: anthropicProvider, apiKey: 'sk-ant', request });

    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body.system[0].cache_control).toEqual({ type: 'ephemeral' });
    const lastMessage = body.messages[body.messages.length - 1];
    expect(Array.isArray(lastMessage.content)).toBe(true);
    expect(lastMessage.content.at(-1).cache_control).toEqual({ type: 'ephemeral' });
  });

  it('没有可发送消息时给出可读错误', async () => {
    await expect(
      chatAnthropic({
        provider: anthropicProvider,
        apiKey: 'sk-ant',
        request: { ...request, messages: [{ role: 'assistant', content: '只有开场白' }] },
      }),
    ).rejects.toMatchObject({ kind: 'bad-request' });
  });

  it('流内 error 事件转成 ApiError', async () => {
    fakeFetch(() =>
      sseResponse([
        'event: error\ndata: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}\n\n',
      ]),
    );

    await expect(
      chatAnthropic({ provider: anthropicProvider, apiKey: 'sk-ant', request }),
    ).rejects.toMatchObject({
      kind: 'server',
    });
  });
});

describe('runChat 重试策略', () => {
  it('429 后自动重试并成功', async () => {
    const calls = fakeFetch((_call, index) => {
      if (index === 0) {
        return new Response(JSON.stringify({ error: { message: 'rate limited' } }), { status: 429 });
      }
      return sseResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', 'data: [DONE]\n\n']);
    });

    const result = await runChat({ provider, apiKey: 'sk-test', request, maxRetries: 1 });
    expect(result.text).toBe('ok');
    expect(calls).toHaveLength(2);
  });

  it('401 不重试', async () => {
    const calls = fakeFetch(
      () => new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 }),
    );
    await expect(runChat({ provider, apiKey: 'bad', request, maxRetries: 2 })).rejects.toMatchObject({
      kind: 'auth',
    });
    expect(calls).toHaveLength(1);
  });

  it('已经输出内容后不再重试（避免重复半截回复）', async () => {
    const encoder = new TextEncoder();
    const calls = fakeFetch(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"半"}}]}\n\n'));
              // 先让消费者读到这一块，再制造网络错误：模拟「输出到一半断线」
              setTimeout(() => controller.error(new Error('network down')), 0);
            },
          }),
          { status: 200 },
        ),
    );

    await expect(runChat({ provider, apiKey: 'sk-test', request, maxRetries: 2 })).rejects.toBeTruthy();
    expect(calls).toHaveLength(1);
  });

  it('额度/余额类 429 不重试，并给出配额错误', async () => {
    const calls = fakeFetch(
      () =>
        new Response(
          JSON.stringify({
            error: { code: '1113', message: 'Insufficient balance or no resource package.' },
          }),
          { status: 429 },
        ),
    );

    await expect(runChat({ provider, apiKey: 'sk-test', request, maxRetries: 2 })).rejects.toMatchObject({
      kind: 'quota',
      message: expect.stringContaining('余额'),
    });
    expect(calls).toHaveLength(1);
  });

  it('免费模型并发 429（1302）按限流重试', async () => {
    const calls = fakeFetch((_call, index) => {
      if (index === 0) {
        return new Response(JSON.stringify({ error: { code: '1302', message: '您的账户已达到速率限制' } }), {
          status: 429,
        });
      }
      return sseResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', 'data: [DONE]\n\n']);
    });

    const result = await runChat({ provider, apiKey: 'sk-test', request, maxRetries: 1 });
    expect(result.text).toBe('ok');
    expect(calls).toHaveLength(2);
  });

  it('退避时间递增且有上限', () => {
    expect(retryDelay(1)).toBeGreaterThanOrEqual(600);
    expect(retryDelay(10)).toBeLessThan(4300);
  });
});

describe('思考 / 流式开关真正进入请求体', () => {
  const thinkingRequest: ChatRequest = {
    ...request,
    stream: true,
    thinking: { enabled: true, effort: 'high' },
  };
  const offRequest: ChatRequest = { ...request, stream: false, thinking: { enabled: false, effort: 'high' } };

  it('关闭流式时 body.stream 为 false', async () => {
    const calls = fakeFetch(
      () => new Response(JSON.stringify({ choices: [{ message: { content: 'x' } }] }), { status: 200 }),
    );
    await chatOpenAI({ provider, apiKey: 'sk-test', request: offRequest });
    expect(JSON.parse(String(calls[0]?.init.body)).stream).toBe(false);
  });

  it('普通网关：开思考发 reasoning_effort，关思考不发任何思考参数', async () => {
    const calls = fakeFetch(() => sseResponse(['data: [DONE]\n\n']));
    await chatOpenAI({ provider, apiKey: 'sk-test', request: thinkingRequest });
    expect(JSON.parse(String(calls[0]?.init.body)).reasoning_effort).toBe('high');

    const calls2 = fakeFetch(
      () => new Response(JSON.stringify({ choices: [{ message: { content: 'x' } }] }), { status: 200 }),
    );
    await chatOpenAI({ provider, apiKey: 'sk-test', request: offRequest });
    const body = JSON.parse(String(calls2[0]?.init.body));
    expect(body.reasoning_effort).toBeUndefined();
    expect(body.thinking).toBeUndefined();
  });

  it('GLM / 智谱：用 thinking.type 显式开关，避免关掉后仍思考', async () => {
    const zhipu: ProviderConfig = {
      ...provider,
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      model: 'glm-4.7-flash',
    };

    const calls = fakeFetch(() => sseResponse(['data: [DONE]\n\n']));
    await chatOpenAI({ provider: zhipu, apiKey: 'sk-test', request: thinkingRequest });
    expect(JSON.parse(String(calls[0]?.init.body)).thinking).toEqual({ type: 'enabled' });

    const calls2 = fakeFetch(
      () => new Response(JSON.stringify({ choices: [{ message: { content: 'x' } }] }), { status: 200 }),
    );
    await chatOpenAI({ provider: zhipu, apiKey: 'sk-test', request: offRequest });
    const body = JSON.parse(String(calls2[0]?.init.body));
    expect(body.thinking).toEqual({ type: 'disabled' });
    expect(body.reasoning_effort).toBeUndefined();
  });
});
