import {
  DevMenu,
  Platform,
  Pressable,
  Text,
  TurboModuleRegistry,
  View,
  type TurboModule,
} from 'react-native';

import { useT } from '@/i18n';

// RN 的公开 DevSettings 只包装了 reload 等操作，直接唤起 DevTools 由原生模块提供。
interface NativeDevSettings extends TurboModule {
  openDebugger?: () => void;
}

export function ReactNativeDevTools() {
  const t = useT();
  if (!__DEV__ || Platform.OS === 'web') return null;

  const settings = TurboModuleRegistry.get<NativeDevSettings>('DevSettings');
  return (
    <View className="gap-2">
      {settings?.openDebugger ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => settings.openDebugger?.()}
          className="items-center rounded-md border border-border bg-card px-4 py-3 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-foreground">{t('dev.openDebugger')}</Text>
          <Text className="mt-1 text-center text-xs text-muted-foreground">{t('dev.metroHint')}</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => DevMenu.show()}
        className="items-center rounded-md px-4 py-3 active:opacity-80"
      >
        <Text className="text-sm font-semibold text-primary">{t('dev.menu')}</Text>
      </Pressable>
    </View>
  );
}
