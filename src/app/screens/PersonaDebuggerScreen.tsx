import { useMemo, useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { ScrollView } from '@/components/ui/scroll';
import { buildSystemPrompt, withDirection } from '@/core/prompt';
import { pickProvider } from '@/core/providers';
import { runChat } from '@/services/llm';
import { readApiKey } from '@/services/vault';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { DRIVE_MODES } from '@/core/mode';
import type { DriveMode } from '@/core/types';
import { Copy } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Segmented } from '@/components/ui/segmented';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { Screen } from '@/components/screen';
import { KeyboardAvoider } from '@/components/keyboard-avoider';
import { ScreenHeader } from '@/components/screen-header';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'PersonaDebugger'>;

/**
 * 人设调试器：把「实际会发给模型的 system prompt」摊开给人看，
 * 也可以用一条测试消息试跑，对照提示词与真实回复。
 */
export function PersonaDebuggerScreen({ route, navigation }: Props) {
  const { agentId } = route.params;
  const t = useT();
  const agent = useAppStore((s) => s.agents.find((item) => item.id === agentId));
  const providers = useAppStore((s) => s.providers);
  const activeProviderId = useAppStore((s) => s.activeProviderId);
  const promptConfig = useAppStore((s) => s.promptConfig);
  const [mode, setMode] = useState<DriveMode>('auto');
  const [direction, setDirection] = useState('');
  const [copied, setCopied] = useState(false);
  const [testMessage, setTestMessage] = useState(() => t('debugger.testDefault'));
  const [temperature, setTemperature] = useState(agent?.temperature ?? 0.8);
  const [running, setRunning] = useState(false);
  const [reply, setReply] = useState('');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [testError, setTestError] = useState('');

  const prompt = useMemo(() => {
    if (!agent) return '';
    return buildSystemPrompt(agent, {
      mode,
      // 预览必须和真正发出去的一致：方向只追加在用户消息末尾，不在 system 里
      config: promptConfig,
    });
  }, [agent, mode, promptConfig]);

  const provider = useMemo(
    () =>
      pickProvider({
        providers,
        activeProviderId,
        agentProviderId: agent?.providerId,
      }),
    [providers, activeProviderId, agent?.providerId],
  );

  const maxTemperature = provider?.kind === 'anthropic' ? 1 : 2;

  const run = async () => {
    if (!agent) return;
    setTestError('');
    setReply('');
    setLatencyMs(null);

    if (!provider) {
      setTestError(t('debugger.errorNoProvider'));
      return;
    }
    const apiKey = await readApiKey(provider.id);
    if (!apiKey) {
      setTestError(t('debugger.errorNoKey'));
      return;
    }

    setRunning(true);
    const startedAt = Date.now();
    try {
      const result = await runChat({
        provider,
        apiKey,
        request: {
          system: prompt,
          messages: [
            {
              role: 'user',
              content: withDirection(
                testMessage.trim() || t('debugger.testDefault'),
                mode === 'assisted' ? direction : undefined,
              ),
            },
          ],
          temperature,
          maxTokens: 256,
          stream: false,
        },
        timeoutMs: 60_000,
        maxRetries: 0,
      });
      setReply(result.text.trim() || t('debugger.emptyReply'));
      setLatencyMs(Date.now() - startedAt);
    } catch (caught) {
      setTestError(caught instanceof Error ? caught.message : t('debugger.errorRun'));
    } finally {
      setRunning(false);
    }
  };

  if (!agent) {
    return (
      <Screen>
        <ScreenHeader title={t('debugger.title')} onBack={() => navigation.goBack()} />
        <View className="flex-1 items-center justify-center px-6">
          <Text variant="muted">{t('debugger.deleted')}</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title={t('debugger.title')}
        onBack={() => navigation.goBack()}
        right={
          <Button
            size="sm"
            variant="outline"
            className="min-w-[84px]"
            onPress={async () => {
              await Clipboard.setStringAsync(prompt);
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
          >
            <Icon icon={Copy} size={13} />
            <Text>{copied ? t('common.copied') : t('common.copy')}</Text>
          </Button>
        }
      />

      <KeyboardAvoider>
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-4 p-4 pb-16"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-2 rounded-lg border border-border bg-card p-3">
            <Text variant="label">{t('debugger.mode')}</Text>
            <Segmented<DriveMode>
              options={DRIVE_MODES.map((item) => ({
                value: item.value,
                label: t(`mode.short.${item.value}`),
              }))}
              value={mode}
              onChange={setMode}
            />
            {mode === 'assisted' ? (
              <Textarea
                value={direction}
                onChangeText={setDirection}
                minHeight={64}
                maxLength={500}
                placeholder={t('debugger.direction')}
                testID="debugger-direction"
              />
            ) : null}
            <Text variant="caption">{t('debugger.promptNote')}</Text>
          </View>

          <View className="gap-2">
            <View className="flex-row items-center justify-between">
              <Text variant="label">{t('debugger.prompt')}</Text>
              <Text variant="caption">{t('debugger.readonly')}</Text>
            </View>
            <View className="rounded-lg border border-border bg-secondary p-3">
              <Text selectable className="font-mono text-[12px] leading-5 text-foreground">
                {prompt}
              </Text>
            </View>
          </View>
          <View className="gap-2 rounded-lg border border-border bg-card p-3">
            <Text variant="label">{t('debugger.run')}</Text>
            <Input
              value={testMessage}
              onChangeText={setTestMessage}
              maxLength={200}
              placeholder={t('debugger.testPlaceholder')}
              testID="debugger-test-input"
            />
            <Text variant="caption">{t('debugger.temperature', { value: temperature.toFixed(2) })}</Text>
            <Slider
              value={temperature}
              min={0}
              max={maxTemperature}
              step={0.05}
              onChange={setTemperature}
              accessibilityLabel={t('debugger.temperature', { value: temperature.toFixed(2) })}
            />
            <Button size="sm" loading={running} onPress={run} testID="debugger-run">
              <Text className="text-primary-foreground">{t('debugger.run')}</Text>
            </Button>
            {testError ? (
              <Text variant="caption" className="text-destructive">
                {testError}
              </Text>
            ) : null}
            {reply ? (
              <View className="gap-1 rounded-md bg-secondary p-2">
                <Text className="text-sm text-foreground">{reply}</Text>
                {latencyMs != null ? (
                  <Text variant="caption">
                    {latencyMs} ms · {provider?.label}
                  </Text>
                ) : null}
              </View>
            ) : null}
            <Text variant="caption">{t('debugger.footnote')}</Text>
          </View>
        </ScrollView>
      </KeyboardAvoider>
    </Screen>
  );
}
