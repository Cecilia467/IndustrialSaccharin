import { forwardRef, useContext, type ComponentRef } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';
import { TextClassContext } from './text-context';

export const textVariants = cva('text-base text-foreground', {
  variants: {
    variant: {
      default: '',
      h1: 'text-3xl font-bold tracking-tight',
      h2: 'text-2xl font-semibold tracking-tight',
      h3: 'text-xl font-semibold',
      h4: 'text-lg font-semibold',
      p: 'text-base leading-6',
      lead: 'text-lg leading-7 text-muted-foreground',
      small: 'text-sm leading-5',
      muted: 'text-sm leading-5 text-muted-foreground',
      caption: 'text-2xs leading-4 text-muted-foreground',
      label: 'text-sm font-medium',
      mono: 'font-mono text-sm text-foreground',
      brand: 'text-2xs font-semibold uppercase tracking-[2px] text-primary',
    },
  },
  defaultVariants: { variant: 'default' },
});

export type TextProps = RNTextProps &
  VariantProps<typeof textVariants> & {
    className?: string;
  };

/**
 * 文本原子组件。
 * 继承链：外层 TextClassContext（如 Button 里的字号/颜色）→ 自身 variant → className 覆盖。
 */
export const Text = forwardRef<ComponentRef<typeof RNText>, TextProps>(function Text(
  { className, variant, ...props },
  ref,
) {
  const inherited = useContext(TextClassContext);
  return <RNText ref={ref} className={cn(textVariants({ variant }), inherited, className)} {...props} />;
});
