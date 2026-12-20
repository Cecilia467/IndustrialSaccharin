import { useCallback, useRef, useState } from 'react';
import {
  type FlatList as NativeFlatList,
  Platform,
  Pressable,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import type { Agent, Message } from '@/core/types';
import { paginateMessages } from '@/core/pagination';
import { formatDayLabel, isSameDay } from '@/core/format';
import { avatarInitial } from '@/components/ui/avatar';
import { FlatList } from '@/components/ui/scroll';
import { Text } from '@/components/ui/text';
import { EmptyState } from '@/components/empty-state';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import { MessageBubble } from './MessageBubble';

const BOTTOM_THRESHOLD = 56;
const LOAD_OLDER_THRESHOLD = 48;
const PAGE_SIZE = 30;

export interface MessageListProps {
  messages: Message[];
  agent: Agent;
  /** 从搜索跳进来时要定位的消息 */
  focusMessageId?: string;
  onRetry: (messageId: string) => void;
  onLongPressMessage?: (message: Message) => void;
  footer?: React.ReactNode;
}

export function MessageList({
  messages,
  agent,
  focusMessageId,
  onRetry,
  onLongPressMessage,
  footer,
}: MessageListProps) {
  const listRef = useRef<NativeFlatList<Message>>(null);
  const t = useT();
  const locale = useAppStore((s) => s.language);
  const paginationOn = useAppStore((s) => s.features.pagination);
  const focusIndex = focusMessageId ? messages.findIndex((item) => item.id === focusMessageId) : -1;
  // 只有用户主动滚动后才按滚动位置取消贴底，初始布局/程序滚动不代表用户在翻历史。
  const hasInteracted = useRef(false);
  const stickToBottom = useRef(focusIndex < 0);
  // Native may emit an onScroll for a programmatic scroll after content/layout callbacks.
  // Keep that stale event from being interpreted as the user leaving the bottom.
  const programmaticTargetRef = useRef<number | null>(null);
  const handleScrollIntent = useCallback(() => {
    hasInteracted.current = true;
    // A real gesture takes precedence over any in-flight programmatic correction.
    programmaticTargetRef.current = null;
  }, []);
  const [visibleCount, setVisibleCount] = useState(() =>
    focusIndex >= 0 ? Math.max(PAGE_SIZE, messages.length - focusIndex + 5) : PAGE_SIZE,
  );
  const focusedRef = useRef(false);

  // 载入更早消息后，用「内容高度差」补偿滚动位置，避免视口跳动
  const pendingAdjust = useRef<{ offset: number; height: number } | null>(null);
  const offsetRef = useRef(0);
  const heightRef = useRef(0);
  const viewportHeightRef = useRef(0);

  const scrollToBottom = useCallback(() => {
    if (!stickToBottom.current || heightRef.current <= 0 || viewportHeightRef.current <= 0) return;
    // scrollToEnd 会用尚未测量消息的平均高度估算末尾；直接使用内容高度并随测量更新修正。
    const offset = Math.max(0, heightRef.current - viewportHeightRef.current);
    programmaticTargetRef.current = offset;
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, []);

  // 关掉分页时一次性给出全部消息（小会话无所谓，大会话会慢，设置里写明了）
  const window = paginateMessages(messages, paginationOn ? visibleCount : messages.length, PAGE_SIZE);

  const loadOlder = useCallback(() => {
    if (!paginationOn || !window.hasMore || pendingAdjust.current) return;
    stickToBottom.current = false;
    pendingAdjust.current = { offset: offsetRef.current, height: heightRef.current };
    setVisibleCount((count) => count + PAGE_SIZE);
  }, [paginationOn, window.hasMore]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      offsetRef.current = contentOffset.y;
      if (!hasInteracted.current) return;
      if (programmaticTargetRef.current !== null) {
        if (Math.abs(contentOffset.y - programmaticTargetRef.current) < 1) {
          programmaticTargetRef.current = null;
        }
        return;
      }
      // A resize can report the old offset before onContentSizeChange/onLayout runs.
      if (
        stickToBottom.current &&
        (contentSize.height !== heightRef.current || layoutMeasurement.height !== viewportHeightRef.current)
      ) {
        return;
      }
      const distance = contentSize.height - (contentOffset.y + layoutMeasurement.height);
      stickToBottom.current = distance < BOTTOM_THRESHOLD;

      // 滚到接近顶部时自动补一页
      if (contentOffset.y < LOAD_OLDER_THRESHOLD && window.hasMore && !pendingAdjust.current) {
        loadOlder();
      }
    },
    [loadOlder, window.hasMore],
  );

  const handleContentSizeChange = useCallback(
    (_width: number, height: number) => {
      const pending = pendingAdjust.current;
      heightRef.current = height;

      if (pending) {
        pendingAdjust.current = null;
        const offset = pending.offset + (height - pending.height);
        programmaticTargetRef.current = offset;
        listRef.current?.scrollToOffset({ offset, animated: false });
        return;
      }

      // 从搜索结果跳进来：定位到命中的消息，而不是滚到底部
      if (!focusedRef.current && focusIndex >= 0) {
        const target = focusIndex - window.start;
        if (target >= 0) {
          focusedRef.current = true;
          listRef.current?.scrollToIndex({ index: target, viewPosition: 0.3, animated: false });
        }
        return;
      }

      scrollToBottom();
    },
    [focusIndex, window.start, scrollToBottom],
  );

  return (
    <FlatList
      ref={listRef}
      testID="message-list"
      data={window.data}
      keyExtractor={(item) => item.id}
      className="flex-1"
      renderItem={({ item, index }) => {
        const previous = index > 0 ? window.data[index - 1] : undefined;
        const showDay = !previous || !isSameDay(previous.createdAt, item.createdAt);
        return (
          <View>
            {showDay ? (
              <View className="items-center py-2">
                <Text className="rounded-none bg-secondary px-2 py-0.5 text-2xs text-muted-foreground">
                  {formatDayLabel(item.createdAt, { locale })}
                </Text>
              </View>
            ) : null}
            <MessageBubble message={item} agent={agent} onRetry={onRetry} onLongPress={onLongPressMessage} />
          </View>
        );
      }}
      contentContainerClassName="py-3"
      initialNumToRender={12}
      maxToRenderPerBatch={8}
      windowSize={7}
      updateCellsBatchingPeriod={40}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      onScroll={handleScroll}
      onScrollBeginDrag={handleScrollIntent}
      onTouchMove={handleScrollIntent}
      {...(Platform.OS === 'web' ? { onWheel: handleScrollIntent } : {})}
      scrollEventThrottle={80}
      onContentSizeChange={handleContentSizeChange}
      onLayout={(event) => {
        viewportHeightRef.current = event.nativeEvent.layout.height;
        scrollToBottom();
      }}
      onScrollToIndexFailed={(info) => {
        listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
        setTimeout(() => {
          listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.3, animated: false });
        }, 120);
      }}
      ListHeaderComponent={
        window.hasMore && paginationOn ? (
          <View className="items-center pb-2 pt-1">
            <Pressable
              accessibilityRole="button"
              onPress={loadOlder}
              className="rounded-sm border border-border bg-card px-3 py-1.5 active:bg-secondary"
            >
              <Text className="text-2xs text-muted-foreground">
                {t('chat.list.loadOlder', { count: window.start })}
              </Text>
            </Pressable>
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        <EmptyState
          emoji={avatarInitial(agent.name)}
          title={t('chat.list.emptyTitle', { name: agent.name })}
          description={agent.tagline || t('chat.list.emptyDesc')}
          className="min-h-80"
        />
      }
      ListFooterComponent={footer ? <View className="px-4 pb-2">{footer}</View> : undefined}
      removeClippedSubviews={false}
    />
  );
}
