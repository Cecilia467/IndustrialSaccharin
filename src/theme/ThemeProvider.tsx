import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { colorScheme } from 'nativewind';
import { View } from 'react-native';

import { useThemeVars } from './useThemeVars';

/**
 * 主题根节点：应用只提供深色主题。
 *
 * 1. `colorScheme.set('dark')`：让 NativeWind 的 dark: 变体与 Web 上的 .dark 类生效；
 * 2. `useThemeVars()`：把变量显式挂到根 View，原生端才能让 class 颜色跟着变。
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const themeVars = useThemeVars();

  useEffect(() => {
    colorScheme.set('dark');
  }, []);

  return (
    <View style={themeVars} className="flex-1 bg-background">
      <StatusBar style="light" />
      {children}
    </View>
  );
}
