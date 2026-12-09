import { useWindowDimensions } from 'react-native';

/** 双栏布局断点：宽度够放下 340px 会话栏 + 可读的聊天区 */
export const WIDE_BREAKPOINT = 900;

export function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return width >= WIDE_BREAKPOINT;
}
