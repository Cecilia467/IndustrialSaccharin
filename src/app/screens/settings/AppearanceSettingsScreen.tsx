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

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsAppearance'>;

export function AppearanceSettingsScreen({ navigation }: Props) {
  const t = useT();
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const chatFontScale = useAppStore((s) => s.chatFontScale);
  const setChatFontScale = useAppStore((s) => s.setChatFontScale);

  return (
    <Screen>
      <ScreenHeader title={t('settings.page.appearance')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-16">
        <Group title={t('settings.group.language')}>
          <View className="mx-4 gap-2 rounded-md border border-border bg-card p-3">
            <Segmented<'zh' | 'en'>
              options={[
                { value: 'zh', label: '中文' },
                { value: 'en', label: 'English' },
              ]}
              value={language}
              onChange={setLanguage}
            />
          </View>
        </Group>

        <Group title={t('settings.chatFont')}>
          <View className="mx-4 gap-2 rounded-md border border-border bg-card p-3">
            <Segmented<'small' | 'medium' | 'large'>
              options={[
                { value: 'small', label: t('settings.fontSmall') },
                { value: 'medium', label: t('settings.fontMedium') },
                { value: 'large', label: t('settings.fontLarge') },
              ]}
              value={chatFontScale}
              onChange={setChatFontScale}
            />
            <Text variant="caption">{t('settings.fontDesc')}</Text>
          </View>
        </Group>
      </ScrollView>
    </Screen>
  );
}
