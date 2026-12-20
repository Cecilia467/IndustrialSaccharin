import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { ScrollView } from '@/components/ui/scroll';
import { Segmented } from '@/components/ui/segmented';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';
import { Group } from './settings-ui';

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsGeneration'>;

export function GenerationSettingsScreen({ navigation }: Props) {
  const t = useT();
  const contextLimit = useAppStore((s) => s.contextLimit);
  const setContextLimit = useAppStore((s) => s.setContextLimit);
  const requestTimeoutMs = useAppStore((s) => s.requestTimeoutMs);
  const setRequestTimeout = useAppStore((s) => s.setRequestTimeout);
  const retryCount = useAppStore((s) => s.retryCount);
  const setRetryCount = useAppStore((s) => s.setRetryCount);
  const sendKey = useAppStore((s) => s.sendKey);
  const setSendKey = useAppStore((s) => s.setSendKey);

  return (
    <Screen>
      <ScreenHeader title={t('settings.page.generation')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-16">
        <Group title={t('settings.group.generation')}>
          <View className="mx-4 gap-2 rounded-md border border-border bg-card p-3">
            <Text variant="label">{t('settings.gen.context')}</Text>
            <Segmented
              options={[
                { value: '20', label: '20' },
                { value: '40', label: '40' },
                { value: '80', label: '80' },
                { value: '0', label: t('settings.contextAny') },
              ]}
              value={String(contextLimit)}
              onChange={(value) => setContextLimit(Number(value))}
            />
            <Text variant="caption">{t('settings.contextDesc')}</Text>

            <Text variant="label" className="mt-1">
              {t('settings.gen.timeout')}
            </Text>
            <Segmented
              options={[
                { value: '60000', label: t('settings.seconds', { value: 60 }) },
                { value: '120000', label: t('settings.seconds', { value: 120 }) },
                { value: '300000', label: t('settings.seconds', { value: 300 }) },
              ]}
              value={String(requestTimeoutMs)}
              onChange={(value) => setRequestTimeout(Number(value))}
            />
            <Text variant="caption">{t('settings.timeoutDesc')}</Text>

            <Text variant="label" className="mt-1">
              {t('settings.gen.retries')}
            </Text>
            <Segmented
              options={[
                { value: '0', label: t('settings.retryNever') },
                { value: '1', label: t('settings.retryTimes', { count: 1 }) },
                { value: '2', label: t('settings.retryTimes', { count: 2 }) },
                { value: '3', label: t('settings.retryTimes', { count: 3 }) },
              ]}
              value={String(retryCount)}
              onChange={(value) => setRetryCount(Number(value))}
            />

            <Text variant="label" className="mt-1">
              {t('settings.gen.sendKey')}
            </Text>
            <Segmented
              options={[
                { value: 'enter', label: t('settings.sendKeyEnter') },
                { value: 'mod-enter', label: '⌘/Ctrl+Enter' },
              ]}
              value={sendKey}
              onChange={(value) => setSendKey(value as 'enter' | 'mod-enter')}
            />
          </View>
        </Group>
      </ScrollView>
    </Screen>
  );
}
