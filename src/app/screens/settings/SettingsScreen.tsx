import { ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Gauge,
  KeyRound,
  Palette,
  FlaskConical,
  Settings2,
  ShieldAlert,
  Zap,
  Sparkles,
  Users,
} from '@/components/icons';

import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { SettingRow } from '@/components/setting-row';
import { useT } from '@/i18n';
import type { RootStackParamList } from '@/app/navigation';
import { Card, Group } from './settings-ui';

/**
 * 设置首页：只放分类行与入口，具体表单都在子页里。
 * 每行只显示选项名称，不放右侧当前值，也不放下方描述。
 */
export function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const t = useT();

  return (
    <Screen>
      <ScreenHeader large title={t('settings.header.title')} />

      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-24"
        // 避免快速触底后，滚动容器拦截第一次点击来停止回弹。
        bounces={false}
        overScrollMode="never"
      >
        <Group title={t('settings.group.chat')}>
          <Card>
            <SettingRow
              icon={<Icon icon={KeyRound} size={16} tone="muted" />}
              title={t('settings.group.providers')}
              onPress={() => navigation.navigate('SettingsProviders')}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={Settings2} size={16} tone="muted" />}
              title={t('settings.page.features')}
              onPress={() => navigation.navigate('SettingsFeatures')}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={Sparkles} size={16} tone="muted" />}
              title={t('settings.page.prompt')}
              onPress={() => navigation.navigate('SettingsPrompt')}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={Palette} size={16} tone="muted" />}
              title={t('settings.page.appearance')}
              onPress={() => navigation.navigate('SettingsAppearance')}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={Zap} size={16} tone="muted" />}
              title={t('settings.page.capabilities')}
              onPress={() => navigation.navigate('SettingsCapabilities')}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={FlaskConical} size={16} tone="muted" />}
              title={t('settings.page.generation')}
              onPress={() => navigation.navigate('SettingsGeneration')}
            />
          </Card>
        </Group>

        <Group title={t('settings.group.workspace')}>
          <Card>
            <SettingRow
              icon={<Icon icon={Gauge} size={16} tone="muted" />}
              title={t('settings.page.usage')}
              onPress={() => navigation.navigate('SettingsUsage')}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={Users} size={16} tone="muted" />}
              title={t('settings.page.data')}
              onPress={() => navigation.navigate('SettingsData')}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={ShieldAlert} size={16} tone="muted" />}
              title={t('privacy.title')}
              onPress={() => navigation.navigate('Privacy')}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={ShieldAlert} size={16} tone="muted" />}
              title={t('settings.page.about')}
              onPress={() => navigation.navigate('SettingsAbout')}
            />
          </Card>
        </Group>
      </ScrollView>
    </Screen>
  );
}
