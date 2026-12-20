import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { PROMPT_SECTION_KEYS } from '@/core/prompt-config';
import { Button } from '@/components/ui/button';
import { ScrollView } from '@/components/ui/scroll';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';
import { Card, Group } from './settings-ui';

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsPrompt'>;

function SectionRow({ sectionKey }: { sectionKey: (typeof PROMPT_SECTION_KEYS)[number] }) {
  const t = useT();
  const enabled = useAppStore((s) => s.promptConfig.sections[sectionKey]);
  const setPromptConfig = useAppStore((s) => s.setPromptConfig);

  return (
    <View className="flex-row items-center gap-3 px-4 py-3">
      <View className="flex-1 gap-0.5">
        <Text variant="label">{t(`prompt.section.${sectionKey}`)}</Text>
        <Text variant="caption">{t(`prompt.section.${sectionKey}.desc`)}</Text>
      </View>
      <Switch
        checked={enabled}
        onCheckedChange={(value) => setPromptConfig({ sections: { [sectionKey]: value } })}
        accessibilityLabel={t(`prompt.section.${sectionKey}`)}
      />
    </View>
  );
}

export function PromptSettingsScreen({ navigation }: Props) {
  const t = useT();
  const config = useAppStore((s) => s.promptConfig);
  const setPromptConfig = useAppStore((s) => s.setPromptConfig);
  const resetPromptConfig = useAppStore((s) => s.resetPromptConfig);

  return (
    <Screen>
      <ScreenHeader title={t('settings.page.prompt')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-16" keyboardShouldPersistTaps="handled">
        <Group title={t('prompt.group.inject')}>
          <Card className="mx-4 gap-3 rounded-md border border-border bg-card p-3">
            <View className="gap-1.5">
              <Text variant="label">{t('prompt.globalPrefix')}</Text>
              <Textarea
                value={config.globalPrefix}
                onChangeText={(value) => setPromptConfig({ globalPrefix: value })}
                minHeight={72}
                maxLength={4000}
                placeholder={t('prompt.globalPrefixPlaceholder')}
                testID="prompt-prefix"
              />
            </View>
            <View className="gap-1.5">
              <Text variant="label">{t('prompt.globalSuffix')}</Text>
              <Textarea
                value={config.globalSuffix}
                onChangeText={(value) => setPromptConfig({ globalSuffix: value })}
                minHeight={72}
                maxLength={4000}
                placeholder={t('prompt.globalSuffixPlaceholder')}
                testID="prompt-suffix"
              />
            </View>
          </Card>
        </Group>

        <Group title={t('prompt.voiceRules')}>
          <Card className="mx-4 rounded-md border border-border bg-card p-3">
            <Textarea
              value={config.voiceRules}
              onChangeText={(value) => setPromptConfig({ voiceRules: value })}
              minHeight={96}
              maxLength={4000}
              placeholder={t('prompt.voiceRulesPlaceholder')}
              testID="prompt-voice-rules"
            />
          </Card>
        </Group>

        <Group title={t('prompt.sections')}>
          <Card>
            {PROMPT_SECTION_KEYS.map((key, index) => (
              <View key={key}>
                {index > 0 ? <Separator /> : null}
                <SectionRow sectionKey={key} />
              </View>
            ))}
          </Card>
        </Group>

        <View className="px-4 pb-10">
          <Button variant="outline" onPress={resetPromptConfig}>
            <Text>{t('prompt.reset')}</Text>
          </Button>
        </View>
      </ScrollView>
    </Screen>
  );
}
