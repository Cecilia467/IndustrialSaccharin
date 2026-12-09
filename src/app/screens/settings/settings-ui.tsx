import { View } from 'react-native';

import { Text } from '@/components/ui/text';

/** 分组标题 + 组内若干行（手机设置里的那种段落） */
export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-2 pb-5 pt-5">
      <View className="px-4">
        <Text variant="brand">{title}</Text>
      </View>
      {children}
    </View>
  );
}

/** 组内卡片：圆角边框 + 行，行之间由调用方插 Separator */
export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <View className={className ?? 'mx-4 overflow-hidden rounded-md border border-border bg-card'}>
      {children}
    </View>
  );
}
