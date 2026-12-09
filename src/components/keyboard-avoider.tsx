import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardInset } from '@/hooks/useKeyboardInset';

/**
 * 表单页的键盘避让容器。
 *
 * 把内容包一层，键盘弹出时补下边距——Android 15 起窗口不再随键盘缩小，
 * 光靠系统 resize 已经挡不住输入框了。
 */
export function KeyboardAvoider({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset(insets.bottom);

  return (
    <View
      testID={testID}
      className="flex-1"
      style={keyboard.inset > 0 ? { paddingBottom: keyboard.inset } : undefined}
    >
      {children}
    </View>
  );
}
