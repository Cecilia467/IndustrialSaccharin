/**
 * 测试用的 safe-area 桩件。
 *
 * `react-native-safe-area-context` 的 node 入口是未编译的 TS/Flow 源码，
 * vitest 直接解析会报 `Unexpected token 'typeof'`。
 * 组件测试只关心内容，不关心安全区内边距，这里退化成普通 View。
 */
import { View, type ViewProps } from 'react-native';

export const SafeAreaProvider = View;
export const SafeAreaView = View;

export function useSafeAreaInsets() {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

export function useSafeAreaFrame() {
  return { x: 0, y: 0, width: 390, height: 844 };
}

export type EdgeInsets = { top: number; right: number; bottom: number; left: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type SafeAreaViewProps = ViewProps;
