import { describe, expect, it } from 'vitest';

import { keyboardInsetFor, type KeyboardInsetInput } from './keyboard';

const base: KeyboardInsetInput = {
  platform: 'android',
  keyboardHeight: 300,
  bottomInset: 24,
  restWindowHeight: 800,
  currentWindowHeight: 800,
};

describe('keyboardInsetFor', () => {
  it('Web 永远不补', () => {
    expect(keyboardInsetFor({ ...base, platform: 'web' })).toBe(0);
  });

  it('没有键盘事件时不补', () => {
    expect(keyboardInsetFor({ ...base, keyboardHeight: 0 })).toBe(0);
    expect(keyboardInsetFor({ ...base, keyboardHeight: Number.NaN })).toBe(0);
  });

  it('iOS：减掉已经被 SafeAreaView 吃掉的底部安全区', () => {
    expect(keyboardInsetFor({ ...base, platform: 'ios', keyboardHeight: 336, bottomInset: 34 })).toBe(302);
  });

  it('Android edge-to-edge（窗口没被压短）：按键盘高度自己补，且不扣安全区', () => {
    // 多让出导航栏那几像素只是留条空缝，不能因为扣掉它让输入框被盖住
    expect(keyboardInsetFor({ ...base, currentWindowHeight: 800 })).toBe(300);
    // 只差几像素的抖动不算「被压短」
    expect(keyboardInsetFor({ ...base, currentWindowHeight: 795 })).toBe(300);
  });

  it('Android 窗口被系统压短（adjustResize）：不能再补，否则双倍让位', () => {
    expect(keyboardInsetFor({ ...base, currentWindowHeight: 500 })).toBe(0);
  });

  it('键盘比安全区还矮时结果不为负', () => {
    // iOS：扣掉安全区后夹到 0
    expect(keyboardInsetFor({ ...base, platform: 'ios', keyboardHeight: 10, bottomInset: 34 })).toBe(0);
    // Android 不扣安全区，键盘再矮也照实补
    expect(keyboardInsetFor({ ...base, keyboardHeight: 10 })).toBe(10);
  });
});
