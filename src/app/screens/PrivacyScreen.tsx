import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { ScrollView } from '@/components/ui/scroll';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { useT } from '@/i18n';
import type { RootStackParamList } from '@/app/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Privacy'>;

const SECTION_KEYS = [
  { title: 'privacy.data.title', body: ['privacy.data.body1', 'privacy.data.body2'] },
  { title: 'privacy.key.title', body: ['privacy.key.body1', 'privacy.key.body2', 'privacy.key.body3'] },
  { title: 'privacy.request.title', body: ['privacy.request.body1', 'privacy.request.body2'] },
  { title: 'privacy.avatar.title', body: ['privacy.avatar.body1'] },
  { title: 'privacy.trace.title', body: ['privacy.trace.body1'] },
] as const;

export function PrivacyScreen({ navigation }: Props) {
  const t = useT();

  return (
    <Screen>
      <ScreenHeader title={t('privacy.title')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-16">
        {SECTION_KEYS.map((section) => (
          <View key={section.title} className="gap-2 rounded-lg border border-border bg-card p-4">
            <Text variant="h4">{t(section.title)}</Text>
            {section.body.map((line) => (
              <Text key={line} variant="small" className="text-muted-foreground">
                {t(line)}
              </Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
