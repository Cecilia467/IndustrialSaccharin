import { forwardRef, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/useTheme';
import { TextClassContext } from './text-context';

/**
 * 尺寸约定：
 * - 文本按钮：sm 36 / md 44 / lg 48
 * - 图标按钮：icon-sm 36（与 sm 同高）/ icon 44（与 md 同高）
 * 所有尺寸高度固定，避免加载态或文案变化导致相邻元素位移。
 */
const buttonVariants = cva('flex-row items-center justify-center gap-2 rounded-md', {
  variants: {
    variant: {
      default: 'bg-primary',
      secondary: 'bg-secondary',
      destructive: 'bg-destructive',
      outline: 'border border-border bg-transparent',
      ghost: 'bg-transparent',
      soft: 'bg-primary-soft',
      link: 'bg-transparent',
    },
    size: {
      sm: 'h-9 px-3',
      md: 'h-11 px-4',
      lg: 'h-12 px-6',
      icon: 'h-11 w-11 p-0',
      'icon-sm': 'h-9 w-9 p-0',
    },
  },
  defaultVariants: { variant: 'default', size: 'md' },
});

const buttonTextVariants = cva('text-sm font-semibold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      secondary: 'text-secondary-foreground',
      destructive: 'text-destructive-foreground',
      outline: 'text-foreground',
      ghost: 'text-foreground',
      soft: 'text-primary',
      link: 'text-primary underline',
    },
    size: {
      sm: 'text-sm',
      md: 'text-sm',
      lg: 'text-base',
      icon: 'text-sm',
      'icon-sm': 'text-2xs',
    },
  },
  defaultVariants: { variant: 'default', size: 'md' },
});

export type ButtonProps = PressableProps &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    textClassName?: string;
    children?: React.ReactNode;
    loading?: boolean;
  };

export const Button = forwardRef<ComponentRef<typeof View>, ButtonProps>(function Button(
  { className, variant, size, children, loading, disabled, textClassName, ...props },
  ref,
) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const spinnerColor =
    variant === 'default' || variant === 'destructive' ? colors['primary-foreground'] : colors.foreground;

  return (
    <TextClassContext.Provider value={cn(buttonTextVariants({ variant, size }), textClassName)}>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(isDisabled), busy: Boolean(loading) }}
        className={cn(
          buttonVariants({ variant, size }),
          isDisabled ? 'opacity-40' : 'active:opacity-80',
          className,
        )}
        disabled={isDisabled}
        {...props}
      >
        {/* 加载时保留原有内容占位，按钮宽度不塌陷，避免工具栏/页头跳动 */}
        <View
          className={cn('flex-row items-center justify-center gap-2', loading ? 'opacity-0' : 'opacity-100')}
        >
          {children}
        </View>
        {loading ? (
          <View className="absolute inset-0 items-center justify-center">
            <ActivityIndicator size="small" color={spinnerColor} />
          </View>
        ) : null}
      </Pressable>
    </TextClassContext.Provider>
  );
});

export { buttonTextVariants, buttonVariants };
