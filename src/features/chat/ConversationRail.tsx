import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { Plus } from '@/components/icons';
import { FlatList } from '@/components/ui/scroll';

import { formatRelative, truncate } from '@/core/format';
import type { Conversation } from '@/core/types';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/i18n';
import { lastMessageOf, sortConversations, useAppStore } from '@/state/useAppStore';
import { useTheme } from '@/theme/useTheme';

export interface ConversationRailProps {
  selectedId?: string;
  onSelect: (conversationId: string) => void;
  onCreate?: () => void;
}

/**
 * 宽屏左侧的会话栏：只做选择，不承担重命名/删除等管理操作（那些在会话列表页）。
 */
export function ConversationRail({ selectedId, onSelect, onCreate }: ConversationRailProps) {
  const { colors } = useTheme();
  const t = useT();
  const conversations = useAppStore((s) => s.conversations);
  const agents = useAppStore((s) => s.agents);
  const locale = useAppStore((s) => s.language);

  const data = useMemo(() => sortConversations(conversations), [conversations]);

  const renderRow = (item: Conversation) => {
    const agent = agents.find((a) => a.id === item.agentId);
    const last = lastMessageOf(item);
    const selected = item.id === selectedId;

    return (
      <Pressable
        onPress={() => onSelect(item.id)}
        className={
          selected
            ? 'border-l-2 border-foreground bg-secondary px-3 py-2.5'
            : 'border-l-2 border-transparent px-3 py-2.5 active:bg-secondary/60'
        }
      >
        <View className="flex-row items-center gap-2">
          <Avatar name={agent?.name ?? '?'} imageUri={agent?.avatarImage} size="sm" />
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-1.5">
              <Text variant="label" numberOfLines={1} className="flex-1">
                {item.title || agent?.name || t('chat.rail.untitled')}
              </Text>
              <Text variant="caption">{formatRelative(item.updatedAt, { locale })}</Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              <Badge variant={item.mode === 'auto' ? 'soft' : 'outline'}>
                {t(`mode.short.${item.mode}`)}
              </Badge>
              <Text variant="caption" numberOfLines={1} className="flex-1">
                {last ? truncate(last.content, 28) : t('chat.rail.noMessage')}
              </Text>
            </View>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View testID="conversation-rail" className="flex-1 bg-background">
      <View className="flex-row items-center justify-between border-b border-border px-3 py-3">
        <Text variant="h4">{t('tab.chats')}</Text>
        {onCreate ? (
          <Button size="icon-sm" accessibilityLabel={t('chats.new')} onPress={onCreate}>
            <Icon icon={Plus} size={16} color={colors['primary-foreground']} />
          </Button>
        ) : null}
      </View>

      <FlatList
        data={data}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => renderRow(item)}
        contentContainerClassName="pb-6"
        ListEmptyComponent={
          <View className="px-4 py-8">
            <Text variant="muted">{t('chat.rail.empty')}</Text>
          </View>
        }
      />
    </View>
  );
}
