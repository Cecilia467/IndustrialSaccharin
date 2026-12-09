import { useMemo } from 'react';
import { vars } from 'nativewind';

import { PALETTE } from './palette';

/**
 * 把深色主题的全部语义 token 变成一组 CSS 变量样式。
 *
 * 为什么要显式挂到节点上：原生端没有浏览器那种「:root 变量级联」，
 * 只调用 colorScheme.set() 时，className 里的 `bg-background` / `text-foreground`
 * 不会重新求值，表现就是「图标颜色变了，但文字颜色没变」。
 * 挂 vars() 之后，变量在根节点上生效，class 与 JS 取色保持一致。
 */
export function useThemeVars() {
  return useMemo(() => {
    const entries = Object.entries(PALETTE.dark).map(([token, value]) => [`--${token}`, value] as const);
    return vars(Object.fromEntries(entries));
  }, []);
}
