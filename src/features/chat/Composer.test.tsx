import { describe, expect, it, vi } from 'vitest';

import type { ProviderConfig } from '@/core/types';
import { renderText } from '@/test/render';
import { Composer } from './Composer';

// 图片选择依赖原生模块，静态渲染时用空实现顶掉
vi.mock('./pickChatImage', () => ({ pickChatImage: async () => null }));

const provider: ProviderConfig = {
  id: 'prov-1',
  kind: 'openai',
  label: 'DeepSeek 官方',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  temperature: 0.8,
  maxTokens: 2048,
  hasKey: true,
  createdAt: 0,
  updatedAt: 0,
};

function composer(patch: { totalTokens?: number; provider?: ProviderConfig | null } = {}) {
  return (
    <Composer
      mode="auto"
      provider={patch.provider === undefined ? provider : patch.provider}
      totalTokens={patch.totalTokens ?? 0}
      disabled={false}
      streaming={false}
      onSend={() => undefined}
      onStop={() => undefined}
    />
  );
}

describe('Composer（输入区页脚）', () => {
  it('中文：和模型名同一行展示本对话累计 token', () => {
    const text = renderText(composer({ totalTokens: 1234 }), 'zh');
    expect(text).toContain('DeepSeek 官方');
    expect(text).toContain('本对话已用 1.2k tok');
  });

  it('没有用量时显示 0', () => {
    expect(renderText(composer(), 'zh')).toContain('本对话已用 0 tok');
  });

  it('没有接口时回退到提示语，token 仍显示', () => {
    const text = renderText(composer({ provider: null, totalTokens: 50 }), 'zh');
    expect(text).toContain('未配置接口');
    expect(text).toContain('本对话已用 50 tok');
  });

  it('英文：整行切英文', () => {
    const text = renderText(composer({ totalTokens: 1234 }), 'en');
    expect(text).toContain('1.2k tok used in this chat');
  });
});
