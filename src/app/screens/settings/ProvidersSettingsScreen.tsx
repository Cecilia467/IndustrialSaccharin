import { Pressable, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronRight, Plus } from '@/components/icons';

import { Badge } from '@/components/ui/badge';
import { ScrollView } from '@/components/ui/scroll';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import { useTheme } from '@/theme/useTheme';
import type { RootStackParamList } from '@/app/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsProviders'>;

export function ProvidersSettingsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const providers = useAppStore((s) => s.providers);
  const activeProviderId = useAppStore((s) => s.activeProviderId);
  const setActiveProvider = useAppStore((s) => s.setActiveProvider);

  return (
    <Screen>
      <ScreenHeader
        title={t('settings.group.providers')}
        onBack={() => navigation.goBack()}
        right={
          <Button size="sm" onPress={() => navigation.navigate('ProviderEditor', {})}>
            <Icon icon={Plus} size={14} color={colors['primary-foreground']} />
            <Text className="text-sm font-semibold text-primary-foreground">{t('provider.add')}</Text>
          </Button>
        }
      />

      <ScrollView className="flex-1" contentContainerClassName="p-4 pb-20">
        {providers.length === 0 ? (
          <View className="rounded-md border border-dashed border-border bg-card p-4">
            <Text variant="label">{t('settings.providers.empty')}</Text>
            <Text variant="caption" className="mt-1">
              {t('settings.providers.emptyDesc')}
            </Text>
            <Button
              className="mt-3 self-start"
              size="sm"
              onPress={() => navigation.navigate('ProviderEditor', {})}
            >
              <Icon icon={Plus} size={14} color={colors['primary-foreground']} />
              <Text className="text-sm font-semibold text-primary-foreground">{t('provider.add')}</Text>
            </Button>
          </View>
        ) : (
          <View className="overflow-hidden rounded-md border border-border bg-card">
            {providers.map((provider, index) => {
              const active = provider.id === activeProviderId;
              return (
                <View key={provider.id}>
                  {index > 0 ? <Separator /> : null}
                  <Pressable
                    onPress={() => navigation.navigate('ProviderEditor', { providerId: provider.id })}
                    className="min-h-[64px] flex-row items-center gap-3 px-4 py-3 active:bg-secondary/60"
                  >
                    <View className="flex-1 gap-1">
                      <Text variant="label" numberOfLines={1} className="shrink">
                        {provider.label}
                      </Text>
                      <View className="flex-row items-center gap-1.5">
                        <Text variant="caption" numberOfLines={1} className="shrink">
                          {provider.model} · {provider.baseUrl}
                        </Text>
                        <Badge variant={provider.kind === 'anthropic' ? 'accent' : 'outline'}>
                          {provider.kind === 'anthropic'
                            ? t('provider.protocolAnthropic')
                            : t('provider.protocolOpenAI')}
                        </Badge>
                        {!provider.hasKey ? (
                          <Badge variant="muted">{t('settings.provider.missingKey')}</Badge>
                        ) : null}
                      </View>
                    </View>
                    {/* 固定宽度操作位：切换默认接口时右侧元素不会横移 */}
                    <View className="w-[72px] shrink-0 items-end">
                      {active ? (
                        <Badge variant="soft">{t('settings.provider.default')}</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2"
                          textClassName="text-2xs font-medium"
                          onPress={() => setActiveProvider(provider.id)}
                        >
                          {t('settings.provider.setDefault')}
                        </Button>
                      )}
                    </View>
                    <Icon icon={ChevronRight} size={15} tone="muted" />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        {providers.length > 0 ? (
          <Pressable
            onPress={() => navigation.navigate('ProviderEditor', {})}
            className="mt-2 h-10 flex-row items-center gap-2 rounded-md border border-dashed border-border px-3 active:bg-secondary/50"
          >
            <Icon icon={Plus} size={14} tone="muted" />
            <Text variant="small" className="text-muted-foreground">
              {t('settings.provider.addAnother')}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
