import { View, type ViewProps } from 'react-native';

import { cn } from '@/lib/utils';
import { Text } from './text';

export function Card({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cn('rounded-lg border border-border bg-card p-4', className)} {...props} />;
}

export function CardHeader({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cn('gap-1', className)} {...props} />;
}

export function CardTitle({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <Text variant="h4" className={cn(className)}>
      {children}
    </Text>
  );
}

export function CardDescription({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <Text variant="muted" className={cn(className)}>
      {children}
    </Text>
  );
}

export function CardContent({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cn('gap-3', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cn('flex-row items-center gap-2', className)} {...props} />;
}
