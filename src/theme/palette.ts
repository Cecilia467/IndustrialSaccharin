/**
 * 唯一色彩事实来源（Single Source of Truth）。
 * 应用只提供深色主题：黑白灰单色方案，层次靠明度、描边与留白，不靠色相。
 * 值为 HSL 三段式字符串，便于同时喂给 CSS 变量与 RN 原生色值。
 * global.css 必须与此处保持一致，`pnpm test` 里的 palette.test.ts 会做校验。
 */

export type Scheme = 'dark';

export const PALETTE = {
  dark: {
    background: '0 0% 7%',
    foreground: '0 0% 96%',
    card: '0 0% 10%',
    'card-foreground': '0 0% 96%',
    popover: '0 0% 11%',
    'popover-foreground': '0 0% 96%',
    primary: '0 0% 95%',
    'primary-foreground': '0 0% 9%',
    'primary-soft': '0 0% 18%',
    secondary: '0 0% 16%',
    'secondary-foreground': '0 0% 96%',
    muted: '0 0% 16%',
    'muted-foreground': '0 0% 66%',
    accent: '0 0% 20%',
    'accent-foreground': '0 0% 92%',
    destructive: '0 0% 88%',
    'destructive-foreground': '0 0% 9%',
    border: '0 0% 20%',
    input: '0 0% 22%',
    ring: '0 0% 72%',
    saccharin: '0 0% 95%',
    industrial: '0 0% 62%',
    warning: '0 0% 78%',
  },
} as const;

export type ColorToken = keyof typeof PALETTE.dark;

/** HSL 三段式 → RN 可解析的颜色字符串 */
export function hsl(value: string, alpha = 1): string {
  const [h, s, l] = value.split(' ');
  return alpha >= 1 ? `hsl(${h}, ${s}, ${l})` : `hsla(${h}, ${s}, ${l}, ${alpha})`;
}

export function colorOf(token: ColorToken, alpha = 1): string {
  return hsl(PALETTE.dark[token], alpha);
}
