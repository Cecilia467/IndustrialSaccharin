import { describe, expect, it } from 'vitest';

import {
  DEFAULT_FEATURES,
  FEATURE_KEYS,
  countEnabledFeatures,
  isFeatureKey,
  normalizeFeatures,
} from './features';

describe('feature flags', () => {
  it('默认全开，且每个键都有明确默认值', () => {
    for (const key of FEATURE_KEYS) {
      expect(DEFAULT_FEATURES[key]).toBe(true);
    }
  });

  it('空数据 / 缺项都按默认开处理', () => {
    expect(normalizeFeatures(undefined)).toEqual(DEFAULT_FEATURES);
    expect(normalizeFeatures({})).toEqual(DEFAULT_FEATURES);
    expect(normalizeFeatures({ markdown: false })).toMatchObject({
      markdown: false,
      pagination: true,
    });
  });

  it('丢弃未知键，避免备份里的脏数据进状态树', () => {
    const next = normalizeFeatures({ markdown: false, whatIsThis: true, another: 'x' });
    expect(Object.keys(next).sort()).toEqual([...FEATURE_KEYS].sort());
    expect(next).not.toHaveProperty('whatIsThis');
  });

  it('非布尔值不覆盖默认', () => {
    expect(normalizeFeatures({ markdown: 'no' as unknown as boolean }).markdown).toBe(true);
  });

  it('归一化旧配置时丢弃已移除的未读角标键', () => {
    const next = normalizeFeatures({ markdown: false, unreadBadges: true });
    expect(next).not.toHaveProperty('unreadBadges');
    expect(next.markdown).toBe(false);
  });

  it('isFeatureKey 只认已知键', () => {
    expect(isFeatureKey('markdown')).toBe(true);
    expect(isFeatureKey('nope')).toBe(false);
  });

  it('统计已开启数量', () => {
    expect(countEnabledFeatures(DEFAULT_FEATURES)).toBe(FEATURE_KEYS.length);
    const half = normalizeFeatures({ markdown: false, pagination: false });
    expect(countEnabledFeatures(half)).toBe(FEATURE_KEYS.length - 2);
  });
});
