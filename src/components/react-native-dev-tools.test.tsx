import { afterEach, describe, expect, it, vi } from 'vitest';
import { Platform } from 'react-native';

import { renderText } from '@/test/render';
import { ErrorBoundary } from './error-boundary';
import { ReactNativeDevTools } from './react-native-dev-tools';

const { openDebugger, show, presses } = vi.hoisted(() => ({
  openDebugger: vi.fn(),
  show: vi.fn(),
  presses: [] as (() => void)[],
}));

vi.mock('react-native', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  Platform: {
    get OS() {
      return 'android';
    },
  },
  DevMenu: { show },
  TurboModuleRegistry: { get: (name: string) => (name === 'DevSettings' ? { openDebugger } : null) },
  Pressable: ({ onPress, children }: { onPress: () => void; children: React.ReactNode }) => {
    presses.push(onPress);
    return <button>{children}</button>;
  },
}));

describe('React Native 调试入口', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    presses.length = 0;
  });

  it('错误页保留重试，并且只在点击时调用对应原生功能', () => {
    vi.stubGlobal('__DEV__', true);
    const boundary = new ErrorBoundary({ children: null });
    boundary.state = ErrorBoundary.getDerivedStateFromError(new Error('render failed'));
    const text = renderText(<>{boundary.render()}</>, 'zh');
    expect(text).toContain('render failed');
    expect(text).toContain('打开 React Native 调试器');
    expect(text).toContain('React Native 开发菜单');
    expect(presses).toHaveLength(3);
    expect(openDebugger).not.toHaveBeenCalled();
    presses[1]?.();
    expect(openDebugger).toHaveBeenCalledOnce();
    expect(show).not.toHaveBeenCalled();
    presses[2]?.();
    expect(show).toHaveBeenCalledOnce();
  });

  it('Web 开发环境不显示原生入口', () => {
    vi.stubGlobal('__DEV__', true);
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('web');
    expect(renderText(<ReactNativeDevTools />)).toBe('');
  });
});
