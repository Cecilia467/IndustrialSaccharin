import { describe, expect, it } from 'vitest';

import type { Agent, Message } from '@/core/types';
import { renderMarkup, renderText } from '@/test/render';
import { MessageBubble } from './MessageBubble';

const agent: Agent = {
  id: 'agent-1',
  name: '糖精',
  gender: 'female',
  tagline: '',
  persona: '人设',
  greeting: '',
  temperature: 0.8,
  defaultMode: 'auto',
  createdAt: 0,
  updatedAt: 0,
};

function makeMessage(patch: Partial<Message> = {}): Message {
  return {
    id: 'm1',
    conversationId: 'c1',
    role: 'assistant',
    content: '在的。',
    createdAt: Date.UTC(2026, 11, 8, 12, 34),
    status: 'done',
    ...patch,
  };
}

function bubble(patch: Partial<Message> = {}) {
  return <MessageBubble message={makeMessage(patch)} agent={agent} onRetry={() => undefined} />;
}

describe('MessageBubble（消息气泡）', () => {
  it('用户消息：显示内容、时间与模式短标签', () => {
    const text = renderText(
      <MessageBubble
        message={makeMessage({ role: 'user', content: '在吗', meta: { mode: 'auto' } })}
        agent={agent}
        onRetry={() => undefined}
      />,
      'zh',
    );
    expect(text).toContain('在吗');
    expect(text).toContain('自动');
  });

  it('流式且无内容时显示「正在输入」占位', () => {
    const text = renderText(bubble({ content: '', status: 'streaming' }), 'zh');
    expect(text).toContain('正在输入');
    expect(text).toContain('生成中');
  });

  it('出错时显示错误文案与重试按钮', () => {
    const html = renderMarkup(bubble({ status: 'error', content: '', error: '接口返回 401' }), 'zh');
    expect(html).toContain('接口返回 401');
    expect(html).toContain('重试');
  });

  it('出错但没有具体文案时回退到默认提示', () => {
    expect(renderText(bubble({ status: 'error', content: '' }), 'zh')).toContain('生成失败');
  });

  it('手动代笔的回复带「由你撰写」标记，且不显示温度', () => {
    const text = renderText(
      bubble({ meta: { mode: 'manual', authoredByUser: true, temperature: 0.9 } }),
      'zh',
    );
    expect(text).toContain('由你撰写');
    expect(text).not.toContain('温度');
  });

  it('中断的回复带「已停止」标记', () => {
    expect(renderText(bubble({ meta: { mode: 'auto', stopped: true } }), 'zh')).toContain('已停止');
  });

  it('辅助模式的回复在气泡上方留下导演痕迹', () => {
    const withDirection = renderText(
      bubble({ meta: { mode: 'assisted', direction: '先冷嘲一句', temperature: 0.7 } }),
      'zh',
    );
    expect(withDirection).toContain('导演：先冷嘲一句');

    const withoutDirection = renderText(
      bubble({ meta: { mode: 'assisted', direction: '', temperature: 0.7 } }),
      'zh',
    );
    expect(withoutDirection).toContain('导演：自由发挥');
  });

  it('温度与 token 用量作为附注显示', () => {
    const text = renderText(bubble({ meta: { mode: 'auto', temperature: 0.8, tokens: 1234 } }), 'zh');
    expect(text).toContain('温度 0.8');
    expect(text).toContain('1.2k');
  });

  it('英文：气泡上的标记换成英文', () => {
    const text = renderText(bubble({ meta: { mode: 'manual', authoredByUser: true, stopped: true } }), 'en');
    expect(text).toContain('Written by you');
    expect(text).toContain('Stopped');
  });

  it('模型回复走 Markdown：粗体与代码块的文字都在', () => {
    const html = renderMarkup(
      bubble({ content: '这句**很重要**，还有 `inline` 代码。\n\n```ts\nconst a = 1;\n```' }),
      'zh',
    );
    expect(html).toContain('很重要');
    expect(html).toContain('inline');
    expect(html).toContain('const a = 1;');
    expect(html).toContain('ts');
  });

  it('用户自己写的内容不做 Markdown 解析（保持纯文本）', () => {
    const text = renderText(
      <MessageBubble
        message={makeMessage({ role: 'user', content: '这句**不该加粗**', meta: { mode: 'auto' } })}
        agent={agent}
        onRetry={() => undefined}
      />,
      'zh',
    );
    expect(text).toContain('**不该加粗**');
  });
});
