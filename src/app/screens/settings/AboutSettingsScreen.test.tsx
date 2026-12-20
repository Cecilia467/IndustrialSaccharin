import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderText } from '@/test/render';
import { AboutSettingsScreen } from './AboutSettingsScreen';

vi.mock('@/app/navigation', () => ({}));

// 版本号来自 expo-constants / Platform / react；测试里固定成真实构建会看到的值，
// 断言「显示的是运行时读到的版本」而不是写死的字符串
vi.mock('expo-constants', () => ({
  default: {
    expoConfig: { version: '202612', sdkVersion: '58.0.0' },
    expoVersion: null,
  },
}));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    DevMenu: { show: vi.fn() },
    TurboModuleRegistry: {
      get: (name: string) => (name === 'DevSettings' ? { openDebugger: vi.fn() } : null),
    },
    Platform: {
      ...(actual.Platform as Record<string, unknown>),
      OS: 'android',
      constants: { reactNativeVersion: { major: 0, minor: 88, patch: 1 } },
    },
  };
});

const navigation = { goBack: () => undefined } as never;

describe('AboutSettingsScreen（关于）', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('显示应用名（中英）与作者', () => {
    const text = renderText(<AboutSettingsScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(text).toContain('|Saccharin|糖精|');
    expect(text).toContain('作者：曦予');
  });

  it('原生开发包提供直接调试和本机开发菜单', () => {
    vi.stubGlobal('__DEV__', true);
    const text = renderText(<AboutSettingsScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(text).toContain('打开 React Native 调试器');
    expect(text).toContain('Metro');
    expect(text).toContain('React Native 开发菜单');
  });

  it('生产包不显示开发入口', () => {
    const text = renderText(<AboutSettingsScreen navigation={navigation} route={{} as never} />, 'en');

    expect(text).not.toContain('DevTools');
    expect(text).not.toContain('Dev Menu');
  });

  it('版本号读的是 app.json 而不是写死的旧值', () => {
    const text = renderText(<AboutSettingsScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(text).toContain('202612');
    expect(text).not.toContain('v0.1.0');
  });

  it('展示框架版本：Expo SDK、React Native、React、平台', () => {
    const text = renderText(<AboutSettingsScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(text).toContain('版本信息');
    expect(text).toContain('Expo SDK');
    expect(text).toContain('58.0.0');
    expect(text).toContain('React Native');
    expect(text).toContain('0.88.1');
    expect(text).toContain('React');
    expect(text).toContain('运行平台');
    expect(text).toContain('Android');
  });

  it('Expo Go 版本为 null 时不渲染那一行', () => {
    const text = renderText(<AboutSettingsScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(text).not.toContain('Expo Go');
  });

  it('不再显示隐私入口与功能统计（已挪到设置首页）', () => {
    const text = renderText(<AboutSettingsScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(text).not.toContain('隐私与数据');
    expect(text).not.toContain('个功能已开启');
    expect(text).not.toContain('客户端直连');
  });

  it('英文界面下标签切英文，应用名与版本号保持不变', () => {
    const text = renderText(<AboutSettingsScreen navigation={navigation} route={{} as never} />, 'en');

    expect(text).toContain('By 曦予');
    expect(text).toContain('|Saccharin|糖精|');
    expect(text).toContain('Versions');
    expect(text).toContain('App version');
  });
});
