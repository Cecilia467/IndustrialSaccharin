import { useEffect } from 'react';
import { Text, View } from 'react-native';
import * as ExpoCrypto from 'expo-crypto';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RootNavigator } from './src/app/navigation';
import { ErrorBoundary } from './src/components/error-boundary';
import { loadDiagnostics } from './src/services/diagnostics';
import { mark } from './src/services/perf';
import { ThemeProvider } from './src/theme/ThemeProvider';
import { useAppStore } from './src/state/useAppStore';

/**
 * Hermes 没有全局 crypto.getRandomValues，而备份加密需要安全随机数。
 * 用 expo-crypto 在应用启动时补上，Web 端本来就有，不会覆盖。
 */
const cryptoHost = globalThis as unknown as {
  crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array };
};
if (!cryptoHost.crypto?.getRandomValues) {
  cryptoHost.crypto = {
    ...(cryptoHost.crypto ?? {}),
    getRandomValues: (array: Uint8Array) => ExpoCrypto.getRandomValues(array),
  };
}

function HydrationGate({ children }: { children: React.ReactNode }) {
  mark('render');
  const hydrated = useAppStore((s) => s.hydrated);
  const setHydrated = useAppStore((s) => s.setHydrated);

  // 兜底：极端情况下 persist 回调不触发，800ms 后也放行，避免白屏
  useEffect(() => {
    void loadDiagnostics();
  }, []);

  useEffect(() => {
    if (hydrated) {
      mark('ui-ready');
      return;
    }
    const timer = setTimeout(() => setHydrated(true), 800);
    return () => clearTimeout(timer);
  }, [hydrated, setHydrated]);

  if (!hydrated) {
    return (
      <View className="flex-1 items-center justify-center gap-2 bg-background">
        <Text className="text-3xl">🍬</Text>
        <Text className="text-sm text-muted-foreground">正在打开 Saccharin…</Text>
      </View>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <ErrorBoundary>
            <HydrationGate>
              <RootNavigator />
            </HydrationGate>
          </ErrorBoundary>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
