import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { type FeatureKey } from '@/core/features';
import { Button } from '@/components/ui/button';
import { ScrollView } from '@/components/ui/scroll';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';
import { Card, Group } from './settings-ui';

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsFeatures'>;

/** 按「影响哪里」分组，而不是按实现模块分组——用户找的是场景 */
const GROUPS: Array<{ titleKey: string; keys: FeatureKey[] }> = [
  {
    titleKey: 'settings.features.group.chat',
    keys: ['markdown', 'pagination', 'messageSearch', 'wideSplit'],
  },
  {
    titleKey: 'settings.features.group.data',
    keys: ['batchSelect', 'usageCost', 'encryptedBackup', 'diagnosticsReport'],
  },
  {
    titleKey: 'settings.features.group.agent',
    keys: ['personaDebugger', 'richPersona', 'avatarUpload'],
  },
];

function FeatureRow({ feature }: { feature: FeatureKey }) {
  const t = useT();
  const enabled = useAppStore((s) => s.features[feature]);
  const setFeature = useAppStore((s) => s.setFeature);

  return (
    <View className="flex-row items-center gap-3 px-4 py-3">
      <View className="flex-1 gap-0.5">
        <Text variant="label">{t(`feature.${feature}`)}</Text>
        <Text variant="caption">{t(`feature.${feature}.desc`)}</Text>
      </View>
      <Switch
        checked={enabled}
        onCheckedChange={(value) => setFeature(feature, value)}
        accessibilityLabel={t(`feature.${feature}`)}
      />
    </View>
  );
}

export function FeaturesSettingsScreen({ navigation }: Props) {
  const t = useT();
  const resetFeatures = useAppStore((s) => s.resetFeatures);

  return (
    <Screen>
      <ScreenHeader title={t('settings.page.features')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-16">
        {GROUPS.map((group) => (
          <Group key={group.titleKey} title={t(group.titleKey)}>
            <Card>
              {group.keys.map((key, index) => (
                <View key={key}>
                  {index > 0 ? <Separator /> : null}
                  <FeatureRow feature={key} />
                </View>
              ))}
            </Card>
          </Group>
        ))}

        <View className="px-4 pb-10">
          <Button variant="outline" onPress={resetFeatures}>
            <Text>{t('settings.features.reset')}</Text>
          </Button>
        </View>
      </ScrollView>
    </Screen>
  );
}
