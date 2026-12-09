export interface SseEvent {
  event?: string;
  data: string;
  id?: string;
}

/**
 * 增量 SSE 解析器（Server-Sent Events）。
 * 网络分片可能把一个事件劈成两半，因此必须缓存半行；这是流式对话最常见的 bug 来源。
 */
export function createSseParser() {
  let buffer = '';
  let trailingCR = false;

  return {
    push(chunk: string): SseEvent[] {
      const normalized = `${trailingCR ? '\r' : ''}${chunk}`;
      trailingCR = normalized.endsWith('\r');
      buffer += normalized.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      if (trailingCR) buffer = buffer.slice(0, -1);
      const events: SseEvent[] = [];

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const raw = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const parsed = parseBlock(raw);
        if (parsed) events.push(parsed);
        boundary = buffer.indexOf('\n\n');
      }
      return events;
    },

    /** 流结束时刷新残留数据（有的服务端不发最后的分隔空行）。 */
    flush(): SseEvent[] {
      if (trailingCR) {
        buffer += '\n';
        trailingCR = false;
      }
      if (!buffer.trim()) {
        buffer = '';
        return [];
      }
      const parsed = parseBlock(buffer);
      buffer = '';
      return parsed ? [parsed] : [];
    },
  };
}

function parseBlock(raw: string): SseEvent | null {
  const dataLines: string[] = [];
  let event: string | undefined;
  let id: string | undefined;

  for (const line of raw.split('\n')) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    if (field === 'data') dataLines.push(value);
    else if (field === 'event') event = value;
    else if (field === 'id') id = value;
  }

  if (dataLines.length === 0) return null;
  return { data: dataLines.join('\n'), event, id };
}
