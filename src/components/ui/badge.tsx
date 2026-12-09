import { View } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';
import { Text } from './text';

/**
 * 徽章：只用于短状态词。
 * 高度固定为 18px、单行、不可压缩，保证同一行里出现/消失时不会改变行高或挤动相邻元素。
 * 需要换行的长文案请用 Text variant="caption"，不要塞进 Badge。
 */
const badgeVariants = cva('h-[18px] shrink-0 flex-row items-center justify-center gap-1 rounded-sm px-1.5', {
  variants: {
    variant: {
      default: 'bg-primary',
      secondary: 'bg-secondary',
      outline: 'border border-border bg-transparent',
      soft: 'bg-primary-soft',
      accent: 'bg-accent',
      muted: 'bg-muted',
      destructive: 'bg-destructive',
    },
  },
  defaultVariants: { variant: 'secondary' },
});

const badgeTextVariants = cva('text-2xs leading-4 font-semibold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      secondary: 'text-secondary-foreground',
      outline: 'text-muted-foreground',
      soft: 'text-primary',
      accent: 'text-accent-foreground',
      muted: 'text-muted-foreground',
      destructive: 'text-destructive-foreground',
    },
  },
  defaultVariants: { variant: 'secondary' },
});

export type BadgeProps = VariantProps<typeof badgeVariants> & {
  className?: string;
  textClassName?: string;
  children: React.ReactNode;
};

export function Badge({ variant, className, textClassName, children }: BadgeProps) {
  return (
    <View className={cn(badgeVariants({ variant }), className)}>
      <Text numberOfLines={1} className={cn(badgeTextVariants({ variant }), textClassName)}>
        {children}
      </Text>
    </View>
  );
}
