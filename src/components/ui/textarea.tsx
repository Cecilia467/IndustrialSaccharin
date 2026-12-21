import { forwardRef, type ComponentRef } from 'react';
import { type TextInput, View, type TextInputProps } from 'react-native';
import { EditText } from './edit-focus';

import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/useTheme';
import { Text } from './text';

export type TextareaProps = TextInputProps & {
  className?: string;
  counter?: string;
  minHeight?: number;
};

export const Textarea = forwardRef<ComponentRef<typeof TextInput>, TextareaProps>(function Textarea(
  { className, counter, minHeight = 96, ...props },
  ref,
) {
  const { colors } = useTheme();
  return (
    <View className="w-full gap-1">
      <EditText
        ref={ref}
        multiline
        textAlignVertical="top"
        placeholderTextColor={colors['muted-foreground']}
        selectionColor={colors.primary}
        style={{ minHeight }}
        className={cn(
          'w-full rounded-md border border-input bg-card p-3 text-base leading-6 text-foreground',
          className,
        )}
        {...props}
      />
      {counter ? (
        <Text variant="caption" className="self-end">
          {counter}
        </Text>
      ) : null}
    </View>
  );
});
