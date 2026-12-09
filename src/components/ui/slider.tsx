import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, View, type GestureResponderEvent } from 'react-native';

import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/useTheme';

export interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
  accessibilityLabel?: string;
}

/**
 * 温度滑杆：自绘轨道 + PanResponder。
 * 不引入 @react-native-community/slider，避免原生依赖；
 * Web 端由 react-native-web 的响应者系统驱动。
 */
export function Slider({
  value,
  min = 0,
  max = 1,
  step = 0.05,
  onChange,
  disabled,
  className,
  accessibilityLabel,
}: SliderProps) {
  const { color } = useTheme();
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const quantize = (v: number) => {
    const stepped = Math.round((v - min) / step) * step + min;
    return Number(clamp(stepped).toFixed(2));
  };

  const commit = (x: number) => {
    if (!widthRef.current) return;
    const ratio = Math.min(1, Math.max(0, x / widthRef.current));
    onChangeRef.current(quantize(min + ratio * (max - min)));
  };

  const responder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- 回调只在手势事件里读取 ref，不会在渲染期访问
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabled,
        onMoveShouldSetPanResponder: () => !disabled,
        onPanResponderGrant: (event: GestureResponderEvent) => commit(event.nativeEvent.locationX),
        onPanResponderMove: (event: GestureResponderEvent) => commit(event.nativeEvent.locationX),
      }),
    // commit 使用 ref 读取最新回调，无需重建 responder
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [disabled, min, max, step],
  );

  const ratio = max === min ? 0 : (clamp(value) - min) / (max - min);

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min, max, now: value }}
      className={cn('h-10 w-full justify-center', disabled && 'opacity-40', className)}
      onLayout={(e) => {
        widthRef.current = e.nativeEvent.layout.width;
        setWidth(e.nativeEvent.layout.width);
      }}
      {...responder.panHandlers}
    >
      <View className="h-1.5 w-full overflow-hidden rounded-none bg-muted">
        <View
          style={{
            width: `${ratio * 100}%`,
            backgroundColor: color('primary'),
          }}
          className="h-full rounded-none"
        />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: Math.max(0, ratio * width - 10),
          height: 20,
          width: 20,
          borderRadius: 0,
          backgroundColor: color('primary'),
          borderWidth: 2,
          borderColor: color('background'),
        }}
      />
    </View>
  );
}
