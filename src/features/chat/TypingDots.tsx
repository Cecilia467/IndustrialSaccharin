import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';

import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/theme/useTheme';

/** 三点输入指示器，纯 Animated 实现，避免额外依赖 */
export function TypingDots({ label }: { label?: string }) {
  const { color } = useTheme();
  const reducedMotion = useReducedMotion();
  // 用 useState 惰性创建，避免在渲染期间读取 ref.current
  const [dots] = useState(() => [
    new Animated.Value(0.35),
    new Animated.Value(0.35),
    new Animated.Value(0.35),
  ]);

  useEffect(() => {
    // 系统开启「减弱动态效果」时不做循环动画，直接停在静止状态
    if (reducedMotion) {
      dots.forEach((dot) => dot.setValue(0.35));
      return;
    }

    const animations = dots.map((dot, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 120),
          Animated.timing(dot, { toValue: 1, duration: 320, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0.35, duration: 320, useNativeDriver: true }),
          Animated.delay((2 - index) * 120),
        ]),
      ),
    );
    animations.forEach((animation) => animation.start());
    return () => animations.forEach((animation) => animation.stop());
  }, [dots, reducedMotion]);

  return (
    <View className="flex-row items-center gap-2 px-1 py-1">
      <View className="flex-row items-center gap-1">
        {dots.map((dot, index) => (
          <Animated.View
            key={index}
            style={{ opacity: dot, backgroundColor: color('muted-foreground') }}
            className="h-1.5 w-1.5 rounded-none"
          />
        ))}
      </View>
      {label ? <Animated.Text className="text-xs text-muted-foreground">{label}</Animated.Text> : null}
    </View>
  );
}
