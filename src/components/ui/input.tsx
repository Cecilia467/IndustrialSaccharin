import { forwardRef, type ComponentRef } from 'react';
import type { TextInput, TextInputProps } from 'react-native';
import { EditText } from './edit-focus';

import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/useTheme';

export type InputProps = TextInputProps & {
  className?: string;
};

/** 单行输入：只用语义 token 着色，占位符颜色跟随主题 */
export const Input = forwardRef<ComponentRef<typeof TextInput>, InputProps>(function Input(
  { className, editable = true, ...props },
  ref,
) {
  const { colors } = useTheme();
  return (
    <EditText
      ref={ref}
      placeholderTextColor={colors['muted-foreground']}
      selectionColor={colors.primary}
      className={cn(
        'h-11 w-full rounded-md border border-input bg-card px-3 text-base text-foreground',
        !editable && 'opacity-50',
        className,
      )}
      editable={editable}
      {...props}
    />
  );
});
