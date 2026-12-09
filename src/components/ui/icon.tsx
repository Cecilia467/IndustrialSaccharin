import type { LucideIcon } from '@/components/icons';

import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/useTheme';

export interface IconProps {
  icon: LucideIcon;
  size?: number;
  /** 语义色 token；不传则跟随前景色 */
  tone?: 'foreground' | 'muted' | 'primary' | 'accent' | 'destructive' | 'warning' | 'background';
  color?: string;
  className?: string;
  strokeWidth?: number;
}

/**
 * 图标统一入口：lucide 图标只接受真实色值，
 * 所以通过主题桥接（useTheme）把语义 token 翻译成 HSL。
 */
export function Icon({
  icon: LucideGlyph,
  size = 20,
  tone = 'foreground',
  color,
  className,
  strokeWidth = 1.9,
}: IconProps) {
  const { colors } = useTheme();
  const resolved =
    color ??
    (tone === 'muted'
      ? colors['muted-foreground']
      : tone === 'accent'
        ? colors['accent-foreground']
        : colors[tone]);

  return <LucideGlyph size={size} color={resolved} strokeWidth={strokeWidth} className={cn(className)} />;
}
