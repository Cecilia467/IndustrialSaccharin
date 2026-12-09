import { Pressable, View } from 'react-native';
import { Thermometer } from '@/components/icons';

import { DRIVE_MODES } from '@/core/mode';
import type { DriveMode, ProviderKind } from '@/core/types';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/i18n';

export interface ModeBarProps {
  mode: DriveMode;
  providerKind?: ProviderKind;
  temperature: number;
  onModeChange: (mode: DriveMode) => void;
  disabled?: boolean;
}

/** 模式切换条：会话内随时切换 */
export function ModeBar({ mode, providerKind, temperature, onModeChange, disabled }: ModeBarProps) {
  const t = useT();
  const max = providerKind === 'anthropic' ? 1 : 2;
  return (
    <View className="flex-row items-center gap-2 px-3 pt-2">
      {/* 三个模式等宽，切换模式不会推动右侧温度胶囊 */}
      <View className="flex-1 flex-row items-center gap-1">
        {DRIVE_MODES.map((item) => {
          const active = item.value === mode;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              disabled={disabled}
              onPress={() => onModeChange(item.value)}
              className={
                active
                  ? 'min-h-[32px] flex-1 flex-row items-center justify-center gap-1 rounded-md border border-foreground/25 bg-primary-soft px-2 py-1.5'
                  : 'min-h-[32px] flex-1 flex-row items-center justify-center gap-1 rounded-md border border-transparent px-2 py-1.5 active:bg-secondary'
              }
            >
              <Text
                numberOfLines={1}
                className={
                  active
                    ? 'text-2xs font-semibold text-primary'
                    : 'text-2xs font-medium text-muted-foreground'
                }
              >
                {item.value === 'auto'
                  ? t('mode.auto')
                  : item.value === 'assisted'
                    ? t('mode.assisted')
                    : t('mode.manual')}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View className="shrink-0 flex-row items-center gap-1 rounded-sm bg-secondary px-2 py-1">
        <Icon icon={Thermometer} size={10} tone="muted" />
        <Text className="text-2xs text-muted-foreground">
          {temperature.toFixed(2)} / {max}
        </Text>
      </View>
    </View>
  );
}
