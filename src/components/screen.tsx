import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cn } from '@/lib/utils';
import { useIsWide } from '@/hooks/useIsWide';
import { EditFocusScope } from './ui/edit-focus';

export function Screen({
  children,
  className,
  edges = ['top'],
  /** 宽屏下的最大内容宽度；传 null 表示铺满（聊天分栏用） */
  maxWidth = 720,
}: {
  children: React.ReactNode;
  className?: string;
  edges?: Array<'top' | 'bottom' | 'left' | 'right'>;
  maxWidth?: number | null;
}) {
  const wide = useIsWide();
  const constrained = wide && maxWidth !== null;

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-background">
      <View
        className={cn('flex-1 bg-background', className)}
        style={constrained ? { maxWidth, width: '100%', alignSelf: 'center' } : undefined}
      >
        <EditFocusScope>{children}</EditFocusScope>
      </View>
    </SafeAreaView>
  );
}
