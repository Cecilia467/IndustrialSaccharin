import { View } from 'react-native';

import { cn } from '@/lib/utils';

export interface ProgressProps {
  /** 0 → 1；超出范围自动裁剪 */
  value: number;
  className?: string;
  testID?: string;
}

/** 进度条：只有填充色 + 轨道，不依赖动画库 */
export function Progress({ value, className, testID }: ProgressProps) {
  const percent = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  return (
    <View testID={testID} className={cn('h-1.5 w-full overflow-hidden rounded-full bg-secondary', className)}>
      <View
        className="h-full rounded-full bg-primary"
        style={{ width: `${percent}%` }}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
      />
    </View>
  );
}
