/**
 * 组件测试的运行时垫片。
 *
 * 组件会（间接）引入 expo / react-native 相关模块，node 下缺这些全局量或原生模块：
 * - `__DEV__`：RN 的构建期开关，Expo 的 async-require 会读它
 * - AsyncStorage / SecureStore：原生实现，用内存替身顶掉
 * 这里只做最小化补齐，不引入 jsdom。
 */
import { vi } from 'vitest';

const globalScope = globalThis as typeof globalThis & { __DEV__?: boolean };
globalScope.__DEV__ = false;

const memory = new Map<string, string>();

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => memory.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      memory.set(key, value);
    },
    removeItem: async (key: string) => {
      memory.delete(key);
    },
  },
}));

vi.mock('expo-secure-store', () => {
  const keys = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => keys.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      keys.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      keys.delete(key);
    },
    isAvailableAsync: async () => true,
  };
});

vi.mock('expo-clipboard', () => ({
  setStringAsync: async () => true,
  getStringAsync: async () => '',
}));
