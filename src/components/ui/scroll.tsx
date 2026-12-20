import type { ComponentPropsWithRef } from 'react';
import { FlatList as NativeFlatList, ScrollView as NativeScrollView } from 'react-native';

// 只关闭边缘回弹，避免快速触底后首次点击被用来停止动画；保留惯性和嵌套滚动。
const edgeProps = { bounces: false, overScrollMode: 'never' } as const;

export function ScrollView(props: ComponentPropsWithRef<typeof NativeScrollView>) {
  return <NativeScrollView {...props} {...edgeProps} />;
}

export function FlatList<Item>(props: ComponentPropsWithRef<typeof NativeFlatList<Item>>) {
  return <NativeFlatList<Item> {...props} {...edgeProps} />;
}
