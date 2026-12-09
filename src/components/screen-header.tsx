import { View } from 'react-native';
import { ChevronLeft } from '@/components/icons';

import { cn } from '@/lib/utils';
import { useT } from '@/i18n';
import { Button } from './ui/button';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

export interface ScreenHeaderProps {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
  className?: string;
  /** 大标题模式：用于 Tab 首页 */
  large?: boolean;
}

/** 页头：只有标题与右侧操作，不渲染副标题。 */
export function ScreenHeader({ title, onBack, right, className, large = false }: ScreenHeaderProps) {
  const t = useT();
  return (
    <View
      className={cn(
        // 页头高度固定 56，large 只改标题字号，不参与高度计算。
        // 之前 large 分支不设高度，只有带右侧操作的页头被 min-h-9 撑到 56，设置页矮 4px。
        'h-14 flex-row items-center gap-3 border-b border-border px-4',
        className,
      )}
    >
      {onBack ? (
        <Button
          variant="ghost"
          size="icon-sm"
          accessibilityLabel={t('common.back')}
          hitSlop={12}
          onPress={onBack}
          className="-ml-1"
        >
          <Icon icon={ChevronLeft} size={22} />
        </Button>
      ) : null}

      <View className="flex-1 justify-center">
        <Text variant={large ? 'h2' : 'h4'} numberOfLines={1}>
          {title}
        </Text>
      </View>

      {right ? (
        <View className="min-h-9 shrink-0 flex-row items-center justify-end gap-1">{right}</View>
      ) : null}
    </View>
  );
}
