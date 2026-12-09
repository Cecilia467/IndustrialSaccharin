import { memo } from 'react';
import { Image, Pressable, View } from 'react-native';
import { AudioLines, CircleSlash, RotateCcw, Sparkles, UserPen } from '@/components/icons';

import { formatClock, pluralTokens } from '@/core/format';
import { formatCacheRate } from '@/core/usage';
import type { Agent, Message } from '@/core/types';
import { Avatar } from '@/components/ui/avatar';
import { MarkdownMessage } from '@/components/markdown';
import { useAppStore } from '@/state/useAppStore';
import { useT } from '@/i18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/useTheme';
import { TypingDots } from './TypingDots';

export interface MessageBubbleProps {
  message: Message;
  agent: Agent;
  onRetry: (messageId: string) => void;
  onLongPress?: (message: Message) => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  agent,
  onRetry,
  onLongPress,
}: MessageBubbleProps) {
  const { colors } = useTheme();
  const t = useT();
  const markdownOn = useAppStore((state) => state.features.markdown);
  const fontScale = useAppStore((state) => state.chatFontScale);
  const scale = fontScale === 'small' ? 0.9 : fontScale === 'large' ? 1.15 : 1;
  const bodyStyle = scale === 1 ? undefined : { fontSize: 15 * scale, lineHeight: 22 * scale };
  const isUser = message.role === 'user';
  const mode = message.meta?.mode;
  const isStreaming = message.status === 'streaming';
  const isError = message.status === 'error';
  const isStopped = Boolean(message.meta?.stopped);
  /** 缓存率：cached / input；meta 里只有 cached 与总数，input 缺失时不显示 */
  const cacheRate =
    message.meta?.cachedTokens != null && (message.meta?.inputTokens ?? 0) > 0
      ? formatCacheRate(message.meta.cachedTokens / (message.meta.inputTokens ?? 0))
      : null;

  const handleLongPress = () => onLongPress?.(message);

  return (
    <View>
      {/* 辅助模式即使没填方向也留痕（显示为「自由发挥」），事后可回溯 */}
      {!isUser && message.meta?.direction !== undefined ? (
        <DirectionNote direction={message.meta.direction} temperature={message.meta.temperature} />
      ) : null}

      {isUser ? (
        <Pressable
          onLongPress={handleLongPress}
          delayLongPress={320}
          className="mb-3 items-end px-4"
          accessibilityHint={t('chat.bubble.hintUser')}
        >
          <View className="max-w-[86%] rounded-lg rounded-br-xs bg-primary px-3.5 py-2.5">
            {message.images?.length ? <BubbleImages images={message.images} /> : null}
            {message.content ? (
              <Text style={bodyStyle} className="text-[15px] leading-[22px] text-primary-foreground">
                {message.content}
              </Text>
            ) : null}
          </View>
          <Text variant="caption" className="mt-1 pr-1">
            {formatClock(message.createdAt)}
            {mode ? ` · ${t(`mode.short.${mode}`)}` : ''}
          </Text>
        </Pressable>
      ) : (
        <View className="mb-3 flex-row gap-2 px-4">
          <Avatar name={agent.name} imageUri={agent.avatarImage} size="sm" />
          <View className="flex-1 items-start">
            <Pressable
              onLongPress={handleLongPress}
              delayLongPress={320}
              accessibilityHint={t('chat.bubble.hintAssistant')}
              className="max-w-[92%] rounded-lg rounded-bl-xs border border-border bg-card px-3.5 py-2.5"
              style={isError ? { borderColor: colors.destructive } : undefined}
            >
              {message.meta?.reasoning ? (
                <View className="mb-1.5 gap-0.5 rounded-sm border border-border bg-secondary px-2 py-1">
                  <Text variant="caption">{t('chat.bubble.reasoning')}</Text>
                  <Text selectable numberOfLines={6} className="text-2xs leading-4 text-muted-foreground">
                    {message.meta.reasoning}
                  </Text>
                </View>
              ) : null}

              {message.images?.length ? <BubbleImages images={message.images} /> : null}

              {isStreaming && !message.content ? (
                <TypingDots label={t('chat.bubble.typing')} />
              ) : message.meta?.authoredByUser ? (
                <Text style={bodyStyle} className="text-[15px] leading-[22px] text-card-foreground">
                  {message.content}
                </Text>
              ) : markdownOn ? (
                <MarkdownMessage content={message.content} showCursor={isStreaming} fontScale={scale} />
              ) : (
                <Text style={bodyStyle} className="text-[15px] leading-[22px] text-card-foreground">
                  {message.content}
                </Text>
              )}

              {isError ? (
                <View className="mt-2 gap-2">
                  <Text variant="caption" className="text-destructive">
                    {message.error ?? t('chat.bubble.failed')}
                  </Text>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-7 self-start px-2"
                    onPress={() => onRetry(message.id)}
                  >
                    <Icon icon={RotateCcw} size={12} tone="muted" />
                    <Text className="text-2xs font-medium text-secondary-foreground">
                      {t('chat.bubble.retry')}
                    </Text>
                  </Button>
                </View>
              ) : null}
            </Pressable>

            <View className="mt-1 min-h-[18px] flex-row flex-wrap items-center gap-1.5 pl-1">
              <Text variant="caption">{formatClock(message.createdAt)}</Text>

              {message.meta?.authoredByUser ? (
                <Badge variant="muted">
                  <Icon icon={UserPen} size={10} tone="muted" />
                  {t('chat.bubble.ghost')}
                </Badge>
              ) : null}

              {isStopped ? (
                <Badge variant="outline">
                  <Icon icon={CircleSlash} size={10} tone="muted" />
                  {t('chat.bubble.stopped')}
                </Badge>
              ) : null}

              {message.meta?.temperature != null && !message.meta?.authoredByUser ? (
                <Text variant="caption">
                  · {t('chat.bubble.temperature', { value: message.meta.temperature })}
                </Text>
              ) : null}

              {message.meta?.tokens ? (
                <Text variant="caption">
                  · {pluralTokens(message.meta.tokens)} tok
                  {cacheRate ? ` · ${t('chat.bubble.cacheRate', { rate: cacheRate })}` : ''}
                </Text>
              ) : null}

              {message.meta?.latencyMs && message.meta.latencyMs > 800 ? (
                <Text variant="caption">· {(message.meta.latencyMs / 1000).toFixed(1)}s</Text>
              ) : null}

              {isStreaming ? (
                <View className="flex-row items-center gap-1">
                  <Icon icon={AudioLines} size={10} tone="primary" />
                  <Text variant="caption" className="text-primary">
                    {t('chat.bubble.streaming')}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      )}
    </View>
  );
});

function BubbleImages({ images }: { images: string[] }) {
  return (
    <View className="mb-1.5 flex-row flex-wrap gap-1">
      {images.map((uri, index) => (
        <Image
          key={`img-${index}-${uri.length}`}
          source={{ uri }}
          style={{ width: 148, height: 148, borderRadius: 0 }}
          accessibilityLabel={`图片 ${index + 1}`}
        />
      ))}
    </View>
  );
}

function DirectionNote({ direction, temperature }: { direction: string; temperature?: number }) {
  const t = useT();
  return (
    <View className="mb-1.5 ml-14 flex-row items-start gap-1.5 self-start rounded-sm border border-border bg-accent px-2 py-1">
      <Icon icon={Sparkles} size={11} tone="accent" />
      <Text className="max-w-[260px] text-2xs leading-4 text-accent-foreground" numberOfLines={2}>
        {t('chat.direction.prefix', { direction: direction || t('chat.direction.free') })}
        {temperature != null ? ` · ${temperature}` : ''}
      </Text>
    </View>
  );
}
