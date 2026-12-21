import {
  DevMenu,
  Platform,
  Pressable,
  Text,
  TurboModuleRegistry,
  View,
  type TurboModule,
} from 'react-native';

import { useLocale } from '@/i18n';

// RN 的公开 DevSettings 只包装了 reload 等操作，直接唤起 DevTools 由原生模块提供。
interface NativeDevSettings extends TurboModule {
  openDebugger?: () => void;
}

export function ReactNativeDevTools() {
  const locale = useLocale();
  if (!__DEV__ || Platform.OS === 'web') return null;

  // 文案也放在开发分支内，让生产 bundle 一并移除。
  const en = locale === 'en';
  const settings = TurboModuleRegistry.get<NativeDevSettings>('DevSettings');
  return (
    <View className="gap-2">
      {settings?.openDebugger ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => settings.openDebugger?.()}
          className="items-center rounded-md border border-border bg-card px-4 py-3 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-foreground">
            {en ? 'Open React Native DevTools' : '打开 React Native 调试器'}
          </Text>
          <Text className="mt-1 text-center text-xs text-muted-foreground">
            {en
              ? 'Connect to Metro to open DevTools on your computer.'
              : '需连接 Metro，调试器将在电脑上打开。'}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => DevMenu.show()}
        className="items-center rounded-md px-4 py-3 active:opacity-80"
      >
        <Text className="text-sm font-semibold text-primary">
          {en ? 'React Native Dev Menu' : 'React Native 开发菜单'}
        </Text>
      </Pressable>
    </View>
  );
}
