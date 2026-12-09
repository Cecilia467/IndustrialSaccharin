import { PALETTE, colorOf, hsl, type ColorToken, type Scheme } from './palette';

export interface Theme {
  scheme: Scheme;
  colors: Record<ColorToken, string>;
  color: (token: ColorToken, alpha?: number) => string;
}

export function useTheme(): Theme {
  const colors = Object.fromEntries(
    (Object.keys(PALETTE.dark) as ColorToken[]).map((token) => [token, hsl(PALETTE.dark[token])]),
  ) as Record<ColorToken, string>;

  return {
    scheme: 'dark',
    colors,
    color: (token, alpha) => colorOf(token, alpha),
  };
}
