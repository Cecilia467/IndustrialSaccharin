import { describe, expect, it } from 'vitest';

import type { ProviderConfig } from './types';
import { pickProvider } from './providers';

function provider(id: string): ProviderConfig {
  return {
    id,
    kind: 'openai',
    label: id,
    baseUrl: 'https://example.com/v1',
    model: 'm',
    temperature: 0.7,
    maxTokens: 100,
    hasKey: true,
    createdAt: 0,
    updatedAt: 0,
  };
}

const providers = [provider('p1'), provider('p2'), provider('p3')];

describe('pickProvider', () => {
  it('显式指定优先', () => {
    expect(
      pickProvider({ providers, explicitId: 'p3', conversationProviderId: 'p2', agentProviderId: 'p1' })?.id,
    ).toBe('p3');
  });

  it('会话绑定优先于智能体与默认', () => {
    expect(
      pickProvider({ providers, conversationProviderId: 'p2', agentProviderId: 'p1', activeProviderId: 'p1' })
        ?.id,
    ).toBe('p2');
  });

  it('智能体优先于默认', () => {
    expect(pickProvider({ providers, agentProviderId: 'p3', activeProviderId: 'p1' })?.id).toBe('p3');
  });

  it('都没绑定就用默认，再退到第一个', () => {
    expect(pickProvider({ providers, activeProviderId: 'p2' })?.id).toBe('p2');
    expect(pickProvider({ providers })?.id).toBe('p1');
  });

  it('指向已删除的接口会自动降级', () => {
    expect(
      pickProvider({ providers, explicitId: 'gone', conversationProviderId: 'gone', activeProviderId: 'p3' })
        ?.id,
    ).toBe('p3');
  });

  it('没有任何接口时返回 null', () => {
    expect(pickProvider({ providers: [] })).toBeNull();
  });
});
