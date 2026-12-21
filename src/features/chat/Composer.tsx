import { useState } from 'react';
import { Image, Platform, Pressable, View } from 'react-native';
import { EditText } from '@/components/ui/edit-focus';
import { ArrowUp, ImagePlus, Square, X } from '@/components/icons';

import type { DriveMode, ProviderConfig } from '@/core/types';
import { formatTokens } from '@/core/usage';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { pickChatImage } from './pickChatImage';
import { useTheme } from '@/theme/useTheme';
import { useAppStore } from '@/state/useAppStore';
import { useT } from '@/i18n';

export interface ComposerProps {
  mode: DriveMode;
  provider: ProviderConfig | null;
  /** 本对话累计已用 token（输入 + 输出） */
  totalTokens: number;
  disabled: boolean;
  streaming: boolean;
  onSend: (text: string, images?: string[]) => void;
  onStop: () => void;
}

/** 输入区：自动模式直接发送，辅助模式发送后进入导演面板 */
export function Composer({
  mode,
  provider,
  totalTokens,
  disabled,
  streaming,
  onSend,
  onStop,
}: ComposerProps) {
  const { colors } = useTheme();
  const sendKey = useAppStore((state) => state.sendKey);
  const t = useT();
  const [text, setText] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [imageError, setImageError] = useState('');
  const canAttach = useAppStore((state) => state.capabilities.multimodal);

  const canSend = (text.trim().length > 0 || Boolean(image)) && !disabled && !streaming;

  const submit = () => {
    if (!canSend) return;
    onSend(text, image ? [image] : undefined);
    setText('');
    setImage(null);
  };

  return (
    <View className="px-3 pb-2 pt-2">
      {canAttach && image ? (
        <View className="mb-2 flex-row items-center gap-2">
          <View className="relative">
            <Image source={{ uri: image }} style={{ width: 56, height: 56, borderRadius: 0 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.composer.removeImage')}
              hitSlop={6}
              onPress={() => setImage(null)}
              className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-none bg-foreground"
            >
              <Icon icon={X} size={11} color={colors.background} />
            </Pressable>
          </View>
          <Text variant="caption">{t('chat.composer.oneImageHint')}</Text>
        </View>
      ) : null}
      {imageError ? (
        <Text variant="caption" className="mb-1 text-destructive">
          {imageError}
        </Text>
      ) : null}
      <View className="flex-row items-end gap-2">
        <View className="flex-1 flex-row items-end rounded-xl border border-input bg-card px-3 py-1.5">
          {canAttach ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.composer.attach')}
              hitSlop={6}
              disabled={disabled || streaming}
              onPress={async () => {
                setImageError('');
                try {
                  const uri = await pickChatImage();
                  if (uri) setImage(uri);
                } catch (caught) {
                  setImageError(caught instanceof Error ? caught.message : t('chat.composer.attachFailed'));
                }
              }}
              className="mr-1 mb-0.5 h-7 w-7 shrink-0 items-center justify-center rounded-md active:bg-secondary"
            >
              <Icon icon={ImagePlus} size={16} tone="muted" />
            </Pressable>
          ) : null}
          <EditText
            value={text}
            onChangeText={setText}
            testID="composer-input"
            multiline
            placeholder={
              disabled
                ? t('chat.composer.blocked')
                : mode === 'assisted'
                  ? t('chat.composer.assisted')
                  : t('chat.composer.auto')
            }
            placeholderTextColor={colors['muted-foreground']}
            selectionColor={colors.primary}
            editable={!disabled && !streaming}
            className="max-h-28 min-h-8 flex-1 py-1 text-[15px] leading-[22px] text-foreground"
            onKeyPress={(event) => {
              if (Platform.OS !== 'web') return;
              const native = event.nativeEvent as unknown as {
                key?: string;
                shiftKey?: boolean;
                metaKey?: boolean;
                ctrlKey?: boolean;
              };
              const shouldSend =
                sendKey === 'enter'
                  ? native.key === 'Enter' && !native.shiftKey
                  : native.key === 'Enter' && Boolean(native.metaKey || native.ctrlKey);
              if (shouldSend) {
                (event as unknown as { preventDefault?: () => void }).preventDefault?.();
                submit();
              }
            }}
          />
        </View>

        {streaming ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.composer.stop')}
            onPress={onStop}
            className="h-11 w-11 items-center justify-center rounded-xl border border-border bg-card active:opacity-70"
          >
            <Icon icon={Square} size={16} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.composer.send')}
            disabled={!canSend}
            onPress={submit}
            className={
              canSend
                ? 'h-11 w-11 items-center justify-center rounded-xl bg-primary active:opacity-80'
                : 'h-11 w-11 items-center justify-center rounded-xl bg-muted'
            }
          >
            <Icon
              icon={ArrowUp}
              size={20}
              color={canSend ? colors['primary-foreground'] : colors['muted-foreground']}
            />
          </Pressable>
        )}
      </View>

      <View className="mt-1.5 min-h-4 flex-row items-center justify-between gap-2 px-1">
        <Text variant="caption" numberOfLines={1} className="shrink flex-1">
          {provider ? provider.label : t('chat.composer.noProvider')}
        </Text>
        <Text variant="caption" numberOfLines={1} testID="chat-total-tokens">
          {t('chat.composer.totalTokens', { tokens: formatTokens(totalTokens) })}
        </Text>
      </View>
    </View>
  );
}
