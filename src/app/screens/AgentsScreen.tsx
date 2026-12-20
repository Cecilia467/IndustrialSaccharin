import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MessageCircle, Pencil, Plus, Trash2 } from '@/components/icons';
import { FlatList } from '@/components/ui/scroll';

import type { Agent } from '@/core/types';
import { driveModeMeta, genderMeta } from '@/core/mode';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { EmptyState } from '@/components/empty-state';
import { useAppStore } from '@/state/useAppStore';
import { useT } from '@/i18n';
import type { RootStackParamList } from '@/app/navigation';
import { useTheme } from '@/theme/useTheme';

export function AgentsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors } = useTheme();
  const t = useT();

  const agents = useAppStore((s) => s.agents);
  const createConversation = useAppStore((s) => s.createConversation);
  const removeAgent = useAppStore((s) => s.removeAgent);

  const [pendingDelete, setPendingDelete] = useState<Agent | null>(null);

  const sorted = useMemo(() => agents, [agents]);

  return (
    <Screen>
      <ScreenHeader
        large
        title={t('agent.title')}

        right={
          <Button
            size="icon-sm"
            accessibilityLabel={t('agent.new')}
            onPress={() => navigation.navigate('AgentEditor', {})}
          >
            <Icon icon={Plus} size={18} color={colors['primary-foreground']} />
          </Button>
        }
      />

      <FlatList
        data={sorted}
        keyExtractor={(item) => item.id}
        contentContainerClassName="p-4 gap-3 pb-24"
        ItemSeparatorComponent={() => <Separator className="bg-transparent" />}
        ListEmptyComponent={
          <EmptyState
            title={t('agent.empty')}
            description={t('agent.emptyDesc')}
            action={
              <Button onPress={() => navigation.navigate('AgentEditor', {})}>
                <Icon icon={Plus} size={14} color={colors['primary-foreground']} />
                <Text className="text-sm font-semibold text-primary-foreground">
                  {t('agent.createFirst')}
                </Text>
              </Button>
            }
          />
        }
        renderItem={({ item }) => {
          const gender = genderMeta(item.gender);
          const mode = driveModeMeta(item.defaultMode);
          return (
            <View className="rounded-lg border border-border bg-card p-3">
              <View className="flex-row items-center gap-3">
                <Avatar name={item.name} imageUri={item.avatarImage} size="lg" />
                <View className="flex-1 gap-1">
                  <View className="flex-row items-center gap-1.5">
                    <Text variant="h4" numberOfLines={1} className="max-w-[160px]">
                      {item.name}
                    </Text>
                    <Badge variant="outline">{gender.label}</Badge>
                  </View>
                  <Text variant="muted" numberOfLines={2}>
                    {item.tagline || t('agent.noTagline')}
                  </Text>
                  <View className="flex-row items-center gap-1.5">
                    <Badge variant="muted">{mode.label}</Badge>
                    <Text variant="caption">
                      {t('agent.preview.temperature', { value: item.temperature.toFixed(2) })}
                    </Text>
                  </View>
                </View>
              </View>

              <View className="mt-3 flex-row items-center gap-2">
                <Button
                  size="sm"
                  onPress={() => {
                    const id = createConversation(item.id);
                    navigation.navigate('Chat', { conversationId: id });
                  }}
                  className="flex-1"
                >
                  <Icon icon={MessageCircle} size={13} color={colors['primary-foreground']} />
                  <Text className="text-sm font-semibold text-primary-foreground">{t('agent.start')}</Text>
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  accessibilityLabel={t('common.edit')}
                  onPress={() => navigation.navigate('AgentEditor', { agentId: item.id })}
                >
                  <Icon icon={Pencil} size={14} />
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  accessibilityLabel={t('common.delete')}
                  onPress={() => setPendingDelete(item)}
                >
                  <Icon icon={Trash2} size={14} tone="muted" />
                </Button>
              </View>
            </View>
          );
        }}
      />

      <Dialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t('agent.deleteTitleName', { name: pendingDelete?.name ?? '' })}
        description={t('agent.deleteBodyLong')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setPendingDelete(null)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onPress={() => {
                if (pendingDelete) removeAgent(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              <Text>{t('common.delete')}</Text>
            </Button>
          </>
        }
      />
    </Screen>
  );
}
