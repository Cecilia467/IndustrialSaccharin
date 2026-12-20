import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ImagePlus, Lightbulb, Zap } from '@/components/icons';
import { ScrollView } from '@/components/ui/scroll';

import { THINKING_EFFORTS, type CapabilityKey, type ThinkingEffort } from '@/core/capabilities';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Segmented } from '@/components/ui/segmented';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';
import { Card, Group } from './settings-ui';

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsCapabilities'>;

const ROWS: Array<{ key: CapabilityKey; icon: typeof Zap }> = [
  { key: 'streaming', icon: Zap },
  { key: 'thinking', icon: Lightbulb },
  { key: 'multimodal', icon: ImagePlus },
];

function CapabilityRow({ capability, icon }: { capability: CapabilityKey; icon: typeof Zap }) {
  const t = useT();
  const enabled = useAppStore((s) => s.capabilities[capability]);
  const setCapability = useAppStore((s) => s.setCapability);

  return (
    <View className="flex-row items-center gap-3 px-4 py-3.5">
      <View className="h-9 w-9 items-center justify-center rounded-sm bg-secondary">
        <Icon icon={icon} size={16} tone="muted" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text variant="label">{t(`capability.${capability}`)}</Text>
        <Text variant="caption">{t(`capability.${capability}.desc`)}</Text>
      </View>
      <Switch
        checked={enabled}
        onCheckedChange={(value) => setCapability(capability, value)}
        accessibilityLabel={t(`capability.${capability}`)}
      />
    </View>
  );
}

export function CapabilitiesSettingsScreen({ navigation }: Props) {
  const t = useT();
  const capabilities = useAppStore((s) => s.capabilities);
  const setThinkingEffort = useAppStore((s) => s.setThinkingEffort);
  const resetCapabilities = useAppStore((s) => s.resetCapabilities);

  return (
    <Screen>
      <ScreenHeader title={t('settings.page.capabilities')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-16">
        <Group title={t('capability.group')}>
          <Card>
            {ROWS.map((row, index) => (
              <View key={row.key}>
                {index > 0 ? <Separator /> : null}
                <CapabilityRow capability={row.key} icon={row.icon} />
              </View>
            ))}
          </Card>
        </Group>

        {capabilities.thinking ? (
          <Group title={t('capability.thinkingEffort')}>
            <Card className="mx-4 gap-2 rounded-md border border-border bg-card p-3">
              <Segmented<ThinkingEffort>
                options={THINKING_EFFORTS.map((effort) => ({
                  value: effort,
                  label: t(`capability.effort.${effort}`),
                }))}
                value={capabilities.thinkingEffort}
                onChange={setThinkingEffort}
              />
              <Text variant="caption">{t('capability.thinkingEffortHint')}</Text>
            </Card>
          </Group>
        ) : null}

        <View className="px-4 pb-10">
          <Button variant="outline" onPress={resetCapabilities}>
            <Text>{t('capability.reset')}</Text>
          </Button>
        </View>
      </ScrollView>
    </Screen>
  );
}
