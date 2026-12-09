import { Pressable, View } from 'react-native';

import { cn } from '@/lib/utils';
import { Text } from './text';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string;
}

export interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}

/** 分段控件：模式、性别、协议族等单选场景的统一交互 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'md',
}: SegmentedProps<T>) {
  return (
    <View
      accessibilityRole="tablist"
      className={cn('flex-row gap-1 rounded-md border border-border bg-secondary p-1', className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            className={cn(
              'flex-1 flex-row items-center justify-center gap-1 rounded-sm',
              size === 'sm' ? 'h-8' : 'h-9',
              active ? 'bg-card' : 'active:opacity-70',
            )}
          >
            <Text
              variant="label"
              className={cn(
                size === 'sm' ? 'text-2xs' : 'text-xs',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {option.label}
            </Text>
            {option.badge ? (
              <Text className={cn('text-2xs', active ? 'text-primary' : 'text-muted-foreground')}>
                {option.badge}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
