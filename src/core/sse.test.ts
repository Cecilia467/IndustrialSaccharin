import { describe, expect, it } from 'vitest';

import { createSseParser } from './sse';
import { parseAnthropicEvent, parseOpenAiEvent } from './wire';

describe('createSseParser', () => {
  it('解析单个事件', () => {
    const parser = createSseParser();
    const events = parser.push('data: hello\n\n');
    expect(events).toEqual([{ data: 'hello', event: undefined, id: undefined }]);
  });

  it('跨分片的半个事件会被缓存', () => {
    const parser = createSseParser();
    expect(parser.push('data: {"a"')).toEqual([]);
    expect(parser.push(':1}\n\n')).toEqual([{ data: '{"a":1}', event: undefined, id: undefined }]);
  });

  it('支持多行 data 与 event 字段', () => {
    const parser = createSseParser();
    const events = parser.push('event: content_block_delta\ndata: line1\ndata: line2\n\n');
    expect(events[0]).toMatchObject({ event: 'content_block_delta', data: 'line1\nline2' });
  });

  it('忽略注释行', () => {
    const parser = createSseParser();
    const events = parser.push(': keep-alive\n\ndata: ok\n\n');
    expect(events).toEqual([{ data: 'ok', event: undefined, id: undefined }]);
  });

  it('兼容 CRLF', () => {
    const parser = createSseParser();
    expect(parser.push('data: a\r\n\r\n')).toHaveLength(1);
  });

  it('CRLF 被拆开时仍能增量解析完整事件', () => {
    const parser = createSseParser();
    expect(parser.push('data: first\r')).toEqual([]);
    expect(parser.push('\ndata: second\r\n\r')).toEqual([]);
    expect(parser.push('\n')).toEqual([{ data: 'first\nsecond', event: undefined, id: undefined }]);
  });

  it('flush 能吐出没有结尾空行的残留事件', () => {
    const parser = createSseParser();
    expect(parser.push('data: tail')).toEqual([]);
    expect(parser.flush()).toEqual([{ data: 'tail', event: undefined, id: undefined }]);
  });
});

describe('parseOpenAiEvent', () => {
  it('读取 delta.content', () => {
    const delta = parseOpenAiEvent({ data: JSON.stringify({ choices: [{ delta: { content: '你' } }] }) });
    expect(delta?.text).toBe('你');
  });

  it('兼容 reasoning_content', () => {
    const delta = parseOpenAiEvent({
      data: JSON.stringify({ choices: [{ delta: { reasoning_content: '想' } }] }),
    });
    expect(delta?.reasoning).toBe('想');
  });

  it('[DONE] 视为结束', () => {
    expect(parseOpenAiEvent({ data: '[DONE]' })?.done).toBe(true);
  });

  it('读取 usage 与 finish_reason', () => {
    const delta = parseOpenAiEvent({
      data: JSON.stringify({
        choices: [{ delta: {}, finish_reason: 'stop' }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
    });
    expect(delta?.done).toBe(true);
    expect(delta?.usage).toEqual({ input: 10, output: 5 });
  });

  it('坏 JSON 不会抛错', () => {
    expect(parseOpenAiEvent({ data: '{oops' })).toBeNull();
  });
});

describe('parseAnthropicEvent', () => {
  it('读取 text_delta', () => {
    const delta = parseAnthropicEvent({
      event: 'content_block_delta',
      data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: '在' } }),
    });
    expect(delta?.text).toBe('在');
  });

  it('message_stop 结束', () => {
    expect(parseAnthropicEvent({ data: JSON.stringify({ type: 'message_stop' }) })?.done).toBe(true);
  });

  it('error 事件转成可读错误', () => {
    const delta = parseAnthropicEvent({
      data: JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }),
    });
    expect(delta?.error).toBe('Overloaded');
  });

  it('ping 与心跳被忽略', () => {
    expect(parseAnthropicEvent({ data: JSON.stringify({ type: 'ping' }) })).toBeNull();
  });

  it('message_start 带回输入 token', () => {
    const delta = parseAnthropicEvent({
      data: JSON.stringify({
        type: 'message_start',
        message: { usage: { input_tokens: 12, output_tokens: 0 } },
      }),
    });
    expect(delta?.usage).toEqual({ input: 12, output: 0 });
  });

  it('message_delta 带 usage', () => {
    const delta = parseAnthropicEvent({
      data: JSON.stringify({
        type: 'message_delta',
        usage: { output_tokens: 42 },
        delta: { stop_reason: 'end_turn' },
      }),
    });
    expect(delta?.usage).toEqual({ input: undefined, output: 42 });
    expect(delta?.done).toBe(true);
  });
});
