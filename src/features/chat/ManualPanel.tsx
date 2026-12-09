import { useState } from 'react';
import { View } from 'react-native';
import { Bot, CornerDownLeft, Sparkles, UserPen } from '@/components/icons';

import type { Agent } from '@/core/types';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

export interface ManualPanelProps {
  agent: Agent;
  onSend: (text: string) => void;
  /** 不想演了：把这一轮交回给模型 */
  onDelegate: () => void;
}

/**
 * 手动模式面板：
 * 用户发完消息后，界面切换到「智能体视角」，由用户自己写这条回复。
 * 不产生任何 API 请求，因此也不消耗 token。
 */
export function ManualPanel({ agent, onSend, onDelegate }: ManualPanelProps) {
  const [text, setText] = useState('');
  const { colors } = useTheme();
  const t = useT();
  const canSend = text.trim().length > 0;

  return (
    <View className="px-3 pb-3 pt-2">
      <View className="rounded-lg border border-foreground/15 bg-primary-soft p-3">
        <View className="mb-2 flex-row items-center gap-2">
          <Avatar name={agent.name} imageUri={agent.avatarImage} size="sm" />
          <View className="flex-1">
            <View className="flex-row items-center gap-1.5">
              <Text className="text-sm font-semibold text-foreground">
                {t('chat.manual.title', { name: agent.name })}
              </Text>
              <Badge variant="soft">
                <Icon icon={UserPen} size={9} tone="primary" />0 token
              </Badge>
            </View>
            <Text variant="caption" numberOfLines={1}>
              {agent.tagline || t('chat.manual.taglineFallback')}
            </Text>
          </View>
        </View>

        <Textarea
          value={text}
          onChangeText={setText}
          testID="manual-input"
          minHeight={84}
          autoFocus
          placeholder={t('chat.manual.placeholder', { name: agent.name })}
          className="border-primary/20 bg-card"
          counter={t('common.chars', { count: text.length })}
        />

        <View className="mt-2 flex-row items-center gap-2">
          <Button variant="ghost" size="sm" onPress={onDelegate} className="px-3">
            <Icon icon={Bot} size={13} tone="muted" />
            <Text className="text-2xs font-medium text-muted-foreground">{t('chat.manual.delegate')}</Text>
          </Button>

          <View className="flex-1" />

          <Button
            size="sm"
            disabled={!canSend}
            onPress={() => {
              if (!canSend) return;
              onSend(text);
              setText('');
            }}
          >
            <Icon icon={CornerDownLeft} size={13} color={colors['primary-foreground']} />
            <Text className="text-sm font-semibold text-primary-foreground">{t('chat.manual.send')}</Text>
          </Button>
        </View>

        <View className="mt-2 flex-row items-center gap-1">
          <Icon icon={Sparkles} size={10} tone="muted" />
          <Text variant="caption">{t('chat.manual.footnote')}</Text>
        </View>
      </View>
    </View>
  );
}
