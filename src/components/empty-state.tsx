import { View } from 'react-native';

import { cn } from '@/lib/utils';
import { Text } from './ui/text';

export interface EmptyStateProps {
  emoji?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ emoji, title, description, action, className }: EmptyStateProps) {
  return (
    <View className={cn('flex-1 items-center justify-center gap-3 px-10 py-12', className)}>
      {emoji ? <Text className="text-4xl">{emoji}</Text> : null}
      <Text variant="h4" className="text-center">
        {title}
      </Text>
      {description ? (
        <Text variant="muted" className="text-center">
          {description}
        </Text>
      ) : null}
      {action ? <View className="mt-2">{action}</View> : null}
    </View>
  );
}
