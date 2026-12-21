import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ScrollView } from './ui/scroll';

import { translate } from '@/i18n';
import { recordDiagnostic } from '@/services/diagnostics';
import { useAppStore } from '@/state/useAppStore';
import { ReactNativeDevTools } from './react-native-dev-tools';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * 渲染期崩溃兜底：不让用户看到白屏，同时把错误写进诊断日志。
 * 只捕获渲染 / 生命周期错误；网络与协议错误由 ApiError 负责。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    recordDiagnostic(new Error(`${error.message}\n${info.componentStack ?? ''}`), 'boundary');
  }

  private reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    // 类组件不能用 hook：崩溃界面按当前语言直接取一次文案即可
    const locale = useAppStore.getState().language;
    const t = (key: string) => translate(locale, key);

    return (
      <View className="flex-1 items-center justify-center gap-4 bg-background px-6">
        <Text className="text-lg font-semibold text-foreground">{t('error.title')}</Text>
        <Text className="text-center text-sm text-muted-foreground">{t('error.desc')}</Text>
        <ScrollView className="max-h-40 w-full rounded-md border border-border bg-card p-3">
          <Text className="text-xs text-muted-foreground">{error.message}</Text>
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          onPress={this.reset}
          className="rounded-md bg-primary px-4 py-2 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-primary-foreground">{t('error.retry')}</Text>
        </Pressable>
        {__DEV__ ? <ReactNativeDevTools /> : null}
      </View>
    );
  }
}
