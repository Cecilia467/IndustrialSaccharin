import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';

import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/useTheme';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  disabled?: boolean;
  className?: string;
  accessibilityLabel?: string;
}

/** 轻量开关：不依赖 @rn-primitives，动画用内置 Animated 保证原生 / Web 一致 */
export function Switch({ checked, onCheckedChange, disabled, className, accessibilityLabel }: SwitchProps) {
  const { colors } = useTheme();
  const [progress] = useState(() => new Animated.Value(checked ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: checked ? 1 : 0,
      duration: 160,
      useNativeDriver: false,
    }).start();
  }, [checked, progress]);

  const trackColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors['muted-foreground'], colors.primary],
  });

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [2, 20] });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled: Boolean(disabled) }}
      // RN 与 RN-Web 都认 aria-checked，补上后开关状态在 Web / 测试里也能读
      aria-checked={checked}
      aria-disabled={disabled}
      onPress={() => !disabled && onCheckedChange(!checked)}
      className={cn('justify-center', disabled && 'opacity-40', className)}
    >
      <Animated.View
        style={{ backgroundColor: trackColor }}
        className="h-6 w-11 flex-row items-center rounded-none"
      >
        <Animated.View
          style={{ transform: [{ translateX }], backgroundColor: colors.background }}
          className="h-5 w-5 rounded-none"
        />
      </Animated.View>
      <View className="absolute inset-0" pointerEvents="none" />
    </Pressable>
  );
}
