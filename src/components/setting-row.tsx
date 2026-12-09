import { Pressable, View } from 'react-native';
import { ChevronRight } from '@/components/icons';

import { cn } from '@/lib/utils';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

export interface SettingRowProps {
  title: string;
  description?: string;
  value?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  destructive?: boolean;
  icon?: React.ReactNode;
  className?: string;
}

/**
 * 设置行：图标 36、行距与列表行一致（px-4 py-3）。
 * 标题固定单行，描述最多两行，右侧值与箭头不收缩——避免不同文案把行高或列位挤歪。
 */
export function SettingRow({
  title,
  description,
  value,
  onPress,
  right,
  destructive,
  icon,
  className,
}: SettingRowProps) {
  const content = (
    <View className={cn('min-h-[60px] flex-row items-center gap-3 px-4 py-3', className)}>
      {icon ? (
        <View className="h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-secondary">{icon}</View>
      ) : null}
      <View className="flex-1 gap-0.5">
        <Text variant="label" numberOfLines={1} className={cn(destructive && 'text-destructive')}>
          {title}
        </Text>
        {description ? (
          <Text variant="caption" numberOfLines={2}>
            {description}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="small" className="max-w-[160px] shrink-0 text-muted-foreground" numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      <View className="shrink-0">
        {right ?? (onPress ? <Icon icon={ChevronRight} size={16} tone="muted" /> : null)}
      </View>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="active:bg-secondary/60">
      {content}
    </Pressable>
  );
}
