import { Platform, View } from 'react-native';
import { ScrollView } from '@/components/ui/scroll';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Constants from 'expo-constants';
import { version as reactVersion } from 'react';

import { Text } from '@/components/ui/text';
import { ReactNativeDevTools } from '@/components/react-native-dev-tools';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { describeFrameworks, presentFrameworks, type FrameworkKey } from '@/core/framework';
import { useT } from '@/i18n';
import type { RootStackParamList } from '@/app/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsAbout'>;

/** 作者署名：专有名词，不随界面语言翻译 */
const AUTHOR = '曦予';

/** 每一行在词典里的标签键 */
const LABEL_KEYS: Record<FrameworkKey, string> = {
  app: 'about.row.app',
  sdk: 'about.row.sdk',
  expo: 'about.row.expo',
  reactNative: 'about.row.reactNative',
  react: 'about.row.react',
  platform: 'about.row.platform',
};

/**
 * 读运行时版本。
 *
 * - `expoConfig` 是构建时打进包里的 app.json，含 `version` 与 `sdkVersion`；
 * - `expoVersion` 只在 Expo Go 里有值，独立安装包为 null，所以单独列一行而不是混进 SDK；
 * - RN 版本来自 `Platform.constants.reactNativeVersion`（原生注入，Web 端可能没有）。
 */
function readFrameworks() {
  return describeFrameworks({
    appVersion: Constants.expoConfig?.version,
    sdkVersion: Constants.expoConfig?.sdkVersion,
    expoVersion: Constants.expoVersion,
    reactNativeVersion: (Platform.constants as { reactNativeVersion?: unknown } | undefined)
      ?.reactNativeVersion,
    reactVersion,
    platform: Platform.OS,
  });
}

export function AboutSettingsScreen({ navigation }: Props) {
  const t = useT();
  const rows = presentFrameworks(readFrameworks());

  return (
    <Screen>
      <ScreenHeader title={t('settings.page.about')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-16">
        <View className="mx-4 mt-10 items-center gap-2 rounded-lg border border-border bg-card px-6 py-10">
          <Text variant="h2" className="text-center">
            Saccharin
          </Text>
          <Text variant="small" className="text-center text-muted-foreground">
            糖精
          </Text>
          <View className="mt-6 h-px w-16 bg-border" />
          <Text variant="caption" className="mt-5 text-muted-foreground">
            {t('settings.about.author', { name: AUTHOR })}
          </Text>
        </View>

        {rows.length > 0 ? (
          <View className="mx-4 mt-6 overflow-hidden rounded-lg border border-border bg-card">
            <View className="px-4 py-3">
              <Text variant="label">{t('about.section.versions')}</Text>
            </View>
            {rows.map((row) => (
              <View
                key={row.key}
                className="flex-row items-center justify-between gap-3 border-t border-border px-4 py-2.5"
              >
                <Text variant="small" className="text-muted-foreground">
                  {t(LABEL_KEYS[row.key])}
                </Text>
                <Text variant="small" selectable className="shrink text-right">
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {__DEV__ ? (
          <View className="mx-4 mt-6">
            <ReactNativeDevTools />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
