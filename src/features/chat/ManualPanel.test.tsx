import { describe, expect, it } from 'vitest';

import type { Agent } from '@/core/types';
import { renderMarkup, renderText } from '@/test/render';
import { ManualPanel } from './ManualPanel';

function makeAgent(patch: Partial<Agent> = {}): Agent {
  return {
    id: 'agent-1',
    name: '糖精',
    gender: 'female',
    tagline: '',
    persona: '测试人设',
    greeting: '',
    temperature: 0.8,
    defaultMode: 'manual',
    createdAt: 0,
    updatedAt: 0,
    ...patch,
  };
}

function panel(patch: Partial<Agent> = {}) {
  return <ManualPanel agent={makeAgent(patch)} onSend={() => undefined} onDelegate={() => undefined} />;
}

describe('ManualPanel（手动模式面板）', () => {
  it('中文：标题带角色名，并标明 0 token', () => {
    const text = renderText(panel(), 'zh');
    expect(text).toContain('以「糖精」身份撰写');
    expect(text).toContain('0 token');
    expect(text).toContain('以角色身份发送');
    expect(text).toContain('本条不调用模型');
  });

  it('没有标签时回退到默认提示，有标签则显示标签', () => {
    expect(renderText(panel(), 'zh')).toContain('以角色语气回复上一条消息');
    expect(renderText(panel({ tagline: '嘴硬心软' }), 'zh')).toContain('嘴硬心软');
  });

  it('输入框占位符与字数计数跟着角色名走', () => {
    const html = renderMarkup(panel(), 'zh');
    expect(html).toContain('以「糖精」的口吻回复');
    expect(html).toContain('0 字');
  });

  it('英文：整块文案换成英文', () => {
    const text = renderText(panel(), 'en');
    expect(text).toContain('Write as 糖精');
    expect(text).toContain('Send as the character');
    expect(text).toContain('0 chars');
    expect(text).not.toContain('以角色身份发送');
  });
});
