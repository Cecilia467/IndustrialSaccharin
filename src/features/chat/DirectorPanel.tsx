import { Pressable, View } from 'react-native';
import { Clapperboard, Thermometer, Wand2, X } from '@/components/icons';

import { MAX_DIRECTION_LENGTH } from '@/core/prompt';
import type { Agent, ProviderKind } from '@/core/types';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Slider } from '@/components/ui/slider';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

export interface DirectorPanelProps {
  agent: Agent;
  providerKind: ProviderKind;
  direction: string;
  temperature: number;
  onChangeDirection: (value: string) => void;
  onChangeTemperature: (value: number) => void;
  onLaunch: () => void;
  onCancel: () => void;
}

/**
 * 辅助模式面板：
 * 用「导演指令」告诉模型这一轮往哪个方向演，并单独覆盖温度。
 * 方向会被注入系统提示词的 # 导演指令 段落，不进入对话历史。
 */
export function DirectorPanel({
  agent,
  providerKind,
  direction,
  temperature,
  onChangeDirection,
  onChangeTemperature,
  onLaunch,
  onCancel,
}: DirectorPanelProps) {
  const maxTemp = providerKind === 'anthropic' ? 1 : 2;
  const { colors } = useTheme();
  const t = useT();

  return (
    <View className="px-3 pb-3 pt-2">
      <View className="rounded-lg border border-border bg-card p-3">
        <View className="mb-2 flex-row items-center gap-2">
          <View className="h-7 w-7 items-center justify-center rounded-sm bg-secondary">
            <Icon icon={Clapperboard} size={14} tone="warning" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-foreground">
              {t('chat.director.title', { name: agent.name })}
            </Text>
          </View>
          <Pressable
            accessibilityLabel={t('common.cancel')}
            hitSlop={8}
            onPress={onCancel}
            className="h-8 w-8 items-center justify-center rounded-md active:bg-secondary"
          >
            <Icon icon={X} size={16} tone="muted" />
          </Pressable>
        </View>

        <Textarea
          value={direction}
          onChangeText={onChangeDirection}
          minHeight={64}
          placeholder={t('chat.director.placeholder')}
          testID="director-input"
          counter={`${direction.length} / ${MAX_DIRECTION_LENGTH}`}
          maxLength={MAX_DIRECTION_LENGTH}
        />

        <View className="mt-3 gap-1">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1">
              <Icon icon={Thermometer} size={12} tone="muted" />
              <Text variant="label" className="text-muted-foreground">
                {t('chat.director.temperatureLabel')}
              </Text>
            </View>
            <Text variant="small" className="text-foreground">
              {temperature.toFixed(2)}
            </Text>
          </View>
          <Slider
            value={temperature}
            min={0}
            max={maxTemp}
            step={0.05}
            onChange={onChangeTemperature}
            accessibilityLabel={t('chat.director.temperature')}
          />
          <View className="flex-row justify-between">
            <Text variant="caption">{t('chat.director.steady')}</Text>
            <Text variant="caption">{t('chat.director.wild', { max: maxTemp.toFixed(1) })}</Text>
          </View>
        </View>

        <View className="mt-3 flex-row items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onPress={onCancel}>
            <Text className="text-sm font-medium text-muted-foreground">{t('chat.director.skip')}</Text>
          </Button>
          <Button size="sm" onPress={onLaunch} className="bg-primary">
            <Icon icon={Wand2} size={13} color={colors['primary-foreground']} />
            <Text className="text-sm font-semibold text-primary-foreground">
              {t('chat.director.generate')}
            </Text>
          </Button>
        </View>
      </View>
    </View>
  );
}
