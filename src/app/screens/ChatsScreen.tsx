import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Check, Pin, Plus, Search, Settings2, Trash2, Type } from '@/components/icons';
import { FlatList } from '@/components/ui/scroll';

import type { Conversation } from '@/core/types';
import { formatRelative, truncate } from '@/core/format';
import { driveModeMeta } from '@/core/mode';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { lastMessageOf, sortConversations, useAppStore } from '@/state/useAppStore';
import { messageRoleLabel, searchMessages, splitSnippet } from '@/core/search';
import { useT } from '@/i18n';
import type { RootStackParamList } from '@/app/navigation';
import { useTheme } from '@/theme/useTheme';

export function ChatsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors } = useTheme();

  const conversations = useAppStore((s) => s.conversations);
  const agents = useAppStore((s) => s.agents);
  const providers = useAppStore((s) => s.providers);
  const activeProviderId = useAppStore((s) => s.activeProviderId);
  const createConversation = useAppStore((s) => s.createConversation);
  const deleteConversation = useAppStore((s) => s.deleteConversation);
  const deleteConversations = useAppStore((s) => s.deleteConversations);
  const t = useT();
  const togglePin = useAppStore((s) => s.togglePin);
  const renameConversation = useAppStore((s) => s.renameConversation);

  const [query, setQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<Conversation | null>(null);
  const [renameTarget, setRenameTarget] = useState<Conversation | null>(null);
  const [renameText, setRenameText] = useState('');
  const canSearch = useAppStore((s) => s.features.messageSearch);
  const canBatch = useAppStore((s) => s.features.batchSelect);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBatch, setConfirmBatch] = useState(false);

  const activeProvider = providers.find((p) => p.id === activeProviderId) ?? providers[0];

  // 关掉全文搜索后，输入框与结果区都不出现
  const searching = canSearch && query.trim().length > 0;
  const searchResults = useMemo(
    () => (searching ? searchMessages(conversations, agents, query) : []),
    [searching, conversations, agents, query],
  );

  const data = useMemo(() => {
    const agentName = (id: string) => agents.find((a) => a.id === id)?.name ?? '';
    const filtered = query.trim()
      ? conversations.filter((c) => {
          const last = lastMessageOf(c)?.content ?? '';
          return (
            c.title.toLowerCase().includes(query.trim().toLowerCase()) ||
            agentName(c.agentId).includes(query.trim()) ||
            last.includes(query.trim())
          );
        })
      : conversations;
    return sortConversations(filtered);
  }, [agents, conversations, query]);

  const toggleSelect = (conversationId: string) =>
    setSelectedIds((ids) =>
      ids.includes(conversationId) ? ids.filter((id) => id !== conversationId) : [...ids, conversationId],
    );
  const exitSelection = () => {
    setSelecting(false);
    setSelectedIds([]);
  };

  const openChat = (conversationId: string, messageId?: string) =>
    navigation.navigate('Chat', { conversationId, messageId });

  const startChatWith = (agentId: string) => {
    const id = createConversation(agentId);
    setPickerOpen(false);
    navigation.navigate('Chat', { conversationId: id });
  };

  return (
    <Screen>
      <ScreenHeader
        large
        title={t('tab.chats')}

        right={
          <View className="w-[84px] flex-row items-center justify-end gap-1">
            {!selecting && canBatch && conversations.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                accessibilityLabel={t('chats.select')}
                onPress={() => setSelecting(true)}
                className="px-2"
              >
                <Text variant="small">{t('chats.selectShort')}</Text>
              </Button>
            ) : null}
            {selecting ? null : (
              <Button size="icon-sm" accessibilityLabel={t('chats.new')} onPress={() => setPickerOpen(true)}>
                <Icon icon={Plus} size={18} color={colors['primary-foreground']} />
              </Button>
            )}
          </View>
        }
      />

      {selecting ? (
        <View
          testID="selection-bar"
          className="flex-row items-center gap-2 border-b border-border bg-secondary px-4 py-2"
        >
          <Text variant="label">{t('chats.selected', { count: selectedIds.length })}</Text>
          <View className="flex-1" />
          <Button
            variant="outline"
            size="sm"
            onPress={() => setSelectedIds(conversations.map((item) => item.id))}
          >
            <Text>{t('chats.selectAll')}</Text>
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={selectedIds.length === 0}
            onPress={() => setConfirmBatch(true)}
          >
            <Text>{t('chats.deleteSelected')}</Text>
          </Button>
          <Button size="sm" variant="ghost" onPress={exitSelection}>
            <Text>{t('common.cancel')}</Text>
          </Button>
        </View>
      ) : null}

      <View className="gap-2 px-4 pb-2 pt-3">
        {canSearch ? (
          <View className="flex-row items-center gap-2 rounded-md border border-input bg-card px-3">
            <Icon icon={Search} size={15} tone="muted" />
            <Input
              value={query}
              onChangeText={setQuery}
              placeholder={t('chats.search')}
              testID="chat-search"
              className="h-10 flex-1 border-0 bg-transparent px-0"
              returnKeyType="search"
            />
          </View>
        ) : null}

        {activeProvider ? (
          <View className="h-8 flex-row items-center gap-1.5">
            <View className="h-1.5 w-1.5 shrink-0 rounded-none bg-primary" />
            <Text variant="caption" numberOfLines={1} className="flex-1">
              {t('chats.providerBanner', { label: activeProvider.label })}
            </Text>
          </View>
        ) : (
          <Pressable
            onPress={() => navigation.navigate('Tabs')}
            className="h-8 flex-row items-center gap-1.5 rounded-md border border-border bg-secondary px-2 active:opacity-70"
          >
            <Icon icon={Settings2} size={12} tone="muted" />
            <Text variant="caption" className="flex-1 text-foreground" numberOfLines={1}>
              {t('chats.noProvider')}
            </Text>
          </Pressable>
        )}
      </View>

      {searching ? (
        <FlatList
          data={searchResults}
          keyExtractor={(item) => item.conversationId}
          contentContainerClassName="pb-24"
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <EmptyState
              title={t('chats.searchEmpty')}
              description={t('chats.searchEmptyDesc')}
              action={
                <Button variant="outline" onPress={() => setQuery('')}>
                  <Text>{t('chats.clearSearch')}</Text>
                </Button>
              }
            />
          }
          renderItem={({ item }) => (
            <Pressable
              testID="search-result"
              onPress={() => openChat(item.conversationId, item.hits[0]?.messageId)}
              className="gap-1.5 border-b border-border px-4 py-3 active:bg-secondary/60"
            >
              <View className="flex-row items-center gap-2">
                <Text variant="label" numberOfLines={1} className="flex-1">
                  {item.title}
                </Text>
                <Text variant="caption">{t('chats.hits', { count: item.totalMatches })}</Text>
              </View>
              <Text variant="caption">{item.agentName}</Text>
              {item.hits.map((hit) => {
                const parts = splitSnippet(hit);
                return (
                  <View key={hit.messageId} className="flex-row items-start gap-2">
                    <Text variant="caption" className="w-12">
                      {messageRoleLabel(hit.role, item.agentName)}
                    </Text>
                    <Text className="flex-1 text-sm leading-5 text-foreground" numberOfLines={2}>
                      {parts.before}
                      <Text className="bg-primary-soft font-semibold text-primary">{parts.match}</Text>
                      {parts.after}
                    </Text>
                  </View>
                );
              })}
            </Pressable>
          )}
        />
      ) : null}
      <FlatList
        data={data}
        style={searching ? { display: 'none' } : undefined}
        keyExtractor={(item) => item.id}
        contentContainerClassName="pb-24"
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={7}
        ListEmptyComponent={
          <EmptyState
            title={
              query
                ? t('chats.searchEmpty')
                : agents.length === 0
                  ? t('chats.emptyNoAgent')
                  : t('chats.empty')
            }
            description={
              query
                ? t('chats.searchEmptyDesc')
                : agents.length === 0
                  ? t('chats.createHint')
                  : t('chats.emptyDesc')
            }
            action={
              query ? (
                <Button variant="outline" onPress={() => setQuery('')}>
                  <Text>{t('chats.clearSearch')}</Text>
                </Button>
              ) : agents.length === 0 ? (
                <Button onPress={() => navigation.navigate('AgentEditor', {})}>
                  <Icon icon={Plus} size={14} color={colors['primary-foreground']} />
                  <Text className="text-sm font-semibold text-primary-foreground">
                    {t('chats.createAgent')}
                  </Text>
                </Button>
              ) : (
                <Button onPress={() => setPickerOpen(true)}>
                  <Icon icon={Plus} size={14} color={colors['primary-foreground']} />
                  <Text className="text-sm font-semibold text-primary-foreground">
                    {t('chats.startFirst')}
                  </Text>
                </Button>
              )
            }
          />
        }
        renderItem={({ item }) => {
          const agent = agents.find((a) => a.id === item.agentId);
          const last = lastMessageOf(item);
          const meta = driveModeMeta(item.mode);
          const preview = last
            ? `${last.role === 'user' ? t('chats.roleYou') : (agent?.name ?? 'AI')}：${truncate(last.content, 40)}`
            : t('chat.rail.noMessage');

          return (
            <Pressable
              onPress={() => (selecting ? toggleSelect(item.id) : openChat(item.id))}
              onLongPress={() => setActionTarget(item)}
              delayLongPress={280}
              className={cn(
                'min-h-[68px] flex-row items-center gap-3 px-4 py-3 active:bg-secondary/60',
                selecting && selectedIds.includes(item.id) && 'bg-secondary/40',
              )}
            >
              {/* 选择框叠在头像角上，不参与布局，进入多选时行内容不会整体右移 */}
              <View className="relative shrink-0">
                <Avatar name={agent?.name ?? '?'} imageUri={agent?.avatarImage} size="md" />
                {selecting ? (
                  <View
                    pointerEvents="none"
                    className={cn(
                      'absolute -left-1 -top-1 h-5 w-5 items-center justify-center rounded-xs border',
                      selectedIds.includes(item.id) ? 'border-primary bg-primary' : 'border-border bg-card',
                    )}
                  >
                    {selectedIds.includes(item.id) ? (
                      <Icon icon={Check} size={12} color={colors['primary-foreground']} />
                    ) : null}
                  </View>
                ) : null}
              </View>
              <View className="flex-1 gap-0.5">
                <View className="flex-row items-center gap-1.5">
                  <Text variant="label" numberOfLines={1} className="shrink max-w-[144px]">
                    {item.title || agent?.name || t('chats.deletedAgent')}
                  </Text>
                  <Badge variant={item.mode === 'auto' ? 'soft' : 'outline'}>{meta.short}</Badge>
                  {item.pinned ? <Icon icon={Pin} size={11} tone="muted" /> : null}
                  <View className="flex-1" />
                  <Text variant="caption" className="w-14 text-right">
                    {formatRelative(item.updatedAt)}
                  </Text>
                </View>
                <Text variant="muted" numberOfLines={1}>
                  {preview}
                </Text>
              </View>
            </Pressable>
          );
        }}
        ItemSeparatorComponent={() => <Separator className="ml-16" />}
      />

      {/* 选智能体开新对话 */}
      <Dialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title={t('chats.pickAgentTitle')}
        description={t('chats.pickAgentDesc')}
      >
        <View className="gap-2">
          {agents.map((agent) => {
            const meta = driveModeMeta(agent.defaultMode);
            return (
              <Pressable
                key={agent.id}
                onPress={() => startChatWith(agent.id)}
                className="flex-row items-center gap-3 rounded-md border border-border bg-card p-3 active:bg-secondary/60"
              >
                <Avatar name={agent.name} imageUri={agent.avatarImage} size="md" />
                <View className="flex-1 gap-0.5">
                  <View className="flex-row items-center gap-1.5">
                    <Text variant="label">{agent.name}</Text>
                    <Badge variant="outline">{meta.label}</Badge>
                  </View>
                  <Text variant="caption" numberOfLines={1}>
                    {agent.tagline || t('chats.noTagline')}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Button
          variant="outline"
          className="mt-1"
          onPress={() => {
            setPickerOpen(false);
            navigation.navigate('AgentEditor', {});
          }}
        >
          <Icon icon={Plus} size={14} />
          <Text>{t('chats.newAgent')}</Text>
        </Button>
      </Dialog>

      {/* 长按操作 */}
      <Dialog
        open={Boolean(actionTarget)}
        onOpenChange={(open) => !open && setActionTarget(null)}
        title={actionTarget?.title}
        description={t('chats.actionDesc')}
        showClose={false}
      >
        <View className="gap-1">
          <Pressable
            className="flex-row items-center gap-3 rounded-md px-2 py-2.5 active:bg-secondary"
            onPress={() => {
              if (actionTarget) {
                setRenameText(actionTarget.title);
                setRenameTarget(actionTarget);
              }
              setActionTarget(null);
            }}
          >
            <Icon icon={Type} size={16} />
            <Text className="text-sm">{t('common.rename')}</Text>
          </Pressable>
          <Pressable
            className="flex-row items-center gap-3 rounded-md px-2 py-2.5 active:bg-secondary"
            onPress={() => {
              if (actionTarget) togglePin(actionTarget.id);
              setActionTarget(null);
            }}
          >
            <Icon icon={Pin} size={16} />
            <Text className="text-sm">{actionTarget?.pinned ? t('common.unpin') : t('common.pin')}</Text>
          </Pressable>
          <Pressable
            className="flex-row items-center gap-3 rounded-md px-2 py-2.5 active:bg-secondary"
            onPress={() => {
              if (actionTarget) {
                deleteConversation(actionTarget.id);
              }
              setActionTarget(null);
            }}
          >
            <Icon icon={Trash2} size={16} tone="destructive" />
            <Text className="text-sm text-destructive">{t('chats.deleteAction')}</Text>
          </Pressable>
        </View>
      </Dialog>

      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => !open && setRenameTarget(null)}
        title={t('chats.renameTitle')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setRenameTarget(null)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              size="sm"
              disabled={!renameText.trim()}
              onPress={() => {
                if (renameTarget && renameText.trim()) {
                  renameConversation(renameTarget.id, renameText.trim());
                }
                setRenameTarget(null);
              }}
            >
              <Text className="text-primary-foreground">{t('common.save')}</Text>
            </Button>
          </>
        }
      >
        <Input
          value={renameText}
          onChangeText={setRenameText}
          autoFocus
          maxLength={40}
          testID="rename-conversation-input"
        />
      </Dialog>
      <Dialog
        open={confirmBatch}
        onOpenChange={setConfirmBatch}
        title={t('chats.deleteTitle')}
        description={t('chats.deleteBody', { count: selectedIds.length })}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setConfirmBatch(false)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onPress={() => {
                deleteConversations(selectedIds);
                setConfirmBatch(false);
                exitSelection();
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
