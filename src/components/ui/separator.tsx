import { View, type ViewProps } from 'react-native';

import { cn } from '@/lib/utils';

export function Separator({
  className,
  vertical = false,
  ...props
}: ViewProps & { className?: string; vertical?: boolean }) {
  return (
    <View
      accessibilityRole="none"
      className={cn('bg-border', vertical ? 'w-px self-stretch' : 'h-px w-full', className)}
      {...props}
    />
  );
}
