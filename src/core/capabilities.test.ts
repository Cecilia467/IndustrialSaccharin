import { describe, expect, it } from 'vitest';

import {
  CAPABILITY_KEYS,
  DEFAULT_CAPABILITIES,
  countEnabledCapabilities,
  normalizeCapabilities,
  thinkingBudgetFor,
} from './capabilities';

describe('capabilities', () => {
  it('默认：流式开、思考与多模态关', () => {
    expect(DEFAULT_CAPABILITIES).toEqual({
      streaming: true,
      thinking: false,
      multimodal: false,
      thinkingEffort: 'medium',
    });
  });

  it('空数据 / 缺项按默认补', () => {
    expect(normalizeCapabilities(undefined)).toEqual(DEFAULT_CAPABILITIES);
    expect(normalizeCapabilities({})).toEqual(DEFAULT_CAPABILITIES);
    expect(normalizeCapabilities({ thinking: true })).toMatchObject({
      thinking: true,
      streaming: true,
      multimodal: false,
    });
  });

  it('非布尔值不覆盖默认，未知键丢弃', () => {
    const next = normalizeCapabilities({ streaming: 'no', future: true, thinkingEffort: 'max' });
    expect(next.streaming).toBe(true);
    expect(next.thinkingEffort).toBe('medium');
    expect(next).not.toHaveProperty('future');
  });

  it('思考强度只接受三档', () => {
    expect(normalizeCapabilities({ thinkingEffort: 'high' }).thinkingEffort).toBe('high');
    expect(normalizeCapabilities({ thinkingEffort: 'low' }).thinkingEffort).toBe('low');
    expect(normalizeCapabilities({ thinkingEffort: 'ultra' }).thinkingEffort).toBe('medium');
  });

  it('思考强度换算成 budget_tokens', () => {
    expect(thinkingBudgetFor('low')).toBe(1024);
    expect(thinkingBudgetFor('medium')).toBe(2048);
    expect(thinkingBudgetFor('high')).toBe(4096);
  });

  it('统计开启数量', () => {
    expect(countEnabledCapabilities(DEFAULT_CAPABILITIES)).toBe(1);
    expect(countEnabledCapabilities({ ...DEFAULT_CAPABILITIES, thinking: true, multimodal: true })).toBe(3);
    expect(CAPABILITY_KEYS).toHaveLength(3);
  });
});
