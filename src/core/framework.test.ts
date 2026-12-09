import { describe, expect, it } from 'vitest';

import { describeFrameworks, formatPlatform, formatReactNativeVersion, presentFrameworks } from './framework';

describe('formatReactNativeVersion', () => {
  it('把原生常量对象拼成 x.y.z', () => {
    expect(formatReactNativeVersion({ major: 0, minor: 88, patch: 1 })).toBe('0.88.1');
  });

  it('带 prerelease 时接在后面', () => {
    expect(formatReactNativeVersion({ major: 0, minor: 88, patch: 0, prerelease: 'rc.1' })).toBe(
      '0.88.0-rc.1',
    );
  });

  it('字符串直接去空白返回', () => {
    expect(formatReactNativeVersion(' 0.88.1 ')).toBe('0.88.1');
  });

  it('缺字段 / 类型不对时返回 null（不吐 undefined）', () => {
    expect(formatReactNativeVersion({ major: 0, minor: 88 })).toBeNull();
    expect(formatReactNativeVersion({ major: '0', minor: 88, patch: 1 })).toBeNull();
    expect(formatReactNativeVersion(null)).toBeNull();
    expect(formatReactNativeVersion(undefined)).toBeNull();
    expect(formatReactNativeVersion(88)).toBeNull();
  });
});

describe('formatPlatform', () => {
  it('首字母大写', () => {
    expect(formatPlatform('web')).toBe('Web');
    expect(formatPlatform('android')).toBe('Android');
    expect(formatPlatform('ios')).toBe('iOS'.charAt(0).toUpperCase() + 'os');
  });

  it('空值返回 null', () => {
    expect(formatPlatform('')).toBeNull();
    expect(formatPlatform('   ')).toBeNull();
    expect(formatPlatform(undefined)).toBeNull();
  });
});

describe('describeFrameworks', () => {
  it('按固定顺序给出六行', () => {
    const rows = describeFrameworks({
      appVersion: '202612',
      sdkVersion: '58.0.0',
      expoVersion: '58.1.1',
      reactNativeVersion: { major: 0, minor: 88, patch: 1 },
      reactVersion: '19.3.0',
      platform: 'android',
    });

    expect(rows.map((row) => row.key)).toEqual(['app', 'sdk', 'expo', 'reactNative', 'react', 'platform']);
    expect(rows.map((row) => row.value)).toEqual([
      '202612',
      '58.0.0',
      '58.1.1',
      '0.88.1',
      '19.3.0',
      'Android',
    ]);
  });

  it('缺失项保留为 null，而不是 undefined 或空串', () => {
    const rows = describeFrameworks({ appVersion: '202612' });
    const sdk = rows.find((row) => row.key === 'sdk');
    expect(sdk?.value).toBeNull();
  });

  it('全是脏数据时一行有效值都没有', () => {
    const rows = describeFrameworks({ appVersion: '', sdkVersion: null, platform: '  ' });
    expect(presentFrameworks(rows)).toHaveLength(0);
  });

  it('presentFrameworks 过滤掉空行', () => {
    const rows = describeFrameworks({
      appVersion: '202612',
      reactVersion: '19.3.0',
      platform: 'web',
    });
    expect(presentFrameworks(rows).map((row) => row.key)).toEqual(['app', 'react', 'platform']);
  });
});
