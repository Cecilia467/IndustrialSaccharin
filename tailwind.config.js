/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./App.tsx', './index.ts', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          soft: 'hsl(var(--primary-soft))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        // Saccharin 品牌色：糖精粉 / 工业青 / 警示琥珀
        saccharin: 'hsl(var(--saccharin))',
        industrial: 'hsl(var(--industrial))',
        warning: 'hsl(var(--warning))',
      },
      // 全部直角：应用不使用圆角
      borderRadius: {
        xs: 0,
        sm: 0,
        md: 0,
        lg: 0,
        xl: 0,
        '2xl': 0,
        '3xl': 0,
      },
      fontSize: {
        // 必须带单位：纯数字会被编译成无单位 line-height（等于字号的倍数）
        '2xs': ['11px', '16px'],
      },
    },
  },
  plugins: [],
};
