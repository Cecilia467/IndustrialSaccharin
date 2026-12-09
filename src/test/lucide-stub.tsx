/**
 * 测试用的 lucide 图标桩件。
 *
 * 真实图标链是 `lucide-react-native/icons/*` → `react-native-svg`，
 * 在 node 下拿不到原生模块，也没有被 vitest 转译，因此测试里整体替换成空组件。
 * 这样组件测试只验证「文字、可访问性标签、条件分支」，不掺图形。
 */
import type { ComponentType } from 'react';

export type LucideIconProps = {
  size?: number;
  color?: string;
  strokeWidth?: number;
  absoluteStrokeWidth?: boolean;
};

export type LucideIcon = ComponentType<LucideIconProps>;

const Stub: LucideIcon = () => null;

export default Stub;
