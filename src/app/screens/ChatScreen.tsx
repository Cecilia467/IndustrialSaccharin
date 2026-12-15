import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Bot,
  ChevronLeft,
  Copy,
  Download,
  KeyRound,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Thermometer,
  Trash2,
  Type,
} from '@/components/icons';

import { conversationToMarkdown } from '@/core/backup';
import { saveTextFile, timestampedName } from '@/services/backupFiles';
import type { DriveMode, Message } from '@/core/types';
import { sumConversationTokens } from '@/core/usage';
import { phaseHint } from '@/core/turn';
import { driveModeMeta } from '@/core/mode';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { Screen } from '@/components/screen';
import { ConversationRail } from '@/features/chat/ConversationRail';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsWide } from '@/hooks/useIsWide';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { useT } from '@/i18n';
import { EmptyState } from '@/components/empty-state';
import { Composer } from '@/features/chat/Composer';
import { DirectorPanel } from '@/features/chat/DirectorPanel';
import { ManualPanel } from '@/features/chat/ManualPanel';
import { MessageList } from '@/features/chat/MessageList';
import { ModeBar } from '@/features/chat/ModeBar';
import { useChatTurn } from '@/features/chat/useChatTurn';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

export function ChatScreen({ route, navigation }: Props) {
  const { conversationId } = route.params;
  const conversation = useAppStore((s) => s.conversations.find((c) => c.id === conversationId));
  const agent = useAppStore((s) => s.agents.find((a) => a.id === conversation?.agentId));
  const setConversationMode = useAppStore((s) => s.setConversationMode);
  const clearMessages = useAppStore((s) => s.clearMessages);
  const deleteConversation = useAppStore((s) => s.deleteConversation);
  const removeMessage = useAppStore((s) => s.removeMessage);
  const renameConversation = useAppStore((s) => s.renameConversation);
  const markRead = useAppStore((s) => s.markRead);
  const allProviders = useAppStore((s) => s.providers);
  const setConversationProvider = useAppStore((s) => s.setConversationProvider);

  const wideSplitOn = useAppStore((state) => state.features.wideSplit);
  const wide = useIsWide() && wideSplitOn;
  // Android 15 起强制 edge-to-edge：窗口不再随键盘缩小，得自己让位
  const safeInsets = useSafeAreaInsets();
  const keyboard = useKeyboardInset(safeInsets.bottom);
  const t = useT();
  const turn = useChatTurn(conversationId);

  // 本对话累计 token：直接汇总每条回复记录的输入 + 输出，
  // 与气泡上的单条统计同源，清空用量账本也不会影响这里
  const usedTokens = useMemo(
    () => sumConversationTokens(conversation?.messages ?? []),
    [conversation?.messages],
  );

  // 打开会话或收到新消息时标记已读
  useEffect(() => {
    markRead(conversationId);
  }, [conversationId, conversation?.messages.length, markRead]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionTarget, setActionTarget] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [editText, setEditText] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameText, setRenameText] = useState('');
  const [providerOpen, setProviderOpen] = useState(false);
  const [regenTarget, setRegenTarget] = useState<Message | null>(null);
  const [regenTemp, setRegenTemp] = useState(0.8);
  const [regenProviderId, setRegenProviderId] = useState<string | undefined>();

  const busy = turn.phase.kind !== 'idle';

  const handleLongPressMessage = useCallback(
    (message: Message) => {
      if (busy) return;
      setActionTarget(message);
    },
    [busy],
  );

  const copyMessage = useCallback(async (message: Message) => {
    await Clipboard.setStringAsync(message.content);
    setActionTarget(null);
  }, []);

  const deleteMessage = useCallback(
    (message: Message) => {
      removeMessage(conversationId, message.id);
      setActionTarget(null);
    },
    [conversationId, removeMessage],
  );

  const startEdit = useCallback((message: Message) => {
    setEditText(message.content);
    setEditingMessage(message);
    setActionTarget(null);
  }, []);

  const confirmEdit = useCallback(() => {
    const target = editingMessage;
    const text = editText.trim();
    setEditingMessage(null);
    if (!target || !text) return;
    if (target.role === 'user') {
      turn.resendFrom(target.id, text);
    } else {
      useAppStore.getState().updateMessage(conversationId, target.id, { content: text });
    }
  }, [conversationId, editText, editingMessage, turn]);

  const regenerate = useCallback(
    (message: Message) => {
      setActionTarget(null);
      turn.regenerate(message.id);
    },
    [turn],
  );

  const lastAssistant = [...(conversation?.messages ?? [])]
    .reverse()
    .find((m): m is Message => m.role === 'assistant' && m.content.length > 0);

  const changeMode = useCallback(
    (mode: DriveMode) => {
      if (!conversation || mode === conversation.mode) return;
      if (turn.phase.kind !== 'idle') turn.stop();
      setConversationMode(conversationId, mode);
    },
    [conversation, conversationId, setConversationMode, turn],
  );

  const createConversationFromRail = useCallback(() => {
    const state = useAppStore.getState();
    const firstAgent = state.agents[0];
    if (!firstAgent) {
      navigation.navigate('AgentEditor', {});
      return;
    }
    const id = state.createConversation(firstAgent.id);
    navigation.setParams({ conversationId: id });
  }, [navigation]);
  if (!conversation || !agent) {
    return (
      <Screen edges={['top', 'bottom']}>
        <EmptyState
          emoji="🫥"
          title={t('chat.missing.title')}
          description={t('chat.missing.desc')}
          action={
            <Button onPress={() => navigation.goBack()}>
              <Text>{t('common.back')}</Text>
            </Button>
          }
        />
      </Screen>
    );
  }

  const modeMeta = driveModeMeta(conversation.mode);
  const phase = turn.phase;
  const hint = phaseHint(phase);
  const regenProvider = allProviders.find((item) => item.id === regenProviderId) ?? turn.provider;
  const regenMax = regenProvider?.kind === 'anthropic' ? 1 : 2;

  return (
    <Screen edges={['top', 'bottom']} maxWidth={null}>
      <View className="flex-1 flex-row">
        {wide ? (
          <View className="w-[340px] border-r border-border">
            <ConversationRail
              selectedId={conversationId}
              onSelect={(id) => navigation.setParams({ conversationId: id })}
              onCreate={createConversationFromRail}
            />
          </View>
        ) : null}

        <View className="flex-1">
          <View testID="chat-header" className="flex-row items-center gap-2 border-b border-border px-4 py-2">
            {wide ? null : (
              <Button
                variant="ghost"
                size="icon-sm"
                accessibilityLabel={t('common.back')}
                hitSlop={12}
                onPress={() => navigation.goBack()}
                className="-ml-1"
              >
                <Icon icon={ChevronLeft} size={22} />
              </Button>
            )}

            <Pressable
              className="flex-1 flex-row items-center gap-2.5 active:opacity-70"
              onPress={() => navigation.navigate('AgentEditor', { agentId: agent.id })}
            >
              <Avatar name={agent.name} imageUri={agent.avatarImage} size="sm" />
              <View className="flex-1">
                <View className="flex-row items-center gap-1.5">
                  <Text variant="label" numberOfLines={1} className="max-w-[160px]">
                    {agent.name}
                  </Text>
                  <Badge variant={conversation.mode === 'auto' ? 'soft' : 'outline'}>{modeMeta.short}</Badge>
                </View>
              </View>
            </Pressable>

            <Button
              variant="ghost"
              size="icon-sm"
              accessibilityLabel={t('chat.more')}
              onPress={() => setMenuOpen(true)}
            >
              <Icon icon={MoreHorizontal} size={18} />
            </Button>
          </View>

          <View
            className="flex-1"
            testID="chat-body"
            style={keyboard.inset > 0 ? { paddingBottom: keyboard.inset } : undefined}
          >
            <MessageList
              key={conversation.id}
              messages={conversation.messages}
              agent={agent}
              focusMessageId={route.params.messageId}
              onRetry={turn.retry}
              onLongPressMessage={handleLongPressMessage}
              footer={
                hint ? (
                  <View className="mt-1 flex-row items-center justify-center gap-1.5">
                    <View className="h-1 w-1 rounded-none bg-muted-foreground" />
                    <Text variant="caption">{hint}</Text>
                  </View>
                ) : null
              }
            />

            <View testID="composer-dock" className="shrink-0 border-t border-border bg-background">
              <ModeBar
                mode={conversation.mode}
                providerKind={turn.provider?.kind}
                temperature={phase.kind === 'awaiting-direction' ? phase.temperature : agent.temperature}
                onModeChange={changeMode}
                disabled={phase.kind === 'awaiting-direction' || phase.kind === 'awaiting-manual'}
              />

              {phase.kind === 'awaiting-manual' ? (
                <ManualPanel agent={agent} onSend={turn.submitManualReply} onDelegate={turn.delegateToAI} />
              ) : phase.kind === 'awaiting-direction' ? (
                <DirectorPanel
                  agent={agent}
                  providerKind={turn.provider?.kind ?? 'openai'}
                  direction={phase.direction}
                  temperature={phase.temperature}
                  onChangeDirection={(value) => turn.setDirection(value, phase.temperature)}
                  onChangeTemperature={(value) => turn.setDirection(phase.direction, value)}
                  onLaunch={turn.launchAssisted}
                  onCancel={() => turn.stop()}
                />
              ) : (
                <Composer
                  mode={conversation.mode}
                  provider={turn.provider}
                  totalTokens={usedTokens}
                  disabled={phase.kind !== 'idle'}
                  streaming={turn.isStreaming}
                  onSend={turn.send}
                  onStop={turn.stop}
                />
              )}
            </View>
          </View>

          <Dialog
            open={menuOpen}
            onOpenChange={setMenuOpen}
            title={t('chat.sheet.title')}
            description={t('chat.sheet.desc', { name: agent.name, count: conversation.messages.length })}
          >
            <View className="gap-1">
              <MenuAction
                icon={<Icon icon={Pencil} size={16} />}
                label={t('chat.menu.editAgent')}
                onPress={() => {
                  setMenuOpen(false);
                  navigation.navigate('AgentEditor', { agentId: agent.id });
                }}
              />
              <MenuAction
                icon={<Icon icon={Type} size={16} />}
                label={t('chat.menu.rename')}
                onPress={() => {
                  setRenameText(conversation.title);
                  setMenuOpen(false);
                  setRenameOpen(true);
                }}
              />
              <MenuAction
                icon={<Icon icon={RefreshCw} size={16} />}
                label={`${t('chat.menu.provider')} · ${turn.provider?.label ?? t('chat.provider.none')}`}
                onPress={() => {
                  setMenuOpen(false);
                  setProviderOpen(true);
                }}
              />
              <MenuAction
                icon={<Icon icon={Download} size={16} />}
                label={t('chat.menu.export')}
                onPress={async () => {
                  setMenuOpen(false);
                  await saveTextFile(
                    timestampedName('industrial-saccharin', 'md'),
                    conversationToMarkdown(conversation, agent),
                    'text/markdown',
                  );
                }}
              />
              <MenuAction
                icon={<Icon icon={Copy} size={16} />}
                label={t('chat.menu.copyLast')}
                disabled={!lastAssistant}
                onPress={async () => {
                  if (!lastAssistant) return;
                  await Clipboard.setStringAsync(lastAssistant.content);
                  setMenuOpen(false);
                }}
              />
              <MenuAction
                icon={<Icon icon={Trash2} size={16} />}
                label={t('chat.menu.clear')}
                onPress={() => {
                  setMenuOpen(false);
                  setConfirmClear(true);
                }}
              />
            </View>

            <Separator className="my-1" />

            <MenuAction
              icon={<Icon icon={Trash2} size={16} tone="destructive" />}
              label={t('chat.menu.delete')}
              destructive
              onPress={() => {
                setMenuOpen(false);
                setConfirmDelete(true);
              }}
            />
          </Dialog>

          <Dialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title={t('chat.delete.title')}
            description={t('chat.delete.desc')}
            footer={
              <>
                <Button variant="ghost" size="sm" onPress={() => setConfirmDelete(false)}>
                  <Text>{t('common.cancel')}</Text>
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onPress={() => {
                    setConfirmDelete(false);
                    deleteConversation(conversationId);
                    navigation.goBack();
                  }}
                >
                  <Text>{t('common.delete')}</Text>
                </Button>
              </>
            }
          />

          <Dialog
            open={confirmClear}
            onOpenChange={setConfirmClear}
            title={t('chat.clear.title')}
            description={t('chat.clear.desc')}
            footer={
              <>
                <Button variant="ghost" size="sm" onPress={() => setConfirmClear(false)}>
                  <Text>{t('common.cancel')}</Text>
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onPress={() => {
                    clearMessages(conversationId);
                    setConfirmClear(false);
                    turn.stop();
                  }}
                >
                  <Text>{t('common.clear')}</Text>
                </Button>
              </>
            }
          />
        </View>
      </View>

      {/* 本次对话接口 */}
      <Dialog
        open={providerOpen}
        onOpenChange={setProviderOpen}
        title={t('chat.provider.title')}
        description={t('chat.provider.desc')}
      >
        <View className="gap-1">
          <MenuAction
            icon={<Icon icon={Bot} size={16} />}
            label={t('chat.provider.follow')}
            onPress={() => {
              setConversationProvider(conversationId, null);
              setProviderOpen(false);
            }}
          />
          {allProviders.map((item) => (
            <MenuAction
              key={item.id}
              icon={<Icon icon={KeyRound} size={16} />}
              label={item.label}
              onPress={() => {
                setConversationProvider(conversationId, item.id);
                setProviderOpen(false);
              }}
            />
          ))}
          {allProviders.length === 0 ? <Text variant="caption">{t('chat.provider.emptyHint')}</Text> : null}
        </View>
      </Dialog>

      {/* 换参数重跑 */}
      <Dialog
        open={Boolean(regenTarget)}
        onOpenChange={(open) => !open && setRegenTarget(null)}
        title={t('chat.rerun.title')}
        description={t('chat.rerun.desc')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setRegenTarget(null)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              size="sm"
              onPress={() => {
                if (!regenTarget) return;
                turn.regenerate(regenTarget.id, {
                  temperature: regenTemp,
                  providerId: regenProviderId,
                });
                setRegenTarget(null);
              }}
            >
              <Text className="text-primary-foreground">{t('chat.rerun.generate')}</Text>
            </Button>
          </>
        }
      >
        <View className="gap-3">
          <View className="gap-1">
            <Text variant="label">{t('chat.rerun.provider')}</Text>
            <View className="gap-1">
              {allProviders.map((item) => {
                const active = item.id === regenProviderId;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setRegenProviderId(item.id)}
                    className={
                      active
                        ? 'rounded-md border border-primary bg-primary-soft px-2.5 py-2'
                        : 'rounded-md border border-border bg-card px-2.5 py-2 active:bg-secondary'
                    }
                  >
                    <Text variant="small">{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View className="gap-1">
            <Text variant="label">{t('chat.bubble.temperature', { value: regenTemp.toFixed(2) })}</Text>
            <Slider
              value={regenTemp}
              min={0}
              max={regenMax}
              step={0.05}
              onChange={setRegenTemp}
              accessibilityLabel={t('chat.rerun.temperatureA11y')}
            />
            <View className="flex-row justify-between">
              <Text variant="caption">{t('chat.rerun.steady')}</Text>
              <Text variant="caption">{t('chat.rerun.wild', { max: regenMax.toFixed(1) })}</Text>
            </View>
          </View>
        </View>
      </Dialog>

      {/* 单条消息操作 */}
      <Dialog
        open={Boolean(actionTarget)}
        onOpenChange={(open) => !open && setActionTarget(null)}
        title={t('chat.message.title')}
        description={actionTarget?.role === 'user' ? t('chat.message.roleUser') : t('chat.message.roleAgent')}
        showClose={false}
      >
        <View className="gap-1">
          <MenuAction
            icon={<Icon icon={Copy} size={16} />}
            label={t('chat.action.copy')}
            onPress={() => actionTarget && copyMessage(actionTarget)}
          />

          {actionTarget?.role === 'user' ? (
            <MenuAction
              icon={<Icon icon={Pencil} size={16} />}
              label={t('chat.action.editResend')}
              onPress={() => actionTarget && startEdit(actionTarget)}
            />
          ) : null}

          {actionTarget?.role === 'assistant' && !actionTarget.meta?.authoredByUser ? (
            <>
              <MenuAction
                icon={<Icon icon={RefreshCw} size={16} />}
                label={t('chat.action.regenerate')}
                onPress={() => actionTarget && regenerate(actionTarget)}
              />
              <MenuAction
                icon={<Icon icon={Thermometer} size={16} />}
                label={t('chat.action.rerun')}
                onPress={() => {
                  if (!actionTarget) return;
                  setRegenTarget(actionTarget);
                  setRegenTemp(actionTarget.meta?.temperature ?? agent.temperature);
                  setRegenProviderId(turn.provider?.id);
                  setActionTarget(null);
                }}
              />
            </>
          ) : null}

          {actionTarget?.role === 'assistant' && actionTarget.meta?.authoredByUser ? (
            <MenuAction
              icon={<Icon icon={Pencil} size={16} />}
              label={t('chat.action.editGhost')}
              onPress={() => actionTarget && startEdit(actionTarget)}
            />
          ) : null}

          <MenuAction
            icon={<Icon icon={Trash2} size={16} tone="destructive" />}
            label={t('chat.action.deleteThis')}
            destructive
            onPress={() => actionTarget && deleteMessage(actionTarget)}
          />
        </View>
      </Dialog>

      {/* 编辑 / 重发 */}
      <Dialog
        open={Boolean(editingMessage)}
        onOpenChange={(open) => !open && setEditingMessage(null)}
        title={editingMessage?.role === 'user' ? t('chat.action.editResend') : t('chat.action.editReply')}
        description={editingMessage?.role === 'user' ? t('chat.edit.resendDesc') : t('chat.edit.replyDesc')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setEditingMessage(null)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button size="sm" disabled={!editText.trim()} onPress={confirmEdit}>
              <Text className="text-primary-foreground">{t('common.save')}</Text>
            </Button>
          </>
        }
      >
        <Textarea
          value={editText}
          onChangeText={setEditText}
          autoFocus
          minHeight={96}
          maxLength={4000}
          testID="edit-message-input"
        />
      </Dialog>

      {/* 重命名 */}
      <Dialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        title={t('chat.rename.title')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setRenameOpen(false)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              size="sm"
              disabled={!renameText.trim()}
              onPress={() => {
                if (renameText.trim()) renameConversation(conversationId, renameText.trim());
                setRenameOpen(false);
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
          testID="rename-input"
        />
      </Dialog>
    </Screen>
  );
}

function MenuAction({
  icon,
  label,
  onPress,
  destructive,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={
        disabled
          ? 'flex-row items-center gap-3 rounded-md px-2 py-2.5 opacity-40'
          : 'flex-row items-center gap-3 rounded-md px-2 py-2.5 active:bg-secondary'
      }
    >
      {icon}
      <Text className={destructive ? 'text-sm text-destructive' : 'text-sm text-foreground'}>{label}</Text>
    </Pressable>
  );
}
