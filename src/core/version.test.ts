import { describe, expect, it } from 'vitest';

import { FALLBACK_VERSION, formatVersion, normalizeVersion } from './version';

describe('版本号归一化', () => {
  it('原样保留 app.json 里的版本名', () => {
    expect(normalizeVersion('202612')).toBe('202612');
    expect(normalizeVersion('0.1.0')).toBe('0.1.0');
  });

  it('去掉已有的 v 前缀，避免出现 vv202612', () => {
    expect(normalizeVersion('v202612')).toBe('202612');
    expect(normalizeVersion('VV1.2.3')).toBe('1.2.3');
  });

  it('去掉首尾空白', () => {
    expect(normalizeVersion('  202612  ')).toBe('202612');
  });

  it('非字符串 / 空串回退到兜底版本', () => {
    expect(normalizeVersion(undefined)).toBe(FALLBACK_VERSION);
    expect(normalizeVersion(null)).toBe(FALLBACK_VERSION);
    expect(normalizeVersion(202612)).toBe(FALLBACK_VERSION);
    expect(normalizeVersion('   ')).toBe(FALLBACK_VERSION);
    expect(normalizeVersion('v')).toBe(FALLBACK_VERSION);
  });

  it('展示时统一加 v 前缀', () => {
    expect(formatVersion('202612')).toBe('v202612');
    expect(formatVersion('v202612')).toBe('v202612');
    expect(formatVersion(undefined)).toBe(`v${FALLBACK_VERSION}`);
  });
});
